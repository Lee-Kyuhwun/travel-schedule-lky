/**
 * @file mapFocus.ts — '지도에서 보기' 요청의 장소 ID·좌표 해석
 *
 * 역할: 화면이 넘긴 place ID와 주변에서 이미 확보한 좌표를 합쳐 지도 이동에 필요한
 *       좌표를 고른다. Google GetPlace 성공 여부와 지도 카메라 이동을 분리한다.
 * 좌표 우선순위: 런타임 PlaceInfo → Supabase L2 좌표 캐시 → 화면이 넘긴 추천 좌표.
 *       뒤로 갈수록 상세 조회가 실패했을 때 쓰는 폴백이다.
 * 의존성: `logic.ts`(타입), `placeCoord.ts`(좌표 검증). DB·브라우저 API 없이 테스트 가능.
 */

import type { LatLng, PlaceInfo } from '../logic.ts'
import { isValidPlaceCoord, type PlaceCoord } from './placeCoord.ts'

/** 여행 홈·상세 모달이 지도 화면으로 넘기는 최소 장소 정보. */
export type MapPlaceTarget = {
  id: string
  /** 추천 데이터나 검색 결과에서 이미 알고 있는 좌표 (없을 수 있다). */
  lat?: number
  lng?: number
  /** 상세를 못 불러왔을 때 카드에 보여줄 이름. */
  name?: string
}

/** 지도 이동에 실제로 사용할 좌표와 표시 이름. */
export type MapFocusPlace = {
  target: MapPlaceTarget
  info: PlaceInfo | null
  coord: LatLng
  name: string
}

/**
 * 유효한 좌표를 고른다. 상세 조회가 한도로 실패해도 캐시나 추천 좌표가 있으면 이동할 수 있다.
 * 모두 없으면 null을 돌려주어 호출부가 잘못된 위치로 이동하지 않게 한다.
 */
export function coordOfTarget(
  target: MapPlaceTarget,
  info: PlaceInfo | null | undefined,
  cached: PlaceCoord | null | undefined,
): LatLng | null {
  if (info && info.id === target.id && isValidPlaceCoord(info)) return { lat: info.lat, lng: info.lng }
  if (cached && cached.id === target.id && isValidPlaceCoord(cached)) return { lat: cached.lat, lng: cached.lng }
  if (isValidPlaceCoord(target)) return { lat: target.lat, lng: target.lng }
  return null
}

/** 지도 이동 요청을 해석한다. 좌표가 전혀 없으면 null. */
export function resolveMapFocus(
  target: MapPlaceTarget,
  info: PlaceInfo | null | undefined,
  cached: PlaceCoord | null | undefined,
): MapFocusPlace | null {
  const coord = coordOfTarget(target, info, cached)
  if (!coord) return null
  const name = info?.name?.trim() || target.name?.trim() || '선택한 장소'
  return { target, info: info ?? null, coord, name }
}

/**
 * 상세 정보가 없을 때도 기존 PlaceDetail 카드를 재사용하기 위한 최소 PlaceInfo.
 * 주소·평점은 비워 두고, 이름과 좌표만으로 지도 카드·일정 추가를 제공한다.
 */
export function placeInfoOfFocus(focus: MapFocusPlace): PlaceInfo {
  if (focus.info) return focus.info
  return {
    id: focus.target.id,
    name: focus.name,
    address: '',
    lat: focus.coord.lat,
    lng: focus.coord.lng,
    source: 'google',
    minimal: true,
  }
}