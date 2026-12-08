/**
 * @file logic.test.ts — 도메인 로직 단위 테스트 (브라우저·DB 없이 실행)
 *
 * 역할: 기간 계산, 거리/구간, 정렬 제안, 유효성 검사, 숙소 일차처럼 화면과 무관한 규칙을 고정한다.
 * 실행: `npm test` (node --test). Jest 같은 설정·변환 없이 Node 가 TypeScript 를 직접 읽는다.
 * Java 대응: JUnit 의 순수 단위 테스트. Mockito/DB 없이 정적 함수만 검증하는 점이 같다.
 * 학습 문법: import(확장자 포함), test() 콜백, assert.equal/deepEqual, 구조 분해, 판별 유니온 픽스처.
 */

// node 내장 테스트 러너 가져오기 (JUnit 대용)
import test from 'node:test'
// assert: 단언 라이브러리 (JUnit Assertions 대용, strict = 엄격 비교)
import assert from 'node:assert/strict'
// 테스트 대상 함수/타입 import (Java의 static import, type = 타입 전용 import)
import {
  addDays, catOfTypes, placeDisplayName, cityTravelResults, cuisineLabelOf, cuisineOf, poiCuisineOf, dayCount, placeUrl, dirUrl, distance, fmtDist, legs, ratingLabel, resizeDays, moveItemsToDay, saveToVault, sortResults,
  freshIds, spreadPoints, evenOut, legacyShopTotal, stayDayIndexes, suggestOrder, tabelogLink, validateState, viewOf, isOpenNow, closedOnWeekday, weekdayOf, type AppState, type Item, type LatLng, type OpenPeriod, type PlaceInfo,
} from './logic.ts'
// 상세 이름 복사 목록 (클립보드 호출 없이 순수 함수만 테스트)
import { placeNameCopies } from './copy.ts'
import { coordOfTarget, placeInfoOfFocus, resolveMapFocus } from './lib/mapFocus.ts'

// at: 장소 id → 좌표 테스트용 고정 데이터 (Map<String, LatLng>)
const at: Record<string, LatLng> = { a: { lat: 0, lng: 0 }, near: { lat: 0, lng: 1 }, timed: { lat: 0, lng: 5 }, far: { lat: 0, lng: 9 }, b: { lat: 0, lng: 1 }, c: { lat: 0, lng: 2 } }
// coord: Item에서 좌표를 찾는 함수 (메모/없는 id는 null, ?. / ?? = null-safe / orElse)
const coord = (it: Item) => (it.kind === 'place' ? at[it.placeId] ?? null : null)
// place: 테스트용 장소 Item 팩토리 (스프레드로 time이 있을 때만 필드 추가)
const place = (placeId: string, time?: string): Item => ({ id: 'i-' + placeId, kind: 'place', placeId, ...(time ? { time } : {}) })
// memo: 테스트용 메모 Item 팩토리
const memo = (id: string): Item => ({ id, kind: 'memo', text: 'm' })
// info: 기본값 + 일부 덮어쓰기로 PlaceInfo 생성 (Partial = 일부 필드만, 빌더 패턴 비슷)
const info = (o: Partial<PlaceInfo>): PlaceInfo => ({ id: 'x', name: 'x', address: '', lat: 0, lng: 0, source: 'google', ...o })

// 음식 종류 판정: Google 세부 타입 → 아이콘 분류
// (ramen_restaurant 같은 타입은 실제 Places API 응답에서 온다)
test('음식 종류는 Google 세부 타입에서 판정한다', () => {
  assert.equal(cuisineOf(['ramen_restaurant']), 'ramen')
  assert.equal(cuisineOf(['sushi_restaurant', 'japanese_restaurant']), 'sushi')
  assert.equal(cuisineOf(['korean_restaurant', 'barbecue_restaurant']), 'bbq')
  assert.equal(cuisineOf(['italian_restaurant']), 'pizza')
  assert.equal(cuisineOf(['cafe']), 'coffee')
  assert.equal(cuisineOf(['cat_cafe']), 'coffee')
  assert.equal(cuisineOf(['cocktail_bar']), 'beer')
  assert.equal(cuisineOf(['bakery']), 'bread')
  assert.equal(cuisineOf(['seafood_restaurant']), 'fish')
  // 음식점이 아니면 분류하지 않는다 (아이콘은 카테고리 아이콘을 쓴다)
  assert.equal(cuisineOf(['shopping_mall']), undefined)
})

