import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findKansaiPhoto, type KansaiPhoto } from './kansaiPhotos.ts'

const idx: KansaiPhoto[] = [
  { p: 'ChIJabc1234567', ko: '도톤보리', ja: '道頓堀', lat: 34.6687, lng: 135.5013, u: 'g1', s: 'g' },
  { ko: '이마이 본점', ja: '今井 本店', lat: 34.6686, lng: 135.5025, u: 't1', s: 't' },
]

test('간사이 사진: 첨부 경로와 Place ID를 우선하고 동명 지점과 이름 일부 일치를 제외한다', () => {
  assert.equal(findKansaiPhoto(idx, { id: 'ChIJabc1234567', names: [], lat: 0, lng: 0 })?.u, 'g1')
  assert.equal(findKansaiPhoto(idx, { path: 't1', id: 'ChIJabc1234567', names: [], lat: 0, lng: 0 })?.u, 't1')
  assert.equal(findKansaiPhoto(idx, { path: null, id: 'ChIJabc1234567', names: [], lat: 0, lng: 0 }), undefined)
  assert.equal(findKansaiPhoto(idx, { names: ['今井本店'], lat: 34.6690, lng: 135.5020 })?.u, 't1')
  assert.equal(findKansaiPhoto(idx, { names: ['今井本店'], lat: 34.70, lng: 135.50 }), undefined)
  assert.equal(findKansaiPhoto(idx, { names: ['다른 가게'], lat: 34.6686, lng: 135.5025 }), undefined)
  assert.equal(findKansaiPhoto(idx, { names: ['道頓堀 今井 本店'], lat: 34.6688, lng: 135.5024 }), undefined)
  assert.equal(findKansaiPhoto(idx, { names: ['今井'], lat: 34.6686, lng: 135.5025 }), undefined)
  assert.equal(findKansaiPhoto(idx, { id: 'ChIJotherPlace', names: ['道頓堀'], lat: 34.6687, lng: 135.5013 }), undefined)
  assert.equal(findKansaiPhoto(idx, { id: 'pinlog-osaka-dotonbori', names: ['道頓堀'], lat: 34.6687, lng: 135.5013 })?.u, 'g1')
  assert.equal(findKansaiPhoto([...idx, { ...idx[1], u: 't2', lng: 135.5029 }], { names: ['今井 本店'], lat: 34.6686, lng: 135.5025 }), undefined)
})

test('간사이 사진: JSON 이 가리키는 로컬 사진(/…)은 모두 public/ 에 있다', async () => {
  const { existsSync } = await import('node:fs')
  const { default: photos } = await import('./kansaiPhotos.json', { with: { type: 'json' } })
  const { default: now } = await import('./kansaiNow.json', { with: { type: 'json' } })
  const { default: gourmet } = await import('./kansaiGourmet.json', { with: { type: 'json' } })
  const cards = Object.values(now as Record<string, Record<string, { photo?: string }[]>>).flatMap(city => Object.values(city).flat())
  const paths = new Set(photos.map(x => x.u))
  assert.equal(paths.size, 1257)
  assert.deepEqual([...paths].filter(u => !existsSync(new URL(`../public${u}`, import.meta.url))), [])
  assert.deepEqual(gourmet.filter(x => !paths.has(`/kansai/gourmet/${x.id}.jpg`)), [])
  assert.deepEqual(cards.filter(c => c.photo && !paths.has(c.photo)), [])
  assert.ok(!paths.has('/kansai/spots/osaka_spot_017.jpg'))
  assert.ok(photos.filter(x => x.s === 'w').every(x => x.author && x.page && x.license))
})
