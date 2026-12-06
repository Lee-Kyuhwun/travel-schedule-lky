/**
 * @file discoverySocial.ts — SNS·현지 매체 글 → 검증된 장소 트렌드 (순수 함수)
 *
 * 역할: 공개 RSS/Atom 글을 파싱하고, 카탈로그 장소 이름과 맞춰 원본 링크 근거를 만들고,
 *       최근성·독립 출처·확인된 반응만으로 정렬한다. DB·Next.js·브라우저에 의존하지 않아
 *       수집 스크립트·API·단위 테스트가 같은 규칙을 쓴다.
 *
 * 원칙:
 *  - 확인한 값만 쓴다. 좋아요·조회수는 platform 이 공개한 값(engagement)이 있을 때만 계산한다.
 *  - Google 평점·리뷰 수는 트렌드 점수에 넣지 않는다. 평점 추천과 SNS 트렌드는 다른 목록이다.
 *  - 1곳만 소개한 글은 “SNS 인기”가 아니라 “최근 SNS에서 소개된 장소”로 부른다.
 *  - 같은 영상/기사 재게시는 external_id 또는 정규화 URL 로 한 번만 센다.
 *  - 광고 표시가 있는 글은 후보에서 뺀다. 일부만 광고이면 점수를 깎는다.
 *  - 지역·종류가 겹치지 않도록 MMR 로 미리보기 순서를 정한다(기존 discoveryBuild 와 같은 방식).
 *
 * Java 대응: 외부 글 DTO → 도메인 후보 변환 + 점수 계산 static 유틸. 상태가 없다.
 */

import type { CityId } from './discoveryOsm.ts'
import { isAdEvidence, type EvidenceRow, type PlaceRow } from './discoveryBuild.ts'

export type SocialPlatform = 'youtube' | 'instagram' | 'tiktok' | 'naver_blog' | 'reddit' | 'x' | 'facebook' | 'web'

export type FeedEntry = {
  title: string
  url: string
  publishedAt: string | null
  summary?: string
  /** 영상마다 채널이 다른 API 검색 결과용. RSS 는 소스 설정의 발행처를 쓴다. */
  publisher?: string
  /** 플랫폼 API 가 준 실측 조회수. 값·상한·측정일이 모두 있어야 앱이 계산한다. */
  engagement?: { value: number; max: number; capturedAt: string; metric: 'views' }
}

/** YouTube Data API videos.list 응답의 필요한 필드만. */
export type YoutubeVideo = {
  id?: string
  snippet?: { title?: string; description?: string; channelTitle?: string; publishedAt?: string }
  statistics?: { viewCount?: string }
}

/**
 * YouTube Data API 결과를 수집기가 읽는 FeedEntry 로 바꾼다.
 * 저장하는 것은 제목·링크·게시일·채널명·조회수뿐이며, 조회수는 같은 묶음의 최댓값을 상한으로 둔다.
 * 조회수가 숨겨졌거나 0이면 engagement 를 만들지 않는다(없는 값을 만들지 않는다).
 * 개발자 정책상 API 데이터는 30일 안에 갱신하거나 지워야 하므로 호출자가 checked_at 으로 TTL 을 관리한다.
 */
export function youtubeVideosToEntries(videos: YoutubeVideo[], today: string): FeedEntry[] {
  const seen = new Set<string>()
  const rows: { id: string; title: string; summary: string; publishedAt: string | null; publisher: string; views: number }[] = []
  for (const video of videos) {
    const id = typeof video.id === 'string' ? video.id : ''
    const title = video.snippet?.title?.trim()
    if (!/^[\w-]{6,20}$/.test(id) || !title || seen.has(id)) continue
    seen.add(id)
    const views = Number(video.statistics?.viewCount)
    rows.push({
      id, title,
      summary: (video.snippet?.description ?? '').slice(0, 300),
      publishedAt: video.snippet?.publishedAt?.slice(0, 10) ?? null,
      publisher: video.snippet?.channelTitle?.trim() || 'YouTube',
      views: Number.isFinite(views) && views > 0 ? views : 0,
    })
  }
  const max = Math.max(0, ...rows.map(row => row.views))
  return rows.map(row => ({
    title: row.title,
    url: `https://www.youtube.com/watch?v=${row.id}`,
    publishedAt: row.publishedAt,
    summary: row.summary,
    publisher: row.publisher,
    ...(row.views > 0 ? { engagement: { value: row.views, max, capturedAt: today, metric: 'views' as const } } : {}),
  }))
}

export type SocialSourceConfig = {
  key: string
  label: string
  platform: SocialPlatform
  url: string
  city: CityId | null
  publisher: string
  sourceKind: 'official' | 'editorial'
}

export type SnsTopic = 'all' | 'viral' | 'newcafe' | 'japan' | 'korean' | 'dessert' | 'shopping' | 'sight'
export type SnsFamily = 'social' | 'media'

export type SnsEvidence = {
  label: string
  url: string
  publisher: string
  platform: SocialPlatform
  kind: EvidenceRow['source_kind']
  publishedAt?: string
  checkedAt: string
  claim?: string
  excerpt?: string
}