// 음식 종류 한글 표시: Google 공식 타입과 상호명의 명시된 음식만 쓴다.
test('음식 종류를 한국어로 구체적으로 표시한다', () => {
  // 이치란처럼 상호명에 음식이 없어도 공식 타입이 있으면 표시한다.
  assert.equal(cuisineLabelOf(['ramen_restaurant'], '一蘭 道頓堀店'), '라멘')
  // 이름이 타입보다 더 구체적이면 이름을 우선한다.
  assert.equal(cuisineLabelOf(['tonkatsu_restaurant'], '규카츠 모토무라'), '규카츠')
  assert.equal(cuisineLabelOf(['tonkatsu_restaurant'], '가츠동 전문점'), '가츠동')
  assert.equal(cuisineLabelOf(['sushi_restaurant', 'japanese_restaurant'], 'スシロー 難波'), '스시')
  // 넓은 타입과 세부 타입이 함께 오면 세부 라벨만 남긴다.
  assert.equal(cuisineLabelOf(['ramen_restaurant', 'tonkotsu_ramen_restaurant']), '돈코츠 라멘')
  assert.equal(cuisineLabelOf(['sushi_restaurant', 'kaiten_sushi_restaurant']), '회전초밥')
  assert.equal(cuisineLabelOf(['japanese_restaurant'], '回転寿司 スシロー'), '회전초밥')
  // 세부 타입이 여럿이면 대표 음식 두 개까지 간결하게 표시한다.
  assert.equal(cuisineLabelOf(['japanese_izakaya_restaurant', 'yakitori_restaurant'], '토리키조쿠'), '야키토리·이자카야')
  // Google 공식 타입에 없는 음식은 상호명에 있을 때만 보완한다.
  assert.equal(cuisineLabelOf(['japanese_restaurant'], '오코노미야키 미즈노'), '오코노미야키')
  // 공식 목록에 없어도 API가 세부 타입을 주면 그 타입을 근거로 쓴다.
  assert.equal(cuisineLabelOf(['okonomiyaki_restaurant'], '美津の'), '오코노미야키')
  assert.equal(cuisineLabelOf(['tempura_restaurant'], '天ぷら 一'), '텐푸라')
  // 확인할 수 없으면 포괄 라벨(일식·음식점)을 만들지 않는다.
  assert.equal(cuisineLabelOf(['japanese_restaurant'], '美津の'), undefined)
  assert.equal(cuisineLabelOf(['restaurant'], '미즈노'), undefined)
  // 장소/영업 형태일 뿐 음식 종류가 아닌 타입은 표시하지 않는다.
  assert.equal(cuisineLabelOf(['food_court'], '푸드코트'), undefined)
  // 카페·술집은 같은 이름의 카테고리를 반복하지 않는다.
  assert.equal(cuisineLabelOf(['cafe'], '카페 드 파리'), undefined)
  assert.equal(cuisineLabelOf(['coffee_shop'], '블루보틀'), '커피')
  // 국수처럼 넓은 타입은 라멘·우동 등 구체적인 라벨이 있으면 생략한다.
  assert.equal(cuisineLabelOf(['noodle_shop', 'ramen_restaurant']), '라멘')
  // 상호명의 음식 단어가 타입과 무관하면 타입을 신뢰한다.
  assert.equal(cuisineLabelOf(['ramen_restaurant'], '스시 카레'), '라멘')
  assert.equal(cuisineLabelOf(['japanese_curry_restaurant'], '카레'), '일본 카레')
})

// 현재 영업 여부: Google currentOpeningHours.periods 를 장소 현지 시각으로 계산
 test('영업 여부: 같은 날 영업 구간', () => {
  const periods: OpenPeriod[] = [{ open: { day: 1, hour: 9, minute: 0 }, close: { day: 1, hour: 17, minute: 0 } }]
  // 2026-01-05는 월요일. UTC 오프셋 0 기준 10시/18시.
  assert.equal(isOpenNow(periods, 0, Date.UTC(2026, 0, 5, 10, 0)), true)
  assert.equal(isOpenNow(periods, 0, Date.UTC(2026, 0, 5, 18, 0)), false)
  // 장소 시간대가 UTC-8이면 UTC 18시는 현지 10시라 영업 중이다.
  assert.equal(isOpenNow(periods, -480, Date.UTC(2026, 0, 5, 18, 0)), true)
})

 test('영업 여부: 자정을 넘는 영업 구간', () => {
  const periods: OpenPeriod[] = [{ open: { day: 1, hour: 22, minute: 0 }, close: { day: 2, hour: 2, minute: 0 } }]
  assert.equal(isOpenNow(periods, 0, Date.UTC(2026, 0, 5, 23, 0)), true)
  assert.equal(isOpenNow(periods, 0, Date.UTC(2026, 0, 6, 1, 0)), true)
  assert.equal(isOpenNow(periods, 0, Date.UTC(2026, 0, 6, 3, 0)), false)
})

 test('영업 여부: 영업시간이 없으면 확인 불가', () => {
  assert.equal(closedOnWeekday([{ open: { day: 1, hour: 9, minute: 0 }, close: { day: 1, hour: 17, minute: 0 } }], 2), true)
  assert.equal(closedOnWeekday([{ open: { day: 1, hour: 9, minute: 0 }, close: { day: 1, hour: 17, minute: 0 } }], 1), false)
  assert.equal(closedOnWeekday([{ open: { day: 0, hour: 0, minute: 0 }, close: null }], 3), false)
  assert.equal(closedOnWeekday(undefined, 3), undefined)
  assert.equal(weekdayOf('2026-12-09'), 3)
  assert.equal(isOpenNow([], 0), undefined)
  assert.equal(isOpenNow([{ open: { day: 1, hour: 9, minute: 0 }, close: null }], null), undefined)
})

// test(이름, 람다) = JUnit @Test 메서드
test('일차는 양 끝 날짜를 포함한다', () => {
  // assert.equal = assertEquals (일차 수는 양 끝 포함 3)
  assert.equal(dayCount('2026-12-11', '2026-12-13'), 3)
  // 같은 날이면 1일
  assert.equal(dayCount('2026-12-31', '2026-12-31'), 1)
  // 연말 + 1일 = 다음 해 1월 1일
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
})

