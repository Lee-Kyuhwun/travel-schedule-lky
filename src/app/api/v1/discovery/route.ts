/**
 * @file api/v1/discovery/route.ts — 여행 홈 '믿고 가는 맛집' 피드 (서버 전용)
 *
 * 역할: discovery_places + discovery_evidence 를 읽어 카테고리별 추천을 계산하고,
 *       이미 찾아 둔 Google place_id 를 붙여 내려준다. Google·Hot Pepper 를 실시간 호출하지 않는다.
 * 의존성: `lib/supabase/server`(로그인 쿠키), `discoveryBuild.ts`(순수 점수·MMR), `discoveryOsm.ts`(도시 enum).
 * 데이터 흐름: GET city → 로그인 확인 → 근거 있는 place_key 조회 → 장소 조회 → buildDiscoveryFeed
 *            → place_id 캐시 보강 → JSON. 실패하면 화면은 정적 큐레이션으로 폴백한다.
 * 비용: DB 조회 4~6회, Overpass/Google/Hot Pepper 0회. Cache-Control 은 사용자별 60초.
 */

import { NextResponse } from 'next/server'
import { createClient } from '../../../../lib/supabase/server'
import { buildDiscoveryFeed, type DiscoveryCategory, type EvidenceRow, type PlaceRow } from '../../../../discoveryBuild'
import { buildSnsTrendFeed, type SnsSourceStatus, type SocialPlatform } from '../../../../discoverySocial'
import type { CityId } from '../../../../discoveryOsm'
import { instagramPostsFromEvidence } from '../../../../instagram'
import { AWARD_FILTERS, type AwardFilter } from '../../../../awards'
import { isCurrentEvidence } from '../../../../freshness'

const CITY_IDS: readonly CityId[] = ['osaka', 'kyoto', 'nara']
const CATEGORY_IDS: readonly DiscoveryCategory[] = ['local', 'korean', 'queue', 'award', 'budget', 'table', 'sns', 'trending', 'new']
const SOURCE_KINDS = ['official', 'editorial', 'social', 'award', 'open'] as const
const PLACE_KINDS = ['food', 'cafe', 'dessert', 'sight', 'shopping'] as const
const PLATFORMS: readonly SocialPlatform[] = ['youtube', 'instagram', 'tiktok', 'naver_blog', 'reddit', 'x', 'facebook', 'web']
const AWARD_FILTER_IDS: readonly AwardFilter[] = AWARD_FILTERS.map(item => item.id)
const isPlatform = (value: string | null): value is SocialPlatform =>
  typeof value === 'string' && (PLATFORMS as readonly string[]).includes(value)
const isAwardFilter = (value: string): value is AwardFilter => (AWARD_FILTER_IDS as readonly string[]).includes(value)

