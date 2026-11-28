/**
 * @file curation.test.ts — 여행 홈 편집 데이터 무결성과 순수 함수 테스트
 * 실행: `npm test`. 데이터가 깨지면(없는 코스 장소, 지역 불일치, 중복 key) 화면에서 섹션이 조용히 비므로 여기서 막는다.
 */
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { COURSES, GUIDES, SPOTS, citiesOfTrip, ddayLabel, pickNearest, spotOf } from './curation.ts'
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

test('DB 쓰기 허용 key 목록(마이그레이션)이 SPOTS 와 같다', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261128120000_curated_place_ids.sql', import.meta.url), 'utf8')
  const inDb = [...sql.matchAll(/\('([a-z]+:[a-z0-9-]+)'\)/g)].map(m => m[1]).sort()
  assert.deepEqual(inDb, SPOTS.map(s => s.key).sort())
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
