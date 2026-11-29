/**
 * @file eval-discovery.mjs — 발견 추천 파이프라인의 재현 가능한 오프라인 평가
 *
 * 실행: node --experimental-strip-types scripts/eval-discovery.mjs
 * 읽기 전용: 골드셋(data/eval/gold-set.json) + 로컬 Supabase REST. DB 쓰기·외부 API 호출 없음.
 * 결과: wiki/artifacts/recommendation-eval/report.json · report.md 를 덮어쓴다.
 *
 * 원칙:
 *  - 평가일은 고정 EVAL_TODAY(기본 2026-11-29)를 쓰므로 실행 시각이 결과를 바꾸지 않는다.
 *  - tune 과 holdout 는 place_key 단위로 분리되어 있다. 파라미터 선택은 tune 만 사용하고,
 *    holdout 는 같은 설정을 한 번 적용해 관찰값으로만 보고한다( tune 결과를 holdout 로 쓰지 않는다 ).
 *  - 계산할 수 없는 지표는 숫자를 만들지 않고 'unavailable' 과 이유를 남긴다.
 *  - Java 대응: 골드 라벨을 기대값으로 두고 순수 함수 출력과 비교하는 배치 평가기.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildDiscoveryFeed, mmrPreview, DISCOVERY_CATEGORIES } from '../src/discoveryBuild.ts'
import { buildSnsTrendFeed } from '../src/discoverySocial.ts'
import { DISCOVERY_CITIES, normalizeOsmName } from '../src/discoveryOsm.ts'
import { distance } from '../src/logic.ts'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const TODAY = process.env.EVAL_TODAY || '2026-11-29' // 고정 평가일(재현성). env 로만 바꾼다.
const FEED_LIMIT = 300
const SNS_LIMIT = 60
const KS = [3, 5, 10]
const CATS = DISCOVERY_CATEGORIES.map(meta => meta.id) // 현재 구현은 9개 탭(sns/trending/new 포함)
const ALL_CATS = CATS
const UNAVAILABLE = reason => ({ value: 'unavailable', reason })
const round = (n, digits = 4) => Number(n.toFixed(digits))
const byString = key => (a, b) => String(a[key]).localeCompare(String(b[key]))
const unique = list => [...new Set(list)]

/**
 * node --env-file=.env.local 과 같은 효과를 수동으로 적용한다(실행 명령은 고정되어 있어 플래그를 쓰지 않는다).
 * 이미 설정된 프로세스 환경변수를 덮어쓰지 않고, 키 값은 어디에도 출력하지 않는다.
 */
