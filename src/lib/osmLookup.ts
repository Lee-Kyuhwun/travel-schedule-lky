/**
 * @file osmLookup.ts — 지도 클릭 POI를 OpenStreetMap 원본 ID로 확인하는 순수 규칙
 *
 * 역할: Overpass 단일 요소 응답을 `MapPoi` 로 바꾸고, 후보가 여러 개면 자동 선택하지
 *       않도록 `found`/`ambiguous` 를 가른다. 주소·영업시간·웹사이트·전화는 태그에
 *       있을 때만 옮긴다(추정 금지).
 * 의존성: `discoveryOsm.ts` 의 OSM 태그 정규화 함수, `poi.ts` 모델.
 * 원칙: 지도 클릭의 OSM type+id 가 정확히 일치하면 그 요소만 신뢰한다. 이름+거리만
 *       가까운 여러 점포는 같은 건물의 다른 매장일 수 있으므로 후보로 남긴다.
 */

import {
  canonicalCuisine,
  cleanOpeningHours,
  cleanPhone,
  cleanWebsite,
  cuisineLabel,
  formatOsmAddress,
  isExplicitlyClosed,
} from '../discoveryOsm.ts'
import { osmPoiKey, type MapPoi, type OsmType } from '../poi.ts'

export type OsmLookupInput = {
  osmType: OsmType
  osmId?: number
  name?: string
  lat: number
  lng: number
  native?: string
  kind?: string
  tag?: string
  address?: string
  website?: string
  openingHours?: string
  phone?: string
}

export type OsmLookupResult = {
  poi?: MapPoi
  candidates: MapPoi[]
}

type OsmElement = {
  type?: unknown
  id?: unknown
  lat?: unknown
  lon?: unknown
  center?: { lat?: unknown; lon?: unknown } | null
  tags?: Record<string, unknown> | null
}

const isOsmType = (value: unknown): value is OsmType =>
  value === 'node' || value === 'way' || value === 'relation'

const finite = (value: unknown, min: number, max: number) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return undefined
  return value
}

/** Overpass 태그는 string 외 값이 섞일 수 있어 string 만 남긴다. */
function tagsOf(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof value === 'string' && value.trim() && key.length <= 80 && value.length <= 500) out[key] = value.trim()
  }
  return out
}

function categoryOf(tags: Record<string, string>): { kind: string; tag: string; cuisine?: string } {
  const amenity = tags.amenity
  const shop = tags.shop
  const tourism = tags.tourism
  const leisure = tags.leisure
  const cuisineRaw = tags.cuisine?.split(';')[0]?.trim() ?? null
  const cuisine = canonicalCuisine(cuisineRaw) ?? undefined
  const cuisineKo = cuisineLabel(cuisine ?? null)

  if (amenity === 'restaurant' || amenity === 'fast_food') {
    return { kind: 'food', tag: cuisineKo || (amenity === 'fast_food' ? '패스트푸드' : '음식점'), ...(cuisine ? { cuisine } : {}) }
  }
  if (amenity === 'cafe') return { kind: 'cafe', tag: cuisineKo || '카페', ...(cuisine ? { cuisine } : {}) }
  if (amenity === 'bar' || amenity === 'pub' || amenity === 'biergarten') {
    return { kind: 'bar', tag: cuisineKo || '술집', ...(cuisine ? { cuisine } : {}) }
  }
  if (amenity === 'bakery' || shop === 'bakery') return { kind: 'bakery', tag: cuisineKo || '빵집', ...(cuisine ? { cuisine } : {}) }
  if (shop === 'mall' || shop === 'department_store') return { kind: 'shopping', tag: shop === 'mall' ? '쇼핑몰' : '백화점' }
  if (shop === 'supermarket' || shop === 'convenience' || shop === 'grocery') return { kind: 'supermarket', tag: '마트' }
  if (shop) return { kind: 'shopping', tag: shop === 'clothes' ? '옷가게' : '상점' }
  if (tourism === 'museum') return { kind: 'sight', tag: '박물관' }
  if (tourism === 'gallery') return { kind: 'sight', tag: '미술관' }
  if (tourism === 'viewpoint') return { kind: 'sight', tag: '전망대' }
  if (tourism === 'attraction' || tourism === 'zoo' || tourism === 'theme_park') return { kind: 'sight', tag: '관광지' }
  if (tourism === 'hotel' || tourism === 'hostel' || tourism === 'guest_house') return { kind: 'lodging', tag: '숙소' }
  if (leisure === 'park' || leisure === 'garden') return { kind: 'sight', tag: '공원' }
  if (tags.historic) return { kind: 'sight', tag: '유적' }
  if (tags.aeroway === 'aerodrome') return { kind: 'airport', tag: '공항' }
  return { kind: '', tag: '' }
}

