/**
 * @file placeSnapshotCache.ts — 사용자 장소 스냅샷 L1/L2 조회와 저장
 *
 * 역할: 로그인 사용자의 `place_snapshots` 를 한 번에 읽어 메모리에 두고, 화면은 Google 호출 없이
 *       저장 일정의 이름·좌표·주소를 얻는다. 새로 확보한 OSM/추천/사용자 값은 RPC 로 남긴다.
 * 의존성: `supabase/client.ts`, `placeSnapshot.ts`(순수 검증), `placeHydration.ts`(PlaceSeed).
 * 데이터 흐름: 앱 시작 → loadPlaceSnapshots() 1회 SELECT → snapshotOf() 동기 조회
 *           → savePlaceSnapshots() → RPC → L1 갱신 → usePlaceSnapshots 구독 화면 재렌더.
 * Java 대응: 사용자별 캐시 저장소 + 변경 알림. Google 응답 캐시와 달리 만료가 없다.
 */

import { useSyncExternalStore } from 'react'
import { getSupabase } from './supabase/client.ts'
import { mergeSnapshotSeed, snapshotFromRow, snapshotHasCoord, type PlaceSnapshot, type SnapshotSource, type SnapshotWrite } from './placeSnapshot.ts'
import type { PlaceSeed } from './placeHydration.ts'

const memory = new Map<string, PlaceSnapshot>()
const listeners = new Set<() => void>()
let version = 0
let loading: Promise<void> | null = null
let loaded = false

function emit() {
  version += 1
  listeners.forEach(fn => fn())
}

/** 렌더 중 동기 조회. 없으면 undefined. */
export function snapshotOf(id: string): PlaceSnapshot | undefined {
  return memory.get(id)
}

/** 전체 스냅샷을 한 번만 읽는다. 실패하면 다음 호출에서 다시 시도한다. */
export function loadPlaceSnapshots(): Promise<void> {
  if (loaded) return Promise.resolve()
  if (loading) return loading
  loading = (async () => {
    try {
      // 새로 추가한 장소도 자체 카탈로그(OSM·편집 추천) 이름·좌표로 스냅샷을 채운다. Google 호출 없음.
      // 마이그레이션 전이거나 실패해도 기존 스냅샷 읽기는 계속한다.
      await getSupabase().rpc('fill_place_snapshots_from_catalog').then(() => {}, () => {})
      const { data, error } = await getSupabase()
        .from('place_snapshots')
        .select('name,address,lat,lng,category,source,places!inner(id,provider,provider_place_id)')
      if (error) throw error
      for (const raw of data ?? []) {
        const row = raw as typeof raw & { places?: { id?: unknown; provider?: unknown; provider_place_id?: unknown } }
        const s = snapshotFromRow(row, row.places ?? {})
        if (s) memory.set(s.id, s)
      }
      loaded = true
      emit()
    } catch {
      // 마이그레이션 전·오프라인: 빈 스냅샷으로 계속 동작하고 다음 진입에서 다시 읽는다.
    } finally {
      loading = null
    }
  })()
  return loading
}

/** 스냅샷 로딩이 끝났는지. 좌표 없음 안내를 너무 일찍 띄우지 않을 때 쓴다. */
export const snapshotsReady = () => loaded

/** 저장된 값을 L1 에 먼저 반영한다. RPC 실패와 무관하게 이번 화면은 유지된다. */
export function rememberLocalSnapshot(s: PlaceSnapshot): void {
  const prev = memory.get(s.id)
  memory.set(s.id, {
    ...prev,
    ...s,
    name: s.name ?? prev?.name,
    address: s.address ?? prev?.address,
    lat: s.lat ?? prev?.lat,
    lng: s.lng ?? prev?.lng,
    cat: s.cat ?? prev?.cat,
  })
  emit()
}

