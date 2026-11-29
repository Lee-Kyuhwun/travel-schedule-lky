/**
 * @file ranking.test.ts — 추천순(경험적 베이즈) 경계값·성질 테스트
 * 실행: `npm test`. 리뷰가 적은 고평점 과대평가, 리뷰 수 편향, 입력 순서 의존, 폐업·출처 누락 처리를 고정한다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GLOBAL_PRIOR, MIN_LOCAL, empiricalPrior, percentile, rankLegacy, rankRecommended, shrink, type RankInput } from './ranking.ts'

const R = (key: string, value?: number, count?: number, extra: Partial<RankInput<string>> = {}): RankInput<string> => ({
  item: key, key, name: key, kindMatch: true,
  ratings: value != null && count ? { google: { value, count } } : {}, ...extra,
})
// 기준 분포: 4.0±0.3, 리뷰 200~2000
const pool = Array.from({ length: 12 }, (_, i) => R('p' + i, 3.7 + (i % 7) * 0.1, 200 + i * 150))

test('보정 평점: 리뷰가 적을수록 기준 평균 쪽으로 당겨진다', () => {
  const p = { mean: 4.0, k: 20 }
  assert.ok(Math.abs(shrink({ value: 5, count: 1 }, p) - (5 + 80) / 21) < 1e-9)
  assert.ok(shrink({ value: 5, count: 1 }, p) < shrink({ value: 4.6, count: 2000 }, p))
  assert.ok(Math.abs(shrink({ value: 4.6, count: 1e6 }, p) - 4.6) < 1e-3) // 리뷰가 아주 많으면 원래 평점
})

test('리뷰 3개 5.0점이 리뷰 2,000개 4.6점보다 위로 가지 않는다(개선 전은 위로 감)', () => {
  const list = [...pool, R('few5', 5.0, 3), R('many46', 4.6, 2000)]
  const out = rankRecommended(list).map(r => r.item)
  assert.ok(out.indexOf('many46') < out.indexOf('few5'))
  const old = rankLegacy(list)
  assert.ok(old.indexOf('few5') < old.indexOf('many46'))
})

test('리뷰 수만 많고 평점이 낮은 곳은 리뷰 수로 올라가지 않는다(프랜차이즈 편향 방지)', () => {
  const list = [...pool, R('chain', 3.8, 20000), R('good', 4.5, 400)]
  const out = rankRecommended(list).map(r => r.item)
  assert.ok(out.indexOf('good') < out.indexOf('chain'))
})

test('지역 표본이 적으면 넓은 범위 기준값을 쓰고, 많으면 지역 값을 쓴다', () => {
  const few = empiricalPrior([{ value: 4.8, count: 100 }])
  assert.equal(few.level, 'global')
  assert.equal(few.k, GLOBAL_PRIOR.k)
  assert.ok(few.mean > GLOBAL_PRIOR.mean && few.mean < 4.8) // 부분 풀링
  const many = empiricalPrior(pool.map(x => x.ratings.google!))
  assert.equal(many.level, 'local')
  assert.ok(pool.length >= MIN_LOCAL && many.k > 0)
  // 모든 평점이 같으면 τ² 하한으로 k 가 유한
  assert.ok(Number.isFinite(empiricalPrior(Array.from({ length: 10 }, () => ({ value: 4, count: 100 }))).k))
})

test('음식 종류 불일치는 뒤, 평점 없는 곳은 그룹 끝, 폐업은 제외, 임시휴업은 그룹 뒤', () => {
  const list = [R('miss', 4.9, 5000, { kindMatch: false }), R('nor'), R('a', 4.2, 500), R('closed', 4.9, 900, { status: 'closed' }), R('temp', 4.8, 900, { status: 'temp' })]
  const out = rankRecommended(list).map(r => r.item)
  assert.deepEqual(out, ['a', 'nor', 'temp', 'miss'])
})

test('입력 순서와 관계없이 같은 결과(API 응답 순서 비의존)', () => {
  const list = [...pool, R('x', 4.3, 50), R('y', 4.3, 50), R('z')]
  const a = rankRecommended(list).map(r => r.item)
  const b = rankRecommended([...list].reverse()).map(r => r.item)
  assert.deepEqual(a, b)
})

test('출처가 일부만 있어도 계산되고, 출처별 백분위를 평균한다', () => {
  const t = (k: string, g?: [number, number], tb?: [number, number]): RankInput<string> => ({
    item: k, key: k, name: k, kindMatch: true,
    ratings: { ...(g ? { google: { value: g[0], count: g[1] } } : {}), ...(tb ? { tabelog: { value: tb[0], count: tb[1] } } : {}) },
  })
  const out = rankRecommended([t('g only', [4.5, 500]), t('tb only', undefined, [3.6, 300]), t('both', [4.2, 800], [3.9, 400])])
  assert.equal(out.length, 3)
  assert.ok(out.every(r => r.score !== undefined))
  assert.equal(percentile(2, [1, 2, 3]), 0.5)
  assert.equal(percentile(5, [5]), 0.5)
})
