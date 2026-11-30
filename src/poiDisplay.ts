/**
 * @file poiDisplay.ts — 확대 수준에 따른 POI 표시 정책
 *
 * 역할: 지도 한 화면에 몇 개의 POI 를 조회·라벨링할지 결정한다. 저배율에서는
 *       타일 라벨과 겹치고 성능만 쓰므로 조회하지 않고, 확대할수록 후보를 늘린다.
 *       DB 조회 limit 과 DOM 라벨 limit 이 같은 정책을 공유한다.
 * 원칙: 무조건 전부 그리지 않는다. 고배율에서도 300개를 넘기지 않고, 라벨은
 *       충돌 회피 결과만 그린다. 일정·숙소·검색 마커는 항상 POI 보다 먼저 자리를
 *       예약하므로 우선순위가 유지된다.
 */

/** 이 배율보다 낮으면 장소 라벨이 지도 타일과 구분되지 않아 조회하지 않는다. */
export const POI_MIN_ZOOM = 13

/** 지도 확대 수준별 POI 후보 상한. 서버 RPC 도 300을 넘기지 않는다. */
export function poiLimitForZoom(zoom: number | undefined): number {
  const z = typeof zoom === 'number' && Number.isFinite(zoom) ? zoom : 15
  if (z < POI_MIN_ZOOM) return 0
  if (z < 14) return 30
  if (z < 15) return 50
  if (z < 16) return 100
  if (z < 17) return 180
  return 300
}

/** 라벨은 후보보다 적게 그린다. 라벨 충돌·가독성을 지키기 위한 별도 상한. */
export function poiLabelLimitForZoom(zoom: number | undefined): number {
  const candidates = poiLimitForZoom(zoom)
  if (!candidates) return 0
  return Math.min(candidates, 120)
}
