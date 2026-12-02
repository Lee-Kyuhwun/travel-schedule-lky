import test from 'node:test'
import assert from 'node:assert/strict'
import { buildTripShareUrl, decodeTripShare, encodeTripShare } from './tripShare.ts'
import type { PlaceRef, Trip } from '../logic.ts'

const SAMPLE_TRIP: Trip = {
  id: 'trip-orig-1',
  name: '오사카 미식 여행',
  city: '오사카',
  country: '일본',
  start: '2026-12-01',
  end: '2026-12-03',
  days: [
    [{ id: 'it-1', kind: 'place', placeId: 'ChIJ-a', alias: '쿠쿠루 본점', time: '12:00' }],
    [{ id: 'it-2', kind: 'memo', text: '도톤보리 산책' }],
    [],
  ],
  flights: [],
  stays: [],
  checklist: [{ id: 'c-1', text: '여권', done: true }],
  expenses: [],
  shopping: [
    { id: 's-1', text: '유키미 다이후쿠', done: false, image: '/convini/trend-1.jpg', price: 200 },
    { id: 's-2', text: '로컬 사진', done: false, image: 'data:image/png;base64,AAAA' },
  ],
}

const SAMPLE_VAULT: PlaceRef[] = [
  { placeId: 'ChIJ-a', alias: '쿠쿠루 본점', note: '줄 설 수 있음' },
  { placeId: 'ChIJ-unused', alias: '안 쓰는 장소' },
]

test('공유 토큰을 생성하고 다른 환경에서 안전하게 복원한다', async () => {
  const token = await encodeTripShare(SAMPLE_TRIP, SAMPLE_VAULT)
  assert.ok(token.startsWith('z1.') || token.startsWith('p1.'))

  const decoded = await decodeTripShare(token)
  assert.ok(decoded)
  assert.equal(decoded.trip.name, '오사카 미식 여행')
  assert.notEqual(decoded.trip.id, SAMPLE_TRIP.id) // 충돌 방지를 위해 새 ID 발급
  assert.equal(decoded.trip.days[0]?.[0]?.kind, 'place')
  assert.equal(decoded.trip.shopping[0]?.image, '/convini/trend-1.jpg')
  // 인라인 data URL 이미지는 URL 길이를 줄이기 위해 공유 시 제외한다
  assert.equal(decoded.trip.shopping[1]?.image, undefined)
  // 해당 여행과 연결된 보관함만 포함된다
  assert.deepEqual(decoded.vault.map(v => v.placeId), ['ChIJ-a'])
})

test('손상되거나 유효하지 않은 공유 토큰은 null 을 돌려준다', async () => {
  assert.equal(await decodeTripShare(''), null)
  assert.equal(await decodeTripShare('z1.not-valid-base64!!!'), null)
  assert.equal(await decodeTripShare('x1.invalid'), null)
})

test('buildTripShareUrl 은 /design-fixture 를 루트로 정규화해 공유 주소를 만든다', () => {
  const url = buildTripShareUrl('https://pinlog.example', '/design-fixture', 't1', 'z1.abc')
  assert.equal(url, 'https://pinlog.example/#/trip/t1?s=z1.abc')
})
