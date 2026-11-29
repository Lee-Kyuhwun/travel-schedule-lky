/**
 * @file api/v1/hotpepper/route.ts — Hot Pepper Gourmet 검색 프록시(서버 전용)
 *
 * 역할: 브라우저에서 API 키를 숨기고, 로그인 사용자만 Hot Pepper를 조회하게 한다.
 *       `mode=food`는 기본 추천 20건 + 음식 종류별 검색 8회를 서버에서 합쳐 중복을 제거한다.
 *       브라우저 요청은 1회이고, 합친 결과를 5분 동안 서버 메모리에만 캐시한다.
 * 의존성: `lib/supabase/server`(로그인 확인), Hot Pepper Gourmet API.
 * 데이터 흐름: GET lat/lng/range[/mode=food] → 로그인 확인 → 메모리 캐시 → Hot Pepper 호출 → {shops,total,start}.
 * Java 대응: @RestController + WebClient. 외부 API 키는 서버 설정값으로만 둔다.
 * 정책: Hot Pepper 데이터는 DB에 저장하지 않는다. 캐시는 24시간 이내 갱신 조건을 지키기 위해 5분 TTL.
 *       화면에는 출처 표기가 필요하다(`HpCredit`·`HotPepperTab`).
 */

import { NextResponse } from 'next/server'
import { createClient } from '../../../../lib/supabase/server'
import { FOOD_KEYWORDS, type HotPepperResult, type HotPepperShop } from '../../../../hotpepper'

const ENDPOINT = 'https://webservice.recruit.co.jp/hotpepper/gourmet/v1/'
const CACHE_MS = 5 * 60 * 1000
const CACHE_MAX = 100
const cache = new Map<string, { at: number; data: HotPepperResult }>()

const noStore = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

const asObject = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
const asText = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
const asNumber = (v: unknown) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v)
    return Number.isFinite(n) ? n : undefined
  }
  return undefined
}
const secureUrl = (v: unknown) => {
  const s = asText(v)
  return s ? s.replace(/^http:\/\//i, 'https://') : undefined
}
const pick = (...values: (string | undefined)[]) => values.find(v => !!v)

/** Hot Pepper의 중첩 응답을 화면용 최소 필드로 바꾼다. */
function toShop(v: unknown): HotPepperShop | null {
  const s = asObject(v)
  if (!s) return null
  const id = asText(s.id)
  const name = asText(s.name)
  if (!id || !name) return null

  const genre = asObject(s.genre)
  const subGenre = asObject(s.sub_genre)
  const budget = asObject(s.budget)
  const photo = asObject(s.photo)
  const pc = photo ? asObject(photo.pc) : null
  const urls = asObject(s.urls)
  const lat = asNumber(s.lat)
  const lng = asNumber(s.lng)

  const shop: HotPepperShop = { id, name }
  // 가게명 읽기(가타카나). 한국어 음역과 Google 이름 비교에 쓴다.
  const kana = asText(s.name_kana)
  if (kana) shop.kana = kana
  const address = asText(s.address)
  if (address) shop.address = address
  if (lat !== undefined) shop.lat = lat
  if (lng !== undefined) shop.lng = lng
  const genreName = genre ? asText(genre.name) : ''
  if (genreName) shop.genre = genreName
  const subGenreName = subGenre ? asText(subGenre.name) : ''
  if (subGenreName) shop.subGenre = subGenreName
  const budgetName = budget ? pick(asText(budget.name), asText(budget.average)) : ''
  if (budgetName) shop.budget = budgetName
  const catchText = asText(s.catch)
  if (catchText) shop.catch = catchText
  const open = asText(s.open)
  if (open) shop.open = open
  const close = asText(s.close)
  if (close) shop.close = close
  const station = asText(s.station_name)
  if (station) shop.station = station
  const lunch = asText(s.lunch)
  if (lunch) shop.lunch = lunch
  const course = asText(s.course)
  if (course) shop.course = course
  const freeDrink = asText(s.free_drink)
  if (freeDrink) shop.freeDrink = freeDrink
  const freeFood = asText(s.free_food)
  if (freeFood) shop.freeFood = freeFood
  const privateRoom = asText(s.private_room)
  if (privateRoom) shop.privateRoom = privateRoom
  const partyCapacity = asNumber(s.party_capacity)
  if (partyCapacity !== undefined) shop.partyCapacity = partyCapacity
  const photoUrl = pc ? pick(secureUrl(pc.l), secureUrl(pc.m), secureUrl(pc.s)) : undefined
  if (photoUrl) shop.photo = photoUrl
  const url = urls ? secureUrl(urls.pc) : undefined
  if (url) shop.url = url
  return shop
}

/** Hot Pepper 본문 오류를 포함해 응답을 HotPepperResult 로 만든다. */
function parseResults(json: unknown, fallbackStart: number): HotPepperResult {
  const root = asObject(json)
  const results = root ? asObject(root.results) : null
  if (!results) throw new Error('Hot Pepper 응답을 읽지 못했어요.')

  const errorRaw = results.error
  const errorObj = Array.isArray(errorRaw) ? asObject(errorRaw[0]) : asObject(errorRaw)
  if (errorObj) throw new Error(asText(errorObj.message) || 'Hot Pepper API 오류가 발생했어요.')

  const rawShops = Array.isArray(results.shop) ? results.shop : results.shop ? [results.shop] : []
  const shops = rawShops.map(toShop).filter((s): s is HotPepperShop => !!s)
  return {
    shops,
    total: Math.max(shops.length, asNumber(results.results_available) ?? 0),
    start: asNumber(results.results_start) ?? fallbackStart,
  }
}

/** 외부 Hot Pepper API 1회 호출. base 에는 key·format·좌표·범위·정렬이 들어 있다. */
async function fetchUpstream(
  base: URLSearchParams,
  opts: { count: number; start: number; keyword?: string },
): Promise<HotPepperResult> {
  const params = new URLSearchParams(base)
  params.set('count', String(opts.count))
  params.set('start', String(opts.start))
  if (opts.keyword) params.set('keyword', opts.keyword)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 8000)
  try {
    const res = await fetch(`${ENDPOINT}?${params.toString()}`, { cache: 'no-store', signal: controller.signal })
    if (!res.ok) throw new Error('Hot Pepper API에 연결하지 못했어요.')
    return parseResults(await res.json(), opts.start)
  } finally {
    clearTimeout(timer)
  }
}

