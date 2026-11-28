/**
 * @file mapsLinkClient.ts — 공유 링크를 실제 PlaceInfo 로 확인하는 브라우저 계층
 *
 * 역할: 서버의 URL 힌트 → 기존 Place 캐시·GetPlace·Text Search 순서로 장소 확인.
 *       Place ID가 있으면 검색 없이 상세 1회, 이름+좌표면 좁은 반경 검색 1회만 쓴다.
 * 의존성: mapsLink.ts(파서), places.ts(캐시·한도·검색), logic.ts(거리).
 * 데이터 흐름: LinkImport → resolveMapsLink → /api/v1/place-link → fetchPlaceById/searchLinkCandidates → 동일 캐시.
 * Java 대응: 서비스 파사드. 외부 API를 직접 부르지 않고 기존 Provider 계층에 위임한다.
 * 학습 문법: 판별 유니온, Promise 캐시, 성능 측정(performance.now), 예외 메시지 변환.
 */

import { distance, type PlaceInfo } from './logic'
import type { ParsedMapsLink } from './lib/mapsLink'
import { extractMapsUrl } from './lib/mapsLink'
import { fetchPlaceById, hasCachedPlace, remember, searchLinkCandidates, searchText } from './places'

export type LinkResolveResult =
  | { status: 'resolved'; place: PlaceInfo; hint: ParsedMapsLink; meta: LinkMeta }
  | { status: 'ambiguous'; candidates: PlaceInfo[]; hint: ParsedMapsLink; meta: LinkMeta }
  | { status: 'error'; message: string; hint?: ParsedMapsLink; meta: LinkMeta }

export type LinkMeta = {
  /** 서버 힌트 + 장소 확인에 걸린 전체 시간(ms). 실측값이다. */
  ms: number
  /** 같은 링크를 이 탭에서 다시 분석했는지 */
  cache: 'hit' | 'miss'
  /** 어떤 경로로 장소를 확인했는지 */
  strategy: 'place-id' | 'name-search' | 'name-global' | 'none'
  /** Google Places 호출 횟수(앱 기준 추정: 캐시 적중 시 0) */
  apiCalls: number
  candidates: number
}

type Cached = { at: number; value: Promise<LinkResolveResult> }
const CACHE_MS = 5 * 60_000
const cache = new Map<string, Cached>()

const WORLD = {
  center: { lat: 0, lng: 0 },
  radius: 50_000,
  bounds: { north: 85, south: -85, east: 180, west: -180 },
}

function messageOf(e: unknown): string {
  const msg = e instanceof Error ? e.message : ''
  if (/한도|quota|429/i.test(msg)) return '오늘 Google 장소 조회 한도에 도달했어요. 내일 다시 시도하거나 아래에서 직접 검색해 주세요.'
  if (/로그인|401|403|json/i.test(msg)) return '로그인 상태를 확인한 뒤 다시 시도해 주세요.'
  return msg || '링크를 분석하지 못했어요. 아래 검색창에서 장소를 직접 찾아 주세요.'
}

