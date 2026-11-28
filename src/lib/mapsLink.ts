/**
 * @file mapsLink.ts — Google Maps 공유 링크 해석 (순수 함수)
 *
 * 역할: 허용된 Google 지도 링크에서 Place ID·장소명·좌표·지도 중심을 꺼내고,
 *       검색 결과·길찾기·공유 목록처럼 장소가 아닌 링크를 구분한다.
 * 의존성: 없음(URL 표준 API만 사용). 서버 라우트와 클라이언트가 같은 규칙을 쓴다.
 * 데이터 흐름: 붙여넣은 텍스트 → extractMapsUrl → parseMapsUrl → 힌트 → 서버/Place API.
 * Java 대응: URL을 파싱하는 값 객체 + 정적 유틸리티. 네트워크 호출은 하지 않는다.
 * 학습 문법: 판별 유니온, URL/URLSearchParams, 정규식, 옵셔널 체이닝, try/catch.
 */

export type LatLng = { lat: number; lng: number }

/** 지도 링크의 용도. place 만 장소로 자동 인식할 수 있다. */
export type MapsLinkKind = 'place' | 'search' | 'directions' | 'shortlist' | 'map'

export type ParsedMapsLink = {
  kind: MapsLinkKind | 'redirect' | 'invalid'
  /** 사용자가 붙여넣은 원문(정규화 전) */
  sourceUrl: string
  /** 단축 링크를 따라간 뒤의 URL. 아직 따라가지 않았으면 sourceUrl 과 같다. */
  resolvedUrl: string
  /** 공식 Maps URL의 query_place_id / place_id, 또는 query=place_id:... */
  placeId?: string
  /** URL 경로나 query 에서 확인한 장소명(원문 언어) */
  name?: string
  /** 실제 장소 좌표. Google 데이터의 !3d/!4d 또는 query 좌표만 해당한다. */
  lat?: number
  lng?: number
  /** 지도 화면 중심(@lat,lng). 장소 좌표로 쓰면 안 된다. */
  center?: LatLng
  /** 사용자에게 보여줄 안내(장소가 아닌 링크·정보 부족) */
  message?: string
}

const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|co\.[a-z]{2}|com\.[a-z]{2}|[a-z]{2,3})$/i
const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl'])
const MAX_URL_LENGTH = 2048

/** Google 지도 공유에 쓰이는 도메인인지. goo.gl 은 /maps/ 경로만 허용한다. */
export function isAllowedMapsHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '')
  if (SHORT_HOSTS.has(host)) return true
  return GOOGLE_HOST.test(host)
}

/** Place ID는 영문·숫자·-·_ 조합이다. 길이만으로 다른 문자열과 구분한다. */
export function isPlaceId(value: string | null | undefined): value is string {
  return !!value && /^[A-Za-z0-9_-]{10,300}$/.test(value)
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    return value.replace(/\+/g, ' ')
  }
}

function cleanName(value: string | null | undefined): string | undefined {
  if (!value) return undefined
  let name = decode(value)
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*[-–—]\s*Google\s*Maps\s*$/i, '')
    .trim()
  // Android 공유 링크는 경로에 "장소명 + 도로명 주소"를 함께 넣는다.
  // 번지(12-7)나 우편번호(〒) 앞에서 잘라 검색어와 제목에 주소가 섞이지 않게 한다.
  const addressAt = name.search(/\s+(?=(?:\d{1,4}(?:-\d{1,4})+|\d{1,4}\s+Chome(?:-\d+)*|〒)\s?)/i)
  if (addressAt > 0) name = name.slice(0, addressAt)
  return name.slice(0, 200).trim() || undefined
}

/** 위경도 문자열 하나를 검사한다. */
export function parseCoordinate(value: string | null | undefined): number | undefined {
  if (!value) return undefined
  const n = Number(value)
  return Number.isFinite(n) ? n : undefined
}

function pointOf(lat: number | undefined, lng: number | undefined): LatLng | undefined {
  if (lat == null || lng == null) return undefined
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return undefined
  return { lat, lng }
}

/** `34.6937,135.5023` 같은 query 좌표. */
function coordinateQuery(value: string): LatLng | undefined {
  const m = value.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
  return m ? pointOf(Number(m[1]), Number(m[2])) : undefined
}

/** Google Maps 데이터 문자열의 실제 장소 좌표(!3d 위도, !4d 경도). */
function placePointInData(value: string): LatLng | undefined {
  const m = value.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/)
  if (!m) return undefined
  return pointOf(Number(m[1]), Number(m[2]))
}

/** URL 경로의 @위도,경도(지도 중심). */
function centerInPath(pathname: string): LatLng | undefined {
  const m = pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/)
  if (!m) return undefined
  return pointOf(Number(m[1]), Number(m[2]))
}

function unsupported(kind: MapsLinkKind, sourceUrl: string, resolvedUrl: string, message: string): ParsedMapsLink {
  return { kind, sourceUrl, resolvedUrl, message }
}

/**
 * Google Maps URL 하나를 해석한다. 네트워크를 호출하지 않으므로 단축 URL은
 * `kind: 'redirect'`로만 알려 주고, 실제 리다이렉트는 서버가 안전하게 따라간다.
 */
