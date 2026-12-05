/**
 * @file discoveryBuild.ts — 발견 카탈로그 + 근거 → 카테고리별 추천 (순수 함수)
 *
 * 역할: DB 행을 화면 모델로 바꾸고, 카테고리별 정렬·중복 노출 완화(MMR)를 계산한다.
 *       DB·Next.js·브라우저에 의존하지 않아 단위 테스트와 수집 리포트가 같은 코드를 쓴다.
 * 원칙:
 *  - 근거가 없는 장소는 추천하지 않는다. 카테고리마다 다른 EvidenceRow 만 사용한다.
 *  - 점수 가중치를 임의로 합산하지 않는다. 독립 발행처 수 → 출처 종류 → 최신성 → 근거 수 순의
 *    사전식 비교로 정렬한다(같은 입력이면 항상 같은 결과).
 *  - 메인 미리보기는 MMR(Maximal Marginal Relevance, λ=0.6)로 지역·음식 종류가 겹치지 않게 고른다.
 *    전체보기는 정렬 순서를 그대로 두어 카테고리에 맞는 장소를 모두 볼 수 있다.
 * Java 대응: 여러 테이블을 조립해 화면 DTO 를 만드는 Service 의 순수 계산 부분.
 */

import type { CityId } from './discoveryOsm.ts'
import { AWARD_FILTERS, awardMatches, awardReason, awardsOfSources, primaryAward, type AwardFilter, type AwardInfo } from './awards.ts'
import { isCurrentEvidence } from './freshness.ts'

export type DiscoveryCategory = 'local' | 'korean' | 'queue' | 'award' | 'budget' | 'table' | 'sns' | 'trending' | 'new'

export type PlaceRow = {
  place_key: string
  city: CityId
  kind: 'food' | 'cafe' | 'dessert' | 'sight' | 'shopping'
  name_ko: string
  name_ja: string | null
  area: string
  tag: string
  intro: string
  lat: number
  lng: number
  cuisine: string | null
  price_range?: string | null
  website: string | null
  source_label: string
  source_url: string
  source_license: string
  source_checked_at: string
  active?: boolean
  /** 확인된 오픈 날짜(YYYY-MM-DD). 없으면 신상으로 분류하지 않는다. */
  opened_at?: string | null
  /** 사진 출처 확인용 위키백과 문서명. */
  wiki?: string | null
}

export type EvidenceRow = {
  place_key: string
  category: DiscoveryCategory
  source_label: string
  source_url: string
  publisher: string
  source_kind: 'official' | 'editorial' | 'social' | 'award' | 'open'
  published_at: string | null
  checked_at: string
  claim: string | null
  platform?: string | null
  external_id?: string | null
  canonical_url?: string | null
  engagement?: unknown
  ad_disclosure?: boolean | null
  /** 광고 3상태. 기존 boolean 과 함께 읽어 ad_disclosure=true 도 광고로 본다. */
  ad_status?: 'ad' | 'organic' | 'unknown' | null
  expires_at?: string | null
  excerpt?: string | null
}

/** 광고 여부는 명시적으로 확인된 'ad' 또는 기존 boolean true 일 때만 광고로 본다. */
export function isAdEvidence(row: Pick<EvidenceRow, 'ad_disclosure' | 'ad_status'>): boolean {
  return row.ad_disclosure === true || row.ad_status === 'ad'
}

export type EvidenceItem = {
  label: string
  url: string
  publisher: string
  kind: EvidenceRow['source_kind']
  publishedAt?: string
  checkedAt: string
  claim?: string
}

export type DiscoveryItem = {
  key: string
  city: CityId
  kind: PlaceRow['kind']
  ko: string
  ja: string
  area: string
  tag: string
  intro: string
  lat: number
  lng: number
  source: { label: string; url: string }
  checkedAt: string
  price?: string
  reason?: string
  evidence: EvidenceItem[]
  /** 선정 근거에서 확인한 등급·연도. 선정 카테고리가 아니면 없을 수 있다. */
  award?: AwardInfo
  /** 한 장소가 미쉐린과 타베로그에 함께 선정된 경우 이력을 모두 보존한다. */
  awards?: AwardInfo[]
  /** 확인된 반응이 있어 '인기' 표현을 쓸 수 있는지. 없으면 '최근 소개'로만 부른다. */
  popularityVerified?: boolean
  /** 확인된 오픈 날짜(YYYY-MM-DD). */
  openedAt?: string
  /** 위키백과 문서명(있으면 무료 사진을 보여준다). */
  wiki?: string
  /** 첫 클릭 때 이미 찾아 둔 Google place_id (있으면 Text Search 생략) */
  placeId?: string
  rank: number
}

