/**
 * @file hotpepper.ts — Hot Pepper Gourmet API 클라이언트 (실시간 조회 전용)
 *
 * 역할: 서버 프록시 `/api/v1/hotpepper`를 호출하고, 화면에 필요한 최소 필드만 타입으로 정의한다.
 * 의존성: `src/app/api/v1/hotpepper/route.ts` (서버에서 API 키를 읽고 호출).
 * 데이터 흐름: 지도 중심·키워드 → searchHotPepper() → 서버 프록시(5분 메모리 캐시) → HotPepperResult.
 * Java 대응: 외부 API를 감싼 FeignClient + DTO. 키는 서버에만 있고 브라우저로 내려오지 않는다.
 * 정책: Hot Pepper 데이터는 DB/localStorage에 저장하지 않는다. 화면 상태(메모리)에만 둔다.
 */

export type HotPepperShop = {
  id: string
  name: string
  address?: string
  lat?: number
  lng?: number
  genre?: string
  catch?: string
  budget?: string
  open?: string
  close?: string
  photo?: string
  url?: string
}

export type HotPepperResult = {
  shops: HotPepperShop[]
  total: number
  start: number
}

export type HotPepperErrorCode = 'not_configured' | 'unauthorized' | 'request_failed'

/** 화면이 API 키 미설정과 일반 오류를 구분할 수 있게 하는 오류 타입. */
export class HotPepperError extends Error {
  readonly code: HotPepperErrorCode

  constructor(code: HotPepperErrorCode, message: string) {
    super(message)
    this.name = 'HotPepperError'
    this.code = code
  }
}

/** 일본 대략 경계. Hot Pepper는 일본 지역만 지원하므로 불필요한 호출을 막는다. */
const JAPAN = { minLat: 24, maxLat: 46, minLng: 122, maxLng: 146 }

export function inJapan(lat: number, lng: number): boolean {
  return lat >= JAPAN.minLat && lat <= JAPAN.maxLat && lng >= JAPAN.minLng && lng <= JAPAN.maxLng
}

/** 지도 반경(m)을 Hot Pepper range(1=300m … 5=3km)로 바꾼다. */
export function rangeForRadius(radius: number): 1 | 2 | 3 | 4 | 5 {
  if (!Number.isFinite(radius) || radius <= 0) return 3
  if (radius <= 300) return 1
  if (radius <= 500) return 2
  if (radius <= 1000) return 3
  if (radius <= 2000) return 4
  return 5
}

/** 같은 출처의 장소를 Google 지도에서 좌표로 연다. */
export function hotPepperMapUrl(shop: Pick<HotPepperShop, 'lat' | 'lng'>): string {
  if (typeof shop.lat !== 'number' || typeof shop.lng !== 'number') return ''
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${shop.lat},${shop.lng}`)}`
}

/** 서버 프록시를 통해 주변 Hot Pepper 가게를 조회한다. 저장하지 않는다. */
export async function searchHotPepper(params: {
  lat: number
  lng: number
  range: number
  keyword?: string
}): Promise<HotPepperResult> {
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    range: String(params.range),
    count: '20',
    start: '1',
  })
  const keyword = params.keyword?.trim()
  if (keyword) qs.set('keyword', keyword.slice(0, 80))

  const res = await fetch(`/api/v1/hotpepper?${qs.toString()}`)
  // proxy.ts가 비로그인 요청을 /login으로 보내면 fetch가 HTML 로그인 페이지를 따라간다.
  // 이때 res.ok가 true여도 JSON이 아니므로 로그인 오류로 구분한다.
  if (res.redirected && new URL(res.url).pathname === '/login') {
    throw new HotPepperError('unauthorized', '로그인이 필요해요.')
  }
  const body = (await res.json().catch(() => ({}))) as {
    error?: unknown
    message?: unknown
    shops?: unknown
    total?: unknown
    start?: unknown
  }

  if (res.status === 503) {
    // auth_unavailable은 키 미설정과 구분해 일반 오류로 보여준다.
    if (body.error === 'auth_unavailable') {
      throw new HotPepperError('request_failed', typeof body.message === 'string' ? body.message : '로그인 상태를 확인하지 못했어요.')
    }
    throw new HotPepperError('not_configured', typeof body.message === 'string' ? body.message : 'Hot Pepper API 키가 설정되지 않았습니다.')
  }
  if (res.status === 401) {
    throw new HotPepperError('unauthorized', '로그인이 필요해요.')
  }
  if (!res.ok) {
    throw new HotPepperError('request_failed', typeof body.message === 'string' ? body.message : 'Hot Pepper 정보를 불러오지 못했어요.')
  }

  return {
    shops: Array.isArray(body.shops) ? (body.shops as HotPepperShop[]) : [],
    total: Number(body.total) || 0,
    start: Number(body.start) || 1,
  }
}

// ───────── Google 결과와 Hot Pepper 결과 조합 (순수 함수, 저장 없음) ─────────
// 원칙: Google 이 기준(평점·place_id·일정 추가), Hot Pepper 는 보강(사진·예산·장르·소개).
// 다른 가게에 평점이 붙는 오병합이 같은 가게가 두 번 보이는 것보다 해롭다 → 애매하면 합치지 않는다.

