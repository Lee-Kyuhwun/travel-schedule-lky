import { expect, test, type Page } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })

async function openPlan(page: Page) {
  // 읽기 전용 fixture 대신 게스트 저장소를 써서 메뉴의 수정 동작을 실제로 확인한다.
  // 공유 DB 보호를 위해 discovery 요청은 503으로 막는다.
  await page.addInitScript(value => {
    if (!localStorage.getItem('pinlog.guest.v1')) localStorage.setItem('pinlog.guest.v1', JSON.stringify(value))
  }, DESIGN_STATE)
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 503, json: {} }))
  // 지도 SDK 할당량과 무관하게 메뉴 동작을 검증한다. 실패 UI는 google-offline이 담당한다.
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => route.abort())
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  await expect(page.locator('.day .card:not(.memo)')).toHaveCount(20)
}

test('일정 더보기에서 메모·지도 보기·삭제를 제공하고 다음 장소 추정 시간을 보여준다', async ({ page }) => {
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.setViewportSize({ width: 390, height: 844 })
  await openPlan(page)

  // 다음 장소까지의 거리 옆에 직선 거리 기반 추정 시간을 붙인다.
  await expect(page.locator('.leg-time').first()).toContainText('약')
  // 44px 액션이 카드 폭을 빼앗아 제목이 한 글자씩 끊기지 않는지 확인한다.
  const titleWidth = await page.locator('.day .card:not(.memo) b').first().evaluate(el => el.getBoundingClientRect().width)
  expect(titleWidth, '390px 일정 제목 가독 폭').toBeGreaterThan(200)

  await page.getByRole('button', { name: '더보기' }).first().click()
  const menu = page.locator('.move-menu')
  await expect(menu).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: '메모', exact: true })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: '지도 보기', exact: true })).toBeVisible()
  await expect(menu.getByRole('menuitem', { name: '삭제', exact: true })).toBeVisible()

  // 지도 보기는 메뉴를 닫고, 지도 SDK가 실패해도 일정 화면을 언마운트하지 않는다.
  await menu.getByRole('menuitem', { name: '지도 보기', exact: true }).click()
  await expect(menu).toHaveCount(0)

  await page.getByRole('button', { name: '더보기' }).first().click()
  await page.getByRole('menuitem', { name: '메모', exact: true }).click()
  await expect(page.locator('.sheet h2').first()).toHaveText('일정 수정')
  await expect(page.locator('.sheet textarea')).toBeVisible()
  await page.locator('.sheet').getByRole('button', { name: '닫기' }).click()

  const before = await page.locator('.day .card:not(.memo)').count()
  await page.getByRole('button', { name: '더보기' }).first().click()
  await page.getByRole('menuitem', { name: '삭제', exact: true }).click()
  await expect(page.locator('.day .card:not(.memo)')).toHaveCount(before - 1)
  await expect(page.locator('.move-notice')).toContainText('일정에서 삭제했어요')
  expect(pageErrors, '지도 오류가 일정 화면을 깨뜨리면 안 됨').toEqual([])
})
