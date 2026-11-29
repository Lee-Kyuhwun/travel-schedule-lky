/**
 * @file discoveryOsm.ts — OpenStreetMap(Overpass) 응답 → 발견 카탈로그 행 (순수 함수)
 *
 * 역할: 수집 스크립트와 단위 테스트가 같이 쓰는 파싱·정규화·중복 제거 규칙을 한곳에 둔다.
 * 의존성: `logic.ts` 의 거리 함수만 쓴다(브라우저·Supabase 의존 없음).
 * 데이터 흐름: Overpass JSON → parseOverpass() → OsmPlace[] → scripts/collect-discovery.mjs → Supabase.
 * 정책:
 *  - OSM 데이터는 ODbL 1.0 이다. 저장·표시할 때 `© OpenStreetMap contributors` 출처와 라이선스를 함께 남긴다.
 *  - 이름·좌표·음식 종류 같은 OSM 태그만 쓴다. 평점·리뷰·인기도를 만들지 않는다.
 *  - 같은 가게가 node/way 로 중복 등록된 경우 이름이 같고 80m 안일 때만 합친다(다른 지점 오병합 방지).
 * Java 대응: 외부 응답 DTO → 도메인 값 객체 변환기. 상태가 없는 static 유틸.
 */

import { distance } from './logic.ts'

export type CityId = 'osaka' | 'kyoto' | 'nara'
export type OsmKind = 'node' | 'way' | 'relation'