export type DiscoverySection = {
  category: DiscoveryCategory
  label: string
  title: string
  deck: string
  criteria: string
  basis: '근거 확인' | '공개 데이터' | '인기 근거 확인'
  total: number
  items: DiscoveryItem[]
  previewKeys: string[]
  /** 다음 페이지를 요청할 커서. 마지막 페이지면 null. */
  nextCursor: string | null
}

export type DiscoveryFeed = {
  city: CityId
  generatedAt: string
  catalogCount: number
  sections: DiscoverySection[]
  attribution: string
  /** 선정 탭의 등급별 개수와 가격대·음식 종류·지역 필터 값. */
  awardFacets?: AwardFacets
}

export type AwardFacet = { value: string; label: string; count: number }
export type AwardFacets = {
  counts: Record<AwardFilter, number>
  prices: AwardFacet[]
  tags: AwardFacet[]
  areas: AwardFacet[]
}

export type CategoryMeta = {
  id: DiscoveryCategory
  label: (cityName: string) => string
  title: string
  deck: string
  criteria: string
  basis: DiscoverySection['basis']
  priority: number
}

/** 탭 순서와 문구. 우선순위는 한 장소가 여러 카테고리에 맞을 때 대표 카테고리를 고르는 데만 쓴다. */
export const DISCOVERY_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'local', label: () => '현지인 추천', title: '현지 매체와 관광 가이드의 추천',
    deck: '일본 현지 매체와 관광 가이드가 소개한 가게.',
    criteria: '현지 매체·관광 가이드 소개 · 확인일 표시', basis: '근거 확인', priority: 5,
  },
  {
    id: 'korean', label: () => '한국인 여행객', title: '한국어 여행 글에서 만난 가게',
    deck: '한국어로 읽을 수 있는 여행 매체가 소개한 가게.',
    criteria: '한국어 여행 매체 소개 · 방문객 비율은 추정하지 않아요', basis: '근거 확인', priority: 4,
  },
  {
    id: 'queue', label: () => '줄 서는 맛집', title: '대기 안내가 있는 맛집',
    deck: '관광 가이드나 매장이 대기를 안내한 가게.',
    criteria: '대기 안내가 있는 출처 · 최근 방문 후기는 별도 확인', basis: '근거 확인', priority: 3,
  },
  {
    id: 'award', label: () => '미쉐린·타베로그 선정', title: '미쉐린·타베로그가 선정한 맛집',
    deck: '공개된 선정 명단의 연도와 원문을 확인할 수 있어요.',
    criteria: '공개 선정 명단 · 등급·점수는 원문에서 확인', basis: '근거 확인', priority: 6,
  },
  {
    id: 'budget', label: () => '가성비', title: '가격을 알고 가는 한 끼',
    deck: '공식 메뉴 가격이나 공개 가격대를 확인한 가게.',
    criteria: '공식 메뉴 가격·공개 가격대 확인', basis: '근거 확인', priority: 2,
  },
  {
    id: 'table', label: city => `${city}식 한 끼`, title: '그 도시에서 먹는 향토 음식',
    deck: '오코노미야키·다코야키·쿠시카츠처럼 그 도시의 향토 음식.',
    criteria: '공개 지도(OSM) 음식 종류 태그로 확인', basis: '공개 데이터', priority: 1,
  },
  {
    id: 'sns', label: () => 'SNS에서 소개', title: '최근 SNS 원본에서 만난 장소',
    deck: '게시일과 원본 플랫폼을 확인할 수 있는 최근 글의 장소.',
    criteria: '최근 120일 원본 링크 · 플랫폼 확인', basis: '근거 확인', priority: 2,
  },
  {
    id: 'trending', label: () => '요즘 뜨는', title: '여러 출처에서 반복 소개된 장소',
    deck: '최근 120일에 서로 다른 발행처가 소개하거나 확인된 반응이 있는 장소.',
    criteria: '독립 발행처 2곳 이상 · 인기 근거 없으면 표시하지 않음', basis: '인기 근거 확인', priority: 3,
  },
  {
    id: 'new', label: () => '새로 문을 연', title: '개업일을 확인한 장소',
    deck: '공식 발표나 현지 보도로 오픈 날짜를 확인한 장소.',
    criteria: '오픈 180일 이내 · 오픈 날짜 출처 확인', basis: '근거 확인', priority: 4,
  },
]