export type SnsItem = {
  key: string
  city: CityId
  kind: PlaceRow['kind']
  ko: string
  ja: string
  area: string
  tag: string
  intro: string
  lat: number
  lng: number
  wiki?: string
  openedAt?: string
  source: { label: string; url: string }
  checkedAt: string
  family: SnsFamily
  topics: SnsTopic[]
  reason: string
  /** true 일 때만 화면에서 ‘인기’ 표현을 쓴다. */
  popularityVerified: boolean
  evidence: SnsEvidence[]
  /** 이미 확인해 둔 Google place_id. 있으면 카드 저장·일정 추가가 Text Search 를 생략한다. */
  placeId?: string
  score: number
  rank: number
}

export type SnsSection = {
  id: SnsFamily | SnsTopic
  title: string
  deck: string
  basis: '인기 근거 확인' | '최근 소개'
  total: number
  items: SnsItem[]
  previewKeys: string[]
}

export type SnsSourceStatus = {
  key: string
  label: string
  platform: SocialPlatform
  city: CityId | null
  ok: boolean
  lastSuccessAt: string | null
  lastStatus: 'ok' | 'partial' | 'failed' | null
  nextAttemptAt: string | null
  itemsSeen: number
  lastNewCount: number
  lastDuplicateCount: number
  lastInvalidCount: number
}

export type SnsTrendFeed = {
  city: CityId
  generatedAt: string
  attribution: string
  sections: SnsSection[]
  sources: SnsSourceStatus[]
}

/** 섹션별로 내려보낼 카드 수. total 은 전체 후보 수를 유지한다. */
export type SnsSectionLimits = {
  social?: number
  media?: number
  topic?: number
}

export type SnsSignals = {
  score: number
  parts: { label: string; value: number; weight: number }[]
  missing: string[]
  independentPublishers: number
  platforms: SocialPlatform[]
  popularityVerified: boolean
  adShare: number
  eligible: boolean
}

const DAY = 864e5
const day = (iso: string) => Math.round(Date.parse(iso + 'T00:00:00Z') / DAY)
const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)
export const daysSince = (iso: string, today: string) => {
  const a = day(iso), b = day(today)
  return Number.isNaN(a) || Number.isNaN(b) ? NaN : b - a
}

const PLATFORM_HOSTS: Readonly<Record<SocialPlatform, readonly string[]>> = {
  youtube: ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'],
  instagram: ['instagram.com', 'www.instagram.com'],
  tiktok: ['tiktok.com', 'www.tiktok.com', 'vm.tiktok.com'],
  naver_blog: ['blog.naver.com', 'm.blog.naver.com'],
  reddit: ['reddit.com', 'www.reddit.com', 'old.reddit.com'],
  x: ['x.com', 'www.x.com', 'twitter.com', 'www.twitter.com'],
  facebook: ['facebook.com', 'www.facebook.com', 'fb.com'],
  web: [],
}

export const PLATFORM_LABELS: Readonly<Record<SocialPlatform, string>> = {
  youtube: 'YouTube', instagram: 'Instagram', tiktok: 'TikTok', naver_blog: '네이버 블로그',
  reddit: 'Reddit', x: 'X', facebook: 'Facebook', web: '웹',
}

const KOREAN = /[\uac00-\ud7a3]/u
const JAPANESE = /[\u3040-\u30ff\u3400-\u9fff]/u

const SOCIAL_PLATFORMS: readonly SocialPlatform[] = ['youtube', 'instagram', 'tiktok', 'naver_blog', 'reddit', 'x', 'facebook', 'web']
const isPlatform = (value: string | null | undefined): value is SocialPlatform =>
  typeof value === 'string' && (SOCIAL_PLATFORMS as readonly string[]).includes(value)
const platformOfRow = (row: EvidenceRow): SocialPlatform =>
  isPlatform(row.platform) ? row.platform : platformOfUrl(row.source_url)

/** URL 호스트로 플랫폼을 추론한다. 목록에 없으면 web. */
export function platformOfUrl(raw: string): SocialPlatform {
  try {
    const host = new URL(raw).hostname.toLowerCase()
    for (const [platform, hosts] of Object.entries(PLATFORM_HOSTS) as [SocialPlatform, readonly string[]][]) {
      if (hosts.some(allowed => host === allowed || host.endsWith('.' + allowed))) return platform
    }
  } catch {
    // 잘못된 URL 은 web 으로 두고 저장 단계에서 걸러진다.
  }
  return 'web'
}

/** 플랫폼과 원본 URL 호스트가 맞는지. SNS 로 표시하려면 반드시 참이어야 한다. */
export function isAllowedOriginalUrl(platform: SocialPlatform, raw: string): boolean {
  if (platform === 'web') return /^https:\/\//.test(raw)
  return platformOfUrl(raw) === platform
}

/** 같은 게시물의 추적 파라미터를 제거해 중복을 센다. */
export function canonicalPostUrl(raw: string): string {
  try {
    const url = new URL(raw)
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|si$|feature$|t$|pp$|igshid$|fbclid$|gclid$|yclid$|mc_cid$|mc_eid$|ref$|ref_src$)/i.test(key)) {
        url.searchParams.delete(key)
      }
    }
    url.hash = ''
    return url.toString()
  } catch {
    return raw
  }
}

