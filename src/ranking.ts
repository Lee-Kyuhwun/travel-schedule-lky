/**
 * @file ranking.ts — 맛집 '추천순' 계산 (순수 함수, 외부 호출·저장 없음)
 *
 * 역할: 후보(이미 받아 온 Google·Hot Pepper 조합 결과) 전체를 한 번에 정렬한다. 화면은 정렬된 목록을 잘라서 보여준다.
 * 알고리즘 (자세한 근거·조사는 wiki/concepts/restaurant-ranking.md):
 *  1) 후보 선정: 폐업(영구) 제외 → 검색한 음식 종류와 일치 근거가 있는 곳을 먼저(일치 그룹), 나머지는 뒤(관련도 낮음).
 *  2) 같은 그룹 안: 임시 휴업은 뒤로, 평점이 있는 곳을 먼저.
 *  3) 평점이 있는 곳: 경험적 베이즈(Empirical Bayes) 보정 평점
 *       보정 = (n·r + k·m) / (n + k)
 *     m = 이번 후보(같은 도시·같은 음식 종류) 평균 평점, k = σ² / τ²
 *     (σ² = 리뷰 1건 평점의 분산 가정, τ² = 가게 간 실제 평점 분산 추정)
 *     τ² 는 적률법: τ²_지역 = max(관측 평균들의 분산 − 평균(σ²/n), TAU2_MIN), 이를 넓은 범위 τ² 쪽으로 부분 풀링.
 *     후보가 MIN_LOCAL 곳 미만이면 더 넓은 범위(오사카·교토·나라 측정 통계)의 m·k 를 쓴다.
 *  4) 출처가 여럿이면 출처별 보정 평점을 그 출처 안의 백분위로 바꿔 평균한다(척도가 다른 평점을 직접 평균하지 않음).
 *     지금 평점 출처는 Google 하나뿐이다(Hot Pepper 는 평점 없음, 타베로그는 적법한 데이터 경로 없음).
 *  5) 동점: 리뷰 수 → 이름 → id (같은 입력이면 항상 같은 순서, API 응답 순서에 의존하지 않음).
 * Wilson 하한은 긍정/부정 개수가 있어야 성립하므로 평균 평점에는 쓰지 않는다.
 * Java 대응: Comparator 체인 + 통계 유틸 클래스.
 * 학습 문법: 제네릭 타입, 배열 reduce, 안정 정렬, 순수 함수.
 */

/**
 * 리뷰 1건 평점의 분산 σ². Yelp 리뷰 약 506만 건의 별점 비율(1★12.4·2★9.0·3★12.7·4★24.8·5★41.1%, arXiv:2012.06690)로
 * 계산한 표준편차 ≈ 1.40 → σ² ≈ 1.96. Google 의 값은 공개 자료가 없어 이 값을 쓴다(민감도는 bench-ranking 에서 1.0·1.96·3.0 비교).
 */
export const REVIEW_VAR = 1.96
/** 가게 간 분산 하한: 후보 평점이 모두 비슷해도 k 가 무한히 커지지 않게(k ≤ σ²/0.01 ≈ 196). */
export const TAU2_MIN = 0.01
/** 지역 통계를 쓰기 위한 최소 평점 보유 후보 수. 미만이면 넓은 범위 통계로 대체한다. */
export const MIN_LOCAL = 8
/** 사후 하한 계수 z (0 = 사후 평균). bench-ranking 에서 z=0.5·1.0 이 P@10·NDCG@10 을 낮추고 체인 비율을 높여(규모 50+) 0 을 쓴다. */
export const LOWER_Z = 0
/**
 * 넓은 범위 기준값(오사카·교토·나라 × 라멘·스시·규카츠·돈카츠·쿠시카츠 15개 조회의 Google 평점 231곳, 2026-11-28 브라우저 측정:
 * 평균 4.507, 표준편차 0.373, τ² = 0.373² − 평균(1.96/n) = 0.134 → k = 1.96/0.134 ≈ 14.6, 리뷰 수 중앙값 1,068).
 * 측정 방법·표본 수는 wiki/concepts/restaurant-ranking.md 의 '넓은 범위 기준값' 참고. 원자료는 저장하지 않았다.
 */
