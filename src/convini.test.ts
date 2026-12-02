/**
 * @file convini.test.ts — 편의점 도감 카탈로그·검색·사올 것 변환 검증
 *
 * 역할: 큐레이션 데이터의 필수 필드와 출처 원칙, 한국어/일본어 검색, 브랜드·카테고리·한정 필터,
 *       가격·신상품 정렬, 중복 방지와 ShopItem 자동 입력을 DB 없이 검증한다.
 * 의존성: `convini.ts`의 순수 함수와 상수.
 */

import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import {
  CONVINI_BRANDS, CONVINI_CATEGORIES, CONVINI_CHECKED_AT, CONVINI_PRODUCTS, CONVINI_THEMES,
  appendProduct, brandCount, filterProducts, hasPopularRanking, isProductInShopping,
  krwOf, netProductPrice, productsForTheme, releaseText, shopItemOf, sortProducts,
} from './convini.ts'
import type { ShopItem, Trip } from './logic.ts'

const product = CONVINI_PRODUCTS.find(p => p.id === 'seven-mentaiko-onigiri')!
const gift = CONVINI_PRODUCTS.find(p => p.id === 'family-choco-cake')!

test('카탈로그는 필수 필드와 공식 https 원본 링크를 갖추고, 금지된 출처를 쓰지 않는다', () => {
  assert.ok(CONVINI_PRODUCTS.length >= 25)
  assert.equal(new Set(CONVINI_PRODUCTS.map(p => p.id)).size, CONVINI_PRODUCTS.length)
  for (const p of CONVINI_PRODUCTS) {
    assert.ok(p.ko.trim(), `${p.id}: 한국어 이름`)
    assert.ok(p.ja.trim(), `${p.id}: 일본어 이름`)
    assert.ok(p.description.trim(), `${p.id}: 설명`)
    assert.ok(p.reason.trim(), `${p.id}: 추천 이유`)
    assert.ok(p.sourceLabel.trim(), `${p.id}: 출처 이름`)
    assert.match(p.sourceUrl, /^https:\/\//, `${p.id}: https 원본`)
    assert.equal(p.checkedAt, CONVINI_CHECKED_AT)
    assert.ok(!/youngmatsal|triple\.guide/i.test(p.sourceUrl), `${p.id}: 허가되지 않은 출처를 상품 원본으로 쓰지 않는다`)
    if (p.price != null) {
      assert.ok(Number.isInteger(p.price) && p.price >= 0, `${p.id}: 1엔 정수 가격`)
      assert.ok([8, 10].includes(p.taxRate ?? 8), `${p.id}: 확인된 소비세율`)
    }
    if (p.photo) {
      assert.ok(p.photo.startsWith('/convini/'), `${p.id}: 앱 소유 사진 경로`)
      assert.ok(existsSync('public' + p.photo), `${p.id}: 사진 파일 존재`)
      assert.ok(p.photoCredit?.includes('Wikimedia Commons'), `${p.id}: 사진 출처 표시`)
    }
    for (const theme of p.themes) assert.ok(CONVINI_THEMES.some(t => t.id === theme), `${p.id}: 알 수 없는 테마`)
  }
  // 5개 브랜드와 11개 카테고리가 모두 실제 상품을 가진다.
  for (const b of CONVINI_BRANDS) assert.ok(brandCount(b.id) > 0, `${b.label} 상품`)
  for (const c of CONVINI_CATEGORIES) assert.ok(CONVINI_PRODUCTS.some(p => p.category === c.id), `${c.label} 상품`)
})

test('한국어·일본어 상품명과 브랜드명으로 검색한다', () => {
  assert.ok(filterProducts({ query: '명란' }).some(p => p.id === 'seven-mentaiko-onigiri'))
  assert.ok(filterProducts({ query: '明太子' }).some(p => p.id === 'seven-mentaiko-onigiri'))
  assert.ok(filterProducts({ query: '패밀리마트' }).every(p => p.brand === 'family'))
  assert.ok(filterProducts({ query: '없는상품' }).length === 0)
})

test('브랜드·카테고리·한정·테마 필터를 조합한다', () => {
  const familyLimited = filterProducts({ brand: 'family', limited: true })
  assert.ok(familyLimited.length > 0)
  assert.ok(familyLimited.every(p => p.brand === 'family' && p.limited))
  const ice = filterProducts({ category: 'ice' })
  assert.ok(ice.length > 0 && ice.every(p => p.category === 'ice'))
  const gifts = productsForTheme('gift')
  assert.ok(gifts.length > 0 && gifts.every(p => p.themes.includes('gift') && p.bringHome))
  assert.deepEqual(filterProducts({ brand: 'ministop', theme: 'gift' }), [])
})

test('가격순은 가격 없는 상품을 뒤로 보내고, 신상품순은 출시일 내림차순이다', () => {
  const asc = sortProducts(CONVINI_PRODUCTS, 'price-asc')
  const firstPrice = asc.find(p => p.price != null)?.price ?? 0
  const priced = asc.filter(p => p.price != null)
  assert.deepEqual(priced.map(p => p.price), [...priced.map(p => p.price!)].sort((a, b) => a - b))
  assert.equal(priced[0]?.price, firstPrice)
  assert.ok(asc.slice(priced.length).every(p => p.price == null))

  const desc = sortProducts(CONVINI_PRODUCTS, 'price-desc')
  const descPrices = desc.filter(p => p.price != null).map(p => p.price!)
  assert.deepEqual(descPrices, [...descPrices].sort((a, b) => b - a))

  const newest = sortProducts(CONVINI_PRODUCTS, 'new')
  assert.equal(newest[0]?.releaseDate, '2026-12-01')
})

test('인기순은 공식 순위가 있는 상품에만 근거해 정렬한다', () => {
  assert.equal(hasPopularRanking(), false)
  const ranked = sortProducts([
    { ...product, id: 'a', popularRank: 2 },
    { ...product, id: 'b', popularRank: 1 },
    { ...product, id: 'c' },
  ], 'popular')
  assert.deepEqual(ranked.map(p => p.id), ['b', 'a', 'c'])
})

test('상품을 ShopItem으로 바꾸면 전체 가격·원본·일본어 메모·사진이 들어간다', () => {
  const item = shopItemOf(product)
  assert.equal(item.text, product.ko)
  assert.equal(item.price, 214)
  assert.equal(item.sourceUrl, product.sourceUrl)
  assert.equal(item.sourceLabel, product.sourceLabel)
  assert.equal(item.memo, `일본어: ${product.ja}`)
  assert.equal(item.image, '/convini/seven-onigiri.jpg')
  assert.equal(item.done, false)
})

test('같은 상품은 원본 링크 또는 이름으로 중복을 막고, 다른 상품은 추가한다', () => {
  const trip = { shopping: [] as ShopItem[] } as Pick<Trip, 'shopping'>
  assert.equal(appendProduct(trip, product), true)
  assert.equal(trip.shopping.length, 1)
  assert.equal(appendProduct(trip, product), false)
  assert.equal(trip.shopping.length, 1)
  assert.equal(isProductInShopping(trip.shopping, product), true)
  assert.equal(appendProduct(trip, gift), true)
  assert.equal(trip.shopping.length, 2)
})

test('가격·환율·출시일 표시는 확인된 값만 계산한다', () => {
  assert.equal(netProductPrice(product), 198)
  assert.equal(netProductPrice({ ...product, price: undefined }), null)
  assert.equal(releaseText(product), '2026.11.24')
  assert.equal(releaseText({ ...product, releaseDate: undefined }), '공식 페이지에 출시일 표기 없음')
  assert.equal(krwOf(214, '900'), 1926)
  assert.equal(krwOf(214, ''), null)
  assert.equal(krwOf(214, '0'), null)
})

test('첨부 쇼핑 상품마다 JPEG 사진이 있다', () => {
  const sql = readFileSync(new URL('../supabase/manual/japan_shopping_catalog.sql', import.meta.url), 'utf8')
  const products: { no: number }[] = JSON.parse(sql.split('$pinlog$')[1])
  assert.equal(products.length, 769)
  for (const product of products) {
    const image = readFileSync(`public/convini/trend-${product.no}.jpg`)
    assert.equal(image.subarray(0, 3).toString('hex'), 'ffd8ff')
    assert.equal(image.subarray(-2).toString('hex'), 'ffd9')
  }
})

test('쇼핑 추가 SQL은 704~769번만 포함하고 기존 데이터 덮어쓰기를 막는다', () => {
  const master = readFileSync(new URL('../supabase/manual/japan_shopping_catalog.sql', import.meta.url), 'utf8')
  const delta = readFileSync(new URL('../supabase/manual/japan_shopping_catalog_704_769.sql', import.meta.url), 'utf8')
  const all: { no: number }[] = JSON.parse(master.split('$pinlog$')[1])
  const extra: { no: number }[] = JSON.parse(delta.split('$pinlog$')[1])
  assert.equal(extra.length, 66)
  assert.deepEqual(extra, all.filter(p => p.no >= 704 && p.no <= 769))
  assert.match(delta, /is distinct from/)
  assert.match(delta, /on conflict \(id\) do nothing/i)
})
