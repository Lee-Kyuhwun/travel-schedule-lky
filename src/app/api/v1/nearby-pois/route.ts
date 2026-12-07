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
import { spreadInView } from '../../../../lib/nearbyAlternatives'

const MAX_LIMIT = 300
const MAX_SPAN = 0.3 // 약 33km. 지도 한 화면이 이보다 넓으면 POI 라벨이 보이지 않으므로 호출하지 않는다.
const noStore = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, max-age=30' } })

const finite = (value: string | null) => {
  if (value === null || value.trim() === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

/**
 * '이 지역 찾기'(사용자가 누른 카테고리 검색)용 PINLOG 카테고리 → DB kind·tag 조건.
 * Google 대신 저장된 discovery_places 만 보여준다. 숙소·공항은 저장 데이터가 없어 빈 결과.
 */
const CAT_FILTER: Record<string, { kinds: string[]; tag?: RegExp }> = {
  restaurant: { kinds: ['food'] },
  cafe: { kinds: ['cafe', 'dessert'] },
  bakery: { kinds: ['cafe', 'dessert', 'food'], tag: /빵|베이커리|bakery|bread|パン/i },
  bar: { kinds: ['food', 'cafe'], tag: /이자카야|izakaya|술집|(^|[^a-z])(bar|pub)([^a-z]|$)|wine/i },
  shopping: { kinds: ['shopping'] },
  supermarket: { kinds: ['shopping'], tag: /마트|슈퍼|super|편의점|convenience|드럭|drug/i },
  sight: { kinds: ['sight'] },
}
const CAT_COLUMNS = 'place_key,name_ko,name_ja,area,kind,tag,intro,lat,lng,cuisine,price_range,source_label,source_url'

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

    // 카테고리 검색: 화면 영역 안의 해당 kind 를 읽어 화면 전체에 고르게 뽑는다(중심 근처 쏠림 방지).
    // RPC 는 kind 조건 없이 가까운 120곳만 돌려줘 카페·관광지가 거의 안 남으므로 표를 직접 읽는다.
    const cat = params.get('cat')
    if (cat !== null) {
      const filter = CAT_FILTER[cat]
      if (!filter) return noStore({ items: [] })
      // PostgREST 는 한 번에 최대 1,000행이라, 밀집 지역에서 한쪽만 읽히지 않게 4등분해 각각 읽는다.
      // ponytail: 4분면 각 1,000행 상한. 더 촘촘해야 하면 칸별 대표를 고르는 RPC 로 옮긴다.
      const midLat = (north + south) / 2, midLng = (east + west) / 2
      const quads = [[midLat, north, west, midLng], [midLat, north, midLng, east], [south, midLat, west, midLng], [south, midLat, midLng, east]]
      const reads = await Promise.all(quads.map(([s0, n0, w0, e0]) => supabase.from('discovery_places').select(CAT_COLUMNS)
        .eq('active', true).in('kind', filter.kinds)
        .gte('lat', s0).lt('lat', n0 === north ? n0 + 1e-9 : n0).gte('lng', w0).lt('lng', e0 === east ? e0 + 1e-9 : e0)
        .order('place_key').limit(1000)))
      const failed = reads.find(r => r.error)
      if (failed?.error) {
        console.error('nearby pois (cat) failed', failed.error.message)
        return noStore({ error: 'pois_unavailable' }, 503)
      }
      const rows = reads.flatMap(r => r.data ?? [])
        .filter(row => typeof row.name_ko === 'string' && row.name_ko.trim() && Number.isFinite(row.lat) && Number.isFinite(row.lng))
        .filter(row => !filter.tag || filter.tag.test(`${row.tag ?? ''} ${row.name_ko}`))
        .map(row => ({ ...row, key: row.place_key }))
      // 칸 안에서는 OpenStreetMap 자동 수집보다 미쉐린·공식 안내 같은 출처를 먼저 보여 준다.
      const items = spreadInView(rows, { north, south, east, west }, limit, row => (row.source_label ?? 'OpenStreetMap') === 'OpenStreetMap' ? 1 : 0)
        .map(row => ({
          key: row.place_key, name: row.name_ko, native: row.name_ja ?? undefined, area: row.area ?? '',
          kind: row.kind, tag: row.tag ?? '', cuisine: row.cuisine ?? undefined, price: row.price_range ?? undefined,
          intro: row.intro ?? undefined, lat: row.lat, lng: row.lng,
          sourceLabel: row.source_label ?? 'OpenStreetMap', sourceUrl: row.source_url ?? undefined,
        }))
      return noStore({ items })
    }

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
