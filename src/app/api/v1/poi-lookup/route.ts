/**
 * @file api/v1/poi-lookup/route.ts — DB에 없는 지도 POI도 확인하는 서버 경로
 *
 * 흐름: 지도 벡터 POI 클릭 → OSM type+id 로 우리 DB 조회 → 없으면 Overpass(무료)
 *       단일 요소/주변 후보 조회 → 상세 카드용 MapPoi 반환. Google Places 호출 0회.
 * 원칙:
 *  - DB에 정확한 osm_type+osm_id 가 있으면 그 행을 쓴다.
 *  - 없으면 클릭한 OSM ID의 요소만 확정한다. 여러 후보면 자동 등록하지 않고 목록을 준다.
 *  - Overpass 장애·한도 초과 시 클릭 시 확보한 이름·좌표로 manual 폴백을 준다.
 *  - 응답에는 확인된 주소·영업시간·웹사이트·전화만 담는다.
 */

import { NextResponse } from 'next/server'
import { createClient } from '../../../../lib/supabase/server'
import { toMapPoi, vectorPoiToMapPoi, type MapPoi } from '../../../../poi'
import {
  overpassElementQuery,
  overpassNearbyQuery,
  parseOsmLookup,
  type OsmLookupInput,
} from '../../../../lib/osmLookup'

const OVERPASS_ENDPOINT = process.env.OVERPASS_ENDPOINT?.trim() || 'https://overpass-api.de/api/interpreter'
const CACHE_MS = 120_000
const MAX_CACHE = 200

type Cached = { at: number; value: PoiLookupPayload }
type PoiLookupPayload = {
  status: 'found' | 'ambiguous' | 'manual'
  poi?: MapPoi
  candidates: MapPoi[]
  origin: 'catalog' | 'osm' | 'vector' | 'manual'
  note?: string
}

const cache = new Map<string, Cached>()
const RATE_WINDOW_MS = 60_000
const RATE_MAX = 30
const hits = new Map<string, { at: number; count: number }>()

/** 서버 인스턴스별 간단한 사용자 rate limit. Overpass 연쇄 호출을 막는다. */
function rateLimited(userId: string): boolean {
  const now = Date.now()
  const current = hits.get(userId)
  if (!current || now - current.at >= RATE_WINDOW_MS) {
    hits.set(userId, { at: now, count: 1 })
    if (hits.size > 500) {
      for (const [key, value] of hits) if (now - value.at >= RATE_WINDOW_MS) hits.delete(key)
    }
    return false
  }
  if (current.count >= RATE_MAX) return true
  current.count += 1
  return false
}

const noStore = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, max-age=30' } })

const text = (value: string | null, max: number) => {
  const s = value?.trim()
  return s && s.length <= max ? s : undefined
}

const finite = (value: string | null, min: number, max: number) => {
  if (value === null || value.trim() === '') return undefined
  const n = Number(value)
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined
}

const normName = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s\-_.·・]/g, '')

function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6_371_000
  const dLat = (b.lat - a.lat) * Math.PI / 180
  const dLng = (b.lng - a.lng) * Math.PI / 180
  const lat1 = a.lat * Math.PI / 180
  const lat2 = b.lat * Math.PI / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** 기존 DB 행을 MapPoi 로 바꾼다. nearby RPC 결과의 컬럼 이름을 그대로 받는다. */
function dbRowToPoi(row: Record<string, unknown>): MapPoi | null {
  return toMapPoi({
    key: row.place_key,
    name: row.name_ko,
    native: row.name_ja,
    area: row.area,
    kind: row.kind,
    tag: row.tag,
    cuisine: row.cuisine,
    price: row.price_range,
    intro: row.intro,
    lat: row.lat,
    lng: row.lng,
    sourceLabel: row.source_label,
    sourceUrl: row.source_url,
    osmType: row.osm_type,
    osmId: row.osm_id,
    placeId: row.place_id,
    address: row.address,
    openingHours: row.opening_hours,
    website: row.website,
    phone: row.phone,
  })
}

async function findInCatalog(
  supabase: Awaited<ReturnType<typeof createClient>>,
  input: OsmLookupInput,
): Promise<{ poi: MapPoi; placeId?: string } | null> {
  const pad = 0.002
  const { data, error } = await supabase.rpc('nearby_discovery_places', {
    p_north: input.lat + pad,
    p_south: input.lat - pad,
    p_east: input.lng + pad,
    p_west: input.lng - pad,
    p_limit: 300,
  })
  if (error || !Array.isArray(data)) return null
  const rows = data.flatMap(row => {
    const poi = dbRowToPoi(row as Record<string, unknown>)
    return poi ? [poi] : []
  })
  const exact = input.osmId
    ? rows.find(p => p.osmType === input.osmType && p.osmId === input.osmId)
    : undefined
  const byName = !exact
    ? rows.filter(p => normName(p.name) === normName(input.name ?? '') && meters(input, p) <= 80)
    : []
  const picked = exact ?? (byName.length === 1 ? byName[0] : undefined)
  return picked ? { poi: picked } : null
}

