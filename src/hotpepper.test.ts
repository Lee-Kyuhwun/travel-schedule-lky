/**
 * @file hotpepper.test.ts — Google·Hot Pepper 조합 규칙 테스트
 * 실행: `npm test`. 오병합(다른 가게에 평점이 붙음)을 막는 경계값을 고정한다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kanaToHangul, mixShops, nameKey, sameName, type HotPepperShop } from './hotpepper.ts'

const g = (id: string, name: string, lat: number, lng: number) => ({ id, name, lat, lng })
const h = (id: string, name: string, lat?: number, lng?: number): HotPepperShop => ({ id, name, lat, lng })
// 위도 0.0001도 ≈ 11m
const BASE = { lat: 34.6684, lng: 135.5025 }

test('이름 정규화: 전각·기호·지점 표기', () => {
  assert.equal(nameKey('ＯＫＯ - Fun Okonomiyaki Bar'), 'okofunokonomiyakibar')
  assert.equal(nameKey('一蘭 道頓堀店'), '一蘭道頓堀')
  assert.ok(sameName('千房 道頓堀ビル店', '千房道頓堀ビル'))
  assert.ok(!sameName('미즈노', '美津の')) // 언어가 다르면 이름으로는 판정하지 않는다
  assert.ok(!sameName('A', 'A'))
})

test('이름이 같으면 80m 안에서 합친다', () => {
  const out = mixShops([g('G1', 'OKO Fun Okonomiyaki Bar', BASE.lat, BASE.lng)], [h('H1', 'OKO - Fun Okonomiyaki Bar', BASE.lat + 0.0005, BASE.lng)])
  assert.equal(out.length, 1)
  assert.equal(out[0].hp?.id, 'H1')
})

test('표기가 달라도 가나 읽기를 한글로 옮겨 이름이 맞으면 합친다', () => {
  assert.equal(kanaToHangul('ミズノ'), '미즈노')
  assert.equal(kanaToHangul('いちらん'), '이치란')
  assert.equal(kanaToHangul('クシカツダルマ'), '쿠시카츠다루마')
  assert.equal(kanaToHangul('ショウチャン'), '쇼챵'.replace('챵', '챤'))
  const out = mixShops([g('G1', '오코노미야키 미즈노', BASE.lat, BASE.lng)], [{ ...h('H1', '美津の', BASE.lat + 0.0001, BASE.lng), kana: 'ミヅノ' }])
  assert.deepEqual(out.map(x => [x.google?.id, x.hp?.id]), [['G1', 'H1']])
})

test('짧은 읽기(장르어 수준)는 포함만으로 합치지 않는다', async () => {
  const { sameShopName } = await import('./hotpepper.ts')
  assert.equal(sameShopName('스시로', { name: 'すし', kana: 'すし' }), false)
  assert.equal(sameShopName('라멘 이치란', { name: 'ラーメン', kana: 'ラーメン' }), false)
  assert.equal(sameShopName('이치란', { name: '一蘭', kana: 'イチラン' }), true) // 3글자도 전체가 같으면 인정
})

test('좌표만 가깝고 이름 근거가 없으면 합치지 않는다', () => {
  const out = mixShops([g('G1', '오코노미야키 미즈노', BASE.lat, BASE.lng)], [h('H1', '美津の', BASE.lat + 0.0001, BASE.lng)])
  assert.equal(out.length, 2)
})

test('같은 건물의 다른 가게(후보 2개 이상)는 합치지 않는다', () => {
  const out = mixShops(
    [g('G1', '가게 하나', BASE.lat, BASE.lng), g('G2', '가게 둘', BASE.lat + 0.0001, BASE.lng)],
    [h('H1', '店A', BASE.lat + 0.00005, BASE.lng)],
  )
  assert.ok(out.every(x => !(x.google && x.hp)))
  assert.equal(out.length, 3) // Google 2 + 짝 없는 Hot Pepper 1
})

test('좌표 없는 Hot Pepper 가게와 먼 가게는 뒤에 따로 붙는다', () => {
  const out = mixShops([g('G1', 'X', BASE.lat, BASE.lng)], [h('H1', 'X'), h('H2', '他店', BASE.lat + 0.01, BASE.lng)])
  assert.deepEqual(out.map(x => [x.google?.id ?? null, x.hp?.id ?? null]), [['G1', null], [null, 'H1'], [null, 'H2']])
})

test('빈 입력', () => {
  assert.deepEqual(mixShops([], []), [])
  assert.equal(mixShops([], [h('H1', 'a', 1, 1)]).length, 1)
})

test('정렬·영업중 필터: 값 없는 항목은 뒤, 영업 여부 모르면 숨김, 폐업 제외', async () => {
  const { arrangeMixed } = await import('./hotpepper.ts')
  const G = (id: string, rating: number, ratingCount: number, extra: object = {}) => ({ google: { id, name: id, rating, ratingCount, ...extra } })
  const A = G('A', 4.1, 900, { openNow: true })
  const B = G('B', 4.7, 100, { openNow: false })
  const C = { hp: h('H1', 'x', 1, 1) }
  const D = G('D', 4.4, 2000)
  const Z = G('Z', 5.0, 50, { status: 'closed' })
  const items = [A, B, C, D, Z]
  assert.deepEqual(arrangeMixed(items, 'rating', false), [B, D, A, C])
  assert.deepEqual(arrangeMixed(items, 'reviews', false), [D, A, B, C])
  assert.deepEqual(arrangeMixed(items, 'rating', true), [A])
  assert.ok(!arrangeMixed(items, 'recommended', false).includes(Z))
  assert.deepEqual(items, [A, B, C, D, Z]) // 원본 유지
})

test('추천순: 고른 음식 종류와 일치하는 곳이 먼저, 평점 없는 곳은 그룹 끝', async () => {
  const { arrangeMixed } = await import('./hotpepper.ts')
  const ramen = { words: ['ラーメン', 'ramen', '라멘'], types: ['ramen_restaurant'] }
  const R1 = { google: { id: 'R1', name: '라멘 가게', rating: 4.0, ratingCount: 300 } }
  const S1 = { google: { id: 'S1', name: '스시 가게', rating: 4.9, ratingCount: 3000 } }
  const R2 = { google: { id: 'R2', name: 'X', rating: 4.3, ratingCount: 800, types: ['ramen_restaurant'] } }
  const H = { hp: { ...h('H1', 'ラーメン太郎', 1, 1), genre: 'ラーメン' } }
  const out = arrangeMixed([S1, H, R1, R2], 'recommended', false, ramen)
  assert.deepEqual(out, [R2, R1, H, S1])
})
