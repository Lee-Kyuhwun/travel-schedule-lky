import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { COORD_TTL_DAYS, coordFresh, kansaiByPlaceId, kansaiInView, searchKansaiPlaces, type KansaiPlace } from './kansaiPlaces.ts'

const list = JSON.parse(readFileSync(new URL('./kansaiPlaces.json', import.meta.url), 'utf8')) as KansaiPlace[]
// 검색 테스트는 데이터 확인일 기준 시각으로 고정한다 (실제 날짜와 무관하게 동작 검증).
const AT = Date.parse('2026-12-09T00:00:00Z')

test('내장 간사이 데이터: 명소·거점·맛집·탐닉 1,409곳, ID·Place ID 중복 없음, 좌표 유효, Google 평점·영어 이름 없음', () => {
  assert.equal(list.length, 1409)
  assert.equal(new Set(list.map(x => x.id)).size, list.length)
  assert.equal(new Set(list.map(x => x.p)).size, list.length)
  // 맛집은 타베로그·OSM 좌표라 만료일(d)이 없고, Google 좌표(명소·거점·탐닉)는 모두 확인일이 있다
  assert.equal(list.filter(x => x.id.startsWith('gourmet_')).every(x => !x.d && x.p.startsWith('pinlog-')), true)
  assert.equal(list.filter(x => !x.id.startsWith('gourmet_')).every(x => !!x.d), true)
  assert.ok(list.every(x => x.lat > 33 && x.lat < 36 && x.lng > 134 && x.lng < 137))
  assert.ok(list.every(x => !('r' in x) && !('n' in x) && !('en' in x)))
})

// Google 약관: 좌표는 최대 30일. 이 테스트가 실패하면 scripts/import-kansai-places.mjs 로 갱신하거나 데이터를 지운다.
test(`내장 간사이 좌표는 확인일로부터 ${COORD_TTL_DAYS}일 이내 (Google 약관)`, () => {
  const stale = list.filter(x => !coordFresh(x))
  assert.deepEqual([...new Set(stale.map(x => x.d))], [])
})

test('나라역 검색: 한국어·일본어 이름으로 역을 찾고 역은 카테고리 없음', () => {
  const ko = searchKansaiPlaces(list, '나라역', 8, AT)
  assert.ok(ko.some(p => p.name === '긴테쓰나라역'))
  assert.ok(ko.every(p => p.minimal && p.country === 'JP' && p.rating === undefined))
  const ja = searchKansaiPlaces(list, '近鉄奈良駅', 8, AT)
  assert.equal(ja[0].name, '긴테쓰나라역')
  assert.equal(ja[0].cat, undefined)
})

test('완전 일치가 먼저 오고, 1글자·무관 검색은 빈 결과, 30일 지난 좌표는 제외', () => {
  assert.equal(searchKansaiPlaces(list, '오사카역', 8, AT)[0].name, '오사카역')
  assert.deepEqual(searchKansaiPlaces(list, '역', 8, AT), [])
  assert.deepEqual(searchKansaiPlaces(list, '존재하지않는장소xyz', 8, AT), [])
  assert.deepEqual(searchKansaiPlaces(list, '오사카역', 8, Date.parse('2027-02-01T00:00:00Z')), [])
})

test('단어 순서가 달라도·도시 이름이 붙어도 찾는다 (교토 요도바시)', () => {
  const hit = searchKansaiPlaces(list, '교토 요도바시', 8, AT)
  // 이름에 '교토 요도바시'가 그대로 있는 탐닉 가게(사시스 교토 요도바시점)도 함께 나온다
  assert.ok(hit.some(p => p.name === '요도바시 카메라 멀티미디어 교토'))
  assert.ok(!hit.some(p => p.name.includes('우메다')))
  // 도시 이름만으로는 그 도시 전체를 돌려주지 않는다
  assert.deepEqual(searchKansaiPlaces(list, '교토 오사카', 8, AT), [])
})

