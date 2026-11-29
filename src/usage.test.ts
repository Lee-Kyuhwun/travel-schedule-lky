/**
 * @file usage.test.ts — 사용량 제한 순수 로직 테스트 (Mock 기반, 실제 Google 호출 없음)
 *
 * 검증: 70/90/100% 단계, AP·사용자·분당·전체 한도 판정, 0=무제한, 태평양 자정, 검색 키 정규화.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { dayKeyPacific, decide, dedupeKey, isQuotaLike, nextPacificMidnight, parseLimit, quotaBlockUntil, usageLevel } from './usageLimits.ts'

test('parseLimit: 잘못된 값은 fallback, 0은 제한 없음', () => {
  assert.equal(parseLimit(undefined), 0)
  assert.equal(parseLimit(''), 0)
  assert.equal(parseLimit('100'), 100)
  assert.equal(parseLimit('-1', 7), 7)
  assert.equal(parseLimit('abc', 7), 7)
})

test('usageLevel: 70/90/100% 경계', () => {
  assert.equal(usageLevel(69, 100), 0)
  assert.equal(usageLevel(70, 100), 70)
  assert.equal(usageLevel(89, 100), 70)
  assert.equal(usageLevel(90, 100), 90)
  assert.equal(usageLevel(100, 100), 100)
  assert.equal(usageLevel(999, 0), 0) // 한도 0 = 앱 제한 없음
})

test('decide: AP별 한도를 넘으면 차단', () => {
  const d = decide(
    { api: 101, apiMinute: 1, user: 101, minute: 1, global: 101 },
    { apiDaily: 100, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 0 },
  )
  assert.equal(d.allowed, false)
  assert.equal(d.reason, 'api-daily')
  assert.equal(d.level, 100)
})

test('decide: 사용자 일일·분당·전체 한도 우선순위', () => {
  assert.equal(decide({ api: 1, apiMinute: 1, user: 11, minute: 1, global: 1 }, { apiDaily: 0, apiMinute: 0, userDaily: 10, userMinute: 0, globalDaily: 0 }).reason, 'user-daily')
  assert.equal(decide({ api: 1, apiMinute: 6, user: 1, minute: 6, global: 1 }, { apiDaily: 0, apiMinute: 5, userDaily: 0, userMinute: 10, globalDaily: 0 }).reason, 'api-minute')
  assert.equal(decide({ api: 1, apiMinute: 1, user: 1, minute: 6, global: 1 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 5, globalDaily: 0 }).reason, 'user-minute')
  assert.equal(decide({ api: 1, apiMinute: 1, user: 1, minute: 1, global: 21 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 20 }).reason, 'global-daily')
})

test('decide: 월간 API·사용자·전체 예산도 호출 전에 차단한다', () => {
  const base = { api: 1, apiMinute: 1, user: 1, minute: 1, global: 1 }
  assert.equal(decide({ ...base, apiMonthly: 1_001 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 0, apiMonthly: 1_000 }).reason, 'api-monthly')
  assert.equal(decide({ ...base, userMonthly: 11 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 0, userMonthly: 10 }).reason, 'user-monthly')
  assert.equal(decide({ ...base, globalMonthly: 21 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 0, globalMonthly: 20 }).reason, 'global-monthly')
  assert.equal(decide({ ...base, apiMonthly: 1 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 0, apiMonthly: 1 }).allowed, true)
})

test('decide: 한도 0은 무제한, 70%는 허용하지만 경고 단계', () => {
  const d = decide({ api: 70, apiMinute: 1, user: 70, minute: 1, global: 70 }, { apiDaily: 0, apiMinute: 0, userDaily: 100, userMinute: 0, globalDaily: 0 })
  assert.equal(d.allowed, true)
  assert.equal(d.level, 70)
  assert.equal(decide({ api: 999, apiMinute: 999, user: 999, minute: 999, global: 999 }, { apiDaily: 0, apiMinute: 0, userDaily: 0, userMinute: 0, globalDaily: 0 }).allowed, true)
})

test('태평양 날짜와 다음 자정', () => {
  const now = new Date('2026-11-27T20:00:00Z') // 태평양 11/27 12:00
  assert.equal(dayKeyPacific(now), '2026-11-27')
  assert.equal(new Date(nextPacificMidnight(now)).toISOString(), '2026-11-28T08:00:00.000Z')
})

test('dedupeKey: 공백·대소문자·좌표 미세 차이 정규화', () => {
  assert.equal(
    dedupeKey('places-search-text', 'city', ['  Osaka   Station ', 34.12344, 135.50231]),
    dedupeKey('places-search-text', 'city', ['osaka station', 34.123, 135.502]),
  )
})

test('isQuotaLike: 문자열·Error·중첩 응답의 429를 모두 판별', () => {
  assert.equal(isQuotaLike('429 Too Many Requests'), true)
  assert.equal(isQuotaLike(new Error('RESOURCE_EXHAUSTED: quota exceeded')), true)
  assert.equal(isQuotaLike({ code: 429 }), true)
  assert.equal(isQuotaLike({ error: { code: 429 } }), true)
  assert.equal(isQuotaLike(new Error('network timeout')), false)
})

test('quotaBlockUntil: 분당 제한은 1분, 일일 제한은 다음 태평양 자정', () => {
  const now = Date.parse('2026-11-27T20:00:00Z') // 태평양 11/27 12:00
  assert.equal(quotaBlockUntil('Rate limit per minute', now), now + 60_000)
  assert.equal(quotaBlockUntil('Daily quota exceeded', now), nextPacificMidnight(new Date(now)))
})
