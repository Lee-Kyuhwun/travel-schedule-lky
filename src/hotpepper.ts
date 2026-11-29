/**
 * @file hotpepper.ts — Hot Pepper Gourmet API 클라이언트 (실시간 조회 전용)
 *
 * 역할: 서버 프록시 `/api/v1/hotpepper`를 호출하고, 화면에 필요한 최소 필드만 타입으로 정의한다.
 * 의존성: `src/app/api/v1/hotpepper/route.ts` (서버에서 API 키를 읽고 호출).
 * 데이터 흐름: 지도 중심·키워드 → searchHotPepper() → 서버 프록시(5분 메모리 캐시) → HotPepperResult.
 * Java 대응: 외부 API를 감싼 FeignClient + DTO. 키는 서버에만 있고 브라우저로 내려오지 않는다.
 * 정책: Hot Pepper 데이터는 DB/localStorage에 저장하지 않는다. 화면 상태(메모리)에만 둔다.
 */

import { matchesKind, rankRecommended } from './ranking.ts'

export type HotPepperShop = {
  id: string
  name: string
  /** 가게명 읽기(가타카나·히라가나). 이름 비교용 */
  kana?: string
  address?: string
  lat?: number
  lng?: number
  genre?: string
  /** Hot Pepper 의 세부 장르(예: 和食). 포괄 장르만으로 음식 종류를 정하지 않기 위해 함께 쓴다. */
  subGenre?: string
  catch?: string
  budget?: string
  open?: string
  close?: string
  /** 가장 가까운 역. 지역 표시에만 쓴다. */
  station?: string
  lunch?: string
  course?: string
  freeDrink?: string
  freeFood?: string
  privateRoom?: string
  partyCapacity?: number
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

/**
 * 음식 종류 다양성을 확보하기 위한 Hot Pepper 검색어.
 * 서버가 이 목록을 각각 조회하고 중복을 제거한다(브라우저 요청은 mode=food 1회).
 * `カツ`는 돈카츠·규카츠를 함께 찾고, 최종 분류는 genre/sub_genre/catch/이름으로 나눈다.
 */
export const FOOD_KEYWORDS = ['ラーメン', 'うどん', '寿司', '焼肉', 'カツ', '海鮮', 'お好み焼き', '串カツ'] as const

/** 서버 프록시 응답을 공통 처리한다. 401/503/일반 오류를 화면 코드로 구분한다. */
async function requestHotPepper(qs: URLSearchParams): Promise<HotPepperResult> {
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

/** 서버 프록시를 통해 주변 Hot Pepper 가게를 조회한다. 저장하지 않는다. */
export async function searchHotPepper(params: {
  lat: number
  lng: number
  range: number
  keyword?: string
  /** 한 번에 받을 수(최대 100). 여행 홈은 전체 후보 정렬을 위해 100을 쓴다. */
  count?: number
}): Promise<HotPepperResult> {
  const qs = new URLSearchParams({
    lat: String(params.lat),
    lng: String(params.lng),
    range: String(params.range),
    count: String(Math.min(100, Math.max(1, params.count ?? 20))),
    start: '1',
  })
  const keyword = params.keyword?.trim()
  if (keyword) qs.set('keyword', keyword.slice(0, 80))
  return requestHotPepper(qs)
}

/**
 * 여행 홈 맛집 목록용: 서버에서 기본 추천 + 음식 종류별 검색을 합쳐 돌려준다.
 * 기존 단일 order=4 조회가 이자카야에 쏠리던 문제를 줄이고, 브라우저에는 한 번만 요청한다.
 */
export async function searchFoodHotPepper(params: { lat: number; lng: number; range: number }): Promise<HotPepperResult> {
  const qs = new URLSearchParams({
    mode: 'food',
    lat: String(params.lat),
    lng: String(params.lng),
    range: String(params.range),
  })
  return requestHotPepper(qs)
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

/** 이름이 맞을 때 허용하는 거리(m) — 두 서비스의 좌표 차이(입구/건물 중심)를 흡수 */
export const MIX_NAME_M = 80

// ── 가나 → 한글 음역 (일본어 외래어 표기법 기준의 단순화, 이름 비교 전용) ──
const ROW: Record<string, [string, string]> = {
  // 가나: [초성 자모, 중성 자모]
  'ア': ['ㅇ', 'ㅏ'], 'イ': ['ㅇ', 'ㅣ'], 'ウ': ['ㅇ', 'ㅜ'], 'エ': ['ㅇ', 'ㅔ'], 'オ': ['ㅇ', 'ㅗ'],
  'カ': ['ㅋ', 'ㅏ'], 'キ': ['ㅋ', 'ㅣ'], 'ク': ['ㅋ', 'ㅜ'], 'ケ': ['ㅋ', 'ㅔ'], 'コ': ['ㅋ', 'ㅗ'],
  'ガ': ['ㄱ', 'ㅏ'], 'ギ': ['ㄱ', 'ㅣ'], 'グ': ['ㄱ', 'ㅜ'], 'ゲ': ['ㄱ', 'ㅔ'], 'ゴ': ['ㄱ', 'ㅗ'],
  'サ': ['ㅅ', 'ㅏ'], 'シ': ['ㅅ', 'ㅣ'], 'ス': ['ㅅ', 'ㅡ'], 'セ': ['ㅅ', 'ㅔ'], 'ソ': ['ㅅ', 'ㅗ'],
  'ザ': ['ㅈ', 'ㅏ'], 'ジ': ['ㅈ', 'ㅣ'], 'ズ': ['ㅈ', 'ㅡ'], 'ゼ': ['ㅈ', 'ㅔ'], 'ゾ': ['ㅈ', 'ㅗ'],
  'タ': ['ㅌ', 'ㅏ'], 'チ': ['ㅊ', 'ㅣ'], 'ツ': ['ㅊ', 'ㅡ'], 'テ': ['ㅌ', 'ㅔ'], 'ト': ['ㅌ', 'ㅗ'],
  'ダ': ['ㄷ', 'ㅏ'], 'ヂ': ['ㅈ', 'ㅣ'], 'ヅ': ['ㅈ', 'ㅡ'], 'デ': ['ㄷ', 'ㅔ'], 'ド': ['ㄷ', 'ㅗ'],
  'ナ': ['ㄴ', 'ㅏ'], 'ニ': ['ㄴ', 'ㅣ'], 'ヌ': ['ㄴ', 'ㅜ'], 'ネ': ['ㄴ', 'ㅔ'], 'ノ': ['ㄴ', 'ㅗ'],
  'ハ': ['ㅎ', 'ㅏ'], 'ヒ': ['ㅎ', 'ㅣ'], 'フ': ['ㅎ', 'ㅜ'], 'ヘ': ['ㅎ', 'ㅔ'], 'ホ': ['ㅎ', 'ㅗ'],
  'バ': ['ㅂ', 'ㅏ'], 'ビ': ['ㅂ', 'ㅣ'], 'ブ': ['ㅂ', 'ㅜ'], 'ベ': ['ㅂ', 'ㅔ'], 'ボ': ['ㅂ', 'ㅗ'],
  'パ': ['ㅍ', 'ㅏ'], 'ピ': ['ㅍ', 'ㅣ'], 'プ': ['ㅍ', 'ㅜ'], 'ペ': ['ㅍ', 'ㅔ'], 'ポ': ['ㅍ', 'ㅗ'],
  'マ': ['ㅁ', 'ㅏ'], 'ミ': ['ㅁ', 'ㅣ'], 'ム': ['ㅁ', 'ㅜ'], 'メ': ['ㅁ', 'ㅔ'], 'モ': ['ㅁ', 'ㅗ'],
  'ヤ': ['ㅇ', 'ㅑ'], 'ユ': ['ㅇ', 'ㅠ'], 'ヨ': ['ㅇ', 'ㅛ'],
  'ラ': ['ㄹ', 'ㅏ'], 'リ': ['ㄹ', 'ㅣ'], 'ル': ['ㄹ', 'ㅜ'], 'レ': ['ㄹ', 'ㅔ'], 'ロ': ['ㄹ', 'ㅗ'],
  'ワ': ['ㅇ', 'ㅘ'], 'ヲ': ['ㅇ', 'ㅗ'], 'ヴ': ['ㅂ', 'ㅜ'],
}
const L = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const V = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ'
const T = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
// 작은 ャュョ: 앞 음절 모음을 ㅑㅠㅛ 로 바꾼다(チャ→챠). 한국 표기 관행(차)과의 차이는 비교 때 loosen() 으로 흡수한다.
const SMALL_Y: Record<string, string> = { 'ャ': 'ㅑ', 'ュ': 'ㅠ', 'ョ': 'ㅛ' }

/** 가타카나/히라가나 읽기를 한글로 옮긴다(이름 비교용 근사). 가나가 아닌 글자는 버린다. */
export function kanaToHangul(kana: string): string {
  const syl: { l: string; v: string; t: string }[] = []
  for (const raw of kana.normalize('NFKC')) {
    const code = raw.charCodeAt(0)
    const c = code >= 0x3041 && code <= 0x3096 ? String.fromCharCode(code + 0x60) : raw // 히라가나 → 가타카나
    const prev = syl[syl.length - 1]
    // 장음 표기 생략(표기법): オウ·ョウ·ウウ의 ウ, エイ의 イ (예: ショウ→쇼, セイ→세)
    if (prev && !prev.t && ((c === 'ウ' && 'ㅗㅛㅜㅠ'.includes(prev.v)) || (c === 'イ' && prev.v === 'ㅔ'))) continue
    if (ROW[c]) { const [l, v] = ROW[c]; syl.push({ l, v, t: '' }) }
    else if (SMALL_Y[c] && prev) prev.v = SMALL_Y[c]
    else if (c === 'ン' && prev && !prev.t) prev.t = 'ㄴ'
    else if (c === 'ッ' && prev && !prev.t) prev.t = 'ㅅ'
    // ー(장음)·기타 기호는 표기에서 생략한다
  }
  return syl.map(({ l, v, t }) => String.fromCharCode(0xac00 + (L.indexOf(l) * 21 + V.indexOf(v)) * 28 + T.indexOf(t))).join('')
}
// 한국어 표기 관행 차이(챠/차, 츄/추, 쵸/초, 쟈/자, 쥬/주, 죠/조) 흡수
const loosen = (s: string) => s.replace(/챠/g, '차').replace(/츄/g, '추').replace(/쵸/g, '초').replace(/쟈/g, '자').replace(/쥬/g, '주').replace(/죠/g, '조')

/** 가게 이름 비교에서 근거로 쓰지 않는 장르어(음역 결과 기준) */
const GENRE_WORDS = new Set(['라멘', '스시', '우동', '소바', '카레', '야키니쿠', '돈카츠', '규카츠', '쿠시카츠', '이자카야', '카페', '바', '쇼쿠도'])

/** Google 이름과 Hot Pepper 가게가 같은 이름인지: 원문 비교 또는 읽기(가나)를 한글로 옮겨 비교. */
export function sameShopName(googleName: string, h: Pick<HotPepperShop, 'name' | 'kana'>): boolean {
  if (sameName(googleName, h.name)) return true
  if (!h.kana) return false
  const ko = loosen(kanaToHangul(h.kana))
  if (ko.length < 2) return false
  // 짧은 읽기(4글자 미만)는 포함 비교가 아무 가게에나 맞으므로(예: すし→'스시'가 '스시로'에 포함),
  // 장르어가 아니고 Google 이름의 한 단어와 정확히 같을 때만 인정한다(예: '오코노미야키 미즈노' ⇄ ミヅノ).
  if (ko.length < 4) {
    if (GENRE_WORDS.has(ko)) return false
    return loosen(googleName).split(/\s+/).some(t => nameKey(t) === nameKey(ko))
  }
  return sameName(loosen(googleName), ko)
}

export type Mixed<G> = { google?: G; hp?: HotPepperShop }

/**
 * Google 목록 순서를 유지하며 Hot Pepper 가게를 덧입히고, 짝이 없는 Hot Pepper 가게는 뒤에 붙인다.
 * 매칭 규칙: 이름(원문 또는 가나 읽기 음역)이 같고 MIX_NAME_M 이내일 때만. 좌표가 가깝다는 이유만으로는 합치지 않는다
 * (같은 건물의 다른 가게·같은 체인의 다른 지점 오병합 방지). 한 가게는 한 번만 짝이 된다(가까운 쌍 우선).
 */
export function mixShops<G extends { id: string; name: string; lat: number; lng: number }>(google: readonly G[], hp: readonly HotPepperShop[]): Mixed<G>[] {
  const pair = new Map<number, number>() // google index → hp index
  const used = new Set<number>()
  const cands: { g: number; h: number; d: number }[] = []
  google.forEach((g, gi) => hp.forEach((h, hi) => {
    if (typeof h.lat !== 'number' || typeof h.lng !== 'number') return
    const d = meters(g, { lat: h.lat, lng: h.lng })
    if (d <= MIX_NAME_M && sameShopName(g.name, h)) cands.push({ g: gi, h: hi, d })
  }))
  cands.sort((a, b) => a.d - b.d).forEach(({ g, h }) => { if (!pair.has(g) && !used.has(h)) { pair.set(g, h); used.add(h) } })
  return [
    ...google.map((g, gi) => (pair.has(gi) ? { google: g, hp: hp[pair.get(gi)!] } : { google: g })),
    ...hp.filter((_, hi) => !used.has(hi)).map(h => ({ hp: h })),
  ]
}

// ───────── 목록 필터·정렬 (트리플 맛집 목록의 '추천순 ▾ / 영업중' 칩에 대응) ─────────
export type MixSort = 'recommended' | 'rating' | 'reviews'
/** 음식 종류: 일치 판정 키워드(한·일·영)와 Google 장소 타입 */
export type FoodKind = { words: readonly string[]; types?: readonly string[] }
type GoogleLike = { id: string; name: string; rating?: number; ratingCount?: number; openNow?: boolean; status?: 'closed' | 'temp'; types?: string[]; cuisineLabel?: string; gist?: { text: string } }

/** 조합 항목이 고른 음식 종류와 맞는지(이름·장르·소개·Google 타입 근거). */
export function mixedMatchesKind(m: Mixed<GoogleLike>, kind?: FoodKind): boolean {
  return matchesKind([m.google?.name, m.google?.cuisineLabel, m.google?.gist?.text, m.hp?.name, m.hp?.kana, m.hp?.genre, m.hp?.catch], m.google?.types, kind)
}

/**
 * 조합 목록을 거르고 정렬한다(받아 온 후보 전체 기준). 원본 배열은 바꾸지 않는다.
 * - recommended: ranking.ts 의 rankRecommended(음식 종류 일치 → 경험적 베이즈 보정 평점). 폐업은 뺀다.
 * - rating / reviews: Google 평점·평가 수 내림차순. 값이 없는 항목(Hot Pepper 단독 등)은 이름순으로 뒤에 둔다.
 * - openOnly: Google 이 '지금 영업 중'이라고 확인한 곳만. 영업 여부를 모르는 곳은 숨긴다.
 */
export function arrangeMixed<G extends GoogleLike>(items: readonly Mixed<G>[], sort: MixSort, openOnly: boolean, kind?: FoodKind): Mixed<G>[] {
  const list = (openOnly ? items.filter(m => m.google?.openNow === true) : [...items]).filter(m => m.google?.status !== 'closed')
  const keyOf = (m: Mixed<G>) => m.google?.id ?? 'hp:' + m.hp!.id
  const nameOf = (m: Mixed<G>) => m.google?.name ?? m.hp!.name
  if (sort === 'recommended') {
    return rankRecommended(list.map(m => ({
      item: m, key: keyOf(m), name: nameOf(m),
      ratings: m.google?.rating != null && m.google.ratingCount ? { google: { value: m.google.rating, count: m.google.ratingCount } } : {},
      kindMatch: mixedMatchesKind(m, kind),
      ...(m.google?.status ? { status: m.google.status } : {}),
    }))).map(r => r.item)
  }
  const val = (m: Mixed<G>) => (sort === 'rating' ? m.google?.rating : m.google?.ratingCount)
  return list.sort((a, b) => {
    const x = val(a), y = val(b)
    if (x == null || y == null) return (x == null ? 1 : 0) - (y == null ? 1 : 0) || nameOf(a).localeCompare(nameOf(b), 'ko') || keyOf(a).localeCompare(keyOf(b))
    return y - x || nameOf(a).localeCompare(nameOf(b), 'ko') || keyOf(a).localeCompare(keyOf(b))
  })
}
