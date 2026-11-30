/**
 * @file poi.test.ts — 지도 POI 식별·카드 변환 규칙 테스트
 *
 * 확인: OSM key 가 안정적인 대체 ID 가 되는지, 확인된 Google ID 를 우선하는지,
 *       같은 건물의 서로 다른 두 POI 를 좌표만으로 합치지 않는지, 카탈로그 값이
 *       기존 상세 카드 모델로 빠짐없이 옮겨지는지.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { decodeOsmPoiFeatureId, poiPlaceId, poiPlaceInfo, poiSourceUrl, toMapPoi, vectorPoiToMapPoi, visiblePois, type MapPoi } from './poi.ts'

const base: MapPoi = {
  key: 'osaka:osm-way-451572345',
  name: '난바 파크스',
  native: 'なんばパークス',
  area: '미나미',
  kind: 'shopping',
  tag: '쇼핑몰',
  intro: '난바의 쇼핑몰. OpenStreetMap에 등록된 장소.',
  lat: 34.6616826,
  lng: 135.5019491,
  sourceLabel: 'OpenStreetMap',
  sourceUrl: 'https://www.openstreetmap.org/way/451572345',
  osmType: 'way',
  osmId: 451572345,
}

test('POI ID 는 확인된 Google ID 를 우선하고, 없으면 OSM key 대체 ID 를 쓴다', () => {
  assert.equal(poiPlaceId(base), 'pinlog-poi:osaka:osm-way-451572345')
  assert.equal(poiPlaceId({ ...base, placeId: 'ChIJNambaParks' }), 'ChIJNambaParks')
})

test('POI 이름·원문·지역·소개·카테고리를 기존 상세 카드 모델로 옮긴다', () => {
  const p = poiPlaceInfo(base)
  assert.equal(p.name, '난바 파크스')
  assert.equal(p.nativeName, 'なんばパークス')
  assert.equal(p.cat, 'shopping')
  assert.equal(p.cuisineLabel, '쇼핑몰')
  assert.equal(p.area, '미나미')
  assert.equal(p.address, '미나미 일대')
  assert.equal(p.intro, base.intro)
  assert.equal(p.minimal, true)
  assert.equal(p.country, 'JP')
  assert.equal(p.sourceUrl, 'https://www.openstreetmap.org/way/451572345')
})

test('원문이 한국어 이름과 같으면 중복 표시하지 않는다', () => {
  assert.equal(poiPlaceInfo({ ...base, native: '난바 파크스' }).nativeName, undefined)
})

test('같은 건물의 서로 다른 POI 를 좌표만으로 합치지 않는다', () => {
  const coffee = { ...base, key: 'osaka:osm-node-1', name: '카페', lat: 34.66169, lng: 135.50195 }
  const shop = { ...base, key: 'osaka:osm-node-2', name: '상점', lat: 34.66169, lng: 135.50195 }
  const list = visiblePois([coffee, shop], 80)
  assert.deepEqual(list.map(p => p.key), ['osaka:osm-node-1', 'osaka:osm-node-2'])
})

test('중복 key 와 잘못된 좌표는 지도 레이어에서 제외한다', () => {
  const list = visiblePois([
    base,
    { ...base, name: '중복' },
    { ...base, key: 'osaka:osm-node-bad', lat: 999 },
  ], 80)
  assert.deepEqual(list.map(p => p.name), ['난바 파크스'])
})

test('OSM 원본 링크가 없으면 key 에서 만든다', () => {
  assert.equal(poiSourceUrl({ key: 'kyoto:osm-node-123' }), 'https://www.openstreetmap.org/node/123')
  assert.equal(poiSourceUrl({ key: 'unexpected' }), undefined)
})

test('OpenMapTiles feature id를 OSM type+id로 복원한다', () => {
  // OpenFreeMap 실제 타일: way 451572345 → 4515723452
  assert.deepEqual(decodeOsmPoiFeatureId(4515723452), { osmType: 'way', osmId: 451572345 })
  assert.deepEqual(decodeOsmPoiFeatureId(1234567891), { osmType: 'node', osmId: 123456789 })
  assert.deepEqual(decodeOsmPoiFeatureId(1234567893), { osmType: 'relation', osmId: 123456789 })
  assert.equal(decodeOsmPoiFeatureId(42), null)
  assert.equal(decodeOsmPoiFeatureId('nope'), null)
})

test('벡터 POI는 원본 ID와 확인된 필드만 MapPoi로 만든다', () => {
  const poi = vectorPoiToMapPoi({
    osmType: 'node', osmId: 77, name: '카페', lat: 34.67, lng: 135.5,
    kind: 'cafe', tag: '카페', website: 'http://unsafe.example', openingHours: '09:00-18:00',
  })
  assert.equal(poi?.key, 'osm-node-77')
  assert.equal(poi?.sourceUrl, 'https://www.openstreetmap.org/node/77')
  assert.equal(poi?.website, undefined)
  assert.equal(poi?.openingHours, '09:00-18:00')
})

test('API 행의 잘못된 좌표·이름과 비https 링크를 거부한다', () => {
  assert.equal(toMapPoi({ key: 'x', name: '장소', lat: 999, lng: 135 }), null)
  const poi = toMapPoi({ key: 'x', name: '장소', lat: 34.6, lng: 135.5, website: 'javascript:alert(1)', address: '오사카' })
  assert.equal(poi?.website, undefined)
  assert.equal(poi?.address, '오사카')
})