export type OsmElement = {
  type: OsmKind
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

/** Overpass bbox 순서: [south, west, north, east]. */
export type Bbox = [number, number, number, number]

/** 타일 분할 설정. maxSpanDeg 는 위도/경도 한 변의 최대 길이(도 단위)다. */
export type TileSplitOptions = {
  /** 타일 한 변 최대 길이. 기본 0.04도면 오사카 같은 큰 bbox도 안정적으로 쪼갠다. */
  maxSpanDeg?: number
}

export type CityConfig = {
  id: CityId
  name: string
  /** Overpass bbox: south, west, north, east */
  bbox: [number, number, number, number]
  center: { lat: number; lng: number }
  /** 좌표를 가장 가까운 권역에 배정하기 위한 기준점. 행정 경계가 아니라 화면의 지역 이름이다. */
  areas: { name: string; lat: number; lng: number }[]
}

export const DISCOVERY_CITIES: readonly CityConfig[] = [
  {
    id: 'osaka', name: '오사카', bbox: [34.60, 135.40, 34.76, 135.56], center: { lat: 34.6937, lng: 135.5023 },
    areas: [
      { name: '미나미', lat: 34.6687, lng: 135.5013 },
      { name: '키타', lat: 34.7053, lng: 135.4904 },
      { name: '신세카이·덴노지', lat: 34.6525, lng: 135.5063 },
      { name: '오사카성', lat: 34.6873, lng: 135.5259 },
      { name: '베이 에어리어', lat: 34.6545, lng: 135.4290 },
    ],
  },
  {
    id: 'kyoto', name: '교토', bbox: [34.93, 135.68, 35.07, 135.83], center: { lat: 35.0116, lng: 135.7681 },
    areas: [
      { name: '히가시야마', lat: 34.9949, lng: 135.7850 },
      { name: '가와라마치', lat: 35.0050, lng: 135.7650 },
      { name: '기타야마', lat: 35.0394, lng: 135.7292 },
      { name: '아라시야마', lat: 35.0170, lng: 135.6713 },
      { name: '후시미', lat: 34.9671, lng: 135.7727 },
      { name: '교토역', lat: 34.9858, lng: 135.7588 },
      { name: '시조·오미야', lat: 35.0037, lng: 135.7488 },
    ],
  },
  {
    id: 'nara', name: '나라', bbox: [34.64, 135.78, 34.72, 135.87], center: { lat: 34.6851, lng: 135.8048 },
    areas: [
      { name: '나라 공원', lat: 34.6851, lng: 135.8430 },
      { name: '나라마치', lat: 34.6811, lng: 135.8296 },
      { name: '오미야', lat: 34.6823, lng: 135.8161 },
    ],
  },
]

export const OSM_ATTRIBUTION = '© OpenStreetMap contributors · ODbL 1.0'

/** 음식 종류 표시 이름. OSM cuisine 값은 세미콜론으로 여러 개가 올 수 있다. */
const CUISINE_LABELS: Readonly<Record<string, string>> = {
  ramen: '라멘', sushi: '스시', okonomiyaki: '오코노미야키', takoyaki: '다코야키', kushikatsu: '쿠시카츠',
  udon: '우동', soba: '소바', yakiniku: '야키니쿠', tonkatsu: '돈카츠', gyukatsu: '규카츠',
  curry: '카레', tempura: '덴푸라', unagi: '장어', eel: '장어', sukiyaki: '스키야키', shabu_shabu: '샤부샤부',
  fugu: '복어', izakaya: '이자카야', japanese: '일식', korean: '한식', chinese: '중식', italian: '이탈리안',
  french: '프렌치', cafe: '카페', coffee_shop: '커피', dessert: '디저트', bakery: '베이커리',
  ice_cream: '아이스크림', bubble_tea: '버블티', vietnamese: '베트남', thai: '태국', indian: '인도',
  nepalese: '네팔', hamburger: '버거', pizza: '피자', pasta: '파스타', seafood: '해산물',
  steak_house: '스테이크', yoshoku: '요쇼쿠', oden: '오뎅', yakitori: '야키토리', motsunabe: '모츠나베',
  horumon: '호르몬', kappo: '갓포', kaiseki: '가이세키', bar: '바', pub: '펍', regional: '향토 요리', local: '향토 요리',
}

/**
 * 도시별 향토 음식으로 볼 수 있는 OSM cuisine 값. 라멘·야키니쿠처럼 전국 음식은 넣지 않는다.
 * Kyoto/Nara 는 OSM 에 향토 요리를 뜻하는 `regional` 태그가 있어 함께 쓴다(표본이 적다).
 */
export const LOCAL_CUISINES: Readonly<Record<CityId, ReadonlySet<string>>> = {
  osaka: new Set(['okonomiyaki', 'takoyaki', 'kushikatsu', 'udon', 'soba', 'fugu', 'local']),
  kyoto: new Set(['regional', 'soba', 'udon', 'okonomiyaki', 'takoyaki']),
  nara: new Set(['regional', 'soba', 'udon', 'okonomiyaki']),
}
export const localCuisinesFor = (city: CityId): ReadonlySet<string> => LOCAL_CUISINES[city]

export type OsmPlace = {
  placeKey: string
  city: CityId
  kind: 'food' | 'cafe' | 'dessert' | 'sight' | 'shopping'
  nameKo: string
  nameJa: string
  area: string
  tag: string
  intro: string
  lat: number
  lng: number
  cuisine: string | null
  /** OSM price_range=cheap 같은 공개 가격대 태그. 실제 메뉴 가격이 아니라 가격대 신호다. */
  priceRange: string | null
  website: string | null
  /** OSM wikipedia 태그(예: ja:大阪城). 사진 출처 확인용이며 없으면 null. */
  wiki: string | null
  sourceLabel: string
  sourceUrl: string
  sourceLicense: string
  sourceCheckedAt: string
  osmType: OsmKind
  osmId: number
  /** 중복 후보 중 태그가 많은 행을 남기기 위한 내부 값(DB에 저장하지 않는다). */
  richness: number
  /** OSM 주소 태그를 정리한 표시용 문자열. 없으면 생략. */
  address?: string
  /** OSM opening_hours 원문. 태그가 있을 때만 넣고, 절대 추정/생성하지 않는다. */
  openingHours?: string
  /** OSM phone/contact:phone 원문 정리값. */
  phone?: string
  /** OSM brand 태그. 체인 지점 구분 근거로 쓴다. */
  brand?: string
  /** 명시적 폐업/비활성 태그가 있을 때만 true. 추정하지 않는다. */
  closed?: boolean
  /** 내부 중복 판정용 주소 파트(DB/외부 API에 내보내지 않는다). */
  _addrHousenumber?: string
  _addrStreet?: string
}

export type SkippedMergeReason =
  | 'name_conflict'
  | 'branch_conflict'
  | 'distance'
  | 'address_conflict'
  | 'contact_conflict'
  | 'weak_evidence'

export type OsmMergeDiagnostic = {
  keptPlaceKey: string
  droppedPlaceKey: string
  keptName: string
  droppedName: string
  keptOsmId: string
  droppedOsmId: string
  distanceM: number
  reason: 'merged_duplicate'
  evidence: string[]
}

export type OsmSkippedMergeDiagnostic = {
  keptPlaceKey: string
  droppedPlaceKey: string
  keptName: string
  droppedName: string
  keptOsmId: string
  droppedOsmId: string
  distanceM: number
  reason: SkippedMergeReason
  evidence: string[]
}

export type OsmParseStats = {
  candidates: number
  named: number
  withCoords: number
  skippedNoName: number
  skippedNoCoords: number
  merged: number
  deduped: number
  /** 병합하지 않은 근접 후보의 이유별 카운트. 기존 필드와 함께 추가된 확장 필드다. */
  skippedMergeReasons: Record<SkippedMergeReason, number>
}

export type OsmParseOptions = {
  /** true면 병합/미병합 근거를 diagnostics에 담는다. 감사 스크립트·테스트용. */
  diagnostics?: boolean
}

export type OsmMergeAuditInput = {
  nameA: string
  nameB: string
  addrA?: string | null
  addrB?: string | null
  latA: number
  lngA: number
  latB: number
  lngB: number
  osmIdA?: string | null
  osmIdB?: string | null
  websiteA?: string | null
  websiteB?: string | null
  phoneA?: string | null
  phoneB?: string | null
}

export type OsmMergeAuditResult = {
  verdict: 'safe' | 'suspect'
  reason: string
  distanceM: number
  signals: string[]
}

/** 감사 보고서용 순수 분류기. 기존 병합 결정과 별개로, 저장된 병합 쌍을 사람이 검토할 수 있게 설명한다. */
export function classifyMergeAudit(input: OsmMergeAuditInput): OsmMergeAuditResult {
  const d = distance({ lat: input.latA, lng: input.lngA }, { lat: input.latB, lng: input.lngB })
  const signals: string[] = [`distance_${d.toFixed(1)}m`]
  const strongNameA = normalizeOsmNameWithBranch(input.nameA)
  const strongNameB = normalizeOsmNameWithBranch(input.nameB)
  const weakNameA = normalizeOsmName(input.nameA)
  const weakNameB = normalizeOsmName(input.nameB)

  if (strongNameA !== strongNameB) {
    signals.push('name_with_branch_differs')
    return { verdict: 'suspect', reason: '지점명/이름이 달라 다른 장소일 수 있음', distanceM: roundCoord(d), signals }
  }
  if (weakNameA !== weakNameB) {
    signals.push('weak_name_differs')
    return { verdict: 'suspect', reason: '정규화 후 이름이 달라 병합 근거가 약함', distanceM: roundCoord(d), signals }
  }
  signals.push('same_name_with_branch')
  if (d > 25) return { verdict: 'suspect', reason: '같은 이름이지만 25m를 넘어 다른 지점 가능성이 큼', distanceM: roundCoord(d), signals }

  const addrA = normalizeAddrPart(input.addrA ?? undefined)
  const addrB = normalizeAddrPart(input.addrB ?? undefined)
  const webA = normalizeAddrPart(cleanWebsite(input.websiteA ?? undefined) ?? undefined)
  const webB = normalizeAddrPart(cleanWebsite(input.websiteB ?? undefined) ?? undefined)
  const phoneA = normalizeAddrPart(cleanPhone(input.phoneA ?? undefined) ?? undefined)
  const phoneB = normalizeAddrPart(cleanPhone(input.phoneB ?? undefined) ?? undefined)

  if (addrA && addrB && addrA !== addrB) {
    signals.push('address_conflict')
    return { verdict: 'suspect', reason: '주소가 달라 다른 지점/장소일 수 있음', distanceM: roundCoord(d), signals }
  }
  if (webA && webB && webA !== webB) {
    signals.push('website_conflict')
    return { verdict: 'suspect', reason: '웹사이트가 달라 다른 장소일 수 있음', distanceM: roundCoord(d), signals }
  }
  if (phoneA && phoneB && phoneA !== phoneB) {
    signals.push('phone_conflict')
    return { verdict: 'suspect', reason: '전화번호가 달라 다른 지점일 수 있음', distanceM: roundCoord(d), signals }
  }

  if (addrA && addrB && addrA === addrB) {
    signals.push('same_address')
    return { verdict: 'safe', reason: '같은 이름 + 같은 주소 + 25m 이내', distanceM: roundCoord(d), signals }
  }
  if (webA && webB && webA === webB) {
    signals.push('same_website')
    return { verdict: 'safe', reason: '같은 이름 + 같은 웹사이트 + 25m 이내', distanceM: roundCoord(d), signals }
  }
  if (phoneA && phoneB && phoneA === phoneB) {
    signals.push('same_phone')
    return { verdict: 'safe', reason: '같은 이름 + 같은 전화번호 + 25m 이내', distanceM: roundCoord(d), signals }
  }
  if (d <= 10 && !addrA && !addrB && !webA && !webB && !phoneA && !phoneB) {
    signals.push('very_close_no_conflict')
    return { verdict: 'safe', reason: '같은 이름 + 10m 이내 + 충돌 신호 없음(동일 OSM 객체 표현 가능성)', distanceM: roundCoord(d), signals }
  }
  signals.push('insufficient_shared_evidence')
  return { verdict: 'suspect', reason: '같은 이름/가까운 거리만으로는 동일 장소를 단정하기 어려움', distanceM: roundCoord(d), signals }
}

export type OverpassRetryDecision = {
  retry: boolean
  waitMs: number
  reason: string
}

export type OverpassRetryOptions = {
  attempt: number
  maxAttempts: number
  baseDelayMs?: number
  maxDelayMs?: number
  random?: () => number
}

/** Retry-After 헤더(초 또는 HTTP-date)를 ms로 파싱한다. 파싱 불가면 null. */
export function parseRetryAfterMs(value: string | null | undefined, nowMs = Date.now()): number | null {
  if (!value) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  if (/^\d+$/.test(trimmed)) {
    const sec = Number(trimmed)
    return Number.isFinite(sec) && sec >= 0 ? sec * 1000 : null
  }
  const dateMs = Date.parse(trimmed)
  if (Number.isNaN(dateMs)) return null
  return Math.max(0, dateMs - nowMs)
}

/**
 * Overpass 응답 상태/오류에 대한 재시도 정책.
 * 400 같은 클라이언트 오류는 재시도하지 않는다. 429/5xx/네트워크는 백오프+지터로 재시도한다.
 */
export function decideOverpassRetry(
  input: { status?: number; error?: unknown; retryAfterMs?: number | null },
  options: OverpassRetryOptions,
): OverpassRetryDecision {
  const { attempt, maxAttempts } = options
  const base = options.baseDelayMs ?? 5_000
  const cap = options.maxDelayMs ?? 120_000
  const rand = options.random ?? Math.random
  if (attempt + 1 >= maxAttempts) return { retry: false, waitMs: 0, reason: 'max_attempts' }

  const status = input.status
  if (typeof status === 'number') {
    if (status === 400 || status === 401 || status === 403 || status === 404 || status === 422) {
      return { retry: false, waitMs: 0, reason: `http_${status}` }
    }
    const retryable = status === 429 || status === 502 || status === 503 || status === 504
    if (!retryable) return { retry: false, waitMs: 0, reason: `http_${status}` }
    const jitter = Math.floor(rand() * Math.min(1000, base))
    const exp = Math.min(cap, base * (2 ** attempt) + jitter)
    const retryAfter = typeof input.retryAfterMs === 'number' && input.retryAfterMs >= 0 ? input.retryAfterMs : 0
    const waitMs = Math.min(cap, Math.max(exp, retryAfter))
    return { retry: true, waitMs, reason: retryAfter > exp ? `retry_after_${status}` : `backoff_${status}` }
  }

  // 상태 코드가 없으면 네트워크/타임아웃 등 일시 오류로 보고 재시도한다.
  const jitter = Math.floor(rand() * Math.min(1000, base))
  const waitMs = Math.min(cap, base * (2 ** attempt) + jitter)
  return { retry: true, waitMs, reason: 'network_error' }
}

export const DEFAULT_OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
] as const

