/**
 * scripts/derive-discovery.mjs — 저장된 후보에서 공개 데이터 근거를 다시 계산한다.
 *
 * Overpass 를 다시 부르지 않고 도시별 향토 음식 규칙·가격대 규칙을 적용한다.
 * replace_discovery_open_evidence() 가 한 트랜잭션으로 기존 open 근거를 지우고 새로 넣는다.
 *
 * 실행:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:derive
 */
import { createClient } from '@supabase/supabase-js'
import { canonicalCuisine, DISCOVERY_CITIES, localCuisinesFor } from '../src/discoveryOsm.ts'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다.')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const today = new Date().toISOString().slice(0, 10)

async function allPlaces() {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const result = await db.from('discovery_places')
      .select('place_key,city,cuisine,price_range,osm_type,osm_id')
      .eq('active', true)
      .order('place_key')
      .range(from, from + 999)
    if (result.error) throw new Error(result.error.message)
    rows.push(...(result.data ?? []))
    if ((result.data ?? []).length < 1000) return rows
  }
}

try {
  const run = await db.from('discovery_runs').insert({ run_type: 'curation', status: 'running', stats: { mode: 'derive' } }).select('id').single()
  if (run.error) throw new Error(run.error.message)

  const places = await allPlaces()
  const summary = {}
  for (const city of DISCOVERY_CITIES) {
    const local = localCuisinesFor(city.id)
    const rows = []
    for (const place of places.filter(p => p.city === city.id)) {
      if (!place.osm_type || !place.osm_id) continue
      const sourceUrl = `https://www.openstreetmap.org/${place.osm_type}/${place.osm_id}`
      const cuisine = canonicalCuisine(place.cuisine)
      if (cuisine && local.has(cuisine)) {
        rows.push({
          place_key: place.place_key, category: 'table', source_label: 'OpenStreetMap 음식 종류',
          source_url: sourceUrl, publisher: 'OpenStreetMap', source_kind: 'open', published_at: null, checked_at: today,
          claim: `OSM cuisine=${cuisine}`,
        })
      }
      if (place.price_range === 'cheap') {
        rows.push({
          place_key: place.place_key, category: 'budget', source_label: 'OpenStreetMap 가격대',
          source_url: sourceUrl, publisher: 'OpenStreetMap', source_kind: 'open', published_at: null, checked_at: today,
          claim: 'OSM price_range=cheap',
        })
      }
    }
    const replaced = await db.rpc('replace_discovery_open_evidence', { p_city: city.id, p_rows: rows })
    if (replaced.error) throw new Error(`${city.id}: ${replaced.error.message}`)
    summary[city.id] = { places: places.filter(p => p.city === city.id).length, evidence: rows.length }
    console.log(`${city.id}: ${JSON.stringify(summary[city.id])}`)
  }

  await db.from('discovery_runs').update({
    status: 'ok', finished_at: new Date().toISOString(), stats: { mode: 'derive', cities: summary }, errors: [],
  }).eq('id', run.data.id)
  console.log(JSON.stringify({ ok: true, cities: summary }, null, 2))
} catch (error) {
  console.error(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }, null, 2))
  process.exit(1)
}