// @Test: 거리 표기
test('거리 표기', () => {
  // 748m는 10m 단위 반올림되어 750m
  assert.equal(fmtDist(748), '직선 750m')
  // 2440m는 km 표기
  assert.equal(fmtDist(2440), '직선 2.4km')
  // 996m는 반올림되어 1.0km
  assert.equal(fmtDist(996), '직선 1.0km')
  // 두 좌표 사이 실제 거리 계산
  const d = distance({ lat: 34.6873, lng: 135.5262 }, { lat: 34.6687, lng: 135.5013 }) // 오사카성 → 도톤보리
  // assert.ok = assertTrue (약 3km 범위인지)
  assert.ok(d > 2800 && d < 3200, String(d))
})

// @Test: 구간 계산은 메모와 미해결 장소를 건너뜀
test('구간 거리는 메모와 정보를 못 불러온 장소를 건너뛴다', () => {
  // legs 결과 (좌표 없는 항목 사이에 낀 경우)
  const l = legs([place('a'), memo('m'), place('unresolved'), place('b')], coord)
  // deepEqual = assertEquals(리스트 비교): Boolean 변환 결과 확인
  assert.deepEqual(l.map(Boolean), [false, false, false, true])
  // 마지막 구간의 시작 인덱스가 0인지 확인 (l[3]! = non-null 단언)
  assert.equal(l[3]!.from, 0)
})

// @Test: 거리순 제안
test('거리순 제안: 첫 장소 기준, 시간 지정·메모는 제자리', () => {
  // 테스트 입력 목록 (시간 지정/메모 포함)
  const items = [place('a'), place('far'), memo('m'), place('timed', '12:00'), place('near')]
  // 기대 순서와 결과 id 목록 비교 (!. = null 아님 단언)
  assert.deepEqual(suggestOrder(items, coord)!.map(i => i.id), ['i-a', 'i-near', 'm', 'i-timed', 'i-far'])
  // 변경이 없으면 null
  assert.equal(suggestOrder([place('a'), place('b'), place('c')], coord), null)
  // 좌표 가진 항목이 없으면 null
  assert.equal(suggestOrder([memo('m')], coord), null)
})

// @Test: 길찾기 URL
test('길찾기 URL: 이름 + place ID, 이름이 없으면 좌표', () => {
  // 아래 기대 URL과 실제 결과 비교
  assert.equal(
    // 입력: 이름+placeId 있는 출발지, 좌표만 있는 도착지
    dirUrl({ lat: 1, lng: 2, name: '난바 라멘', placeId: 'ChIJabc' }, { lat: 3, lng: 4 }),
    // 기대 URL (한글은 퍼센트 인코딩)
    'https://www.google.com/maps/dir/?api=1&origin=%EB%82%9C%EB%B0%94%20%EB%9D%BC%EB%A9%98&origin_place_id=ChIJabc&destination=3%2C4')
})

// @Test: 음식 카테고리 정렬
test('음식 카테고리는 평점 → 평가 수 순, 평점 없음은 뒤로', () => {
  // 정렬 대상 샘플 목록 (평점 없음, 평점 동률/평가수 다름 포함)
  const list = [info({ id: 'none' }), info({ id: 'b', rating: 4.5, ratingCount: 10 }), info({ id: 'a', rating: 4.5, ratingCount: 900 }), info({ id: 'c', rating: 4.1, ratingCount: 5000 })]
  // cafe는 평점 → 평가수 순, 평점 없음 맨 뒤
  assert.deepEqual(sortResults(list, 'cafe').map(p => p.id), ['a', 'b', 'c', 'none'])
  // sight는 정렬 안 함 (입력 순서 유지)
  assert.deepEqual(sortResults(list, 'sight').map(p => p.id), ['none', 'b', 'a', 'c'])
  // 평점 라벨 포맷 (천단위 콤마)
  assert.equal(ratingLabel(info({ rating: 4.5, ratingCount: 1240 })), 'Google ★ 4.5 · 평가 1,240개')
  // 평점 없으면 "평점 없음"
  assert.equal(ratingLabel(info({})), '평점 없음')
})

// @Test: 타베로그 링크 규칙
test('타베로그 링크는 일본의 음식 카테고리에만, 확인된 URL 우선', () => {
  // 한국이면 null
  assert.equal(tabelogLink(info({ cat: 'cafe', country: 'KR' })), null)
  // 일본이어도 음식 카테고리 아니면 null
  assert.equal(tabelogLink(info({ cat: 'sight', country: 'JP' })), null)
  // 일본 음식점은 이름+지역으로 검색 URL
  // vs=1 이 없으면 타베로그가 검색어를 무시하고 전국 목록을 보여준다
  assert.equal(tabelogLink(info({ cat: 'bar', country: 'JP', name: 'A B', area: '大阪' })), 'https://tabelog.com/rstLst/?vs=1&sa=%E5%A4%A7%E9%98%AA&sk=A%20B')
  // 일본어 이름을 알면 그걸로 검색한다
  assert.equal(tabelogLink(info({ cat: 'bar', country: 'JP', name: '카니도라쿠', area: 'Osaka' }), { name: 'かに道楽 本店', area: '大阪' }), 'https://tabelog.com/rstLst/?vs=1&sa=%E5%A4%A7%E9%98%AA&sk=%E3%81%8B%E3%81%AB%E9%81%93%E6%A5%BD%20%E6%9C%AC%E5%BA%97')
  // 확인된 URL이 있으면 그걸 우선 사용
  assert.equal(tabelogLink(info({ cat: 'bakery', country: 'JP', tabelogUrl: 'https://tabelog.com/x/' })), 'https://tabelog.com/x/')
})