/** 환경변수 문자열에서 허용된 Overpass 엔드포인트만 남긴다. */
export function parseOverpassEndpoints(raw: string | undefined | null): string[] {
  const allowed = new Set(DEFAULT_OVERPASS_ENDPOINTS)
  const items = (raw ?? '').split(',').map(s => s.trim()).filter(Boolean)
  const picked = items.filter(item => allowed.has(item as typeof DEFAULT_OVERPASS_ENDPOINTS[number]))
  return picked.length ? [...new Set(picked)] : [...DEFAULT_OVERPASS_ENDPOINTS]
}

const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/u

/**
 * 이름 비교용 "약한" 정규화: 전각→반각, 소문자, 공백·기호 제거, 흔한 지점 접미사 제거.
 * 그룹핑/검색용이다. 중복 병합 비교에는 지점명을 남기는 normalizeOsmNameWithBranch 를 쓴다.
 * 기존 테스트·호출자 호환을 위해 동작을 유지한다.
 */
export function normalizeOsmName(name: string): string {
  return name.normalize('NFKC').toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/(本店|支店|別館|店)$/u, '')
}

/**
 * 중복 병합 비교용 "강한" 정규화: 지점 접미사(本店/支店/別館/店)를 제거하지 않는다.
 * "이치란 도톤보리점"과 "이치란 본점"은 다른 지점일 수 있으므로 병합 비교에서 구분해야 한다.
 */
