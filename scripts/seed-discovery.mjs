/**
 * scripts/seed-discovery.mjs — 검토한 정적 편집 데이터를 발견 파이프라인 DB 에 넣는다.
 *
 * 왜 필요한가: 기존 src/curation.ts 는 화면 폴백이자 검증된 편집 데이터다. DB 수집분과 같은
 * 카테고리 점수·중복 완화 규칙을 적용하려면 같은 테이블에 한 번 넣어야 한다.
 * 안전장치: SERVICE ROLE 키가 있을 때만 실행한다. 앱 번들에는 이 키를 넣지 않는다.
 *
 * 실행:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:seed
 */
import { createClient } from '@supabase/supabase-js'
import { CURATION_CHECKED_AT, EDITORIAL_SECTIONS, SPOTS } from '../src/curation.ts'
import { DISCOVERY_EVIDENCE } from '../src/discoveryEvidence.ts'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다. service role 키는 서버/CI 에서만 쓰세요.')
  process.exit(1)
}
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size))
const tableKeys = new Set(EDITORIAL_SECTIONS.filter(section => section.id.endsWith('-table')).flatMap(section => section.keys))

/** 정적 장소 → discovery_places 행 */
const places = SPOTS.map(spot => {
  const evidence = DISCOVERY_EVIDENCE[spot.key]
  return {
    place_key: spot.key,
    city: spot.city,
    kind: spot.kind,
    name_ko: spot.ko,
    name_ja: spot.ja,
    area: spot.area,
    tag: spot.tag,
    intro: spot.intro,
    lat: spot.lat,
    lng: spot.lng,
    cuisine: null,
    website: spot.source.url.startsWith('https://') && spot.source.label.includes('공식') ? spot.source.url : null,
    source_label: spot.source.label,
    source_url: spot.source.url,
    source_license: 'PINLOG 편집',
    source_checked_at: evidence?.checkedAt || CURATION_CHECKED_AT,
    active: true,
  }
})

const evidence = []
const seen = new Set()
const add = (spot, category, source, claim) => {
  if (!source?.url?.startsWith('https://')) return
  const id = `${spot.key}|${category}|${source.url}`
  if (seen.has(id)) return
  seen.add(id)
  const data = DISCOVERY_EVIDENCE[spot.key]
  evidence.push({
    place_key: spot.key,
    category,
    source_label: source.label || source.publisher || '출처',
    source_url: source.url,
    publisher: source.publisher || source.label || '출처',
    source_kind: source.kind || 'editorial',
    published_at: source.publishedAt || null,
    checked_at: data?.checkedAt || CURATION_CHECKED_AT,
    claim: claim || null,
  })
}

for (const spot of SPOTS) {
  const data = DISCOVERY_EVIDENCE[spot.key]
  const sources = data?.sources ?? []
  // 현지 매체·관광 가이드. 대기 안내도 현지 매체의 소개라 현지인 탭에 함께 둔다.
  for (const source of sources.filter(s => s.topic === 'local' || s.topic === 'queue')) add(spot, 'local', source)
  for (const source of sources.filter(s => s.topic === 'korean')) add(spot, 'korean', source)
  for (const source of sources.filter(s => s.topic === 'queue')) add(spot, 'queue', source)
  for (const source of sources.filter(s => s.kind === 'award')) add(spot, 'award', source)
  for (const source of sources.filter(s => s.kind === 'social')) add(spot, 'sns', source)
  if (data?.price) {
    const official = sources.find(s => s.kind === 'official')
    if (official) add(spot, 'budget', official, data.price)
  }
  if (tableKeys.has(spot.key)) {
    add(spot, 'table', spot.source, `향토 음식: ${spot.tag}`)
  }
  if (spot.openedAt) {
    const opening = sources.find(s => s.topic === 'opening')
    if (opening) add(spot, 'new', opening, `${spot.openedAt} 오픈`)
  }
}

let runId = null
try {
  const run = await db.from('discovery_runs').insert({ run_type: 'seed', status: 'running', stats: {} }).select('id').single()
  if (run.error) throw new Error(run.error.message)
  runId = run.data.id

  for (const batch of chunks(places, 100)) {
    const result = await db.from('discovery_places').upsert(batch, { onConflict: 'place_key' })
    if (result.error) throw new Error(`places: ${result.error.message}`)
  }
  for (const batch of chunks(evidence, 100)) {
    const result = await db.from('discovery_evidence').upsert(batch, { onConflict: 'place_key,category,source_url' })
    if (result.error) throw new Error(`evidence: ${result.error.message}`)
  }
  // 카드 첫 클릭에서 찾은 Google place_id 를 기존 RPC 로 저장할 수 있게 key 화이트리스트를 맞춘다.
  const keys = [...new Set([...SPOTS.map(spot => spot.key), ...places.map(place => place.place_key)])].map(spot_key => ({ spot_key }))
  for (const batch of chunks(keys, 200)) {
    const result = await db.from('curated_spot_keys').upsert(batch, { onConflict: 'spot_key', ignoreDuplicates: true })
    if (result.error) throw new Error(`curated keys: ${result.error.message}`)
  }

  const stats = { places: places.length, evidence: evidence.length, keys: keys.length }
  await db.from('discovery_runs').update({ status: 'ok', finished_at: new Date().toISOString(), stats, errors: [] }).eq('id', runId)
  console.log(JSON.stringify({ ok: true, ...stats }, null, 2))
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  if (runId) await db.from('discovery_runs').update({ status: 'failed', finished_at: new Date().toISOString(), errors: [message] }).eq('id', runId)
  console.error(JSON.stringify({ ok: false, error: message }, null, 2))
  process.exit(1)
}
