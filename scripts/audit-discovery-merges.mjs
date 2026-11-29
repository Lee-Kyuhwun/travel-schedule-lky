/**
 * scripts/audit-discovery-merges.mjs — Overpass 병합 결정 감사 보고서
 *
 * 읽기 전용: DB에 쓰지 않는다. 저장된 payload(JSON) 또는 타일 fetch 결과를
 * parseOverpass(diagnostics)로 분석해 병합/미병합 근거를 JSON 보고서로 남긴다.
 *
 * 사용:
 *   node --experimental-strip-types scripts/audit-discovery-merges.mjs --city osaka --payload data/osaka.json
 *   node --experimental-strip-types scripts/audit-discovery-merges.mjs --city osaka --fetch --max-tiles 1
 *   OVERPASS_ENDPOINTS=... node --experimental-strip-types scripts/audit-discovery-merges.mjs --city osaka --fetch
 */
import fs from 'node:fs'
import path from 'node:path'
import {
  DISCOVERY_CITIES,
  classifyMergeAudit,
  decideOverpassRetry,
  parseOverpass,
  parseOverpassEndpoints,
  parseRetryAfterMs,
  splitCityBbox,
  splitOverpassQuery,
} from '../src/discoveryOsm.ts'

const args = process.argv.slice(2)
const getArg = (name, fallback = null) => {
  const idx = args.indexOf(name)
  if (idx === -1) return fallback
  return args[idx + 1] ?? fallback
}
const has = name => args.includes(name)
const cityId = getArg('--city', process.env.DISCOVERY_CITY || 'osaka')
const city = DISCOVERY_CITIES.find(c => c.id === cityId)
if (!city) {
  console.error('usage: --city osaka|kyoto|nara [--payload file.json] [--fetch] [--max-tiles N] [--out file.json]')
  process.exit(1)
}
const payloadPath = getArg('--payload')
const shouldFetch = has('--fetch') || !payloadPath
const maxTiles = Math.max(1, Number(getArg('--max-tiles', process.env.AUDIT_MAX_TILES || '9999')))
const maxSpan = Number(getArg('--max-span', process.env.DISCOVERY_TILE_MAX_SPAN || '0.04'))
const endpoints = parseOverpassEndpoints(process.env.OVERPASS_ENDPOINTS || process.env.OVERPASS_URL)
const outArg = getArg('--out')
const outPath = outArg || path.join(process.cwd(), 'data', 'reports', `discovery-merge-audit-${city.id}-${new Date().toISOString().slice(0, 10)}.json`)
fs.mkdirSync(path.dirname(outPath), { recursive: true })
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function fetchTile(tile, endpointIndex = 0) {
  const maxAttempts = 4
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const endpoint = endpoints[(endpointIndex + attempt) % endpoints.length]
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': 'application/json', 'User-Agent': 'PINLOG-discovery-audit/1.0' },
        body: new URLSearchParams({ data: splitOverpassQuery(city, tile.bbox) }),
        signal: AbortSignal.timeout(180_000),
      })
      if (res.ok) return { ok: true, endpoint, status: res.status, payload: JSON.parse(await res.text()) }
      const decision = decideOverpassRetry({ status: res.status, retryAfterMs: parseRetryAfterMs(res.headers.get('retry-after')) }, { attempt, maxAttempts, baseDelayMs: 5000, maxDelayMs: 120000 })
      if (!decision.retry) return { ok: false, endpoint, status: res.status, error: `HTTP ${res.status}`, reason: decision.reason }
      await sleep(decision.waitMs)
    } catch (error) {
      const decision = decideOverpassRetry({ error }, { attempt, maxAttempts, baseDelayMs: 5000, maxDelayMs: 120000 })
      if (!decision.retry) return { ok: false, endpoint, status: 0, error: error instanceof Error ? error.message : String(error), reason: decision.reason }
      await sleep(decision.waitMs)
    }
  }
  return { ok: false, endpoint: endpoints[endpointIndex % endpoints.length], status: 0, error: 'max attempts', reason: 'max_attempts' }
}

