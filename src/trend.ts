/**
 * @file trend.ts — “신상·트렌드”를 일반 인기 추천과 분리해 판단하는 순수 함수
 *
 * 원칙:
 *  - 확인한 값만 쓴다. 좋아요·조회수·방문자 수·SNS 순위는 입력에 없으면 계산하지 않는다.
 *  - 점수는 화면에 숫자로 노출하지 않는다. 화면에는 “2026.11.09 오픈 · 공개 보도”처럼 근거만 보여준다.
 *  - 오픈 날짜와 공개 출처가 없으면 트렌드로 분류하지 않는다(일반 편집 추천).
 *  - 평점은 트렌드 점수가 아니라 신뢰도 가드로만 쓴다. 리뷰가 적으면 순위에 끼우지 않는다.
 *
 * Java 대응: 점수 계산용 불변 record + static 유틸.
 */

import type { EditorialSection, Spot } from './curation.ts'
import { DISCOVERY_EVIDENCE, type DiscoverySource } from './discoveryEvidence.ts'
import { GLOBAL_PRIOR, shrink } from './ranking.ts'

export type PopularitySignal = { label: string; value: number; max: number }

export type TrendEvidence = {
  openedAt?: string
  /** 서로 독립적인 공개 출처 수(같은 기사 재게시는 1). 공식 가게 채널은 독립 출처로 세지 않는다. */
  sourceCount: number
  /** 정보를 마지막으로 확인한 날 YYYY-MM-DD */
  checkedAt?: string
  cityMatched: boolean
  categoryMatched: boolean
  /** 공식적으로 확인 가능한 인기도 지표가 있을 때만. 없으면 undefined. */
  popularity?: PopularitySignal
  /** Google 평점은 트렌드가 아니라 신뢰도 가드. 리뷰 30개 미만이면 무시한다. */
  rating?: { value: number; count: number }
}

export type TrendResult = {
  /** 0~100. 검증되지 않았으면 0. UI 에 숫자를 쓰지 않는다. */
  score: number
  verified: boolean
  reasons: string[]
  missing: string[]
}

const DAY = 864e5
const day = (iso: string) => Math.round(Date.parse(iso + 'T00:00:00Z') / DAY)
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)

export const daysSince = (iso: string, today: string) => {
  const a = day(iso), b = day(today)
  return Number.isNaN(a) || Number.isNaN(b) ? NaN : b - a
}

/** 오픈 날짜 표시. 45일 이내는 상대 날짜, 그보다 오래되면 날짜만. */
export function openingLabel(openedAt: string | undefined, today: string): string {
  if (!openedAt) return ''
  const d = daysSince(openedAt, today)
  if (Number.isNaN(d) || d < 0) return ''
  if (d === 0) return '오늘 오픈'
  if (d <= 45) return `${d}일 전 오픈`
  return `${openedAt.slice(0, 4)}.${openedAt.slice(5, 7)}.${openedAt.slice(8, 10)} 오픈`
}

/**
 * 검증된 신호만으로 0~100 점수를 만든다.
 * 가중치: 최근성 40 · 독립 출처 20 · 확인 최신성 15 · 도시/음식 일치 15 · 공개 인기도 10.
 * 값이 없는 항목은 분모에서도 뺀다. 즉 없는 지표를 0점으로 깎지 않는다.
 */
export function trendScore(evidence: TrendEvidence, today: string): TrendResult {
  const reasons: string[] = []
  const missing: string[] = []
  let earned = 0, possible = 0

  const age = evidence.openedAt ? daysSince(evidence.openedAt, today) : NaN
  if (!Number.isNaN(age) && age >= 0) {
    possible += 40
    // 1년 선형 감쇠. 2026년 말 기준 신상 판단 범위와 맞춘다.
    const recency = clamp01(1 - age / 365)
    earned += recency * 40
    if (age <= 365) reasons.push(`${openingLabel(evidence.openedAt, today)} · 공개 보도`)
  } else {
    missing.push('오픈 날짜')
  }

  if (evidence.sourceCount > 0) {
    possible += 20
    earned += clamp01(evidence.sourceCount / 3) * 20
    reasons.push(`독립 출처 ${evidence.sourceCount}곳`)
  } else missing.push('독립 출처')

  if (evidence.checkedAt) {
    const checked = daysSince(evidence.checkedAt, today)
    possible += 15
    if (!Number.isNaN(checked) && checked >= 0) {
      earned += clamp01(1 - checked / 180) * 15
      reasons.push(`${evidence.checkedAt} 확인`)
    }
  } else missing.push('확인 날짜')

  possible += 15
  if (evidence.cityMatched) earned += 8
  if (evidence.categoryMatched) earned += 7
  if (!evidence.cityMatched || !evidence.categoryMatched) missing.push('도시/음식 일치')

  if (evidence.popularity && evidence.popularity.max > 0) {
    possible += 10
    earned += clamp01(evidence.popularity.value / evidence.popularity.max) * 10
    reasons.push(`공개 지표: ${evidence.popularity.label}`)
  } else missing.push('공개 인기도')

  // 평점은 점수에 더하지 않는다. 적은 리뷰의 높은 평점이 트렌드로 둔갑하지 않게 막는 가드다.
  const ratingTrust = evidence.rating && evidence.rating.count >= 30 ? evidence.rating.value : undefined

  const verified =
    possible > 0 &&
    Boolean(evidence.openedAt) &&
    !Number.isNaN(age) && age >= 0 && age <= 365 &&
    evidence.sourceCount > 0 &&
    evidence.cityMatched &&
    evidence.categoryMatched &&
    !(ratingTrust !== undefined && ratingTrust < 3.2)

  return {
    score: verified && possible > 0 ? Math.round((earned / possible) * 100) : 0,
    verified,
    reasons,
    missing,
  }
}