export async function GET(req: Request) {
  // 서버 키를 보호하기 위해 로그인 사용자만 허용한다. 키 설정 여부보다 먼저 확인한다.
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return noStore({ error: 'unauthorized' }, 401)
  } catch {
    return noStore({ error: 'auth_unavailable', message: '로그인 상태를 확인하지 못했어요.' }, 503)
  }

  // 키가 없으면 화면이 설정 안내를 보여줄 수 있게 명시적으로 503을 돌려준다.
  const key = process.env.HOTPEPPER_API_KEY?.trim()
  if (!key) {
    return noStore({ error: 'not_configured', message: 'HOTPEPPER_API_KEY가 설정되지 않았습니다.' }, 503)
  }

  const url = new URL(req.url)
  const mode = url.searchParams.get('mode') === 'food' ? 'food' : 'search'
  const lat = asNumber(url.searchParams.get('lat'))
  const lng = asNumber(url.searchParams.get('lng'))
  const range = Number(url.searchParams.get('range') ?? '3')
  // Hot Pepper 는 1회 최대 100건. 단일 검색은 화면이 전체 후보를 한 번에 받아 정렬한 뒤 잘라 보여준다.
  const count = Math.min(100, Math.max(1, Number(url.searchParams.get('count') ?? '20')))
  const start = Math.max(1, Number(url.searchParams.get('start') ?? '1'))
  const keyword = (url.searchParams.get('keyword') ?? '').trim().slice(0, 80)

  if (
    lat === undefined || lng === undefined ||
    lat < -90 || lat > 90 || lng < -180 || lng > 180 ||
    !Number.isInteger(range) || range < 1 || range > 5 ||
    !Number.isInteger(count) || !Number.isInteger(start)
  ) {
    return noStore({ error: 'bad_request', message: '검색 좌표나 범위가 올바르지 않아요.' }, 400)
  }

  // ~100m 단위로 키를 묶어 지도가 조금 움직여도 같은 결과를 재사용한다.
  const cacheKey = mode === 'food'
    ? `${lat.toFixed(3)}:${lng.toFixed(3)}:${range}:food`
    : `${lat.toFixed(3)}:${lng.toFixed(3)}:${range}:${keyword}:${count}:${start}`
  const hit = cache.get(cacheKey)
  if (hit && Date.now() - hit.at < CACHE_MS) return noStore(hit.data)

  const base = new URLSearchParams({
    key,
    format: 'json',
    lat: String(lat),
    lng: String(lng),
    range: String(range),
    order: '4',
  })

  try {
    let data: HotPepperResult
    if (mode === 'food') {
      // 기본 추천 20 + 음식 종류별 12건. 서버에서 9회 호출하지만 브라우저는 1회만 기다린다.
      const queries: { keyword?: string; count: number }[] = [
        { count: 20 },
        ...FOOD_KEYWORDS.map(keyword => ({ keyword, count: 12 })),
      ]
      const settled = await Promise.allSettled(queries.map(q => fetchUpstream(base, { count: q.count, start: 1, ...(q.keyword ? { keyword: q.keyword } : {}) })))
      const seen = new Set<string>()
      const shops: HotPepperShop[] = []
      for (const result of settled) {
        if (result.status !== 'fulfilled') continue
        for (const shop of result.value.shops) {
          if (seen.has(shop.id)) continue
          seen.add(shop.id)
          shops.push(shop)
        }
      }
      if (!shops.length) {
        const rejected = settled.find((r): r is PromiseRejectedResult => r.status === 'rejected')
        throw rejected?.reason instanceof Error ? rejected.reason : new Error('Hot Pepper 정보를 불러오지 못했어요.')
      }
      data = { shops, total: shops.length, start: 1 }
    } else {
      data = await fetchUpstream(base, { count, start, ...(keyword ? { keyword } : {}) })
    }

    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value
      if (oldest) cache.delete(oldest)
    }
    cache.set(cacheKey, { at: Date.now(), data })
    return noStore(data)
  } catch (e) {
    return noStore({ error: 'upstream_error', message: e instanceof Error ? e.message : 'Hot Pepper API에 연결하지 못했어요.' }, 502)
  }
}
