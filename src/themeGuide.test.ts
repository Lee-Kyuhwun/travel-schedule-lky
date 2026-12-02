import assert from 'node:assert/strict'
import test from 'node:test'
import { SPOTS, type Spot } from './curation.ts'
import {
  FOOD_GROUPS, FOOD_THEMES, SHOPPING_AREAS, SHOPPING_CATEGORIES,
  foodSpotsFor, shoppingSpotsFor,
} from './themeGuide.ts'

const base = SPOTS[0]
const place = (over: Partial<Spot>): Spot => ({ ...base, ...over })

test('음식 테마는 요청한 모든 묶음을 채우고 필수 설명·주문·출처를 갖춘다', () => {
  assert.equal(FOOD_THEMES.length, 19)
  assert.deepEqual(new Set(FOOD_THEMES.map(theme => theme.id)).size, FOOD_THEMES.length)
  for (const group of FOOD_GROUPS.filter(item => item.id !== 'all')) {
    assert.ok(FOOD_THEMES.some(theme => theme.group === group.id), `${group.id}: 테마 없음`)
  }
  for (const theme of FOOD_THEMES) {
    assert.ok(theme.what.length > 20, `${theme.id}: 설명 부족`)
    assert.ok(theme.subtypes.length >= 3, `${theme.id}: 세부 종류 부족`)
    assert.ok(theme.order.length >= 2, `${theme.id}: 주문 방법 부족`)
    assert.ok(theme.sources.length > 0, `${theme.id}: 출처 없음`)
    for (const source of theme.sources) assert.match(source.url, /^https:\/\//, `${theme.id}: https 출처`)
    if (theme.price) assert.match(theme.price.source.url, /^https:\/\//, `${theme.id}: 가격 출처`)
  }
})

test('가격은 공식 출처가 있는 예시만 들어간다', () => {
  const priced = FOOD_THEMES.filter(theme => theme.price)
  assert.equal(priced.length, 4)
  for (const theme of priced) {
    assert.ok(theme.price!.note.length > 10, `${theme.id}: 가격 범위 설명 필요`)
    assert.match(theme.price!.text, /¥|엔/, `${theme.id}: 엔 표기`)
  }
})

test('기존 장소는 테마에 맞는 종류만, key·이름 중복 없이 고른다', () => {
  const theme = FOOD_THEMES.find(item => item.id === 'okonomiyaki')!
  const spots = [
    place({ key: 't:1', ko: '미즈노', ja: '美津の', kind: 'food', tag: '오코노미야키' }),
    place({ key: 't:2', ko: '미즈노', ja: '美津の', kind: 'food', tag: '오코노미야키' }),
    place({ key: 't:3', ko: '다른 가게', ja: '別店', kind: 'cafe', tag: '오코노미야키' }),
    place({ key: 't:4', ko: '라멘집', ja: 'ラーメン', kind: 'food', tag: '라멘' }),
  ]
  const found = foodSpotsFor(theme, spots, 4)
  assert.deepEqual(found.map(spot => spot.key), ['t:1'])
})

test('이름이 다른 수집 항목이라도 80m 안의 같은 가게는 한 번만 보여준다', () => {
  const theme = FOOD_THEMES.find(item => item.id === 'kushikatsu')!
  const spots = [
    place({
      key: 'osaka:daruma', ko: '쿠시카츠 다루마 신세카이 총본점', ja: '串かつだるま 新世界総本店',
      kind: 'food', tag: '쿠시카츠', lat: 34.6519, lng: 135.5061,
    }),
    place({
      key: 'osaka:korean-glt-11883', ko: '오사카 신세카이 원조 쿠시카츠 다루마 신세카이 총본점',
      ja: '大阪新世界元祖串かつ だるま 新世界総本店', kind: 'food', tag: '쿠시카츠',
      lat: 34.651601, lng: 135.506191,
    }),
    place({
      key: 'osaka:daruma-dotonbori', ko: '쿠시카츠 다루마 도톤보리점', ja: '串かつだるま 道頓堀店',
      kind: 'food', tag: '쿠시카츠', lat: 34.6591, lng: 135.5013,
    }),
  ]
  const found = foodSpotsFor(theme, spots, 4)
  assert.deepEqual(found.map(spot => spot.key), ['osaka:daruma', 'osaka:daruma-dotonbori'])
})

test('직접 연결한 장소는 검색어가 없어도 포함하고, limit 을 지킨다', () => {
  const theme = FOOD_THEMES.find(item => item.id === 'okonomiyaki')!
  const spots = [
    place({ key: 'osaka:mizuno', ko: '미즈노', ja: '美津の', kind: 'food', tag: '오코노미야키' }),
    place({ key: 't:2', ko: '두번째', ja: '二番', kind: 'food', tag: 'お好み焼き' }),
    place({ key: 't:3', ko: '세번째', ja: '三番', kind: 'food', tag: 'お好み焼き' }),
  ]
  const found = foodSpotsFor(theme, spots, 2)
  assert.equal(found.length, 2)
  assert.equal(found[0].key, 'osaka:mizuno')
})

test('음식·쇼핑 테마가 참조하는 장소 key 는 실제 카탈로그에 있다', () => {
  const keys = new Set(SPOTS.map(spot => spot.key))
  for (const theme of FOOD_THEMES) {
    for (const key of theme.spotKeys) assert.ok(keys.has(key), `${theme.id}: 없는 key ${key}`)
  }
  for (const area of SHOPPING_AREAS) {
    assert.ok(area.spotKeys.length > 0, `${area.id}: 연결 장소 없음`)
    for (const key of area.spotKeys) assert.ok(keys.has(key), `${area.id}: 없는 key ${key}`)
  }
})

test('쇼핑은 8개 상품군과 난바·신사이바시·우메다·덴노지·교토·나라 상권을 모두 담는다', () => {
  assert.deepEqual(SHOPPING_CATEGORIES.map(item => item.id), [
    'fashion', 'vintage', 'daily', 'drug', 'department', 'character', 'souvenir', 'convini',
  ])
  assert.deepEqual(SHOPPING_AREAS.map(item => item.id), [
    'namba', 'shinsaibashi', 'umeda', 'tennoji', 'kyoto', 'nara',
  ])
  for (const area of SHOPPING_AREAS) {
    assert.ok(area.intro.length > 20, `${area.id}: 소개 부족`)
    assert.ok(area.sources.length > 0, `${area.id}: 출처 없음`)
    assert.ok(area.brands.length > 0, `${area.id}: 대표 매장 없음`)
    for (const source of area.sources) assert.match(source.url, /^https:\/\//)
    for (const brand of area.brands) assert.match(brand.url, /^https:\/\//)
  }
})

test('상권의 장소는 key 순서대로 중복 없이 돌려준다', () => {
  const area = SHOPPING_AREAS.find(item => item.id === 'namba')!
  const spots = [
    ...area.spotKeys.map((key, index) => place({ key, ko: `장소 ${index}` })),
    place({ key: area.spotKeys[0], ko: '중복' }),
  ]
  assert.deepEqual(shoppingSpotsFor(area, spots).map(spot => spot.key), area.spotKeys)
})

test('재고·가격·구매 가능 여부를 확인된 것처럼 쓰지 않는다', () => {
  const text = JSON.stringify([FOOD_THEMES, SHOPPING_CATEGORIES, SHOPPING_AREAS])
  for (const banned of ['재고 있음', '구매 가능', '현재 구매', '판매 중']) {
    assert.equal(text.includes(banned), false, `금지 표현: ${banned}`)
  }
  assert.match(text, /재고/)
})
