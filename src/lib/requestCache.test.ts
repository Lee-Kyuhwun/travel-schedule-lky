/**
 * @file requestCache.test.ts — 동일 요청 병합(Mock) 테스트
 *
 * 실제 Google 호출 없이 가짜 비동기 함수의 실행 횟수만 센다.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { sharedRequest, type CacheEntry } from './requestCache.ts'

test('동시에 같은 키를 요청하면 실제 실행은 1회', async () => {
  const cache = new Map<string, CacheEntry<number>>()
  let calls = 0
  const run = async () => { calls++; return 42 }
  const [a, b] = await Promise.all([
    sharedRequest(cache, 'same', 60_000, run),
    sharedRequest(cache, 'same', 60_000, run),
  ])
  assert.equal(a, 42)
  assert.equal(b, 42)
  assert.equal(calls, 1)
})

test('TTL 안의 재요청은 캐시, TTL이 지나면 재실행', async () => {
  const cache = new Map<string, CacheEntry<number>>()
  let calls = 0
  const run = async () => ++calls
  assert.equal(await sharedRequest(cache, 'k', 1000, run, undefined, 0), 1)
  assert.equal(await sharedRequest(cache, 'k', 1000, run, undefined, 500), 1)
  assert.equal(await sharedRequest(cache, 'k', 1000, run, undefined, 1001), 2)
})

test('실패한 요청은 캐시에서 제거되어 다음 요청이 재시도', async () => {
  const cache = new Map<string, CacheEntry<number>>()
  let calls = 0
  const run = async () => { calls++; if (calls === 1) throw new Error('network'); return 7 }
  await assert.rejects(sharedRequest(cache, 'k', 60_000, run))
  assert.equal(await sharedRequest(cache, 'k', 60_000, run), 7)
  assert.equal(calls, 2)
})

test('캐시 적중 시 onHit 콜백으로 중복 횟수를 셀 수 있다', async () => {
  const cache = new Map<string, CacheEntry<string>>()
  let hits = 0
  const run = async () => 'ok'
  await sharedRequest(cache, 'k', 60_000, run)
  await sharedRequest(cache, 'k', 60_000, run, () => { hits++ })
  assert.equal(hits, 1)
})
