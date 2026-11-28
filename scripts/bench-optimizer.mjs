#!/usr/bin/env node
/**
 * scripts/bench-optimizer.mjs — 동선 최적화 정확성·성능 재현 벤치마크
 *
 * 실행: npm run bench:optimizer
 * 산출물: benchmarks/optimizer/bench.json, bench.html, bench.csv
 *
 * 구분
 * - 실측: 없음. Google Routes/Distance Matrix를 호출하지 않는다.
 * - 계산: 고정 좌표 + Haversine/이동수단 보정 또는 테스트용 고정 행렬의 결정론적 결과.
 * - 시뮬레이션: 오사카·교토·나라 실제 장소 이름/대략 좌표를 fixture로 쓴 반복 실험.
 *
 * 비교
 * - 입력 순서
 * - 단순 거리순(suggestOrder)
 * - 기존 엔진(optimizer.legacy.ts) — 일부 시나리오는 기존 API가 고정 행렬을 받지 못해 제외
 * - 개선 엔진(optimizer.ts)
 * - n<=10 정확해(전수/Held-Karp) 대비 Gap
 *
 * 주의
 * - 기존 엔진은 체류·대기·영업시간·하루 종료를 비용에 섞으므로 거리/시간만 놓고 완전히 동일한
 *   목적 함수는 아니다. 표에 그 차이를 명시한다.
 * - n>10은 정확해를 보장하지 않는다. "최적"이라고 부르지 않고 근사/기준해 없음으로 표시한다.
 */

import fs from 'node:fs'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { suggestOrder } from '../src/logic.ts'
import { optimizeItinerary } from '../src/optimizer.ts'
import { optimizeItinerary as optimizeLegacy } from '../src/optimizer.legacy.ts'
import {
  DEFAULT_FIXTURE_SEED, FIXTURE_END, FIXTURE_START, SCENARIO_LABELS,
  makeFixtureInput, makeFixtureStops,
} from '../src/optimizerFixtures.ts'

const COUNTS = [4, 5, 10, 20, 30, 50, 100]
const SCENARIOS = [
  'random', 'optimized', 'zigzag', 'multi-region', 'cluster', 'mixed', 'fixed-endpoints', 'asymmetric', 'missing',
]
const RANDOM_SEEDS = [DEFAULT_FIXTURE_SEED, DEFAULT_FIXTURE_SEED + 1, DEFAULT_FIXTURE_SEED + 2]
const REPS = 5
const LEGACY_REPS = 3
const OUT = path.resolve('benchmarks/optimizer')

const round1 = (v) => Math.round(v * 10) / 10
const round2 = (v) => Math.round(v * 100) / 100
const pct = (from, to) => from > 0 ? round1((from - to) / from * 100) : null
const gapPct = (exact, value) => exact > 0 ? round2((value - exact) / exact * 100) : null

function percentile(values, p) {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))]
}

function timed(fn) {
  const t0 = performance.now()
  const value = fn()
  return { value, ms: round1(performance.now() - t0) }
}

function caseFor(n, scenario, seed) {
  const stops = makeFixtureStops(n, scenario, seed)
  const legMode = scenario === 'asymmetric' ? 'asymmetric' : scenario === 'missing' ? 'missing' : 'default'
  const settings = {
    mode: 'distance',
    transport: 'mixed',
    route: 'open',
    seed,
    ...(scenario === 'fixed-endpoints' ? { start: FIXTURE_START, end: FIXTURE_END } : {}),
  }
  const input = makeFixtureInput(stops, {
    settings,
    legMode,
    lockEndpoints: scenario === 'fixed-endpoints',
  })
  return { n, scenario, seed, stops, input, legMode }
}

function newInput(input, mode, extra = {}) {
  return { ...input, settings: { ...input.settings, mode, ...extra } }
}

