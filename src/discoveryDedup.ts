/**
 * @file discoveryDedup.ts — 여행 홈 피드의 섹션 간 동일 장소 중복 제거
 *
 * 역할: '전체' 발견 홈 한 화면에서 동일 장소(리쿠로오지상·후쿠타로 등)가 여러 섹션에 4~5번 반복
 *       노출되지 않도록, 우선순위 순서(SNS NOW → NOW → 믿고 가는 맛집 → 카페 → 걷기 → 내 일정)에 따라
 *       최초 1회만 노출하고 이후 섹션의 기본 캐러셀에서는 건너뛴다.
 * 판정: key 일치, placeId 일치, 또는 정규화된 이름(한/일) 일치 + 직선거리 80m 이내.
 * Java 대응: Set<String> + 공간 근접 비교 기반의 1회 노출 필터(Deduplicator).
 */

import type { Spot } from './curation.ts'
import { distance } from './logic.ts'

export type DedupSpot = Pick<Spot, 'key' | 'ko' | 'ja' | 'lat' | 'lng'>

const SAME_SHOP_M = 80

/** 공백·문장부호를 제거해 같은 상호 비교용 문자열을 만든다. */
export function normalizeSpotName(name: string): string {
  return name.toLowerCase().replace(/[\s·\-_'’"“”()（）.,/]/g, '')
}

function sameName(a: string, b: string): boolean {
  if (!a || !b) return false
  return a === b || (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a)))
}

export class SpotDeduper {
  private readonly seenKeys = new Set<string>()
  private readonly seenPlaceIds = new Set<string>()
  private readonly seenSpots: { normKo: string; normJa: string; lat: number; lng: number }[] = []

  has(spot: DedupSpot, placeId?: string): boolean {
    if (this.seenKeys.has(spot.key)) return true
    if (placeId && this.seenPlaceIds.has(placeId)) return true
    const normKo = normalizeSpotName(spot.ko)
    const normJa = normalizeSpotName(spot.ja)
    return this.seenSpots.some(prev => {
      const nameHit = sameName(prev.normKo, normKo) || sameName(prev.normJa, normJa)
      if (!nameHit) return false
      return distance(prev, spot) <= SAME_SHOP_M
    })
  }

  claim(spot: DedupSpot, placeId?: string): boolean {
    if (this.has(spot, placeId)) return false
    this.seenKeys.add(spot.key)
    if (placeId) this.seenPlaceIds.add(placeId)
    this.seenSpots.push({
      normKo: normalizeSpotName(spot.ko),
      normJa: normalizeSpotName(spot.ja),
      lat: spot.lat,
      lng: spot.lng,
    })
    return true
  }

  /**
   * 후보 목록에서 아직 노출되지 않은 항목을 우선순위대로 최대 limit 개 뽑고 등록한다.
   * 주의: 렌더마다 새 인스턴스를 만들어 호출해야 React StrictMode 에서도 결과가 항상 동일하다.
   */
  take<T>(
    items: readonly T[],
    getSpot: (item: T) => DedupSpot,
    limit: number,
    getPlaceId?: (item: T) => string | undefined,
  ): T[] {
    const out: T[] = []
    for (const item of items) {
      if (out.length >= limit) break
      if (this.claim(getSpot(item), getPlaceId?.(item))) out.push(item)
    }
    return out
  }
}
