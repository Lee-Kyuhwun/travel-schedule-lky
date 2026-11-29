/**
 * @file trend.test.ts — 트렌드 점수가 “확인한 근거”만 쓰는지 고정한다.
 * 좋아요·방문자 수 같은 없는 지표가 점수에 섞이거나, 오래된 장소가 신상으로 분류되면 실패한다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openingLabel, orderNewSpots, rankDiscovery, recentPublishers, trendScore, trendSignals, type TrendEvidence } from './trend.ts'
import type { DiscoverySource } from './discoveryEvidence.ts'

import { spotsOf } from './curation.ts'
import { DISCOVERY_EVIDENCE } from './discoveryEvidence.ts'

const TODAY = '2026-11-28'
const base: TrendEvidence = {
  openedAt: '2026-11-21',
  sourceCount: 1,
  checkedAt: TODAY,
  cityMatched: true,
  categoryMatched: true,
}

test('오픈 날짜는 상대 날짜와 절대 날짜로만 표시한다', () => {
  assert.equal(openingLabel('2026-11-21', TODAY), '7일 전 오픈')
  assert.equal(openingLabel('2026-11-28', TODAY), '오늘 오픈')
  assert.equal(openingLabel('2026-05-01', TODAY), '2026.05.01 오픈')
  assert.equal(openingLabel(undefined, TODAY), '')
  assert.equal(openingLabel('2026-12-01', TODAY), '')
})

test('공개 근거가 있으면 검증된 신상으로 계산한다', () => {
  const r = trendScore(base, TODAY)
  assert.equal(r.verified, true)
  assert.ok(r.score > 60 && r.score <= 100)
  assert.ok(r.reasons.some(x => x.includes('7일 전 오픈')))
  assert.ok(r.missing.includes('공개 인기도'))
})

test('오픈 날짜·출처가 없으면 점수를 만들지 않는다', () => {
  assert.equal(trendScore({ ...base, openedAt: undefined }, TODAY).verified, false)
  assert.equal(trendScore({ ...base, sourceCount: 0 }, TODAY).verified, false)
  assert.equal(trendScore({ ...base, openedAt: '2024-01-01' }, TODAY).verified, false)
  assert.equal(trendScore({ ...base, cityMatched: false }, TODAY).verified, false)
  assert.equal(trendScore(base, TODAY).score > 0, true)
})

test('평점은 점수를 올리지 않고 낮은 신뢰도만 거른다', () => {
  const none = trendScore(base, TODAY)
  const good = trendScore({ ...base, rating: { value: 4.6, count: 120 } }, TODAY)
  const few = trendScore({ ...base, rating: { value: 4.9, count: 3 } }, TODAY)
  const poor = trendScore({ ...base, rating: { value: 2.9, count: 200 } }, TODAY)
  assert.equal(good.score, none.score)
  assert.equal(few.verified, true)
  assert.equal(poor.verified, false)
})

test('확인 가능한 인기도만 분모에 더한다', () => {
  const without = trendScore(base, TODAY)
  const withPublic = trendScore({ ...base, popularity: { label: '공식 관광 페이지 저장 수', value: 100, max: 100 } }, TODAY)
  assert.ok(withPublic.score >= without.score)
  assert.ok(withPublic.reasons.some(x => x.includes('공식 관광 페이지 저장 수')))
})

test('신상 정렬은 검증된 항목만 오픈 날짜 내림차순으로 둔다', () => {
  const spots = [
    { key: 'a', openedAt: '2026-09-01' },
    { key: 'b', openedAt: '2026-11-21' },
    { key: 'c' },
    { key: 'd', openedAt: '2026-10-01' },
  ]
  const ordered = orderNewSpots(spots, s => ({ ...base, openedAt: s.openedAt }), TODAY)
  assert.deepEqual(ordered.map(s => s.key), ['b', 'd', 'a'])
})

test('최근 소개는 운영자 공지와 같은 게시자의 중복 업로드를 독립 언급으로 세지 않는다', () => {
  const sources = DISCOVERY_EVIDENCE['osaka:rikuro-umeda'].sources
  const independent = sources.filter(s => s.kind === 'social')
  assert.deepEqual(recentPublishers([independent[0], independent[0], sources[0]], TODAY), { count: 1, newest: 54 })
  assert.equal(recentPublishers(independent, '2027-04-01').count, 0)
})

test('공개 영상·최근 소개·오픈과 일반 추천은 서로 다른 증거를 요구한다', () => {
  const spots = spotsOf('nara')
  const keys = (mode: 'opening' | 'social' | 'recent' | 'award' | 'queue') =>
    rankDiscovery(spots, { city: 'nara', mode }, TODAY).map(x => x.spot.key)
  assert.deepEqual(keys('opening'), ['nara:aoyama-malatang'])
  assert.deepEqual(keys('social'), ['nara:nakatanidou'])
  assert.ok(keys('recent').includes('nara:aoyama-malatang'))
  assert.ok(keys('queue').includes('nara:shizuka'))
  assert.deepEqual(keys('award'), [])
})

test('트렌드 점수는 데이터가 없는 지표를 계산하지 않고 missing 으로 남긴다', () => {
  const src = (publisher: string, publishedAt: string, kind: DiscoverySource['kind'] = 'editorial'): DiscoverySource =>
    ({ label: publisher, url: 'https://example.com/' + publisher, publisher, kind, publishedAt })
  const spot = { city: 'osaka', kind: 'food' as const }
  const ctx = { city: 'osaka', kinds: ['food' as const], today: TODAY }
  const none = trendSignals(spot, undefined, ctx)
  // 지역·종류 일치만 남으므로 100점이 아니라 그 지표만으로 계산되고, 나머지는 missing
  assert.deepEqual(none.missing, ['최근 언급', '독립 출처', '확인 가능한 인기도', '최신성', '평점 신뢰도'])
  assert.equal(none.parts.length, 1)
  const fresh = trendSignals(spot, { sources: [src('A', '2026-11-20'), src('B', '2026-11-10')] }, ctx)
  const stale = trendSignals(spot, { sources: [src('A', '2026-09-01'), src('B', '2026-08-15')] }, ctx)
  assert.ok(fresh.score > stale.score, '최근 언급이 더 최근이면 점수가 높다')
  // 운영자 채널은 독립 출처로 세지 않는다
  const official = trendSignals(spot, { sources: [src('Shop', '2026-11-20', 'official')] }, ctx)
  assert.ok(official.missing.includes('독립 출처'))
  // 리뷰 3건의 5.0 은 리뷰 300건의 4.5 보다 신뢰도 기여가 작다
  const few = trendSignals(spot, { sources: [src('A', '2026-11-20')] }, { ...ctx, rating: { value: 5, count: 3 } })
  const many = trendSignals(spot, { sources: [src('A', '2026-11-20')] }, { ...ctx, rating: { value: 4.5, count: 300 } })
  assert.ok(many.ratingTrust > few.ratingTrust)
  // 평점은 점수를 바꾸지 않는다(없는 후보가 유리해지지 않게)
  assert.equal(many.score, trendSignals(spot, { sources: [src('A', '2026-11-20')] }, ctx).score)
  assert.ok(few.missing.includes('확인 가능한 인기도'))
})