function loadEnvLocal() {
  const path = `${ROOT}/.env.local`
  if (!existsSync(path)) return false
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const text = line.trim()
    if (!text || text.startsWith('#')) continue
    const at = text.indexOf('=')
    if (at < 1) continue
    const name = text.slice(0, at).trim()
    if (process.env[name] !== undefined) continue
    process.env[name] = text.slice(at + 1).trim().replace(/^["']|["']$/g, '')
  }
  return true
}
const hadServiceKeyBeforeEnvFile = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
const usedEnvFile = loadEnvLocal()

/** .env.local 에 service role 키가 없을 수 있어 로컬 Supabase CLI 상태에서만 읽는다(값은 출력하지 않음). */
function localSupabaseEnv() {
  const text = execFileSync('npx', ['--no-install', 'supabase', 'status', '-o', 'env'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], cwd: ROOT,
  })
  return Object.fromEntries(text.trim().split('\n').map(line => {
    const at = line.indexOf('=')
    return [line.slice(0, at), line.slice(at + 1).replace(/^["']|["']$/g, '')]
  }))
}

let base = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
let key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
let credentialSource = hadServiceKeyBeforeEnvFile ? 'process env' : (usedEnvFile && key ? '.env.local' : 'process env')
if (!key) {
  const cli = localSupabaseEnv()
  base ||= (cli.API_URL || '').replace(/\/$/, '')
  key = cli.SERVICE_ROLE_KEY || ''
  credentialSource = 'local supabase status -o env'
}
if (!base || !key) throw new Error('REST base URL 과 service role 키를 찾지 못했다. 키 값은 출력하지 않는다.')

async function rest(table, params, extraHeaders = {}) {
  const url = new URL(`${base}/rest/v1/${table}`)
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
  const res = await fetch(url, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...extraHeaders },
  })
  if (!res.ok) throw new Error(`${table} HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`)
  return res.json()
}

const gold = JSON.parse(readFileSync(`${ROOT}/data/eval/gold-set.json`, 'utf8'))
if (gold.schema_version !== 1) throw new Error('지원하지 않는 골드셋 스키마')
const rows = [...gold.rows].sort(byString('id'))
if (rows.some(row => row.split !== 'tune' && row.split !== 'holdout')) throw new Error('split 값이 잘못된 행이 있다')
const tuneKeys = new Set(gold.splits.tune.place_keys)
const holdoutKeys = new Set(gold.splits.holdout.place_keys)
if ([...tuneKeys].some(k => holdoutKeys.has(k))) throw new Error('tune/holdout 에 겹치는 place_key')

// PostgREST 는 한 응답을 1,000행으로 자른다. 골드 평가가 일부 근거만 보지 않도록 끝까지 읽는다.
const evidence = []
for (let from = 0; ; from += 1000) {
  const page = await rest('discovery_evidence', { select: '*', order: 'id' }, { Range: `${from}-${from + 999}` })
  evidence.push(...page)
  if (page.length < 1000) break
}
evidence.sort(byString('id'))
const evidenceKeys = unique(evidence.map(row => row.place_key).filter(Boolean)).sort()
const evidencePlaces = []
for (let i = 0; i < evidenceKeys.length; i += 150) {
  const batch = evidenceKeys.slice(i, i + 150)
  const listed = `in.(${batch.map(item => `"${item}"`).join(',')})`
  evidencePlaces.push(...await rest('discovery_places', { select: '*', place_key: listed, limit: '1000' }))
}
evidencePlaces.sort(byString('place_key'))
const placeByKey = new Map(evidencePlaces.map(place => [place.place_key, place]))

// 오병합 표본용 전체active 카탈로그(필요한 컬럼만 페이지 단위로 읽는다).
const catalog = []
for (let from = 0; ; from += 1000) {
  // Range 헤더와 limit 쿼리를 같이 쓰면 PostgREST 가 416 을 내므로 Range 만 사용한다.
  const page = await rest('discovery_places', {
    select: 'place_key,city,name_ja,name_ko,lat,lng,active,osm_type,osm_id',
    order: 'place_key',
  }, { Range: `${from}-${from + 999}`, Prefer: 'count=exact' })
  catalog.push(...page)
  if (page.length < 1000) break
}

const feeds = new Map(), snsFeeds = new Map(), primaryByCity = new Map()
for (const city of DISCOVERY_CITIES) {
  const places = evidencePlaces.filter(place => place.city === city.id)
  const cityKeys = new Set(places.map(place => place.place_key))
  const rowsForCity = evidence.filter(row => cityKeys.has(row.place_key))
  const feed = buildDiscoveryFeed({ city: city.id, cityName: city.name, places, evidence: rowsForCity, today: TODAY, limit: FEED_LIMIT })
  const sns = buildSnsTrendFeed({ city: city.id, places, evidence: rowsForCity, today: TODAY, limit: SNS_LIMIT })
  feeds.set(city.id, feed)
  snsFeeds.set(city.id, sns)

  // buildDiscoveryFeed 내부의 대표 카테고리 규칙을 피드 결과에서 다시 만든다(우선순위 내림차순).
  const primary = new Map()
  for (const meta of [...DISCOVERY_CATEGORIES].sort((a, b) => b.priority - a.priority)) {
    for (const section of feed.sections.filter(item => item.category === meta.id)) {
      for (const item of section.items) if (!primary.has(item.key)) primary.set(item.key, meta.id)
    }
  }
  primaryByCity.set(city.id, primary)
}

function categorySets(split) {
  const byKey = new Map()
  for (const row of rows.filter(item => item.split === split)) {
    const list = byKey.get(row.place_key) ?? new Set()
    list.add(row.expected_category)
    byKey.set(row.place_key, list)
  }
  return byKey
}

/** 예측: 메인 피드의 해당 섹션 + SNS NOW(sns, newcafe). 현재 구현은 두 경로가 겹쳐 있으므로 둘 다 인정한다. */
function predictions(split) {
  const keys = new Set([...categorySets(split).keys()])
  const result = new Map()
  const add = (key, category) => {
    if (!keys.has(key)) return
    const list = result.get(key) ?? new Set()
    list.add(category)
    result.set(key, list)
  }
  for (const [cityId] of feeds) {
    for (const section of feeds.get(cityId).sections) for (const item of section.items) add(item.key, section.category)
    // SNS NOW 의 모든 섹션은 최근 원본·매체 소개이므로 sns 라벨에 대응한다.
    for (const section of snsFeeds.get(cityId).sections) {
      for (const item of section.items) {
        add(item.key, 'sns')
        if (section.id === 'newcafe') add(item.key, 'new') // 오픈일이 확인된 카페만 해당
      }
    }
  }
  return result
}

function prf(tp, fp, fn) {
  const precision = tp + fp ? round(tp / (tp + fp)) : 0 // 예측 0건이면 재현율 보존을 위해 0 으로 정의
  const recall = tp + fn ? round(tp / (tp + fn)) : 0
  const f1 = precision + recall ? round(2 * precision * recall / (precision + recall)) : 0
  return { tp, fp, fn, precision, recall, f1 }
}

/**
 * 골드셋 한정 멀티라벨 분류 지표.
 * TP = 골드에 그 카테고리가 있고 예측도 그러함, FP = 골드 장소이지만 그 카테고리 라벨이 없는데 예측함,
 * FN = 골드 라벨이 있는데 예측에 없음. 골드에 없는 장소는 FP 로 세지 않는다(라벨이 없어 판정 불가).
 */
function classification(split) {
  const goldSets = categorySets(split)
  const pred = predictions(split)
  const goldKeys = [...goldSets.keys()]
  const perCategory = {}
  for (const category of ALL_CATS) {
    const positives = goldKeys.filter(k => goldSets.get(k).has(category))
    const predicted = goldKeys.filter(k => pred.get(k)?.has(category))
    const tp = predicted.filter(k => goldSets.get(k).has(category)).length
    const fp = predicted.length - tp
    const fn = positives.length - tp
    const metrics = prf(tp, fp, fn)
    perCategory[category] = positives.length
      ? { support: positives.length, predicted_count: predicted.length, ...metrics }
      : {
        support: 0, predicted_count: predicted.length, tp, fp, fn,
        precision: UNAVAILABLE('이 split 에 해당 카테고리 골드 행이 0건'),
        recall: UNAVAILABLE('이 split 에 해당 카테고리 골드 행이 0건'),
        f1: UNAVAILABLE('이 split 에 해당 카테고리 골드 행이 0건'),
      }
  }
  const supports = ALL_CATS.filter(c => perCategory[c].support > 0)
  const totals = ALL_CATS.reduce((acc, c) => ({
    tp: acc.tp + perCategory[c].tp, fp: acc.fp + perCategory[c].fp, fn: acc.fn + perCategory[c].fn,
  }), { tp: 0, fp: 0, fn: 0 })
  const micro = prf(totals.tp, totals.fp, totals.fn)
  return { perCategory, micro: { ...micro, categories_with_support: supports.length }, scope: 'gold-set-restricted' }
}

function failures(split) {
  const goldSets = categorySets(split)
  const pred = predictions(split)
  const out = []
  for (const row of rows.filter(item => item.split === split)) {
    const predicted = [...(pred.get(row.place_key) ?? [])].sort()
    const missed = !predicted.includes(row.expected_category)
    const extra = predicted.filter(c => !goldSets.get(row.place_key).has(c))
    if (missed || extra.length) out.push({
      place_key: row.place_key, expected_category: row.expected_category, predicted_categories: predicted,
      missed: missed ? row.expected_category : null, unexpected: extra,
      supporting_claim: row.supporting_claim, source_url: row.source_url,
    })
  }
  return out.sort((a, b) => a.place_key.localeCompare(b.place_key) || a.expected_category.localeCompare(b.expected_category))
}

// 카테고리별 출처 가중치: src/discoveryBuild.ts 의 카테고리 기준을 점수화한 대안(정책 판단 아님).
const SOURCE_WEIGHTS = {
  local: { official: 3, editorial: 2, social: 1, award: 0, open: 0 },
  korean: { editorial: 3, official: 2, social: 1, award: 0, open: 0 },
  queue: { official: 3, editorial: 2, social: 1, award: 0, open: 0 },
  award: { award: 3, official: 2, editorial: 1, social: 0, open: 0 },
  budget: { official: 3, editorial: 2, award: 1, social: 0, open: 0 },
  table: { open: 3, official: 2, editorial: 1, social: 0, award: 0 },
  sns: { social: 3, editorial: 2, official: 1, award: 0, open: 0 },
  trending: { social: 3, editorial: 2, official: 1, award: 0, open: 0 }, // 근거 자체는 sns 행
  new: { official: 3, editorial: 2, social: 1, award: 0, open: 0 },
}

/** 골드 라벨만으로 relevance 등급을 만든다. 정확 2, 골드에 있으면 다른 카테고리 1, 그 외 0. */
const gradeOf = (key, exact, goldKeys) => exact.has(key) ? 2 : goldKeys.has(key) ? 1 : 0
const gainOf = grade => grade === 2 ? 3 : grade === 1 ? 1 : 0 // 2^grade - 1

function rankingForItems(items, exact, goldKeys) {
  const result = {}
  const ideal = [...exact].map(k => 2).concat([...goldKeys].filter(k => !exact.has(k)).map(() => 1)).sort((a, b) => b - a)
  for (const K of KS) {
    const top = items.slice(0, K)
    const dcg = top.reduce((sum, item, index) => sum + gainOf(gradeOf(item.key, exact, goldKeys)) / Math.log2(index + 2), 0)
    const idcg = ideal.slice(0, K).reduce((sum, grade, index) => sum + gainOf(grade) / Math.log2(index + 2), 0)
    const hits = top.filter(item => exact.has(item.key)).length
    result[`k${K}`] = {
      precision_at_k: round(hits / K),
      precision_ceiling: round(Math.min(exact.size, K) / K),
      dcg: round(dcg), idcg: round(idcg),
      ndcg: idcg ? round(dcg / idcg) : UNAVAILABLE('IDCG=0'),
      evaluated_items: top.length,
    }
  }
  return { support: exact.size, ...result }
}

/** 랭킹은 실제 메인 피드 순서를 쓴다. sns/new 는 SNS NOW 까지 같은 카테고리 후보로 본다. */
function categoryItems(category, cityId) {
  const items = [...(feeds.get(cityId).sections.find(section => section.category === category)?.items ?? [])]
  if (category === 'sns' || category === 'new') {
    const seen = new Set(items.map(item => item.key))
    const sections = category === 'sns'
      ? snsFeeds.get(cityId).sections
      : snsFeeds.get(cityId).sections.filter(section => section.id === 'newcafe')
    for (const section of sections) {
      for (const item of section.items) {
        if (seen.has(item.key)) continue
        seen.add(item.key)
        items.push(item)
      }
    }
  }
  return items
}

function ranking(split) {
  const goldKeys = new Set(categorySets(split).keys())
  const out = {}
  for (const category of ALL_CATS) {
    const exact = new Set(rows.filter(row => row.split === split && row.expected_category === category).map(row => row.place_key))
    if (!exact.size) { out[category] = UNAVAILABLE('이 split 에 해당 카테고리 골드 행이 0건'); continue }
    const items = DISCOVERY_CITIES.flatMap(city => categoryItems(category, city.id))
    out[category] = rankingForItems(items, exact, goldKeys)
  }
  const active = ALL_CATS.filter(c => out[c].support !== undefined)
  const macro = {}
  for (const K of KS) {
    macro[`k${K}`] = {
      precision_at_k: round(active.reduce((sum, c) => sum + out[c][`k${K}`].precision_at_k, 0) / active.length),
      ndcg: round(active.reduce((sum, c) => sum + out[c][`k${K}`].ndcg, 0) / active.length),
      categories: active.length,
    }
  }
  return { perCategory: out, macro }
}

/** λ만 바꾼 MMR. src/discoveryBuild.ts mmrPreview 와 같은 식이며 λ=0.6 동일성은 검증한다. */
function mmrLambda(items, limit, used, lambda) {
  if (limit <= 0 || !items.length) return []
  const picked = [], source = items.filter(item => !used.has(item.key)) // 현재 구현은 이미 노출된 key 를 재사용하지 않는다
  while (picked.length < Math.min(limit, source.length)) {
    let best, bestScore = -Infinity
    for (const item of source) {
      if (picked.includes(item)) continue
      const relevance = 1 - items.indexOf(item) / Math.max(1, items.length)
      const maxSim = picked.reduce((max, other) => Math.max(max, (item.area === other.area ? 0.6 : 0) + (item.tag === other.tag ? 0.4 : 0)), 0)
      const score = lambda * relevance - (1 - lambda) * maxSim
      if (score > bestScore || (score === bestScore && best && item.key < best.key)) { best = item; bestScore = score }
    }
    if (!best) break
    picked.push(best)
  }
  return picked.map(item => item.key)
}

function checkMmrParity() {
  const problems = []
  for (const city of DISCOVERY_CITIES) {
    const feed = feeds.get(city.id), used = new Set(), primary = primaryByCity.get(city.id)
    for (const section of feed.sections) {
      const primaryItems = section.items.filter(item => primary.get(item.key) === section.category)
      const source = primaryItems.length ? primaryItems : section.items
      const mine = mmrLambda(source, 3, used, 0.6)
      const exported = mmrPreview(source, 3, used)
      if (JSON.stringify(mine) !== JSON.stringify(section.previewKeys) || JSON.stringify(exported) !== JSON.stringify(section.previewKeys)) {
        problems.push(`${city.id}/${section.category}`)
      }
      section.previewKeys.forEach(value => used.add(value))
    }
  }
  if (problems.length) throw new Error(`mmrPreview λ=0.6 재현 불일치: ${problems.join(',')}`)
  return true
}
checkMmrParity()

function mmrAblation(split) {
  const out = {}
  for (const lambda of [0.4, 0.6, 0.8]) {
    const used = new Set()
    const byKey = new Map()
    const previewKeys = []
    const previews = []
    for (const city of DISCOVERY_CITIES) {
      const feed = feeds.get(city.id), primary = primaryByCity.get(city.id)
      for (const section of feed.sections) {
        const primaryItems = section.items.filter(item => primary.get(item.key) === section.category)
        const source = primaryItems.length ? primaryItems : section.items
        const keys = mmrLambda(source, 3, used, lambda)
        keys.forEach(value => used.add(value))
        previewKeys.push(...keys)
        // NDCG 는 MMR 이 고른 순서를 써야 한다. source.filter 는 원래 순서를 유지하므로 key 순으로 재구성한다.
        const sourceByKey = new Map(source.map(item => [item.key, item]))
        previews.push({ category: section.category, keys, items: keys.map(value => sourceByKey.get(value)).filter(Boolean) })
        for (const item of source) byKey.set(item.key, item)
      }
    }
    const goldKeys = new Set(categorySets(split).keys())
    const ndcgByCategory = {}
    const ndcgValues = []
    for (const category of CATS) {
      const exact = new Set(rows.filter(row => row.split === split && row.expected_category === category).map(row => row.place_key))
      if (!exact.size) continue
      const items = previews.filter(p => p.category === category).flatMap(p => p.items)
      if (!items.length) continue
      // 미리보기는 도시별 3개라 골드 항목이 안 걸릴 수 있다. 그 경우 0점으로 계산하고 상태를 남긴다.
      const metrics = rankingForItems(items, exact, goldKeys)
      ndcgByCategory[category] = metrics.k3.ndcg
      ndcgValues.push(typeof metrics.k3.ndcg === 'number' ? metrics.k3.ndcg : 0)
    }
    out[`lambda_${lambda}`] = {
      lambda,
      preview_count: previewKeys.length,
      duplicate_exposure_rate: round(1 - unique(previewKeys).length / Math.max(1, previewKeys.length)),
      area_diversity: round(unique(previewKeys.map(k => byKey.get(k)?.area ?? '')).length / Math.max(1, previewKeys.length)),
      tag_diversity: round(unique(previewKeys.map(k => byKey.get(k)?.tag ?? '')).length / Math.max(1, previewKeys.length)),
      macro_ndcg_at_3: round(ndcgValues.reduce((a, b) => a + b, 0) / Math.max(1, ndcgValues.length)),
      ndcg_by_category: ndcgByCategory,
    }
  }
  return out
}

/** 현재 lexical 정렬(=피드 순서) vs 같은 후보에 출처 가중치만 적용한 정렬. tie-break 는 현재 순서를 유지한다. */
function rankAblation(split) {
  const goldKeys = new Set(categorySets(split).keys())
  const truncated = []
  for (const city of DISCOVERY_CITIES) {
    for (const section of feeds.get(city.id).sections) {
      if (section.total > section.items.length) truncated.push(`${city.id}/${section.category}: ${section.items.length}/${section.total}`)
    }
  }
  const modes = {}
  for (const mode of ['lexical', 'source_weighted']) {
    const perCategory = {}
    for (const category of CATS) {
      const exact = new Set(rows.filter(row => row.split === split && row.expected_category === category).map(row => row.place_key))
      if (!exact.size) continue
      const weighted = DISCOVERY_CITIES.flatMap(city => {
        const section = feeds.get(city.id).sections.find(item => item.category === category)
        if (!section) return []
        const list = section.items.map((item, index) => {
          const evidenceCategory = category === 'trending' ? 'sns' : category
          const score = evidence.filter(row => row.place_key === item.key && row.category === evidenceCategory)
            .reduce((sum, row) => sum + (SOURCE_WEIGHTS[category][row.source_kind] ?? 0), 0)
          return { key: item.key, index, city: city.id, score }
        })
        if (mode === 'source_weighted') list.sort((a, b) => b.score - a.score || a.index - b.index)
        return list
      })
      // 도시별로 자른 목록을 합치므로 도시 간 점수 비교는 하지 않는다(같은 도시 안에서만 재정렬).
      perCategory[category] = rankingForItems(weighted, exact, goldKeys)
    }
    const active = Object.keys(perCategory)
    modes[mode] = {
      perCategory,
      truncated_sections: truncated,
      macro: Object.fromEntries(KS.map(K => [`k${K}`, {
        precision_at_k: round(active.reduce((sum, c) => sum + perCategory[c][`k${K}`].precision_at_k, 0) / active.length),
        ndcg: round(active.reduce((sum, c) => sum + perCategory[c][`k${K}`].ndcg, 0) / active.length),
      }])),
    }
  }
  return modes
}

/** 메타데이터 기반 '내용 확인' 여부. 라이브 URL 재요청 없이 claim·확인일·https 만 본다. */
function evidenceItemVerified(item) {
  return (item.evidence ?? []).some(ev => {
    const claim = typeof ev.claim === 'string' && ev.claim.trim().length > 0
    const checked = typeof ev.checkedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.checkedAt) && ev.checkedAt <= TODAY
    const url = typeof ev.url === 'string' && /^https:\/\//.test(ev.url)
    const label = typeof (ev.label ?? ev.publisher) === 'string' && String(ev.label ?? ev.publisher).trim().length > 0
    return claim && checked && url && label
  })
}

