import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filterGourmet, isGourmetRestaurant } from './kansaiGourmet.ts'

test('첨부 목록은 중복 없이 세 도시의 가게를 보존하고 Google 정보를 포함하지 않는다', () => {
  const data = JSON.parse(readFileSync(new URL('./kansaiGourmet.json', import.meta.url), 'utf8'))
  assert.equal(data.length, 543)
  assert.equal(new Set(data.map((p: { tabelogUrl: string }) => p.tabelogUrl)).size, 543)
  assert.deepEqual(['osaka', 'kyoto', 'nara'].map(city => data.filter((p: { city: string }) => p.city === city).length), [310, 171, 62])
  assert.ok(data.every((p: object) => !('googleScore' in p) && !('lat' in p) && !('lng' in p)))
  assert.ok(data.every(isGourmetRestaurant))
})

test('DB 응답의 잘못된 필드나 안전하지 않은 링크는 거부한다', () => {
  const data = JSON.parse(readFileSync(new URL('./kansaiGourmet.json', import.meta.url), 'utf8'))
  assert.equal(isGourmetRestaurant({ ...data[0], photoUrl: 'javascript:alert(1)' }), false)
  assert.equal(isGourmetRestaurant({ ...data[0], signatureMenus: [{ priceJpy: '천 엔' }] }), false)
  assert.equal(isGourmetRestaurant(null), false)
})

test('도시와 음식 종류 및 한일 상호 검색을 함께 적용한다', () => {
  const entries = [
    { city: 'osaka', nameKr: '가게', nameJp: '店', category: '카레', subCategory: '카레', area: '난바' },
    { city: 'kyoto', nameKr: '다른 가게', nameJp: '別店', category: '카레', subCategory: '카레', area: '교토' },
  ]
  assert.deepEqual(filterGourmet(entries, 'osaka', '카레', '店'), [entries[0]])
  assert.deepEqual(filterGourmet(entries, 'osaka', '라멘', ''), [])
})

test('맛집 탭은 패키지 분류 필드(현지인 추천·가격 등급·장단점)로 나눈다', async () => {
  const { gourmetForTab, GOURMET_TABS } = await import('./kansaiGourmet.ts')
  const { default: data } = await import('./kansaiGourmet.json', { with: { type: 'json' } })
  const all = data as any[]
  const count = (city: string, tab: string) => gourmetForTab(all, city, tab).length
  // 원본 패키지 집계와 같아야 한다: 현지인 추천 198곳, 초가성비 124 + 가성비 220곳, 단점에 대기·줄 67곳
  assert.equal(['osaka', 'kyoto', 'nara'].reduce((n, c) => n + count(c, 'local'), 0), 198)
  assert.equal(['osaka', 'kyoto', 'nara'].reduce((n, c) => n + count(c, 'budget'), 0), 344)
  assert.equal(['osaka', 'kyoto', 'nara'].reduce((n, c) => n + count(c, 'queue'), 0), 67)
  assert.ok(gourmetForTab(all, 'osaka', 'local').every(p => p.localRecommended === true && p.city === 'osaka'))
  assert.ok(gourmetForTab(all, 'kyoto', 'queue').every(p => /대기|줄|웨이팅|행렬/.test(p.prosCons?.split('단점')[1] ?? '')))
  assert.ok(!('korean' in GOURMET_TABS), '한국인 여행객은 탐닉 자료로 채운다')
  const queue = gourmetForTab(all, 'kyoto', 'queue')
  assert.ok(queue.every((p, i) => i === 0 || (queue[i - 1].tabelogReviews ?? 0) >= (p.tabelogReviews ?? 0)))
  assert.deepEqual(gourmetForTab(all, 'osaka', 'unknown'), [])
})