/** 제목 비교용 정규화. 전각→반각, 소문자, 공백·기호 제거. */
export function normalizePostTitle(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
}

/** 광고·협찬 표시가 제목/요약에 있는지. 있으면 SNS 후보에서 뺀다. */
export function hasAdDisclosure(text: string): boolean {
  return /(【\s*PR\s*】|\[PR\]|#PR\b|#広告|広告\b|プロモーション|提供[:：]|スポンサー)/iu.test(text)
}

/** 한국어/일본어 발행처 판별. 화면의 ‘일본 현지’·‘한국어 매체’ 주제에만 쓴다. */
export const isJapaneseText = (text: string) => JAPANESE.test(text)
export const isKoreanText = (text: string) => KOREAN.test(text)

/**
 * RSS 2.0 / Atom 을 정규화한다. 외부 XML 라이브러리 없이 title·link·date 만 읽는다.
 * 같은 링크는 한 번만 남기고 최신순으로 정렬한다.
 */
export function parseFeed(xml: string, limit = 40): FeedEntry[] {
  const blocks = [
    ...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi),
    ...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi),
  ]
  const entries: FeedEntry[] = []
  for (const match of blocks) {
    const body = match[1] ?? ''
    const title = decodeXml(tag(body, 'title'))
    const link = decodeXml(
      tag(body, 'link') ||
      (body.match(/<link\b[^>]*href=["']([^"']+)["']/i)?.[1] ?? ''),
    )
    const date = decodeXml(tag(body, 'pubDate') || tag(body, 'published') || tag(body, 'updated'))
    const summary = decodeXml(tag(body, 'description') || tag(body, 'summary')).replace(/<[^>]+>/g, ' ').trim()
    if (!title || !/^https:\/\//.test(link)) continue
    const parsed = Date.parse(date)
    entries.push({
      title: title.trim().slice(0, 300),
      url: link.trim(),
      publishedAt: Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10),
      ...(summary ? { summary: summary.slice(0, 500) } : {}),
    })
  }
  const seen = new Set<string>()
  return entries
    .filter(entry => {
      const key = canonicalPostUrl(entry.url)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || a.url.localeCompare(b.url))
    .slice(0, limit)
}

function tag(body: string, name: string): string {
  const match = body.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'))
  return (match?.[1] ?? '').replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/u, '$1')
}

function decodeXml(text: string): string {
  return text
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .trim()
}

const GENERIC_NAMES = new Set([
  'カフェ', '喫茶', '喫茶店', '珈琲', '珈琲館', 'レストラン', '食堂', '居酒屋', 'ラーメン', '寿司', 'うどん', 'そば',
  '市場', '商店街', '公園', '神社', '寺院', 'お寺', '城', 'タワー', '百貨店', 'モール', '水族館', '美術館', '博物館',
  '駅', '空港', 'ホテル', '本店', '支店', '大阪', '京都', '奈良', '日本', '関西', '梅田', '難波', '心斎橋',
])

/** 이름이 일반명사뿐이거나 너무 짧으면 장소 식별에 쓰지 않는다. */
function usableName(raw: string, normalized: string): boolean {
  if (normalized.length < 3) return false
  if (GENERIC_NAMES.has(normalized)) return false
  if (/^(大阪|京都|奈良)(市|府|県)?$/.test(normalized)) return false
  // 라틴 문자 이름은 원문에서 단어 경계로 확인한다. 제목에 없는 요약문은 쓰지 않는다.
  if (/^[\x00-\x7F]+$/.test(raw) && !/[A-Za-z]{3}/.test(raw)) return false
  // 가타카나 3글자(ポート 등)는 다른 단어 안에서 우연히 겹치기 쉬워 제외한다.
  if (/^[ァ-ヶー]+$/.test(raw) && normalized.length < 4) return false
  return true
}

function latinBoundary(name: string, haystack: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Hands-Free 처럼 하이픈으로 이어진 다른 단어의 일부는 장소 이름으로 보지 않는다.
  return new RegExp(`(?<![a-z0-9-])${escaped}(?![a-z0-9-])`, 'i').test(haystack)
}

/**
 * 글 제목·요약에서 카탈로그 장소를 찾는다.
 * 같은 정규화 이름의 지점이 도시에 2곳 이상이면(체인) 제목만으로 특정할 수 없으므로 건너뛴다.
 */
