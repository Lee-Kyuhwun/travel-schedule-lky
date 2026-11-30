/**
 * @file poi.ts — 지도 장소(POI) 카탈로그 항목을 기존 장소 카드 모델로 바꾸는 순수 규칙
 *
 * 역할: discovery_places 행(지도 API 응답)·OpenStreetMap 벡터 feature·Overpass 결과를
 *       `MapPoi` 로 좁히고, `PlaceInfo` 로 변환한다. DB·React·네트워크 의존성이 없어
 *       단위 테스트한다.
 * 원칙: OSM 원본 ID(`osm_type` + `osm_id`)를 먼저 쓴다. 이미 확인된 Google place_id 가
 *       있으면 그 ID 를 쓴다. 좌표가 가깝다는 이유만으로 서로 다른 가게를 합치지 않는다.
 *       확인되지 않은 평점·리뷰·사진·영업시간은 만들지 않는다.
 * Java 대응: Entity → ViewModel 매퍼 + 식별자 정책. 부작용 없는 static 메서드 모음.
 */

import { cuisineOf, type Cat, type PlaceInfo } from './logic.ts'

export type OsmType = 'node' | 'way' | 'relation'

/** 지도 API·벡터 타일·Overpass 가 돌려주는 장소 하나. 서버 응답을 그대로 믿지 않고 이 모양으로 좁힌다. */
export type MapPoi = {
  /** discovery_places.place_key 또는 OSM 원본 key. 예: osaka:osm-way-451572345 */
  key: string
  name: string
  native?: string
  /** 표시용 지역. 정형 주소가 있으면 `address` 를 우선한다. */
  area: string
  kind: string
  tag: string
  cuisine?: string
  price?: string
  intro?: string
  lat: number
  lng: number
  sourceLabel: string
  sourceUrl?: string
  osmType?: string
  osmId?: number
  /** curated_place_ids 에 이미 확인된 Google Place ID. 없으면 OSM 대체 ID 를 쓴다. */
  placeId?: string
  /** OSM addr:* 태그에서 확인된 주소. 없으면 넣지 않는다. */
  address?: string
  /** OSM opening_hours 원문. 확인된 경우에만 표시한다. */
  openingHours?: string
  /** OSM website/contact:website. https 로 정리된 값만. */
  website?: string
  /** OSM phone/contact:phone. */
  phone?: string
}

/** 벡터 지도 클릭으로 확보한 식별 정보. 지도 컴포넌트와 상세 조회가 함께 쓴다. */
export type VectorPoi = {
  osmType: OsmType
  osmId?: number
  name: string
  native?: string
  lat: number
  lng: number
  kind?: string
  tag?: string
  address?: string
  website?: string
  openingHours?: string
  phone?: string
  sourceUrl?: string
}

const CAT_BY_KIND: Record<string, Cat> = {
  food: 'restaurant',
  cafe: 'cafe',
  dessert: 'cafe',
  bar: 'bar',
  bakery: 'bakery',
  sight: 'sight',
  shopping: 'shopping',
  supermarket: 'supermarket',
  lodging: 'lodging',
  airport: 'airport',
}

/** OSM 원본 key 를 그대로 담은 대체 장소 ID. Google Place ID 가 아님이 접두어로 드러난다. */
export const poiFallbackId = (key: string) => `pinlog-poi:${key}`

/** 이 장소를 일정·보관함에서 가리킬 ID. 확인된 Google ID > OSM key 대체 ID 순서. */
export const poiPlaceId = (poi: Pick<MapPoi, 'key' | 'placeId'>) =>
  poi.placeId?.trim() || poiFallbackId(poi.key)

const OSM_SOURCE = /(?:^|:)osm-(node|way|relation)-(\d+)$/

/** OSM key 에서 원본 지도 링크를 만든다. API 가 source_url 을 주면 그 값을 우선한다. */
export function poiSourceUrl(poi: Pick<MapPoi, 'key' | 'sourceUrl'>): string | undefined {
  if (poi.sourceUrl?.startsWith('https://')) return poi.sourceUrl
  const match = OSM_SOURCE.exec(poi.key)
  return match ? `https://www.openstreetmap.org/${match[1]}/${match[2]}` : undefined
}

/** OSM 원본 ID 로 안정적인 key 를 만든다. 도시 접두어가 없는 지도 클릭용이다. */
export const osmPoiKey = (type: OsmType, id: number) => `osm-${type}-${id}`