function sharedMetrics() {
  const placeMatch = { checked: rows.length, matched: 0, failures: [] }
  const goldIntegrity = { checked: rows.length, matched: 0, failures: [] }
  for (const row of rows) {
    const place = placeByKey.get(row.place_key)
    const evidenceRow = evidence.find(item => item.id === row.evidence_id)
    const okPlace = place && place.active !== false && place.city === row.expected_city && place.kind === row.expected_kind
    const okEvidence = evidenceRow && evidenceRow.place_key === row.place_key && evidenceRow.category === row.expected_category && evidenceRow.source_url === row.source_url
    if (okPlace) placeMatch.matched++
    else placeMatch.failures.push({ place_key: row.place_key, expected: `${row.expected_city}/${row.expected_kind}`, actual: place ? `${place.city}/${place.kind}/active=${place.active}` : 'not in DB' })
    if (okEvidence) goldIntegrity.matched++
    else goldIntegrity.failures.push({ id: row.id, place_key: row.place_key, reason: 'evidence row mismatch' })
  }
  placeMatch.accuracy = round(placeMatch.matched / placeMatch.checked)
  goldIntegrity.accuracy = round(goldIntegrity.matched / goldIntegrity.checked)

  const duplicates = {}, diversity = {}, verified = {}
  for (const city of DISCOVERY_CITIES) {
    const feed = feeds.get(city.id), sns = snsFeeds.get(city.id)
    const mainKeys = feed.sections.flatMap(section => section.previewKeys)
    const snsKeys = sns.sections.flatMap(section => section.previewKeys)
    const rate = keys => keys.length ? round(1 - unique(keys).length / keys.length) : 0
    duplicates[city.id] = { main_preview: rate(mainKeys), sns_preview: rate(snsKeys), main_count: mainKeys.length, sns_count: snsKeys.length }

    // 'korean' 처럼 메인 카테고리와 SNS 주제 id 가 겹치므로 SNS 쪽은 접두어로 구분한다.
    const sections = [
      ...feed.sections.map(section => ({ id: section.category, items: section.items })),
      ...sns.sections.map(section => ({ id: `sns:${section.id}`, items: section.items })),
    ]
    diversity[city.id] = Object.fromEntries(sections.map(section => [section.id, {
      items: section.items.length,
      area_diversity: section.items.length ? round(unique(section.items.map(item => item.area)).length / section.items.length) : 'unavailable',
      tag_cuisine_diversity: section.items.length ? round(unique(section.items.map(item => item.tag)).length / section.items.length) : 'unavailable',
    }]))
    verified[city.id] = Object.fromEntries(sections.map(section => [section.id, {
      items: section.items.length,
      with_content_verified_source: section.items.filter(evidenceItemVerified).length,
      rate: section.items.length ? round(section.items.filter(evidenceItemVerified).length / section.items.length) : 'unavailable',
    }]))
  }

  // 오병합: 같은 정규화 이름 그룹(2~30곳) 20개를 place_key 순으로 고정 표본화한 뒤 80m 쌍을 센다.
  const groups = new Map()
  for (const place of catalog) {
    if (place.active === false || !place.osm_type) continue
    const name = normalizeOsmName(place.name_ja || place.name_ko || '')
    if (!name) continue
    const list = groups.get(name) ?? []
    list.push(place)
    groups.set(name, list)
  }
  const sampled = [...groups.values()].filter(list => list.length >= 2 && list.length <= 30)
    .sort((a, b) => a[0].place_key.localeCompare(b[0].place_key)).slice(0, 20)
  let groupsWithNearPair = 0, nearPairs = 0, farPairs = 0
  const examples = []
  for (const list of sampled) {
    let near = 0
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const meters = distance(list[i], list[j])
        if (meters <= 80) { nearPairs++; near++ } else farPairs++
      }
    }
    if (near) {
      groupsWithNearPair++
      examples.push({ name: list[0].name_ja || list[0].name_ko, near_pairs: near, place_keys: list.slice(0, 4).map(p => p.place_key) })
    }
  }
  return {
    place_matching: placeMatch,
    gold_integrity: goldIntegrity,
    duplicate_exposure: duplicates,
    diversity,
    evidence_verification: {
      definition: 'metadata check only: claim 문자열 + checked_at(YYYY-MM-DD, 평가일 이하) + https URL + 발행처/라벨. 라이브 내용 재확인 아님.',
      by_city_section: verified,
    },
    wrong_merge: {
      status: 'unverified estimate',
      scope: '자동 수집 카탈로그(active OSM place)만. 골드셋과 무관.',
      sampling: '같은 normalizeOsmName 그룹 중 2~30곳을 place_key 순으로 최대 20개 표본화하고, 각 그룹의 모든 쌍에 대해 80m 이내 여부를 센다(사전에 가까운 쌍이 있는 그룹만 고르지 않는다).',
      sampled_groups: sampled.length,
      groups_with_pair_within_80m: groupsWithNearPair,
      pairs_within_80m: nearPairs,
      pairs_over_80m: farPairs,
      estimated_group_risk: sampled.length ? round(groupsWithNearPair / sampled.length) : 'unavailable',
      examples,
      reason: 'discovery_places 에 병합 이력·원시 OSM 스냅샷이 없어 같은 가게인지 다른 지점인지 증명할 수 없다. parseOverpass 의 80m 규칙으로 합쳐졌을 가능성만 추정한다.',
    },
  }
}