export function matchPostToPlaces(
  post: Pick<FeedEntry, 'title' | 'summary'>,
  places: readonly PlaceRow[],
): { place: PlaceRow; name: string }[] {
  // 요약문에는 URL·다른 기사 링크가 섞여 오탐이 많아 제목만 쓴다.
  const title = post.title.normalize('NFKC')
  const haystack = normalizePostTitle(title)
  const byName = new Map<string, PlaceRow[]>()
  const rawNames = new Map<string, string>()
  for (const place of places) {
    for (const raw of [place.name_ja, place.name_ko]) {
      const name = raw ? normalizePlaceName(raw) : ''
      if (!raw || !usableName(raw.normalize('NFKC'), name)) continue
      const list = byName.get(name) ?? []
      if (!list.some(p => p.place_key === place.place_key)) list.push(place)
      byName.set(name, list)
      rawNames.set(name, raw.normalize('NFKC'))
    }
  }
  const hits: { place: PlaceRow; name: string; length: number }[] = []
  for (const [name, candidates] of byName) {
    const raw = rawNames.get(name) ?? name
    const latin = /^[\x00-\x7F]+$/.test(raw)
    const matched = latin ? latinBoundary(raw.toLowerCase(), title.toLowerCase()) : haystack.includes(name)
    if (!matched) continue
    if (candidates.length > 1) continue
    const place = candidates[0]
    if (!place) continue
    hits.push({ place, name, length: name.length })
  }
  hits.sort((a, b) => b.length - a.length || a.place.place_key.localeCompare(b.place.place_key))
  if (hits.length > 1 && hits[0]!.length === hits[1]!.length) return []
  return hits.slice(0, 1).map(({ place, name }) => ({ place, name }))
}

/** 장소 이름 정규화: 전각→반각, 소문자, 공백·기호 제거, 흔한 지점 접미사 제거. */
export function normalizePlaceName(name: string): string {
  return name.normalize('NFKC').toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/(本店|支店|別館|店)$/u, '')
}

const SPOT_SUFFIX = /(店|カフェ|喫茶|食堂|ラーメン|寿司|うどん|そば|焼肉|居酒屋|市場|商店街|寺|神社|城|公園|庭園|展望台|タワー|ビル|百貨店|モール|水族館|美術館|博物館|ホテル)$/u

/**
 * 글 제목에서 새 장소 후보 이름을 뽑는다. 따옴표 안 문구와 장소 접미사로 끝나는 구절만 쓴다.
 * 실제 좌표·존재 확인은 수집 스크립트가 Nominatim 로 하고, 확인되지 않으면 저장하지 않는다.
 */
export function extractCandidateNames(text: string): string[] {
  const quoted = [...text.matchAll(/[「『“"]([^」』”"]{2,40})[」』”"]/gu)].map(match => match[1] ?? '')
  const suffixed = [...text.matchAll(/([一-龠ぁ-んァ-ヶA-Za-z0-9ー・\s]{2,30}(?:店|カフェ|喫茶|食堂|ラーメン|寿司|市場|寺|神社|城|公園|庭園|展望台|タワー|ビル|百貨店|モール|水族館|美術館|博物館))/gu)]
    .map(match => match[1] ?? '')
  const out: string[] = []
  const seen = new Set<string>()
  const candidates = [
    ...quoted.map(name => ({ name, quoted: true })),
    ...suffixed.map(name => ({ name, quoted: false })),
  ]
  for (const { name: raw, quoted: isQuoted } of candidates) {
    const name = raw.trim().replace(/\s+/g, ' ')
    const normalized = normalizePlaceName(name)
    // 따옴표 안 이름은 시설·전시처럼 접미사가 없을 수 있다. 좌표 확인은 Nominatim 단계에서 한다.
    if ((!isQuoted || normalized.length < 4) && !SPOT_SUFFIX.test(normalized)) continue
    if (normalized.length < 3 || GENERIC_NAMES.has(normalized)) continue
    if (/^(大阪|京都|奈良|関西|日本)/.test(normalized) && normalized.length < 5) continue
    if (seen.has(normalized)) continue
    seen.add(normalized)
    out.push(name.slice(0, 60))
  }
  return out.slice(0, 5)
}

/** 제목의 오픈·개업 날짜를 YYYY-MM-DD 로 바꾼다. 연도가 없으면 오늘과 가장 가까운 과거로 둔다. */
export function parseOpeningDate(text: string, today: string): string | null {
  const year = Number(today.slice(0, 4))
  const full = text.match(/(20\d{2})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})/u)
  // 연도가 명시된 오픈 예정일은 미래여도 그대로 쓴다.
  if (full) return isoDate(Number(full[1]), Number(full[2]), Number(full[3]))
  const monthDay = text.match(/(\d{1,2})\s*月\s*(\d{1,2})\s*日?/u)
  if (!monthDay) return null
  const month = Number(monthDay[1]), date = Number(monthDay[2])
  const candidate = isoDate(year, month, date)
  if (!candidate) return null
  // 11월 기사 속 12월 1일은 올해 예정, 11월 기사 속 1월 5일은 내년 예정으로 본다.
  return day(candidate) - day(today) < -180 ? isoDate(year + 1, month, date) : candidate
}

