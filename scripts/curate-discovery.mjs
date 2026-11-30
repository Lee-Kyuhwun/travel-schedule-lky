/**
 * scripts/curate-discovery.mjs — 수동 큐레이션 등록·검증 CLI
 *
 * 입력 JSON 한 건에 장소와 카테고리별 근거(URL·발행처·게시일·확인일)를 적는다.
 * 기본은 dry-run 이며 `--apply` 를 붙여야 DB 에 쓴다. HTTP 상태만으로는 통과하지 않는다:
 * 근거 URL 은 GET 으로 본문을 받아 `placeName` 과 `mustContain` 문자열이 실제로 있는지 확인한다.
 *
 * 예:
 *   npm run discovery:curate -- --file data/curation/osaka-local.json
 *   npm run discovery:curate -- --file data/curation/osaka-local.json --apply
 *
 * JSON 모양:
 * {
 *   "places": [{
 *     "key": "osaka:example", "city": "osaka", "kind": "food",
 *     "nameKo": "가게 이름", "nameJa": "店名", "area": "미나미", "tag": "오코노미야키",
 *     "intro": "직접 쓴 한두 문장", "lat": 34.66, "lng": 135.50,
 *     "source": { "label": "공식 사이트", "url": "https://..." },
 *     "evidence": [{
 *       "category": "local", "label": "오사카 관광국", "url": "https://...",
 *       "publisher": "오사카 관광국", "kind": "official", "checkedAt": "2026-11-29",
 *       "placeName": "店名", "mustContain": ["店名", "2026年"], "excerpt": "원문 그대로"
 *     }]
 *   }]
 * }
 */
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { canonicalPostUrl, isAllowedOriginalUrl, platformOfUrl } from '../src/discoverySocial.ts'
import { matchesEvidenceContent, pageText } from './curateVerify.mjs'

const args = process.argv.slice(2)
const file = args[args.indexOf('--file') + 1]
const apply = args.includes('--apply')
const skipUrls = args.includes('--skip-url-check')
if (!file) {
  console.error('사용법: npm run discovery:curate -- --file <json> [--apply] [--skip-url-check]')
  process.exit(1)
}

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const db = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null
const today = new Date().toISOString().slice(0, 10)
const categories = new Set(['local', 'korean', 'queue', 'award', 'budget', 'table', 'sns', 'trending', 'new'])
const cities = new Set(['osaka', 'kyoto', 'nara'])
const kinds = new Set(['food', 'cafe', 'dessert', 'sight', 'shopping'])
const sourceKinds = new Set(['official', 'editorial', 'social', 'award', 'open'])
const platforms = new Set(['youtube', 'instagram', 'tiktok', 'naver_blog', 'reddit', 'x', 'facebook', 'web'])

const errors = []
const warnings = []
const places = []
const evidence = []
/** 근거마다 본문에서 반드시 찾아야 하는 문자열. HTTP 200만으로 근거를 인정하지 않는다. */
const contentChecks = []

function check(condition, message) {
  if (!condition) errors.push(message)
  return condition
}
function text(value, name, max) {
  check(typeof value === 'string' && value.trim().length > 0, `${name}: 비어 있지 않은 문자열이어야 합니다`)
  check(typeof value !== 'string' || value.length <= max, `${name}: ${max}자 이하여야 합니다`)
  return typeof value === 'string' ? value.trim() : ''
}
function https(value, name) {
  check(typeof value === 'string' && /^https:\/\//.test(value), `${name}: https URL 이어야 합니다`)
  return typeof value === 'string' ? value : ''
}
function date(value, name) {
  if (value === undefined || value === null) return null
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)), `${name}: YYYY-MM-DD 형식이어야 합니다`)
  return typeof value === 'string' ? value : null
}

