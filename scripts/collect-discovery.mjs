/**
 * scripts/collect-discovery.mjs — OpenStreetMap(Overpass)에서 맛집 후보를 수집한다.
 *
 * 흐름: 도시 bbox 타일 분할 → 타일 순차 요청(백오프/Retry-After/대체 공식 엔드포인트)
 *       → 타일 체크포인트 → 성공 타일 payload 병합 → parseOverpass(강한 근거 중복 병합)
 *       → discovery_places upsert → 향토 음식/가격대 근거 upsert → 수집 로그 기록.
 *
 * 정책: OSM 은 ODbL 1.0 이라 저장·표시가 허용된다. 출처·라이선스를 행마다 남긴다.
 *       Google/Hot Pepper 는 각각 저장 제한이 있어 이 수집에 넣지 않는다.
 *       Overpass 공개 인스턴스에 부담을 주지 않도록 타일은 순차 요청하고, 제한을 우회하지 않는다.
 *
 * 실행:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:collect
 *   DISCOVERY_CITY=osaka npm run discovery:collect
 *   DISCOVERY_RESUME=1 npm run discovery:collect   # 실패/미완료 타일만 재요청
 *   OVERPASS_ENDPOINTS=https://overpass-api.de/api/interpreter,https://overpass.kumi.systems/api/interpreter
 */
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import {
  DISCOVERY_CITIES,
  decideOverpassRetry,
  localCuisinesFor,
  parseOverpass,
  parseOverpassEndpoints,
  parseRetryAfterMs,
  splitCityBbox,
  splitOverpassQuery,
} from '../src/discoveryOsm.ts'
import { checkServiceKey } from './lib/supabaseKey.mjs'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다. service role 키는 서버/CI 에서만 쓰세요.')
  process.exit(1)
}

const endpoints = parseOverpassEndpoints(process.env.OVERPASS_ENDPOINTS || process.env.OVERPASS_URL)
const onlyCity = process.env.DISCOVERY_CITY?.trim()
const cities = onlyCity ? DISCOVERY_CITIES.filter(city => city.id === onlyCity) : DISCOVERY_CITIES
if (!cities.length) {
  console.error('DISCOVERY_CITY 는 osaka·kyoto·nara 중 하나여야 합니다.')
  process.exit(1)
}
const resume = process.env.DISCOVERY_RESUME === '1' || process.env.DISCOVERY_RESUME === 'true'
const maxAttempts = Math.max(1, Number(process.env.OVERPASS_MAX_ATTEMPTS || '4'))
const baseDelayMs = Math.max(500, Number(process.env.OVERPASS_BASE_DELAY_MS || '5000'))
const maxDelayMs = Math.max(baseDelayMs, Number(process.env.OVERPASS_MAX_DELAY_MS || '120000'))
const tileMaxSpan = Number(process.env.DISCOVERY_TILE_MAX_SPAN || '0.04')

checkServiceKey(url, key)
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const today = new Date().toISOString().slice(0, 10)
const checkpointDir = path.join(process.cwd(), 'data', 'checkpoints')
fs.mkdirSync(checkpointDir, { recursive: true })

function checkpointPath(cityId) {
  return path.join(checkpointDir, `discovery-${cityId}.json`)
}

function loadCheckpoint(cityId) {
  const file = checkpointPath(cityId)
  if (!fs.existsSync(file)) return null
  try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return null }
}

function saveCheckpoint(cityId, data) {
  const file = checkpointPath(cityId)
  const tmp = file + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
  fs.renameSync(tmp, file)
}

