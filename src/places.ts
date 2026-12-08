/**
 * @file places.ts — Google Places 제공자와 런타임 장소 캐시
 *
 * 역할: Google Maps JS SDK 로딩, 검색(텍스트/주변), 상세(사진·후기·영업시간), 장소 캐시와 구독.
 * 의존성: `logic.ts`(타입·카테고리 매핑), 구글 JS API(전역 `google`), React 훅 3종.
 * 데이터 흐름: 검색 → PlaceInfo 로 변환 → cache 저장 + remember() → usePlaces() 를 구독한 화면이 다시 렌더.
 *           저장되는 것은 Place ID와 정책상 허용된 30일 좌표뿐이고, 이름·평점·사진은 열 때마다 API 로 다시 받는다(Google 약관).
 * Java 대응: 외부 API 클라이언트 + 인메모리 캐시(ConcurrentHashMap) + 옵저버 패턴. SDK 로딩 Promise 는 CompletableFuture 캐시와 같다.
 * 학습 문법: 모듈 스코프 변수(=싱글톤), Promise 캐시, async/await, 제네릭 `Promise<void>`, 옵셔널 체이닝, 유니온 타입 `Entry`, useSyncExternalStore.
 */

// 장소 제공자(Google Places 라이브러리) + 런타임 전용 장소 캐시.
// 여기 데이터는 localStorage에 저장하지 않음: 저장된 여행은 place ID를 갖고 열 때 다시 조회.
// 예외적으로 place_id/lat/lng만 Supabase 좌표 캐시(최대 30일)에 기록한다.
// React 훅 import (useMemo = 계산 캐싱, useSyncExternalStore = 외부 저장소 구독)
import { useMemo, useSyncExternalStore } from 'react'
// logic.ts의 함수/타입 import (type = 타입 전용)
import { catOf, catOfTypes, placeDisplayName, cuisineLabelOf, cuisineOf, distance, isOpenNow, type Bounds, type Cat, type LatLng, type OpenPeriod, type PlaceInfo, type View } from './logic'
import { noteDbServed, noteDeduped, usageQuotaDead, withGoogleUsage } from './googleUsage'
import { sharedRequest, type CacheEntry } from './lib/requestCache'
import { loadPlaceCoords, rememberPlaceCoords } from './lib/placeCoordCache'
import { hydrateSeeds, minimalPlaceInfo, type PlaceSeed } from './lib/placeHydration'
import { getSupabase } from './lib/supabase/client'
import { coordFresh, loadKansaiPlaces, matchKansaiPlaces, searchKansaiPlaces } from './kansaiPlaces'
import type { PlaceCoord } from './lib/placeCoord'
export type { PlaceSeed } from './lib/placeHydration'
import { dedupeKey, isQuotaLike, quotaBlockUntil, SEARCH_CACHE_MS, SEARCH_MIN_CHARS } from './usageLimits'

// GOOGLE_KEY: 환경변수의 구글 지도 API 키 (|| undefined = 빈 문자열이면 null 처리), export = public static final
export const GOOGLE_KEY: string | undefined = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || undefined
/** Advanced Markers에 필요. DEMO_MAP_ID는 Google이 문서화한 테스트용 ID. */
// GOOGLE_MAP_ID: 지도 ID (없으면 데모 ID 기본값, application.yml 기본값 같은 역할)
export const GOOGLE_MAP_ID: string = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID'

// ---- GetPlace(상세) 요청 보호 ----
// Places API (New) 의 GetPlace 는 검색과 별도 일일 할당량을 쓴다. Demo Key 는 특히 작다.
// 429(일일 소진)를 만나면 그날(태평양시 자정까지)은 요청을 보내지 않고 바로 실패시켜
// 콘솔에 429 가 반복되지 않게 한다. 다음 방문에도 유지되도록 localStorage 에 기록한다.
const QUOTA_KEY = 'pinlog.placeQuotaUntil'
export const PLACE_QUOTA_MESSAGE = '오늘 Google 장소 조회 한도를 모두 사용했어요. 내일 다시 불러와 주세요.'
// SearchText/Nearby 검색 한도는 GetPlace와 별도다. Google 원문 오류를 UI에 노출하지 않고
// 같은 날짜의 차단 상태를 확인해 안내 문구로 바꾼다.
export const SEARCH_QUOTA_MESSAGE = '오늘 Google 장소 검색 한도를 모두 사용했어요. 내일 다시 시도해 주세요.'
export function searchQuotaDead(): boolean {
  return usageQuotaDead('places-search-text') || usageQuotaDead('places-search-nearby')
}
/** 검색 실패를 사용자 문구로 바꾼다. Google의 RESOURCE_EXHAUSTED 원문은 화면에 내보내지 않는다. */
export function searchErrorMessage(e: unknown): string {
  if (searchQuotaDead() || isQuotaLike(e)) return SEARCH_QUOTA_MESSAGE
  return '장소 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'
}

let quotaUntil: number | null = null

function readQuotaUntil(): number {
  try { return Number(localStorage.getItem(QUOTA_KEY)) || 0 } catch { return 0 }
}
function writeQuotaUntil(until: number) {
  quotaUntil = until
  try { localStorage.setItem(QUOTA_KEY, String(until)) } catch { /* 저장소를 못 쓰면 이번 탭에서만 차단 */ }
}
/** GetPlace 일일 할당량이 소진되어 오늘은 상세를 요청할 수 없는지. */
export function placeQuotaDead(): boolean {
  // 앱 공통 사용량 계층이 일일/전체 한도로 막은 경우도 포함한다. GetPlace 한도가 검색까지 막지 않도록 API를 지정한다.
  if (usageQuotaDead('places-get-place')) return true
  // 다른 탭에서 기록한 값도 반영한다
  const stored = readQuotaUntil()
  if (quotaUntil === null || stored > quotaUntil) quotaUntil = stored
  if (quotaUntil && Date.now() >= quotaUntil) {
    quotaUntil = 0
    try { localStorage.removeItem(QUOTA_KEY) } catch { /* 무시 */ }
  }
  return Date.now() < (quotaUntil ?? 0)
}

function markQuota(e: unknown) {
  writeQuotaUntil(quotaBlockUntil(e))
}

// GetPlace 요청은 한 번에 하나씩, 300ms 간격으로 보낸다 (연속 호출로 인한 429 예방).
let placeChain: Promise<unknown> = Promise.resolve()
let lastPlaceCall = 0
function enqueuePlace<T>(task: () => Promise<T>): Promise<T> {
  const run = placeChain.then(async () => {
    if (placeQuotaDead()) throw new Error(PLACE_QUOTA_MESSAGE)
    const wait = 300 - (Date.now() - lastPlaceCall)
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
    try {
      return await task()
    } catch (e) {
      if (isQuotaLike(e)) markQuota(e)
      throw e
    } finally {
      lastPlaceCall = Date.now()
    }
  })
  placeChain = run.then(() => undefined, () => undefined)
  return run
}