let doc
try {
  doc = JSON.parse(await readFile(file, 'utf8'))
  check(Array.isArray(doc?.places) && doc.places.length > 0, 'places: 한 건 이상의 배열이어야 합니다')
} catch (error) {
  console.error(`JSON 을 읽지 못했습니다: ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}

for (const [index, raw] of (doc.places ?? []).entries()) {
  const at = `places[${index}]`
  if (!raw || typeof raw !== 'object') { errors.push(`${at}: 객체가 아닙니다`); continue }
  const placeKey = text(raw.key, `${at}.key`, 60)
  check(/^[a-z]+:[a-z0-9-]{1,60}$/.test(placeKey), `${at}.key: '도시:슬러그' 형식이어야 합니다`)
  const city = text(raw.city, `${at}.city`, 20)
  check(cities.has(city), `${at}.city: osaka·kyoto·nara 중 하나여야 합니다`)
  check(placeKey.startsWith(city + ':'), `${at}.key: city 접두어와 일치해야 합니다`)
  // evidenceOnly: 이미 수집된 OSM/편집 장소의 이름·좌표·라이선스를 바꾸지 않고 근거만 덧붙인다.
  const evidenceOnly = raw.evidenceOnly === true
  if (!evidenceOnly) {
    const kind = text(raw.kind, `${at}.kind`, 20)
    check(kinds.has(kind), `${at}.kind: food·cafe·dessert·sight·shopping 중 하나여야 합니다`)
    const lat = Number(raw.lat), lng = Number(raw.lng)
    check(Number.isFinite(lat) && lat >= -90 && lat <= 90, `${at}.lat: -90~90 숫자여야 합니다`)
    check(Number.isFinite(lng) && lng >= -180 && lng <= 180, `${at}.lng: -180~180 숫자여야 합니다`)
    const place = {
      place_key: placeKey, city, kind,
      name_ko: text(raw.nameKo, `${at}.nameKo`, 120),
      name_ja: text(raw.nameJa, `${at}.nameJa`, 120),
      area: text(raw.area, `${at}.area`, 60),
      tag: text(raw.tag, `${at}.tag`, 60),
      intro: text(raw.intro, `${at}.intro`, 400),
      lat, lng, cuisine: null, website: null,
      source_label: text(raw.source?.label, `${at}.source.label`, 80),
      source_url: https(raw.source?.url, `${at}.source.url`),
      source_license: text(raw.source?.license, `${at}.source.license`, 80) || 'PINLOG 편집',
      source_checked_at: today,
      active: true,
      opened_at: date(raw.openedAt, `${at}.openedAt`),
      wiki: typeof raw.wiki === 'string' && raw.wiki.trim() ? raw.wiki.trim().slice(0, 200) : null,
    }
    places.push(place)
  }
  for (const [eIndex, row] of (Array.isArray(raw.evidence) ? raw.evidence : []).entries()) {
    const label = `${at}.evidence[${eIndex}]`
    const category = text(row.category, `${label}.category`, 20)
    check(categories.has(category), `${label}.category: 허용되지 않은 카테고리입니다`)
    const sourceKind = text(row.kind, `${label}.kind`, 20)
    check(sourceKinds.has(sourceKind), `${label}.kind: official·editorial·social·award·open 중 하나여야 합니다`)
    const sourceUrl = canonicalPostUrl(https(row.url, `${label}.url`))
    const platform = row.platform === undefined ? platformOfUrl(sourceUrl) : text(row.platform, `${label}.platform`, 20)
    check(platforms.has(platform), `${label}.platform: 허용되지 않은 플랫폼입니다`)
    check(!platforms.has(platform) || isAllowedOriginalUrl(platform, sourceUrl), `${label}.url: platform 과 URL 호스트가 맞지 않습니다`)
    const engagement = row.engagement === undefined || row.engagement === null ? null : (() => {
      const value = Number(row.engagement.value), max = Number(row.engagement.max)
      const metric = text(row.engagement.metric, `${label}.engagement.metric`, 20)
      const capturedAt = date(row.engagement.capturedAt, `${label}.engagement.capturedAt`)
      check(['views', 'likes', 'comments', 'saves'].includes(metric), `${label}.engagement.metric: views·likes·comments·saves 중 하나여야 합니다`)
      check(Number.isFinite(value) && value > 0, `${label}.engagement.value: 0보다 큰 숫자여야 합니다`)
      check(Number.isFinite(max) && max > 0 && value <= max, `${label}.engagement.max: value 이상의 양수여야 합니다`)
      check(Boolean(capturedAt), `${label}.engagement.capturedAt: 필요합니다`)
      return { value, max, capturedAt, metric }
    })()
    const adStatus = row.adStatus === undefined
      ? (row.adDisclosure === true ? 'ad' : 'unknown')
      : text(row.adStatus, `${label}.adStatus`, 10)
    check(['ad', 'organic', 'unknown'].includes(adStatus), `${label}.adStatus: ad·organic·unknown 중 하나여야 합니다`)
    check(adStatus === 'ad' || row.adDisclosure !== true, `${label}.adStatus: adDisclosure=true 이면 ad 이어야 합니다`)
    // 본문 확인용 문자열: 이름(placeName)과 카테고리 근거(mustContain)를 각각 요구한다.
    // mustContain 이 없으면 HTTP 200만으로 통과하는 셈이라 거부한다.
    const placeName = text(row.placeName, `${label}.placeName`, 120)
    const mustContain = Array.isArray(row.mustContain) ? row.mustContain : []
    check(mustContain.length >= 1 && mustContain.length <= 3 && mustContain.every(item => typeof item === 'string' && item.trim().length >= 2),
      `${label}.mustContain: 장소명·카테고리 근거를 뒷받침하는 2자 이상 문자열 1~3개가 필요합니다`)
    contentChecks.push({ url: sourceUrl, placeName, tokens: mustContain.map(item => item.trim()), label })
    evidence.push({
      place_key: placeKey,
      category,
      source_label: text(row.label, `${label}.label`, 120),
      source_url: sourceUrl,
      publisher: text(row.publisher, `${label}.publisher`, 120),
      source_kind: sourceKind,
      published_at: date(row.publishedAt, `${label}.publishedAt`),
      checked_at: date(row.checkedAt, `${label}.checkedAt`) ?? today,
      claim: typeof row.claim === 'string' ? row.claim.slice(0, 300) : null,
      platform,
      external_id: typeof row.externalId === 'string' && row.externalId.trim() ? row.externalId.trim().slice(0, 120) : null,
      canonical_url: sourceUrl,
      engagement,
      ad_disclosure: adStatus === 'ad',
      ad_status: adStatus,
      excerpt: typeof row.excerpt === 'string' ? row.excerpt.slice(0, 500) : null,
    })
  }
}

async function verifySource(check, requireContent) {
  const methods = requireContent ? ['GET'] : ['HEAD', 'GET']
  for (const method of methods) {
    try {
      const res = await fetch(check.url, {
        method, redirect: 'follow',
        headers: { 'User-Agent': 'PINLOG-curation/1.0 (manual source check)', Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8' },
        signal: AbortSignal.timeout(15_000),
      })
      if (method === 'HEAD' && (res.status === 405 || res.status === 501)) continue
      if (res.status < 200 || res.status >= 400) return { ok: false, error: `HTTP ${res.status}` }
      if (!requireContent) return res.status === 401 || res.status === 403
        ? { ok: true, warning: `HTTP ${res.status} (자동 접근 차단, 브라우저에서 확인 필요)` }
        : { ok: true }
      // 401/403 응답은 본문을 볼 수 없으므로 근거로 인정하지 않는다.
      const html = await res.text()
      return matchesEvidenceContent(pageText(html), check)
    } catch (error) {
      if (method === 'HEAD') continue
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  }
  return { ok: false, error: '응답 없음' }
}

if (!skipUrls && errors.length === 0) {
  // 장소 출처는 상태만 확인. 근거 URL 은 본문까지 확인한다(HTTP 200만으로 통과 금지).
  const placeUrls = [...new Set(places.map(p => p.source_url))].filter(Boolean)
  console.log(`장소 출처 ${placeUrls.length}개, 근거 ${contentChecks.length}건의 본문을 확인합니다…`)
  for (const sourceUrl of placeUrls) {
    const result = await verifySource({ url: sourceUrl }, false)
    if (!result.ok) errors.push(`${sourceUrl}: ${result.error}`)
    else if (result.warning) warnings.push(`${sourceUrl}: ${result.warning}`)
  }
  for (const check of contentChecks) {
    const result = await verifySource(check, true)
    if (!result.ok) errors.push(`${check.label} (${check.url}): 본문에서 '${result.missing.join("', '")}'을 찾지 못했습니다`)
  }
}

if (warnings.length) for (const warning of warnings) console.warn(`경고: ${warning}`)
if (errors.length) {
  console.error(JSON.stringify({ ok: false, errors }, null, 2))
  process.exit(1)
}

if (apply && !db) {
  console.error('--apply 에는 SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.')
  process.exit(1)
}
console.log(JSON.stringify({ ok: true, mode: apply ? 'apply' : 'dry-run', places: places.length, evidence: evidence.length, warnings: warnings.length }, null, 2))
if (!apply) {
  console.log('dry-run 입니다. DB 에 쓰려면 --apply 를 붙이세요.')
  process.exit(0)
}

try {
  const run = await db.from('discovery_runs').insert({ run_type: 'curation', status: 'running', stats: { file } }).select('id').single()
  if (run.error) throw new Error(run.error.message)
  if (places.length) {
    const placeResult = await db.from('discovery_places').upsert(places, { onConflict: 'place_key' })
    if (placeResult.error) throw new Error(placeResult.error.message)
  }
  if (evidence.length) {
    const evidenceResult = await db.from('discovery_evidence').upsert(evidence, { onConflict: 'place_key,category,canonical_url' })
    if (evidenceResult.error) throw new Error(evidenceResult.error.message)
  }
  if (places.length) {
    const keys = places.map(place => ({ spot_key: place.place_key }))
    const keyResult = await db.from('curated_spot_keys').upsert(keys, { onConflict: 'spot_key', ignoreDuplicates: true })
    if (keyResult.error) throw new Error(keyResult.error.message)
  }
  await db.from('discovery_runs').update({
    status: 'ok', finished_at: new Date().toISOString(),
    stats: { file, places: places.length, evidence: evidence.length, warnings: warnings.length }, errors: [],
  }).eq('id', run.data.id)
  console.log(`저장 완료: 장소 ${places.length}곳, 근거 ${evidence.length}건`)
} catch (error) {
  console.error(`저장 실패: ${error instanceof Error ? error.message : error}`)
  process.exit(1)
}