const splitReport = split => ({
  classification: classification(split),
  ranking: ranking(split),
  rank_ablation: rankAblation(split),
  mmr_ablation: mmrAblation(split),
  failures: failures(split),
})

// 선택은 tune 만 사용한다. holdout 는 같은 후보를 한 번 평가한 관찰값이며 파라미터 결정에 쓰지 않는다.
const tune = splitReport('tune')
const holdout = splitReport('holdout')
const tuneWinner = ['lexical', 'source_weighted'].sort((a, b) =>
  tune.rank_ablation[b].macro.k10.ndcg - tune.rank_ablation[a].macro.k10.ndcg ||
  tune.rank_ablation[b].macro.k10.precision_at_k - tune.rank_ablation[a].macro.k10.precision_at_k)[0]
const tuneMmrWinner = Object.keys(tune.mmr_ablation).sort((a, b) =>
  tune.mmr_ablation[b].macro_ndcg_at_3 - tune.mmr_ablation[a].macro_ndcg_at_3)[0]
const shared = sharedMetrics()
const evidenceCategoryCounts = Object.fromEntries(ALL_CATS.map(c => [c, evidence.filter(row => row.category === c).length]))

const report = {
  schema_version: 1,
  eval_date: TODAY,
  gold_set: 'data/eval/gold-set.json',
  inputs: {
    rest_base: base,
    env_file_present: usedEnvFile,
    credential_source: credentialSource,
    evidence_rows: evidence.length,
    evidence_places: evidencePlaces.length,
    catalog_rows: catalog.length,
    gold_rows: rows.length,
    tune_rows: rows.filter(row => row.split === 'tune').length,
    holdout_rows: rows.filter(row => row.split === 'holdout').length,
    evidence_rows_by_category: evidenceCategoryCounts,
    feed_limit: FEED_LIMIT,
    sns_limit: SNS_LIMIT,
  },
  formulas: {
    classification: 'multi-label per (place_key,category): TP/FP/FN; P=TP/(TP+FP), R=TP/(TP+FN), F1=2PR/(P+R). 예측 0건이면 P=0. 골드에 없는 장소는 FP 로 세지 않는다.',
    ranking: 'grade 2=골드 정확카테고리, 1=다른 골드카테고리, 0=그 외. gain=2^grade-1 (3/1/0), DCG=sum(gain/log2(rank+1)), IDCG=골드 등급 내림차순, NDCG=DCG/IDCG. P@K=정확 히트/K.',
    duplicate_exposure: '1 - unique(previewKeys)/count(previewKeys)',
    area_tag_diversity: 'unique(area or tag)/item count',
    verification: 'claim+checked_at<=eval_date+https URL+발행처가 하나라도 있는 근거 행이 있는 추천 아이템 비율(메타데이터 검사)',
    wrong_merge: 'unverified estimate = 같은 이름 80m 이내 쌍이 있는 표본 그룹 / 표본 그룹',
    ablation: 'lexical=현재 피드 배치 순서(발행처→source_kind→최신성→근거수→key, 도시별 절단). source_weighted=같은 후보에 카테고리별 출처 가중치 합 descending, 동점은 현재 순서 유지. 새로운 후보를 만들지 않는다.',
    mmr: 'score=lambda*relevance-(1-lambda)*maxSim, relevance=1-index/items.length, maxSim=same area 0.6+same tag 0.4. 이미 노출된 used key 는 후보에서 제외한다. lambda=0.6 이 현재 구현이며 λ=0.6 이 export 함수와 같은지 검증한다.',
  },
  limitations: [
    '골드 라벨은 DB discovery_evidence 행을 전사한 것이지 원문 URL을 라이브 재확인한 결과가 아니다.',
    `골드 ${rows.filter(row => !row.supporting_claim).length}/${rows.length} 행은 discovery_evidence 의 claim·excerpt 가 없다. 이 행은 같은 근거 행의 category·source_label·publisher·source_kind·URL·checked_at 으로 라벨을 만들었다(gold-set.json 의 label_policy.claim_coverage 참고).`,
    '분류 정밀도는 골드셋 안에서만 계산한다. 골드에 없는 추천 장소는 FP 로 셀 수 없어 과대 evaluate 될 수 있다.',
    '현재 buildDiscoveryFeed 도 sns/trending/new 섹션을 만든다. sns/new 예측은 메인 피드와 buildSnsTrendFeed(sns 전 섹션, newcafe)의 합집합으로 잡았다.',
    'buildSnsTrendFeed 는 discovery_evidence 전체를 장소별로 묶어 최근 원본·매체 근거가 있으면 편입한다. 골드 sns 라벨은 category=sns 행만 대상이라, 다른 카테고리 근거로 편입된 장소는 FP 로 집계된다(sns 정밀도는 이 라벨 정책의 영향).',
    'new 골드 8행 중 7행이 food/dessert 다. newcafe 주제는 cafe 만 허용하므로 이 장소들은 구조적으로 FN 이다(예: kyoto:kojima-kawaramachi, osaka:rikuro-umeda).',
    'MMR λ 어블레이션은 used 제외 후 후보가 2개 이상인 섹션에서만 달라진다. 미리보기 후보가 0~1개인 섹션이 많아 λ=0.4/0.6/0.8 결과가 같게 나올 수 있다.',
    '중복노출률과 area/tag 다양성은 순서에 무관한 집합 기반 지표다. λ 가 순서만 바꾸면 이 값은 같고 NDCG@3 만 달라질 수 있다.',
    'trending 은 DB category=trending 근거가 0건이라 골드 행이 없다. 파이프라인이 sns 근거에서 인기 요건을 파생해도 평가할 라벨이 없어 P/R/F1·랭킹은 unavailable 이다. 다만 골드 장소에 trending 이 예측되면 분류 FP 로는 집계된다(support 0 행의 predicted_count 참고).',
    'P@K 의 upper bound 는 min(support,K)/K 다. support 가 작으면 낮은 P@K 는 모델 성능만을 뜻하지 않는다.',
    '오병합은 병합 이력이 없어 unverified estimate 이며 실제 잘못 병합된 건수를 증명하지 않는다.',
    '검증률은 메타데이터 검사다. 링크가 살아있거나 claim 이 사실인지 재확인하지 않았다.',
    '파라미터 선택은 tune 만 사용했다. holdout 는 동일 설정의 단일 관찰값이며 tune 튜닝 결과를 성능으로 재사용하지 않았다.',
    `평가일 ${TODAY} 고정. DB 내용이 바뀌면 재실행 결과도 바뀐다.`,
  ],
  shared,
  tune,
  holdout,
  selection: {
    tune_rank_ablation_winner: tuneWinner,
    tune_rank_ablation_delta_ndcg_at_10: round(tune.rank_ablation[tuneWinner].macro.k10.ndcg - tune.rank_ablation[tuneWinner === 'lexical' ? 'source_weighted' : 'lexical'].macro.k10.ndcg),
    holdout_observation_note: '위 선택을 holdout 에 적용한 값은 holdout 란에만 있다. 선택 근거로 쓰지 않았다.',
    tune_mmr_winner_by_ndcg: tuneMmrWinner,
  },
}

