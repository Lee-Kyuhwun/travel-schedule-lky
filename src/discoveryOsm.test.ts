/**
 * @file discoveryOsm.test.ts — Overpass 타일링/재시도/중복병합 감사 테스트
 * 실행: `node --test --experimental-strip-types src/discoveryOsm.test.ts`
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DISCOVERY_CITIES,
  classifyMergeAudit,
  cleanOpeningHours,
  cleanWebsite,
  decideOverpassRetry,
  formatOsmAddress,
  isExplicitlyClosed,
  parseOverpass,
  parseRetryAfterMs,
  splitBbox,
  splitCityBbox,
  splitOverpassQuery,
} from './discoveryOsm.ts'

const osaka = DISCOVERY_CITIES.find(city => city.id === 'osaka')!

test('splitBbox는 타일을 빠짐없이 덮고 경계만 공유한다', () => {
  const bbox: [number, number, number, number] = [34.6, 135.4, 34.76, 135.56]
  const tiles = splitBbox(bbox, { maxSpanDeg: 0.04 })
  assert.equal(tiles.length, 16) // 0.16/0.04=4 x 4
  assert.deepEqual(tiles[0], [34.6, 135.4, 34.64, 135.44])
  assert.deepEqual(tiles.at(-1), [34.72, 135.52, 34.76, 135.56])

  // 전체 bbox 커버리지: 모든 모서리가 원본 범위 안이고, 인접 타일이 정확히 맞닿는다.
  for (const [s, w, n, e] of tiles) {
    assert.ok(s >= bbox[0] && w >= bbox[1] && n <= bbox[2] && e <= bbox[3])
    assert.ok(n > s && e > w)
    assert.ok(n - s <= 0.04 + 1e-9)
    assert.ok(e - w <= 0.04 + 1e-9)
  }
  const rows = 4, cols = 4
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = tiles[r * cols + c]
      if (c < cols - 1) assert.equal(tile[3], tiles[r * cols + c + 1][1])
      if (r < rows - 1) assert.equal(tile[2], tiles[(r + 1) * cols + c][0])
    }
  }
  // 면적 합 = 원본 면적(겹침 없음)
  const area = tiles.reduce((sum, [s, w, n, e]) => sum + (n - s) * (e - w), 0)
  const original = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1])
  assert.ok(Math.abs(area - original) < 1e-12)
})

test('splitCityBbox/splitOverpassQuery는 결정적이다', () => {
  const a = splitCityBbox(osaka, { maxSpanDeg: 0.05 })
  const b = splitCityBbox(osaka, { maxSpanDeg: 0.05 })
  assert.deepEqual(a, b)
  assert.match(a[0].id, /^osaka-tile-000$/)
  const q1 = splitOverpassQuery(osaka, a[0].bbox)
  const q2 = splitOverpassQuery(osaka, a[0].bbox)
  assert.equal(q1, q2)
  assert.match(q1, /out center tags/)
  // maxSpanDeg=0.05 이면 0.16/4 = 0.04 크기 타일로 분할된다(올림 분할).
  assert.match(q1, /34\.6,135\.4,34\.64,135\.44/)
})

test('decideOverpassRetry는 Retry-After를 존중하고 400에서는 재시도하지 않는다', () => {
  const noRetry = decideOverpassRetry({ status: 400 }, { attempt: 0, maxAttempts: 4, random: () => 0 })
  assert.equal(noRetry.retry, false)
  assert.equal(noRetry.reason, 'http_400')

  const retryAfter = decideOverpassRetry({ status: 429, retryAfterMs: 30_000 }, { attempt: 0, maxAttempts: 4, baseDelayMs: 5_000, maxDelayMs: 120_000, random: () => 0 })
  assert.equal(retryAfter.retry, true)
  assert.equal(retryAfter.waitMs, 30_000)
  assert.match(retryAfter.reason, /retry_after_429/)

  const bounded = decideOverpassRetry({ status: 503 }, { attempt: 2, maxAttempts: 4, baseDelayMs: 5_000, maxDelayMs: 120_000, random: () => 0.999 })
  assert.equal(bounded.retry, true)
  assert.ok(bounded.waitMs >= 20_000)
  assert.ok(bounded.waitMs <= 120_000)

  const maxed = decideOverpassRetry({ status: 503 }, { attempt: 3, maxAttempts: 4, random: () => 0 })
  assert.equal(maxed.retry, false)
  assert.equal(maxed.reason, 'max_attempts')
})

test('parseRetryAfterMs는 초/HTTP-date를 파싱한다', () => {
  assert.equal(parseRetryAfterMs('120', 1_000), 120_000)
  assert.equal(parseRetryAfterMs('Wed, 21 Oct 2015 07:28:00 GMT', Date.parse('Wed, 21 Oct 2015 07:27:30 GMT')), 30_000)
  assert.equal(parseRetryAfterMs('bogus'), null)
})

test('같은 이름이라도 지점/주소가 다르면 병합하지 않는다', () => {
  const payload = {
    elements: [
      { type: 'node', id: 1, lat: 34.6687, lon: 135.5013, tags: { amenity: 'restaurant', name: '스타벅스 도톤보리점', 'addr:street': 'Dotonbori', 'addr:housenumber': '1-1' } },
      { type: 'node', id: 2, lat: 34.6689, lon: 135.5014, tags: { amenity: 'restaurant', name: '스타벅스 난바점', 'addr:street': 'Namba', 'addr:housenumber': '2-2' } },
    ],
  }
  const { places, stats, diagnostics } = parseOverpass(payload, osaka, '2026-11-29', { diagnostics: true })
  assert.equal(places.length, 2)
  assert.equal(stats.merged, 0)
  assert.ok(stats.skippedMergeReasons.branch_conflict >= 1 || stats.skippedMergeReasons.name_conflict >= 1)
  assert.ok(diagnostics?.skipped.some(row => row.reason === 'branch_conflict' || row.reason === 'name_conflict'))
})

test('동일 장소 중복(node/way)만 강한 근거로 병합한다', () => {
  const payload = {
    elements: [
      { type: 'node', id: 10, lat: 34.6687, lon: 135.5013, tags: { amenity: 'restaurant', name: '이치란 도톤보리', 'name:ja': '一蘭 道頓堀店', website: 'https://ichiran.example', 'addr:street': 'Dotonbori', 'addr:housenumber': '1' } },
      { type: 'way', id: 11, center: { lat: 34.66871, lon: 135.50131 }, tags: { amenity: 'restaurant', name: '一蘭 道頓堀店', website: 'https://ichiran.example', 'addr:street': 'Dotonbori', 'addr:housenumber': '1' } },
    ],
  }
  const { places, stats } = parseOverpass(payload, osaka, '2026-11-29')
  assert.equal(places.length, 1)
  assert.equal(stats.merged, 1)
  assert.equal(places[0].website, 'https://ichiran.example/')
})

test('주소/연락처 충돌이 있으면 25m 이내라도 병합하지 않는다', () => {
  const payload = {
    elements: [
      { type: 'node', id: 20, lat: 34.6687, lon: 135.5013, tags: { amenity: 'cafe', name: '테스트 카페', 'addr:street': 'A', 'addr:housenumber': '1', phone: '+81-6-1111-1111' } },
      { type: 'node', id: 21, lat: 34.66871, lon: 135.50131, tags: { amenity: 'cafe', name: '테스트 카페', 'addr:street': 'A', 'addr:housenumber': '2', phone: '+81-6-2222-2222' } },
    ],
  }
  const { places, stats } = parseOverpass(payload, osaka, '2026-11-29')
  assert.equal(places.length, 2)
  assert.equal(stats.merged, 0)
  assert.ok(stats.skippedMergeReasons.address_conflict >= 1 || stats.skippedMergeReasons.contact_conflict >= 1)
})

test('폐업/주소/영업시간은 OSM 태그가 있을 때만 보존하고 시간을 만들지 않는다', () => {
  assert.equal(isExplicitlyClosed({ 'disused:amenity': 'restaurant' }), true)
  assert.equal(isExplicitlyClosed({ end_date: '2024-01-01' }), true)
  assert.equal(isExplicitlyClosed({ check_date: '2024-01-01' }), false)
  assert.equal(cleanOpeningHours(undefined), undefined)
  assert.equal(cleanOpeningHours('Mo-Su 10:00-20:00'), 'Mo-Su 10:00-20:00')
  assert.equal(formatOsmAddress({ 'addr:city': 'Osaka', 'addr:street': 'Dotonbori', 'addr:housenumber': '1-1' }), 'Osaka Dotonbori 1-1')
  assert.equal(cleanWebsite('example.com/path'), 'https://example.com/path')

  const parsed = parseOverpass({
    elements: [
      { type: 'node', id: 30, lat: 34.67, lon: 135.5, tags: { amenity: 'restaurant', name: '폐업가게', 'disused:amenity': 'restaurant', opening_hours: 'Mo-Fr 09:00-18:00', 'addr:full': 'Osaka 1-1', phone: '+81 6 1234 5678', brand: 'TestBrand' } },
      { type: 'node', id: 31, lat: 34.671, lon: 135.501, tags: { amenity: 'restaurant', name: '태그없는가게' } },
    ],
  }, osaka, '2026-11-29')
  const closed = parsed.places.find(p => p.osmId === 30)!
  assert.equal(closed.closed, true)
  assert.equal(closed.openingHours, 'Mo-Fr 09:00-18:00')
  assert.equal(closed.address, 'Osaka 1-1')
  assert.equal(closed.phone, '+81 6 1234 5678')
  assert.equal(closed.brand, 'TestBrand')
  const plain = parsed.places.find(p => p.osmId === 31)!
  assert.equal(plain.closed, undefined)
  assert.equal(plain.openingHours, undefined)
  assert.equal(plain.address, undefined)
})

test('classifyMergeAudit는 병합 쌍을 safe/suspect로 설명한다', () => {
  const safe = classifyMergeAudit({
    nameA: 'Ichiran Dotonbori', nameB: 'Ichiran Dotonbori', addrA: 'Osaka Dotonbori 1', addrB: 'Osaka Dotonbori 1',
    latA: 34.67, lngA: 135.5, latB: 34.67001, lngB: 135.50001, osmIdA: 'node/1', osmIdB: 'way/2',
  })
  assert.equal(safe.verdict, 'safe')
  const suspect = classifyMergeAudit({
    nameA: '스타벅스 난바점', nameB: '스타벅스 우메다점', latA: 34.67, lngA: 135.5, latB: 34.67005, lngB: 135.50005,
  })
  assert.equal(suspect.verdict, 'suspect')
  assert.match(suspect.reason, /지점명|이름/)
})
