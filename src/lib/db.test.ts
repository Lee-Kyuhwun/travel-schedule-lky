/**
 * @file db.test.ts — DB 행 → 앱 모델 매퍼 테스트 (DB 연결 없음)
 *
 * 역할: 중첩 select 응답(여행+자식들, 보관함+컬렉션)이 일차·순서대로 조립되는지 검증한다.
 * 의존성: `db.ts` 의 `toTrip`, `toLibrary`, `TripRow`.
 * Java 대응: Entity→DTO 매퍼 단위 테스트. DB 없이 행 객체만 넣어 보는 방식이 같다.
 * 학습 문법: 구조 분해, 배열 map, 타입 별칭 픽스처, assert.deepEqual.
 */

// DB 행 → 앱 상태 변환(toTrip / toLibrary) 단위 테스트. DB 없이 순수 함수만 검증한다 (JUnit 의 매퍼 테스트).
import test from 'node:test'
import assert from 'node:assert/strict'
import { toLibrary, toTrip, type TripRow } from './db.ts'

// 테스트용 여행 행: 일정 순서를 일부러 뒤섞어 정렬을 검증한다
const row: TripRow = {
  id: 't1', name: '간사이', city: '오사카', country: '일본', start_date: '2026-12-11', end_date: '2026-12-13',
  itinerary_items: [
    { id: 'i3', day_index: 1, position: 0, kind: 'memo', alias: null, visit_time: null, stay_minutes: null, memo: '점심 예약', places: null },
    { id: 'i2', day_index: 0, position: 1, kind: 'place', alias: null, visit_time: null, stay_minutes: null, memo: null, places: { provider_place_id: 'G2' } },
    { id: 'i1', day_index: 0, position: 0, kind: 'place', alias: '라멘집', visit_time: '12:30:00', stay_minutes: 60, memo: '현금만', places: { provider_place_id: 'G1' } },
    { id: 'i9', day_index: 7, position: 0, kind: 'place', alias: null, visit_time: null, stay_minutes: null, memo: null, places: { provider_place_id: 'G9' } },
  ],
  flights: [{ id: 'f1', position: 0, flight_no: 'KE723', from_code: 'ICN', dep_date: '2026-12-11', dep_time: '09:35:00', to_code: 'KIX', arr_date: '2026-12-11', arr_time: '11:20:00' }],
  stays: [{ id: 's1', position: 0, alias: null, check_in: '2026-12-11', check_out: '2026-12-13', day_indexes: [], places: { provider_place_id: 'H1' } }],
  checklist_items: [{ id: 'c2', position: 1, text: '환전', done: false }, { id: 'c1', position: 0, text: '여권', done: true }],
  shopping_items: [
    { id: 's2', position: 1, text: '치약', done: true, qty: null, image: null, price_yen: null, price_mode: null, tax_rate: null, tax_free: null, tax_free_counter: null, store: null, purchased_on: null, memo: null, refund_fee_pct: null, source_url: null, source_label: null, use_for: null },
    { id: 's1', position: 0, text: '립밤', done: false, qty: 2, image: 'data:image/jpeg;base64,AAAA', price_yen: 11000, price_mode: 'included', tax_rate: 10, tax_free: true, tax_free_counter: null, store: '돈키호테', purchased_on: '2026-12-12', memo: '무향', refund_fee_pct: 15, source_url: 'https://example.com/item', source_label: '공식 상품 페이지', use_for: 'bring' },
  ],
  expenses: [{ id: 'e1', position: 0, spent_on: '2026-12-11', title: '패스', amount: 5600, currency: 'JPY' }],
}

test('행을 일차·순서대로 조립하고 시각은 HH:MM 으로 바꾼다', () => {
  const t = toTrip(row)
  assert.equal(t.days.length, 3) // 12-11 ~ 12-13
  assert.deepEqual(t.days[0], [
    { id: 'i1', kind: 'place', placeId: 'G1', alias: '라멘집', time: '12:30', stay: 60, memo: '현금만' },
    { id: 'i2', kind: 'place', placeId: 'G2' }, // null 필드는 키가 없어야 한다
  ])
  assert.deepEqual(t.days[1], [{ id: 'i3', kind: 'memo', text: '점심 예약' }])
  assert.deepEqual(t.days[2], []) // 기간 밖(day_index 7) 항목은 버린다
  assert.equal(t.country, '일본')
  assert.equal(t.flights[0].depTime, '09:35')
  assert.deepEqual(t.checklist.map(c => c.text), ['여권', '환전'])
  assert.deepEqual(t.shopping, [
    { id: 's1', text: '립밤', done: false, qty: 2, image: 'data:image/jpeg;base64,AAAA', price: 11000, priceMode: 'included', taxRate: 10, taxFree: true, store: '돈키호테', purchasedOn: '2026-12-12', memo: '무향', sourceUrl: 'https://example.com/item', sourceLabel: '공식 상품 페이지', useFor: 'bring', refundFeePct: 15 },
    { id: 's2', text: '치약', done: true }, // null qty/image/면세 필드는 키를 만들지 않는다
  ])
  assert.deepEqual(t.stays[0], { id: 's1', placeId: 'H1', checkIn: '2026-12-11', checkOut: '2026-12-13' })
})

test('보관함은 순서대로, 컬렉션은 연결된 장소의 Place ID 로 만든다', () => {
  const lib = toLibrary([
    { alias: null, note: '예약 필수', position: 1, places: { provider_place_id: 'G2' }, collection_places: [{ collection_id: 'c1' }] },
    { alias: '단골', note: null, position: 0, places: { provider_place_id: 'G1' }, collection_places: [] },
  ], [{ id: 'c1', name: '맛집', position: 0 }])
  assert.deepEqual(lib.vault, [{ placeId: 'G1', alias: '단골' }, { placeId: 'G2', note: '예약 필수' }])
  assert.deepEqual(lib.collections, [{ id: 'c1', name: '맛집', placeIds: ['G2'] }])
})