/**
 * MapLibre/OpenMapTiles 의 feature id 를 OSM 타입·ID 로 푼다.
 *
 * OpenMapTiles 는 `<OSM id> * 10 + <type>` 을 쓴다(실제 OpenFreeMap 타일에서
 * way 451572345 → 4515723452 로 확인). type 은 1=node, 2=way, 3=relation 이며
 * 문서에 따라 relation=4 인 생성기도 있어 4도 relation 으로 받아들인다.
 * 숫자가 아니거나 너무 작으면 식별하지 않는다(잘못된 장소 자동 등록 금지).
 */
export function decodeOsmPoiFeatureId(raw: unknown): { osmType: OsmType; osmId: number } | null {
  if (raw === null || raw === undefined || raw === '') return null
  const value = typeof raw === 'number' ? raw : Number(raw)
  // 너무 작은 값은 실제 POI feature id 로 보기 어렵고, 잘못된 장소 자동 등록을 막는다.
  if (!Number.isSafeInteger(value) || value < 1_000) return null
  const suffix = value % 10
  const id = Math.floor(value / 10)
  if (!Number.isSafeInteger(id) || id < 1) return null
  if (suffix === 1) return { osmType: 'node', osmId: id }
  if (suffix === 2) return { osmType: 'way', osmId: id }
  if (suffix === 3 || suffix === 4) return { osmType: 'relation', osmId: id }
  return null
}

/** React state/DOM 이벤트에서 온 문자열을 정해진 길이로 좁힌다. */
export function poiText(value: unknown, max: number): string | undefined {
  if (typeof value !== 'string') return undefined
  const s = value.trim()
  return s && s.length <= max ? s : undefined
}

/** 유한한 숫자만 받아들인다. */
export function poiNumber(value: unknown, min: number, max: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) return undefined
  return value
}

/**
 * API 응답 행을 검증해 MapPoi 로 바꾼다. 잘못된 좌표·이름은 버리고,
 * 확인되지 않은 필드는 넣지 않는다. 클라이언트와 서버가 같은 검증을 쓴다.
 */
export function toMapPoi(raw: unknown): MapPoi | null {
  if (!raw || typeof raw !== 'object') return null
  const row = raw as Record<string, unknown>
  const key = poiText(row.key, 160)
  const name = poiText(row.name, 120)
  const lat = poiNumber(row.lat, -90, 90)
  const lng = poiNumber(row.lng, -180, 180)
  if (!key || !name || lat === undefined || lng === undefined) return null
  const osmId = poiNumber(row.osmId, 0, Number.MAX_SAFE_INTEGER)
  const osmType = poiText(row.osmType, 10)
  const sourceUrl = poiText(row.sourceUrl, 500)
  const address = poiText(row.address, 240)
  const openingHours = poiText(row.openingHours, 300)
  const website = poiText(row.website, 500)
  const phone = poiText(row.phone, 60)
  return {
    key,
    name,
    ...(poiText(row.native, 120) ? { native: poiText(row.native, 120)! } : {}),
    area: poiText(row.area, 80) ?? '',
    kind: poiText(row.kind, 20) ?? '',
    tag: poiText(row.tag, 60) ?? '',
    ...(poiText(row.cuisine, 60) ? { cuisine: poiText(row.cuisine, 60)! } : {}),
    ...(poiText(row.price, 40) ? { price: poiText(row.price, 40)! } : {}),
    ...(poiText(row.intro, 400) ? { intro: poiText(row.intro, 400)! } : {}),
    lat,
    lng,
    sourceLabel: poiText(row.sourceLabel, 80) ?? 'OpenStreetMap',
    ...(sourceUrl?.startsWith('https://') ? { sourceUrl } : {}),
    ...(osmType === 'node' || osmType === 'way' || osmType === 'relation' ? { osmType } : {}),
    ...(osmId !== undefined ? { osmId } : {}),
    ...(poiText(row.placeId, 220) ? { placeId: poiText(row.placeId, 220)! } : {}),
    ...(address ? { address } : {}),
    ...(openingHours ? { openingHours } : {}),
    ...(website?.startsWith('https://') ? { website } : {}),
    ...(phone ? { phone } : {}),
  }
}