function runNew(input, mode, extra = {}) {
  const runs = Array.from({ length: REPS }, () => timed(() => optimizeItinerary(newInput(input, mode, extra))))
  const last = runs[runs.length - 1].value
  return {
    result: last,
    times: runs.map(r => r.ms),
    p95: percentile(runs.map(r => r.ms), 0.95),
    distance: last.after.distanceMeters,
    time: last.after.travelMinutes,
    algorithm: last.algorithm,
    exact: last.exact,
    evaluations: last.evaluations,
    durationMs: last.durationMs,
    warnings: last.warnings,
    changed: last.changed,
    missingLegs: last.after.missingLegs,
    estimatedLegs: last.after.estimatedLegs,
    providedLegs: last.after.providedLegs,
    counts: last.counts,
  }
}

function legacyInput(input, mode) {
  const s = input.settings
  const useLodging = !!(s.start && s.end)
  return {
    items: input.items,
    coord: input.coord,
    info: input.info,
    name: input.name,
    lockedIds: input.lockedIds,
    settings: {
      mode,
      startMinute: 540,
      endMinute: 1260,
      transport: s.transport,
      useLodging,
      ...(useLodging ? { lodgingStart: s.start, lodgingEnd: s.end } : {}),
      weekday: 5,
      seed: s.seed,
    },
  }
}

function runLegacy(input, mode) {
  // 기존 엔진은 고정 거리 행렬/시작·도착 open 경계를 받는 API가 아니다.
  // 같은 조건 비교가 불가능한 시나리오는 호출하지 않고 null로 둔다.
  // 출발/도착 고정·고정 행렬은 기존 엔진의 API와 동일 조건으로 재현할 수 없어 제외한다.
  const eligible = input.leg == null && !input.settings.start && !input.settings.end
  if (!eligible) return null
  const runs = Array.from({ length: LEGACY_REPS }, () => timed(() => optimizeLegacy(legacyInput(input, mode))))
  const last = runs[runs.length - 1].value
  return {
    distance: last.after.distanceMeters,
    time: last.after.travelMinutes,
    times: runs.map(r => r.ms),
    p95: percentile(runs.map(r => r.ms), 0.95),
    algorithm: last.algorithm,
    evaluations: last.evaluations,
    missingLegs: last.after.missingLegs ?? 0,
  }
}

function sortedInput(input) {
  const order = suggestOrder(input.items, input.coord)
  return order ? { ...input, items: order } : input
}

function exactFor(input, mode, n) {
  if (n > 10) return null
  if (input.settings.start || input.settings.end) return null
  if (input.leg && input.settings.route !== 'open') return null
  const r = optimizeItinerary(newInput(input, mode))
  if (r.after.missingLegs > 0 || !r.exact) return null
  return { distance: r.after.distanceMeters, time: r.after.travelMinutes, algorithm: r.algorithm }
}

