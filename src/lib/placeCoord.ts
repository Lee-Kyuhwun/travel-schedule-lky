/**
 * @file placeCoord.ts — Places 좌표 캐시의 순수 타입·검증
 *
 * Google Places API에서 DB 캐시가 허용되는 필드는 place_id와 latitude/longitude뿐이다.
 * 이 파일은 Supabase/브라우저에 의존하지 않아 Node 테스트에서도 그대로 검증할 수 있다.
 */

/** Places API 좌표의 최대 캐시 기간. 서버 CHECK와 같은 30일이다. */
export const PLACE_COORD_TTL_MS = 30 * 24 * 60 * 60 * 1000

export type PlaceCoord = { id: string; lat: number; lng: number; expiresAt: number }
export type PlaceCoordInput = { id: string; lat: number; lng: number }

/** 좌표로 캐시할 수 있는 값인지 검사한다. Google 콘텐츠 필드는 이 타입에 들어올 수 없다. */
export function isValidPlaceCoord(v: { id?: unknown; lat?: unknown; lng?: unknown }): v is PlaceCoordInput {
  return typeof v.id === 'string'
    && v.id.length >= 1 && v.id.length <= 300
    && typeof v.lat === 'number' && Number.isFinite(v.lat) && v.lat >= -90 && v.lat <= 90
    && typeof v.lng === 'number' && Number.isFinite(v.lng) && v.lng >= -180 && v.lng <= 180
}

/** DB 행을 캐시 항목으로 바꾼다. 만료됐거나 형식이 깨진 행은 null. */
export function coordFromRow(
  row: { place_id?: unknown; lat?: unknown; lng?: unknown; expires_at?: unknown },
  now: number = Date.now(),
): PlaceCoord | null {
  if (typeof row.place_id !== 'string' || typeof row.lat !== 'number' || typeof row.lng !== 'number') return null
  if (!isValidPlaceCoord({ id: row.place_id, lat: row.lat, lng: row.lng })) return null
  const expiresAt = typeof row.expires_at === 'string' ? Date.parse(row.expires_at) : NaN
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return null
  return { id: row.place_id, lat: row.lat, lng: row.lng, expiresAt }
}