// ---- Google Maps JS API 로더 (script 태그 하나, 추가 의존성 없음) ----
// loading: 스크립트 로딩 Promise 캐시 (Promise = CompletableFuture, 싱글톤처럼 한 번만 생성)
let loading: Promise<void> | null = null
// gm_authFailure 결과. 한 번 실패한 SDK 는 같은 페이지에서 다시 인증하지 않으므로 새로고침 전까지 유지한다.
let googleAuthError = ''
/** Google 이 인증·할당량 실패를 알렸으면 사용자 문구, 아니면 빈 문자열. */
export const googleAuthFailure = () => googleAuthError
/** gm_authFailure 발생 시 window 에 보내는 이벤트 이름. */
export const GOOGLE_AUTH_FAILURE_EVENT = 'pinlog:google-auth-failure'
// loadGoogle: 구글 지도 스크립트를 한 번만 로딩하는 비동기 함수
export function loadGoogle(): Promise<void> {
  // ??= : 값이 없을 때만 대입 (computeIfAbsent), resolve/reject = future.complete/completeExceptionally
  // Maps JS는 스크립트 1회 로드도 Google 사용량으로 집계된다. 앱 공통 계층에 1회만 예약한다.
  loading ??= withGoogleUsage('maps-js', 'map-load', () => new Promise<void>((resolve, reject) => {
    // 응답이 오지 않으면 로딩 Promise 가 영원히 대기해 검색·상세가 멈춘다.
    // 10초 뒤 실패로 끝내고 다음 시도에서 새 스크립트를 요청할 수 있게 한다.
    const timeout = window.setTimeout(() => reject(new Error('Google Maps 응답이 지연되고 있어요. 네트워크를 확인한 뒤 다시 시도해 주세요.')), 10_000)
    const done = (fn: () => void) => { window.clearTimeout(timeout); fn() }
    // window 객체를 키-값 맵처럼 다루기 위한 타입 변환 (캐스팅)
    const w = window as unknown as Record<string, unknown>
    // 이미 페이지에 있음(예: 모듈 핫리로드): 스크립트를 두 번 로드하면 API가 깨짐.
    // 이미 로드돼 있으면 즉시 완료 (중복 로딩 방지, ?. = null-safe 호출)
    if ((w.google as typeof google | undefined)?.maps?.importLibrary) { done(resolve); return }
    // 스크립트 로드 완료 시 호출될 전역 콜백 등록 (람다)
    w.__pinlogGm = () => done(resolve)
    // 인증·일일 할당량 실패 시 Google 이 호출하는 전역 콜백.
    // 주의: 대개 스크립트 로드(resolve)가 끝난 뒤 지도를 만들 때 호출된다 → reject 는 무시되므로
    // 플래그를 남기고 이벤트로 알려 이미 '준비 완료'된 지도도 오류 화면으로 바꾸게 한다.
    w.gm_authFailure = () => {
      googleAuthError = 'Google 지도 키 인증 또는 하루 사용량 한도에 걸렸어요. 잠시 후(한국 시간 오후 5시 초기화) 다시 시도하거나 키 설정을 확인해 주세요.'
      window.dispatchEvent(new Event(GOOGLE_AUTH_FAILURE_EVENT))
      done(() => reject(new Error(googleAuthError)))
    }
    // <script> 태그 요소 생성 (DOM API)
    const s = document.createElement('script')
    // 스크립트 URL 설정 (템플릿 리터럴 = String.format, 키는 URL 인코딩)
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_KEY ?? '')}&v=weekly&loading=async&language=ko&libraries=places,marker&callback=__pinlogGm`
    // 비동기 로딩 설정
    s.async = true
    // 로딩 실패 시 reject (에러 콜백 람다)
    s.onerror = () => done(() => reject(new Error('Google Maps 스크립트를 불러오지 못했어요. 네트워크를 확인해주세요.')))
    // 페이지 <head>에 스크립트 추가 → 실제 로딩 시작
    document.head.append(s)
  })).catch(error => { loading = null; throw error })
  // Promise(CompletableFuture) 반환
  return loading
}

// SEARCH_FIELDS: 목록 카드에 필요한 필드만. currentOpeningHours는 '현재 영업중' 필터를 유지하려고 남긴다.
// reviewSummary(Atmosphere)는 상세 카드에서만 요청해 검색/SKU 비용을 낮춘다. businessStatus는 폐업·임시휴업 제외용이다.
const SEARCH_FIELDS = ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount', 'primaryType', 'types', 'addressComponents', 'currentOpeningHours', 'utcOffsetMinutes', 'businessStatus']
// DETAIL_FIELDS: 상세 카드에서만 요청하는 추가 필드. 사진·후기·요약을 한 응답에 모은다.
const DETAIL_EXTRA_FIELDS = ['reviewSummary', 'photos', 'reviews', 'editorialSummary', 'primaryTypeDisplayName', 'regularOpeningHours', 'websiteURI', 'googleMapsLinks', 'priceLevel']
// toInfo: 구글 Place → PlaceInfo 변환 (좌표 없으면 null, Mapper/변환기 역할)
function toInfo(p: google.maps.places.Place): PlaceInfo | null {
  // 좌표가 없으면 변환 불가 → null
  if (!p.location) return null
  // comp: 주소 구성요소 중 특정 타입 찾기 (find = Stream.findFirst)
  const comp = (type: string) => p.addressComponents?.find(c => c.types.includes(type))
  // types: 대표 타입 + 전체 타입 ([a, ...b] = 리스트 합치기)
  const types = [p.primaryType ?? '', ...(p.types ?? [])]
  // cat: 대분류, cuisine/cuisineLabel: 음식 종류 (음식점·카페·술집·빵집만)
  const cat = catOfTypes(types)
  const food = cat === 'restaurant' || cat === 'cafe' || cat === 'bar' || cat === 'bakery'
  const cuisine = food ? cuisineOf(types) : undefined
  // types와 상호명에서 확인된 음식만 표시한다. 추가 API 호출은 없다.
  const cuisineLabel = food ? cuisineLabelOf(types, p.displayName ?? '') : undefined
  // 현재 영업 여부 (Google 콘텐츠: DB 저장 금지, 런타임 캐시에만)
  const openNow = isOpenNow(p.currentOpeningHours?.periods, p.utcOffsetMinutes)
  // 변환 결과 객체 반환 시작
  return {
    // id/이름/주소 (?? = Optional.orElse 기본값)
    id: p.id, name: placeDisplayName(p.displayName ?? '(이름 없음)', types), address: p.formattedAddress ?? '',
    // 위도/경도 추출
    lat: p.location.lat(), lng: p.location.lng(),
    // 카테고리 + 세부 음식 종류 (없으면 필드 자체를 넣지 않는다)
    cat, ...(cuisine ? { cuisine } : {}), ...(cuisineLabel ? { cuisineLabel } : {}),
    // 평점/평가수 (null은 undefined로 통일)
    rating: p.rating ?? undefined, ratingCount: p.userRatingCount ?? undefined,
    // 출처 고정 + 국가 코드 (?. = null-safe)
    source: 'google', country: comp('country')?.shortText ?? undefined,
    // 검색 시점의 현재 영업 여부 (Google 콘텐츠: DB 저장 금지, 런타임 캐시에만)
    ...(openNow === undefined ? {} : { openNow }),
    // 지역명: 시/군 없으면 광역 단위 사용
    area: (comp('locality') ?? comp('administrative_area_level_1'))?.longText ?? undefined,
    // 영업 상태: 폐업/임시휴업만 표시(정상 영업은 생략). 추천순 후보 선정에 쓴다.
    ...(String(p.businessStatus) === 'CLOSED_PERMANENTLY' ? { status: 'closed' as const } : String(p.businessStatus) === 'CLOSED_TEMPORARILY' ? { status: 'temp' as const } : {}),
    // Google 장소 타입(음식 종류 일치 판정용, 런타임만)
    types: types.filter(Boolean),
    // Gemini 후기 요약 (없으면 필드 자체를 넣지 않음)
    ...(p.reviewSummary?.text
      ? { gist: { text: p.reviewSummary.text, ...(p.reviewSummary.disclosureText ? { note: p.reviewSummary.disclosureText } : {}) } }
      : {}),
  }
}
// lib: 구글 places 라이브러리를 로딩 후 가져오는 async 함수 (await = future.get(), 블로킹 없이 대기)
const lib = async () => { await loadGoogle(); return (await google.maps.importLibrary('places')) as google.maps.PlacesLibrary }
// infos: Place 목록 → PlaceInfo 목록 (map + 타입가드 filter로 null 제거 = Stream.filter(Objects::nonNull))
// Google 응답 중 정책상 DB 캐시가 허용된 place_id/lat/lng만 L2 캐시에 넘긴다.
const infos = (places: google.maps.places.Place[]) => {
  const list = places.map(toInfo).filter((p): p is PlaceInfo => !!p)
  rememberPlaceCoords(list)
  return list
}

/** 이름/주소/키워드 검색. 보이는 지도에 가중치만 주고 제한하지 않아 오사카에서도 "교토 니시키시장" 검색 가능. */
// 런타임 검색 캐시: 같은 검색어·같은 지도 영역은 60초 동안 재사용한다. localStorage에 저장하지 않는다.
const searchCache = new Map<string, CacheEntry<PlaceInfo[]>>()
// searchText: 키워드 검색 (async = CompletableFuture 반환, 지도 범위에 가중치)
export async function searchText(q: string, view: View): Promise<PlaceInfo[]> {
  // 첨부 간사이 패키지(역·명소)에서 이름이 맞는 곳을 먼저 보여준다 (사용자 결정 2026-12-08, Google 0회).
  const kansai = await loadKansaiPlaces()
  // 내장 좌표가 30일을 넘은 후보는 Google 검색이 저장해 둔 30일 좌표 캐시(L1→L2)에서 새 좌표를 찾는다.
  const now = Date.now()
  const expired = matchKansaiPlaces(kansai, q).filter(x => !coordFresh(x, now)).slice(0, 20).map(x => x.p)
  const refreshed = expired.length ? await loadPlaceCoords(expired, now).catch(() => new Map<string, PlaceCoord>()) : new Map<string, PlaceCoord>()
  // PINLOG DB 카탈로그(discovery_places, OSM 기반·만료 없음)도 이름으로 찾는다. 로그인하지 않았거나 실패하면 빈 결과.
  const [found0, catalog] = [searchKansaiPlaces(kansai, q, 8, now, id => refreshed.get(id)), await searchCatalogByName(q)]
  const seen = new Set(found0.map(p => p.name))
  const found = [...found0, ...catalog.filter(p => !seen.has(p.name))]
  // 이미 받은 실제 Google 정보는 덮어쓰지 않고 그 정보를 그대로 쓴다. 빈 캐시만 채운다.
  const fresh = found.filter(p => typeof cache.get(p.id) !== 'object')
  if (fresh.length) remember(fresh)
  const local = found.map(p => { const hit = cache.get(p.id); return typeof hit === 'object' ? hit : p })
  let google: PlaceInfo[]
  try {
    google = await searchGoogleText(q, view)
  } catch (e) {
    // Google 이 한도·오류로 실패해도 내장 데이터로 찾은 곳이 있으면 그 결과를 보여준다.
    if (local.length) return local
    throw e
  }
  const ids = new Set(local.map(p => p.id))
  return [...local, ...google.filter(p => !ids.has(p.id))]
}
const KIND_CAT: Record<string, Cat> = { food: 'restaurant', cafe: 'cafe', dessert: 'cafe', sight: 'sight', shopping: 'shopping' }
const CITY_WORDS: Record<string, string> = { osaka: '오사카大阪osaka', kyoto: '교토京都kyoto', nara: '나라奈良nara' }
const normName = (s: string) => s.normalize('NFKC').replace(/[\s·・()\-]/g, '').toLowerCase()
/**
 * PINLOG 저장 장소(discovery_places) 이름 검색. 가장 긴 단어로 DB에서 최대 40곳을 받고,
 * 나머지 단어는 이름·도시·지역에 모두 있어야 남긴다. ID 는 '이 지역 찾기'와 같은 `pinlog-<key>`.
 */
async function searchCatalogByName(q: string): Promise<PlaceInfo[]> {
  const words = q.split(/\s+/).map(w => w.replace(/[,()%*_\\]/g, '')).filter(w => w.length >= 2)
  const longest = [...words].sort((a, b) => b.length - a.length)[0]
  if (!longest) return []
  try {
    const db = getSupabase()
    // discovery_places 는 로그인 사용자만 읽는다(RLS). 세션 확인은 로컬 저장소만 봐서 네트워크 요청이 없다.
    if (!(await db.auth.getSession()).data.session) return []
    const { data, error } = await db.from('discovery_places')
      .select('place_key,city,kind,name_ko,name_ja,area,tag,lat,lng')
      .or(`name_ko.ilike.%${longest}%,name_ja.ilike.%${longest}%`).limit(40)
    if (error || !data) return []
    const keys = words.map(normName)
    return data.flatMap(row => {
      const place = `${normName(row.name_ko)}|${normName(row.name_ja ?? '')}|${CITY_WORDS[row.city] ?? ''}|${normName(row.area)}`
      if (!keys.every(k => place.includes(k))) return []
      const cat = KIND_CAT[row.kind]
      const info = minimalPlaceInfo({ id: 'pinlog-' + row.place_key.replace(/[^a-z0-9-]/gi, '-'), name: row.name_ko,
        address: [row.area, row.tag].filter(Boolean).join(' · '), lat: row.lat, lng: row.lng, ...(cat ? { cat } : {}), country: 'JP', area: row.area })
      return info ? [{ ...info, ...(row.name_ja ? { nativeName: row.name_ja } : {}) }] : []
    }).slice(0, 8)
  } catch {
    return []
  }
}
async function searchGoogleText(q: string, view: View): Promise<PlaceInfo[]> {
  // 빈 검색어·1글자는 Google 이 400을 주거나 결과 품질이 낮아 요청하지 않는다 (최소 2자).
  const text = q.trim()
  if (text.length < SEARCH_MIN_CHARS) return []
  // locationBias 사각형은 폭이 180°를 넘을 수 없다 (Google 400: "cannot be wider than 180").
  // 도시 이름으로 처음 위치를 잡을 때 쓰는 전 세계 범위는 bias 없이 검색한다.
  const b = view.bounds
  const bias = !!b && b.north > b.south && b.east > b.west && b.east - b.west <= 180
  // 같은 검색어·영역의 동시 요청은 하나로 병합하고, 60초 안의 재검색은 캐시를 쓴다.
  const key = dedupeKey('places-search-text', 'text-search', [
    text, view.center.lat, view.center.lng, view.radius,
    ...(bias ? [b.north, b.south, b.east, b.west] : []),
  ])
  return sharedRequest(searchCache, key, SEARCH_CACHE_MS, async () => {
    // places 라이브러리에서 Place 클래스 꺼냄 (구조분해 = 필드 추출)
    const { Place } = await lib()
    // 텍스트 검색 호출 (옵션 객체 = 요청 DTO), 결과의 places 추출
    const { places } = await withGoogleUsage('places-search-text', 'text-search', () => Place.searchByText({
      textQuery: text, fields: SEARCH_FIELDS,
      ...(bias ? { locationBias: b } : {}),
      language: 'ko', maxResultCount: 20,
    }), { retry: true })
    // 결과를 PlaceInfo 목록으로 변환해 반환
    return infos(places)
  }, () => noteDeduped('places-search-text', 'text-search'))
}
/**
 * 호출자가 보이는 지도에서 계산한 원 안에서 카테고리 검색.
 * 인기순 20곳만 받으면 백화점·대형 체인이 목록을 다 차지하고, 거리순만 받으면
 * 유명한 곳이 빠진다. 두 랭킹을 함께 받아 합쳐 최대 40곳을 보여준다.
 */
// 주변 검색 캐시: 카테고리 탭을 오가거나 같은 도시를 다시 열 때 재사용한다.
const nearbyCache = new Map<string, CacheEntry<PlaceInfo[]>>()
// `includedTypes`는 식당/카페가 단지 안에 들어있는 호텔·백화점도 매칭하므로 음식 칩에서는 주 유형까지 확인한다.
const fitsFoodCat = (cat: Cat) => (p: google.maps.places.Place) =>
  !catOf(cat)!.food || !p.primaryType || catOfTypes([p.primaryType]) === cat
// searchNearby: 카테고리별 주변 검색 (반경 안, 인기순 + 거리순 병합)
export async function searchNearby(cat: Cat, view: View): Promise<PlaceInfo[]> {
  const b = view.bounds
  const key = dedupeKey('places-search-nearby', 'nearby', [
    cat, view.center.lat, view.center.lng, view.radius, b.north, b.south, b.east, b.west,
  ])
  return sharedRequest(nearbyCache, key, SEARCH_CACHE_MS, async () => {
    // Place와 정렬 상수 enum 꺼냄
    const { Place, SearchNearbyRankPreference } = await lib()
    // 두 요청이 공통으로 쓰는 옵션 (요청 DTO)
    const request = {
      fields: SEARCH_FIELDS, locationRestriction: { center: view.center, radius: view.radius },
      includedTypes: catOf(cat)!.types, maxResultCount: 20, language: 'ko',
    }
    // 인기순과 거리순을 실제 Google HTTP 요청 2회로 예약한다. 하나라도 실패하면 2회 모두 사용량에 남는다.
    const [popular, near] = await withGoogleUsage('places-search-nearby', 'nearby', () => Promise.all([
      Place.searchNearby({ ...request, rankPreference: SearchNearbyRankPreference.POPULARITY }),
      Place.searchNearby({ ...request, rankPreference: SearchNearbyRankPreference.DISTANCE }),
    ]), { units: 2, retry: true })
    // 두 결과를 이어 붙이고 place ID 로 중복 제거 (인기순 결과를 앞에 둔다)
    const seen = new Set<string>()
    const places = [...(popular.places ?? []), ...(near.places ?? [])].filter(p => {
      // 이미 본 장소면 버림
      if (seen.has(p.id)) return false
      // 처음 본 장소는 기록 후 통과
      seen.add(p.id)
      return true
    })
    // `includedTypes`는 식당/카페가 단지 안에 들어있는 호텔, 백화점, 영화관도 매칭함.
    // 필터 적용 후 변환하고 각 항목에 cat을 덮어씀 ({...p, cat} = 객체 복사 후 필드 교체)
    return infos(places.filter(fitsFoodCat(cat))).map(p => ({ ...p, cat }))
  }, () => noteDeduped('places-search-nearby', 'nearby'))
}
/**
 * 홈의 "인기 명소·맛집"처럼 소수만 필요할 때 쓰는 인기순 1회 조회.
 * searchNearby 는 인기순+거리순 2회를 호출하므로, 비용을 줄이려고 따로 둔다.
 */
const popularCache = new Map<string, CacheEntry<PlaceInfo[]>>()
export async function searchPopular(cat: Cat, view: View, max = 4): Promise<PlaceInfo[]> {
  const b = view.bounds
  const key = dedupeKey('places-search-nearby', 'popular', [
    cat, max, view.center.lat, view.center.lng, view.radius, b.north, b.south, b.east, b.west,
  ])
  return sharedRequest(popularCache, key, SEARCH_CACHE_MS, async () => {
    const { Place, SearchNearbyRankPreference } = await lib()
    // 홈 추천은 비필수 기능이므로 90% 도달 시 계층에서 호출을 멈춘다.
    const { places } = await withGoogleUsage('places-search-nearby', 'popular', () => Place.searchNearby({
      fields: SEARCH_FIELDS,
      locationRestriction: { center: view.center, radius: view.radius },
      includedTypes: catOf(cat)!.types,
      maxResultCount: max,
      language: 'ko',
      rankPreference: SearchNearbyRankPreference.POPULARITY,
    }), { essential: false, retry: true })
    // 결과를 PlaceInfo 로 변환하고 카테고리를 덮어쓴다
    return infos((places ?? []).filter(fitsFoodCat(cat))).map(p => ({ ...p, cat }))
  }, () => noteDeduped('places-search-nearby', 'popular'))
}

// ---- 공유 링크로 찾은 장소 확인 ----
// 링크에 Place ID가 있으면 GetPlace 1회로 이름·주소·카테고리를 확인한다.
// 이미 검색/상세 캐시에 있으면 네트워크를 쓰지 않는다.
const linkSearchCache = new Map<string, CacheEntry<PlaceInfo[]>>()
/** 링크 분석 UI가 API 호출 횟수를 추정할 때 쓰는 읽기 전용 캐시 확인. */
export function hasCachedPlace(id: string): boolean {
  const hit = cache.get(id)
  return !!hit && typeof hit === 'object'
}
/** Place ID 하나를 기존 GetPlace 캐시·한도 계층을 통해 확인한다. */
export async function fetchPlaceById(id: string): Promise<PlaceInfo> {
  const hit = cache.get(id)
  if (hit && typeof hit === 'object') return hit
  const info = await details(id)
  cache.set(id, info)
  failedIds.delete(id)
  bump()
  return info
}
/** 장소명과 좌표 주변으로 후보를 찾는다. 실제 장소 좌표와 지도 중심을 섞지 않기 위해 반경을 좁게 둔다. */
export async function searchLinkCandidates(name: string, center: LatLng, radius = 500): Promise<PlaceInfo[]> {
  const text = name.trim()
  if (text.length < SEARCH_MIN_CHARS) return []
  const r = Math.max(50, Math.min(50_000, radius))
  const key = dedupeKey('places-search-text', 'link-place', [text, center.lat, center.lng, r])
  return sharedRequest(linkSearchCache, key, SEARCH_CACHE_MS, async () => {
    const { Place } = await lib()
    const { places } = await withGoogleUsage('places-search-text', 'link-place', () => Place.searchByText({
      textQuery: text,
      fields: SEARCH_FIELDS,
      // Text Search 의 locationRestriction 은 사각형만 받는다. 원형 반경은 bias 로 주고,
      // 결과는 호출부에서 500m 안인지 다시 확인한다.
      locationBias: { center, radius: r },
      language: 'ko',
      maxResultCount: 10,
    }), { retry: true })
    // 가까운 순으로 정렬해 동일 이름의 다른 지점을 사용자가 구분할 수 있게 한다.
    return infos(places).sort((a, b) => distance(a, center) - distance(b, center))
  }, () => noteDeduped('places-search-text', 'link-place'))
}

// ---- 스크롤로 더 불러오기 (페이지 나누기) ----
// Places API (New)의 JavaScript SDK(타입 3.66)는 Text/Nearby 검색에 pageToken·nextPageToken을
// 노출하지 않는다. 그래서 현재 지도 영역을 3×3 칸으로 나누고, 이미 조회한 가운데 칸을 뺀
// 나머지 칸을 한 번에 하나씩 조회해 겹치지 않는 새 장소를 이어 붙인다. 칸당 HTTP 1회만 쓴다.
const MORE_TILES = [1, 5, 7, 3, 0, 2, 6, 8]
/** 스크롤로 더 불러올 수 있는 최대 칸 수 (가운데 제외 8칸). */
export const MORE_PAGES = MORE_TILES.length
// 더 불러오기 결과 캐시: 같은 칸을 다시 스크롤해도 60초 안에는 같은 응답을 쓴다.
const moreCache = new Map<string, CacheEntry<PlaceInfo[]>>()
// MoreQuery: 첫 검색과 같은 질의 종류 (텍스트/주변)
export type MoreQuery = { kind: 'text'; q: string } | { kind: 'nearby'; cat: Cat }
type Tile = { center: LatLng; radius: number; bounds: Bounds }

/** page(1..MORE_PAGES)에 해당하는 칸의 중심·반경·사각 범위. 범위가 없으면 null. */
function tileOf(view: View, page: number): Tile | null {
  const b = view.bounds
  const idx = MORE_TILES[page - 1]
  if (idx === undefined) return null
  // 지도 범위가 없거나 뒤집혀 있으면 칸을 만들 수 없다
  if (!(b.north > b.south) || !(b.east > b.west)) return null
  const row = Math.floor(idx / 3), col = idx % 3
  const latSpan = (b.north - b.south) / 3
  const lngSpan = (b.east - b.west) / 3
  const north = b.north - row * latSpan
  const south = north - latSpan
  const west = b.west + col * lngSpan
  const east = west + lngSpan
  const center = { lat: (north + south) / 2, lng: (west + east) / 2 }
  // 칸을 덮는 원의 반지름(절반 대각선). 너무 작으면 결과가 없으므로 최소 150m, Places 상한 50km.
  const radius = Math.min(50000, Math.max(150, distance(center, { lat: north, lng: east })))
  return { center, radius, bounds: { north, south, east, west } }
}

/**
 * 탐색 목록을 아래로 스크롤할 때 다음 칸의 장소를 조회한다.
 * 이미 본 place ID는 빼고 돌려주므로 호출자는 그대로 목록 뒤에 붙이면 된다.
 * 비필수 호출(essential: false)이라 사용량 90%에 도달하면 계층에서 멈춘다.
 */
export async function searchMore(query: MoreQuery, view: View, page: number, seen: string[]): Promise<PlaceInfo[]> {
  const tile = tileOf(view, page)
  if (!tile) return []
  const known = new Set(seen)
  const fresh = (list: PlaceInfo[]) => list.filter(p => !known.has(p.id))
  const b = view.bounds
  if (query.kind === 'text') {
    const text = query.q.trim()
    if (text.length < SEARCH_MIN_CHARS) return []
    const key = dedupeKey('places-search-text', 'text-more', [text, page, b.north, b.south, b.east, b.west])
    return sharedRequest(moreCache, key, SEARCH_CACHE_MS, async () => {
      const { Place } = await lib()
      // 같은 검색어를 칸 사각형 안으로 제한해 조회한다. 칸마다 범위가 달라 겹치지 않는 새 장소가 나온다.
      const { places } = await withGoogleUsage('places-search-text', 'text-more', () => Place.searchByText({
        textQuery: text, fields: SEARCH_FIELDS, locationRestriction: tile.bounds, language: 'ko', maxResultCount: 20,
      }), { essential: false, retry: true })
      return infos(places)
    }, () => noteDeduped('places-search-text', 'text-more')).then(fresh)
  }
  const key = dedupeKey('places-search-nearby', 'nearby-more', [query.cat, page, b.north, b.south, b.east, b.west])
  return sharedRequest(moreCache, key, SEARCH_CACHE_MS, async () => {
    const { Place, SearchNearbyRankPreference } = await lib()
    // 인기순 1회만 쓴다. 거리순까지 부르면 칸마다 2회가 되어 스크롤 비용이 커진다.
    const { places } = await withGoogleUsage('places-search-nearby', 'nearby-more', () => Place.searchNearby({
      fields: SEARCH_FIELDS,
      locationRestriction: { center: tile.center, radius: tile.radius },
      includedTypes: catOf(query.cat)!.types,
      maxResultCount: 20,
      language: 'ko',
      rankPreference: SearchNearbyRankPreference.POPULARITY,
    }), { essential: false, retry: true })
    return infos((places ?? []).filter(fitsFoodCat(query.cat))).map(p => ({ ...p, cat: query.cat }))
  }, () => noteDeduped('places-search-nearby', 'nearby-more')).then(fresh)
}
// 같은 장소 ID의 기본 GetPlace 가 진행 중이면 그 Promise 를 같이 기다린다 (single-flight).
// 링크 가져오기·이름 불러오기·재시도가 동시에 같은 ID를 요청해도 외부 호출은 1회다.
const detailsInflight = new Map<string, Promise<PlaceInfo>>()
// details: place ID로 기본 정보를 가져온다. 사용자가 요청한 경로에서만 호출된다.
function details(id: string): Promise<PlaceInfo> {
  const running = detailsInflight.get(id)
  if (running) { noteDeduped('places-get-place', 'details-basic'); return running }
  const job = detailsOnce(id).finally(() => detailsInflight.delete(id))
  detailsInflight.set(id, job)
  return job
}
async function detailsOnce(id: string): Promise<PlaceInfo> {
  // API 키 없으면 예외 (throw = throw new Exception)
  if (!GOOGLE_KEY) throw new Error('NEXT_PUBLIC_GOOGLE_MAPS_API_KEY가 설정되지 않았어요')
  // Place 클래스 꺼냄
  const { Place } = await lib()
  // ID로 Place 객체 생성 (new 는 Java와 동일)
  const place = new Place({ id, requestedLanguage: 'ko' })
  // 필요한 필드 서버에서 가져옴 (await로 완료 대기, GetPlace 큐로 직렬화)
  // GetPlace 호출 1회를 사용량 계층에 예약하고, 일시적 네트워크 오류만 1회 재시도한다.
  await withGoogleUsage('places-get-place', 'details-basic', () => enqueuePlace(() => place.fetchFields({ fields: SEARCH_FIELDS })), { retry: true })
  // PlaceInfo로 변환
  const info = toInfo(place)
  // 좌표가 없으면 예외
  if (!info) throw new Error('장소 위치 정보가 없어요')
  // 좌표는 30일 캐시가 허용된 필드라서 L2에 남긴다. 이름·평점은 저장하지 않는다.
  rememberPlaceCoords([info])
  // 결과 반환
  return info
}

// ---- 런타임 캐시 ----
// Entry: PlaceInfo 또는 "loading"/"error" 문자열 (유니온 타입 = 상태 enum 비슷)
export type Entry = PlaceInfo | 'loading' | 'error'
// cache: 장소 ID → 항목 캐시 (Map = HashMap)
const cache = new Map<string, Entry>()
// subs: 변경 구독자 목록 (Set = HashSet, 옵저버 리스트)
const subs = new Set<() => void>()
// version: 캐시 변경 횟수 (React가 변경 감지에 사용)
let version = 0
// bump: 버전 증가 후 모든 구독자에게 알림 (옵저버 패턴 notify)
const bump = () => { version++; subs.forEach(f => f()) }

/** 검색 결과를 캐시에 채워 일정에 추가할 때 두 번째 요청이 필요 없음. */
// remember: 검색 결과를 캐시에 넣고 구독자 알림
export function remember(list: PlaceInfo[]) {
  // 검색으로 이름을 얻었으면 실패 목록에서 뺀다 (자동 재조회가 중복 요청하지 않게)
  list.forEach(p => { cache.set(p.id, p); failedIds.delete(p.id) })
  // 검색 결과를 경유한 경우에도 좌표만 L2에 기록한다.
  rememberPlaceCoords(list)
  bump()
}
/**
 * DB·자체 추천에서 확보한 값만으로 장소 카드를 채운다. 이미 실제 Google 정보가 있으면 덮어쓰지 않는다.
 * 저장 가능한 값(별칭/추천 이름/좌표)만 사용하며 Google 콘텐츠를 DB에 쓰지 않는다.
 */
export function seedPlaces(seeds: readonly PlaceSeed[]): void {
  const { found } = hydrateSeeds(seeds)
  let served = 0
  for (const p of found) {
    const hit = cache.get(p.id)
    // 실제 Google 정보나 진행 중인 조회는 건드리지 않는다. 이전 실패('error')는 저장 가능한 seed로 복구한다.
    if (hit && (typeof hit === 'object' || hit === 'loading')) continue
    cache.set(p.id, p)
    failedIds.delete(p.id)
    served++
  }
  if (!served) return
  // 예전 구조라면 GetPlace 가 필요했을 장소를 DB·자체 데이터로 채운 횟수 (모니터링용).
  noteDbServed(served)
  bump()
}

/**
 * 이름 없는 장소의 Google 이름을 사용자가 버튼으로 요청할 때만 불러온다 (자동 호출 없음).
 * 한 번 누를 때 최대 10곳이며, 받은 이름은 메모리에만 둔다 (Google 이름은 DB 저장 금지).
 */
const nameRequests = new Set<string>()
export function ensurePlaceNames(ids: readonly string[]): void {
  const missing = [...new Set(ids)].filter(id => {
    const entry = cache.get(id)
    return !!id && !id.startsWith('custom:') && !id.startsWith('pinlog-') && !nameRequests.has(id) && entry !== 'loading' && (!entry || entry === 'error' || entry.minimal)
  })
  for (const id of missing.slice(0, 10)) {
    if (placeQuotaDead()) return
    nameRequests.add(id)
    void details(id).then(p => {
      const current = cache.get(id)
      if (!current || current === 'error' || (typeof current === 'object' && current.minimal)) { cache.set(id, p); failedIds.delete(id); bump() }
    }).catch(() => { nameRequests.delete(id) }) // 실패해도 기존 이름·좌표를 유지한다.
  }
}

/**
 * DB First 조회: 화면이 가진 값 → 저장된 별칭·스냅샷·자체 추천 → 30일 좌표 캐시 순서로 채운다.
 * 그래도 좌표가 없는 장소는 GetPlace 를 자동 호출하지 않고 'error'(정보 없음)로 둔다.
 * fresh=true 는 사용자가 '다시 시도'·'Google 정보 불러오기'를 누른 경우에만 쓰며, 이때만 GetPlace 를 호출한다.
 */
export function ensure(ids: string[], seeds: readonly PlaceSeed[] = [], fresh = false) {
  // 전달받은 저장 가능 값으로 먼저 채운다. 검색 결과로 이미 아는 장소는 덮어쓰지 않는다.
  if (!fresh) seedPlaces(seeds)
  const missing = [...new Set(ids)].filter(id => !cache.has(id))
  if (!missing.length) return
  // L2 좌표 조회가 끝날 때까지 로딩으로 표시한다. 이 사이 중복 ensure는 no-op이 된다.
  missing.forEach(id => cache.set(id, 'loading'))
  bump()

  // 저장된 정보가 없는 장소: 화면은 '정보 없음'으로 두고 사용자의 재시도 버튼을 기다린다.
  const markMissing = (list: string[]) => {
    if (!list.length) return
    list.forEach(id => { cache.set(id, 'error'); failedIds.add(id) })
    bump()
  }

  if (fresh) {
    // 사용자가 명시적으로 요청한 경우에만 실제 GetPlace. 한도 차단 중이면 네트워크 없이 실패로 둔다.
    if (placeQuotaDead()) { markMissing(missing); return }
    for (const id of missing) {
      details(id).then(
        p => { cache.set(id, p); failedIds.delete(id); bump() },
        () => markMissing([id]),
      )
    }
    return
  }

  const seedById = new Map(seeds.map(s => [s.id, s]))
  void loadPlaceCoords(missing).then(coords => {
    // DB 좌표가 있으면 이름/별칭과 합쳐 Google 호출 없이 최소 카드를 만든다.
    const dbSeeds: PlaceSeed[] = []
    for (const id of missing) {
      const c = coords.get(id)
      if (c) dbSeeds.push({ ...(seedById.get(id) ?? { id }), id, lat: c.lat, lng: c.lng })
    }
    // 'loading' 은 seedPlaces 가 덮어쓰지 않으므로 먼저 비운다.
    dbSeeds.forEach(s => cache.delete(s.id))
    seedPlaces(dbSeeds)
    markMissing(missing.filter(id => cache.get(id) === 'loading'))
  }).catch(() => markMissing(missing))
}
// retry: 사용자가 누른 '다시 시도'. DB 최소 카드로 대체하지 않고 GetPlace 를 1회 호출한다.
export function retry(id: string) { failedIds.delete(id); cache.delete(id); ensure([id], [], true) }

// 정보를 못 채운 장소 ID. 자동 재조회 타이머·탭 복귀 재조회는 두지 않는다 (요청은 버튼으로만).
const failedIds = new Set<string>()

/** 사용자가 '다시 시도'를 눌렀을 때 정보를 못 채운 장소를 한 번 다시 조회한다. */
export function retryFailed() {
  const ids = [...failedIds].filter(id => cache.get(id) === 'error')
  if (!ids.length || placeQuotaDead()) return
  failedIds.clear()
  ids.forEach(id => cache.delete(id))
  ensure(ids, [], true)
}
/** 컴포넌트를 캐시에 구독시키고 조회 함수를 반환. */
// usePlaces: React 훅(use 로 시작하는 함수) - 캐시 변경 시 컴포넌트를 다시 그리게 하는 구독
export function usePlaces(): (id: string) => Entry | undefined {
  // 외부 저장소(캐시)를 구독, 구독 해제 함수를 반환 (addListener/removeListener)
  const v = useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => version)
  // 캐시가 바뀌기 전까지 동일 참조를 유지해, 메모이제이션된 핀/지도 레이어가 매 렌더마다 다시 만들어지지 않게 함.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // version 이 바뀔 때만 새 조회 함수 생성 (useMemo = 메모이제이션), 아니면 같은 함수 재사용
  return useMemo(() => (id: string) => cache.get(id), [v])
}
// infoOf: Entry가 객체(PlaceInfo)일 때만 반환, 아니면 null (loading/error 걸러냄)
export const infoOf = (e: Entry | undefined): PlaceInfo | null => (e && typeof e === 'object' ? e : null)

/** 이름 대신 쓰는 자리표시자. 이 값은 일정 별칭으로 저장하지 않는다. */
const PLACEHOLDER_NAMES = new Set(['저장된 장소', '저장된 숙소', '숙소', '장소'])
/**
 * 일정에 넣을 때 DB 에 함께 저장할 이름. 사용자가 입력한 별칭이 우선이고, 없으면 지금 화면에 보이는 이름.
 * (사용자 결정 2026-12-07: 새로고침 뒤에도 보이도록 일정 추가 시 표시 이름을 항목 별칭으로 저장한다.)
 */
export function entryName(id: string, alias?: string, shown?: string): string | undefined {
  const name = alias?.trim() || shown?.trim() || infoOf(cache.get(id))?.name?.trim()
  return name && !PLACEHOLDER_NAMES.has(name) ? name.slice(0, 120) : undefined
}

/**
 * 화면 캐시에 있는 자체 데이터 장소('pinlog-': OSM 카탈로그·편집 추천·방송)의 값을 스냅샷 입력으로 돌려준다.
 * Google 콘텐츠가 아니라서 영구 저장할 수 있다. 일정·보관함에 넣은 직후 저장해야 새로고침 뒤에도 이름이 남는다.
 */
export function ownPlaceSeeds(ids: readonly string[]): (PlaceSeed & { source: 'osm' | 'curated' })[] {
  return ids.flatMap(id => {
    const p = id.startsWith('pinlog-') ? infoOf(cache.get(id)) : null
    if (!p || !p.name || p.name === '저장된 장소') return []
    return [{
      id, name: p.name, lat: p.lat, lng: p.lng,
      ...(p.address ? { address: p.address } : {}),
      ...(p.cat ? { cat: p.cat } : {}),
      source: /osm-(node|way|relation)-\d+/.test(id) ? 'osm' as const : 'curated' as const,
    }]
  })
}

// ---- 상세(사진·요약·후기) 캐시 ----
// 목록 조회(SEARCH_FIELDS)에는 넣지 않고, 카드가 열릴 때만 비싼 필드를 따로 요청한다.
/** 지도 카드에 보여줄 구글 상세 내용. */
export type PlaceDetail = {
  // photos: 사진 URL + 제공자 표기 (구글 약관상 출처 표기가 필요). 프로젝트 권한에 따라 비어 있을 수 있다
  photos: { url: string; credit?: string }[]
  // reviews: 사람들 후기 (글쓴이·별점·작성 시점)
  reviews: { author: string; text: string; rating?: number; when?: string }[]
  // summary: 구글 편집 요약 ("도톤보리의 오코노미야키 전문점" 같은 한 줄 설명)
  summary?: string
  // reviewSummary: 구글 Gemini 후기 요약 (사진·후기 원문이 안 올 때 무엇을 하는 집인지 알려줌)
  reviewSummary?: { text: string; note?: string }
  // type: 카테고리보다 세부적인 업종 이름 (예: 게 요리 전문점)
  type?: string
  // hours: 오늘 영업시간 한 줄
  hours?: string
  // openNow: 상세 조회 시점의 현재 영업 여부
  openNow?: boolean
  // website: 가게 홈페이지 (메뉴판이 있는 곳이 많다)
  website?: string
  // photosUrl / reviewsUrl: 구글 지도 사진·후기 탭 링크
  photosUrl?: string
  reviewsUrl?: string
  // price: 가격대 기호 (\u20a9~\u20a9\u20a9\u20a9\u20a9)
  price?: string
  // nativeName / nativeArea: 타베로그 검색에 쓸 일본어 상점명·지역 (일본 장소만)
  nativeName?: string
  nativeArea?: string
  /** 정규 영업시간(요일별). 상세를 열었을 때만 채워지며, 최적화의 Hard Constraint에 쓴다. */
  openingPeriods?: OpenPeriod[]
}
// DETAIL_FIELDS: 상세 카드용 필드 (사진·후기·요약·업종·영업시간·링크)
// 주의: Google Maps "Demo Key" 는 사용자 사진·후기(googleMapsLinks 포함)를 응답에서 제외한다.
//       필드는 정상 요청이라 오류가 아니라 빈 값으로 오고, 결제 계정을 연결한 표준 키에서만 채워진다.
// 상세 조회 한 번으로 최소 카드의 이름·주소·좌표도 함께 갱신한다(추가 호출 없음).
// 비싼 Atmosphere/Enterprise 필드는 상세에서만 요청한다.
const DETAIL_FIELDS = [...SEARCH_FIELDS, ...DETAIL_EXTRA_FIELDS]
// NATIVE_LANG: 현지 원문 이름을 조회할 국가별 언어 코드. 여기 없는 나라는 원문 조회를 건너뛴다.
const NATIVE_LANG: Record<string, string> = {
  JP: 'ja', CN: 'zh-CN', TW: 'zh-TW', HK: 'zh-HK', MO: 'zh-TW', TH: 'th', VN: 'vi',
}
// PRICE: 구글 가격대 enum → 기호
const PRICE: Record<string, string> = {
  PRICE_LEVEL_INEXPENSIVE: '\u20a9', PRICE_LEVEL_MODERATE: '\u20a9\u20a9', PRICE_LEVEL_EXPENSIVE: '\u20a9\u20a9\u20a9', PRICE_LEVEL_VERY_EXPENSIVE: '\u20a9\u20a9\u20a9\u20a9',
}
// detailsCache: 장소 ID → 상세 내용 또는 상태 (Map = HashMap)
const detailsCache = new Map<string, PlaceDetail | 'loading' | 'error'>()
// detailSubs: 상세 캐시 구독자 목록
const detailSubs = new Set<() => void>()
// detailVersion: 상세 캐시 변경 횟수
let detailVersion = 0
// detailBump: 버전 증가 후 구독자에게 알림
const detailBump = () => { detailVersion++; detailSubs.forEach(f => f()) }

/** 카드가 열릴 때 한 번만 사진·후기를 조회한다 (같은 장소를 다시 눌러도 재사용). */
// ensureDetail: 상세 정보를 캐시에 없을 때만 조회 (country 는 일본어 이름 조회 여부 판단에 씀)
export function ensureDetail(id: string, country?: string) {
  // 이미 조회 중이거나 결과가 있으면 종료
  if (detailsCache.has(id)) return
  // 오늘 GetPlace 할당량이 없으면 네트워크 없이 실패 (사진은 Commons 로 계속 시도)
  if (placeQuotaDead()) {
    detailsCache.set(id, 'error')
    detailBump()
    return
  }
  // 우선 로딩 상태로 표시
  detailsCache.set(id, 'loading')
  detailBump()
  // 비동기 조회: 성공 시 캐시 저장, 실패 시 'error', 끝나면 알림 (whenComplete)
  ;(async () => {
    // places 라이브러리와 Place 클래스
    const { Place } = await lib()
    // 한국어로 상세 필드 조회 (GetPlace 큐로 직렬화)
    const place = new Place({ id, requestedLanguage: 'ko' })
    await withGoogleUsage('places-get-place', 'details', () => enqueuePlace(() => place.fetchFields({ fields: DETAIL_FIELDS })), { retry: true })
    // 같은 응답의 기본 필드로 최소 카드를 실제 Google 정보로 교체한다. 이 값은 런타임 캐시에만 둔다.
    const basic = toInfo(place)
    if (basic) {
      cache.set(id, basic)
      failedIds.delete(id)
      rememberPlaceCoords([basic])
      bump()
    }
    // 사진: 최대 4장, 480px URL 로 변환 (getURI 가 키를 포함한 URL 을 준다)
    // 사진 미디어는 앱 사용량 계층 밖의 Place Photos 요청일 수 있어 장수를 보수적으로 제한한다.
    const photos = (place.photos ?? []).slice(0, 4).map(p => {
      const credit = p.authorAttributions?.[0]?.displayName
      return { url: p.getURI({ maxWidth: 480 }), ...(credit ? { credit } : {}) }
    })
    // 후기: 본문이 있는 것만 최대 4개
    const reviews = (place.reviews ?? []).slice(0, 4).flatMap(r =>
      r.text
        ? [{ author: r.authorAttribution?.displayName ?? 'Google 사용자', text: r.text, ...(r.rating != null ? { rating: r.rating } : {}), ...(r.relativePublishTimeDescription ? { when: r.relativePublishTimeDescription } : {}) }]
        : [])
    // 오늘 요일 영업시간 한 줄: weekdayDescriptions 는 언어마다 배열 순서가 달라 요일 이름으로 찾는다
    const today = ['일', '월', '화', '수', '목', '금', '토'][new Date().getDay()]
    const hours = place.currentOpeningHours?.weekdayDescriptions?.find(d => d.startsWith(`${today}요일`))
    // JS SDK의 OpeningHours 에는 openNow getter가 없어 periods와 UTC 오프셋으로 계산한다.
    const openNow = isOpenNow(place.currentOpeningHours?.periods, place.utcOffsetMinutes)
    // 정규 영업시간은 반복되는 주간 스케줄이라 미래 날짜 일정 최적화에도 쓸 수 있다.
    // 상세를 열지 않은 장소는 이 값이 없으므로 최적화에서 '미확인'으로 남는다(추가 API 호출 없음).
    const regular = place.regularOpeningHours?.periods?.map(p => ({
      open: { day: p.open.day, hour: p.open.hour, minute: p.open.minute },
      close: p.close ? { day: p.close.day, hour: p.close.hour, minute: p.close.minute } : null,
    }))
    // Gemini 후기 요약 (구글 고지문 포함)
    const gist = place.reviewSummary?.text
      ? { text: place.reviewSummary.text, note: place.reviewSummary.disclosureText ?? undefined }
      : undefined
    // 가격대 기호 (없으면 undefined)
    const price = place.priceLevel ? PRICE[place.priceLevel] : undefined
    // 현지 원문 이름·지역도 확인한다.
    // 구글의 한국어 응답은 이름이 로마자/한국어로 바뀌어 오므로, 상세 화면에 원문을 함께 보여주고
    // 일본 음식점은 타베로그 검색에 일본어 이름을 쓴다 (한국어·로마자로는 매장이 걸리지 않는다).
    let nativeName: string | undefined
    let nativeArea: string | undefined
    // 국가별 현지 언어 (모르는 나라는 원문 조회를 생략한다)
    // minimal 카드는 country가 없을 수 있으므로 상세 응답의 국가 코드를 우선 사용한다.
    const countryCode = basic?.country ?? country
    const nativeLang = countryCode ? NATIVE_LANG[countryCode] : undefined
    if (nativeLang && !placeQuotaDead()) {
      try {
        // 같은 장소를 현지 언어로 한 번 더 조회 (이름·주소만). 비필수라 90% 도달 시 생략된다.
        const native = new Place({ id, requestedLanguage: nativeLang })
        await withGoogleUsage('places-get-place', 'native-name', () => enqueuePlace(() => native.fetchFields({ fields: ['id', 'displayName', 'addressComponents'] })), { essential: false })
        // comp: 주소 구성요소 longText (예: 大阪府, 大阪市)
        const comp = (type: string) => native.addressComponents?.find(c => c.types.includes(type))?.longText
        // 타베로그 지역명은 '大阪' 처럼 짧은 형태: 都/道/府/県 접미사를 떼어낸다
        const pref = comp('administrative_area_level_1')?.replace(/[都道府県]$/, '')
        nativeName = native.displayName || undefined
        nativeArea = pref ?? undefined
      } catch {
        // 현지 이름을 못 가져와도 카드는 그대로 보여준다
      }
    }
    // 구글 지도 사진·후기 탭 링크
    const links = place.googleMapsLinks
    const photosUrl = links?.photosURI ?? undefined
    const reviewsUrl = links?.reviewsURI ?? undefined
    // 결과 저장 (선택 필드는 있을 때만 포함)
    detailsCache.set(id, {
      photos, reviews,
      ...(place.editorialSummary ? { summary: place.editorialSummary } : {}),
      ...(gist ? { reviewSummary: gist } : {}),
      ...(place.primaryTypeDisplayName ? { type: place.primaryTypeDisplayName } : {}),
      ...(hours ? { hours } : {}),
      ...(openNow !== undefined ? { openNow } : {}),
      ...(place.websiteURI ? { website: place.websiteURI } : {}),
      ...(photosUrl ? { photosUrl } : {}),
      ...(reviewsUrl ? { reviewsUrl } : {}),
      ...(price ? { price } : {}),
      ...(nativeName ? { nativeName } : {}),
      ...(nativeArea ? { nativeArea } : {}),
      ...(regular?.length ? { openingPeriods: regular } : {}),
    })
  })().catch(() => detailsCache.set(id, 'error')).finally(detailBump)
}
// retryDetail: 실패한 상세를 지우고 다시 조회
export function retryDetail(id: string, country?: string) { detailsCache.delete(id); ensureDetail(id, country) }
/** 이미 상세를 불러온 장소의 일본어 이름·지역 (없으면 undefined). 목록 카드의 타베로그 링크도 이걸 쓴다. */
export function nativeOf(id: string) {
  // 캐시된 상세만 읽는다 (새 요청 없음)
  const e = detailsCache.get(id)
  return e && typeof e === 'object' ? { name: e.nativeName, area: e.nativeArea } : undefined
}

/** 상세 캐시를 구독하고, 이미 불러온 장소의 정규 영업시간을 꺼내는 함수를 돌려준다 (새 요청 없음). */
export function useOpeningPeriods() {
  const v = useSyncExternalStore(f => { detailSubs.add(f); return () => detailSubs.delete(f) }, () => detailVersion)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (id: string) => { const e = detailsCache.get(id); return e && typeof e === 'object' ? e.openingPeriods : undefined }, [v])
}

/** 컴포넌트를 상세 캐시에 구독시키고, 선택된 장소의 상세를 돌려준다. */
// useDetail: 이미 불러온 상세만 돌려준다. 상세 카드를 열어도 GetPlace 를 자동 호출하지 않으며,
// 사진·후기·영업시간은 사용자가 'Google 정보 불러오기'(retryDetail)를 눌렀을 때만 조회한다.
export function useDetail(id?: string): PlaceDetail | 'loading' | 'error' | undefined {
  // 외부 저장소(상세 캐시)를 구독
  const v = useSyncExternalStore(f => { detailSubs.add(f); return () => detailSubs.delete(f) }, () => detailVersion)
  // id 또는 캐시 버전이 바뀔 때만 다시 꺼냄
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (id ? detailsCache.get(id) : undefined), [id, v])
}