const cases = []
for (const n of COUNTS) {
  for (const scenario of SCENARIOS) {
    const seeds = scenario === 'random' ? RANDOM_SEEDS : [DEFAULT_FIXTURE_SEED]
    for (const seed of seeds) {
      const c = caseFor(n, scenario, seed)
      const sorted = sortedInput(c.input)
      // 입력/정렬 기준은 개선 엔진의 before 평가기를 그대로 써서 같은 행렬을 쓴다.
      const inputBefore = runNew(c.input, 'distance').result.before
      const sortedBefore = runNew(sorted, 'distance').result.before
      for (const mode of ['distance', 'time']) {
        const improved = runNew(c.input, mode)
        const exact = exactFor(c.input, mode, n)
        const legacy = runLegacy(c.input, mode)
        const baseline = mode === 'distance' ? inputBefore.distanceMeters : inputBefore.travelMinutes
        const sortedBase = mode === 'distance' ? sortedBefore.distanceMeters : sortedBefore.travelMinutes
        const value = mode === 'distance' ? improved.distance : improved.time
        const exactValue = exact ? (mode === 'distance' ? exact.distance : exact.time) : null
        const legacyValue = legacy ? (mode === 'distance' ? legacy.distance : legacy.time) : null
        cases.push({
          n, scenario, seed, mode,
          input: { distance: inputBefore.distanceMeters, time: inputBefore.travelMinutes },
          sorted: { distance: sortedBefore.distanceMeters, time: sortedBefore.travelMinutes },
          improved,
          legacy,
          exact,
          baseline: round1(baseline),
          value: round1(value),
          improvementVsInput: pct(baseline, value),
          improvementVsSorted: pct(sortedBase, value),
          improvementVsLegacy: legacyValue == null ? null : pct(legacyValue, value),
          gapVsExact: exactValue == null ? null : gapPct(exactValue, value),
          exactHit: exactValue == null ? null : Math.abs(exactValue - value) < 1e-6,
          legacyGapVsExact: exactValue == null || legacyValue == null ? null : gapPct(exactValue, legacyValue),
          sortedGapVsExact: exactValue == null ? null : gapPct(exactValue, sortedBase),
          noWorse: mode === 'distance' ? value <= baseline : value <= baseline,
          missing: improved.missingLegs,
          counts: improved.counts,
        })
      }
      // n=10 한정: 휴리스틱을 강제해 정확해와의 Gap을 잰다. ("최적" 주장 금지용)
      if (n === 10) {
        const forced = runNew(c.input, 'distance', { exactLimit: 0 })
        const exactRef = exactFor(c.input, 'distance', n)
        if (exactRef) {
          cases.push({
            n, scenario, seed, mode: 'heuristic@10',
            input: { distance: inputBefore.distanceMeters, time: inputBefore.travelMinutes },
            sorted: { distance: sortedBefore.distanceMeters, time: sortedBefore.travelMinutes },
            improved: forced,
            legacy: null,
            exact: exactRef,
            baseline: round1(inputBefore.distanceMeters),
            value: round1(forced.distance),
            improvementVsInput: pct(inputBefore.distanceMeters, forced.distance),
            improvementVsSorted: null,
            improvementVsLegacy: null,
            gapVsExact: gapPct(exactRef.distance, forced.distance),
            exactHit: Math.abs(exactRef.distance - forced.distance) < 1e-6,
            legacyGapVsExact: null,
            sortedGapVsExact: null,
            noWorse: forced.distance <= inputBefore.distanceMeters,
            missing: forced.missingLegs,
            counts: forced.counts,
          })
        }
      }
    }
  }
}

// 추천 모드는 거리/시간 표와 분리해 "이동 효율을 해치지 않는지"만 확인한다.
const recommended = []
for (const n of [10, 20, 50, 100]) {
  for (const scenario of ['random', 'mixed', 'cluster']) {
    const c = caseFor(n, scenario, DEFAULT_FIXTURE_SEED)
    const before = runNew(c.input, 'distance').result.before
    const r = runNew(c.input, 'recommended')
    recommended.push({
      n, scenario, algorithm: r.algorithm,
      before: { distance: before.distanceMeters, time: before.travelMinutes },
      after: { distance: r.distance, time: r.time },
      distanceImprovement: pct(before.distanceMeters, r.distance),
      timeImprovement: pct(before.travelMinutes, r.time),
      noWorse: r.distance <= before.distanceMeters && r.time <= before.travelMinutes,
      durationP95: r.p95,
      missing: r.missingLegs,
    })
  }
}