export function normalizeOsmNameWithBranch(name: string): string {
  return name.normalize('NFKC').toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
}

/** OSM cuisine 의 일본어·동의어 표기를 규칙에서 쓰는 영문 키로 맞춘다. */
export function canonicalCuisine(cuisine: string | null): string | null {
  if (!cuisine) return null
  const first = cuisine.split(';')[0]?.trim().toLowerCase() ?? ''
  const aliases: Readonly<Record<string, string>> = {
    'たこ焼き': 'takoyaki', 'お好み焼き': 'okonomiyaki', '串カツ': 'kushikatsu', '串かつ': 'kushikatsu',
    'うどん': 'udon', 'そば': 'soba', 'savory_pancakes': 'okonomiyaki', 'お好み焼': 'okonomiyaki',
  }
  return aliases[first] ?? first
}

/** OSM cuisine 값을 표시 이름으로 바꾼다. 모르는 값은 원문을 그대로 쓴다. */
export function cuisineLabel(cuisine: string | null): string {
  const first = canonicalCuisine(cuisine)
  if (!first) return ''
  return CUISINE_LABELS[first] ?? first
}

/** 좌표에서 가장 가까운 화면 권역. 행정동이 아니라 추천을 묶는 표시용 근사값이다. */
export function nearestArea(city: CityConfig, at: { lat: number; lng: number }): string {
  let best = city.areas[0], bestM = Infinity
  for (const area of city.areas) {
    const m = distance(at, area)
    if (m < bestM) { best = area; bestM = m }
  }
  return best?.name ?? city.name
}

/** OSM website/contact:website 를 https URL 로 정리한다. 값이 URL 이 아니면 null. */
export function cleanWebsite(raw: string | undefined): string | null {
  const text = raw?.trim()
  if (!text) return null
  try {
    const url = new URL(text.startsWith('http') ? text : 'https://' + text)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    url.hash = ''
    return url.toString().replace(/^http:/, 'https:')
  } catch {
    return null
  }
}

/** OSM 전화번호를 가볍게 정리한다. 숫자/+/()-/공백 외 문자는 버리고, 너무 짧으면 null. */
export function cleanPhone(raw: string | undefined): string | null {
  const text = raw?.trim().replace(/[^\d+()\-\s]/g, '').replace(/\s+/g, ' ').trim()
  if (!text) return null
  const digits = text.replace(/\D/g, '')
  return digits.length >= 7 ? text : null
}

