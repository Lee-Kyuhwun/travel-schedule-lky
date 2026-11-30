/**
 * @file mapPois.ts — 지도 POI 레이어의 브라우저 로더와 저장 보장
 *
 * 역할: 현재 지도 영역의 discovery_places POI 를 확대 수준에 맞는 개수로 읽고,
 *       사용자가 고른 POI 를 일정·보관함에 넣기 전에 `places` 행과 사용자 스냅샷을 보장한다.
 * 의존성: `/api/v1/nearby-pois`, `places.ts`(seedPlaces), `placeSnapshotCache`(스냅샷),
 *        `placeCoordCache`(30일 좌표 캐시), `poi.ts`(순수 변환), `poiDisplay.ts`(정책).
 * 원칙: Google Places 호출 0회. DB 카탈로그·OSM 좌표만 사용한다.
 */

import { getSupabase } from './supabase/client'
import { seedPlaces } from '../places'
import { rememberPlaceCoords } from './placeCoordCache'
import { rememberLocalSnapshot, savePlaceSnapshots } from './placeSnapshotCache'
import { poiPlaceInfo, toMapPoi, visiblePois, type MapPoi } from '../poi'
import { poiLimitForZoom } from '../poiDisplay'
import type { View } from '../logic'

/** 이 반경보다 넓게 보이면 POI 라벨이 지도 타일과 겹쳐 의미가 없으므로 조회하지 않는다. */
export const POI_MAX_RADIUS = 8000
const CACHE_MS = 60_000
const MAX_CACHE = 32

type CacheEntry = { at: number; items: MapPoi[] }
const cache = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<MapPoi[] | null>>()

const bboxKey = (v: View, limit: number) =>
  [
    v.bounds.north,
    v.bounds.south,
    v.bounds.east,
    v.bounds.west,
  ].map(n => n.toFixed(4)).join(',') + `,${limit}`

function remember(key: string, items: MapPoi[]) {
  cache.set(key, { at: Date.now(), items })
  // 지도를 오래 움직여도 메모리 캐시가 무한히 커지지 않게 가장 오래된 항목을 버린다.
  if (cache.size <= MAX_CACHE) return
  const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, cache.size - MAX_CACHE)
  for (const [k] of oldest) cache.delete(k)
}

/**
 * 현재 지도 영역의 POI 를 확대 수준별 상한으로 읽는다. 같은 영역은 60초 캐시하고,
 * 동시 요청은 하나로 합친다. 실패하면 null 을 돌려주며 호출자는 기존 레이어를 유지한다.
 */
export function loadNearbyPois(v: View): Promise<MapPoi[] | null> {
  if (v.radius > POI_MAX_RADIUS) return Promise.resolve([])
  const limit = poiLimitForZoom(v.zoom)
  // 저배율에서는 타일 라벨과 겹치므로 조회 자체를 하지 않는다.
  if (!limit) return Promise.resolve([])
  const key = bboxKey(v, limit)
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) return Promise.resolve(hit.items)
  const running = inflight.get(key)
  if (running) return running

  const qs = new URLSearchParams({
    north: String(v.bounds.north),
    south: String(v.bounds.south),
    east: String(v.bounds.east),
    west: String(v.bounds.west),
    limit: String(limit),
  })
  const job = (async (): Promise<MapPoi[] | null> => {
    try {
      const res = await fetch(`/api/v1/nearby-pois?${qs}`, { credentials: 'same-origin' })
      if (!res.ok) return null
      const body = await res.json() as { items?: unknown }
      if (!Array.isArray(body.items)) return null
      const items = visiblePois(body.items.flatMap(item => {
        const poi = toMapPoi(item)
        return poi ? [poi] : []
      }), limit)
      remember(key, items)
      return items
    } catch {
      return null
    } finally {
      inflight.delete(key)
    }
  })()
  inflight.set(key, job)
  return job
}

/** 테스트·로그아웃 시 캐시를 비운다. */
export function clearMapPoiCache(): void {
  cache.clear()
  inflight.clear()
}

/** posts/DB FK 가 요구하는 places 행을 먼저 보장한다. 이미 있으면 23505 를 무시한다. */
async function ensurePlaceRow(id: string): Promise<void> {
  const { error } = await getSupabase()
    .from('places')
    .insert({ provider: 'google', provider_place_id: id })
  if (error && error.code !== '23505') throw new Error(error.message)
}

/**
 * 지도 POI 를 일정·보관함에서 쓸 수 있게 준비한다.
 * 1) 메모리 장소 캐시에 이름·좌표를 넣어 마커가 즉시 보이게 한다.
 * 2) places 행을 보장한다(save_trip/save_library 의 FK).
 * 3) 사용자 스냅샷을 저장해 새로고침·다른 기기에서도 이름·좌표가 남게 한다.
 * Google API 는 부르지 않는다.
 */
export async function ensurePoiPlace(poi: MapPoi): Promise<string> {
  const info = poiPlaceInfo(poi)
  const seed = {
    id: info.id,
    name: info.name,
    address: info.address,
    lat: info.lat,
    lng: info.lng,
    country: 'JP',
    ...(info.cat ? { cat: info.cat } : {}),
  }
  seedPlaces([seed])
  rememberPlaceCoords([{ id: info.id, lat: info.lat, lng: info.lng }])
  rememberLocalSnapshot({
    id: info.id,
    name: info.name,
    address: info.address,
    lat: info.lat,
    lng: info.lng,
    ...(info.cat ? { cat: info.cat } : {}),
    source: 'osm',
  })
  await ensurePlaceRow(info.id)
  await savePlaceSnapshots([{
    id: info.id,
    name: info.name,
    address: info.address,
    lat: info.lat,
    lng: info.lng,
    ...(info.cat ? { cat: info.cat } : {}),
    source: 'osm',
  }])
  return info.id
}
