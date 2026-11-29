/**
 * @file recentFoods.ts — 최근 노출 맛집 key 저장(localStorage 전용)
 *
 * 역할: 추천 목록에서 이미 본 상위 항목을 다음 방문 때 뒤로 미루기 위한 최소 상태만 보관한다.
 * 의존성: 브라우저 localStorage. 서버 렌더에서는 아무것도 하지 않는다.
 * 데이터 흐름: 정렬된 추천 목록 상위 8개 key → rememberRecentFoodKeys → 다음 방문 readRecentFoodKeys.
 * 정책: Hot Pepper/Google 장소 텍스트는 저장하지 않고, PINLOG 내부 key 만 저장한다.
 */

const KEY = 'pinlog.recent-food-keys'
const MAX = 24

function readAll(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

/** 현재 도시에서 최근 노출된 key. 도시가 없으면 전체를 돌려준다. */
export function readRecentFoodKeys(city?: string): string[] {
  const all = readAll()
  return city ? all.filter(k => k.startsWith(`${city}:`)) : all
}

/** 새로 노출된 key 를 앞에 합치고 중복을 제거한다. 저장 실패는 화면을 막지 않는다. */
export function rememberRecentFoodKeys(keys: readonly string[]): void {
  if (typeof window === 'undefined' || !keys.length) return
  try {
    const merged = [...new Set([...keys, ...readAll()])].slice(0, MAX)
    window.localStorage.setItem(KEY, JSON.stringify(merged))
  } catch {
    // 사생활 보호 모드·용량 제한에서는 최근 노출 기능만 조용히 꺼진다.
  }
}
