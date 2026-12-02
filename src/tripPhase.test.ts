import assert from 'node:assert/strict'
import { test } from 'node:test'
import { timeZoneOfCountry, todayInZone, tripStatus } from './tripPhase.ts'

test('여행 전: 출발 전이면 남은 일수(D-n)를 계산한다', () => {
  const s = tripStatus('2026-12-09', '2026-12-12', '2026-12-01')
  assert.equal(s.phase, 'before')
  assert.equal(s.daysUntil, 8)
  assert.equal(s.dayIndex, null)
  assert.equal(s.totalDays, 4)
})

test('출발일: 오늘이 출발일이면 여행 중 0일차다', () => {
  const s = tripStatus('2026-12-09', '2026-12-12', '2026-12-09')
  assert.equal(s.phase, 'during')
  assert.equal(s.dayIndex, 0)
  assert.equal(s.totalDays, 4)
})

test('여행 중: 중간 날짜는 0부터 시작하는 일차 인덱스다', () => {
  const s = tripStatus('2026-12-09', '2026-12-12', '2026-12-10')
  assert.equal(s.phase, 'during')
  assert.equal(s.dayIndex, 1)
})

test('종료일: 오늘이 종료일이면 마지막 일차이며 아직 여행 중이다', () => {
  const s = tripStatus('2026-12-09', '2026-12-12', '2026-12-12')
  assert.equal(s.phase, 'during')
  assert.equal(s.dayIndex, 3)
})

test('여행 후: 종료 다음 날부터 after 이다', () => {
  const s = tripStatus('2026-12-09', '2026-12-12', '2026-12-13')
  assert.equal(s.phase, 'after')
  assert.equal(s.dayIndex, null)
})

test('하루짜리 여행: 출발일=종료일이면 그날 하루 여행 중이다', () => {
  const same = tripStatus('2026-12-09', '2026-12-09', '2026-12-09')
  assert.equal(same.phase, 'during')
  assert.equal(same.dayIndex, 0)
  assert.equal(same.totalDays, 1)
})

test('날짜 미설정/잘못된 값/역전된 기간은 unknown 이다', () => {
  assert.equal(tripStatus('', '2026-12-12', '2026-12-01').phase, 'unknown')
  assert.equal(tripStatus('2026-12-09', '', '2026-12-01').phase, 'unknown')
  assert.equal(tripStatus('2026-12-09', '2026-12-12', '').phase, 'unknown')
  assert.equal(tripStatus('2026-13-01', '2026-12-12', '2026-12-01').phase, 'unknown')
  assert.equal(tripStatus('2026-12-12', '2026-12-09', '2026-12-10').phase, 'unknown')
})

test('목적지 시간대: 같은 순간이라도 UTC 경계에서 날짜가 달라진다', () => {
  // UTC 2026-11-30 16:00 = JST 2026-12-01 01:00 = 뉴욕 11-30 11:00
  const instant = new Date('2026-11-30T16:00:00Z')
  assert.equal(todayInZone('Asia/Tokyo', instant), '2026-12-01')
  assert.equal(todayInZone('America/New_York', instant), '2026-11-30')
})

test('목적지 시간대를 모르면 기기 로컬 날짜로 대체하고 예외를 던지지 않는다', () => {
  const instant = new Date(2026, 11, 1, 9, 0, 0) // 로컬 2026-12-01 09:00
  assert.equal(todayInZone(undefined, instant), '2026-12-01')
  assert.equal(todayInZone('Not/AZone', instant), '2026-12-01')
})

test('국가 코드로 시간대를 찾는다', () => {
  assert.equal(timeZoneOfCountry('JP'), 'Asia/Tokyo')
  assert.equal(timeZoneOfCountry('jp'), 'Asia/Tokyo')
  assert.equal(timeZoneOfCountry('KR'), 'Asia/Seoul')
  assert.equal(timeZoneOfCountry('XX'), undefined)
  assert.equal(timeZoneOfCountry(undefined), undefined)
})