// @Test: 구글 지도 링크
test('Google 지도 링크: 이름 + place ID', () => {
  // 이름 + place ID가 인코딩된 URL인지 확인
  assert.equal(placeUrl(info({ id: 'ChIJabc', name: 'A B' })), 'https://www.google.com/maps/search/?api=1&query=A%20B&query_place_id=ChIJabc')
  // OSM 대체 ID 는 Google Place ID 가 아니므로 좌표 검색으로 연다.
  assert.equal(placeUrl(info({ id: 'pinlog-poi:osaka:osm-way-1', name: '난바 파크스', lat: 34.66, lng: 135.5 })),
    'https://www.google.com/maps/search/?api=1&query=%EB%82%9C%EB%B0%94%20%ED%8C%8C%ED%81%AC%EC%8A%A4%2034.66%2C135.5')
})

// @Test: 구글 타입 → 카테고리 매핑, 지도 범위 반경
test('Google 유형 매핑과 지도 범위 반경', () => {
  // 라멘집 → 음식점
  assert.equal(catOfTypes(['ramen_restaurant', 'food']), 'restaurant')
  // 이자카야 → 술집
  assert.equal(catOfTypes(['izakaya_restaurant', 'restaurant']), 'bar')
  // 커피숍 → 카페
  assert.equal(catOfTypes(['coffee_shop']), 'cafe')
  assert.equal(catOfTypes(['cat_cafe']), 'cafe')
  assert.equal(catOfTypes(['cocktail_bar']), 'bar')
  // 호텔 → 숙소
  assert.equal(catOfTypes(['hotel', 'lodging']), 'lodging')
  // 국제공항 → 공항
  assert.equal(catOfTypes(['international_airport', 'airport']), 'airport')
  // 지도 범위로 View 생성
  const v = viewOf({ north: 0.01, south: -0.01, east: 0.05, west: -0.05 }, { lat: 0, lng: 0 })
  // 반경은 짧은 변의 절반 (오차 5m 이내)
  assert.ok(Math.abs(v.radius - 1112) < 5, String(v.radius)) // 짧은 변(남북)의 절반
  // 범위가 매우 크면 반경 상한 50000으로 제한
  assert.equal(viewOf({ north: 60, south: -60, east: 170, west: -170 }, { lat: 0, lng: 0 }).radius, 50000)
})

// @Test: 보관함 중복 방지
test('보관함은 같은 장소를 하나로 유지', () => {
  // 초기 보관함 (List)
  const vault = [{ placeId: 'p1' }]
  // 같은 장소 재저장 시 별칭만 갱신
  saveToVault(vault, { placeId: 'p1', alias: '단골' })
  // 새 장소는 추가
  saveToVault(vault, { placeId: 'p2' })
  // 결과 목록 검증
  assert.deepEqual(vault, [{ placeId: 'p1', alias: '단골' }, { placeId: 'p2' }])
})

// @Test: 기간 축소 시 넘친 일정 이동
test('기간 축소 시 넘치는 일정은 선택한 날로 이동', () => {
  // 3일치 일정 준비
  const days = [[place('a')], [place('b')], [place('c'), memo('m')]]
  // 2일로 줄이면 3일차 항목이 1일차로 이동
  assert.deepEqual(resizeDays(days, 2, 0).map(d => d.map(i => i.id)), [['i-a', 'i-c', 'm'], ['i-b']])
  // 5일로 늘리면 길이 5
  assert.equal(resizeDays(days, 5).length, 5)
})

// @Test: 1일차 → 2일차, 3일차 → 1일차처럼 양방향으로 옮기고 대상 일차 끝에 붙인다.
test('일차 간 장소 이동은 원래 일차에서 제거하고 대상 일차 끝에 붙인다', () => {
  const days = [[place('a'), place('b')], [place('c')], [place('d')]]

  const down = moveItemsToDay(days, ['i-a'], 1)
  assert.deepEqual(down.days.map(d => d.map(i => i.id)), [['i-b'], ['i-c', 'i-a'], ['i-d']])
  assert.deepEqual(down.moved.map(i => i.id), ['i-a'])
  assert.deepEqual(down.conflicts, [])

  const up = moveItemsToDay(down.days, ['i-d'], 0)
  assert.deepEqual(up.days.map(d => d.map(i => i.id)), [['i-b', 'i-d'], ['i-c', 'i-a'], []])
})

// @Test: 빈 일차로의 이동과 여러 장소 일괄 이동을 한 번에 계산한다.
test('빈 일차로 이동하고 여러 장소를 원래 순서대로 한 번에 옮긴다', () => {
  const days = [[place('a'), memo('m'), place('b')], [], [place('c')]]
  const all = moveItemsToDay(days, ['i-a', 'm', 'i-c'], 1)
  assert.deepEqual(all.days.map(d => d.map(i => i.id)), [['i-b'], ['i-a', 'm', 'i-c'], []])
  assert.equal(all.moved.length, 3)
})

// @Test: 같은 Place ID 가 대상 일차에 있으면 전체 이동을 막고 충돌을 반환한다.
test('대상 일차에 같은 장소가 있으면 이동하지 않고 중복을 알린다', () => {
  const days = [[place('a'), place('b')], [place('a')]]
  const result = moveItemsToDay(days, ['i-a', 'i-b'], 1)

  assert.deepEqual(result.days.map(d => d.map(i => i.id)), [['i-a', 'i-b'], ['i-a']])
  assert.deepEqual(result.moved, [])
  assert.deepEqual(result.conflicts.map(i => i.id), ['i-a'])
})