async function fetchTile(city, tile, endpointIndex = 0) {
  let lastError = ''
  let lastStatus = 0
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const endpoint = endpoints[(endpointIndex + attempt) % endpoints.length]
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'PINLOG-discovery/1.0 (portfolio; weekly OSM restaurant catalog)',
        },
        body: new URLSearchParams({ data: splitOverpassQuery(city, tile.bbox) }),
        signal: AbortSignal.timeout(180_000),
      })
      lastStatus = res.status
      if (res.ok) {
        const text = await res.text()
        const payload = JSON.parse(text)
        return {
          ok: true,
          endpoint,
          status: res.status,
          attempts: attempt + 1,
          elements: Array.isArray(payload?.elements) ? payload.elements.length : 0,
          payload,
        }
      }
      lastError = `HTTP ${res.status}`
      const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'))
      const decision = decideOverpassRetry({ status: res.status, retryAfterMs }, { attempt, maxAttempts, baseDelayMs, maxDelayMs })
      if (!decision.retry) return { ok: false, endpoint, status: res.status, attempts: attempt + 1, error: lastError, reason: decision.reason }
      console.warn(`[discovery] ${city.id} ${tile.id} ${lastError} -> retry in ${decision.waitMs}ms (${decision.reason}, endpoint=${endpoint})`)
      await sleep(decision.waitMs)
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error)
      const decision = decideOverpassRetry({ error }, { attempt, maxAttempts, baseDelayMs, maxDelayMs })
      if (!decision.retry) return { ok: false, endpoint: endpoints[(endpointIndex + attempt) % endpoints.length], status: lastStatus, attempts: attempt + 1, error: lastError, reason: decision.reason }
      console.warn(`[discovery] ${city.id} ${tile.id} ${lastError} -> retry in ${decision.waitMs}ms (${decision.reason})`)
      await sleep(decision.waitMs)
    }
  }
  return { ok: false, endpoint: endpoints[endpointIndex % endpoints.length], status: lastStatus, attempts: maxAttempts, error: lastError || 'unknown error', reason: 'max_attempts' }
}

function mergeTileElements(tilePayloads) {
  // 타일 경계에 걸친 동일 OSM 객체는 여러 타일 응답에 중복될 수 있다.
  // placeKey dedup을 한 번 더 해서 parseOverpass 입력 크기와 중복 병합 노이즈를 줄인다.
  const seen = new Set()
  const merged = []
  for (const payload of tilePayloads) {
    const elements = Array.isArray(payload?.elements) ? payload.elements : []
    for (const element of elements) {
      if (!element || typeof element !== 'object') continue
      const type = element.type
      const id = element.id
      if ((type !== 'node' && type !== 'way' && type !== 'relation') || typeof id !== 'number') {
        merged.push(element)
        continue
      }
      const key = `${type}/${id}`
      if (seen.has(key)) continue
      seen.add(key)
      merged.push(element)
    }
  }
  return { elements: merged }
}

const totals = { candidates: 0, named: 0, withCoords: 0, merged: 0, deduped: 0, saved: 0, evidence: 0, tiles: 0, tilesOk: 0, tilesFailed: 0 }
const byCity = {}
const errors = []
let runId = null

