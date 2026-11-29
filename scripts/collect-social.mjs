/**
 * scripts/collect-social.mjs — 공개 RSS/Atom + 수동 원본 링크로 SNS·현지 매체 근거를 수집한다.
 *
 * 흐름: data/social/sources.json → RSS/Atom → 제목·원문 링크·게시일 → 카탈로그 장소 이름 매칭
 *       → (없으면) 따옴표 후보를 Nominatim으로 좌표 확인 → discovery_evidence upsert
 *       → discovery_sources 성공/실패 기록 → discovery_runs 로그.
 *
 * 정책:
 *  - Instagram·TikTok·네이버 블로그 전체 검색 API 는 자격이 없어 크롤링하지 않는다.
 *    대신 공식 YouTube RSS, 공개 기사 RSS, 수동 등록(discovery:curate)만 쓴다.
 *  - YOUTUBE_API_KEY 가 있으면 YouTube Data API 검색(type: youtube-search)도 쓴다. 키가 없으면 그 소스만 건너뛴다.
 *    API 데이터는 정책상 30일 안에 갱신하거나 지워야 하므로, 실행할 때마다 30일 넘은 API 근거를 삭제한다.
 *  - 원본 글의 제목·링크·게시일·발행처만 저장한다. 본문 복제·조회수 추정은 하지 않는다.
 *  - Google/Hot Pepper API 는 호출하지 않는다. Nominatim 은 장소 존재 확인에만 쓴다(초당 1회).
 *  - 같은 영상·기사는 external_id/URL 로 중복 저장하지 않는다.
 *  - 광고 표시가 있는 글은 저장하지 않는다. 일부만 광고인 경우는 앱 점수에서 감점한다.
 *
 * 실행:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:social
 *   DISCOVERY_CITY=osaka npm run discovery:social
 *   DISCOVERY_NOMINATIM=off npm run discovery:social   # 좌표 확인 없이 기존 카탈로그만 매칭
 */
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import {
  extractCandidateNames, hasAdDisclosure, inferCity, isAllowedOriginalUrl, isKoreanText,
  matchPostToPlaces, normalizePlaceName, parseFeed, parseOpeningDate, platformOfUrl, youtubeVideosToEntries,
} from '../src/discoverySocial.ts'
import { DISCOVERY_CITIES, cleanWebsite, nearestArea } from '../src/discoveryOsm.ts'
import { checkServiceKey } from './lib/supabaseKey.mjs'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다. service role 키는 서버/CI 에서만 쓰세요.')
  process.exit(1)
}
checkServiceKey(url, key)
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const today = new Date().toISOString().slice(0, 10)
const dryRun = process.argv.includes('--dry-run')
const onlyCity = process.env.DISCOVERY_CITY?.trim()
const nominatimEnabled = process.env.DISCOVERY_NOMINATIM !== 'off'
const nominatimBudget = Number(process.env.DISCOVERY_NOMINATIM_LIMIT || 20)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const MAX_AGE_DAYS = 180

const config = JSON.parse(await readFile(new URL('../data/social/sources.json', import.meta.url), 'utf8'))
const ytKey = process.env.YOUTUBE_API_KEY || ''
const YT_LABEL = 'YouTube API · '
const sources = (config.sources ?? []).filter(source => source && source.url && (!onlyCity || source.city === null || source.city === onlyCity || source.city === undefined))
  .filter(source => {
    if (source.type !== 'youtube-search' || ytKey) return true
    console.log(`${source.key}: YOUTUBE_API_KEY 가 없어 건너뜁니다`)
    return false
  })
if (!sources.length) {
  console.error('수집할 소스가 없습니다. data/social/sources.json 을 확인하세요.')
  process.exit(1)
}

const catalog = new Map()
async function loadPlaces(city) {
  if (catalog.has(city)) return catalog.get(city)
  const rows = []
  for (let from = 0; ; from += 1000) {
    const result = await db.from('discovery_places')
      .select('place_key,city,kind,name_ko,name_ja,area,tag,intro,lat,lng,cuisine,website,source_label,source_url,source_license,source_checked_at,active,opened_at,wiki')
      .eq('city', city).eq('active', true).range(from, from + 999)
    if (result.error) throw new Error(`catalog ${city}: ${result.error.message}`)
    rows.push(...(result.data ?? []))
    if ((result.data ?? []).length < 1000) break
  }
  catalog.set(city, rows)
  return rows
}

function ageDays(iso) {
  const then = Date.parse(iso + 'T00:00:00Z')
  return Number.isNaN(then) ? Infinity : Math.round((Date.parse(today + 'T00:00:00Z') - then) / 864e5)
}

