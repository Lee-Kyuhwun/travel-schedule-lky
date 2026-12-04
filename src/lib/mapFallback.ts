/**
 * @file mapFallback.ts — Google 지도 실패 시 외부 지도 링크·오류 문구 (순수 함수)
 *
 * 역할: 일정 좌표 목록을 Google Maps 길찾기/검색 URL로 바꾸고, 알 수 없는 SDK 오류를 사용자 문구로 정리한다.
 * 의존성: 없음(URL 표준 API만 사용). Google SDK·React·Supabase를 import하지 않는다.
 * 데이터 흐름: GoogleMap props의 좌표 → externalMapUrl → 오류 카드의 "외부 지도 열기" 링크.
 * Java 대응: URL을 만드는 값 객체 + 정적 유틸리티. 네트워크 호출은 하지 않는다.
 * 학습 문법: readonly 배열, filter 타입 가드, URLSearchParams, 옵셔널 체이닝.
 */

export type MapPoint = { lat: number; lng: number }

/** 위·경도 범위를 확인한다. 잘못된 값이 URL에 들어가면 Google Maps가 빈 지도를 연다. */
function validPoint(point: MapPoint): boolean {
  return Number.isFinite(point.lat) && Number.isFinite(point.lng) &&
    point.lat >= -90 && point.lat <= 90 && point.lng >= -180 && point.lng <= 180
}

/** URL에 넣을 좌표 문자열. 소수점 6자리면 약 0.1m 수준이라 일정 장소에 충분하다. */
function coord(point: MapPoint): string {
  return `${point.lat.toFixed(6)},${point.lng.toFixed(6)}`
}

/**
 * 일정 좌표들을 Google Maps에서 열 수 있는 URL로 만든다.
 * - 0곳: Google 지도 홈
 * - 1곳: 장소 검색
 * - 2곳 이상: 첫 장소 → 마지막 장소 길찾기, 중간 장소는 경유지(Google 최대 9개)
 */
export function externalMapUrl(points: readonly MapPoint[]): string {
  const list = points.filter(validPoint)
  if (!list.length) return 'https://www.google.com/maps'
  if (list.length === 1) return `https://www.google.com/maps/search/?api=1&query=${coord(list[0])}`

  const params = new URLSearchParams({
    api: '1',
    origin: coord(list[0]),
    destination: coord(list[list.length - 1]),
  })
  // Google Directions URL은 경유지를 최대 9개까지 받는다. 더 많으면 가까운 순서대로 앞 9곳만 넣는다.
  const waypoints = list.slice(1, -1).slice(0, 9).map(coord)
  if (waypoints.length) params.set('waypoints', waypoints.join('|'))
  return `https://www.google.com/maps/dir/?${params.toString()}`
}

/** SDK 로더가 던진 값을 사용자에게 보여줄 문구로 바꾼다. 내부 스택은 노출하지 않는다. */
export function mapLoadErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  if (typeof error === 'string' && error.trim()) return error
  return 'Google Maps SDK를 초기화하지 못했어요. 네트워크와 API 키 설정을 확인해 주세요.'
}