try {
  const run = await db.from('discovery_runs').insert({ run_type: 'osm', status: 'running', stats: { resume, endpoints } }).select('id').single()
  if (run.error) throw new Error(run.error.message)
  runId = run.data.id

  for (const [index, city] of cities.entries()) {
    if (index > 0) await sleep(3_000)
    const tiles = splitCityBbox(city, { maxSpanDeg: tileMaxSpan })
    const cpFile = checkpointPath(city.id)
    const prev = resume ? loadCheckpoint(city.id) : null
    const checkpoint = prev && prev.city === city.id && prev.tileMaxSpan === tileMaxSpan
      ? prev
      : { city: city.id, tileMaxSpan, updatedAt: new Date().toISOString(), tiles: {} }
    checkpoint.endpoint = endpoints[0]
    checkpoint.updatedAt = new Date().toISOString()
    checkpoint.totalTiles = tiles.length
    saveCheckpoint(city.id, checkpoint)

    const cityErrors = []
    let endpointCursor = 0
    for (let i = 0; i < tiles.length; i++) {
      const tile = tiles[i]
      const existing = checkpoint.tiles[tile.id]
      if (resume && existing?.status === 'ok' && Array.isArray(existing.elements)) {
        continue
      }
      if (i > 0) await sleep(1500) // 공개 Overpass 큐 보호: 타일 요청은 순차 + 짧은 간격
      const result = await fetchTile(city, tile, endpointCursor)
      endpointCursor = (endpointCursor + 1) % endpoints.length
      if (result.ok) {
        checkpoint.tiles[tile.id] = {
          status: 'ok',
          bbox: tile.bbox,
          endpoint: result.endpoint,
          httpStatus: result.status,
          attempts: result.attempts,
          elements: result.payload.elements ?? [],
          elementCount: result.elements,
          fetchedAt: new Date().toISOString(),
        }
      } else {
        checkpoint.tiles[tile.id] = {
          status: 'failed',
          bbox: tile.bbox,
          endpoint: result.endpoint,
          httpStatus: result.status,
          attempts: result.attempts,
          error: result.error,
          reason: result.reason,
          failedAt: new Date().toISOString(),
        }
        cityErrors.push(`${city.id}/${tile.id}: ${result.error} (${result.reason})`)
      }
      checkpoint.updatedAt = new Date().toISOString()
      saveCheckpoint(city.id, checkpoint)
    }

    const okTiles = tiles.filter(tile => checkpoint.tiles[tile.id]?.status === 'ok')
    const failedTiles = tiles.filter(tile => checkpoint.tiles[tile.id]?.status !== 'ok')
    totals.tiles += tiles.length
    totals.tilesOk += okTiles.length
    totals.tilesFailed += failedTiles.length

    if (okTiles.length === 0) {
      const message = `${city.id}: 성공한 타일이 없어 기존 데이터를 유지합니다.`
      errors.push(message, ...cityErrors)
      byCity[city.id] = { error: message, tiles: tiles.length, tilesOk: 0, tilesFailed: failedTiles.length, checkpoint: cpFile }
      console.error(message)
      continue
    }

    try {
      const payload = mergeTileElements(okTiles.map(tile => ({ elements: checkpoint.tiles[tile.id].elements })))
      const parsed = parseOverpass(payload, city, today)
      const rows = parsed.places.map(place => ({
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

      const evidence = []
      for (const place of parsed.places) {
        if (place.cuisine && localCuisinesFor(city.id).has(place.cuisine)) {
          evidence.push({
            place_key: place.placeKey,
            category: 'table',
            source_label: 'OpenStreetMap',
            source_url: place.sourceUrl,
            publisher: 'OpenStreetMap',
            source_kind: 'open',
            published_at: null,
            checked_at: place.sourceCheckedAt,
            claim: `OSM cuisine=${place.cuisine}`,
          })
        }
        if (place.priceRange === 'cheap') {
          evidence.push({
            place_key: place.placeKey,
            category: 'budget',
            source_label: 'OpenStreetMap 가격대',
            source_url: place.sourceUrl,
            publisher: 'OpenStreetMap',
            source_kind: 'open',
            published_at: null,
            checked_at: place.sourceCheckedAt,
            claim: 'OSM price_range=cheap',
          })
        }
      }
      for (const batch of chunks(evidence, 100)) {
        const result = await db.from('discovery_evidence').upsert(batch, { onConflict: 'place_key,category,source_url' })
        if (result.error) throw new Error(`evidence: ${result.error.message}`)
      }

      // 성공 타일만 반영했으므로 기존 행을 삭제/비활성화하지 않는다. 부분 실패는 상태로만 남긴다.
      const stats = {
        ...parsed.stats,
        saved: rows.length,
        evidence: evidence.length,
        tiles: tiles.length,
        tilesOk: okTiles.length,
        tilesFailed: failedTiles.length,
        checkpoint: cpFile,
      }
      byCity[city.id] = stats
      for (const metric of ['candidates', 'named', 'withCoords', 'merged', 'deduped']) totals[metric] += stats[metric]
      totals.saved += rows.length
      totals.evidence += evidence.length
      if (cityErrors.length) errors.push(...cityErrors)
      console.log(`${city.id}: ${JSON.stringify(stats)}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      errors.push(`${city.id}: ${message}`, ...cityErrors)
      byCity[city.id] = { error: message, tiles: tiles.length, tilesOk: okTiles.length, tilesFailed: failedTiles.length, checkpoint: cpFile }
      console.error(`${city.id}: ${message}`)
    }
  }

  const status = errors.length === 0 ? 'ok' : Object.values(byCity).some(v => v?.saved > 0) ? 'partial' : 'failed'
  await db.from('discovery_runs').update({
    status,
    finished_at: new Date().toISOString(),
    stats: { totals, byCity, endpoints, resume },
    errors,
  }).eq('id', runId)
  console.log(JSON.stringify({ ok: status !== 'failed', status, totals, byCity, errors }, null, 2))
  if (status === 'failed') process.exit(1)
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  if (runId) await db.from('discovery_runs').update({ status: 'failed', finished_at: new Date().toISOString(), stats: { totals, byCity, endpoints, resume }, errors: [message, ...errors] }).eq('id', runId)
  console.error(JSON.stringify({ ok: false, error: message }, null, 2))
  process.exit(1)
}