function isoDate(year: number, month: number, date: number): string | null {
  if (month < 1 || month > 12 || date < 1 || date > 31) return null
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`
  return Number.isNaN(Date.parse(iso)) ? null : iso
}

function evidenceDate(row: EvidenceRow): string | null {
  return row.published_at ?? row.checked_at ?? null
}

type EngagementMetric = 'views' | 'likes' | 'comments' | 'saves'

/**
 * 실제 반응 지표를 읽는다. max 는 값의 범위 검증에만 쓰고, 플랫폼 간 순위를 만들기 위한
 * 임의 정규화에는 쓰지 않는다. 따라서 점수는 max 로 나눈 비율이 아니라 '확인된 지표가 있는가'만 본다.
 */
function engagementOf(row: EvidenceRow): { value: number; metric: EngagementMetric; capturedAt: string } | null {
  const raw = row.engagement
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const record = raw as Record<string, unknown>
  const value = Number(record.value), max = Number(record.max)
  const metric = typeof record.metric === 'string' ? record.metric : ''
  const capturedAt = typeof record.capturedAt === 'string' ? record.capturedAt.slice(0, 10) : ''
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || !capturedAt) return null
  if (!['views', 'likes', 'comments', 'saves'].includes(metric)) return null
  if (value <= 0 || value > max) return null
  return { value, metric: metric as EngagementMetric, capturedAt }
}

/** 같은 게시물(외부 ID 또는 추적 파라미터 제거 URL)과 재게시 제목을 한 번만 남긴다. */
export function dedupeEvidence(rows: readonly EvidenceRow[]): EvidenceRow[] {
  const seen = new Set<string>()
  const out: EvidenceRow[] = []
  for (const row of rows) {
    const canonical = row.canonical_url || canonicalPostUrl(row.source_url)
    const platform = row.platform ?? platformOfUrl(row.source_url)
    const urlKey = `${platform}:${canonical}`
    const idKey = row.external_id ? `${platform}:${row.external_id}` : ''
    const titleKey = row.excerpt
      ? `${row.publisher.toLowerCase()}:${normalizePostTitle(row.excerpt)}`
      : ''
    if (seen.has(urlKey) || (idKey && seen.has(idKey)) || (titleKey && seen.has(titleKey))) continue
    seen.add(urlKey)
    if (idKey) seen.add(idKey)
    if (titleKey) seen.add(titleKey)
    out.push(row)
  }
  return out
}

/**
 * SNS·매체 근거의 트렌드 점수.
 * 지표: 최근성 35 · 독립 발행처 20 · 언급 증가 15 · 플랫폼 다양성 10 · 정보 정확성 10 · 확인된 반응 10.
 * 값이 없는 지표는 분모에서도 빼고 missing 에 남긴다(0점으로 깎지 않는다).
 * 120일을 넘긴 글은 후보에서 제외한다. 인기 표현은 확인된 반응 또는 독립 발행처 2곳 이상일 때만 허용한다.
 */
export function snsTrendSignals(
  place: Pick<PlaceRow, 'lat' | 'lng' | 'name_ja' | 'name_ko' | 'kind'>,
  rawRows: readonly EvidenceRow[],
  today: string,
): SnsSignals {
  const rows = dedupeEvidence(rawRows)
  // 광고 글은 독립 발행처·반응·최근성 계산에서 빼고, 광고 비율만 점수 감점에 쓴다.
  const organic = rows.filter(row => !isAdEvidence(row))
  const parts: SnsSignals['parts'] = []
  const missing: string[] = []
  const ages = organic.flatMap(row => {
    const date = evidenceDate(row)
    const age = date ? daysSince(date, today) : NaN
    return Number.isNaN(age) ? [] : [age]
  }).filter(age => age >= 0 && age <= 120)
  // 최근 날짜는 점수(최근성)에만 쓰고, 노출 조건은 광고가 아닌 원본 글이 있는지만 본다.
  const eligible = organic.length > 0
  const adShare = rows.length ? rows.filter(isAdEvidence).length / rows.length : 0

  if (ages.length) {
    // 반감기 30일 지수 감쇠. 7일 0.85, 30일 0.50, 90일 0.14.
    const newest = Math.min(...ages)
    parts.push({ label: `최근 ${newest}일 전 소개`, value: clamp01(Math.exp(-newest / 30)), weight: 35 })
  } else missing.push('최근 소개 날짜')

  const publishers = new Set(organic.map(row => row.publisher.trim().toLowerCase()).filter(Boolean))
  if (publishers.size) parts.push({ label: `독립 발행처 ${publishers.size}곳`, value: clamp01(publishers.size / 3), weight: 20 })
  else missing.push('독립 발행처')

  const dated = organic.flatMap(row => {
    const date = row.published_at
    const age = date ? daysSince(date, today) : NaN
    return Number.isNaN(age) || age < 0 || age > 90 ? [] : [age]
  })
  if (dated.length >= 2) {
    const recent = dated.filter(age => age < 14).length
    const before = dated.filter(age => age >= 14 && age < 28).length
    parts.push({ label: `14일 언급 ${recent} · 그 전 14일 ${before}`, value: clamp01((recent - before + 1) / 3), weight: 15 })
  } else missing.push('언급 증가 추세')

  const platforms = [...new Set(organic.map(platformOfRow))]
  if (platforms.length) parts.push({ label: `플랫폼 ${platforms.length}곳`, value: clamp01(platforms.length / 2), weight: 10 })
  else missing.push('플랫폼 다양성')

  // 정확성: 좌표·이름이 있고, 원본 URL 이 플랫폼과 맞는 근거만 인정한다.
  const accurate = organic.filter(row => isAllowedOriginalUrl(platformOfRow(row), row.source_url))
  const placeComplete = Number.isFinite(place.lat) && Number.isFinite(place.lng) && Boolean(place.name_ja || place.name_ko)
  parts.push({ label: '좌표·원본 링크 확인', value: (placeComplete ? 0.5 : 0) + (accurate.length ? 0.5 : 0), weight: 10 })
  if (!placeComplete) missing.push('장소 좌표·이름')
  if (!accurate.length) missing.push('플랫폼과 일치하는 원본 링크')

  const engagement = organic.map(engagementOf).filter((value): value is NonNullable<ReturnType<typeof engagementOf>> => value !== null)
    .filter(value => {
      const age = daysSince(value.capturedAt, today)
      return age >= 0 && age <= 30
    })
  const popularityVerified = engagement.length > 0
  if (popularityVerified) {
    // 값 자체는 플랫폼마다 의미와 규모가 달라 순위로 바꾸지 않는다. 최신·검증된 지표가 있다는 사실만 쓴다.
    const metric = engagement[0]!.metric
    parts.push({ label: `확인된 반응 지표(${metric})`, value: 1, weight: 10 })
  } else missing.push('확인 가능한 반응')

  const possible = parts.reduce((sum, part) => sum + part.weight, 0)
  const earned = parts.reduce((sum, part) => sum + part.value * part.weight, 0)
  const score = possible ? Math.round((earned / possible) * 100) : 0

  return {
    score: eligible ? Math.round(score * (adShare > 0 ? 0.9 : 1)) : 0,
    parts,
    missing,
    independentPublishers: publishers.size,
    platforms,
    popularityVerified,
    adShare,
    eligible,
  }
}

/** 서로 다른 지역·종류를 섞는 MMR 미리보기. 기존 discoveryBuild.mmrPreview 와 같은 목적. */
export function mmrKeys(items: readonly SnsItem[], limit: number, used: ReadonlySet<string>): string[] {
  if (limit <= 0 || !items.length) return []
  const pool = items.filter(item => !used.has(item.key))
  const source = pool.length ? pool : items
  const picked: SnsItem[] = []
  while (picked.length < Math.min(limit, source.length)) {
    let best: SnsItem | undefined
    let bestScore = -Infinity
    for (const item of source) {
      if (picked.includes(item)) continue
      const relevance = 1 - items.indexOf(item) / Math.max(1, items.length)
      const similarity = picked.reduce((max, other) =>
        Math.max(max, (item.area === other.area ? 0.6 : 0) + (item.kind === other.kind ? 0.4 : 0)), 0)
      const score = 0.6 * relevance - 0.4 * similarity
      if (score > bestScore || (score === bestScore && best && item.key < best.key)) {
        best = item
        bestScore = score
      }
    }
    if (!best) break
    picked.push(best)
  }
  return picked.map(item => item.key)
}

const TOPIC_META: Readonly<Record<Exclude<SnsTopic, 'all'>, { title: string; deck: string }>> = {
  viral: { title: '요즘 유행하는 맛집', deck: '최근 공개 글에서 반복해서 소개된 음식점.' },
  newcafe: { title: '최근 오픈한 카페', deck: '오픈 날짜를 공식 발표나 현지 보도로 확인한 카페.' },
  japan: { title: '일본 현지에서 소개된 곳', deck: '일본 관광국·현지 매체가 최근 다룬 장소.' },
  korean: { title: '한국어 매체에서 소개된 곳', deck: '한국어 여행 매체가 다룬 장소. 방문객 비율은 추정하지 않아요.' },
  dessert: { title: 'SNS에서 화제인 디저트', deck: '최근 공개 글에 원본 링크가 있는 디저트 가게.' },
  shopping: { title: '요즘 뜨는 쇼핑 명소', deck: '최근 글에서 소개된 시장·상점가·백화점.' },
  sight: { title: '최근 주목받는 관광지·포토스팟', deck: '최근 글에서 소개된 관광지와 사진 찍기 좋은 곳.' },
}

const KIND_LABEL: Readonly<Record<PlaceRow['kind'], string>> = {
  food: '맛집', cafe: '카페', dessert: '디저트', shopping: '쇼핑', sight: '관광',
}

/**
 * 한 도시의 SNS·현지 매체 피드를 만든다.
 * - social: 원본 플랫폼(YouTube·Instagram·TikTok·블로그 등) 글이 있는 장소.
 * - media: 일본 관광국·현지 매체의 최근 기사가 있는 장소.
 * 두 목록 모두 120일 이내 글만 쓰고, 광고 표시 글만 있는 장소는 뺀다.
 */
export function buildSnsTrendFeed(input: {
  city: CityId
  places: readonly PlaceRow[]
  evidence: readonly EvidenceRow[]
  today: string
  limit?: number
  limits?: SnsSectionLimits
  sources?: readonly SnsSourceStatus[]
}): SnsTrendFeed {
  const { city, today } = input
  const limit = input.limit ?? 60
  const limits = input.limits ?? {}
  const limitOf = (id: SnsSection['id']) => id === 'social'
    ? limits.social ?? limit
    : id === 'media' ? limits.media ?? limit : limits.topic ?? limit
  const places = input.places.filter(place => place.city === city && place.active !== false)
  const byKey = new Map(places.map(place => [place.place_key, place]))
  // SNS 근거도 공통 만료 정책을 먼저 적용한다. 수집 실패로 남은 오래된 행은
  // 삭제하지 않지만 현재 트렌드 카드로 내보내지 않는다.
  // 날짜가 없거나 오래돼도 원본 링크가 있으면 보여 준다(2026-12-06 사용자 결정). 날짜는 기간 칩·점수에만 쓴다.
  // 단 YouTube Data API 로 받은 행(external_id)은 개발자 정책(30일 안에 갱신·삭제)상 확인 30일이 지나면 뺀다.
  const currentEvidence = input.evidence.filter(row =>
    !(platformOfRow(row) === 'youtube' && row.external_id && daysSince(row.checked_at, today) > 30))
  const byPlace = new Map<string, EvidenceRow[]>()
  for (const row of currentEvidence) {
    if (!byKey.has(row.place_key)) continue
    const list = byPlace.get(row.place_key) ?? []
    list.push(row)
    byPlace.set(row.place_key, list)
  }

  const social: SnsItem[] = []
  const media: SnsItem[] = []
  for (const [key, rows] of byPlace) {
    const place = byKey.get(key)
    if (!place) continue
    const valid = dedupeEvidence(rows).filter(row => {
      const date = evidenceDate(row)
      const age = date ? daysSince(date, today) : NaN
      // 날짜 없음(NaN)·오래된 글은 허용, 미래 날짜(잘못 읽은 날짜)와 광고만 뺀다.
      return !(age < 0) && !isAdEvidence(row)
    })
    if (!valid.length) continue
    const socialRows = valid.filter(row => {
      const platform = platformOfRow(row)
      return platform !== 'web' && isAllowedOriginalUrl(platform, row.source_url)
    })
    const mediaRows = valid.filter(row => {
      const platform = platformOfRow(row)
      // award 는 미쉐린·타베로그처럼 공개된 선정 가이드다. SNS 반응이 아니라 '현지 매체·가이드'로만 분류한다.
      return (platform === 'web' || platform === 'naver_blog') &&
        (row.source_kind === 'official' || row.source_kind === 'editorial' || row.source_kind === 'award') &&
        isAllowedOriginalUrl(platform, row.source_url)
    })
    for (const [family, familyRows] of [['social', socialRows], ['media', mediaRows]] as const) {
      if (!familyRows.length) continue
      const signals = snsTrendSignals(place, familyRows, today)
      if (!signals.eligible) continue
      const newest = familyRows.flatMap(row => {
        const date = evidenceDate(row)
        const age = date ? daysSince(date, today) : NaN
        return Number.isNaN(age) ? [] : [age]
      }).sort((a, b) => a - b)[0] ?? 999
      const first = familyRows[0]!
      const platform = platformOfRow(first)
      const topics = topicsOf(place, familyRows, family, signals, today)
      const reason = family === 'social'
        ? `${PLATFORM_LABELS[platform]} 원본 ${familyRows.length}건${newest === 999 ? '' : ` · 최근 ${newest}일 전`}`
        : first.source_kind === 'award'
          ? `${first.publisher} 선정 · ${first.checked_at} 확인`
          : first.published_at
            ? `${first.publisher} ${first.published_at} 소개`
            : `${first.publisher} ${first.checked_at} 확인`
      const item: SnsItem = {
        key: place.place_key,
        city: place.city,
        kind: place.kind,
        ko: place.name_ko,
        ja: place.name_ja ?? '',
        area: place.area,
        tag: place.tag,
        intro: place.intro,
        lat: place.lat,
        lng: place.lng,
        ...(place.wiki ? { wiki: place.wiki } : {}),
        ...(place.opened_at ? { openedAt: place.opened_at } : {}),
        source: { label: place.source_label, url: place.source_url },
        checkedAt: place.source_checked_at,
        family,
        topics,
        reason,
        popularityVerified: signals.popularityVerified,
        evidence: familyRows.map(row => ({
          label: row.source_label,
          url: row.source_url,
          publisher: row.publisher,
          platform: platformOfRow(row),
          kind: row.source_kind,
          ...(row.published_at ? { publishedAt: row.published_at } : {}),
          checkedAt: row.checked_at,
          ...(row.claim ? { claim: row.claim } : {}),
          ...(row.excerpt ? { excerpt: row.excerpt } : {}),
        })),
        score: signals.score,
        rank: 0,
      }
      ;(family === 'social' ? social : media).push(item)
    }
  }

  const order = (items: SnsItem[]) => items.sort((a, b) =>
    b.score - a.score ||
    (b.evidence[0]?.publishedAt ?? '').localeCompare(a.evidence[0]?.publishedAt ?? '') ||
    a.key.localeCompare(b.key))
  const sections: SnsSection[] = []
  const addSection = (id: SnsSection['id'], title: string, deck: string, items: SnsItem[], basis: SnsSection['basis']) => {
    if (!items.length) return
    const sorted = order(items).slice(0, limitOf(id)).map((item, index) => ({ ...item, rank: index + 1 }))
    const previewKeys = mmrKeys(sorted, 5, new Set())
    sections.push({ id, title, deck, basis, total: items.length, items: sorted, previewKeys })
  }
  addSection('social', '지금 SNS에서 뜨는 곳', 'Instagram·TikTok·YouTube·블로그 원본 링크가 있는 최근 소개.', social,
    social.some(item => item.popularityVerified) ? '인기 근거 확인' : '최근 소개')
  addSection('media', '현지 매체·공식 가이드가 소개한 곳', '관광국·현지 매체와 미쉐린·타베로그 같은 공개 가이드에 원본 링크가 있는 장소.', media, '최근 소개')

  for (const topic of Object.keys(TOPIC_META) as Exclude<SnsTopic, 'all'>[]) {
    // 같은 장소가 원본(social)과 매체(media) 양쪽에 있어도 주제 카드에는 한 번만 보여준다.
    // SNS 주제에서는 원본 링크가 있는 social 쪽을 우선하고, 같은 계열이면 점수가 높은 쪽을 쓴다.
    const byKey = new Map<string, SnsItem>()
    for (const item of [...social, ...media]) {
      if (!item.topics.includes(topic)) continue
      const prev = byKey.get(item.key)
      if (!prev || (item.family === 'social' && prev.family !== 'social') ||
        (item.family === prev.family && item.score > prev.score)) {
        byKey.set(item.key, item)
      }
    }
    const items = [...byKey.values()]
    const meta = TOPIC_META[topic]
    addSection(topic, meta.title, meta.deck, items, items.some(item => item.popularityVerified) ? '인기 근거 확인' : '최근 소개')
  }

  return {
    city,
    generatedAt: today,
    attribution: '원본 링크만 표시합니다. 조회수·좋아요는 플랫폼이 공개한 값이 있을 때만 계산합니다.',
    sections,
    sources: [...(input.sources ?? [])],
  }
}

function topicsOf(
  place: PlaceRow,
  rows: readonly EvidenceRow[],
  family: SnsFamily,
  signals: SnsSignals,
  today: string,
): SnsTopic[] {
  const topics: SnsTopic[] = []
  if (place.kind === 'food') topics.push('viral')
  if (place.kind === 'cafe' && (place.opened_at || rows.some(row => row.category === 'new'))) topics.push('newcafe')
  // 발행처 이름뿐 아니라 원문 제목·발췌의 언어도 본다. 한국어 제목의 영상처럼 발행처명이 영문인 경우를 놓치지 않는다.
  const textOf = (row: EvidenceRow) => `${row.publisher} ${row.claim ?? ''} ${row.excerpt ?? ''}`
  if (rows.some(row => isJapaneseText(textOf(row))) || family === 'media') topics.push('japan')
  if (rows.some(row => row.category === 'korean' || isKoreanText(textOf(row)))) topics.push('korean')
  if (place.kind === 'dessert') topics.push('dessert')
  if (place.kind === 'shopping') topics.push('shopping')
  if (place.kind === 'sight') topics.push('sight')
  // 2곳 이상 독립 발행처가 최근 90일에 다룬 경우에만 ‘유행’ 주제를 유지한다.
  if (place.kind === 'food' && signals.independentPublishers < 2) {
    const index = topics.indexOf('viral')
    if (index >= 0) topics.splice(index, 1)
  }
  if (place.opened_at) {
    const age = daysSince(place.opened_at, today)
    const index = topics.indexOf('newcafe')
    if (index >= 0 && (Number.isNaN(age) || age < 0 || age > 180)) topics.splice(index, 1)
  }
  return topics
}

/** 화면 필터에 쓸 종류별 개수. 항목이 없는 종류는 숨긴다. */
export function kindCounts(items: readonly SnsItem[]): { kind: PlaceRow['kind']; label: string; count: number }[] {
  const kinds: PlaceRow['kind'][] = ['food', 'cafe', 'dessert', 'shopping', 'sight']
  return kinds.flatMap(kind => {
    const count = items.filter(item => item.kind === kind).length
    return count ? [{ kind, label: KIND_LABEL[kind], count }] : []
  })
}

/** 도시 이름을 제목·요약에서 찾아 도시를 정한다. Lmaga 처럼 관서 전역 피드에 쓴다. */
export function inferCity(text: string): CityId | null {
  if (/(大阪|오사카|梅田|難波|なんば|心斎橋|天王寺|新世界|京橋|天満|堺|USJ)/u.test(text)) return 'osaka'
  if (/(京都|교토|祇園|嵐山|河原町|伏見|清水|金閣|銀閣|宇治)/u.test(text)) return 'kyoto'
  if (/(奈良|나라|東大寺|春日大社|奈良公園|飛鳥)/u.test(text)) return 'nara'
  return null
}

