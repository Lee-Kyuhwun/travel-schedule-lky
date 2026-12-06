/**
 * @file map-google.spec.ts — Google Maps 복구 회귀
 *
 * design fixture(로그인·DB 없이 AppState 주입)로 실제 Google Maps 렌더, 일정·숙소 마커,
 * 금지 Provider/자동 POI 요청 0회, 카테고리 변경 시 카메라 유지를 확인한다.
 * Google API 키·네트워크가 없는 환경에서는 이 파일이 실패한다(다른 Provider로 우회하지 않는다).
 */
import { expect, test, type Page } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })

async function install(page: Page, forbidden: string[], google: string[]) {
  await page.addInitScript(state => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = state
  }, DESIGN_STATE)
  page.on('request', request => {
    const url = request.url()
    if (/maps\.googleapis\.com|maps\.google\.com/.test(url)) google.push(url)
    // 카테고리 칩·'이 지역 찾기'를 누른 저장 장소 조회(cat=)는 사용자 요청이라 허용, 그 밖의 nearby-pois 는 자동 POI 로 본다.
    if (/api\/v1\/nearby-pois/.test(url) && /[?&]cat=/.test(url)) return
    if (/openfreemap|maplibre|leaflet|tile\.openstreetmap|api\/v1\/nearby-pois|api\/v1\/poi-lookup/i.test(url)) forbidden.push(url)
  })
}

/** 테스트 전용: GoogleMap 의 map ref와 그려진 마커/경로 ref를 읽는다. */
const drawnStats = (page: Page) => page.evaluate(() => {
  const el = document.querySelector('.map-canvas')
  if (!el) return null
  const key = Object.keys(el).find(name => name.startsWith('__reactFiber$'))
  let fiber = key ? (el as unknown as Record<string, { type?: { name?: string }; return: unknown; memoizedState: unknown }>)[key] : null
  while (fiber && fiber.type?.name !== 'MapCanvas') fiber = fiber.return as typeof fiber
  const hooks = fiber?.memoizedState as { next?: unknown } | undefined
  const drawn = (hooks?.next as { next?: { memoizedState?: { current?: unknown[] } } } | undefined)?.next?.memoizedState?.current ?? []
  return {
    markers: drawn.filter(item => Boolean(item && typeof item === 'object' && 'marker' in item)).length,
    lines: drawn.filter(item => Boolean(item && typeof item === 'object' && 'line' in item)).length,
  }
})

/** 테스트 전용: GoogleMap 의 map ref(useRef)를 읽어 실제 카메라 값을 확인한다. */
const camera = (page: Page) => page.evaluate(() => {
  const el = document.querySelector('.map-canvas')
  if (!el) return null
  const key = Object.keys(el).find(name => name.startsWith('__reactFiber$'))
  let fiber = key ? (el as unknown as Record<string, { type?: { name?: string }; return: unknown; memoizedState: unknown }>)[key] : null
  while (fiber && fiber.type?.name !== 'MapCanvas') fiber = fiber.return as typeof fiber
  let hook = fiber?.memoizedState as { next?: unknown; memoizedState?: { current?: { getCenter?: () => { lat: () => number; lng: () => number }; getZoom?: () => number } } } | undefined
  hook = hook?.next as typeof hook
  const map = hook?.memoizedState?.current
  const center = map?.getCenter?.()
  return center && map?.getZoom ? { lat: center.lat(), lng: center.lng(), zoom: map.getZoom() } : null
})

test('Google 지도·일정 핀이 렌더되고 금지 Provider/자동 POI 요청이 0회다', async ({ page }) => {
  const forbidden: string[] = []
  const google: string[] = []
  await install(page, forbidden, google)
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)

  await expect(page.locator('.map-canvas .gm-style')).toBeVisible({ timeout: 30_000 })
  await expect.poll(() => page.locator('.gm-pin').count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(20)
  // 일정 번호 핀 20곳과 숙소 침대 핀 2곳이 함께 그려진다.
  await expect(page.locator('.gm-pin .pin')).toHaveCount(20)
  await expect(page.locator('.gm-pin .lpin')).toHaveCount(2)
  expect(google.some(url => /maps\.googleapis\.com\/maps/.test(url)), 'Google 지도/타일 요청').toBe(true)

  // 지도 객체에 마커 22개와 일차 경로 Polyline이 실제로 붙어 있다.
  const stats = await drawnStats(page)
  expect(stats).not.toBeNull()
  expect(stats!.markers).toBeGreaterThanOrEqual(22)
  expect(stats!.lines).toBeGreaterThan(0)

  // 동선 최적화는 원본을 유지하다가 적용할 때만 순서를 바꾸고, 경로·마커를 다시 그린다.
  // 모바일 fixture 에서는 하단 내비가 시트 하단 버튼을 가려 적용 클릭을 검증하지 않는다.
  if (test.info().project.name !== 'mobile') {
    await page.getByRole('button', { name: '동선 최적화' }).first().click()
    const optimizer = page.getByRole('dialog', { name: '동선 최적화' })
    await expect(optimizer).toBeVisible()
    const apply = optimizer.getByRole('button', { name: /순서 적용/ })
    await expect(apply).toBeEnabled({ timeout: 15_000 })
    await apply.click()
    await expect(optimizer).toBeHidden()
    await expect(page.locator('.gm-pin .pin')).toHaveCount(20)
    const afterOptimize = await drawnStats(page)
    expect(afterOptimize!.lines).toBeGreaterThan(0)
  }

  // 모바일 일정 화면은 카테고리 칩이 숨겨져 있으므로 데스크톱에서만 카메라를 검사한다.
  if (test.info().project.name !== 'mobile') {
    const before = await camera(page)
    expect(before, 'Google 지도 카메라').not.toBeNull()

    // 카테고리 변경은 저장 장소 조회만 하고 지도 카메라를 흔들지 않는다.
    await page.getByRole('button', { name: '카페', exact: true }).click()
    await page.waitForTimeout(1200)
    const after = await camera(page)
    expect(after).not.toBeNull()
    expect(after!.lat).toBeCloseTo(before!.lat, 5)
    expect(after!.lng).toBeCloseTo(before!.lng, 5)
    expect(after!.zoom).toBe(before!.zoom)
  }

  // 지도 이동·확대 뒤에도 자동 POI 조회가 없어야 한다.
  const map = page.locator('.map-canvas')
  const box = await map.boundingBox()
  if (box) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.wheel(0, -500)
    await page.waitForTimeout(800)
  }

  expect(forbidden, `금지 Provider/자동 POI 요청: ${forbidden.join(', ')}`).toEqual([])
  await expect(page.locator('.map-canvas .gm-style')).toBeVisible()

  // Galaxy Z Fold 외부(344)·내부 세로(673)·내부 가로(841)에서도 지도와 일정 핀이 유지된다.
  for (const viewport of [{ width: 344, height: 882 }, { width: 673, height: 841 }, { width: 841, height: 701 }]) {
    await page.setViewportSize(viewport)
    await expect(page.locator('.map-canvas .gm-style')).toBeVisible()
    await expect(page.locator('.gm-pin .pin')).toHaveCount(20)
  }
})
