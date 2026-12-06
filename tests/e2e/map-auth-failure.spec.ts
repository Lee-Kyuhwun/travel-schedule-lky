import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })

// Google 은 키 인증·하루 할당량 실패를 스크립트 로드 '뒤' gm_authFailure 로 알린다.
// 그때 앱이 '준비 완료' 상태로 남아 빈 지도 안내를 덮어 쓰지 않고, 대체 지도·원인 안내로 바뀌어야 한다.
test('지도 생성 뒤 gm_authFailure 가 오면 대체 지도와 원인 안내를 보여준다', async ({ page }) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  // 실제 키를 쓰지 않는 최소 SDK 스텁: 로드 콜백 → 잠시 뒤 인증 실패.
  await page.route('**/maps.googleapis.com/maps/api/js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      // 어떤 메서드를 불러도 아무것도 하지 않는 객체(지도·마커·경계 공용).
      const noop = () => new Proxy(() => {}, { get: (t, k) => k === 'then' ? undefined : noop(), apply: () => undefined, construct: () => noop() })
      window.google = { maps: Object.assign(noop(), { importLibrary: async () => ({}) }) }
      window.__pinlogGm()
      setTimeout(() => window.gm_authFailure(), 300)
    `,
  }))
  await page.route(/tile\.openstreetmap\.org/, route => route.abort())
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)
  // 일정 좌표가 있으므로 오류 카드 대신 대체 지도 + 원인 안내. 빈 지도 안내는 없어야 한다.
  const notice = page.locator('.map-state.is-fallback')
  await expect(notice).toContainText('하루 사용량 한도')
  await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status', 'error')
  await expect(page.locator('.map-fallback .pin').first()).toBeVisible()
  await expect(page.locator('.map-empty')).toHaveCount(0)
  await expect(notice.getByRole('link', { name: '외부 지도 열기 ↗' })).toHaveAttribute('href', /google\.com\/maps/)
})

// 대체 지도에서도 카테고리 검색은 '지금 보이는 대체 지도 영역'으로 DB 를 조회하고, 결과 핀이 그 지도 위에 보여야 한다.
// (2026-12-06 버그: 대체 지도가 영역을 알리지 않아 다른 지역을 검색했고 결과 핀이 화면 밖에 그려짐)
test('대체 지도에서 카테고리 검색 결과 핀이 보이는 영역 안에 뜬다', async ({ page }, info) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  await page.route('**/maps.googleapis.com/**', route => route.abort())
  await page.route(/tile\.openstreetmap\.org/, route => route.abort())
  // 저장 장소 API 스텁: 요청 영역의 중앙 근처에 카페 3곳을 돌려준다(영역이 맞으면 핀이 화면 안에 있다).
  const boxes: Record<string, number>[] = []
  await page.route('**/api/v1/nearby-pois*', route => {
    const q = new URL(route.request().url()).searchParams
    const box = Object.fromEntries(['north', 'south', 'east', 'west'].map(k => [k, Number(q.get(k))]))
    boxes.push(box)
    const lat = (box.north + box.south) / 2, lng = (box.east + box.west) / 2
    return route.fulfill({ json: { items: [0, 1, 2].map(i => ({ key: `e2e-cafe-${i}`, name: `대체 지도 카페 ${i}`, kind: 'cafe', tag: '카페', area: '테스트', lat: lat + i * 0.001, lng: lng + i * 0.001 })) } })
  })
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)
  await expect(page.locator('.map-fallback .pin').first()).toBeVisible()
  // 안내가 지도를 가리지 않게 닫고, 모바일은 검색 컨트롤이 '탐색' 화면에 있다.
  await page.getByRole('button', { name: '안내 닫기' }).click()
  if (info.project.name === 'mobile') await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '탐색', exact: true }).click()
  await page.getByRole('group', { name: '카테고리' }).first().getByRole('button', { name: /카페/ }).click()
  await expect.poll(() => boxes.length).toBeGreaterThan(0)
  // 요청 영역이 대체 지도에 실제로 보이는 영역과 같다(중앙이 지도 안).
  const pins = page.locator('.map-fallback .rpin')
  await expect(pins).toHaveCount(3)
  const map = await page.locator('.map-fallback').boundingBox()
  for (const pin of await pins.all()) {
    const b = await pin.boundingBox()
    expect(b && map && b.x >= map.x && b.x <= map.x + map.width && b.y >= map.y && b.y <= map.y + map.height).toBe(true)
  }
})
