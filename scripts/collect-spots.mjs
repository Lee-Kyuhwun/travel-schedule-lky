/**
 * scripts/collect-spots.mjs — OpenStreetMap에서 관광지·쇼핑 후보를 수집한다.
 *
 * 흐름: 도시별 Overpass 1회 → parseOverpass(관광/쇼핑 태그만) → discovery_places upsert → 실행 로그.
 * 정책:
 *  - OSM 은 ODbL 1.0 이라 저장·표시가 허용된다. 이름·좌표·태그·라이선스만 쓴다.
 *  - SNS 근거를 만들지 않는다. OSM 등록 사실은 ‘SNS에서 뜨는 곳’의 근거가 아니기 때문이다.
 *  - 음식점 수집(collect-discovery.mjs)과 분리해 Overpass 응답 크기와 실패 영향을 줄인다.
 *  - 실패한 도시는 기존 카탈로그를 지우지 않는다.
 *
 * 실행:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:spots
 *   DISCOVERY_CITY=osaka npm run discovery:spots
 */
import { createClient } from '@supabase/supabase-js'
import { DISCOVERY_CITIES, overpassSpotQuery, parseOverpass } from '../src/discoveryOsm.ts'
import { checkServiceKey } from './lib/supabaseKey.mjs'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다. service role 키는 서버/CI 에서만 쓰세요.')
  process.exit(1)
}
const endpoints = [...new Set([
  process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
])]
const onlyCity = process.env.DISCOVERY_CITY?.trim()
const cities = onlyCity ? DISCOVERY_CITIES.filter(city => city.id === onlyCity) : DISCOVERY_CITIES
if (!cities.length) {
  console.error('DISCOVERY_CITY 는 osaka·kyoto·nara 중 하나여야 합니다.')
  process.exit(1)
}
checkServiceKey(url, key)
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const today = new Date().toISOString().slice(0, 10)

async function fetchOverpass(city) {
  let lastError = ''
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'PINLOG-discovery/1.0 (portfolio; weekly OSM sight/shop catalog)',
        },
        body: new URLSearchParams({ data: overpassSpotQuery(city) }),
        signal: AbortSignal.timeout(180_000),
      })
      if (res.ok) return JSON.parse(await res.text())
      lastError = `HTTP ${res.status} (${endpoint})`
    } catch (error) {
      lastError = `${error instanceof Error ? error.message : String(error)} (${endpoint})`
    }
    await sleep(8_000)
  }
  throw new Error(`${city.id}: Overpass 실패 (${lastError})`)
}

const totals = { candidates: 0, named: 0, withCoords: 0, merged: 0, deduped: 0, saved: 0 }
const byCity = {}
const errors = []
let runId = null

try {
  const run = await db.from('discovery_runs').insert({ run_type: 'osm', status: 'running', stats: {} }).select('id').single()
  if (run.error) throw new Error(run.error.message)
  runId = run.data.id

  for (const [index, city] of cities.entries()) {
    if (index > 0) await sleep(3_000)
    try {
      const parsed = parseOverpass(await fetchOverpass(city), city, today)
      // parseOverpass 는 음식점도 함께 파싱하므로 이 수집에서는 관광·쇼핑만 저장한다.
      const places = parsed.places.filter(place => place.kind === 'sight' || place.kind === 'shopping')
      const rows = places.map(place => ({
        place_key: place.placeKey,
        city: place.city,
        kind: place.kind,
        name_ko: place.nameKo,
        name_ja: place.nameJa,
        area: place.area,
        tag: place.tag,
        intro: place.intro,
        lat: place.lat,
        lng: place.lng,
        cuisine: place.cuisine,
        price_range: place.priceRange,
        website: place.website,
        wiki: place.wiki,
        source_label: place.sourceLabel,
        source_url: place.sourceUrl,
        source_license: place.sourceLicense,
        source_checked_at: place.sourceCheckedAt,
        osm_type: place.osmType,
        osm_id: place.osmId,
        active: true,
        last_seen_at: new Date().toISOString(),
      }))
      for (const batch of chunks(rows, 100)) {
        const result = await db.from('discovery_places').upsert(batch, { onConflict: 'place_key' })
        if (result.error) throw new Error(`places: ${result.error.message}`)
      }
      const keys = rows.map(row => ({ spot_key: row.place_key }))
      for (const batch of chunks(keys, 200)) {
        const result = await db.from('curated_spot_keys').upsert(batch, { onConflict: 'spot_key', ignoreDuplicates: true })
        if (result.error) throw new Error(`curated keys: ${result.error.message}`)
      }
      const stats = { ...parsed.stats, deduped: places.length, saved: rows.length }
      byCity[city.id] = stats
      for (const metric of ['candidates', 'named', 'withCoords', 'merged']) totals[metric] += stats[metric]
      totals.deduped += places.length
      totals.saved += rows.length
      console.log(`${city.id}: ${JSON.stringify(stats)}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      errors.push(message)
      byCity[city.id] = { error: message }
      console.error(message)
    }
  }

  const status = errors.length === 0 ? 'ok' : errors.length === cities.length ? 'failed' : 'partial'
  await db.from('discovery_runs').update({
    status,
    finished_at: new Date().toISOString(),
    stats: { totals, byCity },
    errors,
  }).eq('id', runId)
  console.log(JSON.stringify({ ok: status !== 'failed', status, totals, byCity, errors }, null, 2))
  if (status === 'failed') process.exit(1)
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  if (runId) await db.from('discovery_runs').update({ status: 'failed', finished_at: new Date().toISOString(), stats: { totals, byCity }, errors: [message] }).eq('id', runId)
  console.error(JSON.stringify({ ok: false, error: message }, null, 2))
  process.exit(1)
}
