/**
 * @file placeHydration.test.ts — DB First 장소 조립·반복 조회·동시 요청 테스트
 *
 * 실제 Google/Supabase를 호출하지 않는다. 저장 가능한 값만으로 카드를 만드는지,
 * 10/100/1,000회 반복에서 Google 호출이 0회인지, 같은 요청 20개가 1회로 합쳐지는지 검증한다.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { hydrateSeeds, minimalPlaceInfo } from './placeHydration.ts'
import { sharedRequest, type CacheEntry } from './requestCache.ts'
import type { PlaceInfo } from '../logic.ts'

const seed = {
  id: 'ChIJ-db-first',
  name: '사용자가 저장한 이름',
  lat: 34.6687,
  lng: 135.5013,
  cat: 'restaurant' as const,
}

test('저장 가능한 별칭·좌표만으로 최소 카드를 만들고 Google 필드는 넣지 않는다', () => {
  const p = minimalPlaceInfo(seed)
  assert.ok(p)
  assert.equal(p.name, '사용자가 저장한 이름')
  assert.equal(p.minimal, true)
  assert.equal(p.rating, undefined)
  assert.equal(p.address, '')
  assert.equal(p.source, 'google')
})

test('좌표가 없으면 Google 조회 전 단계에서 unresolved로 남긴다', () => {
  assert.equal(minimalPlaceInfo({ id: 'x', name: '이름만 있음' }), null)
  const r = hydrateSeeds([{ id: 'x', name: '이름만 있음' }, seed])
  assert.deepEqual(r.unresolved, ['x'])
  assert.equal(r.found.length, 1)
})

test('잘못된 좌표·중복 ID는 카드/조회 대상에서 제외한다', () => {
  assert.equal(minimalPlaceInfo({ id: 'bad', name: 'x', lat: 999, lng: 0 }), null)
  const r = hydrateSeeds([seed, seed])
  assert.equal(r.found.length, 1)
})

test('DB에 좌표가 있는 같은 장소 1,000회 조회는 Google 호출 0회', () => {
  // DB에서 읽은 좌표 + 저장 별칭을 한 번 조립해 L1에 넣는다.
  const cache = new Map<string, PlaceInfo>()
  const dbFirst = hydrateSeeds([seed]).found
  for (const p of dbFirst) cache.set(p.id, p)
  let googleCalls = 0
  for (let i = 0; i < 1_000; i++) {
    const hit = cache.get(seed.id)
    if (!hit) {
      googleCalls++
      cache.set(seed.id, { ...seed, address: '', source: 'google' })
    }
  }
  assert.equal(googleCalls, 0)
  assert.equal(cache.size, 1)
})

test('같은 장소 동시 20요청은 single-flight로 Google 1회', async () => {
  const cache = new Map<string, CacheEntry<PlaceInfo>>()
  let googleCalls = 0
  const run = () => {
    googleCalls++
    return new Promise<PlaceInfo>(resolve => setTimeout(() => resolve({ ...seed, address: '', source: 'google' }), 5))
  }
  const all = Array.from({ length: 20 }, () => sharedRequest(cache, seed.id, 60_000, run))
  const list = await Promise.all(all)
  assert.equal(googleCalls, 1)
  assert.equal(new Set(list.map(p => p.id)).size, 1)
})

test('캐시 만료 뒤에는 한 번만 다시 조회하고 그 결과를 재사용한다', async () => {
  const cache = new Map<string, CacheEntry<PlaceInfo>>()
  let calls = 0
  const run = async () => { calls++; return { ...seed, address: '', source: 'google' as const } }
  await sharedRequest(cache, seed.id, 10, run, undefined, 0)
  await sharedRequest(cache, seed.id, 10, run, undefined, 5)
  assert.equal(calls, 1)
  await sharedRequest(cache, seed.id, 10, run, undefined, 20)
  await sharedRequest(cache, seed.id, 10, run, undefined, 21)
  assert.equal(calls, 2)
})

test('DB 좌표 미스 시에만 Google로 폴백하고, 성공 뒤 다음 조회는 DB 카드를 쓴다', () => {
  let googleCalls = 0
  // 첫 진입: DB 좌표 없음 → 기존 Google 경로 1회.
  const first = hydrateSeeds([{ id: seed.id, name: seed.name }])
  if (first.unresolved.length) googleCalls++
  // Google 성공 후 좌표가 L2에 저장됐다고 가정.
  const second = hydrateSeeds([{ id: seed.id, name: seed.name, lat: seed.lat, lng: seed.lng }])
  assert.equal(googleCalls, 1)
  assert.equal(second.found.length, 1)
  assert.equal(second.found[0].minimal, true)
})
