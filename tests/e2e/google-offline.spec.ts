/**
 * @file google-offline.spec.ts — Google Maps 장애 대응 회귀
 *
 * Google Maps JavaScript API 를 403·429·네트워크 실패로 막아도:
 *  - 오류를 사용자에게 알리고
 *  - 일정 목록과 저장된 좌표는 그대로 유지하며
 *  - MapLibre/OpenFreeMap/Leaflet/OSM 래스터로 자동 전환하지 않는다.
 */
import { expect, test, type Page, type Route } from '@playwright/test'

const PASSWORD = 'e2e-map-fail-1234'

const saved = (page: Page) => expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

async function signUpAndTrip(page: Page, email: string) {
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('Google 장애 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-10-01')
  await page.getByLabel('종료일').fill('2027-10-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true }).click()
  await saved(page)
}

async function addDirect(page: Page, name: string, lat: string, lng: string) {
  // Phase 3 이후 일정 화면의 장소 추가 진입점은 '장소 탐색'이 아니라 '장소 추가'다.
  await page.getByRole('button', { name: '장소 추가', exact: true }).first().click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill(name)
  await page.getByLabel('위도 (선택)').fill(lat)
  await page.getByLabel('경도 (선택)').fill(lng)
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  const close = page.getByRole('button', { name: '상세 닫기' })
  if (await close.isVisible().catch(() => false)) await close.click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()
  // 0.4초 낙관적 저장이 끝난 뒤 다음 장소를 추가해야 새로고침에서 둘 다 남는다.
  await saved(page)
}

const GOOGLE = /maps\.googleapis\.com|maps\.google\.com/
const BOOTSTRAP = /maps\.googleapis\.com\/maps\/api\/js\?/

test('Google Maps 403·429·네트워크 장애에서도 일정을 유지하고 다른 Provider로 전환하지 않는다', async ({ page }, info) => {
  const fallback: string[] = []
  const googleCalls: string[] = []
  page.on('request', request => {
    const url = request.url()
    if (GOOGLE.test(url)) googleCalls.push(url)
    if (/openfreemap|maplibre|leaflet|tile\.openstreetmap/i.test(url)) fallback.push(url)
  })

  // 첫 로드부터 Google 지도를 막아 오류 UI 를 확인한다.
  await page.route(GOOGLE, route => route.fulfill({ status: 403, contentType: 'text/plain', body: 'forbidden' }))
  await signUpAndTrip(page, `map-fail-${info.project.name}-${Date.now()}@example.com`)
  await addDirect(page, '장애 속 좌표 카페', '34.6937', '135.5023')
  await addDirect(page, '장애 속 두번째 식당', '34.6730', '135.5010')

  const list = page.locator('.e-list')
  await expect(list).toContainText('장애 속 좌표 카페')
  await expect(list).toContainText('장애 속 두번째 식당')
  await expect(page.locator('.map-error')).toHaveAttribute('role', 'alert')
  await expect(page.getByText('Google 지도를 불러오지 못했어요')).toBeVisible()
  await expect(page.getByText('일정 목록 편집과 길찾기 링크는 계속 사용할 수 있어요.')).toBeVisible()
  // 오류 상태에서도 복구 경로 세 가지가 보여야 한다.
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible()
  await expect(page.getByRole('button', { name: '일정 목록 계속' })).toBeVisible()
  await expect(page.getByRole('link', { name: /외부 지도 열기/ })).toHaveAttribute('href', /google\.com\/maps\/(dir|search)/)
  // 재시도는 같은 오류 화면을 유지하더라도 실제 새 SDK 요청을 보내야 한다.
  const retried = page.waitForRequest(BOOTSTRAP, { timeout: 10_000 })
  await page.getByRole('button', { name: '다시 시도' }).click()
  await retried
  await expect(page.locator('.map-error')).toBeVisible()
  // 목록 계속은 지도 오류를 닫지 않고 일정 목록으로 초점을 옮긴다.
  await page.getByRole('button', { name: '일정 목록 계속' }).click()
  await expect(list).toBeFocused()
  await expect(list).toContainText('장애 속 좌표 카페')
  // 지도가 실패해도 일정 순서를 바꾸고 저장할 수 있어야 한다.
  await list.getByRole('button', { name: '위로 이동' }).nth(1).click()
  await saved(page)

  const modes: Array<[string, (route: Route) => Promise<void> | void]> = [
    ['429', route => route.fulfill({ status: 429, contentType: 'text/plain', body: 'quota' })],
    ['network', route => route.abort()],
  ]
  for (const [label, handler] of modes) {
    await page.unroute(GOOGLE)
    await page.route(GOOGLE, handler)
    await page.reload()
    await expect(page.getByText('Google 지도를 불러오지 못했어요'), `${label} 오류 안내`).toBeVisible({ timeout: 20_000 })
    await expect(list, `${label} 후 일정 유지`).toContainText('장애 속 좌표 카페')
    await expect(list, `${label} 후 두번째 일정 유지`).toContainText('장애 속 두번째 식당')
  }

  expect(googleCalls.length, 'Google 지도 요청은 실제로 발생해야 한다').toBeGreaterThan(0)
  expect(fallback, `금지 Provider 요청: ${fallback.join(', ')}`).toEqual([])
})
