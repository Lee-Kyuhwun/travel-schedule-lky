/**
 * @file kansaiPlaces.ts — 첨부 간사이 패키지(명소 570 + 역·거점 162)를 Google 없이 이름으로 찾는다.
 *
 * Google 약관(2026-12-08 사용자 결정): Place ID 와 패키지의 한/일 이름·분류만 두고 평점·사진은 넣지 않는다.
 * Google 좌표는 최대 30일 보관 가능 → 확인일(d)부터 COORD_TTL_DAYS 가 지난 항목은 검색에 쓰지 않는다.
 * 데이터는 scripts/import-kansai-places.mjs 가 만든 src/kansaiPlaces.json 이며 처음 검색할 때만 동적 import 한다.
 */
import type { Cat, PlaceInfo } from './logic.ts'

export type KansaiPlace = {
  id: string; p: string; ko: string; ja: string; city: string; area: string
  c: string; sc: string; lat: number; lng: number; d: string
}

/** Google Maps Platform Service Specific Terms: Places 위도·경도는 최대 30일 캐시. */
export const COORD_TTL_DAYS = 30
/** 확인일로부터 30일이 지나지 않았으면 true. */
export const coordFresh = (x: Pick<KansaiPlace, 'd'>, now = Date.now()) =>
  now - Date.parse(x.d + 'T00:00:00Z') < COORD_TTL_DAYS * 864e5

const norm = (s: string) => s.normalize('NFKC').replace(/[\s·・()\-]/g, '').toLowerCase()

/** 패키지 분류 → 앱 카테고리. 역·행정처럼 맞는 카테고리가 없으면 넣지 않는다. */
function catOfKansai(x: KansaiPlace): Cat | undefined {
  if (x.sc === '공항·터미널') return 'airport'
  if (x.c === '카페') return 'cafe'
  if (/쇼핑|시장/.test(x.c)) return 'shopping'
  if (/교통|행정/.test(x.c)) return undefined
  return 'sight'
}

/** 순수 검색 함수 (테스트 대상): 완전 일치 > 앞부분 일치 > 포함 순, 최대 limit 곳. */
export function searchKansaiPlaces(list: readonly KansaiPlace[], q: string, limit = 8, now = Date.now()): PlaceInfo[] {
  const key = norm(q)
  if (key.length < 2) return []
  const scored: [number, KansaiPlace][] = []
  for (const x of list) {
    if (!coordFresh(x, now)) continue // 30일 지난 Google 좌표는 쓰지 않는다
    const names = [norm(x.ko), norm(x.ja)]
    const score = names.some(n => n === key) ? 3 : names.some(n => n.startsWith(key)) ? 2 : names.some(n => n.includes(key)) ? 1 : 0
    if (score) scored.push([score, x])
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].ko.length - b[1].ko.length).slice(0, limit).map(([, x]) => {
    const cat = catOfKansai(x)
    return {
      id: x.p, name: x.ko, address: [x.area, x.sc].filter(Boolean).join(' · '), lat: x.lat, lng: x.lng,
      ...(cat ? { cat } : {}), source: 'google', country: 'JP', area: x.area, nativeName: x.ja, minimal: true,
    }
  })
}

let loading: Promise<KansaiPlace[]> | null = null
/** 데이터를 한 번만 불러온다. 실패하면 빈 목록(검색은 Google 로 계속). */
export function loadKansaiPlaces(): Promise<KansaiPlace[]> {
  loading ??= import('./kansaiPlaces.json').then(m => (m.default ?? m) as KansaiPlace[]).catch(() => [])
  return loading
}