/** OSM 주소 태그를 한 줄 문자열로 정리한다. 없는 필드는 생략한다. */
export function formatOsmAddress(tags: Record<string, string>): string | undefined {
  // OSM 주소는 국가마다 키 조합이 달라서, 있는 값만 순서대로 붙인다.
  const full = tags['addr:full']?.trim()
  if (full) return full
  const parts = [
    tags['addr:postcode']?.trim(),
    tags['addr:province']?.trim() || tags['addr:state']?.trim(),
    tags['addr:city']?.trim() || tags['addr:district']?.trim() || tags['addr:suburb']?.trim() || tags['addr:quarter']?.trim() || tags['addr:neighbourhood']?.trim(),
    tags['addr:street']?.trim() || tags['addr:block_number']?.trim(),
    tags['addr:housenumber']?.trim() || tags['addr:housename']?.trim(),
  ].filter((part): part is string => Boolean(part))
  return parts.length ? parts.join(' ') : undefined
}

export type OsmAddressParts = {
  housenumber?: string
  street?: string
  full?: string
}

export function getOsmAddressParts(tags: Record<string, string>): OsmAddressParts {
  const housenumber = tags['addr:housenumber']?.trim().toLowerCase() || undefined
  const street = (tags['addr:street'] || tags['addr:block_number'])?.trim().toLowerCase() || undefined
  const full = formatOsmAddress(tags)?.toLowerCase()
  return { housenumber, street, full }
}

/**
 * 명시적 폐업/비활성 태그만 true로 본다.
 * checkdate는 "확인 날짜"일 뿐 폐업 확정이 아니므로 여기서는 폐업 근거로 쓰지 않는다.
 */
export function isExplicitlyClosed(tags: Record<string, string>): boolean {
  if (tags['amenity'] === 'closed' || tags['shop'] === 'closed') return true
  if (tags['disused'] === 'yes' || tags['abandoned'] === 'yes' || tags['closed'] === 'yes') return true
  if (tags['end_date']?.trim()) return true
  // disused:amenity=restaurant, abandoned:shop=* 등은 객체가 폐업/비활성 상태임을 명시한다.
  for (const key of Object.keys(tags)) {
    if (key.startsWith('disused:') || key.startsWith('abandoned:') || key.startsWith('demolished:') || key.startsWith('was:')) return true
  }
  return false
}

/** OSM opening_hours는 태그가 있을 때만 그대로 보존한다. 없으면 undefined(추정 금지). */
export function cleanOpeningHours(raw: string | undefined): string | undefined {
  const text = raw?.trim()
  return text ? text : undefined
}

function roundCoord(value: number): number {
  // 부동소수점 누적 오차를 줄이기 위해 bbox 좌표를 7자리로 고정한다.
  return Math.round(value * 1e7) / 1e7
}

/**
 * 도시 bbox를 maxSpanDeg 이하 타일로 분할한다.
 * Java 대응: 격자 분할 유틸. 결과는 남→북, 서→동 순서로 결정적이다.
 * 경계는 인접 타일이 같은 선을 공유하므로(겹침 없음) 수집 후 placeKey dedup으로 보완한다.
 */
export function splitBbox(bbox: Bbox, options: TileSplitOptions = {}): Bbox[] {
  const maxSpan = options.maxSpanDeg ?? 0.04
  if (!Number.isFinite(maxSpan) || maxSpan <= 0) throw new Error('maxSpanDeg must be > 0')
  const [s, w, n, e] = bbox
  if (![s, w, n, e].every(Number.isFinite)) throw new Error('bbox must be finite numbers')
  if (s >= n || w >= e) throw new Error('bbox south/west must be less than north/east')
  const latSpan = n - s
  const lngSpan = e - w
  const latSteps = Math.max(1, Math.ceil(latSpan / maxSpan - 1e-12))
  const lngSteps = Math.max(1, Math.ceil(lngSpan / maxSpan - 1e-12))
  const latSize = latSpan / latSteps
  const lngSize = lngSpan / lngSteps
  const tiles: Bbox[] = []
  for (let i = 0; i < latSteps; i++) {
    const south = i === 0 ? s : roundCoord(s + latSize * i)
    const north = i === latSteps - 1 ? n : roundCoord(s + latSize * (i + 1))
    for (let j = 0; j < lngSteps; j++) {
      const west = j === 0 ? w : roundCoord(w + lngSize * j)
      const east = j === lngSteps - 1 ? e : roundCoord(w + lngSize * (j + 1))
      tiles.push([south, west, north, east])
    }
  }
  return tiles
}

/** 도시를 타일로 나눈다. 결정적 순서와 타일 id를 함께 돌려준다. */
export function splitCityBbox(city: CityConfig, options: TileSplitOptions = {}): Array<{ id: string; bbox: Bbox }> {
  return splitBbox(city.bbox, options).map((bbox, index) => ({
    id: `${city.id}-tile-${String(index).padStart(3, '0')}`,
    bbox,
  }))
}

/** 타일 bbox용 음식점/카페 Overpass QL. 기존 overpassQuery(city)는 호환용으로 유지한다. */
export function splitOverpassQuery(city: CityConfig, tileBbox: Bbox): string {
  void city // 시그니처는 도시 컨텍스트를 받되, 현재 쿼리는 bbox만 필요하다.
  const [s, w, n, e] = tileBbox
  return `[out:json][timeout:120];(nwr["amenity"~"^(restaurant|fast_food|cafe)$"](${s},${w},${n},${e}););out center tags;`
}

