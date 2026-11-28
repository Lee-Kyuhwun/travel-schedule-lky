/**
 * @file placeCoordCache.ts — Google Places 좌표 전용 L2 캐시
 *
 * 역할: Google Places 응답에서 **허용된 필드인 place_id·lat·lng만** Supabase에 저장하고,
 *       메모리(L1) → Supabase(L2) 순서로 읽는다. 이름·주소·평점·리뷰·사진 URL·검색 결과는 저장하지 않는다.
 * 왜 전체 응답을 캐시하지 않는가: Google Maps Platform Service Specific Terms 15.3은 Places API의
 *       latitude/longitude만 최대 30일 캐시하도록 허용한다. place_id는 별도로 기간 제한 없이 저장할 수 있다.
 *       (https://cloud.google.com/maps-platform/terms/maps-service-terms,
 *        https://developers.google.com/places/web-service/policies)
 * 의존성: `lib/supabase/client.ts`(RLS 클라이언트), `migration 20261127134000_google_place_coords.sql`.
 * 데이터 흐름: 검색/상세 성공 → rememberPlaceCoords() → 메모리 + 80ms batch UPSERT
 *           지도 초기 위치 → loadPlaceCoords(ids) → 메모리 miss만 50개씩 batch SELECT → 만료 행 제외.
 * Java 대응: ConcurrentHashMap L1 + Redis/DB L2 cache-aside. TTL이 지난 값은 읽지 않고, DB CHECK가 상한을 강제한다.
 * 학습 문법: 제네릭 Map, Promise, batch, setTimeout debounce, 타입 가드, unknown 데이터 파싱.
 */

import { getSupabase } from './supabase/client.ts'
import { coordFromRow, isValidPlaceCoord, PLACE_COORD_TTL_MS, type PlaceCoord, type PlaceCoordInput } from './placeCoord.ts'

/** 한 번의 읽기/쓰기 batch 크기. PostgREST URL 길이와 DB 부하를 제한한다. */
export const PLACE_COORD_BATCH = 50
const WRITE_BATCH = 100
const WRITE_DEBOUNCE_MS = 80

// L1: 페이지 생애 동안만 유지되는 메모리 캐시. Google 콘텐츠는 저장하지 않는다.
const memory = new Map<string, PlaceCoord>()
// L2 write coalescing: 검색 결과 20~40개를 한 번의 RPC로 묶는다.
const pending = new Map<string, PlaceCoord>()
let timer: ReturnType<typeof setTimeout> | null = null

/** 만료된 메모리 항목을 지우고 유효한 좌표를 반환한다. */
export function cachedPlaceCoord(id: string, now: number = Date.now()): PlaceCoord | null {
  const hit = memory.get(id)
  if (!hit) return null
  if (hit.expiresAt <= now) {
    memory.delete(id)
    return null
  }
  return hit
}

function toRows(items: PlaceCoord[]) {
  return items.map(c => ({ place_id: c.id, lat: c.lat, lng: c.lng }))
}

/** 대기 중인 좌표를 한 번에 저장한다. 실패해도 Google 호출이나 화면을 막지 않는다. */
export async function flushPlaceCoords(): Promise<void> {
  if (!pending.size) return
  const items = [...pending.values()]
  pending.clear()
  for (let i = 0; i < items.length; i += WRITE_BATCH) {
    try {
      await getSupabase().rpc('upsert_google_place_coords', { p_items: toRows(items.slice(i, i + WRITE_BATCH)) })
    } catch {
      // 캐시 쓰기 실패는 무시한다. 다음 Google 응답에서 다시 채워진다.
      break
    }
  }
}

function scheduleFlush() {
  if (timer) return
  timer = setTimeout(() => {
    timer = null
    void flushPlaceCoords()
  }, WRITE_DEBOUNCE_MS)
}

/**
 * Google 응답에서 받은 좌표만 메모리와 DB에 기록한다.
 * Google 콘텐츠(이름·주소·평점·리뷰)는 인자 타입에도 없고 DB 컬럼에도 없다.
 */
export function rememberPlaceCoords(list: readonly PlaceCoordInput[]): void {
  if (!list.length) return
  const now = Date.now()
  for (const item of list) {
    if (!isValidPlaceCoord(item)) continue
    const coord: PlaceCoord = { id: item.id, lat: item.lat, lng: item.lng, expiresAt: now + PLACE_COORD_TTL_MS }
    memory.set(coord.id, coord)
    pending.set(coord.id, coord)
  }
  if (pending.size >= WRITE_BATCH) {
    if (timer) { clearTimeout(timer); timer = null }
    void flushPlaceCoords()
  } else {
    scheduleFlush()
  }
}

/**
 * 여러 place_id의 좌표를 L1 → L2 순서로 읽는다.
 * L2는 50개씩 batch SELECT하므로 장소 수와 무관하게 N+1 쿼리가 생기지 않는다.
 */
export async function loadPlaceCoords(ids: readonly string[], now: number = Date.now()): Promise<Map<string, PlaceCoord>> {
  const out = new Map<string, PlaceCoord>()
  const missing: string[] = []
  for (const id of new Set(ids)) {
    if (!id) continue
    const hit = cachedPlaceCoord(id, now)
    if (hit) out.set(id, hit)
    else missing.push(id)
  }
  if (!missing.length) return out

  for (let i = 0; i < missing.length; i += PLACE_COORD_BATCH) {
    const chunk = missing.slice(i, i + PLACE_COORD_BATCH)
    try {
      const { data, error } = await getSupabase()
        .from('google_place_coords')
        .select('place_id,lat,lng,expires_at')
        .in('place_id', chunk)
      if (error) break
      for (const row of data ?? []) {
        const coord = coordFromRow(row, now)
        if (!coord) continue
        memory.set(coord.id, coord)
        out.set(coord.id, coord)
      }
    } catch {
      // 마이그레이션 전·오프라인: 캐시 없이 기존 Google 경로로 계속 간다.
      break
    }
  }
  return out
}

/** 테스트에서 L1만 초기화한다. */
export function clearPlaceCoordMemory(): void {
  memory.clear()
  pending.clear()
  if (timer) { clearTimeout(timer); timer = null }
}
