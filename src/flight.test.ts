/**
 * @file flight.test.ts — 편명→항공사, 공항 시간대 기반 비행 시간 테스트
 *
 * 역할: 서머타임이 있는 공항(예: 뉴욕·런던)에서도 도착-출발 시간차가 맞는지 확인한다.
 * 의존성: `flight.ts` 의 `airlineName`, `flightDuration`.
 * Java 대응: JUnit + java.time 을 쓰는 시간 계산 테스트. 여기서는 Intl/Date 로 같은 개념을 검증한다.
 * 학습 문법: test() 여러 개, assert.equal, 타입이 있는 픽스처 객체, 시간대 문자열.
 */

// node 내장 테스트 러너 (JUnit 대용)
import test from 'node:test'
// strict 단언 (assertEquals 등)
import assert from 'node:assert/strict'
// 테스트 대상: 항공사 이름·비행 시간 계산
import { airlineName, flightDuration } from './flight.ts'
// 항공편 DTO 타입
import type { Flight } from './logic.ts'

// f: 기본 항공편(인천 09:35 → 간사이 11:20)에 일부 값만 덮어쓰는 팩토리
const f = (o: Partial<Flight>): Flight => ({
  id: 'f1', no: 'KE723', from: 'ICN', depDate: '2026-12-11', depTime: '09:35',
  to: 'KIX', arrDate: '2026-12-11', arrTime: '11:20', ...o,
})

// 편명 접두어로 항공사 이름을 찾는다
test('편명 접두어로 항공사 이름', () => {
  assert.equal(airlineName('KE723'), '대한항공')
  // 소문자·공백이 있어도 접두어를 읽는다
  assert.equal(airlineName('7c 101'), '제주항공')
  // 모르는 접두어면 이름 없음
  assert.equal(airlineName('ZZ999'), undefined)
})

// 공항 시간대를 반영해 실제 비행 시간을 계산한다
test('공항 시간대를 반영한 비행 시간', () => {
  // 인천·간사이: 같은 UTC+9라 현지 시각 차이 그대로 1시간 45분
  assert.equal(flightDuration(f({})), '1시간 45분')
  // 인천 → 방콕: 방콕이 2시간 느리므로 현지 13:25 도착 = 5시간 50분
  assert.equal(flightDuration(f({ to: 'BKK', arrTime: '13:25' })), '5시간 50분')
  // 인천 → LA: 서머타임(PDT) 반영, 현지 13:00 도착 = 11시간
  assert.equal(flightDuration(f({ to: 'LAX', depDate: '2026-07-01', arrDate: '2026-07-01', depTime: '18:00', arrTime: '13:00' })), '11시간')
  // 시간대를 모르는 공항은 표시하지 않는다
  assert.equal(flightDuration(f({ from: 'XXX' })), null)
})