// @Test: 이동해도 메모·별칭·방문 시간·체류 시간 등 사용자 입력이 유지된다.
test('이동해도 장소 객체의 사용자 입력이 그대로 유지된다', () => {
  const item: Item = { id: 'keep', kind: 'place', placeId: 'p1', alias: '내 별칭', time: '10:30', stay: 90, memo: '예약 메모' }
  const result = moveItemsToDay([[item], []], ['keep'], 1)

  assert.equal(result.days[0].length, 0)
  assert.deepEqual(result.days[1][0], item)
})

// @Test: 저장/백업에는 ID와 사용자 입력만 남음
test('저장·백업에는 place ID와 사용자 입력만 남는다', () => {
  // 정상 AppState 샘플 (객체 리터럴 = DTO 인스턴스)
  const s: AppState = { version: 2, vault: [], collections: [], trips: [{
    // 여행 기본 정보
    id: 't1', name: '테스트', city: '오사카', start: '2026-12-11', end: '2026-12-12',
    // 일정/항공/숙소 등
    days: [[{ id: 'a', kind: 'place', placeId: 'p1', time: '10:00', memo: 'm' }], []], flights: [], stays: [], checklist: [], expenses: [], shopping: [],
  // 샘플 종료
  }] }
  // JSON 직렬화 → 파싱 → 검증 후에도 원본과 동일해야 함 (ObjectMapper 왕복)
  assert.deepEqual(validateState(JSON.parse(JSON.stringify(s))), s)
  // 깊은 복사본에 불필요한 구글 필드를 주입
  const dirty = JSON.parse(JSON.stringify(s))
  // name/rating/좌표 같은 구글 데이터를 일부러 추가
  Object.assign(dirty.trips[0].days[0][0], { name: 'Google 이름', rating: 4.9, lat: 1, lng: 2 })
  // 보관함에 불필요 필드와 중복 항목 주입
  dirty.vault = [{ placeId: 'p', formattedAddress: 'x' }, { placeId: 'p' }]
  // 검증 실행
  const clean = validateState(dirty)
  // 구글 필드는 제거되고 허용 필드만 남는지 확인
  assert.deepEqual(Object.keys(clean.trips[0].days[0][0]).sort(), ['id', 'kind', 'memo', 'placeId', 'time'])
  // 보관함 중복이 제거되고 불필요 필드가 없는지 확인
  assert.deepEqual(clean.vault, [{ placeId: 'p' }])
  // trips 형식이 틀리면 예외 (assertThrows)
  assert.throws(() => validateState({ version: 2, trips: 'x' }))
  // 버전이 틀리면 예외
  assert.throws(() => validateState({ version: 1, trips: [] }))
  // 정상 데이터 복제
  const bad = JSON.parse(JSON.stringify(s))
  // 일차 하나를 제거해 기간과 불일치 상태로 만듦
  bad.trips[0].days.pop() // 기간과 일차 수 불일치
  // 일차 수 불일치 → 예외
  assert.throws(() => validateState(bad))
})

// freshIds: 가져온 데이터의 id 를 모두 새 UUID 로 교체하는지 검증 (JUnit @Test)
test('가져오기 시 모든 id 를 새 UUID 로 바꾸고 lastTripId 를 따라 바꾼다', () => {
  const s: AppState = { version: 2, vault: [{ placeId: 'p1' }], collections: [{ id: 'c1', name: '맛집', placeIds: ['p1'] }], lastTripId: 't1', trips: [{
    id: 't1', name: 'a', city: '', start: '2026-12-11', end: '2026-12-11',
    days: [[{ id: 'a', kind: 'place', placeId: 'p1' }]], flights: [], stays: [], checklist: [{ id: 'k', text: '여권', done: false }], expenses: [], shopping: [{ id: 's', text: '립밤', done: false, price: 2200 }],
  }] }
  const f = freshIds(s)
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-/
  assert.match(f.trips[0].id, uuid)
  assert.match(f.trips[0].days[0][0].id, uuid)
  assert.match(f.trips[0].checklist[0].id, uuid)
  assert.match(f.trips[0].shopping[0].id, uuid)
  assert.match(f.collections[0].id, uuid)
  assert.equal(f.lastTripId, f.trips[0].id)
  assert.equal(s.trips[0].id, 't1') // 원본은 그대로
  assert.deepEqual(f.collections[0].placeIds, ['p1']) // 장소 ID 는 바뀌지 않는다
})

// validateState: 사올 것의 전체 가격·메모·사진 보존과 예전 수량 데이터 변환을 검증한다.
test('사올 것의 전체 가격·메모·사진은 유지되고 예전 수량은 총액으로 변환된다', () => {
  const png = 'data:image/jpeg;base64,AAAA'
  const v = validateState({ version: 2, trips: [{ id: 't', name: 'a', city: '', start: '2026-12-11', end: '2026-12-11',
    days: [[]], shopping: [
      { id: 's1', text: '립밤', done: false, price: 11000, qty: 3, image: png, memo: '무향' },
      { id: 's2', text: '치약', done: true, qty: 0, image: 'javascript:alert(1)' },
      { id: 's3', text: '밴드', done: false, price: 1000, priceMode: 'excluded', taxRate: 10, qty: 2 },
      { id: 's4', text: '상품', done: false, image: '/convini/trend-1.jpg' },
    ] }] })
  assert.deepEqual(v.trips[0].shopping[0], { id: 's1', text: '립밤', done: false, image: png, price: 33000, memo: '무향' })
  assert.deepEqual(v.trips[0].shopping[1], { id: 's2', text: '치약', done: true })
  // 세금 제외가 1,000엔 × 10% = 1,100엔, 수량 2 → 2,200엔
  assert.deepEqual(v.trips[0].shopping[2], { id: 's3', text: '밴드', done: false, price: 2200 })
  assert.equal(v.trips[0].shopping[3].image, '/convini/trend-1.jpg')
})