const isCity = (value: string): value is CityId => (CITY_IDS as readonly string[]).includes(value)
const isCategory = (value: string): value is DiscoveryCategory => (CATEGORY_IDS as readonly string[]).includes(value)
const isSourceKind = (value: string): value is EvidenceRow['source_kind'] => (SOURCE_KINDS as readonly string[]).includes(value)
const isPlaceKind = (value: string): value is PlaceRow['kind'] => (PLACE_KINDS as readonly string[]).includes(value)
const chunks = <T,>(list: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const noStore = (body: unknown, status = 200, timing = '') =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, max-age=60', ...(timing ? { 'Server-Timing': timing } : {}) } })
/** 단계별 소요 시간(ms)을 Server-Timing 헤더로 내보낸다. 운영 DevTools·curl 에서 병목을 바로 본다. */
function stopwatch() {
  const start = Date.now(), marks: string[] = []
  let last = start
  return {
    mark(name: string) { const now = Date.now(); marks.push(`${name};dur=${now - last}`); last = now },
    header() { return [...marks, `total;dur=${Date.now() - start}`].join(', ') },
  }
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams
  const city = params.get('city') ?? ''
  if (!isCity(city)) return noStore({ error: 'bad_request', message: '도시를 확인해 주세요.' }, 400)
  const requestedCategory = params.get('category') ?? ''
  if (requestedCategory && !isCategory(requestedCategory)) return noStore({ error: 'bad_request', message: '카테고리를 확인해 주세요.' }, 400)
  const requestedAward = params.get('award') ?? ''
  if (requestedAward && !isAwardFilter(requestedAward)) return noStore({ error: 'bad_request', message: '선정 필터를 확인해 주세요.' }, 400)
  const awardPrice = (params.get('price') ?? '').slice(0, 8)
  const awardTag = (params.get('tag') ?? '').slice(0, 60)
  const awardArea = (params.get('area') ?? '').slice(0, 60)
  const cursor = params.get('cursor')
  const requestedLimit = Number(params.get('limit'))
  const pageSize = Number.isFinite(requestedLimit) && requestedLimit > 0 ? Math.min(60, Math.floor(requestedLimit)) : 12
  const cursors = requestedCategory ? { [requestedCategory as DiscoveryCategory]: cursor ?? undefined } : undefined

  const sw = stopwatch()
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    sw.mark('auth')
    if (!user) return noStore({ error: 'unauthorized' }, 401)

    // PostgREST 는 한 응답을 1,000행으로 자른다. 근거가 1,000건을 넘어도
    // 도시의 모든 근거를 읽도록 Range 페이지를 끝까지 순회한다.
    const loadEvidence = async () => {
      const rows: Record<string, any>[] = []
      for (let from = 0; ; from += 1000) {
        const result = await supabase
          .from('discovery_evidence')
          .select('*, discovery_places!inner(city)')
          .eq('discovery_places.city', city)
          .order('id', { ascending: true })
          .range(from, from + 999)
        if (result.error) return { data: null, error: result.error }
        rows.push(...(result.data ?? []))
        if ((result.data ?? []).length < 1000) break
      }
      return { data: rows, error: null }
    }
    const [evidenceResult, runResult, countResult, sourceResult] = await Promise.all([
      loadEvidence(),
      supabase.from('discovery_runs').select('run_type,status,finished_at').order('started_at', { ascending: false }).limit(1).maybeSingle(),
      supabase.from('discovery_places').select('*', { count: 'exact', head: true }).eq('city', city).eq('active', true),
      supabase.from('discovery_sources').select('source_key,label,platform,city,last_success_at,last_status,next_attempt_at,items_seen,last_new_count,last_duplicate_count,last_invalid_count').eq('enabled', true),
    ])
    sw.mark('evidence')
    const failed = [evidenceResult, runResult, countResult].find(result => result.error)
    if (failed?.error) {
      console.error('discovery query failed', failed.error.message)
      return noStore({ error: 'discovery_unavailable' }, 503)
    }
    // 수집 상태(sources)는 SNS 수집 현황 표시용 부가 정보다. 운영 DB 가 20261130120000 이후 Migration 을
    // 적용하지 못해 last_status 등이 없으면(42703) 추천 전체를 503 으로 막지 않고 상태만 비운다.
    // 근본 해결은 운영 DB 에 20261201090000_discovery_schema_converge.sql 적용(wiki/concepts/discovery-schema-and-503-recovery.md).
    if (sourceResult.error) console.warn('discovery sources unavailable', sourceResult.error.code, sourceResult.error.message)

    const evidence: EvidenceRow[] = (evidenceResult.data ?? []).flatMap(row => {
      if (!isCategory(row.category) || !isSourceKind(row.source_kind)) return []
      return [{
        place_key: row.place_key,
        category: row.category,
        source_label: row.source_label,
        source_url: row.source_url,
        publisher: row.publisher,
        source_kind: row.source_kind,
        published_at: row.published_at,
        checked_at: row.checked_at,
        claim: row.claim,
        platform: row.platform ?? null,
        external_id: row.external_id ?? null,
        canonical_url: row.canonical_url ?? null,
        engagement: row.engagement ?? null,
        ad_disclosure: row.ad_disclosure ?? false,
        ad_status: row.ad_status ?? (row.ad_disclosure ? 'ad' : 'unknown'),
        expires_at: row.expires_at ?? null,
        excerpt: row.excerpt ?? null,
      }]
    })
    const keys = [...new Set(evidence.map(row => row.place_key))]
    const places: PlaceRow[] = []
    // 200개씩 나눈 조회를 한꺼번에 보낸다. 하나씩 기다리면 DB 왕복 시간이 배치 수만큼 쌓인다.
    const placeResults = await Promise.all(chunks(keys, 200).map(batch => supabase.from('discovery_places').select('*').in('place_key', batch)))
    sw.mark('places')
    for (const result of placeResults) {
      if (result.error) {
        console.error('discovery places failed', result.error.message)
        return noStore({ error: 'discovery_unavailable' }, 503)
      }
      for (const row of result.data ?? []) {
        if (!isCity(row.city) || !isPlaceKind(row.kind)) continue
        places.push({
          place_key: row.place_key, city: row.city, kind: row.kind, name_ko: row.name_ko, name_ja: row.name_ja,
          area: row.area, tag: row.tag, intro: row.intro, lat: row.lat, lng: row.lng,
          cuisine: row.cuisine, price_range: row.price_range, website: row.website,
          source_label: row.source_label, source_url: row.source_url, source_license: row.source_license,
          source_checked_at: row.source_checked_at, active: row.active,
          opened_at: row.opened_at ?? null, wiki: row.wiki ?? null,
        })
      }
    }

    const today = new Date().toISOString().slice(0, 10)
    // 최신성 정책을 통과한 근거만 현재 피드·추천 수·Instagram 카드에 쓴다.
    // 만료 행은 DB에서 삭제하지 않으므로 수집 실패 뒤에도 마지막 정상 데이터는 남는다.
    const currentEvidence = evidence.filter(row => isCurrentEvidence(row, today))
    // 커서 페이지네이션: 오프셋은 데이터가 추가·삭제되면 중복·누락이 생겨 커서를 쓴다.
    // 정렬 키(발행처 수 → 출처 종류 → 최신성 → 근거 수 → key)를 커서에 담아 전체 순서와 일치시킨다.
    const feed = buildDiscoveryFeed({
      city, cityName: city === 'osaka' ? '오사카' : city === 'kyoto' ? '교토' : '나라',
      places, evidence: currentEvidence, today, limit: pageSize, pageSize, pageSizes: { table: 12 }, cursors,
      ...(requestedCategory === 'award'
        ? { awardFilter: requestedAward ? requestedAward as AwardFilter : 'all', awardPrice, awardTag, awardArea }
        : {}),
    })
    // 카테고리 하나만 요청하면 그 페이지와 다음 커서만 돌려준다. 초기 응답 크기를 줄이기 위한 경로다.
    if (requestedCategory) {
      const section = feed.sections.find(item => item.category === requestedCategory)
      const items = section?.items ?? []
      const ids = await placeIdsOf(supabase, items.map(item => item.key))
      sw.mark('place_ids')
      for (const item of items) {
        const placeId = ids.get(item.key)
        if (placeId) item.placeId = placeId
      }
      return noStore({
        city, category: requestedCategory, total: section?.total ?? 0, items,
        nextCursor: section?.nextCursor ?? null,
        awardFacets: feed.awardFacets ?? null,
      }, 200, sw.header())
    }

    const snsSources: SnsSourceStatus[] = (sourceResult.error ? [] : sourceResult.data ?? []).flatMap(row => {
      if (!isPlatform(row.platform)) return []
      return [{
        key: row.source_key,
        label: row.label,
        platform: row.platform,
        city: isCity(row.city ?? '') ? row.city as CityId : null,
        ok: row.last_status !== 'failed',
        lastSuccessAt: row.last_success_at,
        lastStatus: row.last_status === 'ok' || row.last_status === 'partial' || row.last_status === 'failed'
          ? row.last_status
          : null,
        nextAttemptAt: row.next_attempt_at,
        itemsSeen: row.items_seen,
        lastNewCount: row.last_new_count ?? 0,
        lastDuplicateCount: row.last_duplicate_count ?? 0,
        lastInvalidCount: row.last_invalid_count ?? 0,
      }]
    })
    // 초기 응답에는 각 주제의 미리보기만 담는다. 전체 60곳씩 8개 섹션을 실으면
    // 근거 1,700행 시대에 응답이 200KB를 넘어 모바일 첫 로딩을 해친다.
    // SNS·매체는 전체 후보 total 을 유지하되, 초기 응답에는 social/media 각 30장만 담는다.
    // 주제 칩은 6장 미리보기라 모바일 첫 응답이 커지지 않는다. '전체보기'는 최대 60장이 된다.
    // SNS 피드는 날짜가 지난 근거도 보여 준다(만료 정책 대신 buildSnsTrendFeed 안의 YouTube API 30일 규칙만 적용).
    const sns = buildSnsTrendFeed({
      city, places, evidence, today,
      limits: { social: 30, media: 30, topic: 6 }, sources: snsSources,
    })

    // 사람이 고른 Instagram 게시물(큐 스크립트가 oEmbed 로 임베드 가능을 확인해 쌓은 근거). 최근 3주 안에 재확인된 것만 내려간다.
    const placeById = new Map(places.map(place => [place.place_key, place]))
    const instagram = instagramPostsFromEvidence(currentEvidence, key => {
      const place = placeById.get(key)
      return place && place.city === city && place.active ? (place.name_ko || place.name_ja) : null
    }, today)

    // 미리보기·전체 목록·SNS 카드에 나갈 place_id 만 한 번에 읽는다. 없으면 카드 클릭 때 기존 Text Search 경로가 찾는다.
    const itemKeys = [...new Set([
      ...feed.sections.flatMap(section => section.items.map(item => item.key)),
      ...sns.sections.flatMap(section => section.items.map(item => item.key)),
    ])]
    sw.mark('build')
    const ids = await placeIdsOf(supabase, itemKeys)
    sw.mark('place_ids')
    for (const section of feed.sections) {
      for (const item of section.items) {
        const placeId = ids.get(item.key)
        if (placeId) item.placeId = placeId
      }
    }
    for (const section of sns.sections) {
      for (const item of section.items) {
        const placeId = ids.get(item.key)
        if (placeId) item.placeId = placeId
      }
    }

    // 추천 장소 수는 페이지 크기와 무관한 '근거가 있는 활성 장소' 전체 수다.
    const placeKeys = new Set(places.map(place => place.place_key))
    const recommendedCount = new Set(currentEvidence.filter(row => placeKeys.has(row.place_key)).map(row => row.place_key)).size
    return noStore({
      ...feed,
      catalogCount: countResult.count ?? feed.catalogCount,
      recommendedCount,
      lastRun: runResult.data ?? null,
      sns,
      snsSources,
      instagram,
    }, 200, sw.header())
  } catch (error) {
    console.error('discovery route failed', error instanceof Error ? error.message : error)
    return noStore({ error: 'discovery_unavailable' }, 503)
  }
}

/** 이미 찾아 둔 Google place_id 를 한 번에(배치 병렬) 읽는다. 실패한 배치는 건너뛴다(카드 클릭 때 다시 찾음). */
async function placeIdsOf(supabase: Awaited<ReturnType<typeof createClient>>, keys: readonly string[]): Promise<Map<string, string>> {
  const results = await Promise.all(chunks(keys, 200).map(batch => supabase.from('curated_place_ids').select('spot_key,place_id').in('spot_key', batch)))
  const ids = new Map<string, string>()
  for (const result of results) for (const row of result.data ?? []) ids.set(row.spot_key, row.place_id)
  return ids
}
