/**
 * @file placeCoordCache.test.ts — 좌표 L2 캐시 순수 로직 테스트
 *
 * 실제 Google/Supabase 호출 없이 허용 필드 검증·만료 판정만 확인한다.
 * 30일 상한 자체는 마이그레이션의 CHECK 제약이 최종 강제한다.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { PLACE_COORD_TTL_MS, coordFromRow, isValidPlaceCoord } from './placeCoord.ts'

test('좌표 TTL 상수는 30일', () => {
  assert.equal(PLACE_COORD_TTL_MS, 30 * 24 * 60 * 60 * 1000)
})

test('place_id와 유효 범위의 위도·경도만 캐시 대상', () => {
  assert.equal(isValidPlaceCoord({ id: 'ChIJabc', lat: 35.6, lng: 139.7 }), true)
  assert.equal(isValidPlaceCoord({ id: '', lat: 35.6, lng: 139.7 }), false)
  assert.equal(isValidPlaceCoord({ id: 'x', lat: 90.1, lng: 0 }), false)
  assert.equal(isValidPlaceCoord({ id: 'x', lat: 0, lng: -180.1 }), false)
  assert.equal(isValidPlaceCoord({ id: 'x', lat: Number.NaN, lng: 0 }), false)
  assert.equal(isValidPlaceCoord({ id: 'x', lat: '35', lng: 0 }), false)
})

test('만료된 좌표 행은 읽지 않는다', () => {
  const now = Date.parse('2026-11-27T00:00:00Z')
  assert.deepEqual(
    coordFromRow({ place_id: 'p', lat: 1, lng: 2, expires_at: '2026-12-01T00:00:00Z' }, now),
    { id: 'p', lat: 1, lng: 2, expiresAt: Date.parse('2026-12-01T00:00:00Z') },
  )
  assert.equal(coordFromRow({ place_id: 'p', lat: 1, lng: 2, expires_at: '2026-11-26T00:00:00Z' }, now), null)
  assert.equal(coordFromRow({ place_id: 'p', lat: 1, lng: 2, expires_at: 'not-a-date' }, now), null)
})

test('깨진 좌표 행은 캐시에 넣지 않는다', () => {
  const now = Date.now()
  assert.equal(coordFromRow({ place_id: 'p', lat: 100, lng: 2, expires_at: new Date(now + 1000).toISOString() }, now), null)
  assert.equal(coordFromRow({ place_id: 42, lat: 1, lng: 2, expires_at: new Date(now + 1000).toISOString() }, now), null)
})
