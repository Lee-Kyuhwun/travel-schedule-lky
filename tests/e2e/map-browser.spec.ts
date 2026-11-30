/**
 * @file map-browser.spec.ts — Firefox/WebKit 지도 스모크
 *
 * Playwright config 에서 firefox/webkit 프로젝트만 이 파일을 실행한다. Chromium 전체
 * 회귀와 별도로, 실제 엔진에서 MapLibre 캔버스·카탈로그 POI·상세 카드·Fold 뷰포트가
 * 동작하는지 확인한다. WebGL 이 없는 엔진에서는 VectorMap 이 래스터로 폴백해도
 * 같은 MapProps 계약과 `.fm-poi` 레이어가 유지되는지 본다.
 */
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'e2e-engine-1234'
const stamp = Date.now().toString(36)
const saved = (page: Page) => expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

test('Firefox/WebKit에서 지도·POI 상세·Fold 뷰포트가 동작한다', async ({ page }, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  const email = `engine-${info.project.name}-${stamp}@example.com`
  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('엔진 지도 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-11-01')
  await page.getByLabel('종료일').fill('2027-11-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('엔진 지도 여행', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await saved(page)

  await page.getByRole('button', { name: '장소 탐색' }).click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill('엔진 기준점')
  await page.getByLabel('위도 (선택)').fill('34.6617')
  await page.getByLabel('경도 (선택)').fill('135.5019')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await saved(page)
  await page.getByRole('button', { name: '상세 닫기' }).click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()

  await expect(page.locator('.map-canvas.freemap')).toBeVisible()
  // WebGL2 가 있으면 MapLibre 인스턴스가 붙는다. 없으면 래스터 폴백이므로 엔진 검증이 아니다.
  const engine = await page.evaluate(() => {
    const el = document.querySelector('.map-canvas.freemap') as (HTMLElement & { __pinlogMap?: unknown }) | null
    return { vector: Boolean(el?.__pinlogMap), classes: el?.className ?? '' }
  })
  expect(engine.vector).toBe(true)
  expect(engine.classes).toContain('maplibregl-map')
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  const poi = page.locator('.fm-poi').filter({ hasText: '난바 파크스' }).first()
  await expect(poi).toBeVisible({ timeout: 20000 })
  await poi.click()
  const detail = page.getByRole('region', { name: '난바 파크스 상세' })
  await expect(detail).toBeVisible()
  await detail.getByRole('button', { name: '상세 닫기' }).click()

  await page.setViewportSize({ width: 673, height: 841 })
  await expect(page.locator('.map-canvas.freemap')).toBeVisible()
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await page.setViewportSize({ width: 841, height: 673 })
  await expect(page.locator('.map-canvas.freemap')).toBeVisible()
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  expect(errors).toEqual([])
})
