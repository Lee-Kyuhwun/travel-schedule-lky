/**
 * @file curatedPlace.ts — 편집 추천 장소(curation.ts) → Google place_id 연결
 *
 * 역할: 여행 홈 카드를 누를 때만 추천 장소를 Google 장소와 연결한다. 찾은 place_id 는 메모리(L1) → Supabase(L2)에 남겨
 *       다음 접속·다른 사용자도 Text Search 없이 바로 일정에 넣게 한다.
 * 저장 규칙: Google 정책상 place_id 만 무기한 저장 가능. 이름·주소·평점은 places.ts 런타임 캐시에만 둔다.
 * 의존성: `places.ts`(searchText·remember, 사용량 보호 포함), `curation.ts`(pickNearest), `supabase/client.ts`.
 * 데이터 흐름: 홈 진입 → loadCuratedIds(도시 key들) 1회 SELECT → 카드 탭 → resolveSpot()
 *            → (L1/L2 hit) place_id | (miss) searchText(일본어 원문, 추천 좌표 ±2km) → 1.5km 안 최근접 → RPC 기록.
 * Java 대응: cache-aside 패턴의 서비스 메서드 (ConcurrentHashMap + DB).
 * 학습 문법: Map 캐시, Promise 공유(중복 요청 병합), async/await, try/catch 로 캐시 실패 무시.
 */

import { getSupabase } from './supabase/client'
import { remember, searchText } from '../places'
import { pickNearest, type Spot } from '../curation'

const ids = new Map<string, string>()
const running = new Map<string, Promise<string | null>>()
const loadedKeys = new Set<string>()

/** 이미 연결된 place_id (없으면 undefined). 렌더 중 동기 조회용. */
export const curatedIdOf = (key: string) => ids.get(key)

/** 여러 추천 장소의 place_id 를 Supabase 에서 한 번에 읽는다(Google 호출 없음). 실패하면 조용히 넘어간다. */
export async function loadCuratedIds(keys: readonly string[]): Promise<void> {
  const missing = keys.filter(k => !ids.has(k) && !loadedKeys.has(k))
  if (!missing.length) return
  missing.forEach(k => loadedKeys.add(k))
  try {
    const { data, error } = await getSupabase().from('curated_place_ids').select('spot_key,place_id').in('spot_key', missing)
    if (error) throw error
    for (const row of data ?? []) ids.set(row.spot_key, row.place_id)
  } catch {
    // 일시 오류는 다음 진입 때 다시 읽도록 되돌린다. 그동안은 카드를 누를 때 검색한다.
    missing.forEach(k => loadedKeys.delete(k))
  }
}

/**
 * 이름으로 Google 을 검색해 기준 좌표에서 maxM 안의 가장 가까운 장소를 돌려준다(Text Search 1회, 60초 캐시).
 * 여행 홈 추천(1.5km)과 Hot Pepper 단독 가게(150m)가 같이 쓴다.
 */
export async function findNear(query: string, at: { lat: number; lng: number }, maxM?: number) {
  const d = 0.018 // 위도 약 2km
  const view = {
    center: { lat: at.lat, lng: at.lng },
    radius: 2000,
    bounds: { north: at.lat + d, south: at.lat - d, east: at.lng + d * 1.2, west: at.lng - d * 1.2 },
  }
  const list = await searchText(query, view)
  remember(list)
  return pickNearest(list, at, maxM)
}

/**
 * 추천 장소를 Google place_id 로 연결한다. 찾지 못하면 null.
 * 같은 장소를 동시에 두 번 눌러도 검색은 한 번만 한다.
 */
export function resolveSpot(spot: Spot): Promise<string | null> {
  const hit = ids.get(spot.key)
  if (hit) return Promise.resolve(hit)
  const busy = running.get(spot.key)
  if (busy) return busy
  const p = (async () => {
    const found = await findNear(spot.ja, spot)
    if (!found) return null
    ids.set(spot.key, found.id)
    // 캐시 기록 실패({error} 반환·네트워크 예외)는 무시한다. 이번 세션은 L1 으로 계속 동작하고 다음 사용자가 다시 기록한다.
    try { await getSupabase().rpc('remember_curated_place', { p_key: spot.key, p_place_id: found.id }) } catch { /* 무시 */ }
    return found.id
  })()
  running.set(spot.key, p)
  void p.finally(() => running.delete(spot.key)).catch(() => {})
  return p
}
