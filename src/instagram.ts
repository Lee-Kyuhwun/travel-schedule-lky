/**
 * @file instagram.ts — 사람이 고른 Instagram 게시물을 근거로 쌓는 규칙 (순수 함수)
 *
 * 약관 경계 (Meta Platform Terms · oEmbed 문서, 2026-11-29 조사):
 *  - Instagram 해시태그·검색은 iframe 불가, 공식 해시태그 검색 API 는 개인에게 비현실적, 스크래핑은 금지다.
 *  - oEmbed 는 '이미 아는 게시물 URL 1건'만 받고, 응답 내용(HTML·작성자·썸네일)은 화면 표시용으로만 쓴다.
 *    저장·분석·로그 기록을 하지 않는다. 여기서 oEmbed 응답에서 읽는 것은 HTTP 상태와 오류 코드 숫자뿐이다.
 *  - 저장하는 것은 아래 INSTAGRAM_EVIDENCE_FIELDS 뿐이다: 게시물 URL, 사람이 쓴 메모, 사람이 적은 게시일,
 *    shortcode(URL 에서 뽑음), 확인일. 이 목록 밖의 필드를 저장하면 단위 테스트가 실패한다.
 *  - 이 근거는 '트렌드'가 아니라 사람이 고른 큐레이션이다. 인기 지표(engagement)를 만들지 않는다.
 *  - 광고(#ad·PR) 여부는 게시물 본문을 분석할 수 없으므로 큐에 넣는 사람이 직접 적는다(ad:true 는 저장하지 않는다).
 */
import type { CityId } from './discoveryOsm.ts'

export type InstagramPost = { url: string; note: string; placeName: string }

/** 큐 파일(data/social/instagram-queue.json)의 한 줄. 모든 값은 사람이 적는다. */
export type InstagramQueueItem = {
  city: CityId
  place_key: string
  url: string
  /** 게시물을 올린 날짜(YYYY-MM-DD). 게시물 화면에서 사람이 확인해 적는다. */
  postedAt: string
  /** 우리가 쓴 한 줄 안내(게시물 내용을 복사하지 않는다). */
  note: string
  /** 광고·협찬 표시가 있으면 true. true 인 항목은 저장하지 않는다. */
  ad: boolean
}

const POST_URL = /^https:\/\/(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]{5,40})\/?$/
const CITIES: readonly string[] = ['osaka', 'kyoto', 'nara']

/** 게시물/릴스 주소만 허용하고, 추적 파라미터·해시를 떼어 한 가지 형태로 맞춘다. 아니면 null. */
export function canonicalInstagramUrl(raw: string): string | null {
  let url: URL
  try { url = new URL(raw) } catch { return null }
  const match = POST_URL.exec(`${url.origin}${url.pathname}`)
  return match ? `https://www.instagram.com/${match[1]}/${match[2]}/` : null
}

export function instagramShortcode(raw: string): string | null {
  const canonical = canonicalInstagramUrl(raw)
  return canonical ? canonical.split('/').filter(Boolean).at(-1) ?? null : null
}

export type QueueParse = { ok: true; item: InstagramQueueItem } | { ok: false; error: string }

/** 큐의 한 줄을 검증한다. 잘못된 줄은 이유와 함께 돌려주고 저장하지 않는다. */
export function parseInstagramQueueItem(raw: unknown): QueueParse {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '객체가 아닙니다' }
  const row = raw as Record<string, unknown>
  const url = typeof row.url === 'string' ? canonicalInstagramUrl(row.url) : null
  if (!url) return { ok: false, error: '게시물·릴스 주소(https://www.instagram.com/p/… 또는 /reel/…)가 아닙니다' }
  if (typeof row.city !== 'string' || !CITIES.includes(row.city)) return { ok: false, error: 'city 는 osaka·kyoto·nara 중 하나여야 합니다' }
  const place = typeof row.place_key === 'string' ? row.place_key.trim() : ''
  if (!place.startsWith(row.city + ':')) return { ok: false, error: 'place_key 는 city 접두어(예: osaka:…)로 시작해야 합니다' }
  const postedAt = typeof row.postedAt === 'string' ? row.postedAt : ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(postedAt) || Number.isNaN(Date.parse(postedAt + 'T00:00:00Z'))) return { ok: false, error: 'postedAt 은 YYYY-MM-DD 형식이어야 합니다' }
  const note = typeof row.note === 'string' ? row.note.trim() : ''
  if (note.length < 5 || note.length > 200) return { ok: false, error: 'note 는 5~200자여야 합니다' }
  if (typeof row.ad !== 'boolean') return { ok: false, error: 'ad 는 true/false 로 직접 적어야 합니다(광고 표시 확인)' }
  if (row.ad) return { ok: false, error: '광고·협찬 표시가 있는 게시물은 근거로 쓰지 않습니다' }
  return { ok: true, item: { city: row.city as CityId, place_key: place, url, postedAt, note, ad: false } }
}