/** 타일 bbox용 관광지/쇼핑 Overpass QL. */
export function splitOverpassSpotQuery(city: CityConfig, tileBbox: Bbox): string {
  void city
  const [s, w, n, e] = tileBbox
  return `[out:json][timeout:120];(
    nwr["tourism"~"^(attraction|museum|viewpoint|gallery|zoo|theme_park)$"](${s},${w},${n},${e});
    nwr["historic"="castle"](${s},${w},${n},${e});
    nwr["shop"~"^(department_store|mall|gift|souvenir)$"](${s},${w},${n},${e});
    nwr["amenity"="marketplace"](${s},${w},${n},${e});
  );out center tags;`
}

/** Overpass QL. 한 번의 요청으로 도시 bbox 안 음식점·카페를 모두 받는다. */
export function overpassQuery(city: CityConfig): string {
  return splitOverpassQuery(city, city.bbox)
}

/** 관광지·쇼핑 후보용 Overpass QL. 음식점 수집과 분리해 응답 크기를 줄인다. */
export function overpassSpotQuery(city: CityConfig): string {
  return splitOverpassSpotQuery(city, city.bbox)
}

/**
 * OSM 태그 → 화면 종류·표시 이름. 음식점은 기존 cuisine 태그를 우선한다.
 * Java 대응: enum 매핑 테이블. 태그 조합이 늘어나도 여기만 고치면 된다.
 */
const SPOT_TAGS: Readonly<Record<string, { kind: 'sight' | 'shopping'; label: string }>> = {
  'tourism:attraction': { kind: 'sight', label: '명소' },
  'tourism:museum': { kind: 'sight', label: '박물관' },
  'tourism:viewpoint': { kind: 'sight', label: '전망대' },
  'tourism:gallery': { kind: 'sight', label: '갤러리' },
  'tourism:zoo': { kind: 'sight', label: '동물원' },
  'tourism:theme_park': { kind: 'sight', label: '테마파크' },
  'historic:castle': { kind: 'sight', label: '성' },
  'shop:department_store': { kind: 'shopping', label: '백화점' },
  'shop:mall': { kind: 'shopping', label: '쇼핑몰' },
  'shop:gift': { kind: 'shopping', label: '기념품점' },
  'shop:souvenir': { kind: 'shopping', label: '기념품점' },
  'amenity:marketplace': { kind: 'shopping', label: '시장' },
}

type MergeDecision =
  | { kind: 'merge'; evidence: string[] }
  | { kind: 'skip'; reason: SkippedMergeReason; evidence: string[] }

function normalizeAddrPart(value: string | undefined): string | null {
  const text = value?.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
  return text || null
}

function sameOsmObject(a: OsmPlace, b: OsmPlace): boolean {
  return a.osmType === b.osmType && a.osmId === b.osmId
}

function tagsConflict(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeAddrPart(a ?? undefined)
  const nb = normalizeAddrPart(b ?? undefined)
  return Boolean(na && nb && na !== nb)
}

/**
 * 두 장소를 병합해도 되는지 근거 기반으로 판정한다.
 * Java 대응: 중복 제거 규칙 엔진. "이름이 비슷하다"만으로 합치지 않고, 충돌 신호가 있으면 보수적으로 분리한다.
 */
