import test from 'node:test'
import assert from 'node:assert/strict'
import { externalMapUrl, mapLoadErrorMessage, popupShift } from './mapFallback.ts'

test('좌표가 없으면 Google 지도 홈을 연다', () => {
  assert.equal(externalMapUrl([]), 'https://www.google.com/maps')
})

test('한 곳은 좌표 검색 링크로 연다', () => {
  assert.equal(
    externalMapUrl([{ lat: 34.6937, lng: 135.5023 }]),
    'https://www.google.com/maps/search/?api=1&query=34.693700,135.502300',
  )
})

test('여러 곳은 첫 장소에서 마지막 장소까지 경유지와 함께 연다', () => {
  const url = new URL(externalMapUrl([
    { lat: 34.6937, lng: 135.5023 },
    { lat: 34.67, lng: 135.5 },
    { lat: 34.685, lng: 135.52 },
  ]))
  assert.equal(url.searchParams.get('api'), '1')
  assert.equal(url.searchParams.get('origin'), '34.693700,135.502300')
  assert.equal(url.searchParams.get('destination'), '34.685000,135.520000')
  assert.equal(url.searchParams.get('waypoints'), '34.670000,135.500000')
})

test('경유지는 Google 최대 개수인 9개까지만 넣는다', () => {
  const points = Array.from({ length: 12 }, (_, i) => ({ lat: 34 + i / 100, lng: 135 + i / 100 }))
  const url = new URL(externalMapUrl(points))
  assert.deepEqual(url.searchParams.get('waypoints')?.split('|'), points.slice(1, 10).map(p => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`))
  assert.equal(url.searchParams.get('destination'), `${points[11].lat.toFixed(6)},${points[11].lng.toFixed(6)}`)
})

test('범위를 벗어난 좌표는 링크에서 제외한다', () => {
  assert.equal(externalMapUrl([{ lat: Number.NaN, lng: 135 }, { lat: 91, lng: 135 }]), 'https://www.google.com/maps')
  assert.equal(
    externalMapUrl([{ lat: 200, lng: 200 }, { lat: 34.6937, lng: 135.5023 }]),
    'https://www.google.com/maps/search/?api=1&query=34.693700,135.502300',
  )
})

test('오류 값은 사용자 문구로 정리하고 알 수 없으면 기본 안내를 쓴다', () => {
  assert.equal(mapLoadErrorMessage(new Error('Google Maps 응답이 지연되고 있어요.')), 'Google Maps 응답이 지연되고 있어요.')
  assert.equal(mapLoadErrorMessage('네트워크 오류'), '네트워크 오류')
  assert.match(mapLoadErrorMessage({ unexpected: true }), /초기화하지 못했어요/)
})

test('마커 위 카드: 지도 안이면 그대로, 잘리면 잘린 만큼(+여백) 지도를 민다', () => {
  const box = { left: 0, right: 400, top: 0 }
  assert.deepEqual(popupShift({ left: 50, right: 300, top: 200 }, box, 120), [0, 0])
  // 왼쪽으로 20px 넘침 → 왼쪽으로 28px(여백 8) 이동
  assert.deepEqual(popupShift({ left: -20, right: 230, top: 200 }, box), [-28, 0])
  // 오른쪽으로 넘침
  assert.deepEqual(popupShift({ left: 200, right: 410, top: 200 }, box), [18, 0])
  // 위쪽 검색·칩(120px) 아래로 숨음 → 위로 이동
  assert.deepEqual(popupShift({ left: 50, right: 300, top: 100 }, box, 120), [0, -28])
})
