/**
 * @file db-first-getplace.spec.ts — 저장된 장소는 Google GetPlace 없이 DB 로만 보인다
 *
 * 준비: 로컬 Supabase REST 로 테스트 계정과 저장 장소 30곳(2일, 별칭 15곳·카탈로그 매칭·이름 없음)
 *   여행 2개를 만든다. Google SDK 는 스텁이며 Place.fetchFields·검색 호출을 window.__placesCalls 에 기록한다.
 * 확인: 진입·10회 새로고침·일차 전환·지도·상세 열기·같은 장소를 담은 두 번째 여행 = GetPlace 0회.
 *   사용자가 '이름 불러오기'를 두 번 연달아 눌러도 장소당 외부 호출은 1회(single-flight).
 *   Google SDK 가 아예 실패해도 저장 이름이 보인다.
 */
import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

const env = Object.fromEntries(fs.readFileSync('.env.local', 'utf8').split('\n')
  .map(l => /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(l)).filter(Boolean)
  .map(m => [m![1], m![2].replace(/^["']|["']$/g, '').trim()]))
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const PASSWORD = 'e2e-db-first-1234'

type Calls = { __placesCalls?: string[] }

/** Google Maps JS 스텁: GetPlace(fetchFields)·검색 호출을 기록한다. */
async function stubGoogle(page: Page) {
  // 새로고침해도 호출 기록이 사라지지 않게 sessionStorage 에 누적한다.
  await page.addInitScript(() => { ;(window as Window & Calls).__placesCalls = JSON.parse(sessionStorage.getItem('__pc') ?? '[]') })
  await page.route(/tile\.openstreetmap\.org/, route => route.abort())
  await page.route('**/maps.googleapis.com/maps/api/js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      const calls = window.__placesCalls
      const noop = () => new Proxy(() => {}, { get: (t, k) => k === 'then' ? undefined : noop(), apply: () => undefined, construct: () => noop() })
      const partial = obj => new Proxy(obj, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : noop() })
      const b = { north: 34.70, south: 34.64, east: 135.53, west: 135.47 }
      class FakeMap {
        constructor(el) { this.el = el }
        addListener(name, cb) { if (name === 'idle') setTimeout(cb, 50); return { remove() {} } }
        getBounds() { return { toJSON: () => b, contains: () => true } }
        getCenter() { return { toJSON: () => ({ lat: 34.67, lng: 135.5 }) } }
        getZoom() { return 14 }
        setZoom() {} fitBounds() {} panTo() {} panBy() {} setCenter() {} setOptions() {}
      }
      // 마커 위 미리보기 카드용 최소 OverlayView: 지도 div 에 붙이고 고정 위치에 그린다.
      class OverlayView {
        static preventMapHitsAndGesturesFrom() {}
        setMap(m) { if (!m) { this.onRemove?.(); return } this.map = m; this.onAdd?.(); this.draw?.() }
        getPanes() { return { floatPane: this.map.el } }
        getProjection() { return { fromLatLngToDivPixel: () => ({ x: 180, y: 240 }) } }
      }
      class Place {
        constructor(o) { this.id = o.id; this.lang = o.requestedLanguage }
        async fetchFields() {
          calls.push('fetchFields:' + this.id + ':' + this.lang)
          sessionStorage.setItem('__pc', JSON.stringify(calls))
          await new Promise(r => setTimeout(r, 300))
          this.displayName = '구글 이름 ' + this.id.slice(-2)
          this.formattedAddress = '오사카'
          this.location = { lat: () => 34.67, lng: () => 135.5 }
          this.types = ['restaurant']
          return { place: this }
        }
        static async searchNearby() { calls.push('searchNearby'); return { places: [] } }
        static async searchByText() { calls.push('searchByText'); return { places: (window.__searchResult ?? []).map(x => ({ ...x, location: { lat: () => x.lat, lng: () => x.lng } })) } }
      }
      const places = partial({ Place, SearchNearbyRankPreference: {} })
      class LatLngBounds { extend() { return this } }
      window.google = { maps: partial({ Map: FakeMap, OverlayView, LatLngBounds, importLibrary: async name => name === 'places' ? places : ({}) }) }
      window.__pinlogGm()
    `,
  }))
}

async function rest(path: string, body: unknown, token?: string) {
  const res = await fetch(`${URL_}${path}`, {
    method: 'POST',
    headers: { apikey: KEY, 'Content-Type': 'application/json', Authorization: `Bearer ${token ?? KEY}` },
    body: JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${path} ${res.status} ${text.slice(0, 200)}`)
  return text ? JSON.parse(text) : null
}

/** 일정(지도) 화면을 직접 연다. 같은 문서의 해시 이동이 무시되지 않게 새로 읽는다. */
async function openPlan(page: Page, id: string) {
  await page.goto(`/#/trip/${id}/plan`)
  await page.reload()
}

const calls = (page: Page) => page.evaluate(() => (window as Window & Calls).__placesCalls ?? [])

async function signIn(page: Page, email: string) {
  await page.goto('/login?account=1')
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.waitForURL(url => !url.pathname.startsWith('/login'))
}

test('저장 장소 30곳 여행: 진입·새로고침·일차 전환·상세·재사용에서 GetPlace 0회', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '네트워크 계약 검증은 데스크톱 1회로 충분')
  test.setTimeout(240_000)
  const email = `db-first-${Date.now()}@example.com`
  const { access_token: token } = await rest('/auth/v1/signup', { email, password: PASSWORD }) as { access_token: string }
  // 자체 카탈로그(OSM·편집 추천)와 연결된 Place ID: 이전 RPC 가 이름·좌표를 스냅샷으로 채운다.
  const catalog = await (await fetch(`${URL_}/rest/v1/curated_place_ids?select=place_id&limit=5`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  })).json() as { place_id: string }[]
  const ids = Array.from({ length: 30 }, (_, i) => catalog[i]?.place_id ?? `ChIJdbFirstTest${String(i).padStart(4, '0')}`)
  // 0~4: 카탈로그 장소, 5~19: 사용자 별칭(사용자 입력), 20~29: 이름 없음
  const item = (id: string, i: number) => ({ id: randomUUID(), kind: 'place', placeId: id, ...(i >= 5 && i < 20 ? { alias: `저장 장소 ${i}` } : {}) })
  const trip = (name: string) => ({
    id: randomUUID(), name, city: '오사카', start: '2027-11-01', end: '2027-11-02',
    days: [ids.slice(0, 15).map((id, i) => item(id, i)), ids.slice(15).map((id, i) => item(id, i + 15))],
    stays: [], flights: [], checklist: [], shopping: [],
  })
  const first = trip('DB 우선 여행')
  const second = trip('같은 장소 두 번째 여행')
  await rest('/rest/v1/rpc/save_trip', { p: first }, token)
  await rest('/rest/v1/rpc/save_trip', { p: second }, token)

  await stubGoogle(page)
  await signIn(page, email)

  // ① 진입 + 10회 새로고침
  await openPlan(page, first.id)
  await expect(page.getByText('저장 장소 5', { exact: true }).first()).toBeVisible()
  for (let i = 0; i < 10; i++) {
    await page.reload()
    await expect(page.getByText('저장 장소 5', { exact: true }).first()).toBeVisible()
    // 화면이 뜬 뒤 비동기로 나가는 자동 조회까지 기다린다 (이전 구조는 이 사이 6~10회 호출).
    await page.waitForTimeout(700)
  }
  expect(await calls(page)).toEqual([])

  // ② 일차 전환 (지도 핀 갱신 포함)
  await page.getByRole('tab', { name: /2일차/ }).first().click()
  await expect(page.getByText('저장 장소 15', { exact: true }).first()).toBeVisible()
  await page.waitForTimeout(1500)
  expect(await calls(page)).toEqual([])
  await page.getByRole('tab', { name: /1일차/ }).first().click()
  // ③ 상세 카드 열기: 자동 GetPlace 없음, 요청 버튼만 보인다
  // 카탈로그에서 이름·좌표를 채운 첫 장소(핀 1)의 카드를 연다.
  await page.locator('.e-list .row .card').first().click()
  // 마커 위 미리보기 카드 → '자세히 보기'로 전체 화면 상세. 뒤로가기는 상세만 닫는다.
  const peek = page.locator('.map-peek')
  await expect(peek).toBeVisible()
  await peek.getByRole('button', { name: '자세히 보기', exact: true }).click()
  await expect(page.getByRole('dialog', { name: '장소 상세' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Google 정보 불러오기' }).first()).toBeVisible()
  await page.waitForTimeout(800)
  expect(await calls(page)).toEqual([])
  await page.goBack()
  await expect(page.getByRole('dialog', { name: '장소 상세' })).toHaveCount(0)
  await expect(peek).toBeVisible()

  // ④ 같은 장소를 담은 다른 여행: DB 재사용으로 0회
  await openPlan(page, second.id)
  await expect(page.getByText('저장 장소 5', { exact: true }).first()).toBeVisible()
  await page.waitForTimeout(800)
  expect(await calls(page)).toEqual([])

  // ⑤ 사용자가 명시적으로 이름을 요청: 연달아 눌러도 장소당 1회 (single-flight)
  await page.getByRole('tab', { name: /2일차/ }).first().click()
  const load = page.getByRole('button', { name: /Google에서 이름 불러오기/ })
  await expect(load).toBeVisible()
  await Promise.all([load.click(), load.click().catch(() => {})])
  await expect.poll(async () => (await calls(page)).length).toBeGreaterThan(0)
  await page.waitForTimeout(1000)
  const got = await calls(page)
  expect(got.every(c => c.startsWith('fetchFields:'))).toBe(true)
  expect(new Set(got).size).toBe(got.length)
  expect(got.length).toBeLessThanOrEqual(10)
})

test('Google SDK 가 실패해도 저장된 일정 이름이 보인다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '데스크톱 1회')
  const email = `db-first-off-${Date.now()}@example.com`
  const { access_token: token } = await rest('/auth/v1/signup', { email, password: PASSWORD }) as { access_token: string }
  const t = {
    id: randomUUID(), name: '구글 장애 여행', city: '오사카', start: '2027-11-01', end: '2027-11-01',
    days: [[{ id: randomUUID(), kind: 'place', placeId: 'ChIJdbFirstOffline01', alias: '장애 중 저장 장소' }]],
    stays: [], flights: [], checklist: [], shopping: [],
  }
  await rest('/rest/v1/rpc/save_trip', { p: t }, token)
  await page.route('**/maps.googleapis.com/**', route => route.abort())
  await page.route(/tile\.openstreetmap\.org/, route => route.abort())
  await signIn(page, email)
  await openPlan(page, t.id)
  await expect(page.getByText('장애 중 저장 장소', { exact: true }).first()).toBeVisible()
})

test('Google 검색 결과를 일정에 넣으면 이름이 DB 에 저장돼 새로고침 뒤에도 보인다 (GetPlace 0회)', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '데스크톱 1회')
  const email = `db-first-add-${Date.now()}@example.com`
  const { access_token: token } = await rest('/auth/v1/signup', { email, password: PASSWORD }) as { access_token: string }
  const t = {
    id: randomUUID(), name: '검색 추가 여행', city: '오사카', start: '2027-11-01', end: '2027-11-01',
    days: [[]], stays: [], flights: [], checklist: [], shopping: [],
  }
  await rest('/rest/v1/rpc/save_trip', { p: t }, token)
  await stubGoogle(page)
  // 텍스트 검색이 결과 1건을 돌려주게 한다 (Google 콘텐츠 형태의 가짜 응답).
  await page.addInitScript(() => {
    ;(window as Window & { __searchResult?: unknown }).__searchResult = [{
      id: 'ChIJsearchAddTest0001', displayName: '검색 라멘집', formattedAddress: '오사카 난바',
      lat: 34.666, lng: 135.501, types: ['restaurant'], primaryType: 'ramen_restaurant',
    }]
  })
  await signIn(page, email)
  await openPlan(page, t.id)
  const box = page.getByPlaceholder('가게·관광지·주소 검색').first()
  await box.fill('라멘')
  await box.press('Enter')
  await expect(page.getByText('검색 라멘집').first()).toBeVisible()
  await page.getByRole('button', { name: '+ 일정 추가' }).first().click()
  await page.getByRole('button', { name: '이 날짜에 추가' }).click()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  // 이름이 화면 캐시가 아니라 DB(itinerary_items.alias)에 들어갔는지 직접 확인한다.
  const rows = await (await fetch(`${URL_}/rest/v1/itinerary_items?trip_id=eq.${t.id}&select=alias`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  })).json() as { alias: string | null }[]
  expect(rows.map(r => r.alias)).toEqual(['검색 라멘집'])
  for (let i = 0; i < 2; i++) {
    await page.reload()
    await expect(page.locator('.e-list .row .card b').first()).toHaveText('검색 라멘집')
  }
  expect((await calls(page)).filter(c => c.startsWith('fetchFields'))).toEqual([])
})

