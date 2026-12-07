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
  // 지점명이 붙은 이름은 150m 안에서만 같은 가게로 본다. 2자 이름 조각은 품는 것으로 치지 않는다.
  assert.equal(findKansaiPhoto(idx, { names: ['道頓堀 今井 本店'], lat: 34.6688, lng: 135.5024 })?.u, 't1')
  assert.equal(findKansaiPhoto(idx, { names: ['道頓堀 今井 本店'], lat: 34.6705, lng: 135.5025 }), undefined)
  assert.equal(findKansaiPhoto(idx, { names: ['今井'], lat: 34.6686, lng: 135.5025 }), undefined)
})

test('간사이 사진: JSON 이 가리키는 로컬 사진(/…)은 모두 public/ 에 있다', async () => {
  const { existsSync } = await import('node:fs')
  const { default: photos } = await import('./kansaiPhotos.json', { with: { type: 'json' } })
  const { default: now } = await import('./kansaiNow.json', { with: { type: 'json' } })
  const cards = Object.values(now as Record<string, Record<string, { photo?: string }[]>>).flatMap(city => Object.values(city).flat())
  const paths = [...(photos as KansaiPhoto[]).map(x => x.u), ...cards.map(c => c.photo ?? '')].filter(u => u.startsWith('/'))
  assert.ok(paths.length > 1300)
  assert.deepEqual(paths.filter(u => !existsSync(new URL(`../public${u}`, import.meta.url))), [])
})