async function requestHint(url: string): Promise<ParsedMapsLink> {
  const res = await fetch('/api/v1/place-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
  const type = res.headers.get('content-type') ?? ''
  // proxy 가 로그인 화면으로 보낸 경우 HTML 이 온다. JSON 이 아니면 세션 안내로 바꾼다.
  if (!type.includes('application/json')) throw new Error('로그인이 필요해요.')
  const json = (await res.json().catch(() => null)) as
    | { data?: ParsedMapsLink; error?: { message?: string } }
    | null
  if (!res.ok || !json?.data) throw new Error(json?.error?.message ?? '링크를 분석하지 못했어요.')
  return json.data
}

function near(list: PlaceInfo[], center: { lat: number; lng: number }) {
  return list
    .map(p => ({ p, d: distance(p, center) }))
    .filter(x => x.d <= 500)
    .sort((a, b) => a.d - b.d)
}

async function resolve(url: string, started: number, cacheState: LinkMeta['cache']): Promise<LinkResolveResult> {
  const hint = await requestHint(url)
  const base: LinkMeta = { ms: 0, cache: cacheState, strategy: 'none', apiCalls: 0, candidates: 0 }

  // 1) Place ID: 공식 식별자이므로 검색 없이 상세 1회. 기존 캐시에 있으면 0회.
  if (hint.placeId) {
    try {
      const cached = hasCachedPlace(hint.placeId)
      const place = await fetchPlaceById(hint.placeId)
      remember([place])
      return {
        status: 'resolved',
        place,
        hint,
        meta: { ...base, ms: Math.round(performance.now() - started), strategy: 'place-id', apiCalls: cached ? 0 : 1 },
      }
    } catch (e) {
      return {
        status: 'error',
        message: messageOf(e),
        hint,
        meta: { ...base, ms: Math.round(performance.now() - started) },
      }
    }
  }

  // 2) 이름 + 실제 장소 좌표: 500m 안에서만 검색하고, 150m 안에 하나만 있으면 자동 선택.
  //    지도 중심(@)만 있으면 검색 기준으로만 쓰고 자동 확정하지 않는다.
  //    중심은 장소 위치가 아니므로 150m 규칙의 근거로 쓰지 않는다.
  const exactAnchor = hint.lat != null && hint.lng != null ? { lat: hint.lat, lng: hint.lng } : undefined
  const exact = !!exactAnchor
  const anchor = exactAnchor ?? hint.center
  if (hint.name && anchor) {
    const center = anchor
    try {
      const found = await searchLinkCandidates(hint.name, center, 500)
      remember(found)
      const within = near(found, center)
      const meta = { ...base, ms: Math.round(performance.now() - started), strategy: 'name-search' as const, apiCalls: 1, candidates: within.length }
      if (within.length) {
        // 실제 좌표가 있을 때만 이름+거리로 확정한다. 지도 중심만 있으면 사용자가 고른다.
        const first = within[0]
        const second = within[1]
        if (exact && first.d <= 150 && (!second || second.d > 300)) {
          return { status: 'resolved', place: first.p, hint, meta }
        }
        return {
          status: 'ambiguous',
          candidates: within.slice(0, 5).map(x => x.p),
          hint,
          meta,
        }
      }
      return {
        status: 'error',
        message: 'URL의 좌표 근처에서 같은 이름의 장소를 찾지 못했어요. 아래 검색창에서 직접 확인해 주세요.',
        hint,
        meta,
      }
    } catch (e) {
      return { status: 'error', message: messageOf(e), hint, meta: { ...base, ms: Math.round(performance.now() - started) } }
    }
  }

  // 3) 이름만 있는 링크: 동일 이름의 다른 지점을 구분할 수 없으므로 자동 등록하지 않고 후보만 보여 준다.
  if (hint.name) {
    try {
      const found = await searchText(hint.name, WORLD)
      remember(found)
      const meta = { ...base, ms: Math.round(performance.now() - started), strategy: 'name-global' as const, apiCalls: 1, candidates: found.length }
      if (found.length) return { status: 'ambiguous', candidates: found.slice(0, 5), hint, meta }
      return {
        status: 'error',
        message: '이 이름의 장소를 찾지 못했어요. 아래 검색창에서 직접 찾아 주세요.',
        hint,
        meta,
      }
    } catch (e) {
      return { status: 'error', message: messageOf(e), hint, meta: { ...base, ms: Math.round(performance.now() - started) } }
    }
  }

  return {
    status: 'error',
    message: hint.message ?? '링크에서 장소를 확인하지 못했어요. 아래 검색창에서 직접 찾아 주세요.',
    hint,
    meta: { ...base, ms: Math.round(performance.now() - started) },
  }
}

/** 같은 링크의 반복 분석을 5분간 재사용한다. 실패는 캐시하지 않아 바로 재시도할 수 있다. */
export function resolveMapsLink(input: string): Promise<LinkResolveResult> {
  const url = extractMapsUrl(input) ?? input.trim()
  const key = url
  if (!key) return Promise.resolve({
    status: 'error',
    message: 'Google 지도 링크를 붙여넣어 주세요.',
    meta: { ms: 0, cache: 'miss', strategy: 'none', apiCalls: 0, candidates: 0 },
  })
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < CACHE_MS) {
    // 캐시 응답은 현재 대기 시간과 API 0회를 보여 준다. 원래 분석 시간은 meta.ms 가 아니라
    // cache:'hit' 표시로 구분한다.
    const t = performance.now()
    return hit.value.then(r => ({
      ...r,
      meta: { ...r.meta, cache: 'hit' as const, ms: Math.round(performance.now() - t), apiCalls: 0 },
    }))
  }
  const started = performance.now()
  const value = resolve(key, started, 'miss').catch(e => ({
    status: 'error' as const,
    message: messageOf(e),
    meta: { ms: Math.round(performance.now() - started), cache: 'miss' as const, strategy: 'none' as const, apiCalls: 0, candidates: 0 },
  }))
  cache.set(key, { at: Date.now(), value })
  // 실패 결과는 다음 시도에서 네트워크를 다시 쓸 수 있게 캐시에서 뺀다.
  void value.then(r => { if (r.status === 'error') cache.delete(key) })
  return value
}
