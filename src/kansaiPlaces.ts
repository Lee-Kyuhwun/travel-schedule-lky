/**
 * @file kansaiPlaces.ts — 첨부 간사이 패키지(명소 570 + 역·거점 162)를 Google 없이 이름으로 찾는다.
 *
 * Google 약관(2026-12-08 사용자 결정): Place ID 와 패키지의 한/일 이름·분류만 두고 평점·사진은 넣지 않는다.
 * Google 좌표는 최대 30일 보관 가능 → 확인일(d)부터 COORD_TTL_DAYS 가 지난 항목은 검색에 쓰지 않는다.
 * 데이터는 scripts/import-kansai-places.mjs 가 만든 src/kansaiPlaces.json 이며 처음 검색할 때만 동적 import 한다.
 */
import { poiCuisineOf, type Cat, type PlaceInfo } from './logic.ts'

export type KansaiPlace = {
  id: string; p: string; ko: string; ja: string; city: string; area: string
  /** d: Google 좌표 확인일. 맛집(타베로그·OSM 좌표)처럼 Google 좌표가 아니면 없다(만료 없음). */
  c: string; sc: string; lat: number; lng: number; d?: string
  /** 맛집만: 타베로그 점수·리뷰 수·매장 URL (첨부 자료 값). */
  ts?: number; tr?: number; tu?: string
}

/** Google Maps Platform Service Specific Terms: Places 위도·경도는 최대 30일 캐시. */
export const COORD_TTL_DAYS = 30
/** 확인일로부터 30일이 지나지 않았으면 true. */
export const coordFresh = (x: Pick<KansaiPlace, 'd'>, now = Date.now()) =>
  !x.d || now - Date.parse(x.d + 'T00:00:00Z') < COORD_TTL_DAYS * 864e5

const norm = (s: string) => s.normalize('NFKC').replace(/[\s·・()\-]/g, '').toLowerCase()

/** 패키지 분류 → 앱 카테고리. 역·행정처럼 맞는 카테고리가 없으면 넣지 않는다. */
function catOfKansai(x: KansaiPlace): Cat | undefined {
  if (x.sc === '공항·터미널') return 'airport'
  if (x.c === '음식점') return /베이커리|빵/.test(x.sc) ? 'bakery' : /카페|디저트|스위츠/.test(x.sc) ? 'cafe' : /이자카야|주점/.test(x.sc) ? 'bar' : 'restaurant'
  if (x.c === '카페') return 'cafe'
  if (/쇼핑|시장/.test(x.c)) return 'shopping'
  if (/교통|행정/.test(x.c)) return undefined
  return 'sight'
}

const CITY_WORDS: Record<string, string> = { osaka: '오사카大阪osaka', kyoto: '교토京都kyoto', nara: '나라奈良nara' }

/**
 * 이름이 맞는 항목 (완전 일치 > 앞부분 일치 > 포함 > 단어별 일치, 같으면 짧은 이름 먼저). 좌표 만료와 무관.
 * 단어별 일치: "교토 요도바시"처럼 순서가 다르거나 도시·지역 이름이 붙어도, 모든 단어가 이름·도시·지역에 있고
 * 그중 하나 이상이 이름에 있으면 찾는다.
 */
export function matchKansaiPlaces(list: readonly KansaiPlace[], q: string): KansaiPlace[] {
  const key = norm(q)
  if (key.length < 2) return []
  const words = q.split(/\s+/).map(norm).filter(Boolean)
  const scored: [number, KansaiPlace][] = []
  for (const x of list) {
    const names = [norm(x.ko), norm(x.ja)]
    let score = names.some(n => n === key) ? 4 : names.some(n => n.startsWith(key)) ? 3 : names.some(n => n.includes(key)) ? 2 : 0
    if (!score && words.length > 1) {
      const place = `${names.join('|')}|${CITY_WORDS[x.city] ?? ''}|${norm(x.area)}`
      // 이름에 들어간 단어가 많을수록 위로 (도시·지역으로만 맞은 단어보다 이름 일치가 정확하다)
      const inName = words.filter(w => w.length >= 2 && names.some(n => n.includes(w))).length
      if (inName && words.every(w => place.includes(w))) score = inName / (words.length + 1)
    }
    if (score) scored.push([score, x])
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].ko.length - b[1].ko.length).map(([, x]) => x)
}