/** RPC 로 스냅샷을 저장한다. 100개 단위로 나눠 한 번의 호출 크기를 제한한다. */
export async function savePlaceSnapshots(items: readonly SnapshotWrite[]): Promise<number> {
  if (!items.length) return 0
  const unique = [...new Map(items.map(i => [i.id, i])).values()]
  let saved = 0
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100)
    try {
      // 방금 일정·보관함에 넣은 장소는 저장(save_trip)보다 먼저 올 수 있다. Place ID 행을 먼저 만들어
      // RPC 가 장소를 못 찾고 건너뛰지 않게 한다 (Place ID 만 저장, 이미 있으면 무시).
      const ref = chunk.filter(s => !s.id.startsWith('custom:')).map(s => ({ provider: 'google', provider_place_id: s.id }))
      if (ref.length) await getSupabase().from('places').upsert(ref, { onConflict: 'provider,provider_place_id', ignoreDuplicates: true })
      const { data, error } = await getSupabase().rpc('save_place_snapshots', {
        p_items: chunk.map(s => ({
          placeId: s.id,
          ...(s.name ? { name: s.name } : {}),
          ...(s.address ? { address: s.address } : {}),
          ...(s.lat !== undefined && s.lng !== undefined ? { lat: s.lat, lng: s.lng } : {}),
          ...(s.cat ? { category: s.cat } : {}),
          source: s.source,
        })),
      })
      if (error) throw error
      saved += typeof data === 'number' ? data : chunk.length
      chunk.forEach(rememberLocalSnapshot)
    } catch {
      // 저장 실패는 화면을 막지 않는다. 값은 L1 에 남아 이번 세션 동안 보인다.
    }
  }
  return saved
}

/**
 * 좌표를 확보하지 못해도 일정에 쓸 수 있는 사용자 장소를 만든다.
 * RPC 가 places 행과 user 스냅샷을 함께 만들고, 여기서는 L1 에 즉시 반영한다.
 */
export async function createCustomPlace(input: {
  name: string; address?: string; category?: PlaceSnapshot['cat']; lat?: number; lng?: number
}): Promise<string> {
  const name = input.name.trim()
  if (!name) throw new Error('장소 이름을 입력해 주세요.')
  if ((input.lat === undefined) !== (input.lng === undefined)) throw new Error('위도와 경도를 함께 입력해 주세요.')
  const { data, error } = await getSupabase().rpc('create_custom_place', {
    p: {
      name,
      ...(input.address?.trim() ? { address: input.address.trim() } : {}),
      ...(input.category ? { category: input.category } : {}),
      ...(input.lat !== undefined && input.lng !== undefined ? { lat: input.lat, lng: input.lng } : {}),
    },
  })
  if (error) throw error
  const row = data as { placeId?: unknown } | null
  const placeId = typeof row?.placeId === 'string' ? row.placeId : ''
  if (!placeId.startsWith('custom:')) throw new Error('장소를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
  rememberLocalSnapshot({
    id: placeId,
    name,
    ...(input.address?.trim() ? { address: input.address.trim() } : {}),
    ...(input.lat !== undefined && input.lng !== undefined ? { lat: input.lat, lng: input.lng } : {}),
    ...(input.category ? { cat: input.category } : {}),
    source: 'user',
  })
  return placeId
}

/** 자체 추천·직접 입력에서 확보한 좌표를 스냅샷으로 승격한다. Google 값은 넘기지 않는다. */
const captured = new Set<string>()
export async function capturePlaceSeeds(seeds: readonly (PlaceSeed & { source: SnapshotSource })[]): Promise<void> {
  const items: SnapshotWrite[] = []
  for (const s of seeds) {
    const prev = snapshotOf(s.id)
    // 좌표·이름이 이미 다 있으면 다시 쓰지 않는다. 빠진 칸만 자체 추천·OSM 값으로 채운다.
    // 기존 이름·주소·카테고리는 유지한다. 같은 세션에서 같은 장소를 반복 저장하지 않는다.
    if (snapshotHasCoord(prev) && (prev.name || !s.name)) continue
    if (captured.has(s.id)) continue
    captured.add(s.id)
    items.push(mergeSnapshotSeed(prev, s))
  }
  await savePlaceSnapshots(items)
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** 스냅샷 변경을 구독한다. 반환값은 재계산 트리거로만 쓴다. */
export function usePlaceSnapshots(): number {
  return useSyncExternalStore(subscribe, () => version, () => 0)
}

/** 오프라인 캐시에 저장할 현재 스냅샷 목록. Google 응답은 들어 있지 않다. */
export function allSnapshots(): PlaceSnapshot[] {
  return [...memory.values()]
}

/** IndexedDB 등에서 읽은 스냅샷을 L1 에 채운다. 구독 중인 화면도 다시 그린다. */
export function hydrateSnapshots(list: readonly PlaceSnapshot[]): void {
  for (const s of list) if (s?.id) memory.set(s.id, s)
  if (list.length) { loaded = true; emit() }
}

/** 재연결 시 서버에서 다시 읽을 수 있게 L1 만 비운다(구독자는 유지). */
export function resetPlaceSnapshots(): void {
  memory.clear()
  loaded = false
  loading = null
  emit()
}

/** 테스트에서 L1 상태를 초기화한다. */
export function clearPlaceSnapshotMemory(): void {
  memory.clear()
  loaded = false
  loading = null
  version = 0
  listeners.clear()
}