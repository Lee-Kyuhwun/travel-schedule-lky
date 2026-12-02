/**
 * @file freshness.test.ts — 공통 최신성 정책 테스트
 * 실행: `npm test`. 정책이 다시 단일 TTL 로 합쳐지거나, 확인일 없는 근거가 현재 정보로
 * 승격되거나, 만료 근거가 피드에 다시 들어오면 여기서 막는다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FRESHNESS_POLICIES,
  assessFreshness,
  freshnessForEvidence,
  freshnessSuffix,
  isCurrentEvidence,
  type FreshnessKind,
} from './freshness.ts'

const TODAY = '2026-11-29'

test('정책은 콘텐츠 종류별로 다르고 공식 출처·자동화 여부를 구분한다', () => {
  const kinds = Object.keys(FRESHNESS_POLICIES) as FreshnessKind[]
  assert.equal(kinds.length, 8)
  assert.deepEqual(kinds.sort(), [
    'award', 'entrySafety', 'event', 'generalGuide', 'placeDetails', 'shopping', 'snsTrend', 'transport',
  ])
  // 같은 TTL 을 전부 적용하지 않는다.
  const expiries = new Set(kinds.map(kind => FRESHNESS_POLICIES[kind].expireAfterDays))
  assert.ok(expiries.size >= 6)
  assert.ok(FRESHNESS_POLICIES.entrySafety.expireAfterDays < FRESHNESS_POLICIES.generalGuide.expireAfterDays)
  assert.ok(FRESHNESS_POLICIES.shopping.expireAfterDays < FRESHNESS_POLICIES.award.expireAfterDays)
  // 검토 주기는 항상 만료보다 짧아야 한다. 그렇지 않으면 '검토 필요' 상태가 사라진다.
  for (const kind of kinds) {
    const policy = FRESHNESS_POLICIES[kind]
    assert.ok(policy.reviewAfterDays <= policy.expireAfterDays, kind)
    assert.ok(policy.rationale.length > 0, kind)
  }
  // 자동 갱신은 기존 수집기가 있는 SNS 트렌드만 해당한다.
  assert.deepEqual(kinds.filter(kind => FRESHNESS_POLICIES[kind].automation === 'automatic'), ['snsTrend'])
  // 공식 출처만 인정하는 정책과 편집·SNS 를 허용하는 정책을 구분한다.
  assert.equal(FRESHNESS_POLICIES.entrySafety.officialOnly, true)
  assert.equal(FRESHNESS_POLICIES.generalGuide.officialOnly, false)
  assert.equal(FRESHNESS_POLICIES.snsTrend.officialOnly, false)
})

test('확인일이 없으면 URL 이 있어도 현재 정보가 아니다', () => {
  const fresh = assessFreshness({
    kind: 'placeDetails', sourceUrl: 'https://example.com/shop', sourceKind: 'official', checkedAt: null, today: TODAY,
  })
  assert.equal(fresh.state, 'unverified')
  assert.equal(fresh.isCurrent, false)
  assert.equal(fresh.label, '확인일 없음')
  assert.equal(fresh.sourceUrl, 'https://example.com/shop')
})

test('미래 확인일은 신뢰하지 않고, 잘못된 날짜 문자열도 확인일 없음으로 본다', () => {
  for (const checkedAt of ['2026-12-05', '어제', '2026-13-01']) {
    const fresh = assessFreshness({ kind: 'event', checkedAt, sourceKind: 'official', today: TODAY })
    assert.equal(fresh.state, 'unverified', checkedAt)
    assert.equal(fresh.isCurrent, false)
  }
})

test('명시 만료일과 적용 종료일이 지나면 만료로 판정한다', () => {
  const explicit = assessFreshness({
    kind: 'event', checkedAt: '2026-11-20', sourceKind: 'official', expiresAt: '2026-11-27', today: TODAY,
  })
  assert.equal(explicit.state, 'expired')
  assert.equal(explicit.isExpired, true)
  assert.equal(explicit.label, '유효기간 지남')

  const window = assessFreshness({
    kind: 'event', checkedAt: '2026-11-01', sourceKind: 'official',
    validFrom: '2026-11-10', validUntil: '2026-11-28', today: TODAY,
  })
  assert.equal(window.state, 'expired')
  assert.match(window.reasons.join(' '), /적용 기간 종료 2026-11-28/)
})

test('적용 시작 전 정보는 현재 정보가 아니라 예정 정보로 구분한다', () => {
  const upcoming = assessFreshness({
    kind: 'event', checkedAt: '2026-11-20', sourceKind: 'official',
    validFrom: '2026-12-20', validUntil: '2027-01-10', today: TODAY,
  })
  assert.equal(upcoming.state, 'upcoming')
  assert.equal(upcoming.isCurrent, false)
  assert.equal(upcoming.label, '적용 전')
})

test('검증 실패는 마지막 정상 확인일을 유지하되 만료 정보를 현재로 되돌리지 않는다', () => {
  const failedButFresh = assessFreshness({
    kind: 'transport', checkedAt: '2026-11-20', sourceKind: 'official', verification: 'failed', today: TODAY,
  })
  assert.equal(failedButFresh.state, 'current')
  assert.equal(failedButFresh.isCurrent, true)
  assert.equal(failedButFresh.checkedAt, '2026-11-20')
  assert.equal(failedButFresh.label, '갱신 실패 · 마지막 정상 확인')

  const failedAndStale = assessFreshness({
    kind: 'transport', checkedAt: '2026-10-01', sourceKind: 'official', verification: 'failed', today: TODAY,
  })
  // 59일 경과: 교통 정책 만료(60일) 전이지만 검토(30일)는 지났다.
  assert.equal(failedAndStale.state, 'review_due')
  assert.equal(failedAndStale.isCurrent, true)
  assert.equal(failedAndStale.checkedAt, '2026-10-01')
  assert.equal(failedAndStale.label, '갱신 실패 · 확인일 경과')

  const failedAndExpired = assessFreshness({
    kind: 'entrySafety', checkedAt: '2026-10-01', sourceKind: 'official', verification: 'failed', today: TODAY,
  })
  // 59일 경과: 입국·안전 만료(30일)를 넘겼으므로 실패 이력이 있어도 현재 정보가 아니다.
  assert.equal(failedAndExpired.state, 'expired')
  assert.equal(failedAndExpired.isCurrent, false)
  assert.equal(failedAndExpired.checkedAt, '2026-10-01')
})

test('검토 예정일이 지나면 만료 전이라도 갱신 검토가 필요하다', () => {
  const review = assessFreshness({
    kind: 'shopping', checkedAt: '2026-11-01', sourceKind: 'official', today: TODAY,
  })
  assert.equal(review.state, 'review_due')
  assert.equal(review.isCurrent, true)
  assert.equal(review.checkedAgeDays, 28)
  assert.equal(review.nextReviewAt, '2026-11-15')
  assert.equal(review.expiresAt, '2026-12-16')
  assert.equal(review.label, '갱신 검토 필요')
  assert.equal(freshnessSuffix({ kind: 'shopping', checkedAt: '2026-11-01', sourceKind: 'official', today: TODAY }), ' · 갱신 검토 필요')

  // 수집 스케줄러가 준 다음 갱신일을 우선한다.
  const explicit = assessFreshness({
    kind: 'snsTrend', checkedAt: '2026-11-20', sourceKind: 'social', nextReviewAt: '2026-11-26', today: TODAY,
  })
  assert.equal(explicit.nextReviewAt, '2026-11-26')
  assert.equal(explicit.state, 'review_due')
})

test('공식 출처가 필수인 콘텐츠는 편집·SNS 근거만으로 현재 정보가 되지 않는다', () => {
  const editorial = assessFreshness({
    kind: 'entrySafety', checkedAt: '2026-11-25', sourceKind: 'social', today: TODAY,
  })
  assert.equal(editorial.state, 'unverified')
  assert.equal(editorial.label, '공식 출처 확인 필요')

  const official = assessFreshness({
    kind: 'entrySafety', checkedAt: '2026-11-25', sourceKind: 'official', today: TODAY,
  })
  assert.equal(official.state, 'current')
  assert.equal(freshnessSuffix({ kind: 'entrySafety', checkedAt: '2026-11-25', sourceKind: 'official', today: TODAY }), '')

  // 수상 선정은 award 근거를 공식에 준해 인정한다.
  assert.equal(assessFreshness({
    kind: 'award', checkedAt: '2026-11-20', sourceKind: 'award', today: TODAY,
  }).isCurrent, true)
})

test('discovery 근거는 콘텐츠 성격에 맞는 정책을 쓰고 OSM 공개 근거를 버리지 않는다', () => {
  const base = { source_url: 'https://www.openstreetmap.org/node/1', checked_at: '2026-11-29', published_at: null }
  // table·budget 은 OSM open 근거에서 파생된다. officialOnly 정책에 넣으면 전부 사라진다.
  assert.equal(freshnessForEvidence({ ...base, category: 'table', source_kind: 'open' }, TODAY).kind, 'generalGuide')
  assert.equal(freshnessForEvidence({ ...base, category: 'budget', source_kind: 'open' }, TODAY).kind, 'generalGuide')
  assert.equal(isCurrentEvidence({ ...base, category: 'budget', source_kind: 'open' }, TODAY), true)

  const award = freshnessForEvidence({
    ...base, category: 'award', source_kind: 'award', source_url: 'https://guide.michelin.com/jp/ja/osaka',
  }, TODAY)
  assert.equal(award.kind, 'award')
  assert.equal(award.isCurrent, true)

  const sns = freshnessForEvidence({
    ...base, category: 'sns', source_kind: 'social', checked_at: '2026-01-01',
  }, TODAY)
  assert.equal(sns.kind, 'snsTrend')
  assert.equal(sns.state, 'expired')

  const unknown = freshnessForEvidence({ ...base, category: '알수없음', source_kind: null }, TODAY)
  assert.equal(unknown.kind, 'generalGuide')
  assert.equal(unknown.sourceUrl, base.source_url)
  assert.equal(unknown.publishedAt, null)
})

test('만료 근거는 현재 근거가 아니지만 원본 확인일과 URL 은 보존한다', () => {
  const row = {
    category: 'sns', source_url: 'https://example.com/post', source_kind: 'social',
    published_at: '2026-01-01', checked_at: '2026-01-02', expires_at: null,
  }
  const result = freshnessForEvidence(row, TODAY)
  assert.equal(isCurrentEvidence(row, TODAY), false)
  assert.equal(result.state, 'expired')
  assert.equal(result.checkedAt, '2026-01-02')
  assert.equal(result.publishedAt, '2026-01-01')
  assert.equal(result.sourceUrl, 'https://example.com/post')
})