/**
 * 신상 섹션 정렬. 검증된 항목만, 오픈 날짜 내림차순 → 점수 → key.
 * 날짜가 같으면 점수, 그래도 같으면 key 로 고정해 렌더 순서가 흔들리지 않게 한다.
 */
export function orderNewSpots<T extends { key: string; openedAt?: string }>(
  spots: readonly T[],
  evidenceOf: (spot: T) => TrendEvidence,
  today: string,
): T[] {
  return spots
    .map(spot => ({ spot, result: trendScore(evidenceOf(spot), today) }))
    .filter(x => x.result.verified && x.spot.openedAt)
    .sort((a, b) =>
      (b.spot.openedAt ?? '').localeCompare(a.spot.openedAt ?? '') ||
      b.result.score - a.result.score ||
      a.spot.key.localeCompare(b.spot.key))
    .map(x => x.spot)
}

/** 서로 다른 공개 출처의 최근 소개만 셈한다. 운영자 공지와 같은 게시자의 반복 업로드는 한 표가 아니다. */
export function recentPublishers(sources: readonly DiscoverySource[], today: string, limit = 120) {
  const dated = sources.flatMap(source => {
    if ((source.kind !== 'editorial' && source.kind !== 'social') || !source.publishedAt) return []
    const age = daysSince(source.publishedAt, today)
    return age >= 0 && age <= limit ? [{ publisher: source.publisher, age }] : []
  })
  return { count: new Set(dated.map(source => source.publisher)).size, newest: Math.min(...dated.map(source => source.age)) }
}

/** 트렌드 점수의 한 지표. value 는 0~1, weight 는 만점. */
export type TrendPart = { label: string; value: number; weight: number }
export type TrendSignals = { score: number; parts: TrendPart[]; missing: string[]; ratingTrust: number }

/** 공개 출처 중 운영자 채널이 아닌 발행처 수. 같은 발행처의 여러 글은 1로 센다. */
export const independentPublishers = (sources: readonly DiscoverySource[]) =>
  new Set(sources.filter(s => s.kind !== 'official').map(s => s.publisher)).size

/**
 * “요즘 뜨는” 정렬용 트렌드 점수. 기존 ranking.ts(평점 기반 추천순)와 별개다.
 * 지표: 최근 언급 30 · 독립 출처 15 · 확인 가능한 인기도 15 · 최신성 20 · 지역/종류 일치 10.
 * 평점 신뢰도는 점수에 넣지 않고 동점 정렬(ratingTrust)에만 쓴다. 평점이 늦게 오거나 없는 후보가 더 높아지는 왜곡을 막는다.
 * 데이터가 없는 지표는 earned·possible 모두에서 빼고 missing 에 이름만 남긴다(0점 처리하지 않는다).
 * 인기도는 플랫폼·집계일이 확인된 공개 수치가 입력될 때만 계산한다. 현재 카탈로그에는 없다.
 */
export function trendSignals(
  spot: Pick<Spot, 'city' | 'kind' | 'openedAt'>,
  evidence: { sources: readonly DiscoverySource[]; popularity?: PopularitySignal } | undefined,
  context: { city: string; kinds?: readonly Spot['kind'][]; today: string; rating?: { value: number; count: number } },
): TrendSignals {
  const parts: TrendPart[] = []
  const missing: string[] = []
  const sources = evidence?.sources ?? []
  const mentions = recentPublishers(sources, context.today)
  if (mentions.count > 0) parts.push({ label: `최근 120일 언급 ${mentions.count}곳`, value: clamp01(mentions.count / 3), weight: 30 })
  else missing.push('최근 언급')
  const independent = independentPublishers(sources)
  if (independent > 0) parts.push({ label: `독립 출처 ${independent}곳`, value: clamp01(independent / 4), weight: 15 })
  else missing.push('독립 출처')
  const pop = evidence?.popularity
  if (pop && pop.max > 0) parts.push({ label: `공개 지표 ${pop.label}`, value: clamp01(pop.value / pop.max), weight: 15 })
  else missing.push('확인 가능한 인기도')
  // 최신성: 오픈일과 가장 최근 언급 중 더 최근 것
  const ages = [spot.openedAt ? daysSince(spot.openedAt, context.today) : NaN, mentions.count ? mentions.newest : NaN].filter(a => a >= 0)
  if (ages.length) parts.push({ label: Math.min(...ages) + '일 전 소식', value: clamp01(1 - Math.min(...ages) / 180), weight: 20 })
  else missing.push('최신성')
  const kindOk = !context.kinds || context.kinds.includes(spot.kind)
  parts.push({ label: '지역·종류 일치', value: (spot.city === context.city ? 0.5 : 0) + (kindOk ? 0.5 : 0), weight: 10 })
  // 평점 신뢰도: 경험적 베이즈로 줄인 평점(3.5~5 → 0~1)에 리뷰 수 신뢰도 n/(n+k)를 곱한다.
  const r = context.rating
  if (r && r.count > 0) {
    const trust = r.count / (r.count + GLOBAL_PRIOR.k)
    parts.push({ label: `평점 신뢰도(리뷰 ${r.count})`, value: clamp01((shrink(r, GLOBAL_PRIOR) - 3.5) / 1.5) * trust, weight: 0 })
  } else missing.push('평점 신뢰도')
  const possible = parts.reduce((n, p) => n + p.weight, 0)
  const earned = parts.reduce((n, p) => n + p.value * p.weight, 0)
  const ratingTrust = parts.find(p => p.weight === 0)?.value ?? 0
  return { score: possible ? Math.round((earned / possible) * 100) : 0, parts: parts.filter(p => p.weight > 0 || p.value > 0), missing, ratingTrust }
}