// YouTube Data API. 키는 쿼리에만 쓰고 로그·DB·에러 메시지에 남기지 않는다.
async function youtubeApi(path, params) {
  const endpoint = new URL(`https://www.googleapis.com/youtube/v3/${path}`)
  for (const [name, value] of Object.entries({ ...params, key: ytKey })) endpoint.searchParams.set(name, String(value))
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(25_000) })
  if (!res.ok) {
    let reason = ''
    try { reason = (await res.json())?.error?.errors?.[0]?.reason ?? '' } catch { /* 본문 없음 */ }
    throw new Error(`YouTube API HTTP ${res.status}${reason ? ' ' + reason : ''}`)
  }
  return res.json()
}

async function fetchYoutubeSearch(source) {
  const publishedAfter = new Date(Date.now() - MAX_AGE_DAYS * 864e5).toISOString()
  const ids = new Set()
  for (const q of source.queries ?? []) {
    const found = await youtubeApi('search', { part: 'snippet', type: 'video', q, maxResults: 25, order: 'relevance', publishedAfter, regionCode: 'JP' })
    for (const item of found.items ?? []) if (item?.id?.videoId) ids.add(item.id.videoId)
  }
  const videos = []
  const all = [...ids]
  for (let i = 0; i < all.length; i += 50) {
    const data = await youtubeApi('videos', { part: 'snippet,statistics', id: all.slice(i, i + 50).join(',') })
    videos.push(...(data.items ?? []))
  }
  return youtubeVideosToEntries(videos, today)
}