// 예전 단가·수량·세율을 새 전체 금액으로 바꾸는 호환 함수.
test('예전 단가·수량·세율 데이터를 전체 구매 금액으로 보존한다', () => {
  assert.equal(legacyShopTotal(11000, 1, 'included', 10), 11000)
  assert.equal(legacyShopTotal(11000, 2, 'included', 10), 22000)
  assert.equal(legacyShopTotal(1080, 1, undefined, 8), 1080)
  // 세금 제외가 10,000엔은 세액 1,000엔을 더한 11,000엔이 단가가 된다.
  assert.equal(legacyShopTotal(10000, 2, 'excluded', 10), 22000)
  // 가격이 없거나 음수면 합계에서 제외하고, 수량이 0이면 1개로 보정한다.
  assert.equal(legacyShopTotal(undefined, 2, 'included', 10), undefined)
  assert.equal(legacyShopTotal(-1, 2, 'included', 10), undefined)
  assert.equal(legacyShopTotal(1000, 0, undefined, 10), 1000)
})

// DB CHECK(shopping_items_price_yen_check)와 같은 1억 엔 상한. 넘는 값은 버리지 않고 메모에 남긴다.
test('1억 엔 상한을 넘는 가격은 메모에 남기고 가격에서만 제외한다', () => {
  const v = validateState({ version: 2, trips: [{ id: 't', name: 'a', city: '', start: '2026-12-11', end: '2026-12-11', days: [[]],
    shopping: [
      { id: 's1', text: '시계', done: false, price: 100_000_001, memo: '기념품' },
      { id: 's2', text: '한도', done: false, price: 100_000_000 },
    ] }] })
  assert.deepEqual(v.trips[0].shopping[0], {
    id: 's1', text: '시계', done: false,
    memo: '기념품 · 가격 100000001엔은 저장 상한(1억 엔)을 넘어 가격에서 제외',
  })
  // 상한과 정확히 같은 값은 그대로 저장한다.
  assert.deepEqual(v.trips[0].shopping[1], { id: 's2', text: '한도', done: false, price: 100_000_000 })
})

// validateState: 새 쇼핑 모델은 전체 가격·메모·사진만 남기고 면세·매장·사용 목적 필드를 버린다.
test('새 쇼핑 모델은 전체 가격·메모·사진만 남기고 면세·매장·사용 목적 필드를 버린다', () => {
  const v = validateState({ version: 2, trips: [{ id: 't', name: 'a', city: '', start: '2026-12-11', end: '2026-12-11', days: [[]],
    shopping: [
      { id: 's1', text: '립밤', done: false, price: 11000, qty: 2, priceMode: 'included', taxRate: 10, taxFree: true, taxFreeCounter: 'C', store: '돈키호테', purchasedOn: '2026-12-11', memo: '무향', refundFeePct: 15, image: '/convini/pino.jpg', sourceUrl: 'https://example.com/p', sourceLabel: '공식 상품 페이지', useFor: 'bring' },
      { id: 's2', text: '치약', done: false, price: -1, priceMode: 'included', taxRate: 101, taxFree: 'yes', taxFreeCounter: 'x'.repeat(101), store: 'y'.repeat(101), purchasedOn: '2026-13-01', memo: 'z'.repeat(1001), refundFeePct: 101, image: 'data:text/html;base64,AAAA', sourceUrl: 'http://example.com/p', sourceLabel: 'y'.repeat(101), useFor: 'gift' },
    ] }] })
  assert.deepEqual(v.trips[0].shopping[0], { id: 's1', text: '립밤', done: false, price: 22000, memo: '무향', image: '/convini/pino.jpg', sourceUrl: 'https://example.com/p', sourceLabel: '공식 상품 페이지' })
  // 가격이 음수이고 메모·사진·링크가 잘못되면 기본 항목만 남는다.
  assert.deepEqual(v.trips[0].shopping[1], { id: 's2', text: '치약', done: false })
})

// 상세 이름 복사: 화면 제목과 현지 원문만 각각 담고, 같거나 빈 값은 버튼을 만들지 않는다.
test('상세 이름 복사는 평점·주소 없이 이름과 현지 원문만 담는다', () => {
  assert.deepEqual(placeNameCopies('멘야 쇼스케', '麺や 醤すけ'), [
    { key: 'primary', value: '멘야 쇼스케' },
    { key: 'native', value: '麺や 醤すけ' },
  ])
  // 일본어 원문이 없으면 확인 가능한 이름 하나만 남는다.
  assert.deepEqual(placeNameCopies('  긴 이름  ', ''), [{ key: 'primary', value: '긴 이름' }])
  // 같은 이름이면 복사 버튼을 중복하지 않는다.
  assert.deepEqual(placeNameCopies('같은 이름', ' 같은 이름 '), [{ key: 'primary', value: '같은 이름' }])
})

