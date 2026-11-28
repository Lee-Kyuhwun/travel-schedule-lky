/**
 * @file mapsLinkFetch.ts — 단축 Google Maps 링크의 안전한 리다이렉트 해석 (서버 전용)
 *
 * 역할: maps.app.goo.gl / goo.gl/maps 의 30x Location만 최대 4회 따라가며,
 *       Google 허용 도메인·공인 IP·https·기본 포트만 통과시킨다.
 * 의존성: node:dns, 전역 fetch, mapsLink.ts(도메인·포트 규칙).
 * 데이터 흐름: 라우트 → resolveShortMapsLink() → Location 검증 → 최종 URL → parseMapsUrl().
 * Java 대응: SSRF 방어가 들어간 RestTemplate/HttpClient 유틸. 리다이렉트를 자동으로 맡기지 않는다.
 * 학습 문법: async 루프, AbortSignal.timeout, URL, DNS 조회, 예외 클래스, LRU 대신 단순 TTL Map.
 */

import { lookup } from 'node:dns/promises'
// Node 테스트가 확장자 없는 import 를 해석하지 못하므로 .ts 를 명시한다(tsconfig allowImportingTsExtensions).
import { isAllowedMapsHost, parseMapsUrl } from './mapsLink.ts'

const MAX_HOPS = 4
const TIMEOUT_MS = 3500
const CACHE_MS = 10 * 60_000
const UA = 'PINLOG/0.1 (personal travel planner; maps link resolver)'

/** 링크 해석 실패 사유. UI에는 안전한 한국어 문구만 보낸다. */
export type MapsLinkErrorCode = 'blocked_redirect' | 'dns_blocked' | 'fetch_failed' | 'not_redirect' | 'too_many_redirects'

export class MapsLinkError extends Error {
  code: MapsLinkErrorCode
  constructor(code: MapsLinkErrorCode, message: string) {
    super(message)
    this.code = code
    this.name = 'MapsLinkError'
  }
}

// 단축 URL → 최종 URL. Google 콘텐츠(장소명 등)는 저장하지 않고 URL만 짧게 기억한다.
const cache = new Map<string, { at: number; url: string }>()

function cached(key: string): string | undefined {
  const hit = cache.get(key)
  if (!hit) return undefined
  if (Date.now() - hit.at > CACHE_MS) { cache.delete(key); return undefined }
  return hit.url
}

/** IPv4 주소가 사설·루프백·링크로컬 등 SSRF 위험 대역인지. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase().replace(/^\[|\]$/g, '')
  if (ip.includes(':')) return isPrivateIpv6(ip)
  return isPrivateIpv4(ip)
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true
  const [a, b] = parts
  return a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 192 && b === 0 && parts[2] === 2) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && parts[2] === 100) ||
    (a === 203 && b === 0 && parts[2] === 113) ||
    a >= 224
}

function isPrivateIpv6(ip: string): boolean {
  if (ip === '::' || ip === '::1') return true
  // IPv4-mapped IPv6(::ffff:127.0.0.1)은 IPv4 규칙으로 다시 검사한다.
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isPrivateIpv4(mapped[1])
  if (/^f[cd][0-9a-f]{2}:/.test(ip)) return true
  if (/^fe[89ab][0-9a-f]:/.test(ip)) return true
  if (/^ff[0-9a-f]{2}:/.test(ip)) return true
  return false
}

/** DNS가 사설 IP를 가리키면 fetch 전에 거부한다. */
async function assertPublicHost(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, '')
  const addresses = await lookup(host, { all: true, verbatim: true }).catch(() => {
    throw new MapsLinkError('dns_blocked', '링크 주소를 확인할 수 없어요.')
  })
  if (!addresses.length || addresses.some(a => isPrivateAddress(a.address))) {
    throw new MapsLinkError('dns_blocked', '허용되지 않은 주소로 연결되는 링크예요.')
  }
}

function redirectLocation(res: Response): string | undefined {
  return res.headers.get('location') ?? undefined
}

/**
 * 허용된 단축 링크만 서버에서 따라가 최종 URL을 돌려준다.
 * 자동 redirect: 'follow'를 쓰지 않으므로 중간에 외부 도메인으로 빠져도 요청하지 않는다.
 */
export async function resolveShortMapsLink(input: string): Promise<{ url: string; hops: number }> {
  const source = input.trim()
  const hit = cached(source)
  if (hit) return { url: hit, hops: 0 }

  let current: URL
  try { current = new URL(source) } catch { throw new MapsLinkError('fetch_failed', '올바른 링크가 아니에요.') }
  let hops = 0

  while (hops <= MAX_HOPS) {
    if (current.protocol !== 'https:') throw new MapsLinkError('blocked_redirect', 'https 링크만 처리할 수 있어요.')
    if (!isAllowedMapsHost(current.hostname)) throw new MapsLinkError('blocked_redirect', 'Google 지도 외 주소로 이동하는 링크예요.')
    if (current.port && current.port !== '443') throw new MapsLinkError('blocked_redirect', '허용되지 않은 포트로 이동하는 링크예요.')
    await assertPublicHost(current.hostname)

    let res: Response
    try {
      res = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: { 'User-Agent': UA, Accept: 'text/html,*/*;q=0.8' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      throw new MapsLinkError('fetch_failed', '링크에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.')
    }

    const location = redirectLocation(res)
    // 본문은 사용하지 않으므로 즉시 정리한다.
    try { await res.body?.cancel() } catch { /* 무시 */ }

    if (!location) {
      if (res.ok) {
        // 단축 URL이 200을 주는 드문 경우: 더 따라갈 수 없으므로 실패로 남긴다.
        throw new MapsLinkError('not_redirect', '링크의 원래 주소를 확인하지 못했어요.')
      }
      throw new MapsLinkError('fetch_failed', '링크에 접근할 수 없어요. 만료되었거나 잘못된 링크일 수 있어요.')
    }

    hops += 1
    if (hops > MAX_HOPS) throw new MapsLinkError('too_many_redirects', '링크 이동이 너무 많아요.')

    let next: URL
    try { next = new URL(location, current) } catch { throw new MapsLinkError('blocked_redirect', '링크 주소가 올바르지 않아요.') }
    // 다음 홉도 Google 지도 도메인만 허용한다 (SSRF·외부 추적 페이지 차단).
    if (next.protocol !== 'https:' || !isAllowedMapsHost(next.hostname)) {
      throw new MapsLinkError('blocked_redirect', 'Google 지도 외 주소로 이동하는 링크예요.')
    }
    if (next.port && next.port !== '443') throw new MapsLinkError('blocked_redirect', '허용되지 않은 포트로 이동하는 링크예요.')

    current = next
    const parsed = parseMapsUrl(current.toString())
    if (parsed.kind !== 'redirect') {
      cache.set(source, { at: Date.now(), url: current.toString() })
      return { url: current.toString(), hops }
    }
  }

  throw new MapsLinkError('too_many_redirects', '링크 이동이 너무 많아요.')
}