const KIND_RANK: Record<EvidenceRow['source_kind'], number> = { official: 5, award: 4, editorial: 3, social: 2, open: 1 }
const DAY = 864e5
const day = (iso: string) => Math.round(Date.parse(iso + 'T00:00:00Z') / DAY)
const daysBetween = (from: string, to: string) => {
  const a = day(from), b = day(to)
  return Number.isNaN(a) || Number.isNaN(b) ? 0 : Math.max(0, b - a)
}

type Candidate = {
  item: DiscoveryItem
  publishers: number
  bestKind: number
  freshnessDays: number
  evidenceCount: number
  category: DiscoveryCategory
  awards: AwardInfo[]
}

function reasonOf(category: DiscoveryCategory, evidence: EvidenceRow[], tag: string, awards: readonly AwardInfo[]): string | undefined {
  const first = evidence[0]
  if (!first) return undefined
  switch (category) {
    case 'local': return `${first.source_label} 소개`
    case 'korean': return `${first.publisher} 소개`
    case 'queue': return `${first.publisher} 대기 안내`
    case 'award': return awardReason(awards) ?? first.source_label
    case 'budget': return first.claim || '공개 가격대 확인'
    case 'table': return `${tag} · OSM 음식 종류`
    default: return first.claim || first.source_label
  }
}

function priceOf(category: DiscoveryCategory, evidence: EvidenceRow[], awards: readonly AwardInfo[]): string | undefined {
  if (category === 'award') return primaryAward(awards)?.price
  if (category !== 'budget') return undefined
  return evidence.find(row => row.claim && /[¥￥]|엔/.test(row.claim))?.claim ?? evidence[0]?.claim ?? undefined
}

/** 선정 카드의 가격대는 같은 장소의 공개 가격대 근거(예: 미쉐린 ¥¥¥)에서 확인한다. */
function verifiedPriceOf(rows: readonly EvidenceRow[]): string | undefined {
  for (const row of rows) {
    const price = row.claim?.match(/[¥￥]{1,4}/)?.[0]
    if (price) return price
  }
  return undefined
}

