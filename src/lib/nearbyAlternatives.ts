/**
 * @file nearbyAlternatives.ts — 현재 장소 주변의 같은 음식/카테고리 대체 장소
 *
 * 데이터: 기존 `/api/v1/nearby-pois` (DB RPC nearby_discovery_places). Google 호출 0회.
 * 원칙: 사용자가 ‘주변에서 찾기’를 눌렀을 때만 조회하고, 직선거리와 확보된 정보만 보여준다.
 *       평점·리뷰 수·인기 순위는 만들지 않는다.
 */

export type NearbyPoi = {
  key: string
  name: string
  native?: string
  area?: string
  kind?: string
  tag?: string
  cuisine?: string
  price?: string
  openingHours?: string
  website?: string
  phone?: string
  address?: string
  lat: number
  lng: number
  sourceLabel?: string
  sourceUrl?: string
}

export type NearbyAlternative = NearbyPoi & {
  /** 현재 장소에서의 Haversine 직선거리(m) */
  distanceM: number
}

export type CurrentPlace = {
  name: string
  lat: number
  lng: number
  cat?: string
  cuisine?: string
  /** 실용 정보의 대분류. 최소 카드처럼 cat 이 없을 때 사용한다. */
  kind?: 'food' | 'shop' | 'sight'
}

const LAT_SPAN = 0.018
const LNG_SPAN = 0.022
const SAME_VENUE_M = 40
const SAME_NAME_M = 150
const DEFAULT_LIMIT = 6

/** 현재 좌표 주변의 조회 bbox. 위도 0.018도 ≈ 2km, 경도 0.022도 ≈ 2km(일본 기준). */
export function nearbyBounds(place: Pick<CurrentPlace, 'lat' | 'lng'>) {
  return {
    north: place.lat + LAT_SPAN,
    south: place.lat - LAT_SPAN,
    east: place.lng + LNG_SPAN,
    west: place.lng - LNG_SPAN,
  }
}

/** 두 좌표 사이 직선거리(m). 지구를 구로 보고 Haversine 공식을 쓴다. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const lat1 = toRad(a.lat)
  const lat2 = toRad(b.lat)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}

/**
 * 카테고리 → 대분류. 현재 장소의 cat 은 PINLOG 카테고리 키이고,
 * DB 후보의 kind 는 `food`/`cafe`/`shopping`/`sight` 등이다.
 */
export function practicalKindOf(cat: string | undefined): 'food' | 'shop' | 'sight' | undefined {
  if (!cat) return undefined
  if (cat === 'restaurant' || cat === 'cafe' || cat === 'bar' || cat === 'bakery' || cat === 'food' || cat === 'dessert') return 'food'
  if (cat === 'shopping' || cat === 'supermarket' || cat === 'shop') return 'shop'
  if (cat === 'sight') return 'sight'
  return undefined
}

/** DB 후보 kind 와 현재 cat 을 같은 대분류로 맞춘다 (cafe/restaurant → food). */
function kindMatches(placeKind: string | undefined, wanted: string | undefined): boolean {
  return practicalKindOf(placeKind) === wanted
}

const normalizeName = (name: string) => name.replace(/\s+/g, '').toLowerCase()

/**
 * 후보를 거리·동일 음식 기준으로 추린다.
 * - 40m 이내는 같은 가게/같은 건물로 보고 제외
 * - 같은 이름이 150m 이내에 있으면 중복으로 보고 제외
 * - 같은 cuisine 이면 우선, 없으면 같은 대분류(kind)만
 * - 동점이면 가까운 순. 인기·평점 정렬은 하지 않는다.
 */
export function pickNearbyAlternatives(
  candidates: readonly NearbyPoi[],
  current: CurrentPlace,
  limit = DEFAULT_LIMIT,
): NearbyAlternative[] {
  const wantedKind = current.kind ?? practicalKindOf(current.cat)
  const currentName = normalizeName(current.name)

  return candidates
    .map(poi => ({ ...poi, distanceM: distanceMeters(current, poi) }))
    .filter(poi => poi.distanceM > SAME_VENUE_M)
    .filter(poi => !(normalizeName(poi.name) === currentName && poi.distanceM <= SAME_NAME_M))
    .filter(poi => {
      const sameCuisine = !!current.cuisine && poi.cuisine === current.cuisine
      return sameCuisine || kindMatches(poi.kind, wantedKind)
    })
    .sort((a, b) => {
      const aCuisine = !!current.cuisine && a.cuisine === current.cuisine ? 0 : 1
      const bCuisine = !!current.cuisine && b.cuisine === current.cuisine ? 0 : 1
      return aCuisine - bCuisine || a.distanceM - b.distanceM
    })
    .slice(0, limit)
}

/**
 * 상세 화면 '이 근처 PINLOG 추천': DB 에 저장한 음식점·명소를 가까운 순으로 고른다.
 * 같은 가게(40m)·같은 이름(150m)은 빼고, 쇼핑 등 다른 대분류는 제외한다. 평점·인기 정렬은 하지 않는다.
 */
export function pickNearbyPicks(
  candidates: readonly NearbyPoi[],
  current: Pick<CurrentPlace, 'name' | 'lat' | 'lng'>,
  limit = DEFAULT_LIMIT,
): NearbyAlternative[] {
  const currentName = normalizeName(current.name)
  return candidates
    .map(poi => ({ ...poi, distanceM: distanceMeters(current, poi) }))
    .filter(poi => poi.distanceM > SAME_VENUE_M)
    .filter(poi => !(normalizeName(poi.name) === currentName && poi.distanceM <= SAME_NAME_M))
    .filter(poi => { const k = practicalKindOf(poi.kind); return k === 'food' || k === 'sight' })
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, limit)
}