/** 한 Overpass 요소를 표시 가능한 MapPoi 로 바꾼다. 이름·좌표가 없으면 null. */
export function osmElementToPoi(element: OsmElement, fallback?: { lat: number; lng: number }): MapPoi | null {
  const osmType = isOsmType(element.type) ? element.type : undefined
  const osmId = finite(element.id, 1, Number.MAX_SAFE_INTEGER)
  if (!osmType || !osmId || !Number.isSafeInteger(osmId)) return null
  const tags = tagsOf(element.tags)
  if (isExplicitlyClosed(tags)) return null
  const lat = finite(element.lat, -90, 90)
    ?? finite(element.center?.lat, -90, 90)
    ?? finite(fallback?.lat, -90, 90)
  const lng = finite(element.lon, -180, 180)
    ?? finite(element.center?.lon, -180, 180)
    ?? finite(fallback?.lng, -180, 180)
  if (lat === undefined || lng === undefined) return null

  const name = tags['name:ko'] || tags['name:ja'] || tags.name || tags['name:en']
  if (!name) return null
  const native = tags['name:ja'] || (tags.name && /[\u3040-\u30ff\u3400-\u9fff]/u.test(tags.name) ? tags.name : undefined)
  const category = categoryOf(tags)
  const area = tags['addr:suburb'] || tags['addr:quarter'] || tags['addr:district'] || tags['addr:city'] || tags['addr:province'] || ''
  const address = formatOsmAddress(tags)
  const openingHours = cleanOpeningHours(tags.opening_hours)
  const website = cleanWebsite(tags.website || tags['contact:website'] || tags.url) ?? undefined
  const phone = cleanPhone(tags.phone || tags['contact:phone']) ?? undefined
  const sourceUrl = `https://www.openstreetmap.org/${osmType}/${osmId}`

  return {
    key: osmPoiKey(osmType, osmId),
    name,
    ...(native && native !== name ? { native } : {}),
    area,
    kind: category.kind,
    tag: category.tag,
    ...(category.cuisine ? { cuisine: category.cuisine } : {}),
    ...(tags.price_range ? { price: tags.price_range } : {}),
    intro: category.tag ? `OpenStreetMap에 등록된 ${category.tag}.` : 'OpenStreetMap에서 확인한 장소.',
    lat,
    lng,
    sourceLabel: 'OpenStreetMap',
    sourceUrl,
    osmType,
    osmId,
    ...(address ? { address } : {}),
    ...(openingHours ? { openingHours } : {}),
    ...(website ? { website } : {}),
    ...(phone ? { phone } : {}),
  }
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

/**
 * Overpass 응답을 클릭한 장소와 후보로 나눈다.
 * - known osm type/id 와 정확히 일치하는 요소만 `poi` 로 확정한다.
 * - ID 가 없거나 응답에 없으면, 이름이 정확히 같은 단일 요소이고 60m 이내일 때만 확정한다.
 * - 같은 이름의 서로 다른 점포가 둘 이상이면 후보로 남긴다(동일 건물 매장 보존).
 */
export function parseOsmLookup(
  payload: unknown,
  fallback: { lat: number; lng: number },
  known?: { osmType: OsmType; osmId?: number; name?: string },
): OsmLookupResult {
  const elements = payload && typeof payload === 'object' && Array.isArray((payload as { elements?: unknown }).elements)
    ? (payload as { elements: OsmElement[] }).elements
    : []
  const seen = new Set<string>()
  const all: MapPoi[] = []
  for (const element of elements) {
    const poi = osmElementToPoi(element, fallback)
    if (!poi || seen.has(poi.key)) continue
    // 클릭 지점에서 너무 먼 결과는 다른 장소일 수 있으므로 후보에서도 제외한다.
    if (meters(fallback, poi) > 100) continue
    seen.add(poi.key)
    all.push(poi)
  }

  if (known?.osmId) {
    const exact = all.find(p => p.osmType === known.osmType && p.osmId === known.osmId)
    if (exact) return { poi: exact, candidates: [] }
  }

  const sameName = all.filter(p => fallback && normName(p.name) === normName(known?.name ?? ''))
  const nearExact = sameName.length === 1 ? sameName[0] : undefined
  if (nearExact && meters(fallback, nearExact) <= 60) return { poi: nearExact, candidates: [] }
  if (all.length === 1) {
    const only = all[0]
    if (meters(fallback, only) <= 60) return { poi: only, candidates: [] }
  }

  return {
    candidates: all
      .slice()
      .sort((a, b) => meters(fallback, a) - meters(fallback, b) || a.name.localeCompare(b.name))
      .slice(0, 8),
  }
}

/** OSM type+id 로 정확히 한 요소를 묻는 Overpass QL. */
export function overpassElementQuery(type: OsmType, id: number): string {
  return `[out:json][timeout:8];${type}(${id});out center tags;`
}

/** 클릭 지점 주변의 이름 있는 장소를 묻는 Overpass QL. 후보 선택용. */
export function overpassNearbyQuery(lat: number, lng: number, radius = 60): string {
  return `[out:json][timeout:8];nwr(around:${Math.max(10, Math.min(120, Math.round(radius)))},${lat},${lng})[name];out center tags;`
}
