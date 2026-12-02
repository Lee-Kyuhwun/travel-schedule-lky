/**
 * @file placePractical.test.ts — 공식 실용 정보 조회·영업 배지 규칙 테스트
 *
 * 계약: 확인되지 않은 값은 렌더하지 않는다(빈 문자열 금지), 영업시간이 없으면
 * Google 의 openNow 만으로 ‘영업 중’을 표시하지 않는다.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { PLACE_PRACTICAL, canShowOpenStatus, hoursSummaryOf, menuPriceOf, practicalForPlace, reservationBadgeOf } from './placePractical.ts'

test('큐레이션 key 와 pinlog- fallback ID 로 같은 정보를 찾는다', () => {
  const byKey = practicalForPlace({ id: 'osaka:551' })
  const byFallback = practicalForPlace({ id: 'pinlog-osaka:551' })
  assert.ok(byKey)
  assert.equal(byFallback, byKey)
  assert.ok(byKey.menu?.some(m => m.includes('부타만')))
})

test('여행 홈의 Google Place ID 로도 같은 공식 정보를 찾는다', () => {
  const found = practicalForPlace({ id: 'ChIJdZFNUxPnAGARewk2xIG6bR0' })
  assert.equal(found?.kind, 'food')
  assert.match(found?.hours ?? '', /10:00~21:30/)
})

test('공식 URL 이 같으면 Google/OSM ID 가 달라도 연결한다', () => {
  const found = practicalForPlace({
    id: 'ChIJunknown',
    sourceUrl: 'https://www.todaiji.or.jp/information/haikan/?utm_source=test/',
  })
  assert.equal(found?.kind, 'sight')
  assert.match(found?.admission ?? '', /800엔/)
})

test('확인되지 않은 장소·URL 은 undefined 이고 빈 값을 만들지 않는다', () => {
  assert.equal(practicalForPlace({ id: 'osaka:unknown' }), undefined)
  assert.equal(practicalForPlace({ id: 'x', sourceUrl: 'https://example.com/' }), undefined)
  for (const item of Object.values(PLACE_PRACTICAL)) {
    assert.match(item.checkedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.match(item.officialUrl, /^https:\/\//)
    for (const [key, value] of Object.entries(item)) {
      if (typeof value === 'string') assert.notEqual(value.trim(), '', `${key} must not be empty`)
    }
  }
})

test('영업시간을 확인하지 못하면 openNow 만으로 영업 중을 표시하지 않는다', () => {
  assert.equal(canShowOpenStatus(undefined, true), false)
  assert.equal(canShowOpenStatus('  ', true), false)
  assert.equal(canShowOpenStatus(undefined, undefined), false)
  assert.equal(canShowOpenStatus('10:00~21:30', true), true)
  assert.equal(canShowOpenStatus('10:00~21:30', false), true)
})

test('예약 배지·메뉴 가격·영업 요약은 확인된 값만 간결히 추린다', () => {
  assert.equal(reservationBadgeOf('예약 불가'), '예약불가')
  assert.equal(reservationBadgeOf('완전예약제 (전일 마감)'), '완전예약제')
  assert.equal(reservationBadgeOf('입장 예약 불필요 · 웹 티켓 사전 구매 가능'), '예약불필요')
  assert.equal(reservationBadgeOf('다코부샤부는 5일 전까지, 좌석은 전날까지 전화·타베로그 예약'), '예약가능')
  assert.equal(reservationBadgeOf('단체·연회는 전화 문의'), undefined)
  assert.equal(reservationBadgeOf(undefined), undefined)

  const ichiran = practicalForPlace({ id: 'osaka:ichiran-annex' })!
  assert.equal(menuPriceOf(ichiran, '라멘 ¥1,180'), '라멘 ¥1,180')
  assert.equal(menuPriceOf(ichiran), '라멘 1,180엔~')
  assert.deepEqual(hoursSummaryOf(ichiran, true), {
    status: '영업 중',
    detail: '아지슈추 카운터 24시간 · 휴무 연중무휴',
  })
  assert.deepEqual(hoursSummaryOf(undefined, true), {})
})
