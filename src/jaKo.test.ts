/**
 * @file jaKo.test.ts — Hot Pepper 한국어 표시 모델과 추천 다양성 단위 테스트
 *
 * 검증: 광고성 이름 분리, 가나 음역, 음식 분류(우동·해산물·돼지고기 꼬치), 제공 조건 분리,
 *       예산·영업시간 표기, 비음식 공간 제외, 날짜 기반 결정적 다양성 정렬.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { budgetKo, classifyFood, cleanShopName, dailyDiverseOrder, displayShop, diversifyMixed, hoursKo, isFoodVenue, staticKo } from './jaKo.ts'
import type { HotPepperShop, Mixed } from './hotpepper.ts'
import type { Spot } from './curation.ts'

const shop = (over: Partial<HotPepperShop> = {}): HotPepperShop => ({ id: 'J1', name: '店', ...over })

test('개별룸·설명을 이름에서 분리하고 가나를 한글 음역한다', () => {
  const s = shop({
    name: '個室 熟成肉と海鮮 こなれ 難波店',
    kana: 'コシツ ジュクセイニクトカイセン コナレ ナンバテン',
    genre: '居酒屋',
    subGenre: '和食',
    catch: '熟成肉と海鮮を楽しむ個室居酒屋',
    budget: '4001～5000円',
    station: '難波',
  })
  const v = displayShop(s)
  assert.equal(v.nameJa, 'こなれ 難波店')
  assert.equal(v.nameKo, '코나레 난바점')
  assert.equal(v.cuisine, '숙성육·해산물 요리')
  assert.equal(v.style, '이자카야')
  assert.equal(v.budget, '¥4,001~5,000')
  assert.ok(v.offers.includes('개별룸'))
})

test('焼とんya 같은 영문 포함 상호는 보존하고 돼지고기 꼬치구이로 분류한다', () => {
  const s = shop({
    name: '串焼き 焼とんya たゆたゆ お初天神店',
    kana: 'クシヤキ ヤキトンヤ タユタユ オハツテンジンテン',
    genre: '居酒屋',
    subGenre: '焼き鳥',
    catch: '焼きとんの串焼き',
    station: 'お初天神',
  })
  const v = displayShop(s)
  assert.equal(v.nameJa, '焼とんya たゆたゆ お初天神店')
  assert.equal(v.nameKo, '야키톤야 타유타유 오하츠텐진점')
  assert.equal(v.cuisine, '돼지고기 꼬치구이')
})

test('우동 전문점이 이자카야 장르로 와도 음식 종류는 우동으로 우선 분류한다', () => {
  const v = classifyFood(shop({ name: 'つるとんたん 梅田店', genre: '居酒屋', catch: 'うどん' }))
  assert.equal(v.cuisine, '우동')
  assert.equal(v.style, '이자카야')
})

test('가나만 남은 상호는 광고 문구 없이 직접 음역하고 지점을 띄어 쓴다', () => {
  const v = cleanShopName({ name: '本格家庭料理 あっとほーむばー ぼくるーむ', kana: 'ほんかくかていりょうりあっとほーむばーぼくるーむ' })
  assert.equal(v.nameJa, 'あっとほーむばー ぼくるーむ')
  assert.equal(v.nameKo, '앗토호무바 보쿠루무')
  assert.equal(cleanShopName({ name: 'まんぷく屋 梅田店', kana: 'まんぷくやうめだてん' }).nameKo, '만푸쿠야 우메다점')
  assert.equal(cleanShopName({ name: '串カツ肉カブキ 大阪梅田', kana: 'クシカツニクカブキ オオサカウメダ' }).nameKo, '쿠시카츠니쿠카부키 오사카 우메다')
})

test('무한리필·무제한·개별룸은 음식 종류가 아니라 제공 조건으로 분리한다', () => {
  const v = classifyFood(shop({ name: '海鮮居酒屋 〇〇', genre: '居酒屋', catch: '海鮮と飲み放題', freeFood: 'あり', freeDrink: 'あり', privateRoom: 'あり' }))
  assert.equal(v.cuisine, '해산물 요리')
  assert.deepEqual(v.offers, ['음식 무한리필', '음료·주류 무제한', '개별룸'])
})

test('카라오케·파티 공간은 음식 근거가 없으면 제외한다', () => {
  assert.equal(isFoodVenue(shop({ genre: 'カラオケ・パーティ', name: 'パーティールーム 〇〇' })), false)
  assert.equal(isFoodVenue(shop({ genre: 'カラオケ・パーティ', catch: '海鮮料理' })), true)
})

test('예산과 영업시간을 한국어 표기로 바꾼다', () => {
  assert.equal(budgetKo('3001～4000円'), '¥3,001~4,000')
  const h = hoursKo('月～日、祝日、祝前日: 11:30-23:00（L.O. 22:00）')
  assert.match(h, /매일/)
  assert.match(h, /공휴일/)
  assert.match(h, /주문 마감/)
  assert.doesNotMatch(hoursKo('月～金、祝日、祝前日: 17:00～24:00 (料理L.O. 23:00 ドリンクL.O. 23:30)\n定休日: 年末年始(12/31・1/1)'), /[料理ドリンク年末年始]/u)
})

test('정적 용어 사전은 번역 API 없이 반복 용어를 처리한다', () => {
  assert.equal(staticKo('居酒屋'), '이자카야')
  assert.equal(staticKo('飲み放題'), '음료·주류 무제한')
  assert.equal(staticKo('알 수 없는 문장'), '')
})

test('날짜가 같으면 PINLOG 추천 순서가 같고, 최근 노출 항목은 뒤로 미룬다', () => {
  const spot = (key: string, tag: string, area: string): Spot => ({
    key, city: 'osaka', kind: 'food', ko: key, ja: key, area, tag, intro: '',
    lat: 0, lng: 0, source: { label: 'test', url: 'https://example.com' },
  })
  const spots = [
    spot('osaka:a', '이자카야', '난바'), spot('osaka:b', '이자카야', '난바'),
    spot('osaka:c', '이자카야', '우메다'), spot('osaka:d', '이자카야', '우메다'),
    spot('osaka:e', '라멘', '난바'), spot('osaka:f', '스시', '우메다'),
  ]
  const a = dailyDiverseOrder(spots, { city: 'osaka', date: '2026-11-29' })
  const b = dailyDiverseOrder(spots, { city: 'osaka', date: '2026-11-29' })
  assert.deepEqual(a.map(s => s.key), b.map(s => s.key))
  assert.equal(a.length, spots.length)
  assert.ok(new Set(a.slice(0, 3).map(s => s.tag)).size >= 2)
  const recent = dailyDiverseOrder(spots, { city: 'osaka', date: '2026-11-29', recent: ['osaka:a'] })
  assert.notEqual(recent[0].key, 'osaka:a')
  const nextDay = dailyDiverseOrder(spots, { city: 'osaka', date: '2026-11-30' })
  assert.notDeepEqual(a.map(s => s.key), nextDay.map(s => s.key))
})

test('추천순 다양성은 같은 음식 종류만 앞에 몰리지 않게 하고 Hot Pepper 단독을 초반에 노출한다', () => {
  type G = { id: string; name: string }
  const google: Mixed<G>[] = Array.from({ length: 20 }, (_, i) => ({
    google: { id: `g${i}`, name: `이자카야 ${i}` },
  }))
  const hp: Mixed<G>[] = [
    { hp: shop({ id: 'h1', name: 'ラーメン 一', genre: 'ラーメン' }) },
    { hp: shop({ id: 'h2', name: '寿司 二', genre: '寿司' }) },
  ]
  const out = diversifyMixed([...google, ...hp], { date: '2026-11-29' })
  assert.equal(out.length, 22)
  assert.ok(out.slice(0, 5).some(m => m.hp))
  assert.equal(new Set(out.map(m => m.google?.id ?? m.hp?.id)).size, 22)
})