export function parseMapsUrl(input: string): ParsedMapsLink {
  const sourceUrl = input.trim()
  if (!sourceUrl || sourceUrl.length > MAX_URL_LENGTH) {
    return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: '링크가 너무 길거나 비어 있어요.' }
  }

  let url: URL
  try {
    url = new URL(sourceUrl)
  } catch {
    return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: '올바른 URL 형식이 아니에요.' }
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: 'http(s) 링크만 붙여넣을 수 있어요.' }
  }
  if (url.username || url.password) {
    return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: '사용자 정보가 포함된 링크는 처리할 수 없어요.' }
  }
  // 기본 포트 외의 포트는 SSRF 위험을 줄이기 위해 거부한다.
  if (url.port && url.port !== '443' && url.port !== '80') {
    return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: '허용되지 않은 포트의 링크예요.' }
  }
  if (!isAllowedMapsHost(url.hostname)) {
    return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: 'Google 지도 링크만 붙여넣을 수 있어요.' }
  }

  const host = url.hostname.toLowerCase()
  if (SHORT_HOSTS.has(host)) {
    if (host === 'goo.gl' && !url.pathname.startsWith('/maps/')) {
      return { kind: 'invalid', sourceUrl, resolvedUrl: sourceUrl, message: 'Google 지도 공유 링크가 아니에요.' }
    }
    return { kind: 'redirect', sourceUrl, resolvedUrl: sourceUrl }
  }

  const segments = url.pathname.split('/').filter(Boolean).map(decode)
  const actionAt = segments.findIndex(s => s === 'place' || s === 'search' || s === 'dir' || s === 'dirs')
  const action = actionAt >= 0 ? segments[actionAt] : undefined
  const query = url.searchParams.get('query') ?? url.searchParams.get('q') ?? ''
  const queryPlaceId = url.searchParams.get('query_place_id') ?? url.searchParams.get('place_id')
  const placeIdFromQuery = query.toLowerCase().startsWith('place_id:')
    ? query.slice('place_id:'.length).trim()
    : undefined
  const placeId = [queryPlaceId, placeIdFromQuery].find(v => isPlaceId(v)) ?? undefined

  // 경로의 장소명: /maps/place/<이름>/@...
  let pathName: string | undefined
  let pathCoord: LatLng | undefined
  if (action === 'place' && actionAt >= 0) {
    const next = segments[actionAt + 1]
    if (next && !next.startsWith('@') && !next.startsWith('data=')) {
      // 경로에 이름 대신 좌표만 있는 링크는 장소명으로 쓰지 않는다.
      pathCoord = coordinateQuery(next)
      if (!pathCoord) pathName = cleanName(next)
    }
  }

  // 공식 검색 URL은 query_place_id 가 있으면 특정 장소를 가리킨다.
  if (action === 'dir' || action === 'dirs') {
    return unsupported('directions', sourceUrl, url.toString(), '길찾기 링크예요. 장소 상세 페이지의 공유 링크를 붙여넣어 주세요.')
  }
  if (action === 'search' && !placeId) {
    return unsupported('search', sourceUrl, url.toString(), '검색 결과 링크예요. 특정 장소의 공유 링크를 붙여넣어 주세요.')
  }
  if (!action && !placeId) {
    if (query) return unsupported('search', sourceUrl, url.toString(), '검색 결과 링크예요. 특정 장소의 공유 링크를 붙여넣어 주세요.')
    return unsupported('map', sourceUrl, url.toString(), '지도 화면 링크예요. 장소를 연 뒤 공유 링크를 복사해 주세요.')
  }

  const text = decode(url.pathname + url.search)
  const actual = placePointInData(text)
  const center = centerInPath(url.pathname)
  const queryPoint = query ? coordinateQuery(query) : undefined
  const pathPoint = actual ?? queryPoint ?? pathCoord

  // query 가 일반 검색어(예: restaurants in seattle)면 장소명으로 쓰지 않는다.
  const queryName = query && !query.toLowerCase().startsWith('place_id:') && !coordinateQuery(query)
    ? cleanName(query)
    : undefined
  const name = pathName ?? queryName

  if (!placeId && !name && !pathPoint) {
    return unsupported('map', sourceUrl, url.toString(), '장소 이름이나 좌표를 찾지 못했어요. 장소 상세 페이지의 공유 링크를 사용해 주세요.')
  }
  if (!placeId && !name && pathPoint) {
    return unsupported('map', sourceUrl, url.toString(), '좌표만 있는 링크는 장소를 확정할 수 없어요. 장소명이 포함된 공유 링크를 사용해 주세요.')
  }

  return {
    kind: 'place',
    sourceUrl,
    resolvedUrl: url.toString(),
    ...(placeId ? { placeId } : {}),
    ...(name ? { name } : {}),
    ...(pathPoint ? { lat: pathPoint.lat, lng: pathPoint.lng } : {}),
    ...(center ? { center } : {}),
  }
}

/**
 * 공유 텍스트에서 첫 Google 지도 URL을 꺼낸다.
 * Android 공유는 url 파라미터가 비고 text 안에 URL만 들어오는 경우가 많다.
 */
export function extractMapsUrl(value: string): string | undefined {
  const text = value.trim()
  if (!text) return undefined
  const direct = text.match(/https?:\/\/[^\s<>"']+/i)?.[0]
  if (direct) {
    const cleaned = direct.replace(/[),.;!?]+$/, '')
    return cleaned
  }
  // 프로토콜 없이 붙여넣은 경우(예: maps.app.goo.gl/abc)도 허용한다.
  const bare = text.match(/(?:^|\s)((?:maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.|maps\.)?google\.[a-z.]+)\/\S+)/i)?.[1]
  return bare ? `https://${bare.replace(/[),.;!?]+$/, '')}` : undefined
}