/** 필터 목록을 만들 때 같은 장소의 선정 이력이 여러 개여도 장소는 한 번만 센다. */
function awardFacetsOf(list: readonly Candidate[]): AwardFacets {
  const counts = Object.fromEntries(AWARD_FILTERS.map(item => [item.id, 0])) as Record<AwardFilter, number>
  const prices = new Map<string, number>()
  const tags = new Map<string, number>()
  const areas = new Map<string, number>()
  for (const candidate of list) {
    counts.all += 1
    for (const filter of new Set(candidate.awards.flatMap(award => award.filter ? [award.filter] : []))) counts[filter] += 1
    const price = primaryAward(candidate.awards)?.price
    if (price) prices.set(price, (prices.get(price) ?? 0) + 1)
    tags.set(candidate.item.tag, (tags.get(candidate.item.tag) ?? 0) + 1)
    areas.set(candidate.item.area, (areas.get(candidate.item.area) ?? 0) + 1)
  }
  const facets = (map: ReadonlyMap<string, number>): AwardFacet[] =>
    [...map].map(([value, count]) => ({ value, label: value, count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
  return { counts, prices: facets(prices), tags: facets(tags), areas: facets(areas) }
}

/** 정렬 기준을 그대로 커서에 담는다. 오프셋과 달리 데이터가 바뀌어도 중복·누락이 없다. */
type SortTuple = readonly [number, number, number, number, string]
const compareTuple = (a: SortTuple, b: SortTuple): number =>
  b[0] - a[0] || b[1] - a[1] || a[2] - b[2] || b[3] - a[3] || a[4].localeCompare(b[4])

export function encodeDiscoveryCursor(tuple: SortTuple): string {
  return btoa(JSON.stringify(tuple))
}

export function decodeDiscoveryCursor(raw: string | null | undefined): SortTuple | null {
  if (!raw) return null
  try {
    const value: unknown = JSON.parse(atob(raw))
    if (!Array.isArray(value) || value.length !== 5) return null
    const [p, k, f, e, key] = value as unknown[]
    if (![p, k, f, e].every(n => typeof n === 'number' && Number.isFinite(n)) || typeof key !== 'string') return null
    return [p as number, k as number, f as number, e as number, key]
  } catch {
    return null
  }
}

/**
 * '요즘 뜨는'은 SNS 근거를 그대로 쓰지 않는다. 최근 120일 안 서로 다른 발행처 2곳 이상이거나
 * 확인된 반응(30일 이내)이 있을 때만 인기 근거로 인정한다. 없으면 화면에 '최근 소개'로만 표시한다.
 */
function trendingSignal(rows: readonly EvidenceRow[], today: string): { qualified: boolean; publishers: number; verified: boolean } {
  const recent = rows.filter(row => {
    const date = row.published_at ?? row.checked_at
    const age = date ? daysBetween(date, today) : NaN
    return row.category === 'sns' && !isAdEvidence(row) && Number.isFinite(age) && age >= 0 && age <= 120
  })
  const publishers = new Set(recent.map(row => row.publisher.trim().toLowerCase()).filter(Boolean)).size
  const verified = rows.some(row => {
    const raw = row.engagement
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return false
    const record = raw as Record<string, unknown>
    const captured = typeof record.capturedAt === 'string' ? record.capturedAt.slice(0, 10) : ''
    const metric = typeof record.metric === 'string' ? record.metric : ''
    const age = captured ? daysBetween(captured, today) : NaN
    // 플랫폼이 공개한 실제 값과 측정일만 인정한다. 값의 크기로 플랫폼 간 순위를 만들지 않는다.
    return ['views', 'likes', 'comments', 'saves'].includes(metric) &&
      Number(record.value) > 0 && Number.isFinite(age) && age >= 0 && age <= 30
  })
  return { qualified: publishers >= 2 || verified, publishers, verified }
}

/** 같은 지역·음식 종류가 반복되지 않도록 미리보기 순서를 MMR 로 정한다. */
export function mmrPreview(items: readonly DiscoveryItem[], limit: number, used: ReadonlySet<string>): string[] {
  if (limit <= 0 || !items.length) return []
  const picked: DiscoveryItem[] = []
  const remaining = [...items]
  const similarity = (a: DiscoveryItem, b: DiscoveryItem) =>
    (a.area === b.area ? 0.6 : 0) + (a.tag === b.tag ? 0.4 : 0)

  // 다른 카테고리에서 이미 보여준 장소는 미리보기에서 제외한다. 중복 노출이 목록의 다양성을 해친다.
  const source = remaining.filter(item => !used.has(item.key))
  while (picked.length < Math.min(limit, source.length)) {
    let best: DiscoveryItem | undefined
    let bestScore = -Infinity
    for (const item of source) {
      if (picked.includes(item)) continue
      const index = items.indexOf(item)
      const relevance = 1 - index / Math.max(1, items.length)
      const maxSim = picked.reduce((max, other) => Math.max(max, similarity(item, other)), 0)
      const score = 0.6 * relevance - 0.4 * maxSim
      if (score > bestScore || (score === bestScore && best && item.key < best.key)) {
        best = item
        bestScore = score
      }
    }
    if (!best) break
    picked.push(best)
  }
  return picked.map(item => item.key)
}

/**
 * 카테고리 피드를 만든다. `limit` 은 기본 상한, `pageSize`와 `cursors`를 주면 카테고리별 커서 페이지네이션을 한다.
 * total 은 항상 전체 검증 수이며, items 는 요청한 페이지(또는 limit)만 담는다.
 * 한 장소가 여러 카테고리에 속하면 대표 카테고리를 하나 정해 메인 미리보기 중복을 줄인다.
 */
export function buildDiscoveryFeed(input: {
  city: CityId
  cityName: string
  places: readonly PlaceRow[]
  evidence: readonly EvidenceRow[]
  today: string
  limit?: number
  pageSize?: number
  /** 카테고리별 첫 페이지 크기. table 은 목록이 길어 조금 더 크게 받는다. */
  pageSizes?: Readonly<Partial<Record<DiscoveryCategory, number>>>
  cursors?: Readonly<Partial<Record<DiscoveryCategory, string>>>
  /** 선정 탭에서만 적용하는 등급·가격대·음식 종류·지역 필터. */
  awardFilter?: AwardFilter
  awardPrice?: string
  awardTag?: string
  awardArea?: string
}): DiscoveryFeed {
  const { city, cityName, today } = input
  const limit = input.limit ?? 300
  // SNS·신상·인기에는 관광지·쇼핑도 포함하므로 여기서는 종류를 걸러지 않고 카테고리마다 판단한다.
  const showAllKinds = (category: DiscoveryCategory) => category === 'sns' || category === 'trending' || category === 'new'
  const places = input.places.filter(p => p.city === city && p.active !== false)
  // 마지막 정상 근거는 DB에 남기되, 유효 기간이 지난 행은 현재 추천에 쓰지 않는다.
  // checked_at 이 없거나 미래인 행도 URL 응답만으로 최신이라 판정하지 않는다.
  const evidence = input.evidence.filter(row => isCurrentEvidence(row, today))
  const byPlace = new Map<string, EvidenceRow[]>()
  for (const row of evidence) {
    if (!row.place_key) continue
    const list = byPlace.get(row.place_key) ?? []
    list.push(row)
    byPlace.set(row.place_key, list)
  }

  const candidates = new Map<DiscoveryCategory, Candidate[]>()
  for (const meta of DISCOVERY_CATEGORIES) {
    const list: Candidate[] = []
    for (const place of places) {
      if (!showAllKinds(meta.id) && !(place.kind === 'food' || place.kind === 'cafe' || place.kind === 'dessert')) continue
      const all = byPlace.get(place.place_key) ?? []
      // 인기 근거는 별도 DB 행이 아니라 최근 SNS 근거에서 조건을 만족할 때만 파생한다.
      const rows = meta.id === 'trending' ? all.filter(row => row.category === 'sns')
        : meta.id === 'sns' ? all.filter(row => row.category === 'sns' && row.published_at &&
          Number.isFinite(Date.parse(row.published_at)) && row.published_at <= today && daysBetween(row.published_at, today) <= 120)
          : all.filter(row => row.category === meta.id)
      if (!rows.length) continue
      const awards = meta.id === 'award'
        ? awardsOfSources(rows.map(row => ({
          label: row.source_label, url: row.source_url, kind: row.source_kind,
          claim: row.claim, ...(row.published_at ? { publishedAt: row.published_at } : {}),
        })))
        : []
      // 선정 근거와 가격대 근거는 DB에서 별도 행이다. 확인된 가격이 있으면 선정 이력에 붙여
      // 카드 표시와 가격대 필터가 같은 값을 쓰게 한다.
      const verifiedPrice = meta.id === 'award' ? verifiedPriceOf(all) : undefined
      const awardsWithPrice = verifiedPrice
        ? awards.map(item => item.price ? item : { ...item, price: verifiedPrice })
        : awards
      const signal = meta.id === 'trending' ? trendingSignal(rows, today) : null
      if (signal && !signal.qualified) continue
      // 신상은 오픈일이 확인된 장소만. 확인되지 않은 날짜는 만들지 않는다.
      if (meta.id === 'new') {
        const opened = place.opened_at ? daysBetween(place.opened_at, today) : NaN
        if (!Number.isFinite(opened) || !place.opened_at || place.opened_at > today || opened > 180) continue
      }
      const publishers = signal?.publishers ?? new Set(rows.map(row => row.publisher.trim().toLowerCase()).filter(Boolean)).size
      const bestKind = Math.max(...rows.map(row => KIND_RANK[row.source_kind]))
      const newest = rows.map(row => row.published_at ?? row.checked_at).filter(Boolean).sort().at(-1) ?? today
      const price = priceOf(meta.id, rows, awardsWithPrice)
      const award = primaryAward(awardsWithPrice)
      const reason = meta.id === 'trending'
        ? `최근 120일 독립 발행처 ${publishers}곳 소개`
        : meta.id === 'new' ? `${place.opened_at} 오픈 · ${firstLabel(rows)}`
          : reasonOf(meta.id, rows, place.tag, awardsWithPrice)
      const item: DiscoveryItem = {
        key: place.place_key,
        city: place.city,
        kind: place.kind,
        ko: place.name_ko,
        ja: place.name_ja ?? '',
        area: place.area,
        tag: place.tag,
        intro: place.intro,
        lat: place.lat,
        lng: place.lng,
        source: { label: place.source_label, url: place.source_url },
        checkedAt: place.source_checked_at,
        ...(place.opened_at ? { openedAt: place.opened_at } : {}),
        ...(place.wiki ? { wiki: place.wiki } : {}),
        ...(price ? { price } : {}),
        ...(reason ? { reason } : {}),
        ...(signal ? { popularityVerified: signal.verified } : {}),
        evidence: rows.map(row => ({
          label: row.source_label, url: row.source_url, publisher: row.publisher, kind: row.source_kind,
          ...(row.published_at ? { publishedAt: row.published_at } : {}), checkedAt: row.checked_at,
          ...(row.claim ? { claim: row.claim } : {}),
          ...(row.excerpt ? { excerpt: row.excerpt } : {}),
        })),
        ...(award ? { award, awards: awardsWithPrice } : {}),
        rank: 0,
      }
      list.push({ item, publishers, bestKind, freshnessDays: daysBetween(newest, today), evidenceCount: rows.length, category: meta.id, awards: awardsWithPrice })
    }
    list.sort((a, b) => compareTuple(
      [a.publishers, a.bestKind, a.freshnessDays, a.evidenceCount, a.item.key],
      [b.publishers, b.bestKind, b.freshnessDays, b.evidenceCount, b.item.key],
    ))
    candidates.set(meta.id, list)
  }

  // 선정 탭은 전체 후보에서 등급별 개수와 필터 값을 먼저 계산하고, 그다음 요청 필터를 적용한다.
  // 이렇게 해야 첫 12개만 받은 화면에서도 '빕 구르망 59'처럼 전체 개수를 보여줄 수 있다.
  const allAwards = candidates.get('award') ?? []
  const awardFacets = allAwards.length ? awardFacetsOf(allAwards) : undefined
  const filteredAwards = allAwards.filter(candidate =>
    awardMatches(candidate.awards, input.awardFilter ?? 'all') &&
    (!input.awardPrice || primaryAward(candidate.awards)?.price === input.awardPrice) &&
    (!input.awardTag || candidate.item.tag === input.awardTag) &&
    (!input.awardArea || candidate.item.area === input.awardArea))
  if (allAwards.length) candidates.set('award', filteredAwards)

  const primary = new Map<string, DiscoveryCategory>()
  for (const meta of [...DISCOVERY_CATEGORIES].sort((a, b) => b.priority - a.priority)) {
    for (const candidate of candidates.get(meta.id) ?? []) {
      if (!primary.has(candidate.item.key)) primary.set(candidate.item.key, meta.id)
    }
  }

  const used = new Set<string>()
  const sections: DiscoverySection[] = []
  for (const meta of DISCOVERY_CATEGORIES) {
    const list = candidates.get(meta.id) ?? []
    if (!list.length) continue
    const cursor = decodeDiscoveryCursor(input.cursors?.[meta.id])
    // 커서의 정렬 튜플보다 뒤에 있는 첫 후보부터 시작한다. 커서 행이 삭제되거나
    // 앞쪽에 새 후보가 추가되어도 첫 페이지로 되돌아가 중복을 만들지 않는다.
    let start = 0
    if (cursor) {
      const after = list.findIndex(candidate => compareTuple(
        [candidate.publishers, candidate.bestKind, candidate.freshnessDays, candidate.evidenceCount, candidate.item.key], cursor,
      ) > 0)
      start = after >= 0 ? after : list.length
    }
    const perCategory = input.pageSizes?.[meta.id]
    const size = perCategory && perCategory > 0 ? perCategory : input.pageSize && input.pageSize > 0 ? input.pageSize : limit
    const page = list.slice(start, start + size)
    const items = page.map((candidate, index) => ({ ...candidate.item, rank: start + index + 1 }))
    const last = page.at(-1)
    const nextCursor = start + page.length < list.length && last
      ? encodeDiscoveryCursor([last.publishers, last.bestKind, last.freshnessDays, last.evidenceCount, last.item.key])
      : null
    // 미리보기는 전체 목록이 아니라 이번 페이지 안에서 고른다(페이지가 바뀌어도 같은 미리보기).
    const primaryItems = items.filter(item => primary.get(item.key) === meta.id)
    const previewKeys = mmrPreview(primaryItems.length ? primaryItems : items, 3, used)
    previewKeys.forEach(key => used.add(key))
    sections.push({
      category: meta.id,
      label: meta.label(cityName),
      title: meta.title,
      deck: meta.deck,
      criteria: meta.criteria,
      basis: meta.basis,
      total: list.length,
      items,
      previewKeys,
      nextCursor,
    })
  }

  return {
    city,
    generatedAt: today,
    catalogCount: places.filter(place => place.kind === 'food' || place.kind === 'cafe' || place.kind === 'dessert').length,
    sections,
    attribution: places.some(place => place.source_license.includes('ODbL')) ? '© OpenStreetMap contributors · ODbL 1.0' : '',
    ...(awardFacets ? { awardFacets } : {}),
  }
}

function firstLabel(rows: readonly EvidenceRow[]): string {
  return rows[0]?.source_label ?? '공개 정보'
}
