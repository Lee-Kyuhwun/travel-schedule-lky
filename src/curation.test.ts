/**
 * @file curation.test.ts — 여행 홈 편집 데이터 무결성과 순수 함수 테스트
 * 실행: `npm test`. 데이터가 깨지면(없는 코스 장소, 지역 불일치, 중복 key) 화면에서 섹션이 조용히 비므로 여기서 막는다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { COURSES, EDITORIAL_SECTIONS, GUIDES, SPOTS, citiesOfTrip, ddayLabel, editorialSpots, nearbySpots, pickNearest, spotOf } from './curation.ts'
import { DISCOVERY_PLACE_IDS } from './discoveryPlaceIds.ts'
import { DISCOVERY_EVIDENCE } from './discoveryEvidence.ts'
import type { PlaceInfo } from './logic.ts'

test('추천 장소 key 는 유일하고 DB 키 형식(도시:슬러그)을 지킨다', () => {
  const keys = SPOTS.map(s => s.key)
  assert.equal(new Set(keys).size, keys.length)
  for (const s of SPOTS) {
    assert.match(s.key, /^[a-z]+:[a-z0-9-]{1,40}$/)
    assert.ok(s.key.startsWith(s.city + ':'), s.key)
    assert.ok(/^https:\/\//.test(s.source.url), s.key)
  }
})

test('발행 장소마다 실시간 검색 없이 사용할 고유 Place ID를 가진다', () => {
  assert.deepEqual(Object.keys(DISCOVERY_PLACE_IDS).sort(), SPOTS.map(s => s.key).sort())
  const ids = Object.values(DISCOVERY_PLACE_IDS)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) assert.match(id ?? '', /^[A-Za-z0-9_-]{10,}$/)
  for (const [key, evidence] of Object.entries(DISCOVERY_EVIDENCE)) {
    assert.ok(spotOf(key), key)
    assert.ok(evidence.sources.length > 0, key)
    for (const source of evidence.sources) assert.match(source.url, /^https:\/\//)
  }
})

test('지역·코스가 실제 추천 장소를 가리킨다', () => {
  for (const s of SPOTS) {
    const g = GUIDES.find(x => x.city === s.city)
    assert.ok(g?.areas.some(a => a.name === s.area), `${s.key} 지역 ${s.area}`)
  }
  for (const c of COURSES) for (const k of c.stops) assert.equal(spotOf(k)?.city, c.city, `${c.id} → ${k}`)
})

test('여행 도시 문자열에서 입력 순서대로 도시를 찾는다', () => {
  assert.deepEqual(citiesOfTrip('교토, 오사카 · 나라').map(c => c.id), ['kyoto', 'osaka', 'nara'])
  assert.deepEqual(citiesOfTrip('오사카').map(c => c.id), ['osaka'])
  assert.deepEqual(citiesOfTrip('하와이'), [])
})

test('D-Day 표시', () => {
  assert.equal(ddayLabel('2026-12-01', '2026-12-04', '2026-12-07'), 'D-3')
  assert.equal(ddayLabel('2026-12-04', '2026-12-04', '2026-12-07'), 'D-Day')
  assert.equal(ddayLabel('2026-12-06', '2026-12-04', '2026-12-07'), '여행 3일차')
  assert.equal(ddayLabel('2026-12-08', '2026-12-04', '2026-12-07'), '여행 완료')
  assert.equal(ddayLabel('bad', '2026-12-04', '2026-12-07'), '')
})

test('검색 결과는 1.5km 안의 가장 가까운 곳만 연결한다', () => {
  const at = (id: string, lat: number, lng: number) => ({ id, name: id, address: '', lat, lng, source: 'google' }) as PlaceInfo
  const spot = { lat: 34.6687, lng: 135.5013 }
  assert.equal(pickNearest([at('far', 34.70, 135.50), at('near', 34.6690, 135.5015)], spot)?.id, 'near')
  assert.equal(pickNearest([at('other-branch', 34.70, 135.50)], spot), null)
  assert.equal(pickNearest([], spot), null)
})

test('편집 섹션의 참조는 유효하고 모든 장소가 도시별 홈에 연결된다', () => {
  for (const s of EDITORIAL_SECTIONS) {
    const spots = editorialSpots(s)
    assert.equal(spots.length, s.keys.length, `${s.id}: 없는 key`)
    for (const p of spots) assert.equal(p.city, s.city, `${s.id} → ${p.key}`)
  }
  for (const city of ['osaka', 'kyoto', 'nara']) {
    const used = EDITORIAL_SECTIONS.filter(s => s.city === city).flatMap(s => s.keys)
    assert.deepEqual(
      [...new Set(used)].sort(),
      SPOTS.filter(s => s.city === city).map(s => s.key).sort(),
      `${city}: 홈에서 빠진 장소`,
    )
  }
})

test('내 일정 주변 추천은 같은 도시·1.6km 안에서만 고른다', () => {
  const spot = spotOf('osaka:imai')!
  const anchors = [{ name: spot.ko, lat: spot.lat, lng: spot.lng }]
  const exclude = new Set([spot.key])
  const near = nearbySpots('osaka', anchors, exclude)
  assert.ok(near.length > 0)
  assert.ok(near.every(x => x.meters <= 1600 && x.spot.city === 'osaka' && x.spot.key !== spot.key))
  assert.equal(nearbySpots('kyoto', anchors, exclude).length, 0)
  assert.equal(nearbySpots('osaka', [], exclude).length, 0)
})

test('신규 장소는 공개 보도와 실제 오픈 날짜를 가진다', () => {
  const fresh = SPOTS.filter(s => s.openedAt)
  assert.ok(fresh.length >= 3)
  for (const s of fresh) {
    assert.match(s.openedAt!, /^2026-\d{2}-\d{2}$/)
    assert.ok(s.source.url.startsWith('https://'))
  }
})


test('전달받은 맛집 후보는 도시별 개수와 안전한 원문 링크를 유지한다', () => {
  const candidates: { id: string; city: string; tabelogUrl: string; snsSource: string | null }[] = JSON.parse(readFileSync(new URL('./restaurantCandidates.json', import.meta.url), 'utf8'))
  assert.equal(candidates.length, 36)
  assert.equal(new Set(candidates.map(p => p.id)).size, 36)
  assert.deepEqual(['오사카', '교토', '나라'].map(city => candidates.filter(p => p.city === city).length), [27, 5, 4])
  for (const p of candidates) {
    assert.match(p.tabelogUrl, /^https:\/\/tabelog\.com\//)
    if (p.snsSource) assert.match(p.snsSource, /^https:\/\/x\.com\//)
  }
})