// validateState: 새 필드(체류 시간·국가·메모·컬렉션)를 보존하고 잘못된 값은 버리는지 검증
test('체류 시간·국가·보관함 메모·컬렉션은 검증 후 유지된다', () => {
  const v = validateState({ version: 2, vault: [{ placeId: 'p1', note: '예약 필수' }],
    collections: [{ id: 'c1', name: '맛집', placeIds: ['p1', 'p1', 'ghost'] }],
    trips: [{ id: 't', name: 'a', city: 'b', country: '일본', start: '2026-12-11', end: '2026-12-11',
      days: [[{ id: 'a', kind: 'place', placeId: 'p1', stay: 90 }, { id: 'b', kind: 'place', placeId: 'p1', stay: -5 }]] }] })
  assert.equal(v.trips[0].country, '일본')
  assert.deepEqual(v.trips[0].days[0].map(i => (i.kind === 'place' ? i.stay : null)), [90, undefined])
  assert.equal(v.vault[0].note, '예약 필수')
  assert.deepEqual(v.collections, [{ id: 'c1', name: '맛집', placeIds: ['p1'] }]) // 중복·보관함에 없는 ID 제거
})

// 숙소 일차: 사용자가 고른 일차(연속·비연속)를 그대로 쓰고, 범위 밖·중복은 걸러낸다
test('숙소는 고른 일차에 표시되고, 고른 값이 없으면 체크인~체크아웃 밤으로 계산한다', () => {
  // 3일 여행 (12.11 ~ 12.13)
  const start = '2026-12-11'
  // 비연속 선택 (1일차, 3일차) + 중복 + 범위 밖
  const picked = stayDayIndexes(3, start, { id: 's', placeId: 'p', checkIn: start, checkOut: '2026-12-13', days: [2, 0, 2, 9, -1] })
  assert.deepEqual(picked, [0, 2])
  // 선택이 없으면 체크아웃일(3일차)은 제외한 밤 기준 → 1·2일차
  assert.deepEqual(stayDayIndexes(3, start, { id: 's', placeId: 'p', checkIn: start, checkOut: '2026-12-13' }), [0, 1])
  // 같은 날 체크인·체크아웃(당일)이면 그날만
  assert.deepEqual(stayDayIndexes(3, start, { id: 's', placeId: 'p', checkIn: '2026-12-12', checkOut: '2026-12-12' }), [1])
  // 여행 기간을 벗어난 체크인은 마지막 일차로 잘린다
  assert.deepEqual(stayDayIndexes(3, start, { id: 's', placeId: 'p', checkIn: '2026-12-20', checkOut: '2026-12-21' }), [2])
})

// 숙소 일차 저장/복원: JSON 가져오기에서도 유지되고 잘못된 값은 버린다
test('숙소 일차는 가져오기 검증에서 유지된다', () => {
  const v = validateState({ version: 2, trips: [{ id: 't', name: 'a', city: 'b', start: '2026-12-11', end: '2026-12-13',
    days: [[], [], []],
    stays: [
      { id: 's1', placeId: 'p1', checkIn: '2026-12-11', checkOut: '2026-12-13', days: [2, 0, 2] },
      { id: 's2', placeId: 'p2', checkIn: '2026-12-11', checkOut: '2026-12-12', days: ['x', -3] },
    ] }] })
  assert.deepEqual(v.trips[0].stays[0].days, [0, 2])
  // 쓸 수 있는 일차가 없으면 키 자체를 만들지 않는다 (날짜로 계산)
  assert.equal(v.trips[0].stays[1].days, undefined)
})

// '지도에서 보기': 상세 조회가 실패해도 이미 확보한 좌표로 이동할 수 있어야 한다.
test('지도 이동 좌표는 상세 → L2 캐시 → 추천 좌표 순서로 고른다', () => {
  const target = { id: 'p1', lat: 34.6687, lng: 135.504 }
  const cached = { id: 'p1', lat: 34.67, lng: 135.5, expiresAt: Date.now() + 1000 }
  // 런타임 상세가 있으면 그 좌표가 가장 정확하다.
  assert.deepEqual(coordOfTarget(target, info({ id: 'p1', lat: 34.1, lng: 135.1 }), cached), { lat: 34.1, lng: 135.1 })
  // 상세가 없으면 30일 좌표 캐시를 쓴다 (Google 한도 소진 상태).
  assert.deepEqual(coordOfTarget(target, null, cached), { lat: 34.67, lng: 135.5 })
  // 캐시도 없으면 여행 홈 추천 장소가 가진 좌표를 쓴다.
  assert.deepEqual(coordOfTarget(target, null, null), { lat: 34.6687, lng: 135.504 })
})

test('좌표가 없거나 잘못되면 지도로 이동하지 않고 상세 없이도 안내용 이름을 만든다', () => {
  // 위도 범위를 벗어난 값과 빈 ID는 좌표로 인정하지 않는다.
  assert.equal(coordOfTarget({ id: '', lat: 34.6, lng: 135.5 }, null, null), null)
  assert.equal(coordOfTarget({ id: 'p1', lat: 999, lng: 135.5 }, null, null), null)
  assert.equal(resolveMapFocus({ id: 'p1' }, null, null), null)
  // 상세가 없어도 추천 이름과 좌표만으로 지도 카드의 최소 PlaceInfo를 만들 수 있다.
  const focus = resolveMapFocus({ id: 'p1', lat: 34.6, lng: 135.5, name: '추천 가게' }, null, null)
  assert.equal(focus?.name, '추천 가게')
  assert.equal(focus && placeInfoOfFocus(focus).name, '추천 가게')
})