/** DB 에 저장하는 필드 화이트리스트. oEmbed 응답에서 온 값은 하나도 없다. */
export const INSTAGRAM_EVIDENCE_FIELDS = [
  'place_key', 'category', 'source_label', 'source_url', 'publisher', 'source_kind',
  'published_at', 'checked_at', 'claim', 'platform', 'external_id', 'ad_disclosure', 'ad_status', 'excerpt', 'engagement',
] as const

export function evidenceRowFromQueueItem(item: InstagramQueueItem, today: string) {
  return {
    place_key: item.place_key,
    category: 'sns' as const,
    source_label: 'Instagram 게시물(직접 고름)',
    source_url: item.url,
    publisher: 'Instagram',
    source_kind: 'social' as const,
    published_at: item.postedAt,
    checked_at: today,
    claim: item.note,
    platform: 'instagram' as const,
    external_id: instagramShortcode(item.url),
    ad_disclosure: false,
    ad_status: 'unknown' as const,
    excerpt: null,
    engagement: null,
  }
}

export type EmbedCheck = 'ok' | 'gone' | 'retry'

/**
 * 공식 oEmbed 로 '임베드 가능한지'만 확인한다. 응답 본문은 읽지 않고 버린다(오류일 때 오류 코드 숫자만 본다).
 *  ok    — 200: 임베드 가능
 *  gone  — 400 + 오류 코드 2207047(주소가 잘못됐거나 임베드할 수 없는 게시물: 삭제·비공개·임베드 끔)
 *  retry — 그 밖의 모든 경우(429·5xx·네트워크 오류·알 수 없는 400): 판단하지 않고 다음 실행으로 미룬다
 * fetchImpl 을 주입할 수 있어 한도·실패 처리를 목으로 검증한다.
 */
export async function checkEmbeddable(url: string, fetchImpl: typeof fetch = fetch): Promise<EmbedCheck> {
  const endpoint = new URL('https://graph.facebook.com/v25.0/instagram_oembed')
  endpoint.searchParams.set('url', url)
  endpoint.searchParams.set('omitscript', 'true')
  try {
    const res = await fetchImpl(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
    if (res.ok) return 'ok'
    if (res.status === 400) {
      const code = (await res.json().catch(() => null) as { error?: { error_subcode?: number } } | null)?.error?.error_subcode
      return code === 2207047 ? 'gone' : 'retry'
    }
    return 'retry'
  } catch {
    return 'retry'
  }
}

/** 화면 팝업에 내려줄 게시물 목록. 확인일이 오래된(재검증이 멈춘) 근거는 보여주지 않는다. */
export function instagramPostsFromEvidence(
  rows: ReadonlyArray<{ platform?: string | null; source_url: string; claim: string | null; checked_at: string; place_key: string }>,
  placeName: (placeKey: string) => string | null,
  today: string,
  maxAgeDays = 21,
): InstagramPost[] {
  const out: InstagramPost[] = []
  for (const row of rows) {
    if (row.platform !== 'instagram' || !canonicalInstagramUrl(row.source_url)) continue
    const age = (Date.parse(today + 'T00:00:00Z') - Date.parse(row.checked_at + 'T00:00:00Z')) / 864e5
    const name = placeName(row.place_key)
    if (!name || !row.claim || !(age >= 0 && age <= maxAgeDays)) continue
    out.push({ url: canonicalInstagramUrl(row.source_url)!, note: row.claim, placeName: name })
  }
  return out
}