type DiscoveryResult = { spot: Spot; reason?: string; score: number; signals?: TrendSignals }

/** 여행지·분류에 맞는 후보에서, 섹션별로 필요한 증거만 사용한다. 평점은 기존 인기순에 그대로 남는다. */
export function rankDiscovery(
  spots: readonly Spot[],
  section: Pick<EditorialSection, 'city' | 'mode'>,
  today: string,
  ratingOf: (s: Spot) => TrendEvidence['rating'] = () => undefined,
): DiscoveryResult[] {
  const items = spots.flatMap((spot): DiscoveryResult[] => {
    if (spot.city !== section.city) return []
    const data = DISCOVERY_EVIDENCE[spot.key]
    const sources = data?.sources ?? []
    const result = (reason?: string, score = 0): DiscoveryResult[] => [{ spot, reason, score }]
    const food = spot.kind === 'food' || spot.kind === 'cafe' || spot.kind === 'dessert'
    switch (section.mode) {
      case 'opening': {
        // 공식 오픈 발표도 날짜의 근거가 되지만, 독립 보도로 간주하지 않는다.
        const proof = sources.find(s => s.topic === 'opening')
        if (!food || !proof || !spot.openedAt) return []
        const age = daysSince(spot.openedAt, today)
        const rating = ratingOf(spot)
        if (!(age >= 0 && age <= 180) || (rating && rating.count >= 30 && rating.value < 3.2)) return []
        const recent = recentPublishers(sources, today)
        const checkedAge = data ? daysSince(data.checkedAt, today) : NaN
        const freshness = checkedAge >= 0 ? 15 * clamp01(1 - checkedAge / 180) : 0
        return result(openingLabel(spot.openedAt, today) + ' · ' + proof.label, 40 * (1 - age / 180) + Math.min(recent.count, 3) * 7 + freshness)
      }
      case 'recent': {
        // 독립 발행처 2곳 이상이 최근 120일에 다룬 곳만 후보. 순서는 trendSignals 점수.
        const mentions = recentPublishers(sources, today)
        const rating = ratingOf(spot)
        if (!food || mentions.count < 2 || (rating && rating.count >= 30 && rating.value < 3.2)) return []
        const signals = trendSignals(spot, data, { city: section.city, kinds: ['food', 'cafe', 'dessert'], today, rating })
        return [{ spot, reason: signals.parts.slice(0, 2).map(p => p.label).join(' · '), score: signals.score, signals }]
      }
      case 'social': {
        const video = sources.find(s => s.kind === 'social' && s.publishedAt && daysSince(s.publishedAt, today) >= 0)
        return food && video ? result('공개 방문 영상 · ' + video.publisher) : []
      }
      case 'local': {
        const source = sources.find(s => s.topic === 'local' || s.topic === 'queue')
        return food && source ? result(source.label + ' 소개') : []
      }
      case 'queue': {
        const source = sources.find(s => s.topic === 'queue')
        return food && source ? result(source.label + ' 대기 안내') : []
      }
      case 'award': {
        const source = sources.find(s => s.kind === 'award')
        return food && source ? result(source.label) : []
      }
      case 'budget':
        return food && data?.price && sources.some(s => s.kind === 'official') ? result('공식 메뉴 가격 확인') : []
      case 'korean': {
        const source = sources.find(s => s.topic === 'korean')
        return food && source ? result(source.label + ' 소개') : []
      }
      case 'season':
        return data?.season ? result(data.season + '에 추천 · ' + spot.tag) : []
      case 'editorial':
        return result(data?.reason)
    }
  })
  // 동점은 평점 신뢰도 → key 로 고정해 번호가 흔들리지 않게 한다
  return items.sort((a, b) => b.score - a.score || (b.signals?.ratingTrust ?? 0) - (a.signals?.ratingTrust ?? 0) || a.spot.key.localeCompare(b.spot.key))
}
