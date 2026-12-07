/**
 * @file map-saved-nearby.spec.ts — 지도 카테고리·'이 지역 찾기'는 Google 대신 저장 장소(DB)만 보여준다
 *
 * Google SDK 는 실제 키를 쓰지 않는 스텁(지도 idle 때 난바 주변 영역을 알려 준다).
 * Places 주변 검색(searchNearby) 이 호출되면 실패로 기록한다.
 */
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const PASSWORD = 'e2e-saved-nearby-1234'

test('카테고리 검색이 /api/v1/nearby-pois?cat= 의 저장 장소만 보여주고 Google 주변 검색을 하지 않는다', async ({ page }, info) => {
  // 난바(34.6655, 135.5013) 주변 약 2km 영역
  await page.addInitScript(() => {
    ;(window as Window & { __placesCalls?: string[] }).__placesCalls = []
  })
  await page.route(/tile\.openstreetmap\.org/, route => route.abort())
  await page.route('**/maps.googleapis.com/maps/api/js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      const calls = window.__placesCalls
      const noop = () => new Proxy(() => {}, { get: (t, k) => k === 'then' ? undefined : noop(), apply: () => undefined, construct: () => noop() })
      // 정한 속성은 그대로, 나머지는 아무것도 하지 않는 객체
      const partial = obj => new Proxy(obj, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : noop() })
      const b = { north: 34.675, south: 34.656, east: 135.512, west: 135.490 }
      class FakeMap {
        constructor(el) { this.l = {}; this.el = el; window.__pans = [] }
        addListener(name, cb) { if (name === 'idle') setTimeout(cb, 50); return { remove() {} } }
        getBounds() { return { toJSON: () => b, contains: () => true } }
        getCenter() { return { toJSON: () => ({ lat: 34.6655, lng: 135.5013 }) } }
        getZoom() { return 15 }
        setZoom() {} fitBounds() {} panTo() {} setCenter() {}
        panBy(dx, dy) { window.__pans.push([dx, dy]) }
      }
      // 마커 위 미리보기 카드: 지도 왼쪽 끝(x=10) 마커 위에 그려 카드가 잘리는 상황을 만든다.
      class OverlayView {
        static preventMapHitsAndGesturesFrom() {}
        setMap(m) { if (!m) { this.onRemove?.(); return } this.map = m; this.onAdd?.(); this.draw?.() }
        getPanes() { return { floatPane: this.map.el } }
        getProjection() { return { fromLatLngToDivPixel: () => ({ x: 10, y: 300 }) } }
      }
      const places = partial({ Place: partial({ searchNearby: async () => { calls.push('searchNearby'); return { places: [] } }, searchByText: async () => { calls.push('searchByText'); return { places: [] } } }), SearchNearbyRankPreference: {} })
      window.google = { maps: partial({ Map: FakeMap, OverlayView, importLibrary: async name => name === 'places' ? places : ({}) }) }
      window.__pinlogGm()
    `,
  }))
  const pois: string[] = []
  page.on('request', request => { if (request.url().includes('/api/v1/nearby-pois')) pois.push(request.url()) })

  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`saved-nearby-${info.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('저장 장소 찾기 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-10-01')
  await page.getByLabel('종료일').fill('2027-10-01')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true }).click()

  // 모바일은 검색 컨트롤이 '탐색' 화면에 있다.
  if (info.project.name === 'mobile') await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '탐색', exact: true }).click()
  // ① '이 지역 찾기' 버튼(지도 idle 뒤 표시) → 저장 장소 조회
  await page.locator('.map-find').click()
  await expect.poll(() => pois.find(url => url.includes('cat=')) ?? '').toMatch(/cat=\w+/)
  // DB 결과 카드에도 사진이 보인다: 첨부 실제 사진이나, 없으면 음식 종류 예시 사진(예시라고 밝힌다).
  await expect(page.locator('.pcard img.pd-pick-tile').first()).toBeVisible()
  // 외부(위키미디어) 사진이 실제로 내려와 그려졌는지 — 빈 상자 회귀 방지
  await expect.poll(() => page.locator('.pcard img.pd-pick-tile').first().evaluate(i => (i as HTMLImageElement).naturalWidth), { timeout: 15_000 }).toBeGreaterThan(0)
  await page.screenshot({ path: test.info().outputPath('db-results-photos.png') })
  // ② 카테고리 칩 → 카페 저장 장소
  await page.getByRole('group', { name: '카테고리' }).first().getByRole('button', { name: /카페/ }).click()
  await expect.poll(() => pois.find(url => url.includes('cat=cafe')) ?? '').toContain('cat=cafe')
  const hint = page.getByText('PINLOG에 저장한 장소 · 지도 화면 전체에서 고르게')
  await expect(hint).toBeVisible()
  // 결과가 화면 중심 한 구역에 몰리지 않고 지도 영역 3×3 칸 대부분에 퍼진다.
  const box = { north: 34.675, south: 34.656, east: 135.512, west: 135.490 }
  const res = await page.request.get(`/api/v1/nearby-pois?${new URLSearchParams({ ...Object.fromEntries(Object.entries(box).map(([k, v]) => [k, String(v)])), cat: 'restaurant', limit: '60' })}`)
  const { items } = await res.json() as { items: { lat: number; lng: number }[] }
  expect(items.length).toBe(60)
  const cells = new Set(items.map(p => `${Math.min(2, Math.floor((p.lat - box.south) / (box.north - box.south) * 3))}:${Math.min(2, Math.floor((p.lng - box.west) / (box.east - box.west) * 3))}`))
  expect(cells.size).toBeGreaterThanOrEqual(8)
  await expect(page.getByText('이 지역 저장된 카페').first()).toBeVisible()
  // 결과를 고르면 마커 바로 위에 작은 카드가 뜨고, 지도 왼쪽 끝에서 잘리면 지도를 밀어 카드를 보이게 한다.
  await page.locator('.pcard .pcard-main').first().click()
  const peek = page.locator('.map-peek')
  await expect(peek).toBeVisible()
  await expect(peek.getByRole('button', { name: '자세히 보기', exact: true })).toBeVisible()
  // 카드가 지도 왼쪽 끝에서 잘리지 않을 때까지 지도가 밀린다(Google·대체 지도 모두 같은 계약).
  await expect.poll(() => page.evaluate(() => {
    const c = document.querySelector('.map-peek')!.getBoundingClientRect()
    const b = (document.querySelector('.map-fallback') ?? document.querySelector('.map-canvas'))!.getBoundingClientRect()
    return Math.round(c.left - b.left)
  })).toBeGreaterThanOrEqual(0)
  await page.screenshot({ path: test.info().outputPath('peek.png') })
  // 미리보기 카드 접근성(WCAG 2.2 AA)
  const axe = await new AxeBuilder({ page }).include('.map-peek').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(axe.violations.map(v => v.id)).toEqual([])
  // Esc 로 닫는다.
  await peek.press('Escape')
  await expect(peek).toHaveCount(0)
  // Google 전용 표시(영업중 필터·평점 없음)는 저장 장소 결과에 나오지 않는다.
  await expect(page.getByRole('button', { name: '현재 영업중' })).toHaveCount(0)
  await expect(page.getByText('평점 없음')).toHaveCount(0)
  // 결과를 일정에 넣으면 저장된 이름으로 일정 행이 생긴다.
  const name = (await page.locator('.pcard b').first().innerText()).trim()
  await page.getByRole('button', { name: '+ 일정 추가' }).first().click()
  await page.getByRole('button', { name: '이 날짜에 추가' }).click()
  await page.getByRole('button', { name: '닫기', exact: true }).first().click().catch(() => {})
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true }).click()
  await expect(page.locator('.e-list .row .card b').first()).toHaveText(name)
  // 새로고침해도 '저장된 장소'가 아니라 같은 이름이 남는다 (자체 데이터 → 사용자 스냅샷, Google 호출 없음).
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  for (let i = 0; i < 2; i++) {
    await page.reload()
    await expect(page.locator('.e-list .row .card b').first()).toHaveText(name)
  }
  expect(await page.evaluate(() => (window as Window & { __placesCalls?: string[] }).__placesCalls)).toEqual([])
})