test('도시 탐색은 평점과 평가 수 경계를 확인하고 중복 ID를 제거한다', () => {
  const rows = [info({ id: 'valid', rating: 3.8, ratingCount: 50 }), info({ id: 'valid', rating: 4.5, ratingCount: 60 }), info({ id: 'low', rating: 3.79, ratingCount: 100 }), info({ id: 'few', rating: 4, ratingCount: 49 }), info({ id: 'missing', rating: 5 }), info({ id: 'nan', rating: NaN, ratingCount: 100 })]
  assert.deepEqual(cityTravelResults(rows).map(p => p.id), ['valid'])
})


test('역 유형의 짧은 한국어 이름에는 역을 붙이되 기존 이름과 상점명은 보존한다', () => {
  assert.equal(placeDisplayName('나라', ['train_station']), '나라역')
  assert.equal(placeDisplayName('긴테쓰나라 역', ['train_station']), '긴테쓰나라 역')
  assert.equal(placeDisplayName('GU Nara Family', ['clothing_store']), 'GU Nara Family')
  assert.equal(placeDisplayName('Nara', ['train_station']), 'Nara')
  assert.equal(placeDisplayName('서울역 KTX 승강장', ['train_station']), '서울역 KTX 승강장')
})

test('일차 색 7개는 서로 다르고 흰 번호 글자 대비 4.5:1 이상', async () => {
  const { DAY_COLORS } = await import('./logic.ts')
  const lum = (h: string) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] }
  assert.equal(new Set(DAY_COLORS).size, DAY_COLORS.length)
  for (const c of DAY_COLORS) assert.ok(1.05 / (lum(c) + 0.05) >= 4.5, c)
})

test('poiCuisineOf: DB(OpenStreetMap) cuisine 값·상호명으로 음식 종류 아이콘·라벨을 정한다', () => {
  assert.deepEqual(poiCuisineOf({ cuisine: 'chinese', name: '千日前 やすだや 本店' }), { cuisine: 'rice', cuisineLabel: '중식' })
  // cuisine 이 비어도 상호명의 焼肉 로 읽는다
  assert.deepEqual(poiCuisineOf({ name: '炭火焼肉肉八' }), { cuisine: 'bbq', cuisineLabel: '야키니쿠' })
  // 넓은 값(japanese)보다 이름의 라멘이 구체적이다, 여러 값(;)도 읽는다
  assert.deepEqual(poiCuisineOf({ cuisine: 'japanese', name: '一蘭 ラーメン' }), { cuisine: 'ramen', cuisineLabel: '라멘' })
  assert.deepEqual(poiCuisineOf({ cuisine: 'ramen;japanese', name: 'a' }), { cuisine: 'ramen', cuisineLabel: '라멘' })
  assert.equal(poiCuisineOf({ cuisine: 'beef_bowl', name: 'すき家' }).cuisineLabel, '규동')
  // 확인할 수 없으면 아무것도 만들지 않는다
  assert.deepEqual(poiCuisineOf({ name: '喫茶店' }), {})
})

test('spreadPoints: 붙어 있거나 같은 좌표의 점도 최소 간격만큼 벌리고 그림 안에 둔다', () => {
  const out = spreadPoints([[100, 80], [100, 80], [101, 80], [300, 160]], 26, 320, 170)
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    assert.ok(Math.hypot(out[i][0] - out[j][0], out[i][1] - out[j][1]) >= 25.9, `${i}-${j}`)
  }
  assert.ok(out.every(([x, y]) => x >= 10 && x <= 310 && y >= 10 && y <= 160))
  // 이미 떨어진 점은 그대로
  assert.deepEqual(spreadPoints([[20, 20], [200, 100]], 26, 320, 170), [[20, 20], [200, 100]])
})

test('evenOut: 뭉친 점을 순위로 그림 전체에 펼치되 좌우·상하 순서는 유지한다', () => {
  const out = evenOut([[10, 10], [11, 11], [12, 12], [300, 160]], 320, 170, 16, 1)
  assert.deepEqual(out.map(p => Math.round(p[0])), [16, 112, 208, 304])
  assert.deepEqual(out.map(p => Math.round(p[1])), [16, 62, 108, 154])
})

test('ratingLabel: Google 평점이 없으면 첨부 타베로그 점수를 출처와 함께 쓴다', () => {
  const base = { id: 'x', name: 'x', address: '', lat: 0, lng: 0, source: 'google' as const }
  assert.equal(ratingLabel({ ...base, tabelogScore: 4.03, tabelogReviews: 752 }), '타베로그 ★ 4.03 · 리뷰 752개')
  assert.equal(ratingLabel({ ...base, rating: 4.5, ratingCount: 10, tabelogScore: 3.5 }), 'Google ★ 4.5 · 평가 10개')
  assert.equal(ratingLabel(base), '평점 없음')
})

test('nearTrip: 여행 도시 근방 결과만 남기고, 도시가 없으면 거르지 않는다', async () => {
  const { nearTrip } = await import('./logic.ts')
  const kyoto = { lat: 35.0116, lng: 135.7681 }
  const list = [{ id: 'kyoto', lat: 35.0268, lng: 135.7948 }, { id: 'heidelberg', lat: 49.4137, lng: 8.7076 }, { id: 'nara', lat: 34.6851, lng: 135.8048 }]
  assert.deepEqual(nearTrip(list, [kyoto]).map(x => x.id), ['kyoto', 'nara'])
  assert.deepEqual(nearTrip(list, []).map(x => x.id), ['kyoto', 'heidelberg', 'nara'])
})