/**
 * 화면 영역을 n×n 칸으로 나눠 칸마다 돌아가며 하나씩 고른다 (지도 전체에 고르게).
 * 칸 안에서는 `rank` 가 작은 것(공식·미쉐린 등)부터, 같으면 칸 중심에 가까운 것부터.
 * 같은 입력이면 같은 결과다 (정렬 기준 마지막은 key).
 */
export function spreadInView<T extends { key: string; lat: number; lng: number }>(
  rows: T[], box: { north: number; south: number; east: number; west: number }, limit: number,
  rank: (row: T) => number = () => 0, n = 6,
): T[] {
  const h = (box.north - box.south) / n, w = (box.east - box.west) / n
  const cells = new Map<number, { row: T; r: number; d: number }[]>()
  for (const row of rows) {
    const i = Math.min(n - 1, Math.max(0, Math.floor((row.lat - box.south) / h)))
    const j = Math.min(n - 1, Math.max(0, Math.floor((row.lng - box.west) / w)))
    const d = ((row.lat - (box.south + (i + 0.5) * h)) / h) ** 2 + ((row.lng - (box.west + (j + 0.5) * w)) / w) ** 2
    const id = i * n + j
    cells.get(id)?.push({ row, r: rank(row), d }) ?? cells.set(id, [{ row, r: rank(row), d }])
  }
  const queues = [...cells.entries()].sort((a, b) => a[0] - b[0])
    .map(([, q]) => q.sort((a, b) => a.r - b.r || a.d - b.d || (a.row.key < b.row.key ? -1 : 1)))
  const out: T[] = []
  for (let k = 0; out.length < limit && queues.some(q => k < q.length); k++)
    for (const q of queues) if (k < q.length && out.length < limit) out.push(q[k].row)
  return out
}

/** `/api/v1/nearby-pois` 호출. 로그인/한도 오류는 호출한 쪽에서 안내하도록 그대로 던진다. */
type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
type LoadOptions = { limit?: number; signal?: AbortSignal; fetcher?: FetchLike }

async function fetchNearbyPois(current: Pick<CurrentPlace, 'lat' | 'lng'>, options: LoadOptions): Promise<NearbyPoi[]> {
  const bounds = nearbyBounds(current)
  // 필터 후 6개를 남기려면 후보를 넉넉히 받는다 (API 최대 300).
  return getPois(new URLSearchParams({ ...strBounds(bounds), limit: '200' }), options)
}

type Box = { north: number; south: number; east: number; west: number }
const strBounds = (b: Box) => ({ north: String(b.north), south: String(b.south), east: String(b.east), west: String(b.west) })
// API 가 받는 최대 영역(0.3도) 안쪽으로 화면 중심 기준 자른다.
const MAX_SPAN = 0.29
function clampBox(b: Box): Box {
  const lat = (b.north + b.south) / 2, lng = (b.east + b.west) / 2
  const h = Math.min(b.north - b.south, MAX_SPAN) / 2, w = Math.min(b.east - b.west, MAX_SPAN) / 2
  return { north: lat + h, south: lat - h, east: lng + w, west: lng - w }
}

/**
 * 지도 '이 지역 찾기'·카테고리 칩: Google 검색 대신 PINLOG 에 저장한 장소(discovery_places)만
 * 화면 영역 전체에 고르게(spreadInView) 가져온다. Google 호출 0회.
 */
export async function loadSavedInView(cat: string, bounds: Box, options: LoadOptions = {}): Promise<NearbyPoi[]> {
  return getPois(new URLSearchParams({ ...strBounds(clampBox(bounds)), cat, limit: String(options.limit ?? 60) }), options)
}

async function getPois(params: URLSearchParams, options: LoadOptions): Promise<NearbyPoi[]> {
  const fetcher = options.fetcher ?? fetch
  const res = await fetcher(`/api/v1/nearby-pois?${params.toString()}`, { signal: options.signal })
  // 비로그인(게스트)은 401 이거나 로그인 페이지로 돌려보내진다 → 호출한 쪽이 로그인 안내를 보여 주도록 구분한다
  if (res.status === 401 || res.redirected || (res.headers.get('content-type') ?? '').includes('text/html')) {
    throw Object.assign(new Error('로그인이 필요해요'), { name: 'LoginRequired' })
  }
  if (!res.ok) throw new Error(`nearby-pois ${res.status}`)
  const json = await res.json() as { items?: NearbyPoi[] }
  return json.items ?? []
}

export async function loadNearbyAlternatives(current: CurrentPlace, options: LoadOptions = {}): Promise<NearbyAlternative[]> {
  return pickNearbyAlternatives(await fetchNearbyPois(current, options), current, options.limit)
}

export async function loadNearbyPicks(current: CurrentPlace, options: LoadOptions = {}): Promise<NearbyAlternative[]> {
  return pickNearbyPicks(await fetchNearbyPois(current, options), current, options.limit)
}

/** 화면 표기용 거리: 1km 미만은 m, 이상은 소수 한 자리 km. */
export function formatDistance(m: number): string {
  return m < 1000 ? `${m}m` : `${(m / 1000).toFixed(1)}km`
}
