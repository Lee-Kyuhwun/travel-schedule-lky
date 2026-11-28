/**
 * @file mapsLink.test.ts — Google Maps URL 파서·SSRF 주소 판정 단위 테스트
 *
 * 실제 Google 호출 없이 공식 Maps URL 형식, 다국어 이름, 지도 중심과 장소 좌표 분리,
 * 검색/길찾기 거부, 단축 링크 분류, 사설 IP 차단을 검증한다.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { extractMapsUrl, isAllowedMapsHost, isPlaceId, parseMapsUrl } from './mapsLink.ts'
import { isPrivateAddress } from './mapsLinkFetch.ts'

const ID = 'ChIJN1t_tDeuEmsRUsoyG83frY4'

test('공식 place URL에서 장소명·실제 좌표·지도 중심을 구분한다', () => {
  const u = `https://www.google.com/maps/place/%E5%A4%A7%E9%98%AA%E5%9F%8E/@34.6873,135.5259,17z/data=!3m1!4b1!4m6!3m5!1s0x6000e7d!8m2!3d34.687315!4d135.525915`
  const p = parseMapsUrl(u)
  assert.equal(p.kind, 'place')
  assert.equal(p.name, '大阪城')
  assert.equal(p.lat, 34.687315)
  assert.equal(p.lng, 135.525915)
  assert.deepEqual(p.center, { lat: 34.6873, lng: 135.5259 })
})

test('한국어 장소명이 든 place URL을 디코드한다', () => {
  const p = parseMapsUrl('https://maps.google.com/maps/place/%EA%B2%BD%EB%B3%B5%EA%B6%81/@37.5796,126.977,17z')
  assert.equal(p.kind, 'place')
  assert.equal(p.name, '경복궁')
  assert.equal(p.lat, undefined) // @는 지도 중심일 뿐 장소 좌표가 아니다
  assert.deepEqual(p.center, { lat: 37.5796, lng: 126.977 })
})

test('Android 공유 경로의 장소명 뒤 주소를 이름에서 분리한다', () => {
  const korean = parseMapsUrl('https://www.google.com/maps/place/%EB%8F%88%ED%82%A4%ED%98%B8%ED%85%8C+%EB%82%9C%EB%B0%94%EC%84%BC%EB%8B%88%EC%B9%98%EB%A7%88%EC%97%90%EC%A0%90+12-7+Nanbasennichimae,+Chuo+Ward,+Osaka,+542-0075+%EC%9D%BC%EB%B3%B8/data=!4m2!3m1!1s0x6000e76bbad41287:0x744feec4f654c4ee')
  assert.equal(korean.kind, 'place')
  assert.equal(korean.name, '돈키호테 난바센니치마에점')
  assert.equal(korean.lat, undefined) // 주소만 있고 실제 좌표는 없다 → 자동 등록하지 않고 검색

  const english = parseMapsUrl('https://www.google.com/maps/place/Don+Quijote+Dotonbori+2+Chome-5-9+Nishishinsaibashi,+Chuo+Ward,+Osaka/data=!4m2!3m1!1s0x6000e713958ada0f:0xa6c7d55c403feb')
  assert.equal(english.name, 'Don Quijote Dotonbori')
})

test('query_place_id와 place_id: query를 모두 공식 식별자로 읽는다', () => {
  const a = parseMapsUrl(`https://www.google.com/maps/search/?api=1&query=Osaka+Castle&query_place_id=${ID}`)
  assert.equal(a.kind, 'place')
  assert.equal(a.placeId, ID)
  assert.equal(a.name, 'Osaka Castle')

  const b = parseMapsUrl(`https://www.google.com/maps?q=place_id%3A${ID}`)
  assert.equal(b.kind, 'place')
  assert.equal(b.placeId, ID)
})

test('좌표 query가 있으면 실제 장소 좌표로 쓰고, 지도 중심과 섞지 않는다', () => {
  const p = parseMapsUrl(`https://www.google.com/maps?q=34.6937,135.5023&query_place_id=${ID}`)
  assert.equal(p.kind, 'place')
  assert.equal(p.lat, 34.6937)
  assert.equal(p.lng, 135.5023)
  assert.equal(p.center, undefined)
})

test('단축 URL은 서버 해석 대상으로 분류한다', () => {
  assert.equal(parseMapsUrl('https://maps.app.goo.gl/abc123').kind, 'redirect')
  assert.equal(parseMapsUrl('https://goo.gl/maps/abc123').kind, 'redirect')
  assert.equal(parseMapsUrl('https://goo.gl/notmaps').kind, 'invalid')
})

test('검색 결과·길찾기·지도 화면 링크는 자동 장소 등록 대상이 아니다', () => {
  assert.equal(parseMapsUrl('https://www.google.com/maps/search/?api=1&query=osaka+restaurant').kind, 'search')
  assert.equal(parseMapsUrl('https://www.google.com/maps/dir/?api=1&destination=Osaka').kind, 'directions')
  assert.equal(parseMapsUrl('https://www.google.com/maps/@34.69,135.50,13z').kind, 'map')
  assert.equal(parseMapsUrl('https://www.google.com/maps?q=34.69,135.50').kind, 'search')
})

test('좌표만 있는 링크는 장소를 확정하지 않는다', () => {
  const p = parseMapsUrl('https://www.google.com/maps/place/34.6937,135.5023')
  assert.equal(p.kind, 'map') // 이름 대신 좌표만 있으므로 자동 등록하지 않는다.
  assert.match(p.message ?? '', /좌표만/)
  // 실제 좌표가 있더라도 이름/Place ID가 없으면 resolve 단계에서 자동 등록하지 않는다.
  const q = parseMapsUrl(`https://www.google.com/maps/place/@34.69,135.50,17z/data=!3d34.6937!4d135.5023`)
  assert.equal(q.kind, 'map')
  assert.match(q.message ?? '', /좌표만/)
})

test('허용 도메인만 통과하고 유사 도메인·포트·사용자정보는 거부한다', () => {
  assert.equal(isAllowedMapsHost('www.google.com'), true)
  assert.equal(isAllowedMapsHost('maps.google.co.jp'), true)
  assert.equal(isAllowedMapsHost('www.google.com.au'), true)
  assert.equal(isAllowedMapsHost('www.google.com.evil.test'), false)
  assert.equal(isAllowedMapsHost('maps.app.goo.gl'), true)
  assert.equal(parseMapsUrl('https://www.google.com.evil.test/maps/place/x').kind, 'invalid')
  assert.equal(parseMapsUrl('https://www.google.com:8443/maps/place/x').kind, 'invalid')
  assert.equal(parseMapsUrl('https://user:pass@www.google.com/maps/place/x').kind, 'invalid')
})

test('공유 텍스트에서 Google 지도 URL만 꺼낸다', () => {
  assert.equal(
    extractMapsUrl('이 장소를 보세요 https://maps.app.goo.gl/abc123?utm=1 그리고 다른 링크'),
    'https://maps.app.goo.gl/abc123?utm=1',
  )
  assert.equal(extractMapsUrl('https://example.com/x'), 'https://example.com/x')
  assert.equal(extractMapsUrl('Google 지도 공유'), undefined)
  assert.equal(extractMapsUrl('maps.app.goo.gl/abc'), 'https://maps.app.goo.gl/abc')
})

test('Place ID 형식을 검사한다', () => {
  assert.equal(isPlaceId(ID), true)
  assert.equal(isPlaceId('short'), false)
  assert.equal(isPlaceId('has space 12345'), false)
})

test('SSRF 방어: 사설·루프백·링크로컬·메타데이터 IP를 차단한다', () => {
  for (const ip of ['127.0.0.1', '10.0.0.1', '172.16.0.1', '192.168.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '224.0.0.1', '::1', 'fc00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPrivateAddress(ip), true, ip)
  }
  for (const ip of ['8.8.8.8', '142.250.72.14', '2606:4700:4700::1111']) {
    assert.equal(isPrivateAddress(ip), false, ip)
  }
})