test('맛집·탐닉도 이름으로 찾고 음식 카테고리를 붙인다. 맛집 좌표는 만료되지 않는다', () => {
  const gourmet = searchKansaiPlaces(list, '하시모토야', 8, AT)
  assert.equal(gourmet[0]?.id, 'pinlog-kansai-gourmet-osaka-hashimotoya')
  assert.equal(gourmet[0]?.cat, 'restaurant')
  assert.equal(searchKansaiPlaces(list, '하시모토야', 8, Date.parse('2030-01-01T00:00:00Z'))[0]?.id, 'pinlog-kansai-gourmet-osaka-hashimotoya')
  const tamnik = searchKansaiPlaces(list, '와규 료테이 분고', 8, AT)
  assert.equal(tamnik[0]?.id, 'ChIJY4asrzoJAWAR2IXEH8vruGk')
})

test('만료된 내장 좌표는 Google 검색이 갱신한 30일 좌표 캐시 값으로 다시 쓴다', () => {
  const later = Date.parse('2027-02-01T00:00:00Z')
  const station = list.find(x => x.ko === '오사카역')!
  const hit = searchKansaiPlaces(list, '오사카역', 8, later, id => (id === station.p ? { lat: 34.7, lng: 135.49 } : null))
  assert.equal(hit.length, 1)
  assert.deepEqual([hit[0].id, hit[0].lat, hit[0].lng], [station.p, 34.7, 135.49])
})

test('이 지역 찾기: 지도 영역 안 같은 카테고리의 첨부 데이터만, 최대 개수 안에서 고르게', () => {
  const nara = { north: 34.69, south: 34.68, east: 135.84, west: 135.82 }
  const food = kansaiInView(list, 'restaurant', nara, AT)
  assert.ok(food.length > 0)
  assert.ok(food.every(p => p.cat === 'restaurant' && p.lat <= nara.north && p.lat >= nara.south && p.lng <= nara.east && p.lng >= nara.west))
  // 타베로그 맛집(만료 없음)이 들어 있고 음식 종류 아이콘을 붙인다
  assert.ok(food.some(p => p.id.startsWith('pinlog-kansai-gourmet-')))
  const osaka = { north: 34.75, south: 34.6, east: 135.6, west: 135.4 }
  const many = kansaiInView(list, 'restaurant', osaka, AT, 10)
  assert.ok(many.length <= 10 && many.length > 0)
  assert.equal(kansaiInView(list, 'restaurant', { north: 0, south: -1, east: 1, west: 0 }, AT).length, 0)
  const ramen = kansaiInView(list, 'restaurant', { north: 35.1, south: 34.5, east: 136, west: 135.3 }, AT, 2000).find(p => p.address.includes('라멘'))
  assert.equal(ramen?.cuisine, 'ramen')
})

test('맛집은 타베로그 점수·리뷰 수·매장 URL 을 결과에 싣는다 (평점 없음 방지)', () => {
  const [p] = searchKansaiPlaces(list, '하시모토야', 1, AT)
  assert.equal(p.tabelogScore, 4.03)
  assert.equal(p.tabelogReviews, 752)
  assert.match(p.tabelogUrl ?? '', /^https:\/\/tabelog\.com\//)
  assert.equal(list.filter(x => x.p.startsWith('pinlog-kansai-gourmet-') && x.ts == null).length, 0)
  assert.ok(list.every(x => x.p.startsWith('pinlog-kansai-gourmet-') || x.ts == null))
})

test('kansaiByPlaceId: 지도 기본 아이콘의 Place ID 가 첨부 데이터에 있으면 누른 좌표로 장소를 만든다', async () => {
  const { default: list } = await import('./kansaiPlaces.json', { with: { type: 'json' } })
  const at = { lat: 34.9677, lng: 135.7792 }
  const p = kansaiByPlaceId(list as KansaiPlace[], 'ChIJIW0uPRUPAWAR6eI6dRzKGns', at)
  assert.equal(p?.name, '후시미 이나리 다이샤')
  assert.equal(p?.nativeName, '伏見稲荷大社')
  assert.deepEqual([p?.lat, p?.lng], [at.lat, at.lng])
  assert.equal(kansaiByPlaceId(list as KansaiPlace[], 'ChIJ-없는-장소', at), null)
})
