/**
 * @file poiLookup.ts — 지도 기본 POI 클릭의 조회 응답 계약과 브라우저 요청
 *
 * 흐름: 지도 벡터 POI 클릭 → /api/v1/poi-lookup → 기존 DB → Overpass(무료) →
 *       확인된 장소 또는 후보 목록. Google Places 호출은 없다.
 * 원칙: 후보가 여러 개면 자동 등록하지 않고 사용자가 고르게 한다. 조회가 실패해도
 *       클릭 시 확보한 이름·좌표로 직접 등록할 수 있도록 vectorFallback 을 함께 준다.
 */

import { osmPoiKey, toMapPoi, type MapPoi, type VectorPoi } from '../poi'

export type PoiLookupOrigin = 'catalog' | 'osm' | 'vector' | 'manual'

export type PoiLookupResult = {
  /** found: 상세 카드에 바로 쓸 수 있음. ambiguous: 후보 선택 필요. manual: 이름·좌표만. */
  status: 'found' | 'ambiguous' | 'manual'
  /** found/manual 일 때 상세 카드에 넘길 장소. */
  poi?: MapPoi
  /** ambiguous 일 때 서로 다른 후보. 좌표만으로 합치지 않는다. */
  candidates: MapPoi[]
  origin: PoiLookupOrigin
  /** 사용자에게 보여줄 짧은 안내(실패·후보 이유). */
  note?: string
}

const text = (value: unknown, max: number) => {
  if (typeof value !== 'string') return undefined
  const s = value.trim()
  return s && s.length <= max ? s : undefined
}

/**
 * 벡터 POI 를 서버에 질의한다. 실패하면 클릭 시 확보한 이름·좌표로 manual 결과를
 * 돌려준다(네트워크 장애가 일정 추가를 막지 않게).
 */
export async function lookupVectorPoi(v: VectorPoi): Promise<PoiLookupResult> {
  const qs = new URLSearchParams({
    osmType: v.osmType,
    ...(v.osmId ? { osmId: String(v.osmId) } : {}),
    name: v.name,
    lat: String(v.lat),
    lng: String(v.lng),
    ...(v.native ? { native: v.native } : {}),
    ...(v.kind ? { kind: v.kind } : {}),
    ...(v.tag ? { tag: v.tag } : {}),
    ...(v.address ? { address: v.address } : {}),
    ...(v.website ? { website: v.website } : {}),
    ...(v.openingHours ? { openingHours: v.openingHours } : {}),
    ...(v.phone ? { phone: v.phone } : {}),
  })
  try {
    const res = await fetch(`/api/v1/poi-lookup?${qs}`, {
      credentials: 'same-origin',
      signal: AbortSignal.timeout(12_000),
    })
    if (!res.ok) throw new Error(`lookup ${res.status}`)
    const body = await res.json() as Record<string, unknown>
    const poi = body.poi ? toMapPoi(body.poi) : null
    const candidates = Array.isArray(body.candidates)
      ? body.candidates.flatMap(item => {
          const p = toMapPoi(item)
          return p ? [p] : []
        }).slice(0, 8)
      : []
    const status = body.status === 'found' || body.status === 'ambiguous' || body.status === 'manual'
      ? body.status
      : candidates.length ? 'ambiguous' : 'manual'
    const origin = body.origin === 'catalog' || body.origin === 'osm' || body.origin === 'vector'
      ? body.origin
      : 'manual'
    return {
      status,
      ...(poi ? { poi } : {}),
      candidates,
      origin,
      ...(text(body.note, 200) ? { note: text(body.note, 200)! } : {}),
    }
  } catch {
    const fallback = toMapPoi({
      // 서버 manual 폴백과 같은 OSM key를 써서 성공/실패 경로가 같은 장소를 중복 저장하지 않게 한다.
      key: v.osmId ? osmPoiKey(v.osmType, v.osmId) : `vector-${v.lat.toFixed(5)}-${v.lng.toFixed(5)}`,
      name: v.name,
      native: v.native,
      area: '',
      kind: v.kind ?? '',
      tag: v.tag ?? '',
      lat: v.lat,
      lng: v.lng,
      sourceLabel: 'OpenStreetMap',
      ...(v.osmId ? { sourceUrl: `https://www.openstreetmap.org/${v.osmType}/${v.osmId}` } : {}),
      osmType: v.osmType,
      ...(v.osmId ? { osmId: v.osmId } : {}),
      ...(v.address ? { address: v.address } : {}),
      ...(v.website ? { website: v.website } : {}),
      ...(v.openingHours ? { openingHours: v.openingHours } : {}),
      ...(v.phone ? { phone: v.phone } : {}),
    })
    return fallback
      ? { status: 'manual', poi: fallback, candidates: [], origin: 'vector', note: '장소 정보를 더 확인하지 못했어요. 확보한 이름·좌표로 일정에 추가할 수 있어요.' }
      : { status: 'manual', candidates: [], origin: 'manual', note: '장소 정보를 확인하지 못했어요. 이름과 좌표를 직접 입력해 주세요.' }
  }
}