test('별칭 없이 들어간 기존 일정 장소도 이름을 한 번 불러오면 DB 에 저장돼 이후 GetPlace 0회', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '데스크톱 1회')
  const email = `db-first-old-${Date.now()}@example.com`
  const { access_token: token } = await rest('/auth/v1/signup', { email, password: PASSWORD }) as { access_token: string }
  const t = {
    id: randomUUID(), name: '기존 항목 여행', city: '오사카', start: '2027-11-01', end: '2027-11-01',
    days: [[{ id: randomUUID(), kind: 'place', placeId: 'ChIJoldNoAlias000042' }]], stays: [], flights: [], checklist: [], shopping: [],
  }
  await rest('/rest/v1/rpc/save_trip', { p: t }, token)
  await stubGoogle(page)
  await signIn(page, email)
  await openPlan(page, t.id)
  await page.getByRole('button', { name: /Google에서 이름 불러오기/ }).click()
  await expect(page.locator('.e-list .row .card b').first()).toHaveText('구글 이름 42')
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  await expect.poll(async () => (await (await fetch(`${URL_}/rest/v1/itinerary_items?trip_id=eq.${t.id}&select=alias`, {
    headers: { apikey: KEY, Authorization: `Bearer ${token}` },
  })).json() as { alias: string | null }[]).map(r => r.alias)).toEqual(['구글 이름 42'])
  const before = (await calls(page)).length
  await page.reload()
  await expect(page.locator('.e-list .row .card b').first()).toHaveText('구글 이름 42')
  await page.waitForTimeout(800)
  expect((await calls(page)).length).toBe(before)
})
