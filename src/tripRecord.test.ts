/**
 * @file tripRecord.test.ts — 여행 기록 요약이 기존 데이터만 정확히 세는지 고정한다.
 * 여행 전·중에는 요약을 만들지 않고, 방문 완료·사진은 추정하지 않으며, 원본 데이터를 바꾸지 않는다.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tripRecord } from './tripRecord.ts'
import { tripStatus } from './tripPhase.ts'
import type { PlaceRef, Trip } from './logic.ts'

const trip = (over: Partial<Trip> = {}): Trip => ({
  id: 't1', name: '오사카', city: '오사카', start: '2026-12-01', end: '2026-12-03',
  days: [[], [], []], flights: [], stays: [], checklist: [], expenses: [], shopping: [], ...over,
})
// 여행 후: 종료 다음 날
const after = tripStatus('2026-12-01', '2026-12-03', '2026-12-04')

test('여행 기록은 여행 후에만 만든다 (전·중·날짜 미정은 null)', () => {
  const t = trip()
  assert.equal(tripRecord(t, tripStatus('2026-12-01', '2026-12-03', '2026-11-30'), []), null)
  assert.equal(tripRecord(t, tripStatus('2026-12-01', '2026-12-03', '2026-12-03'), []), null)
  assert.equal(tripRecord(t, tripStatus('', '', ''), []), null)
  assert.ok(tripRecord(t, after, []))
})

test('여행 기간과 일수는 기존 날짜 계산을 그대로 쓴다', () => {
  const r = tripRecord(trip(), after, [])
  assert.ok(r)
  assert.equal(r.period, '2026.12.01 - 12.03')
  assert.equal(r.totalDays, 3)
})

test('일차별 저장 일정은 장소·메모를 나눠 세고 등록이 없는 일차는 숨긴다', () => {
  const t = trip({
    days: [
      [
        { id: 'a', kind: 'place', placeId: 'p1', alias: '라멘집' },
        { id: 'b', kind: 'place', placeId: 'p1' },
        { id: 'm', kind: 'memo', text: '점심 예약' },
        { id: 'e', kind: 'memo', text: '   ' },
      ],
      [],
      [{ id: 'c', kind: 'place', placeId: 'p2', alias: '  ' }],
    ],
  })
  const r = tripRecord(t, after, [])
  assert.ok(r)
  assert.deepEqual(r.days, [
    { index: 0, date: '2026-12-01', places: 2, memos: 1, names: ['라멘집'] },
    { index: 2, date: '2026-12-03', places: 1, memos: 0, names: [] },
  ])
  assert.equal(r.scheduled, 3)
  assert.equal(r.distinct, 2)
})

test('방문 완료·여행 사진은 저장된 값이 없어 null 이다 (추정 금지)', () => {
  const t = trip({ days: [[{ id: 'a', kind: 'place', placeId: 'p1', alias: '라멘집' }]] })
  const r = tripRecord(t, after, [])
  assert.ok(r)
  assert.equal(r.visited, null)
  assert.equal(r.photos, null)
})

test('경비는 기존 항목을 통화별로 합산하고 통화 코드순으로 보여준다', () => {
  const t = trip({
    expenses: [
      { id: 'x', date: '2026-12-01', title: '라멘', amount: 12000, currency: 'KRW' },
      { id: 'y', date: '2026-12-02', title: '커피', amount: 800, currency: 'JPY' },
      { id: 'z', date: '2026-12-02', title: '택시', amount: 3000, currency: 'KRW' },
    ],
  })
  const r = tripRecord(t, after, [])
  assert.ok(r)
  assert.deepEqual(r.expenses, [{ currency: 'JPY', amount: 800 }, { currency: 'KRW', amount: 15000 }])
  assert.equal(r.expenseCount, 3)
})

test('사올 것은 구매 완료 수만 세고 가격 없는 상품은 구매 금액에 더하지 않는다', () => {
  const t = trip({
    shopping: [
      { id: 's1', text: '립밤', done: true, price: 1200 },
      { id: 's2', text: '치약', done: true },
      { id: 's3', text: '과자', done: false, price: 4000 },
    ],
  })
  const r = tripRecord(t, after, [])
  assert.ok(r)
  assert.equal(r.shoppingDone, 2)
  assert.equal(r.shoppingTotal, 3)
  assert.equal(r.purchased, 1200)
  assert.equal(r.shoppingLeft, 1)
})

test('여행 메모는 일정 메모와 장소 메모를 함께 세고 빈 메모는 세지 않는다', () => {
  const t = trip({
    days: [[
      { id: 'a', kind: 'place', placeId: 'p1', memo: '현금만' },
      { id: 'b', kind: 'place', placeId: 'p2', memo: '  ' },
      { id: 'm', kind: 'memo', text: '예약 19시' },
    ]],
  })
  const r = tripRecord(t, after, [])
  assert.ok(r)
  assert.equal(r.memos, 2)
})

test('일정에 넣지 않은 보관함 장소는 다음 여행 후보로만 센다', () => {
  const t = trip({ days: [[{ id: 'a', kind: 'place', placeId: 'p1' }]] })
  const vault: PlaceRef[] = [{ placeId: 'p1' }, { placeId: 'p9' }, { placeId: 'p8' }]
  const r = tripRecord(t, after, vault)
  assert.ok(r)
  assert.equal(r.savedOnly, 2)
})

test('등록된 일정·경비·사올 것·메모가 없으면 0 과 빈 배열이다', () => {
  const r = tripRecord(trip({ days: [] }), after, [])
  assert.ok(r)
  assert.deepEqual(r.days, [])
  assert.deepEqual(r.expenses, [])
  assert.equal(r.scheduled, 0)
  assert.equal(r.distinct, 0)
  assert.equal(r.expenseCount, 0)
  assert.equal(r.shoppingDone, 0)
  assert.equal(r.purchased, 0)
  assert.equal(r.memos, 0)
  assert.equal(r.savedOnly, 0)
  assert.equal(r.shoppingLeft, 0)
})

test('요약은 원본 여행 데이터를 바꾸지 않는다', () => {
  const t = trip({
    days: [[{ id: 'a', kind: 'place', placeId: 'p1', alias: '라멘집' }]],
    expenses: [{ id: 'x', date: '2026-12-01', title: '라멘', amount: 12000, currency: 'KRW' }],
    shopping: [{ id: 's1', text: '립밤', done: true, price: 1200 }],
  })
  const before = JSON.stringify(t)
  tripRecord(t, after, [{ placeId: 'p9' }])
  assert.equal(JSON.stringify(t), before)
})