/** 이름 비교용 정규화: 전각→반각, 소문자, 공백·기호 제거, 끝의 지점 표기 제거. */
export function nameKey(s: string): string {
  return s.normalize('NFKC').toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/(総本店|本店|支店|店|점)$/u, '')
}

/** 두 이름이 같은 가게로 보이는지(포함 관계 또는 2글자 조각 Dice 계수 0.6 이상). 표기 언어가 다르면 대개 false. */
export function sameName(a: string, b: string): boolean {
  const x = nameKey(a), y = nameKey(b)
  if (x.length < 2 || y.length < 2) return false
  if (x.includes(y) || y.includes(x)) return true
  const grams = (s: string) => { const m = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const g = s.slice(i, i + 2); m.set(g, (m.get(g) ?? 0) + 1) } return m }
  const gx = grams(x), gy = grams(y)
  let both = 0
  for (const [g, n] of gx) both += Math.min(n, gy.get(g) ?? 0)
  return (2 * both) / (x.length - 1 + y.length - 1) >= 0.6
}

/** 하버사인 거리(m). logic.ts 의 distance 와 같은 식(이 파일은 node 테스트를 위해 의존성을 두지 않는다). */
function meters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000, r = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** 이름이 맞을 때 허용하는 거리(m) — 두 서비스의 좌표 차이(입구/건물 중심) 흡수 */
export const MIX_NAME_M = 80
/** 이름이 달라도(한국어↔일본어 표기) 합치는 거리(m) — 이 반경 안에 서로 유일한 후보일 때만 */
export const MIX_ALONE_M = 30

export type Mixed<G> = { google?: G; hp?: HotPepperShop }

/**
 * Google 목록 순서를 유지하며 Hot Pepper 가게를 덧입히고, 짝이 없는 Hot Pepper 가게는 뒤에 붙인다.
 * 매칭 규칙: ① 이름이 같고 MIX_NAME_M 이내 ② 이름이 달라도 MIX_ALONE_M 안에 서로 하나뿐인 후보.
 */
export function mixShops<G extends { id: string; name: string; lat: number; lng: number }>(google: readonly G[], hp: readonly HotPepperShop[]): Mixed<G>[] {
  const pos = hp.map(h => (typeof h.lat === 'number' && typeof h.lng === 'number' ? { lat: h.lat, lng: h.lng } : null))
  const pair = new Map<number, number>() // google index → hp index
  const used = new Set<number>()
  // ① 이름 + 거리 (가까운 쌍부터)
  const named: { g: number; h: number; d: number }[] = []
  google.forEach((g, gi) => hp.forEach((h, hi) => {
    const p = pos[hi]
    if (!p) return
    const d = meters(g, p)
    if (d <= MIX_NAME_M && sameName(g.name, h.name)) named.push({ g: gi, h: hi, d })
  }))
  named.sort((a, b) => a.d - b.d).forEach(({ g, h }) => { if (!pair.has(g) && !used.has(h)) { pair.set(g, h); used.add(h) } })
  // ② 이름이 달라도 서로 유일한 근접 후보
  const near = (gi: number) => hp.map((_, hi) => hi).filter(hi => pos[hi] && meters(google[gi], pos[hi]!) <= MIX_ALONE_M)
  google.forEach((_, gi) => {
    if (pair.has(gi)) return
    const hs = near(gi)
    if (hs.length !== 1 || used.has(hs[0])) return
    const gs = google.map((_, i) => i).filter(i => meters(google[i], pos[hs[0]]!) <= MIX_ALONE_M)
    if (gs.length === 1) { pair.set(gi, hs[0]); used.add(hs[0]) }
  })
  return [
    ...google.map((g, gi) => (pair.has(gi) ? { google: g, hp: hp[pair.get(gi)!] } : { google: g })),
    ...hp.filter((_, hi) => !used.has(hi)).map(h => ({ hp: h })),
  ]
}

// ───────── 목록 필터·정렬 (트리플 맛집 목록의 '추천순 ▾ / 영업중' 칩에 대응) ─────────
export type MixSort = 'recommended' | 'rating' | 'reviews'

/**
 * 조합 목록을 거르고 정렬한다. 원본 배열은 바꾸지 않는다.
 * - recommended: 받은 순서 그대로(Google 평점순 → Hot Pepper 추천순)
 * - rating / reviews: Google 평점·평가 수 내림차순. 값이 없는 항목(Hot Pepper 단독 등)은 원래 순서로 뒤에 둔다.
 * - openOnly: Google 이 '지금 영업 중'이라고 확인한 곳만. 영업 여부를 모르는 곳은 숨긴다(확인 안 된 정보를 참으로 보지 않음).
 */
export function arrangeMixed<G extends { rating?: number; ratingCount?: number; openNow?: boolean }>(
  items: readonly Mixed<G>[], sort: MixSort, openOnly: boolean,
): Mixed<G>[] {
  const list = openOnly ? items.filter(m => m.google?.openNow === true) : [...items]
  if (sort === 'recommended') return list
  const val = (m: Mixed<G>) => (sort === 'rating' ? m.google?.rating : m.google?.ratingCount)
  // Array.prototype.sort 는 안정 정렬이라 값이 같으면 원래 순서가 유지된다
  return list.sort((a, b) => {
    const x = val(a), y = val(b)
    if (x == null && y == null) return 0
    if (x == null) return 1
    if (y == null) return -1
    return y - x
  })
}