export const GLOBAL_PRIOR = { mean: 4.51, k: 14.6 }

export type Rated = { value: number; count: number }
export type Prior = { mean: number; k: number; level: 'local' | 'global'; n: number }

/** 사후 표준편차: √(1 / (1/τ² + n/σ²)), τ² = σ²/k. 리뷰가 적을수록 크다. */
export const posteriorSd = (n: number, p: Pick<Prior, 'k'>, reviewVar = REVIEW_VAR) => Math.sqrt(1 / (p.k / reviewVar + n / reviewVar))

/**
 * 경험적 베이즈 사전값.
 * - 기준 평균 m: 지역(후보) 평균을 넓은 범위 평균 쪽으로 부분 풀링 — m = (N·μ_지역 + MIN_LOCAL·μ_넓은범위) / (N + MIN_LOCAL)
 *   (지역 표본 N 이 작을수록 넓은 범위 값에 가깝다. 계층 정규 모형의 단순화 — 정밀도 가중이 아닌 고정 비율 휴리스틱이며,
 *    후보가 많을수록 영향이 작아진다)
 * - k = σ²/τ²: 지역 평점이 MIN_LOCAL 곳 이상이면 적률법 τ²_지역을 넓은 범위 τ²(=σ²/k_넓은범위) 쪽으로
 *   같은 비율로 부분 풀링해 쓰고, 미만이면 넓은 범위 k 를 그대로 쓴다.
 */
export function empiricalPrior(rated: readonly Rated[], fallback = GLOBAL_PRIOR, reviewVar = REVIEW_VAR): Prior {
  const xs = rated.filter(r => r.count > 0 && Number.isFinite(r.value))
  if (!xs.length) return { ...fallback, level: 'global', n: 0 }
  const local = xs.reduce((s, r) => s + r.value, 0) / xs.length
  const mean = (xs.length * local + MIN_LOCAL * fallback.mean) / (xs.length + MIN_LOCAL)
  if (xs.length < MIN_LOCAL) return { mean, k: fallback.k, level: 'global', n: xs.length }
  const obsVar = xs.reduce((s, r) => s + (r.value - local) ** 2, 0) / (xs.length - 1)
  const noise = xs.reduce((s, r) => s + reviewVar / r.count, 0) / xs.length
  // 표본이 작을수록 분산 추정이 불안정하므로 τ² 도 넓은 범위 값 쪽으로 같은 방식으로 부분 풀링한다
  const tau2Local = Math.max(obsVar - noise, TAU2_MIN)
  const tau2Global = reviewVar / fallback.k
  const tau2 = (xs.length * tau2Local + MIN_LOCAL * tau2Global) / (xs.length + MIN_LOCAL)
  return { mean, k: reviewVar / tau2, level: 'local', n: xs.length }
}

/** 보정 평점 (n·r + k·m) / (n + k). 리뷰가 적을수록 기준 평균 쪽으로 당겨진다. */
export const shrink = (r: Rated, p: Pick<Prior, 'mean' | 'k'>) => (r.count * r.value + p.k * p.mean) / (r.count + p.k)

/** 값 목록에서 v 의 백분위(0~1, 동점은 중간 순위). sorted 를 넘기면 이분 탐색(O(log n)). */
export function percentile(v: number, all: readonly number[], sorted = [...all].sort((x, y) => x - y)): number {
  if (sorted.length < 2) return 0.5
  const bound = (strict: boolean) => { let lo = 0, hi = sorted.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (strict ? sorted[mid] < v : sorted[mid] <= v) lo = mid + 1; else hi = mid } return lo }
  const below = bound(true), same = bound(false) - below
  return (below + (same - 1) / 2) / (sorted.length - 1)
}

const SOURCES = ['google', 'tabelog'] as const
type Source = (typeof SOURCES)[number]

/** 순위 계산에 필요한 최소 정보. 화면 객체는 item 에 그대로 실어 보낸다. */
export type RankInput<T> = {
  item: T
  key: string
  name: string
  /** 출처별 평점(없으면 생략). 확인되지 않은 값은 넣지 않는다. */
  ratings: Partial<Record<Source, Rated>>
  /** 검색한 음식 종류와 일치 근거가 있는지(종류를 고르지 않았으면 true) */
  kindMatch: boolean
  /** 'temp' 임시 휴업, 'closed' 폐업, 없으면 영업 또는 모름 */
  status?: 'temp' | 'closed'
}

