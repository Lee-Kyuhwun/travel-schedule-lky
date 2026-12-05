/**
 * @file nearbyAlternatives.test.ts — 주변 대체 장소의 거리·필터·정렬 계약
 *
 * 인기·평점 없이 ‘같은 음식 우선 → 가까운 순’만 검증한다.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import {
  distanceMeters, formatDistance, loadNearbyAlternatives, nearbyBounds,
  loadNearbyPicks, pickNearbyAlternatives, pickNearbyPicks, practicalKindOf, type NearbyPoi,
} from './nearbyAlternatives.ts'

const current = { name: '현재 라멘집', lat: 34.69, lng: 135.5, cat: 'restaurant', cuisine: 'ramen' }

const poi = (patch: Partial<NearbyPoi> & Pick<NearbyPoi, 'key' | 'lat' | 'lng'>): NearbyPoi => ({
  name: patch.key, kind: 'restaurant', ...patch,
})

test('bbox 는 현재 좌표를 중심으로 남북·동서를 만든다', () => {
  const b = nearbyBounds(current)
  assert.ok(b.north > current.lat && b.south < current.lat)
  assert.ok(b.east > current.lng && b.west < current.lng)
})

test('Haversine 거리는 0에서 0이고 대칭이다', () => {
  assert.equal(distanceMeters(current, current), 0)
  const other = { lat: 34.691, lng: 135.5 }
  assert.equal(distanceMeters(current, other), distanceMeters(other, current))
  assert.ok(distanceMeters(current, other) > 100 && distanceMeters(current, other) < 115)
})

test('자기 자신·다른 업종은 빼고 같은 음식을 먼저, 가까운 순으로 자른다', () => {
  const items = [
    poi({ key: 'self', lat: 34.69005, lng: 135.5, cuisine: 'ramen' }),
    poi({ key: 'same-name', name: current.name, lat: 34.6905, lng: 135.5, cuisine: 'ramen' }),
    poi({ key: 'kind-near', lat: 34.6905, lng: 135.5002, cuisine: 'sushi' }),
    poi({ key: 'food-far', lat: 34.695, lng: 135.5, cuisine: 'ramen' }),
    poi({ key: 'cafe', kind: 'cafe', lat: 34.6906, lng: 135.5002, cuisine: 'coffee' }),
    poi({ key: 'shop', kind: 'shopping', lat: 34.6902, lng: 135.5002 }),
  ]
  const picked = pickNearbyAlternatives(items, current)
  assert.deepEqual(picked.map(p => p.key), ['food-far', 'kind-near', 'cafe'])
  assert.ok(picked.every(p => p.distanceM > 40))
})

test('같은 cuisine 이 없으면 같은 대분류(kind)만 남는다', () => {
  const items = [
    poi({ key: 'ramen', lat: 34.6905, lng: 135.5, cuisine: 'ramen' }),
    poi({ key: 'shop', kind: 'shopping', lat: 34.6901, lng: 135.5 }),
    poi({ key: 'cafe', kind: 'cafe', lat: 34.6907, lng: 135.5, cuisine: 'coffee' }),
  ]
  assert.deepEqual(pickNearbyAlternatives(items, { ...current, cuisine: 'sushi' }).map(p => p.key), ['ramen', 'cafe'])
  assert.deepEqual(pickNearbyAlternatives(items, { ...current, cuisine: undefined }).map(p => p.key), ['ramen', 'cafe'])
})

test('카테고리 대분류 매핑은 DB·PINLOG 표기를 모두 받는다', () => {
  assert.equal(practicalKindOf('restaurant'), 'food')
  assert.equal(practicalKindOf('cafe'), 'food')
  assert.equal(practicalKindOf('supermarket'), 'shop')
  assert.equal(practicalKindOf('sight'), 'sight')
  assert.equal(practicalKindOf('lodging'), undefined)
})

test('거리 표기는 1km 미만 m, 이상 km', () => {
  assert.equal(formatDistance(40), '40m')
  assert.equal(formatDistance(1234), '1.2km')
})

test('nearby-pois 를 bbox·limit 로 호출하고 후보를 거른다', async () => {
  let called = ''
  const items = [
    poi({ key: 'ramen', lat: 34.6905, lng: 135.5, cuisine: 'ramen' }),
    poi({ key: 'shop', kind: 'shopping', lat: 34.6902, lng: 135.5 }),
  ]
  const result = await loadNearbyAlternatives(current, {
    fetcher: async input => {
      called = String(input)
      return new Response(JSON.stringify({ items }), { status: 200 })
    },
  })
  assert.match(called, /\/api\/v1\/nearby-pois\?/)
  assert.match(called, /north=/)
  assert.match(called, /limit=200/)
  assert.deepEqual(result.map(p => p.key), ['ramen'])
})

test('상세 근처 추천: 음식점·명소만, 자기 자신 제외, 가까운 순', () => {
  const picks = pickNearbyPicks([
    poi({ key: 'self', name: '현재 라멘집', lat: 34.6901, lng: 135.5 }),
    poi({ key: 'shop', kind: 'shopping', lat: 34.6905, lng: 135.5 }),
    poi({ key: 'far-sight', kind: 'sight', lat: 34.699, lng: 135.5 }),
    poi({ key: 'near-cafe', kind: 'cafe', lat: 34.6906, lng: 135.5 }),
    poi({ key: 'mid-food', kind: 'restaurant', lat: 34.693, lng: 135.5 }),
  ], current, 3)
  assert.deepEqual(picks.map(p => p.key), ['near-cafe', 'mid-food', 'far-sight'])
})

test('게스트: 로그인 페이지(HTML)나 401 이 오면 LoginRequired 로 구분한다', async () => {
  for (const res of [new Response('', { status: 401 }), new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } })]) {
    await assert.rejects(loadNearbyPicks(current, { fetcher: async () => res }), { name: 'LoginRequired' })
  }
})