// 누락 시나리오는 의도적으로 "변경 없음"이므로, 정상 입력의 평균 개선율과 섞지 않는다.
// 누락 자체는 scenarioSummary와 별도 경고로 보고한다.
const measurableCases = cases.filter(c => c.scenario !== 'missing')
const groups = new Map()
for (const c of measurableCases) {
  const key = `${c.n}|${c.mode}`
  if (!groups.has(key)) groups.set(key, [])
  groups.get(key).push(c)
}
const summary = [...groups.entries()].map(([key, list]) => {
  const [n, mode] = key.split('|')
  const avg = (fn) => round1(list.reduce((a, c) => a + (fn(c) ?? 0), 0) / list.length)
  const avgKnown = (fn, round = round1) => {
    const values = list.map(fn).filter(v => v != null)
    return values.length ? round(values.reduce((a, v) => a + v, 0) / values.length) : null
  }
  return {
    n: Number(n), mode,
    cases: list.length,
    avgInput: avg(c => c.baseline),
    avgValue: avg(c => c.value),
    avgImprovement: avg(c => c.improvementVsInput),
    avgSortedImprovement: avgKnown(c => c.improvementVsSorted),
    avgLegacyImprovement: avgKnown(c => c.improvementVsLegacy),
    avgGapVsExact: avgKnown(c => c.gapVsExact, round2),
    exactRows: list.filter(c => c.gapVsExact != null).length,
    exactHitRate: (() => {
      const exactRows = list.filter(c => c.exactHit != null)
      return exactRows.length ? round1(exactRows.filter(c => c.exactHit).length / exactRows.length * 100) : null
    })(),
    noWorseRate: round1(list.filter(c => c.noWorse).length / list.length * 100),
    p95: percentile(list.map(c => c.improved.p95), 0.95),
    maxDuration: Math.max(...list.map(c => c.improved.p95)),
    // 정상 입력 평균에는 누락 시나리오를 섞지 않는다. 누락은 아래 validation에 별도 집계.
    missingLegs: null,
    duplicates: list.reduce((a, c) => a + c.counts.duplicates, 0),
  }
}).sort((a, b) => a.n - b.n || a.mode.localeCompare(b.mode))

const scenarioSummary = SCENARIOS.map(scenario => {
  const list = cases.filter(c => c.scenario === scenario)
  const pick = (mode) => list.filter(c => c.mode === mode)
  const avg = (arr, fn, round = round1) => {
    const values = arr.map(fn).filter(v => v != null)
    return values.length ? round(values.reduce((a, v) => a + v, 0) / values.length) : null
  }
  return {
    scenario, label: SCENARIO_LABELS[scenario],
    distanceImprovement: avg(pick('distance'), c => c.improvementVsInput),
    timeImprovement: avg(pick('time'), c => c.improvementVsInput),
    distanceGap: avg(pick('distance'), c => c.gapVsExact, round2),
    timeGap: avg(pick('time'), c => c.gapVsExact, round2),
    legacyDistanceImprovement: avg(pick('distance'), c => c.improvementVsLegacy),
    legacyTimeImprovement: avg(pick('time'), c => c.improvementVsLegacy),
    rows: list.length,
  }
})

const validation = {
  missingCases: cases.filter(c => c.scenario === 'missing').length,
  missingLegs: cases.filter(c => c.scenario === 'missing').reduce((a, c) => a + c.missing, 0),
  duplicates: cases.reduce((a, c) => a + c.counts.duplicates, 0),
  deletedPlaces: cases.reduce((a, c) => a + Math.max(0, c.counts.inputPlaces - c.counts.outputPlaces), 0),
}

const heuristic10 = cases.filter(c => c.mode === 'heuristic@10')
const exactEngine = cases.filter(c => c.mode !== 'heuristic@10' && c.exactHit != null)
const exactGapSummary = {
  exactEngineRows: exactEngine.length,
  exactEngineHitRate: exactEngine.length ? round1(exactEngine.filter(c => c.exactHit).length / exactEngine.length * 100) : null,
  exactEngineAvgGap: exactEngine.length ? round2(exactEngine.reduce((a, c) => a + c.gapVsExact, 0) / exactEngine.length) : null,
  heuristic10Rows: heuristic10.length,
  heuristic10HitRate: heuristic10.length ? round1(heuristic10.filter(c => c.exactHit).length / heuristic10.length * 100) : null,
  heuristic10AvgGap: heuristic10.length ? round2(heuristic10.reduce((a, c) => a + c.gapVsExact, 0) / heuristic10.length) : null,
  caveat: '정확해는 n<=10이고 고정 출발/도착 또는 고정 거리 행렬이 없는 경우에만 계산했다. n>10은 기준해가 없어 최적이라고 주장하지 않는다.',
}

