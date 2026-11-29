/**
 * DB First 장소 조회 Mock 벤치마크.
 *
 * 실제 Google/Supabase를 호출하지 않는다. "개선 전"은 매 요청이 Google GetPlace를 부르는 상황을
 * 1ms 지연으로 모사하고, "개선 후"는 DB 좌표·별칭 카드를 L1에서 재사용한다. 수치는 구조 비교용이며
 * 운영 네트워크 지연이나 Google 청구서를 대표하지 않는다.
 *
 * 실행: node --experimental-strip-types scripts/bench-google-db-first.mjs
 */
import { performance } from 'node:perf_hooks'
import { hydrateSeeds } from '../src/lib/placeHydration.ts'
import { sharedRequest } from '../src/lib/requestCache.ts'

const seed = {
  id: 'ChIJ-bench-db-first',
  name: '벤치마크 저장 장소',
  lat: 34.6687,
  lng: 135.5013,
  cat: 'restaurant',
}
const USD_PER_1K = 25 // 설명용 가정 단가(Place Details Enterprise + Atmosphere $25/1,000). 실제 청구는 SKU·무료 구간·환율에 따라 다르다.
const MONTHLY_FREE = 1_000 // 비교용 가정. 실제 무료 구간은 Google 요금표를 확인한다.

const google = () => new Promise(resolve => setTimeout(() => resolve({ ...seed, address: '', source: 'google' }), 1))
const p95 = list => {
  const sorted = [...list].sort((a, b) => a - b)
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)]
}
const avg = list => list.reduce((n, x) => n + x, 0) / list.length
const fmt = n => Math.round(n * 100) / 100

async function before(n) {
  const times = []
  let calls = 0
  for (let i = 0; i < n; i++) {
    const t = performance.now()
    await google()
    calls++
    times.push(performance.now() - t)
  }
  return { calls, avgMs: fmt(avg(times)), p95Ms: fmt(p95(times)), hitRate: 0 }
}

async function after(n) {
  const cache = new Map()
  for (const p of hydrateSeeds([seed]).found) cache.set(p.id, p)
  const times = []
  let calls = 0
  for (let i = 0; i < n; i++) {
    const t = performance.now()
    const hit = cache.get(seed.id)
    if (!hit) {
      await google()
      calls++
      cache.set(seed.id, { ...seed, address: '', source: 'google' })
    }
    times.push(performance.now() - t)
  }
  return { calls, avgMs: fmt(avg(times)), p95Ms: fmt(p95(times)), hitRate: fmt(((n - calls) / n) * 100) }
}

async function concurrent() {
  const cache = new Map()
  let calls = 0
  const request = () => sharedRequest(cache, seed.id, 60_000, async () => {
    calls++
    return google()
  })
  const t = performance.now()
  await Promise.all(Array.from({ length: 20 }, request))
  return { requests: 20, calls, elapsedMs: fmt(performance.now() - t) }
}

const rows = []
for (const n of [10, 100, 1_000]) {
  const b = await before(n)
  const a = await after(n)
  rows.push({
    requests: n,
    beforeCalls: b.calls,
    afterCalls: a.calls,
    reductionPct: fmt(((b.calls - a.calls) / b.calls) * 100),
    beforeAvgMs: b.avgMs,
    afterAvgMs: a.avgMs,
    beforeP95Ms: b.p95Ms,
    afterP95Ms: a.p95Ms,
    afterHitRatePct: a.hitRate,
    beforeUsd: fmt((b.calls / 1_000) * USD_PER_1K),
    afterUsd: fmt((a.calls / 1_000) * USD_PER_1K),
    beforeRequestsWithinFree: Math.floor(MONTHLY_FREE / 1),
    afterRequestsWithinFree: a.calls === 0 ? '무제한 (Google 0회)' : Math.floor(MONTHLY_FREE / a.calls),
  })
}

const c = await concurrent()
console.log(JSON.stringify({
  note: 'Mock 벤치마크: 1ms GetPlace 지연 모사, 실제 Google/Supabase/청구서 아님',
  unitCostAssumptionUsdPer1K: USD_PER_1K,
  monthlyFreeAssumption: MONTHLY_FREE,
  rows,
  concurrent20: c,
}, null, 2))
