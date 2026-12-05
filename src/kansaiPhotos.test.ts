import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findKansaiPhoto, type KansaiPhoto } from './kansaiPhotos.ts'

const idx: KansaiPhoto[] = [
  { p: 'ChIJabc1234567', ko: '도톤보리', ja: '道頓堀', lat: 34.6687, lng: 135.5013, u: 'g1', s: 'g' },
  { ko: '이마이 본점', ja: '今井 本店', lat: 34.6686, lng: 135.5025, u: 't1', s: 't' },
]

test('간사이 사진: Place ID 우선, 없으면 이름+300m, 멀거나 이름이 다르면 없음', () => {
  assert.equal(findKansaiPhoto(idx, { id: 'ChIJabc1234567', names: [], lat: 0, lng: 0 })?.u, 'g1')
  assert.equal(findKansaiPhoto(idx, { names: ['今井本店'], lat: 34.6690, lng: 135.5020 })?.u, 't1')
  assert.equal(findKansaiPhoto(idx, { names: ['今井本店'], lat: 34.70, lng: 135.50 }), undefined)
  assert.equal(findKansaiPhoto(idx, { names: ['다른 가게'], lat: 34.6686, lng: 135.5025 }), undefined)
})
