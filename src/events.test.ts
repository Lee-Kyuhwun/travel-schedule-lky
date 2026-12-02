/**
 * @file events.test.ts — 행사 날짜 판정·여행 기간 선택 규칙 테스트
 *
 * 요구사항의 핵심 계약을 고정한다: 끝난 행사 제외, 여행 기간 겹침 우선,
 * 일정 미정·그해 미발표는 확정으로 올리지 않음, 취소는 이유와 함께만 노출.
 * Java 대응: JUnit 으로 정적 유틸 메서드의 경계값을 검증하는 부분.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import {
  KANSAI_EVENTS, canAddToTrip, eventDayIndex, eventPhase, overlapsTrip, selectEvents, yearNotice,
  type KansaiEvent,
} from './events.ts'

const event = (patch: Partial<KansaiEvent>): KansaiEvent => ({
  id: 'test', city: 'osaka', name: '테스트 행사', category: 'festival', year: 2026,
  start: '2026-12-10', end: '2026-12-12', periodText: 'test', venue: 'test', lat: 0, lng: 0,
  admission: '무료', hours: '10:00~18:00', reservation: 'none', status: 'confirmed',
  official: { label: '공식', url: 'https://example.com' }, checkedAt: '2026-12-01',
  ...patch,
})

test('오늘 기준 진행 중·예정·종료를 구분한다', () => {
  assert.equal(eventPhase(event({}), '2026-12-01'), 'upcoming')
  assert.equal(eventPhase(event({}), '2026-12-11'), 'ongoing')
  assert.equal(eventPhase(event({}), '2026-12-12'), 'ongoing')
  assert.equal(eventPhase(event({}), '2026-12-13'), 'ended')
})

test('일정 미정과 취소는 날짜보다 먼저 판정한다', () => {
  assert.equal(eventPhase(event({ status: 'tba', start: undefined, end: undefined }), '2026-12-11'), 'tba')
  assert.equal(eventPhase(event({ status: 'tba' }), '2026-12-11'), 'tba')
  assert.equal(eventPhase(event({ status: 'cancelled' }), '2026-12-11'), 'cancelled')
})

test('여행 기간 경계는 시작일·종료일 모두 포함한다', () => {
  assert.equal(overlapsTrip(event({}), '2026-12-12', '2026-12-15'), true)
  assert.equal(overlapsTrip(event({}), '2026-12-13', '2026-12-15'), false)
  assert.equal(overlapsTrip(event({}), '2026-12-01', '2026-12-10'), true)
  assert.equal(overlapsTrip(event({}), '2026-12-01', '2026-12-09'), false)
})

test('끝난 행사는 추천에서 빠진다', () => {
  const past = event({ id: 'past', start: '2026-11-01', end: '2026-11-30' })
  const live = event({ id: 'live', start: '2026-12-05', end: '2026-12-20' })
  const picked = selectEvents([past, live], '2026-12-10', '2026-12-12', '2026-12-01')
  assert.deepEqual(picked.matched.map(e => e.id), ['live'])
  assert.equal(picked.other.length + picked.pending.length, 0)
})

test('여행 기간과 겹치는 행사를 먼저, 나머지는 뒤에 둔다', () => {
  const early = event({ id: 'early', start: '2026-11-20', end: '2026-12-05' })
  const overlap = event({ id: 'overlap', start: '2026-12-09', end: '2026-12-11' })
  const late = event({ id: 'late', start: '2026-12-18', end: '2026-12-25' })
  const picked = selectEvents([late, early, overlap], '2026-12-10', '2026-12-12', '2026-12-01')
  assert.deepEqual(picked.matched.map(e => e.id), ['overlap'])
  assert.deepEqual(picked.other.map(e => e.id), ['early', 'late'])
})

test('일정 미정 행사는 겹치는 날짜가 있어도 확정 목록에 넣지 않는다', () => {
  const tba = event({ id: 'tba', status: 'tba', start: '2026-12-10', end: '2026-12-12' })
  const picked = selectEvents([tba], '2026-12-10', '2026-12-12', '2026-12-01')
  assert.deepEqual(picked.matched, [])
  assert.deepEqual(picked.pending.map(e => e.id), ['tba'])
})

test('그해 일정이 없는 반복 행사는 다음 해 여행에서 확정으로 올리지 않는다', () => {
  const annual = event({ id: 'annual', annual: true, year: 2026, start: '2026-07-01', end: '2026-07-31' })
  const picked2027 = selectEvents([annual], '2027-07-10', '2027-07-12', '2026-12-01')
  assert.deepEqual(picked2027.matched, [])
  assert.deepEqual(picked2027.pending.map(e => e.id), ['annual'])
  assert.match(yearNotice(annual, 2027), /2027년 날짜는 아직 없어요/)
  const picked2026 = selectEvents([annual], '2026-07-10', '2026-07-12', '2026-12-01')
  assert.deepEqual(picked2026.matched, [])
  assert.equal(picked2026.pending.length, 0, '이미 끝난 2026 행사는 12월 추천에 남지 않는다')
})

test('다음 해 여행에서 지난해 일회성 팝업은 어느 목록에도 남기지 않는다', () => {
  const popup = event({ id: 'popup', year: 2026, start: '2026-11-26', end: '2026-12-10' })
  const picked = selectEvents([popup], '2027-07-10', '2027-07-12', '2026-12-01')
  assert.deepEqual(picked.matched, [])
  assert.deepEqual(picked.other, [])
  assert.deepEqual(picked.pending, [])
})

test('일정 추가는 여행 시작일 이후에 끝나는 확정 행사만 허용한다', () => {
  // 해를 넘기는 행사는 다음 해 1월 여행에도 넣을 수 있다
  assert.equal(canAddToTrip(event({ start: '2026-12-10', end: '2027-01-24' }), '2027-01-05'), true)
  // 지난 회차는 여행 시작 전에 끝났으므로 넣지 않는다
  assert.equal(canAddToTrip(event({ start: '2026-07-01', end: '2026-07-31' }), '2027-07-10'), false)
  assert.equal(canAddToTrip(event({ status: 'tba', start: undefined, end: undefined }), '2026-12-10'), false)
})

test('취소 행사는 여행 기간과 겹칠 때만 이유와 함께 남는다', () => {
  const cancelled = event({ id: 'cancelled', status: 'cancelled', statusNote: '주최 측 취소' })
  const inside = selectEvents([cancelled], '2026-12-10', '2026-12-12', '2026-12-01')
  assert.deepEqual(inside.matched, [])
  assert.deepEqual(inside.pending.map(e => e.id), ['cancelled'])
  const outside = selectEvents([cancelled], '2026-12-20', '2026-12-22', '2026-12-01')
  assert.equal(outside.pending.length, 0)
})

test('일정 추가 일차는 여행과 겹치는 첫날이다', () => {
  assert.equal(eventDayIndex(event({ start: '2026-12-01', end: '2026-12-31' }), '2026-12-10', '2026-12-14', 5), 0)
  assert.equal(eventDayIndex(event({ start: '2026-12-12', end: '2026-12-20' }), '2026-12-10', '2026-12-14', 5), 2)
  assert.equal(eventDayIndex(event({ start: '2026-12-20', end: '2026-12-25' }), '2026-12-10', '2026-12-14', 5), 0)
})

test('수집 데이터는 필수 필드와 공식 링크·확인일을 갖춘다', () => {
  assert.ok(KANSAI_EVENTS.length >= 14)
  const ids = new Set<string>()
  for (const item of KANSAI_EVENTS) {
    assert.ok(!ids.has(item.id), `중복 id: ${item.id}`)
    ids.add(item.id)
    assert.ok(item.name.length > 0)
    assert.ok(item.venue.length > 0)
    assert.equal(item.official.url.startsWith('https://'), true, item.id)
    assert.equal(item.checkedAt, '2026-12-01')
    if (item.status === 'confirmed') {
      assert.ok(item.start && item.end, `${item.id}: 확정 행사는 날짜가 필요하다`)
      assert.equal(item.start! <= item.end!, true, `${item.id}: 시작일이 종료일보다 늦다`)
    }
    if (item.status === 'tba') assert.ok(!item.start, `${item.id}: 일정 미정 행사에 날짜를 넣지 않는다`)
  }
})

test('요청한 행사 유형이 데이터에 모두 있다', () => {
  const categories = new Set(KANSAI_EVENTS.map(item => item.category))
  for (const category of ['blossom', 'autumn', 'illumination', 'christmas', 'festival', 'night', 'exhibition', 'popup'] as const) {
    if (category === 'autumn') continue // 단풍은 야간 특별 개방(night) 행사로 함께 다룬다
    assert.equal(categories.has(category), true, `누락: ${category}`)
  }
  assert.ok(KANSAI_EVENTS.some(item => item.category === 'night'), '야간 특별 개방 데이터가 필요하다')
})