function csvEscape(v) {
  const s = v == null ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
const csv = [
  ['n', 'scenario', 'mode', 'input', 'sorted', 'legacy', 'improved', 'improvement_vs_input_pct', 'improvement_vs_sorted_pct', 'gap_vs_exact_pct', 'exact_hit', 'p95_ms', 'missing_legs', 'algorithm'].join(','),
  ...cases.map(c => [
    c.n, c.scenario, c.mode, c.input.distance, c.sorted.distance,
    c.legacy?.distance ?? '', c.value, c.improvementVsInput ?? '', c.improvementVsSorted ?? '',
    c.gapVsExact ?? '', c.exactHit ?? '', c.improved.p95, c.missing, c.improved.algorithm,
  ].map(csvEscape).join(',')),
].join('\n')

function svgBars(rows) {
  const width = 900, height = 280, pad = 44
  const data = rows.filter(r => r.mode === 'distance')
  const labels = [...new Set(data.map(r => r.n))]
  const max = Math.max(10, ...data.map(r => Math.abs(r.avgImprovement ?? 0)))
  const bw = (width - pad * 2) / Math.max(1, labels.length * 2)
  const bars = data.map((r, i) => {
    const x = pad + labels.indexOf(r.n) * bw * 2 + bw * 0.2
    const h = Math.max(1, Math.abs(r.avgImprovement ?? 0) / max * (height - pad * 2))
    return `<rect x="${x}" y="${height - pad - h}" width="${bw * 0.8}" height="${h}" fill="#2f7d5f"></rect>
      <text x="${x + bw * 0.4}" y="${height - pad - h - 5}" text-anchor="middle" font-size="10">${r.avgImprovement ?? 0}%</text>`
  }).join('')
  const axis = labels.map((n, i) => `<text x="${pad + i * bw * 2 + bw}" y="${height - pad + 16}" text-anchor="middle" font-size="11">${n}곳</text>`).join('')
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="장소 수별 평균 거리 개선율">
    <line x1="${pad}" y1="${height - pad}" x2="${width - pad}" y2="${height - pad}" stroke="#bbb"></line>
    <text x="${pad}" y="18" font-size="12">장소 수별 평균 거리 개선율 (최단 거리 모드, 입력 순서 대비)</text>
    ${bars}${axis}
  </svg>`
}

function table(rows, headers) {
  return `<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(v => `<td>${v ?? '—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`
}

const html = `<!doctype html>
<html lang="ko"><meta charset="utf-8"><title>PINLOG 동선 최적화 벤치마크</title>
<style>
 body{font-family:system-ui,-apple-system,"Apple SD Gothic Neo",sans-serif;max-width:1180px;margin:28px auto;padding:0 18px;color:#222;line-height:1.55}
 h1,h2{letter-spacing:-.02em} h2{margin-top:34px} .muted{color:#666;font-size:13px}
 table{border-collapse:collapse;width:100%;font-size:12px;margin:12px 0} th,td{border:1px solid #ddd;padding:6px 7px;text-align:right} th{background:#f4f4f2;text-align:center} td:first-child,td:nth-child(2){text-align:left}
 .good{color:#1d6b4d;font-weight:700}.warn{color:#9a6206} code{background:#f0f0ee;padding:1px 4px;border-radius:4px}
 .note{border-left:4px solid #2f7d5f;background:#f2f8f5;padding:10px 14px;font-size:13px}
 svg{max-width:100%;height:auto;border:1px solid #eee;background:#fff}
</style>
<h1>PINLOG 동선 최적화 벤치마크</h1>
<p class="note"><b>구분:</b> 실측 아님 · 계산/시뮬레이션. 오사카·교토·나라 실제 장소 이름과 대략 좌표를 고정 fixture로 쓰고,
Haversine 직선거리·이동수단 보정 또는 테스트용 고정 행렬로 계산했습니다. Google Routes/Distance Matrix API 호출은 0회입니다.
따라서 실제 도보·자동차 경로와 영업시간·체류는 반영되지 않습니다.</p>
<p class="muted">seed 20261128(무작위 시나리오는 +0/+1/+2) · 최적화 실행 5회, 기존 엔진 3회 · Node ${process.version} · ${new Date().toISOString()}</p>
<h2>정확해 비교 (n≤10)</h2>
${table([
  ['정확 엔진 비교 행', exactGapSummary.exactEngineRows],
  ['정확 엔진 최적해 도달률', exactGapSummary.exactEngineHitRate == null ? '—' : `${exactGapSummary.exactEngineHitRate}%`],
  ['정확 엔진 평균 Optimality Gap', exactGapSummary.exactEngineAvgGap == null ? '—' : `${exactGapSummary.exactEngineAvgGap}%`],
  ['n=10 휴리스틱 강제 행', exactGapSummary.heuristic10Rows],
  ['n=10 휴리스틱 도달률', exactGapSummary.heuristic10HitRate == null ? '—' : `${exactGapSummary.heuristic10HitRate}%`],
  ['n=10 휴리스틱 평균 Gap', exactGapSummary.heuristic10AvgGap == null ? '—' : `${exactGapSummary.heuristic10AvgGap}%`],
], ['항목','값'])}
<p class="muted">${exactGapSummary.caveat}</p>
<p class="muted">장소 수별 요약은 <b>일부 경로 누락 시나리오를 제외한 정상 입력</b>의 평균이다. 누락은 별도 시나리오 표와 원자료에서 확인한다.</p>
<h2>장소 수별 요약</h2>
${svgBars(summary)}
${table(summary.map(r => [
  `${r.n}곳`, r.mode, r.cases, r.avgInput, r.avgValue, `${r.avgImprovement ?? '—'}%`,
  `${r.avgSortedImprovement ?? '—'}%`, `${r.avgLegacyImprovement ?? '—'}%`,
  r.avgGapVsExact == null ? '기준해 없음' : `${r.avgGapVsExact}%`,
  r.exactHitRate == null ? '—' : `${r.exactHitRate}%`, `${r.noWorseRate}%`, `${r.maxDuration}ms`, r.missingLegs ?? '—', r.duplicates,
]), ['n','mode','케이스','입력 평균','개선 평균','입력 대비','정렬 대비','기존 대비','정확 Gap','최적 도달','비악화','P95','누락 검증','중복'])}
<h2>시나리오별 (거리/시간 평균)</h2>
${table(scenarioSummary.map(r => [
  r.label, r.rows, `${r.distanceImprovement ?? '—'}%`, `${r.timeImprovement ?? '—'}%`,
  r.distanceGap == null ? '—' : `${r.distanceGap}%`, r.timeGap == null ? '—' : `${r.timeGap}%`,
  `${r.legacyDistanceImprovement ?? '—'}%`, `${r.legacyTimeImprovement ?? '—'}%`,
]), ['시나리오','행','거리 입력 대비','시간 입력 대비','거리 Gap','시간 Gap','거리 기존 대비','시간 기존 대비'])}
<h2>추천 모드의 이동 효율</h2>
${table(recommended.map(r => [
  `${r.n}곳`, SCENARIO_LABELS[r.scenario], r.algorithm, `${r.distanceImprovement ?? '—'}%`, `${r.timeImprovement ?? '—'}%`,
  r.noWorse ? '예' : '아니오', `${r.durationP95}ms`, r.missing,
]), ['n','시나리오','알고리즘','거리 입력 대비','시간 입력 대비','비악화','P95','누락'])}
<h2>해석과 한계</h2>
<ul class="muted">
<li>거리·시간은 직선거리와 이동수단 보정으로 만든 <b>추정값</b>이다. 실제 경로 API 실측이 아니다.</li>
<li>n≤10에서 정확해(전수/Held-Karp)를 비교했다. n&gt;10은 기준해가 없으므로 "최적"이 아니라 "근사"다.</li>
<li>기존 엔진은 고정 행렬·시작만 있는 open 경로를 받지 못하는 경우가 있어 해당 행은 <code>—</code>로 두었다.</li>
<li>누락 구간이 있는 시나리오는 0으로 대체하지 않고 원래 순서를 유지한다. 그래서 개선율 0이 정상이다. 이번 실행의 누락 케이스는 ${validation.missingCases}개·누락 구간 ${validation.missingLegs}개, 장소 삭제 ${validation.deletedPlaces}개, 중복 ${validation.duplicates}개였다.</li>
<li>P95는 각 케이스 5회 측정의 95백분위(사실상 최댓값에 가까움)이며 기기 부하에 따라 달라진다.</li>
<li>정확한 원자료는 <a href="bench.json">bench.json</a>, 표 형식은 <a href="bench.csv">bench.csv</a>.</li>
</ul>
</html>`

fs.mkdirSync(OUT, { recursive: true })
fs.writeFileSync(path.join(OUT, 'bench.json'), JSON.stringify({
  generatedAt: new Date().toISOString(),
  node: process.version,
  assumptions: {
    realApi: false,
    distance: 'Haversine + transport correction or provided test matrix',
    exactOnly: 'n<=10, no fixed start/end, no custom matrix',
    repeats: REPS,
    legacyRepeats: LEGACY_REPS,
    randomSeeds: RANDOM_SEEDS,
  },
  exactGapSummary,
  validation,
  summary,
  scenarioSummary,
  recommended,
  cases,
}, null, 2) + '\n')
fs.writeFileSync(path.join(OUT, 'bench.csv'), csv + '\n')
fs.writeFileSync(path.join(OUT, 'bench.html'), html + '\n')

console.log('PINLOG 동선 최적화 벤치마크 — 계산/시뮬레이션, 실제 API 호출 0회')
console.log(`케이스 ${cases.length}개 · 장소 수 ${COUNTS.join(', ')} · 시나리오 ${SCENARIOS.length}개 · seed ${RANDOM_SEEDS.join('/')}`)
console.log('')
console.log('  n  mode       input(avg)  improved(avg)  input↓  sorted↓  legacy↓  exactGap  hit  noWorse  P95   miss  dup')
console.log('  ' + '─'.repeat(102))
for (const r of summary) {
  console.log([
    String(r.n).padStart(3), r.mode.padEnd(8), String(r.avgInput).padStart(10), String(r.avgValue).padStart(12),
    `${r.avgImprovement ?? '—'}%`.padStart(7), `${r.avgSortedImprovement ?? '—'}%`.padStart(7),
    `${r.avgLegacyImprovement ?? '—'}%`.padStart(7), `${r.avgGapVsExact ?? '—'}%`.padStart(8),
    `${r.exactHitRate ?? '—'}%`.padStart(5), `${r.noWorseRate}%`.padStart(7), `${r.maxDuration}ms`.padStart(7),
    String(r.missingLegs ?? '—').padStart(5), String(r.duplicates).padStart(5),
  ].join('  '))
}
console.log('')
console.log(`정확 엔진 ${exactGapSummary.exactEngineRows}행 · 도달률 ${exactGapSummary.exactEngineHitRate ?? '—'}% · 평균 Gap ${exactGapSummary.exactEngineAvgGap ?? '—'}%`)
console.log(`n=10 휴리스틱 강제 ${exactGapSummary.heuristic10Rows}행 · 도달률 ${exactGapSummary.heuristic10HitRate ?? '—'}% · 평균 Gap ${exactGapSummary.heuristic10AvgGap ?? '—'}%`)
console.log('')
console.log(`리포트: ${path.join(OUT, 'bench.html')}`)
console.log(`원자료: ${path.join(OUT, 'bench.json')}`)
console.log('※ n>10은 정확해를 보장하지 않습니다. 추정 직선거리 기반이므로 실제 경로와 다를 수 있습니다.')