async function fetchFeed(source) {
  if (source.type === 'youtube-search') return fetchYoutubeSearch(source)
  const res = await fetch(source.url, {
    headers: { 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1', 'User-Agent': 'PINLOG-discovery/1.0 (portfolio; public RSS only)' },
    signal: AbortSignal.timeout(25_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const xml = await res.text()
  if (!/<(rss|feed)\b/i.test(xml)) throw new Error('RSS/Atom 응답이 아닙니다')
  return parseFeed(xml, 40)
}

function externalIdOf(entry, platform) {
  if (platform === 'youtube') {
    try {
      const u = new URL(entry.url)
      return u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).at(-1) || null
    } catch { return null }
  }
  try {
    const parts = new URL(entry.url).pathname.split('/').filter(Boolean)
    return parts.at(-1)?.slice(0, 80) || null
  } catch { return null }
}

const NOMINATIM_KIND = {
  'amenity:restaurant': ['food', '음식점'], 'amenity:fast_food': ['food', '패스트푸드'], 'amenity:cafe': ['cafe', '카페'],
  'amenity:marketplace': ['shopping', '시장'],
  'tourism:attraction': ['sight', '명소'], 'tourism:museum': ['sight', '박물관'], 'tourism:viewpoint': ['sight', '전망대'],
  'tourism:gallery': ['sight', '갤러리'], 'tourism:zoo': ['sight', '동물원'], 'tourism:theme_park': ['sight', '테마파크'],
  'historic:castle': ['sight', '성'],
  'shop:department_store': ['shopping', '백화점'], 'shop:mall': ['shopping', '쇼핑몰'], 'shop:gift': ['shopping', '기념품점'],
  'shop:souvenir': ['shopping', '기념품점'],
}

let nominatimSpent = 0
async function nominatim(candidate, city) {
  if (!nominatimEnabled || nominatimSpent >= nominatimBudget) return null
  nominatimSpent++
  const [s, w, n, e] = city.bbox
  const endpoint = new URL('https://nominatim.openstreetmap.org/search')
  endpoint.searchParams.set('q', candidate)
  endpoint.searchParams.set('format', 'jsonv2')
  endpoint.searchParams.set('limit', '1')
  endpoint.searchParams.set('countrycodes', 'jp')
  endpoint.searchParams.set('viewbox', `${w},${n},${e},${s}`)
  endpoint.searchParams.set('bounded', '1')
  endpoint.searchParams.set('extratags', '1')
  endpoint.searchParams.set('accept-language', 'ja')
  await sleep(1_100)
  try {
    const res = await fetch(endpoint, { headers: { 'User-Agent': 'PINLOG-discovery/1.0 (portfolio; place lookup)' }, signal: AbortSignal.timeout(20_000) })
    if (!res.ok) return null
    const rows = await res.json()
    const hit = Array.isArray(rows) ? rows[0] : null
    if (!hit || !hit.osm_type || !hit.osm_id) return null
    const lat = Number(hit.lat), lng = Number(hit.lon)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < s || lat > n || lng < w || lng > e) return null
    const kind = NOMINATIM_KIND[`${hit.category}:${hit.type}`]
    if (!kind) return null
    const resultName = String(hit.name || hit.display_name?.split(',')[0] || '').trim()
    if (!resultName) return null
    const a = normalizePlaceName(candidate), b = normalizePlaceName(resultName)
    if (!a || !b || !(a.includes(b) || b.includes(a)) || Math.min(a.length, b.length) / Math.max(a.length, b.length) < 0.6) return null
    return { ...hit, lat, lng, name: resultName, kind: kind[0], tag: kind[1] }
  } catch {
    return null
  }
}

// 출처 상태는 실행 전에 한 번 읽고, 이 스크립트가 마지막에 갱신한다(동시 실행 없음).
const statusRows = new Map()
if (!dryRun) {
  const result = await db.from('discovery_sources').select('*')
  if (!result.error) for (const row of result.data ?? []) statusRows.set(row.source_key, row)
}

const totals = { sources: sources.length, fetched: 0, posts: 0, matchedPlaces: 0, evidence: 0, newPlaces: 0, skippedAd: 0, skippedNoCity: 0, unmatched: 0, errors: 0 }
const bySource = {}
const errors = []
let runId = null

if (!dryRun) {
  const run = await db.from('discovery_runs').insert({ run_type: 'social', status: 'running', stats: {} }).select('id').single()
  if (run.error) throw new Error(run.error.message)
  runId = run.data.id
}

// YouTube API 데이터는 30일 안에 갱신하거나 지운다. 이번 실행에서 다시 본 행은 아래 upsert 로 checked_at 이 갱신된다.
if (!dryRun) {
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)
  const removed = await db.from('discovery_evidence').delete({ count: 'exact' }).like('source_label', `${YT_LABEL}%`).lt('checked_at', cutoff)
  if (removed.error) console.error(`YouTube API TTL 삭제 실패: ${removed.error.message}`)
  else console.log(`YouTube API 만료 근거 삭제: ${removed.count ?? 0}건`)
}

for (const source of sources) {
  const stats = { ok: false, posts: 0, matchedPlaces: 0, evidence: 0, newPlaces: 0, skippedAd: 0, skippedNoCity: 0, unmatched: 0, error: null }
  try {
    const entries = await fetchFeed(source)
    stats.posts = entries.length
    totals.fetched += entries.length
    totals.posts += entries.length
    for (const entry of entries) {
      if (entry.publishedAt && ageDays(entry.publishedAt) > MAX_AGE_DAYS) continue
      const text = entry.title + ' ' + (entry.summary ?? '')
      if (hasAdDisclosure(text)) { stats.skippedAd++; totals.skippedAd++; continue }
      const cityId = source.city || inferCity(text)
      if (!cityId) { stats.skippedNoCity++; totals.skippedNoCity++; continue }
      const city = DISCOVERY_CITIES.find(item => item.id === cityId)
      if (!city) continue
      const platform = source.platform || platformOfUrl(entry.url)
      if (!isAllowedOriginalUrl(platform, entry.url)) throw new Error(`허용되지 않은 원본 URL: ${entry.url}`)
      const places = await loadPlaces(cityId)
      const matches = matchPostToPlaces(entry, places)
      // 오픈 날짜는 제목에 오픈·개업 표현이 있을 때만 인정한다. 기사 속 다른 날짜를 장소 오픈일로 쓰지 않는다.
      const opening = /(オープン|開業|開店|新装開店)/u.test(entry.title) ? parseOpeningDate(entry.title, today) : null
      const externalId = externalIdOf(entry, platform)
      const category = platform === 'web' ? (isKoreanText(source.publisher) ? 'korean' : 'local') : 'sns'
      const base = {
        category,
        source_label: source.type === 'youtube-search' ? `${YT_LABEL}${entry.publisher ?? source.publisher}`
          : platform === 'youtube' ? `${source.publisher} 영상` : `${source.publisher} 기사`,
        source_url: entry.url,
        publisher: entry.publisher ?? source.publisher,
        engagement: entry.engagement ?? null,
        source_kind: source.sourceKind,
        published_at: entry.publishedAt,
        checked_at: today,
        claim: entry.title.slice(0, 300),
        platform,
        external_id: externalId,
        ad_disclosure: false,
        excerpt: entry.title.slice(0, 500),
      }

      const targets = [...matches.map(match => match.place)]
      // 카탈로그에 없는 새 장소: 제목의 따옴표 후보를 Nominatim 으로 확인한 뒤에만 저장한다.
      if (!targets.length && platform === 'web') {
        for (const candidate of extractCandidateNames(entry.title).slice(0, 3)) {
          const hit = await nominatim(candidate, city)
          if (!hit) continue
          const placeKey = `${cityId}:nominatim-${hit.osm_type}-${hit.osm_id}`
          const extra = hit.extratags ?? {}
          const wiki = typeof extra.wikipedia === 'string' ? extra.wikipedia.replace(/^[a-z]{2}:/i, '').slice(0, 200) : null
          const place = {
            place_key: placeKey,
            city: cityId,
            kind: hit.kind,
            name_ko: hit.name.slice(0, 120),
            name_ja: hit.name.slice(0, 120),
            area: nearestArea(city, { lat: hit.lat, lng: hit.lng }),
            tag: hit.tag,
            intro: `${nearestArea(city, { lat: hit.lat, lng: hit.lng })}의 ${hit.tag}. OpenStreetMap 검색으로 좌표를 확인한 장소.`,
            lat: hit.lat,
            lng: hit.lng,
            cuisine: null,
            price_range: null,
            website: cleanWebsite(extra.website),
            wiki,
            source_label: 'OpenStreetMap Nominatim',
            source_url: `https://www.openstreetmap.org/${hit.osm_type}/${hit.osm_id}`,
            source_license: 'ODbL 1.0',
            source_checked_at: today,
            osm_type: hit.osm_type,
            osm_id: Number(hit.osm_id),
            active: true,
            last_seen_at: new Date().toISOString(),
          }
          if (!dryRun) {
            // 같은 OSM 객체가 이미 다른 key 로 들어와 있으면 그 key 를 재사용한다(부분 unique index 회피).
            const existing = await db.from('discovery_places').select('place_key')
              .eq('osm_type', hit.osm_type).eq('osm_id', Number(hit.osm_id)).maybeSingle()
            const savedKey = existing.data?.place_key || placeKey
            if (!existing.data) {
              const saved = await db.from('discovery_places').upsert(place, { onConflict: 'place_key' })
              if (saved.error) throw new Error(`new place: ${saved.error.message}`)
            }
            const keys = await db.from('curated_spot_keys').upsert({ spot_key: savedKey }, { onConflict: 'spot_key', ignoreDuplicates: true })
            if (keys.error) throw new Error(`curated key: ${keys.error.message}`)
            place.place_key = savedKey
            if (!existing.data) { stats.newPlaces++; totals.newPlaces++ }
          } else {
            stats.newPlaces++; totals.newPlaces++
          }
          targets.push(place)
          break
        }
      }

      if (!targets.length) {
        stats.unmatched++; totals.unmatched++
        continue
      }
      const evidenceRows = []
      for (const place of targets) {
        stats.matchedPlaces++; totals.matchedPlaces++
        evidenceRows.push({ place_key: place.place_key, ...base })
        // 오픈 날짜가 확인되면 ‘신상’ 근거를 따로 남기고 장소에도 날짜를 기록한다.
        if (opening) {
          evidenceRows.push({ place_key: place.place_key, ...base, category: 'new', claim: `${opening} 오픈` })
          if (!dryRun) {
            const updated = await db.from('discovery_places').update({ opened_at: opening }).eq('place_key', place.place_key)
            if (updated.error) throw new Error(`opened_at: ${updated.error.message}`)
          }
        }
      }
      if (!dryRun && evidenceRows.length) {
        for (const batch of chunks(evidenceRows, 100)) {
          const saved = await db.from('discovery_evidence').upsert(batch, { onConflict: 'place_key,category,source_url' })
          if (saved.error) throw new Error(`evidence: ${saved.error.message}`)
        }
      }
      stats.evidence += evidenceRows.length
      totals.evidence += evidenceRows.length
    }
    stats.ok = true
  } catch (error) {
    stats.error = error instanceof Error ? error.message : String(error)
    errors.push(`${source.key}: ${stats.error}`)
    totals.errors++
    console.error(`${source.key}: ${stats.error}`)
  }
  bySource[source.key] = stats
  if (!dryRun) {
    const previous = statusRows.get(source.key)
    const now = new Date().toISOString()
    const row = {
      source_key: source.key,
      label: source.label,
      platform: source.platform,
      url: source.url,
      city: source.city ?? null,
      enabled: true,
      last_attempt_at: now,
      last_success_at: stats.ok ? now : previous?.last_success_at ?? null,
      last_error: stats.error,
      success_count: (previous?.success_count ?? 0) + (stats.ok ? 1 : 0),
      failure_count: (previous?.failure_count ?? 0) + (stats.ok ? 0 : 1),
      items_seen: stats.posts,
      updated_at: now,
    }
    const saved = await db.from('discovery_sources').upsert(row, { onConflict: 'source_key' })
    if (saved.error) console.error(`source status ${source.key}: ${saved.error.message}`)
  }
  console.log(`${source.key}: ${JSON.stringify(stats)}`)
}

const failed = Object.values(bySource).filter(stats => !stats.ok).length
const status = failed === 0 ? 'ok' : failed === sources.length ? 'failed' : 'partial'
if (!dryRun && runId) {
  await db.from('discovery_runs').update({
    status, finished_at: new Date().toISOString(), stats: { totals, bySource }, errors,
  }).eq('id', runId)
}
console.log(JSON.stringify({ ok: status !== 'failed', status, dryRun, totals, bySource, errors }, null, 2))
if (status === 'failed') process.exit(1)