export function decideOsmMerge(a: OsmPlace, b: OsmPlace): MergeDecision {
  if (sameOsmObject(a, b)) return { kind: 'merge', evidence: ['same_osm_object'] }

  const nameA = normalizeOsmNameWithBranch(a.nameJa || a.nameKo)
  const nameB = normalizeOsmNameWithBranch(b.nameJa || b.nameKo)
  if (nameA !== nameB) {
    return { kind: 'skip', reason: 'name_conflict', evidence: ['normalized_name_with_branch_differs'] }
  }
  if (normalizeOsmName(a.nameJa || a.nameKo) !== normalizeOsmName(b.nameJa || b.nameKo)) {
    // 방어적: 위 비교가 같으면 여기에도 같아야 하지만, 규칙 변경 시를 대비해 분리한다.
    return { kind: 'skip', reason: 'name_conflict', evidence: ['weak_name_differs'] }
  }

  const d = distance(a, b)
  if (d > 25) return { kind: 'skip', reason: 'distance', evidence: [`distance_${d.toFixed(1)}m_gt_25m`] }

  // 같은 이름이 아주 가까워도, 주소/연락처가 명시적으로 다르면 다른 지점/다른 장소일 수 있다.
  const addrA = a.address ? normalizeAddrPart(a.address) : null
  const addrB = b.address ? normalizeAddrPart(b.address) : null
  const houseA = a._addrHousenumber ?? null
  const houseB = b._addrHousenumber ?? null
  const streetA = a._addrStreet ?? null
  const streetB = b._addrStreet ?? null

  if (tagsConflict(houseA, houseB)) return { kind: 'skip', reason: 'address_conflict', evidence: ['housenumber_conflict'] }
  if (tagsConflict(streetA, streetB)) return { kind: 'skip', reason: 'address_conflict', evidence: ['street_conflict'] }
  if (tagsConflict(addrA, addrB) && (houseA || streetA || houseB || streetB)) {
    return { kind: 'skip', reason: 'address_conflict', evidence: ['address_conflict'] }
  }
  if (tagsConflict(a.website, b.website)) return { kind: 'skip', reason: 'contact_conflict', evidence: ['website_conflict'] }
  if (tagsConflict(a.phone, b.phone)) return { kind: 'skip', reason: 'contact_conflict', evidence: ['phone_conflict'] }
  if (tagsConflict(a.brand, b.brand)) return { kind: 'skip', reason: 'branch_conflict', evidence: ['brand_conflict'] }

  const evidence: string[] = ['same_name_with_branch', `distance_${d.toFixed(1)}m_lte_25m`]
  const sameHouse = Boolean(houseA && houseB && houseA === houseB)
  const sameStreet = Boolean(streetA && streetB && streetA === streetB)
  const sameWebsite = Boolean(a.website && b.website && normalizeAddrPart(a.website) === normalizeAddrPart(b.website))
  const samePhone = Boolean(a.phone && b.phone && normalizeAddrPart(a.phone) === normalizeAddrPart(b.phone))
  const sameAddrFull = Boolean(addrA && addrB && addrA === addrB)

  if (sameHouse && sameStreet) evidence.push('same_housenumber_and_street')
  if (sameAddrFull) evidence.push('same_address')
  if (sameWebsite) evidence.push('same_website')
  if (samePhone) evidence.push('same_phone')

  // 병합은 강한 근거가 있을 때만 허용한다.
  if (sameHouse && sameStreet) return { kind: 'merge', evidence }
  if (sameAddrFull) return { kind: 'merge', evidence }
  if (sameWebsite || samePhone) return { kind: 'merge', evidence }

  // 주소/연락처가 둘 다 없고 이름+거리만 가까우면 다른 지점일 수 있어 병합하지 않는다.
  const hasAnyAddrSignal = Boolean(houseA || streetA || addrA || houseB || streetB || addrB)
  const hasAnyContactSignal = Boolean(a.website || a.phone || b.website || b.phone)

  // 주소/연락처가 모두 비어 있더라도, 매우 가까운 같은 이름은 node/way 중복 표현일 가능성이 크다.
  // 단, 10m를 넘으면 다른 지점/인접 점포일 수 있으므로 보수적으로 분리한다.
  if (!hasAnyAddrSignal && !hasAnyContactSignal && d <= 10) {
    return { kind: 'merge', evidence: [...evidence, 'very_close_same_name_no_conflict'] }
  }

  // 한쪽만 신호가 있고 충돌이 없으며 매우 가깝다면(<=10m) 동일 장소의 다른 OSM 표현으로 본다.
  // 예: 같은 가게 node와 way가 하나만 website를 가진 경우. 10m 초과는 보수적으로 분리한다.
  if (d <= 10) {
    return { kind: 'merge', evidence: [...evidence, 'very_close_same_name_no_conflict'] }
  }

  if (!hasAnyAddrSignal && !hasAnyContactSignal) {
    return { kind: 'skip', reason: 'weak_evidence', evidence: [...evidence, 'no_shared_address_or_contact'] }
  }

  // 한쪽만 주소/연락처가 있고 충돌이 없더라도, 같은 장소 표현이라고 단정하기 어려우면 보수적으로 둔다.
  return { kind: 'skip', reason: 'weak_evidence', evidence: [...evidence, 'insufficient_shared_evidence'] }
}

/**
 * Overpass 응답을 카탈로그 후보로 바꾸고, 강한 근거가 있는 중복만 합친다.
 * 반환값은 결정적(입력 순서와 무관)이라 테스트와 재수집 결과가 흔들리지 않는다.
 */
