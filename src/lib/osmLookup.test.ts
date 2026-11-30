/**
 * @file osmLookup.test.ts — Overpass 후보 판정 테스트
 *
 * 확인: 클릭한 OSM type+id 를 정확히 고르는지, 같은 이름의 다른 매장을 함부로 합치지
 *       않는지, 주소·영업시간·웹사이트가 태그에 있을 때만 전달되는지.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { overpassElementQuery, overpassNearbyQuery, parseOsmLookup } from './osmLookup.ts'

const click = { lat: 34.6617, lng: 135.5019 }

test('클릭한 OSM way id를 정확히 찾고 확인된 상세 필드만 옮긴다', () => {
  const payload = {
    elements: [{
      type: 'way', id: 451572345, center: { lat: 34.66168, lon: 135.50195 },
      tags: {
        'name:ko': '난바 파크스', 'name:ja': 'なんばパークス', shop: 'mall',
        'addr:city': '大阪市', 'addr:street': '難波', 'addr:housenumber': '2-10-70',
        opening_hours: '10:00-21:00', website: 'nambaparks.example', phone: '+81 6 1234 5678',
      },
    }],
  }
  const result = parseOsmLookup(payload, click, { osmType: 'way', osmId: 451572345 })
  assert.equal(result.poi?.key, 'osm-way-451572345')
  assert.equal(result.poi?.name, '난바 파크스')
  assert.equal(result.poi?.native, 'なんばパークス')
  assert.equal(result.poi?.kind, 'shopping')
  assert.equal(result.poi?.address, '大阪市 難波 2-10-70')
  assert.equal(result.poi?.openingHours, '10:00-21:00')
  assert.equal(result.poi?.website, 'https://nambaparks.example/')
  assert.equal(result.poi?.phone, '+81 6 1234 5678')
  assert.deepEqual(result.candidates, [])
})

test('같은 건물의 같은 이름 점포가 둘이면 자동 확정하지 않고 후보로 남긴다', () => {
  const payload = {
    elements: [
      { type: 'node', id: 1, lat: 34.6617, lon: 135.5019, tags: { name: 'カフェ', amenity: 'cafe' } },
      { type: 'node', id: 2, lat: 34.66171, lon: 135.50191, tags: { name: 'カフェ', amenity: 'cafe' } },
    ],
  }
  const result = parseOsmLookup(payload, click)
  assert.equal(result.poi, undefined)
  assert.equal(result.candidates.length, 2)
})

test('정확한 id가 없고 단일 이름 후보가 60m 이내면 확정한다', () => {
  const payload = {
    elements: [{ type: 'node', id: 9, lat: 34.6618, lon: 135.5020, tags: { name: 'たこ焼き', amenity: 'restaurant', cuisine: 'takoyaki' } }],
  }
  const result = parseOsmLookup(payload, click)
  assert.equal(result.poi?.name, 'たこ焼き')
  assert.equal(result.poi?.kind, 'food')
})

test('폐업/비활성 태그가 있는 요소는 후보에서 제외한다', () => {
  const result = parseOsmLookup({
    elements: [{ type: 'node', id: 3, lat: 34.6617, lon: 135.5019, tags: { name: '閉店', amenity: 'restaurant', disused: 'yes' } }],
  }, click)
  assert.equal(result.poi, undefined)
  assert.equal(result.candidates.length, 0)
})

test('Overpass 질의는 type/id와 주변 반경을 사용한다', () => {
  assert.equal(overpassElementQuery('way', 12), '[out:json][timeout:8];way(12);out center tags;')
  assert.match(overpassNearbyQuery(34.6, 135.5, 60), /nwr\(around:60,34\.6,135\.5\)\[name\]/)
})
