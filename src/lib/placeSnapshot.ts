/**
 * @file placeSnapshot.ts — 사용자 소유 장소 스냅샷의 순수 변환 규칙
 *
 * 역할: `place_snapshots` 행을 검증해 화면용 값으로 바꾸고, 저장 가능한 PlaceSeed 로 조립한다.
 * 저장 경계: OSM·Geoapify·자체 추천·사용자 입력만 허용한다. Google 이름·주소·좌표는 받지 않는다.
 * 의존성: `logic.ts` 타입과 `placeHydration.ts`의 PlaceSeed 뿐이다. DB·React·Google SDK 없이 테스트한다.
 */

import type { Cat } from '../logic.ts'
import type { PlaceSeed } from './placeHydration.ts'

/** 장기 저장이 허용된 출처. Google 은 DB CHECK 와 여기 모두에서 제외한다. */
export const SNAPSHOT_SOURCES = ['osm', 'geoapify', 'user', 'curated', 'import'] as const
export type SnapshotSource = (typeof SNAPSHOT_SOURCES)[number]

/** 사용자별로 보관하는 장소 값. 좌표가 없을 수 있다(위치 미확인). */
export type PlaceSnapshot = {
  id: string
  name?: string
  address?: string
  lat?: number
  lng?: number
  cat?: Cat
  source: SnapshotSource
}

/** DB 에 넣을 값. id 는 Google Place ID 또는 custom:<uuid>. */
export type SnapshotWrite = PlaceSnapshot

const CATS = new Set<Cat>(['restaurant', 'cafe', 'bar', 'bakery', 'shopping', 'sight', 'lodging', 'airport', 'supermarket'])

const text = (v: unknown, max: number) => {
  if (typeof v !== 'string') return undefined
  const s = v.trim()
  return s && s.length <= max ? s : undefined
}

const coord = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : undefined

/** 출처 문자열이 장기 저장 허용 목록인지 판별한다. */
export function isSnapshotSource(v: unknown): v is SnapshotSource {
  return typeof v === 'string' && (SNAPSHOT_SOURCES as readonly string[]).includes(v)
}

/**
 * PostgREST 행 하나를 스냅샷으로 바꾼다. 알 수 없는 출처·잘못된 좌표는 버린다.
 * id 는 조인한 places.provider_place_id 또는 custom:<places.id> 에서 만든다.
 */
export function snapshotFromRow(row: {
  name?: unknown; address?: unknown; lat?: unknown; lng?: unknown; category?: unknown; source?: unknown
}, place: { id?: unknown; provider?: unknown; provider_place_id?: unknown }): PlaceSnapshot | null {
  if (!isSnapshotSource(row.source)) return null
  const provider = place.provider
  const rawId = place.provider_place_id
  const id = provider === 'custom' && typeof place.id === 'string'
    ? `custom:${place.id}`
    : provider === 'google' && typeof rawId === 'string' && rawId
      ? rawId
      : null
  if (!id) return null
  const lat = coord(row.lat, -90, 90)
  const lng = coord(row.lng, -180, 180)
  // 한쪽 좌표만 있는 행은 DB CHECK 로 막혀 있지만, 오래된 데이터도 지도에 쓰지 않도록 방어한다.
  const both = lat !== undefined && lng !== undefined
  return {
    id,
    ...(text(row.name, 120) ? { name: text(row.name, 120)! } : {}),
    ...(text(row.address, 300) ? { address: text(row.address, 300)! } : {}),
    ...(both ? { lat, lng } : {}),
    ...(typeof row.category === 'string' && CATS.has(row.category as Cat) ? { cat: row.category as Cat } : {}),
    source: row.source,
  }
}

/** 스냅샷을 DB First 최소 카드 입력으로 바꾼다. 사용자 별칭이 있으면 이름을 덮어쓴다. */
export function snapshotSeed(s: PlaceSnapshot, alias?: string): PlaceSeed {
  const name = alias?.trim() || s.name
  return {
    id: s.id,
    ...(name ? { name } : {}),
    ...(s.address ? { address: s.address } : {}),
    ...(s.lat !== undefined && s.lng !== undefined ? { lat: s.lat, lng: s.lng } : {}),
    ...(s.cat ? { cat: s.cat } : {}),
  }
}

/** 좌표가 둘 다 있고 범위가 맞는지. 지도 핀을 그려도 되는지 판단한다. */
export function snapshotHasCoord(s: PlaceSnapshot | undefined): s is PlaceSnapshot & { lat: number; lng: number } {
  return !!s && s.lat !== undefined && s.lng !== undefined &&
    s.lat >= -90 && s.lat <= 90 && s.lng >= -180 && s.lng <= 180
}

/**
 * 기존 스냅샷에 빠진 좌표만 새 seed 로 보완한다. 기존 이름·주소·카테고리는 유지한다.
 * 이미 좌표가 있으면 새 seed 의 좌표를 쓰지 않아 사용자가 저장한 위치를 덮어쓰지 않는다.
 */
export function mergeSnapshotSeed(prev: PlaceSnapshot | undefined, next: PlaceSeed & { source: SnapshotSource }): SnapshotWrite {
  const lat = prev?.lat ?? next.lat
  const lng = prev?.lng ?? next.lng
  const name = prev?.name ?? next.name
  const address = prev?.address ?? next.address
  const cat = prev?.cat ?? next.cat
  return {
    id: next.id,
    ...(name ? { name } : {}),
    ...(address ? { address } : {}),
    ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
    ...(cat ? { cat } : {}),
    source: next.source,
  }
}