mkdirSync(`${ROOT}/wiki/artifacts/recommendation-eval`, { recursive: true })
writeFileSync(`${ROOT}/wiki/artifacts/recommendation-eval/report.json`, JSON.stringify(report, null, 2) + '\n')

// JSON 에는 unavailable 이유를 객체로 남기고, Markdown 표에서는 'unavailable' 로 표시한다.
const fmt = value => {
  if (typeof value === 'number') return value.toFixed(4)
  if (value && typeof value === 'object' && value.value === 'unavailable') return 'unavailable'
  return String(value)
}
const lines = []
lines.push(`# 추천 파이프라인 오프라인 평가 (${TODAY})`, '')
lines.push(`- 골드: ${report.inputs.gold_rows}행 (tune ${report.inputs.tune_rows} / holdout ${report.inputs.holdout_rows}), 40개 장소, 출처는 [gold-set.json](../../../data/eval/gold-set.json).`, '')
lines.push(`- DB: evidence ${report.inputs.evidence_rows}행, evidence 보유 장소 ${report.inputs.evidence_places}곳, 전체 active 카탈로그 ${report.inputs.catalog_rows}행. REST 자격: ${credentialSource}.`, '')
lines.push('- tune 과 holdout 는 place_key 단위로 완전히 분리했다. 아래 tune 수치는 파라미터 선택용이고 holdout 수치는 같은 설정의 단일 관찰값이다.', '')
lines.push('', '## 공통 품질 (split 비의존)', '')
lines.push(`- 장소 매칭 정확도: ${fmt(shared.place_matching.accuracy)} (${shared.place_matching.matched}/${shared.place_matching.checked}), 골드-근거 1:1 무결성 ${fmt(shared.gold_integrity.accuracy)}`)
lines.push(`- 오병합 unverified estimate: ${fmt(shared.wrong_merge.estimated_group_risk)} (${shared.wrong_merge.groups_with_pair_within_80m}/${shared.wrong_merge.sampled_groups} 그룹, 80m 이내 쌍 ${shared.wrong_merge.pairs_within_80m}, 초과 쌍 ${shared.wrong_merge.pairs_over_80m}). 병합 이력 없음.`)
for (const city of DISCOVERY_CITIES) {
  const dup = shared.duplicate_exposure[city.id]
  lines.push(`- ${city.name} 미리보기 중복률: 메인 ${fmt(dup.main_preview)} (${dup.main_count}개), SNS ${fmt(dup.sns_preview)} (${dup.sns_count}개)`)
}
lines.push('', '## 분류 (골드셋 한정 멀티라벨)', '')
for (const [splitName, data] of [['tune', tune], ['holdout', holdout]]) {
  const micro = data.classification.micro
  lines.push(`- ${splitName} micro: P=${fmt(micro.precision)} R=${fmt(micro.recall)} F1=${fmt(micro.f1)} (TP=${micro.tp}, FP=${micro.fp}, FN=${micro.fn}, 지원 카테고리 ${micro.categories_with_support}개)`)
  lines.push('', `| 카테고리 | support | TP | FP | FN | P | R | F1 |`, `|---|---:|---:|---:|---:|---:|---:|---:|`)
  for (const category of ALL_CATS) {
    const c = data.classification.perCategory[category]
    lines.push(`| ${category} | ${c.support} | ${c.tp} | ${c.fp} | ${c.fn} | ${fmt(c.precision)} | ${fmt(c.recall)} | ${fmt(c.f1)} |`)
  }
  lines.push('')
}
lines.push('- support 0 카테고리의 P/R/F1 은 `unavailable` 이며 JSON 에 이유를 남겼다. 예측만 존재하면 `predicted_count` 와 FP 에는 반영된다.')
lines.push('', '## 랭킹 (골드 라벨 등급만 사용)', '')
lines.push('| split | K | macro P@K | macro NDCG@K |', '|---|---:|---:|---:|')
for (const [splitName, data] of [['tune', tune], ['holdout', holdout]]) {
  for (const K of KS) {
    const m = data.ranking.macro[`k${K}`]
    lines.push(`| ${splitName} | ${K} | ${fmt(m.precision_at_k)} | ${fmt(m.ndcg)} |`)
  }
}
lines.push('', '| split | 카테고리 | support | P@10 | 상한 P@10 | NDCG@10 |', '|---|---|---:|---:|---:|---:|')
for (const [splitName, data] of [['tune', tune], ['holdout', holdout]]) {
  for (const category of ALL_CATS) {
    const r = data.ranking.perCategory[category]
    if (!r || r.value === 'unavailable') continue
    lines.push(`| ${splitName} | ${category} | ${r.support} | ${fmt(r.k10.precision_at_k)} | ${fmt(r.k10.precision_ceiling)} | ${fmt(r.k10.ndcg)} |`)
  }
}
lines.push('', '## 다양성·근거 메타데이터 확인률 (split 비의존)', '')
lines.push('| 도시 | 섹션 | 항목 | area 다양성 | tag/cuisine 다양성 | 메타데이터 확인률 |', '|---|---|---:|---:|---:|---:|')
for (const city of DISCOVERY_CITIES) {
  for (const [sectionId, div] of Object.entries(shared.diversity[city.id])) {
    const ver = shared.evidence_verification.by_city_section[city.id][sectionId]
    lines.push(`| ${city.id} | ${sectionId} | ${div.items} | ${fmt(div.area_diversity)} | ${fmt(div.tag_cuisine_diversity)} | ${fmt(ver.rate)} (${ver.with_content_verified_source}/${ver.items}) |`)
  }
}
lines.push('', '- 확인률은 라이브 재확인이 아니라 claim·확인일·https URL·발행처를 검사한 메타데이터 값이다.', '')
lines.push('## 어블레이션', '')
lines.push(`- tune lexical vs source_weighted macro NDCG@10: ${fmt(tune.rank_ablation.lexical.macro.k10.ndcg)} vs ${fmt(tune.rank_ablation.source_weighted.macro.k10.ndcg)}. tune 승자: **${tuneWinner}** (차이 ${fmt(report.selection.tune_rank_ablation_delta_ndcg_at_10)}).`)
lines.push(`- holdout 관찰값(선택에 미사용): lexical ${fmt(holdout.rank_ablation.lexical.macro.k10.ndcg)} vs source_weighted ${fmt(holdout.rank_ablation.source_weighted.macro.k10.ndcg)}.`)
lines.push('', '| split | λ | 중복노출 | area 다양성 | tag 다양성 | macro NDCG@3 |', '|---|---:|---:|---:|---:|---:|')
for (const [splitName, data] of [['tune', tune], ['holdout', holdout]]) {
  for (const keyName of Object.keys(data.mmr_ablation)) {
    const m = data.mmr_ablation[keyName]
    lines.push(`| ${splitName} | ${m.lambda} | ${fmt(m.duplicate_exposure_rate)} | ${fmt(m.area_diversity)} | ${fmt(m.tag_diversity)} | ${fmt(m.macro_ndcg_at_3)} |`)
  }
}
lines.push('', '## 실패 사례 (place_key)', '')
for (const [splitName, data] of [['tune', tune], ['holdout', holdout]]) {
  lines.push(`### ${splitName} (${data.failures.length}건)`)
  for (const item of data.failures) {
    lines.push(`- ${item.place_key} 기대=${item.expected_category} 예측=[${item.predicted_categories.join(',') || '없음'}]${item.missed ? ` 누락=${item.missed}` : ''}${item.unexpected.length ? ` 오할당=${item.unexpected.join(',')}` : ''}`)
  }
  lines.push('')
}
lines.push('## 계산식과 한계', '')
for (const [name, formula] of Object.entries(report.formulas)) lines.push(`- ${name}: ${formula}`)
lines.push('')
for (const limit of report.limitations) lines.push(`- ${limit}`)
writeFileSync(`${ROOT}/wiki/artifacts/recommendation-eval/report.md`, lines.join('\n') + '\n')