async function overpass(query: string): Promise<unknown | null> {
  try {
    const res = await fetch(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': 'PINLOG/1.0 (map POI lookup; contact: app owner)',
      },
      body: new URLSearchParams({ data: query }).toString(),
      signal: AbortSignal.timeout(7_000),
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

function fallbackPoi(input: OsmLookupInput): MapPoi | null {
  return vectorPoiToMapPoi({
    osmType: input.osmType,
    ...(input.osmId ? { osmId: input.osmId } : {}),
    name: input.name ?? '',
    native: input.native,
    lat: input.lat,
    lng: input.lng,
    kind: input.kind,
    tag: input.tag,
    address: input.address,
    website: input.website,
    openingHours: input.openingHours,
    phone: input.phone,
  })
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams
  const osmType = params.get('osmType')
  const osmId = finite(params.get('osmId'), 1, Number.MAX_SAFE_INTEGER)
  const lat = finite(params.get('lat'), -90, 90)
  const lng = finite(params.get('lng'), -180, 180)
  const name = text(params.get('name'), 120)
  if (
    (osmType !== 'node' && osmType !== 'way' && osmType !== 'relation') ||
    lat === undefined || lng === undefined || !name ||
    (osmId !== undefined && !Number.isSafeInteger(osmId))
  ) {
    return noStore({ error: 'bad_request', message: '지도 장소 좌표를 확인해 주세요.' }, 400)
  }

  const input: OsmLookupInput = {
    osmType,
    osmId,
    name,
    lat,
    lng,
    native: text(params.get('native'), 120),
    kind: text(params.get('kind'), 20),
    tag: text(params.get('tag'), 60),
    address: text(params.get('address'), 240),
    website: text(params.get('website'), 500),
    openingHours: text(params.get('openingHours'), 300),
    phone: text(params.get('phone'), 60),
  }
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return noStore({ error: 'unauthorized' }, 401)
    if (rateLimited(user.id)) {
      return noStore({ error: 'rate_limited', message: '장소 조회 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.' }, 429)
    }

    // 인증 확인 뒤에 캐시를 읽는다. 캐시 히트가 비로그인 요청에 새지 않게 한다.
    const cacheKey = `${osmType}:${osmId ?? 'none'}:${lat.toFixed(5)}:${lng.toFixed(5)}:${name}`
    const hit = cache.get(cacheKey)
    if (hit && Date.now() - hit.at < CACHE_MS) return noStore(hit.value)

    const finish = (value: PoiLookupPayload) => {
      cache.set(cacheKey, { at: Date.now(), value })
      if (cache.size > MAX_CACHE) {
        const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, cache.size - MAX_CACHE)
        for (const [k] of oldest) cache.delete(k)
      }
      return noStore(value)
    }

    const catalog = await findInCatalog(supabase, input)
    if (catalog) {
      return finish({ status: 'found', poi: catalog.poi, candidates: [], origin: 'catalog' })
    }

    // 정확한 OSM ID 조회. 이 ID가 지도에서 클릭한 feature와 같으므로 오등록 위험이 낮다.
    if (osmId !== undefined) {
      const exactPayload = await overpass(overpassElementQuery(osmType, osmId))
      if (exactPayload) {
        const exact = parseOsmLookup(exactPayload, input, { osmType, osmId, name })
        if (exact.poi) return finish({ status: 'found', poi: exact.poi, candidates: [], origin: 'osm' })
      }
    }

    // ID 조회가 실패했거나 이름만 있는 경우: 주변 후보를 받아 사용자에게 고르게 한다.
    const nearbyPayload = await overpass(overpassNearbyQuery(lat, lng, 60))
    if (nearbyPayload) {
      const nearby = parseOsmLookup(nearbyPayload, input, osmId ? { osmType, osmId, name } : undefined)
      if (nearby.poi) return finish({ status: 'found', poi: nearby.poi, candidates: [], origin: 'osm' })
      if (nearby.candidates.length > 1) {
        return finish({
          status: 'ambiguous',
          candidates: nearby.candidates,
          origin: 'osm',
          note: '이 근처에 이름이 비슷한 장소가 여러 개예요. 맞는 장소를 골라 주세요.',
        })
      }
    }

    // 무료 조회가 모두 실패해도 클릭한 이름·좌표로 일정 등록은 가능해야 한다.
    const fallback = fallbackPoi(input)
    if (!fallback) {
      return finish({ status: 'manual', candidates: [], origin: 'manual', note: '이름과 좌표를 직접 입력해 장소를 추가해 주세요.' })
    }
    return finish({
      status: 'manual',
      poi: fallback,
      candidates: [],
      origin: 'vector',
      note: 'OpenStreetMap 상세를 더 확인하지 못했어요. 지도에서 확보한 이름·좌표로 추가할 수 있어요.',
    })
  } catch (error) {
    console.error('poi lookup failed', error instanceof Error ? error.message : error)
    const fallback = fallbackPoi(input)
    return fallback
      ? noStore({ status: 'manual', poi: fallback, candidates: [], origin: 'vector', note: '장소 상세를 불러오지 못했어요. 확보한 이름·좌표로 추가할 수 있어요.' } satisfies PoiLookupPayload)
      : noStore({ error: 'lookup_unavailable' }, 503)
  }
}
