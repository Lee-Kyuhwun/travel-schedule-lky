/**
 * @file placeHydration.ts — DB First 장소 최소 정보 조립
 *
 * 역할: Supabase에 저장해도 되는 값(Place ID, 최대 30일 좌표, 사용자 별칭, 자체 추천 이름)만으로
 *       화면에 필요한 최소 PlaceInfo를 만든다. Google 이름·평점·주소·사진은 여기서 만들지 않는다.
 * 의존성: `logic.ts`의 타입만 쓴다. DB·브라우저·Google SDK가 없어 단위 테스트할 수 있다.
 * 데이터 흐름: 저장 여행/보관함 → PlaceSeed(alias·자체 좌표) + google_place_coords → minimalPlaceInfo()
 * Java 대응: DTO 조립기. Google 응답 캐시가 아니라 우리가 소유한 데이터만 합친다.
 */

import type { Cat, PlaceInfo } from '../logic.ts'

/** DB·자체 추천에서 확보한, 저장 가능한 장소 값. Google 콘텐츠는 포함하지 않는다. */
export type PlaceSeed = {
  id: string
  /** 사용자가 붙인 별칭 또는 PINLOG/OSM이 소유한 이름. */
  name?: string
  address?: string
  lat?: number
  lng?: number
  cat?: Cat
  country?: string
  area?: string
}

const coord = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/**
 * 저장 가능한 값만으로 최소 PlaceInfo를 만든다. 좌표가 없으면 지도에 그릴 수 없으므로 null.
 * 이름이 없어도 좌표가 있으면 '저장된 장소'로 표시한다. 이 객체는 Google 콘텐츠가 아니며 minimal=true다.
 */
export function minimalPlaceInfo(seed: PlaceSeed): PlaceInfo | null {
  if (!seed.id || !coord(seed.lat) || !coord(seed.lng)) return null
  if (seed.lat < -90 || seed.lat > 90 || seed.lng < -180 || seed.lng > 180) return null
  const name = seed.name?.trim() || '저장된 장소'
  return {
    id: seed.id,
    name,
    address: seed.address?.trim() || '',
    lat: seed.lat,
    lng: seed.lng,
    ...(seed.cat ? { cat: seed.cat } : {}),
    ...(seed.country ? { country: seed.country } : {}),
    ...(seed.area ? { area: seed.area } : {}),
    source: 'google',
    minimal: true,
  }
}

/**
 * 여러 장소를 한 번에 조립한다. 좌표가 없는 항목은 unresolved로 돌려 호출부가 L2 좌표 조회나
 * (정말 필요할 때만) Google 조회를 결정하게 한다.
 */
export function hydrateSeeds(seeds: readonly PlaceSeed[]): {
  found: PlaceInfo[]
  unresolved: string[]
} {
  const found: PlaceInfo[] = []
  const unresolved: string[] = []
  const seen = new Set<string>()
  for (const seed of seeds) {
    if (!seed.id || seen.has(seed.id)) continue
    seen.add(seed.id)
    const info = minimalPlaceInfo(seed)
    if (info) found.push(info)
    else unresolved.push(seed.id)
  }
  return { found, unresolved }
}