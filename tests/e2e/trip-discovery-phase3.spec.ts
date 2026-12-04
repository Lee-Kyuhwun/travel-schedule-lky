import { expect, test, type Page } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })

async function openHome(page: Page) {
  // 저장 토스트처럼 상태를 바꾸는 동작은 읽기 전용 fixture 대신 게스트 저장소로 확인한다.
  // discovery API는 503으로 막아 공유 DB에는 아무것도 쓰지 않는다.
  await page.addInitScript(value => {
    if (!localStorage.getItem('pinlog.guest.v1')) localStorage.setItem('pinlog.guest.v1', JSON.stringify(value))
  }, DESIGN_STATE)
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 503, json: {} }))
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  await expect(page.locator('#discover-trend')).toBeVisible()
}

test('상단 요약에서 장소 추가를 열고 6개 앵커로 긴 홈을 나눈다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHome(page)

  const panel = page.getByRole('region', { name: '여행 준비' })
  await expect(panel.getByText(/일정 20곳/)).toBeVisible()
  await expect(panel.getByRole('button', { name: '장소 추가' })).toBeVisible()

  const nav = page.getByRole('navigation', { name: '발견 섹션 바로가기' })
  await expect(nav).toBeVisible()
  for (const label of ['발견', '맛집', '카페', '관광', '쇼핑', '내 일정 주변']) {
    await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible()
  }

  // 전체 상품 목록을 홈에 펼치지 않아 390px에서 7화면 안쪽으로 줄어든다.
  const height = await page.evaluate(() => document.documentElement.scrollHeight / innerHeight)
  expect(height, '390px 여행 홈 스크롤 화면 수').toBeLessThanOrEqual(7)
})

test('앵커 이동은 라우트를 바꾸지 않고 전체보기 뒤에도 현재 섹션을 유지한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHome(page)
  const nav = page.getByRole('navigation', { name: '발견 섹션 바로가기' })
  const routeBefore = page.url()

  await nav.getByRole('link', { name: '내 일정 주변', exact: true }).click()
  await expect(nav.getByRole('link', { name: '내 일정 주변', exact: true })).toHaveAttribute('aria-current', 'location')
  await expect(page.locator('#discover-nearby')).toBeInViewport()
  expect(page.url()).toBe(routeBefore)

  await nav.getByRole('link', { name: '관광', exact: true }).click()
  await expect(page.locator('#discover-walk')).toBeInViewport()
  const shelf = page.locator('#discover-walk .discover-section').filter({ hasText: '큰길에서 한 블록' })
  const more = shelf.locator('.discover-section-head > button')
  await expect(more).toHaveAccessibleName(/전체보기/)
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(shelf.getByRole('button', { name: '접기' })).toBeVisible()
  expect(page.url()).toBe(routeBefore)
  await expect(nav).toBeInViewport()
  await expect(nav.getByRole('link', { name: '관광', exact: true })).toHaveAttribute('aria-current', 'location')
})

test('쇼핑은 내 사올 것 요약을 먼저 보여주고 전체 상품은 별도 도구로 보낸다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openHome(page)

  const summary = page.locator('#discover-shopping')
  await expect(summary.getByRole('heading', { name: '내 사올 것' })).toBeVisible()
  await expect(summary).toContainText('8개 중 2개 구매 완료')
  await expect(summary).toContainText('¥1,455')
  await expect(summary.getByRole('button', { name: '내 사올 것 8' })).toBeVisible()
  await expect(summary.getByRole('link', { name: '전체 상품 보기' }))
    .toHaveAttribute('href', `#/trip/${DESIGN_TRIP_ID}/japan-shopping`)

  const order = await page.evaluate(() => {
    const mine = document.getElementById('discover-shopping')
    const preview = document.getElementById('attached-convenience-title')?.closest('section')
    return !!mine && !!preview && Boolean(mine.compareDocumentPosition(preview) & Node.DOCUMENT_POSITION_FOLLOWING)
  })
  expect(order, '사올 것 요약이 편의점 상품 미리보기보다 먼저').toBe(true)
})

test('저장 토스트, 검색 결과 없음, 이미지 실패 자리표시자를 보여준다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/discovery/**', route => route.abort())
  await openHome(page)

  await page.getByRole('navigation', { name: '발견 섹션 바로가기' }).getByRole('link', { name: '관광', exact: true }).click()
  const walk = page.locator('#discover-walk')
  const dotonbori = walk.locator('.discover-card[data-spot="osaka:dotonbori"]')
  await expect(dotonbori).toBeVisible()
  await expect(dotonbori.locator('.discover-card-photo.is-placeholder')).toBeVisible()
  // fixture에서 이미 저장한 장소라 해제 → 다시 저장 순서로 두 토스트를 확인한다.
  await dotonbori.getByRole('button', { name: /저장됨/ }).click()
  await expect(page.locator('.ui-toast')).toContainText('저장을 해제했어요')
  await dotonbori.getByRole('button', { name: /저장$/ }).click()
  await expect(page.locator('.ui-toast')).toContainText('저장했어요')
  await dotonbori.getByRole('button', { name: /일정 추가/ }).click()
  await expect(page.locator('.ui-toast')).toContainText('일차에')

  await page.getByRole('searchbox', { name: '장소, 음식, 지역 검색' }).fill('존재하지않는장소xyz')
  await expect(page.getByText('추천 목록에서 찾지 못했어요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '지도 탐색 열기' })).toBeVisible()
})