export function parseOverpass(
  payload: unknown,
  city: CityConfig,
  checkedAt: string,
  options: OsmParseOptions = {},
): { places: OsmPlace[]; stats: OsmParseStats; diagnostics?: { merged: OsmMergeDiagnostic[]; skipped: OsmSkippedMergeDiagnostic[] } } {
  const root = payload !== null && typeof payload === 'object' ? payload as { elements?: unknown } : {}
  const raw = Array.isArray(root.elements) ? root.elements : []
  const stats: OsmParseStats = {
    candidates: raw.length, named: 0, withCoords: 0, skippedNoName: 0, skippedNoCoords: 0, merged: 0, deduped: 0,
    skippedMergeReasons: { name_conflict: 0, branch_conflict: 0, distance: 0, address_conflict: 0, contact_conflict: 0, weak_evidence: 0 },
  }
  const mapped: OsmPlace[] = []
  const diagnostics = options.diagnostics ? { merged: [] as OsmMergeDiagnostic[], skipped: [] as OsmSkippedMergeDiagnostic[] } : undefined

  for (const item of raw) {
    if (item === null || typeof item !== 'object') continue
    const element = item as OsmElement
    if (element.type !== 'node' && element.type !== 'way' && element.type !== 'relation') continue
    const tags = element.tags ?? {}
    const amenity = tags.amenity
    const spotTag = tags.tourism ? `tourism:${tags.tourism}` : tags.historic ? `historic:${tags.historic}` : tags.shop ? `shop:${tags.shop}` : tags.amenity ? `amenity:${tags.amenity}` : ''
    const spot = SPOT_TAGS[spotTag]
    const isFood = amenity === 'restaurant' || amenity === 'fast_food' || amenity === 'cafe'
    if (!isFood && !spot) continue
    const name = (tags['name:ja'] || tags.name || tags['name:en'] || '').trim()
    if (!name) { stats.skippedNoName++; continue }
    stats.named++
    const lat = element.type === 'node' ? element.lat : element.center?.lat
    const lng = element.type === 'node' ? element.lon : element.center?.lon
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      stats.skippedNoCoords++
      continue
    }
    stats.withCoords++

    const cuisineRaw = isFood ? canonicalCuisine(tags.cuisine ?? null) : null
    const label = cuisineLabel(cuisineRaw)
    const kind: OsmPlace['kind'] = spot ? spot.kind : amenity === 'cafe' ? 'cafe' : 'food'
    const tag = spot?.label ?? (label || (kind === 'cafe' ? '카페' : amenity === 'fast_food' ? '패스트푸드' : '음식점'))
    const area = nearestArea(city, { lat, lng })
    const nameKo = (tags['name:ko'] || tags['name:ja'] || tags.name || tags['name:en'] || name).trim()
    const nameJa = (tags['name:ja'] || (JAPANESE.test(tags.name ?? '') ? tags.name : '') || name).trim()
    const osmType = element.type
    const base = `https://www.openstreetmap.org/${osmType}/${element.id}`
    const intro = `${area}의 ${tag}. OpenStreetMap에 ${checkedAt} 기준으로 등록된 장소.`
    const wikiRaw = (tags.wikipedia || '').trim()
    const wiki = wikiRaw.replace(/^[a-z]{2}:/i, '') || null
    const addrParts = getOsmAddressParts(tags)
    const address = formatOsmAddress(tags)
    const openingHours = cleanOpeningHours(tags.opening_hours)
    const phone = cleanPhone(tags.phone || tags['contact:phone'])
    const brand = tags.brand?.trim() || undefined
    const closed = isExplicitlyClosed(tags)

    mapped.push({
      placeKey: `${city.id}:osm-${osmType}-${element.id}`,
      city: city.id,
      kind,
      nameKo,
      nameJa,
      area,
      tag,
      intro,
      lat,
      lng,
      cuisine: cuisineRaw,
      priceRange: tags.price_range?.trim().toLowerCase() || null,
      website: cleanWebsite(tags.website || tags['contact:website'] || tags.url),
      wiki,
      sourceLabel: 'OpenStreetMap',
      sourceUrl: base,
      sourceLicense: 'ODbL 1.0',
      sourceCheckedAt: checkedAt,
      osmType,
      osmId: element.id,
      richness: Object.keys(tags).length,
      ...(address ? { address } : {}),
      ...(openingHours ? { openingHours } : {}),
      ...(phone ? { phone } : {}),
      ...(brand ? { brand } : {}),
      ...(closed ? { closed } : {}),
      _addrHousenumber: addrParts.housenumber,
      _addrStreet: addrParts.street,
    })
  }

  // 태그가 많은(정보가 풍부한) 행을 남긴다. 같으면 key 순서로 고정한다.
  mapped.sort((a, b) => b.richness - a.richness || a.placeKey.localeCompare(b.placeKey))
  const kept: OsmPlace[] = []
  for (const place of mapped) {
    let mergedInto: OsmPlace | null = null
    for (const other of kept) {
      if (other.city !== place.city) continue
      const d = distance(other, place)
      // 25m 초과는 병합 후보가 아니므로 스킵 이유를 누적하지 않는다(노이즈 방지).
      if (d > 25) continue
      const decision = decideOsmMerge(other, place)
      if (decision.kind === 'merge') {
        mergedInto = other
        stats.merged++
        diagnostics?.merged.push({
          keptPlaceKey: other.placeKey, droppedPlaceKey: place.placeKey,
          keptName: other.nameJa || other.nameKo, droppedName: place.nameJa || place.nameKo,
          keptOsmId: `${other.osmType}/${other.osmId}`, droppedOsmId: `${place.osmType}/${place.osmId}`,
          distanceM: roundCoord(d), reason: 'merged_duplicate', evidence: decision.evidence,
        })
        break
      }
      stats.skippedMergeReasons[decision.reason]++
      diagnostics?.skipped.push({
        keptPlaceKey: other.placeKey, droppedPlaceKey: place.placeKey,
        keptName: other.nameJa || other.nameKo, droppedName: place.nameJa || place.nameKo,
        keptOsmId: `${other.osmType}/${other.osmId}`, droppedOsmId: `${place.osmType}/${place.osmId}`,
        distanceM: roundCoord(d), reason: decision.reason, evidence: decision.evidence,
      })
    }
    if (mergedInto) continue
    kept.push(place)
  }
  kept.sort((a, b) => a.placeKey.localeCompare(b.placeKey))
  stats.deduped = kept.length
  // 내부 비교용 필드는 외부 API로 내보내지 않는다.
  const publicPlaces = kept.map(({ _addrHousenumber: _h, _addrStreet: _s, ...rest }) => rest)
  return diagnostics ? { places: publicPlaces, stats, diagnostics } : { places: publicPlaces, stats }
}