export type Ranked<T> = { item: T; score?: number; group: number }

/** 추천순. 입력 전체를 한 번에 정렬하고 폐업은 뺀다. 같은 입력이면 같은 결과. */
export function rankRecommended<T>(list: readonly RankInput<T>[], reviewVar = REVIEW_VAR, fallback = GLOBAL_PRIOR, z = LOWER_Z): Ranked<T>[] {
  const live = list.filter(x => x.status !== 'closed')
  // 기준값은 일치 그룹으로 계산한다(관련 없는 가게의 평점이 기준을 흐리지 않게). 일치 그룹이 비면 전체.
  const base = live.some(x => x.kindMatch) ? live.filter(x => x.kindMatch) : live
  const priors = Object.fromEntries(SOURCES.map(s => [s,
    empiricalPrior(base.map(x => x.ratings[s]).filter((r): r is Rated => !!r), fallback, reviewVar)])) as Record<Source, Prior>
  // 보정 평점(사후 평균)에서 z·사후 표준편차를 뺀 값: 불확실한(리뷰 적은) 가게를 보수적으로 평가한다
  const shrunk = (x: RankInput<T>, s: Source) => { const r = x.ratings[s]; return r ? shrink(r, priors[s]) - z * posteriorSd(r.count, priors[s], reviewVar) : undefined }
  // 출처별 보정 평점 목록을 한 번만 정렬해 두고 백분위는 이분 탐색으로 구한다(전체 O(n log n))
  const pools = Object.fromEntries(SOURCES.map(s => [s, live.map(x => shrunk(x, s)).filter((v): v is number => v !== undefined).sort((x, y) => x - y)])) as Record<Source, number[]>
  const scored = live.map(x => {
    const ps = SOURCES.flatMap(s => { const v = shrunk(x, s); return v === undefined ? [] : [percentile(v, pools[s], pools[s])] })
    // 그룹: 0 일치·영업(또는 모름) / 1 일치·임시휴업 / 2 불일치·영업 / 3 불일치·임시휴업
    const group = (x.kindMatch ? 0 : 2) + (x.status === 'temp' ? 1 : 0)
    const score = ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : undefined
    return { x, group, score, count: x.ratings.google?.count ?? x.ratings.tabelog?.count ?? 0 }
  })
  scored.sort((a, b) =>
    a.group - b.group
    || (a.score === undefined ? 1 : 0) - (b.score === undefined ? 1 : 0)
    || (b.score ?? 0) - (a.score ?? 0)
    || b.count - a.count
    || a.x.name.localeCompare(b.x.name, 'ko')
    || a.x.key.localeCompare(b.x.key))
  return scored.map(s => ({ item: s.x.item, group: s.group, ...(s.score !== undefined ? { score: s.score } : {}) }))
}

/** 개선 전 추천순: Google 평점 → 리뷰 수(sortResults), 평점 없는 곳은 받은 순서로 뒤. 비교 측정용. */
export function rankLegacy<T>(list: readonly RankInput<T>[]): T[] {
  const withR = list.filter(x => x.ratings.google), without = list.filter(x => !x.ratings.google)
  return [...withR].sort((a, b) => b.ratings.google!.value - a.ratings.google!.value || b.ratings.google!.count - a.ratings.google!.count)
    .concat(without).map(x => x.item)
}

/** 검색한 음식 종류와 일치 근거가 있는지: Google 타입이 맞거나, 이름·장르·소개에 키워드가 있으면 true. */
export function matchesKind(texts: readonly (string | undefined)[], types: readonly string[] | undefined, kind?: { words: readonly string[]; types?: readonly string[] }): boolean {
  if (!kind) return true
  if (kind.types?.some(t => types?.includes(t))) return true
  const hay = texts.filter(Boolean).join(' ').normalize('NFKC').toLowerCase()
  return kind.words.some(w => hay.includes(w.normalize('NFKC').toLowerCase()))
}