let payload
const source = { city: city.id, payloadPath: payloadPath ?? null, fetched: false, tiles: 0, tilesOk: 0, tilesFailed: 0, endpoints }
if (payloadPath) {
  payload = JSON.parse(fs.readFileSync(path.resolve(payloadPath), 'utf8'))
} else if (shouldFetch) {
  source.fetched = true
  const tiles = splitCityBbox(city, { maxSpanDeg: maxSpan }).slice(0, maxTiles)
  source.tiles = tiles.length
  const elements = []
  const seen = new Set()
  let cursor = 0
  for (let i = 0; i < tiles.length; i++) {
    if (i > 0) await sleep(1500)
    const result = await fetchTile(tiles[i], cursor++)
    if (!result.ok) { source.tilesFailed++; console.error(`[audit] tile failed: ${tiles[i].id} ${result.error}`); continue }
    source.tilesOk++
    for (const element of result.payload?.elements ?? []) {
      const key = element && typeof element === 'object' && typeof element.id === 'number' ? `${element.type}/${element.id}` : null
      if (key && seen.has(key)) continue
      if (key) seen.add(key)
      elements.push(element)
    }
  }
  payload = { elements }
} else {
  console.error('payload 또는 --fetch가 필요합니다.')
  process.exit(1)
}

const parsed = parseOverpass(payload, city, new Date().toISOString().slice(0, 10), { diagnostics: true })
const merged = (parsed.diagnostics?.merged ?? []).map(row => {
  const audit = classifyMergeAudit({
    nameA: row.keptName, nameB: row.droppedName,
    latA: 0, lngA: 0, latB: 0, lngB: 0, // distanceM은 parseOverpass가 계산함; audit은 좌표 대신 reason 설명에 사용
  })
  return { ...row, audit: { verdict: audit.verdict, reason: audit.reason, signals: audit.signals } }
})
// classifyMergeAudit은 좌표를 받으므로 거리 기반 판정이 정확하려면 좌표가 필요하다.
// parseOverpass diagnostics에는 distanceM만 있으므로, 여기서는 거리/이름/근거를 사용해 보수적으로 재분류한다.
for (const row of merged) {
  const hasConflict = row.evidence.some(e => e.includes('conflict') && !e.includes('no_conflict'))
  const sameAddr = row.evidence.includes('same_housenumber_and_street') || row.evidence.includes('same_address')
  const sameContact = row.evidence.includes('same_website') || row.evidence.includes('same_phone')
  const veryClose = row.evidence.includes('very_close_same_name_no_conflict')
  if (hasConflict) row.audit = { verdict: 'suspect', reason: '병합 근거에 충돌 신호가 포함됨', signals: row.evidence }
  else if (sameAddr || sameContact) row.audit = { verdict: 'safe', reason: '같은 이름 + 주소/연락처 근거 + 가까운 거리', signals: row.evidence }
  else if (veryClose && row.distanceM <= 10) row.audit = { verdict: 'safe', reason: '같은 이름 + 10m 이내 + 충돌 신호 없음', signals: row.evidence }
  else row.audit = { verdict: 'suspect', reason: '공유 주소/연락처 근거가 부족함', signals: row.evidence }
}

const suspectMerges = merged.filter(row => row.audit.verdict === 'suspect')
const report = {
  ok: true,
  generatedAt: new Date().toISOString(),
  source,
  stats: parsed.stats,
  mergeCount: merged.length,
  suspectMergeCount: suspectMerges.length,
  suspectMergeRate: merged.length ? suspectMerges.length / merged.length : 0,
  skippedCount: parsed.diagnostics?.skipped.length ?? 0,
  merged,
  skipped: parsed.diagnostics?.skipped ?? [],
}
fs.writeFileSync(outPath, JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: true, outPath, mergeCount: report.mergeCount, suspectMergeCount: report.suspectMergeCount, suspectMergeRate: report.suspectMergeRate, skippedCount: report.skippedCount, stats: parsed.stats }, null, 2))
