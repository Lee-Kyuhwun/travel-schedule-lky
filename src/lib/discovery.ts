/**
 * @file lib/discovery.ts — 발견 피드 클라이언트 로더 + Spot 변환
 *
 * 역할: `/api/v1/discovery` 를 도시별로 한 번 읽어 5분 캐시하고, API 항목을 기존 카드·상세가 쓰는 Spot 으로 바꾼다.
 * 의존성: `discoveryBuild.ts`(타입), `curation.ts`(Spot), `curatedPlace.ts`(place_id L1 캐시).
 * 실패 원칙: API 가 없거나 실패하면 null 을 돌려주고 화면은 정적 편집 데이터로 폴백한다.
 */

import type { InstagramPost } from '../instagram'
import type { DiscoveryCategory, DiscoveryFeed, DiscoveryItem } from '../discoveryBuild'
import type { SnsTrendFeed } from '../discoverySocial'
import type { Spot, SpotEvidenceSource } from '../curation'
import { registerCuratedIds } from './curatedPlace'

export type DiscoveryRun = {
  run_type: string
  status: string
  finished_at: string | null
  stats: unknown
  errors: unknown
}

export type DiscoveryFeedData = DiscoveryFeed & {
  /** 해당 도시에서 수집한 전체 후보 수 */
  catalogCount: number
  /** 그중 근거가 있어 추천 후보가 된 수 */
  recommendedCount: number
  lastRun: DiscoveryRun | null
  /** SNS·현지 매체 트렌드. 수집 근거가 없으면 없을 수 있다. */
  sns?: SnsTrendFeed
  /** 사람이 고른 Instagram 게시물(임베드 가능 확인·최근 재검증된 것만). */
  instagram?: InstagramPost[]
}

const CACHE_MS = 5 * 60 * 1000
const cache = new Map<string, { at: number; data: DiscoveryFeedData }>()

export type DiscoveryPage = {
  city: string
  category: DiscoveryCategory
  total: number
  items: DiscoveryItem[]
  nextCursor: string | null
}

/** 발견 피드와 SNS 피드가 공통으로 가진 카드 필드. */
type SpotSourceItem = Pick<DiscoveryItem,
  'key' | 'city' | 'kind' | 'ko' | 'ja' | 'area' | 'tag' | 'intro' | 'lat' | 'lng' | 'source' | 'checkedAt'
> & {
  wiki?: string
  openedAt?: string
  price?: string
  reason?: string
  evidence: readonly SpotEvidenceSource[]
}

/** API 항목 → 기존 여행 홈 카드·상세가 쓰는 Spot. 근거도 함께 붙여 상세에서 출처를 보여준다. */
export function toSpot(item: SpotSourceItem): Spot {
  return {
    key: item.key,
    city: item.city,
    kind: item.kind,
    ko: item.ko,
    ja: item.ja,
    area: item.area,
    tag: item.tag,
    intro: item.intro,
    lat: item.lat,
    lng: item.lng,
    source: item.source,
    ...(item.wiki ? { wiki: item.wiki } : {}),
    ...(item.openedAt ? { openedAt: item.openedAt } : {}),
    evidence: {
      checkedAt: item.checkedAt,
      ...(item.price ? { price: item.price } : {}),
      ...(item.reason ? { reason: item.reason } : {}),
      sources: item.evidence,
    },
  }
}

/** 카테고리의 다음 페이지를 읽는다. 실패하면 null(더 보기 버튼을 숨긴다). */
export async function loadDiscoveryPage(city: string, category: DiscoveryCategory, cursor: string | null, limit = 20): Promise<DiscoveryPage | null> {
  try {
    const query = new URLSearchParams({ city, category, limit: String(limit) })
    if (cursor) query.set('cursor', cursor)
    const res = await fetch(`/api/v1/discovery?${query}`, { headers: { Accept: 'application/json' } })
    if (!res.ok) return null
    const page = await res.json() as Partial<DiscoveryPage>
    if (page.category !== category || !Array.isArray(page.items)) return null
    registerCuratedIds(page.items.map(item => ({ key: item.key, placeId: item.placeId })))
    return page as DiscoveryPage
  } catch {
    return null
  }
}

/** 읽어 온 페이지를 캐시된 피드에 붙인다. 같은 key 는 다시 넣지 않는다. */
export function appendDiscoveryPage(feed: DiscoveryFeedData, page: DiscoveryPage): DiscoveryFeedData {
  const sections = feed.sections.map(section => {
    if (section.category !== page.category) return section
    const seen = new Set(section.items.map(item => item.key))
    const added = page.items.filter(item => !seen.has(item.key))
    return { ...section, items: [...section.items, ...added], nextCursor: page.nextCursor }
  })
  const next = { ...feed, sections }
  for (const [key, hit] of cache) if (hit.data === feed) cache.set(key, { ...hit, data: next })
  return next
}

/** 도시 피드를 읽는다. 같은 도시는 5분 캐시하며, 실패하면 null(정적 폴백) 이다. */
export async function loadDiscovery(city: string, force = false): Promise<DiscoveryFeedData | null> {
  const hit = cache.get(city)
  if (!force && hit && Date.now() - hit.at < CACHE_MS) return hit.data
  try {
    const res = await fetch(`/api/v1/discovery?city=${encodeURIComponent(city)}`, { headers: { Accept: 'application/json' } })
    if (!res.ok) return null
    const data = (await res.json()) as Partial<DiscoveryFeedData>
    // 근거가 하나도 없으면 sections 가 빈 배열일 수 있다. 모양만 확인하고 그대로 쓴다.
    if (!data || !Array.isArray(data.sections)) return null
    const feed = data as DiscoveryFeedData
    registerCuratedIds([
      ...feed.sections.flatMap(section => section.items).map(item => ({ key: item.key, placeId: item.placeId })),
      ...(feed.sns?.sections ?? []).flatMap(section => section.items).map(item => ({ key: item.key })),
    ])
    cache.set(city, { at: Date.now(), data: feed })
    return feed
  } catch {
    return null
  }
}
