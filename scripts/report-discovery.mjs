/**
 * scripts/report-discovery.mjs — 수집 결과·카테고리·중복 노출·최신성 리포트
 *
 * DB 를 읽어 실제 화면과 같은 buildDiscoveryFeed() 로 계산한다. API 호출은 하지 않는다.
 * PostgREST 기본 1,000행 상한을 피하려고 근거가 있는 place_key 만 골라 장소를 읽는다.
 * 실행: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:report
 */
import { createClient } from '@supabase/supabase-js'
import { buildDiscoveryFeed } from '../src/discoveryBuild.ts'
import { DISCOVERY_CITIES } from '../src/discoveryOsm.ts'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const today = new Date().toISOString().slice(0, 10)
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const report = { generatedAt: new Date().toISOString(), cities: {}, totals: { places: 0, evidence: 0 } }

// PostgREST 는 한 응답을 1,000행으로 자른다. 근거 전체를 Range 로 끝까지 읽는다.
const allEvidence = []
for (let from = 0; ; from += 1000) {
  const page = await db.from('discovery_evidence').select('*').order('id', { ascending: true }).range(from, from + 999)
  if (page.error) throw new Error(page.error.message)
  allEvidence.push(...(page.data ?? []))
  if ((page.data ?? []).length < 1000) break
}
const runResult = await db.from('discovery_runs').select('run_type,status,finished_at,stats,errors').order('started_at', { ascending: false }).limit(1).maybeSingle()
if (runResult.error) throw new Error(runResult.error.message)
const keys = [...new Set(allEvidence.map(row => row.place_key))]
const places = []
for (const batch of chunks(keys, 200)) {
  const result = await db.from('discovery_places').select('*').in('place_key', batch)
  if (result.error) throw new Error(result.error.message)
  places.push(...(result.data ?? []))
}
report.totals.evidence = allEvidence.length
report.lastRun = runResult.data ?? null

for (const city of DISCOVERY_CITIES) {
  const countResult = await db.from('discovery_places').select('*', { count: 'exact', head: true }).eq('city', city.id).eq('active', true)
  if (countResult.error) throw new Error(countResult.error.message)
  const catalog = countResult.count ?? 0
  report.totals.places += catalog
  const cityPlaces = places.filter(place => place.city === city.id)
  const cityKeys = new Set(cityPlaces.map(place => place.place_key))
  const cityEvidence = allEvidence.filter(row => cityKeys.has(row.place_key))
  const started = performance.now()
  const feed = buildDiscoveryFeed({ city: city.id, cityName: city.name, places: cityPlaces, evidence: cityEvidence, today, limit: 300 })
  const buildMs = Number((performance.now() - started).toFixed(2))
  const previewKeys = feed.sections.flatMap(section => section.previewKeys)
  const uniquePreview = new Set(previewKeys).size
  const oldestCheck = cityEvidence.map(row => row.checked_at).sort()[0] ?? null
  const fresh = cityEvidence.filter(row => {
    const days = (Date.parse(today) - Date.parse(row.checked_at)) / 864e5
    return Number.isFinite(days) && days <= 180
  }).length
  report.cities[city.id] = {
    catalog,
    recommended: feed.catalogCount,
    evidence: cityEvidence.length,
    categories: Object.fromEntries(feed.sections.map(section => [section.category, section.total])),
    preview: previewKeys.length,
    previewUnique: uniquePreview,
    previewDuplicateRate: previewKeys.length ? Number((1 - uniquePreview / previewKeys.length).toFixed(3)) : 0,
    verifiedWithin180Days: cityEvidence.length ? Number((fresh / cityEvidence.length).toFixed(3)) : 0,
    oldestEvidenceCheck: oldestCheck,
    buildMs,
    payloadBytes: Buffer.byteLength(JSON.stringify(feed)),
    initialPayloadBytes: Buffer.byteLength(JSON.stringify(buildDiscoveryFeed({
      city: city.id, cityName: city.name, places: cityPlaces, evidence: cityEvidence, today,
      limit: 12, pageSize: 12, pageSizes: { table: 40 },
    }))),
    sections: feed.sections.map(section => ({
      category: section.category, total: section.total, items: section.items.length, preview: section.previewKeys.length,
    })),
  }
}

console.log(JSON.stringify(report, null, 2))