/** 지도 벡터 feature 를 상세 카드용 MapPoi 로 바꾼다. 이름·좌표가 없거나 ID 규칙이 틀리면 null. */
export function vectorPoiToMapPoi(v: VectorPoi): MapPoi | null {
  const name = poiText(v.name, 120)
  const lat = poiNumber(v.lat, -90, 90)
  const lng = poiNumber(v.lng, -180, 180)
  if (!name || lat === undefined || lng === undefined) return null
  if (v.osmType !== 'node' && v.osmType !== 'way' && v.osmType !== 'relation') return null
  const id = Number.isSafeInteger(v.osmId) && (v.osmId ?? 0) > 0 ? v.osmId : undefined
  const key = id ? osmPoiKey(v.osmType, id) : `vector-${lat.toFixed(5)}-${lng.toFixed(5)}`
  const native = poiText(v.native, 120)
  return {
    key,
    name,
    ...(native && native !== name ? { native } : {}),
    area: '',
    kind: poiText(v.kind, 20) ?? '',
    tag: poiText(v.tag, 60) ?? '',
    lat,
    lng,
    sourceLabel: 'OpenStreetMap',
    ...(id ? { sourceUrl: v.sourceUrl?.startsWith('https://') ? v.sourceUrl : `https://www.openstreetmap.org/${v.osmType}/${id}` } : {}),
    osmType: v.osmType,
    ...(id ? { osmId: id } : {}),
    ...(poiText(v.address, 240) ? { address: poiText(v.address, 240)! } : {}),
    ...(poiText(v.openingHours, 300) ? { openingHours: poiText(v.openingHours, 300)! } : {}),
    ...(poiText(v.website, 500)?.startsWith('https://') ? { website: poiText(v.website, 500)! } : {}),
    ...(poiText(v.phone, 60) ? { phone: poiText(v.phone, 60)! } : {}),
  }
}

/**
 * 지도 POI 를 기존 `PlaceInfo` 로 바꾼다.
 * - `minimal`: 카탈로그 값만 있으므로 상세 카드가 Google 을 자동 호출하지 않는다.
 * - 주소는 OSM 정형 주소 > 지역명 순서. 둘 다 없으면 안내 문구만.
 * - 이름은 한국어 카탈로그 값이며, 원문은 `nativeName` 으로 넘겨 기존 카드가 함께 보여준다.
 */
export function poiPlaceInfo(poi: MapPoi): PlaceInfo {
  const cat = CAT_BY_KIND[poi.kind]
  const cuisine = cuisineOf([poi.cuisine ?? '', poi.tag].filter(Boolean))
  const native = poi.native?.trim()
  const sourceUrl = poiSourceUrl(poi)
  const address = poi.address?.trim() || (poi.area.trim() ? `${poi.area.trim()} 일대` : '주소 정보 없음')
  return {
    id: poiPlaceId(poi),
    name: poi.name,
    address,
    lat: poi.lat,
    lng: poi.lng,
    ...(cat ? { cat } : {}),
    ...(cuisine ? { cuisine } : {}),
    ...(poi.tag.trim() ? { cuisineLabel: poi.tag.trim() } : {}),
    source: 'google',
    country: 'JP',
    ...(poi.area.trim() ? { area: poi.area.trim() } : {}),
    minimal: true,
    ...(native && native !== poi.name ? { nativeName: native } : {}),
    ...(poi.intro?.trim() ? { intro: poi.intro.trim() } : {}),
    ...(poi.price?.trim() ? { priceLabel: poi.price.trim() } : {}),
    ...(sourceUrl ? { sourceLabel: poi.sourceLabel || 'OpenStreetMap', sourceUrl } : {}),
    ...(poi.openingHours?.trim() ? { openingHours: poi.openingHours.trim() } : {}),
    ...(poi.website?.startsWith('https://') ? { website: poi.website } : {}),
    ...(poi.phone?.trim() ? { phone: poi.phone.trim() } : {}),
  }
}

/** 화면에 그릴 POI 를 가까운 순서로 중복 없이 정리한다. 같은 key 는 한 번만. */
export function visiblePois(items: readonly MapPoi[], limit: number): MapPoi[] {
  const seen = new Set<string>()
  const out: MapPoi[] = []
  for (const item of items) {
    if (seen.has(item.key)) continue
    if (!Number.isFinite(item.lat) || !Number.isFinite(item.lng)) continue
    if (item.lat < -90 || item.lat > 90 || item.lng < -180 || item.lng > 180) continue
    seen.add(item.key)
    out.push(item)
    if (out.length >= limit) break
  }
  return out
}
