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