type Coord = { lat: number; lng: number }
/**
 * 순수 검색 함수 (테스트 대상), 최대 limit 곳.
 * 내장 좌표가 30일을 넘으면 refreshed(Place ID) 의 좌표를 쓴다. 같은 장소가 Google 검색에 나오면
 * 그 좌표가 30일 좌표 캐시(google_place_coords)에 새로 저장되므로, 그 값으로 만료가 갱신되는 셈이다.
 * 새 좌표도 없으면 검색에서 뺀다.
 */
export function searchKansaiPlaces(list: readonly KansaiPlace[], q: string, limit = 8, now = Date.now(),
  refreshed: (placeId: string) => Coord | null | undefined = () => null): PlaceInfo[] {
  const out: PlaceInfo[] = []
  for (const x of matchKansaiPlaces(list, q)) {
    const c = coordFresh(x, now) ? x : refreshed(x.p)
    if (!c) continue
    out.push(infoOf(x, c))
    if (out.length === limit) break
  }
  return out
}

/** 지도·목록용 최소 PlaceInfo. 음식이면 이름·소분류로 음식 종류 아이콘을 붙인다. */
function infoOf(x: KansaiPlace, c: Coord): PlaceInfo {
  const cat = catOfKansai(x)
  const food = cat === 'restaurant' || cat === 'cafe' || cat === 'bar' || cat === 'bakery'
  return {
    id: x.p, name: x.ko, address: [x.area, x.sc].filter(Boolean).join(' · '), lat: c.lat, lng: c.lng,
    ...(cat ? { cat } : {}), source: 'google', country: 'JP', area: x.area, nativeName: x.ja, minimal: true,
    ...(food ? poiCuisineOf({ name: x.ko + ' ' + x.sc, native: x.ja }) : {}),
    ...(x.ts != null ? { tabelogScore: x.ts } : {}), ...(x.tr != null ? { tabelogReviews: x.tr } : {}), ...(x.tu ? { tabelogUrl: x.tu } : {}),
  }
}

/** 저장된 일정 장소(새로고침 뒤 스냅샷)에도 타베로그 점수 등을 다시 붙이기 위한 조회. */
export function tabelogOf(list: readonly KansaiPlace[], placeId: string): Pick<PlaceInfo, 'tabelogScore' | 'tabelogReviews' | 'tabelogUrl'> | null {
  const x = list.find(r => r.p === placeId)
  return x?.ts != null ? { tabelogScore: x.ts, ...(x.tr != null ? { tabelogReviews: x.tr } : {}), ...(x.tu ? { tabelogUrl: x.tu } : {}) } : null
}

type Box = { north: number; south: number; east: number; west: number }
/**
 * 지도 영역 안의 같은 카테고리 장소 (사용자 결정 2026-12-08: '이 지역 찾기'는 첨부 데이터만).
 * 좌표가 만료된 항목은 뺀다. limit 를 넘으면 고르게 건너뛰어 화면 전체에 퍼지게 한다.
 */
export function kansaiInView(list: readonly KansaiPlace[], cat: Cat, b: Box, now = Date.now(), limit = 60): PlaceInfo[] {
  const hit = list.filter(x => catOfKansai(x) === cat && coordFresh(x, now)
    && x.lat <= b.north && x.lat >= b.south && x.lng <= b.east && x.lng >= b.west)
  const step = Math.ceil(hit.length / limit)
  return hit.filter((_, i) => i % step === 0).map(x => infoOf(x, x))
}

/** 지도에서 누른 Google 기본 아이콘(Place ID)이 첨부 데이터에 있으면 그 장소. 좌표는 방금 누른 위치를 쓴다. */
export function kansaiByPlaceId(list: readonly KansaiPlace[], placeId: string, at: Coord): PlaceInfo | null {
  const x = list.find(r => r.p === placeId)
  return x ? infoOf(x, at) : null
}

let loading: Promise<KansaiPlace[]> | null = null
/** 데이터를 한 번만 불러온다. 실패하면 빈 목록(검색은 Google 로 계속). */
export function loadKansaiPlaces(): Promise<KansaiPlace[]> {
  loading ??= import('./kansaiPlaces.json').then(m => (m.default ?? m) as KansaiPlace[]).catch(() => [])
  return loading
}
