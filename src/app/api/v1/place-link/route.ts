/**
 * @file place-link/route.ts — Google Maps 공유 링크 해석 API
 *
 * 역할: 붙여넣은 링크를 검증하고, 단축 링크만 서버에서 안전하게 리다이렉트를 따라간 뒤
 *       Place ID·장소명·좌표 힌트를 돌려준다. Google Places 호출은 브라우저의 기존 캐시·한도 계층이 담당한다.
 * 의존성: mapsLink.ts(순수 파서), mapsLinkFetch.ts(SSRF 방어 리다이렉트), NextResponse.
 * 데이터 흐름: POST { url } → 허용 도메인 검사 → (단축) 30x 추적 → 힌트 JSON. Google API 키를 쓰지 않는다.
 * Java 대응: @RestController + 외부 URL 검증 서비스. 인증은 proxy.ts 가 먼저 처리한다.
 * 학습 문법: Route Handler(POST), Request.json, NextResponse.json, AbortSignal, 모듈 스코프 rate limit.
 */

import { NextResponse } from 'next/server'
import { extractMapsUrl, parseMapsUrl, type ParsedMapsLink } from '../../../../lib/mapsLink'
import { MapsLinkError, resolveShortMapsLink } from '../../../../lib/mapsLinkFetch'

export const runtime = 'nodejs'

const WINDOW_MS = 60_000
const LIMIT = 30
const hits = new Map<string, { at: number; count: number }>()

function clientKey(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || req.headers.get('x-real-ip') || 'local'
}

function rateLimited(req: Request): boolean {
  const key = clientKey(req)
  const now = Date.now()
  const hit = hits.get(key)
  if (!hit || now - hit.at > WINDOW_MS) {
    hits.set(key, { at: now, count: 1 })
    return false
  }
  hit.count += 1
  // 오래된 키가 무한히 쌓이지 않도록 가끔 정리한다.
  if (hits.size > 500) for (const [k, v] of hits) if (now - v.at > WINDOW_MS) hits.delete(k)
  return hit.count > LIMIT
}

function fail(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status, headers: { 'Cache-Control': 'no-store' } })
}

/** POST /api/v1/place-link — URL 힌트만 반환한다. 장소 상세 조회는 클라이언트가 기존 캐시로 한다. */
export async function POST(req: Request) {
  if (rateLimited(req)) return fail('rate_limited', '링크 분석 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.', 429)

  const length = Number(req.headers.get('content-length') ?? 0)
  if (length > 8192) return fail('too_large', '링크가 너무 길어요.', 413)

  // Content-Length 를 생략한 청크 요청도 실제 본문 길이로 한 번 더 막는다.
  let text: string
  try { text = await req.text() } catch { return fail('bad_request', '요청 본문을 읽지 못했어요.', 400) }
  if (text.length > 8192) return fail('too_large', '링크가 너무 길어요.', 413)
  let body: unknown
  try { body = JSON.parse(text) } catch { return fail('bad_request', '요청 형식이 올바르지 않아요.', 400) }
  const raw = body && typeof body === 'object' && 'url' in body && typeof (body as { url: unknown }).url === 'string'
    ? (body as { url: string }).url
    : ''
  const extracted = extractMapsUrl(raw) ?? raw.trim()
  if (!extracted) return fail('invalid_url', 'Google 지도 링크를 붙여넣어 주세요.', 400)

  let parsed: ParsedMapsLink = parseMapsUrl(extracted)
  if (parsed.kind === 'invalid') return fail('invalid_url', parsed.message ?? '올바른 Google 지도 링크가 아니에요.', 400)

  // 단축 URL은 서버에서만 리다이렉트를 따라간다. 외부 도메인으로 가면 요청하지 않고 거부한다.
  if (parsed.kind === 'redirect') {
    try {
      const { url } = await resolveShortMapsLink(parsed.resolvedUrl)
      parsed = parseMapsUrl(url)
      if (parsed.kind === 'redirect') return fail('not_redirect', '단축 링크의 원래 주소를 확인하지 못했어요.', 422)
      if (parsed.kind === 'invalid') return fail('blocked_redirect', '링크가 허용된 Google 지도 주소가 아니에요.', 422)
    } catch (e) {
      if (e instanceof MapsLinkError) return fail(e.code, e.message, e.code === 'fetch_failed' ? 502 : 422)
      return fail('fetch_failed', '링크를 분석하지 못했어요.', 502)
    }
  }

  if (parsed.kind !== 'place') {
    return fail(parsed.kind, parsed.message ?? '장소 링크가 아니에요.', 422)
  }

  return NextResponse.json(
    { data: {
      kind: parsed.kind,
      sourceUrl: parsed.sourceUrl,
      resolvedUrl: parsed.resolvedUrl,
      ...(parsed.placeId ? { placeId: parsed.placeId } : {}),
      ...(parsed.name ? { name: parsed.name } : {}),
      ...(parsed.lat != null ? { lat: parsed.lat } : {}),
      ...(parsed.lng != null ? { lng: parsed.lng } : {}),
      ...(parsed.center ? { center: parsed.center } : {}),
    } },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