const readme = `# 추천 파이프라인 오프라인 평가 산출물

- \`report.json\`, \`report.md\` — \`scripts/eval-discovery.mjs\` 가 만든 측정값과 계산식.
- 골드셋: \`data/eval/gold-set.json\` (tune/holdout 분리, 각 행이 DB \`discovery_evidence\` 1행에 대응).
- 재현: \`node --experimental-strip-types scripts/eval-discovery.mjs\` (package.json 수정 없음).
- 자격: \`.env.local\` 의 \`SUPABASE_SERVICE_ROLE_KEY\` 를 우선 사용한다. 이 환경의 \`.env.local\` 에는 없어 \`npx supabase status -o env\` 의 로컬 service role 키를 읽는다. 키 값은 어디에도 출력·저장하지 않는다.
- \`EVAL_TODAY\` 로 평가 기준일을 바꿀 수 있다. 기본값은 골드셋 확인일과 같은 \`${TODAY}\` 이다. 실행 시각·난수는 결과에 영향을 주지 않는다.
- tune 은 파라미터 선택 전용, holdout 는 같은 설정을 적용한 단일 관찰값이다. 상세 한계는 [report.md](report.md) 참고.
`
writeFileSync(`${ROOT}/wiki/artifacts/recommendation-eval/README.md`, readme)

console.log(JSON.stringify({
  eval_date: TODAY,
  gold_rows: report.inputs.gold_rows,
  tune_rows: report.inputs.tune_rows,
  holdout_rows: report.inputs.holdout_rows,
  tune_micro: tune.classification.micro,
  holdout_micro: holdout.classification.micro,
  place_matching_accuracy: shared.place_matching.accuracy,
  duplicate_exposure: shared.duplicate_exposure,
  wrong_merge_estimate: shared.wrong_merge.estimated_group_risk,
  tune_ablation_winner: tuneWinner,
}, null, 2))
