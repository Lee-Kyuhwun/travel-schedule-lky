/**
 * @file api/v1/nearby-pois/route.ts — 사용자 요청 기반 주변 대안 조회 (서버 전용)
 *
 * 역할: 사용자가 명시적으로 요청한 주변 대안·추천 기능에만 discovery_places 를
 *       가까운 순서로 돌려준다. 지도 이동만으로 자동 호출하지 않는다.
 *       Google·Overpass 실시간 호출은 없다.
 * 의존성: `lib/supabase/server`(로그인 쿠키), `nearby_discovery_places` RPC.
 * 데이터 흐름: GET bounds + zoom별 limit → 로그인 확인 → 좌표 검증 → RPC → JSON.
 * 비용: DB 조회 1회. 장소 이름·좌표·소개는 이미 수집된 ODbL 데이터다.
 */

import { NextResponse } from 'next/server'
import { createClient } from '../../../../lib/supabase/server'

const MAX_LIMIT = 300
const MAX_SPAN = 0.3 // 약 33km. 지도 한 화면이 이보다 넓으면 POI 라벨이 보이지 않으므로 호출하지 않는다.
const noStore = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, max-age=30' } })

const finite = (value: string | null) => {
  if (value === null || value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams
  const north = finite(params.get('north'))
  const south = finite(params.get('south'))
  const east = finite(params.get('east'))
  const west = finite(params.get('west'))
  if (
    north === null || south === null || east === null || west === null ||
    north < -90 || south < -90 || north > 90 || south > 90 ||
    east < -180 || west < -180 || east > 180 || west > 180 ||
    north <= south || east <= west ||
    north - south > MAX_SPAN || east - west > MAX_SPAN
  ) {
    return noStore({ error: 'bad_request', message: '지도 영역을 확인해 주세요.' }, 400)
  }

  const requested = Number(params.get('limit'))
  const limit = Number.isFinite(requested) && requested > 0 ? Math.min(MAX_LIMIT, Math.floor(requested)) : 80

  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return noStore({ error: 'unauthorized' }, 401)

    const { data, error } = await supabase.rpc('nearby_discovery_places', {
      p_north: north,
      p_south: south,
      p_east: east,
      p_west: west,
      p_limit: limit,
    })
    if (error) {
      console.error('nearby pois failed', error.message)
      return noStore({ error: 'pois_unavailable' }, 503)
    }

    const items = (data ?? []).flatMap(row => {
      if (
        typeof row.place_key !== 'string' || typeof row.name_ko !== 'string' ||
        typeof row.lat !== 'number' || typeof row.lng !== 'number' ||
        !Number.isFinite(row.lat) || !Number.isFinite(row.lng)
      ) return []
      if (!row.place_key || !row.name_ko.trim()) return []
      return [{
        key: row.place_key,
        name: row.name_ko,
        native: row.name_ja ?? undefined,
        area: row.area ?? '',
        kind: row.kind,
        tag: row.tag ?? '',
        cuisine: row.cuisine ?? undefined,
        price: row.price_range ?? undefined,
        intro: row.intro ?? undefined,
        lat: row.lat,
        lng: row.lng,
        sourceLabel: row.source_label ?? 'OpenStreetMap',
        sourceUrl: row.source_url ?? undefined,
        osmType: row.osm_type ?? undefined,
        osmId: row.osm_id ?? undefined,
        placeId: row.place_id ?? undefined,
        address: row.address ?? undefined,
        openingHours: row.opening_hours ?? undefined,
        website: row.website ?? undefined,
        phone: row.phone ?? undefined,
      }]
    })

    return noStore({ items })
  } catch (error) {
    console.error('nearby pois failed', error instanceof Error ? error.message : error)
    return noStore({ error: 'pois_unavailable' }, 503)
  }
}
