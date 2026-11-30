/**
 * @file placeSnapshot.test.ts — 사용자 소유 스냅샷 검증·좌표 규칙 테스트
 *
 * Google·Supabase 없이 실행한다. Google 출처는 거부하고, custom 좌표 키를 만들며,
 * 좌표가 없으면 마커용으로 인정하지 않는지 확인한다.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { mergeSnapshotSeed, snapshotFromRow, snapshotHasCoord, snapshotSeed } from './placeSnapshot.ts'

const google = { id: 'row-1', provider: 'google', provider_place_id: 'ChIJ-abc' }

test('Google Place ID 행을 사용자 소유 스냅샷으로 바꾼다', () => {
  const s = snapshotFromRow({ name: '  우동집  ', address: '오사카', lat: 34.6, lng: 135.5, category: 'restaurant', source: 'osm' }, google)
  assert.ok(s)
  assert.equal(s.id, 'ChIJ-abc')
  assert.equal(s.name, '우동집')
  assert.equal(s.cat, 'restaurant')
  assert.equal(s.source, 'osm')
})

test('Google 출처와 잘못된 좌표·카테고리는 저장 값으로 인정하지 않는다', () => {
  assert.equal(snapshotFromRow({ name: 'x', lat: 1, lng: 2, source: 'google' }, google), null)
  const s = snapshotFromRow({ lat: 1, lng: 999, category: 'rocket', source: 'user' }, google)
  assert.ok(s)
  assert.equal(s.lat, undefined)
  assert.equal(s.lng, undefined)
  assert.equal(s.cat, undefined)
})

test('custom 장소는 custom:<uuid> 키를 만들고 좌표 없이도 보존한다', () => {
  const s = snapshotFromRow({ name: '내가 정한 이름', source: 'user' }, { id: 'uuid-1', provider: 'custom', provider_place_id: null })
  assert.ok(s)
  assert.equal(s.id, 'custom:uuid-1')
  assert.equal(s.name, '내가 정한 이름')
  assert.equal(snapshotHasCoord(s), false)
})

test('사용자 별칭이 있으면 스냅샷 이름을 별칭으로 덮어쓴다', () => {
  const seed = snapshotSeed({ id: 'x', name: 'OSM 이름', source: 'osm', lat: 1, lng: 2 }, '내 별칭')
  assert.equal(seed.name, '내 별칭')
  assert.equal(seed.lat, 1)
  assert.equal(seed.lng, 2)
})

test('좌표가 한쪽만 있거나 범위를 벗어나면 마커 대상이 아니다', () => {
  assert.equal(snapshotHasCoord({ id: 'x', lat: 1, source: 'osm' }), false)
  assert.equal(snapshotHasCoord({ id: 'x', lat: 91, lng: 0, source: 'osm' }), false)
  assert.equal(snapshotHasCoord({ id: 'x', lat: 34.6, lng: 135.5, source: 'osm' }), true)
})

test('이름만 있던 스냅샷에 자체 추천 좌표를 보완하고 기존 이름은 유지한다', () => {
  const merged = mergeSnapshotSeed(
    { id: 'x', name: '사용자가 붙인 이름', source: 'user' },
    { id: 'x', name: '츠텐카쿠', lat: 34.6525, lng: 135.5063, source: 'curated' },
  )
  assert.equal(merged.name, '사용자가 붙인 이름')
  assert.equal(merged.lat, 34.6525)
  assert.equal(merged.lng, 135.5063)
  assert.equal(merged.source, 'curated')
})

test('이미 저장된 좌표는 새 seed 좌표로 덮어쓰지 않는다', () => {
  const merged = mergeSnapshotSeed(
    { id: 'x', lat: 34.6, lng: 135.5, cat: 'sight', source: 'user' },
    { id: 'x', lat: 35, lng: 136, source: 'curated' },
  )
  assert.equal(merged.lat, 34.6)
  assert.equal(merged.lng, 135.5)
  assert.equal(merged.cat, 'sight')
})