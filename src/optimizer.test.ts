/**
 * @file optimizer.test.ts — 순수 동선 최적화 엔진 테스트
 *
 * 검증 범위: 모드별 목적, 정확해, 고정 슬롯, 순환/비순환, 누락 구간, 비대칭 행렬,
 *           메모/좌표 없음, 50·100곳 성능, 재현성.
 * 실행: `npm test` (Node의 TypeScript 직접 실행).
 * 주의: 거리·시간은 Haversine 추정 또는 테스트용 고정 행렬이며 실제 Google 경로 실측이 아니다.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  clearLegCache, estimateLeg, optimizeItinerary, parseTime,
  type OptimizeInput, type OptimizeSettings, type TravelLeg,
} from './optimizer.ts'
import {
  DEFAULT_FIXTURE_SEED, FIXTURE_END, FIXTURE_START,
  makeFixtureInput, makeFixtureStops, type FixtureStop,
} from './optimizerFixtures.ts'
import type { Item } from './logic.ts'

const leg = (distanceMeters: number, durationMinutes: number): TravelLeg => ({
  distanceMeters, durationMinutes, source: 'distance-matrix', estimated: false,
})

const pair = (a: string, b: string) => `${a}>${b}`

function baseInput(stops: FixtureStop[], settings: Partial<OptimizeSettings> = {}): OptimizeInput {
  return makeFixtureInput(stops, {
    settings: { mode: 'distance', route: 'open', transport: 'mixed', seed: DEFAULT_FIXTURE_SEED, ...settings },
  })
}

function withLeg(input: OptimizeInput, fn: (from: Item, to: Item) => TravelLeg | null): OptimizeInput {
  return { ...input, leg: fn }
}

function ids(result: ReturnType<typeof optimizeItinerary>): string[] {
  return result.order.flatMap(it => it.kind === 'place' ? [it.id] : [])
}

function assertNoMissingOrDuplicates(result: ReturnType<typeof optimizeItinerary>) {
  const output = ids(result)
  assert.equal(new Set(output).size, output.length, '중복 장소가 없어야 한다')
  assert.equal(result.counts.outputPlaces, output.length)
  assert.equal(result.counts.duplicates, 0)
}

test('시간 파싱은 HH:MM만 허용하고 잘못된 값은 null', () => {
  assert.equal(parseTime('09:05'), 545)
  assert.equal(parseTime('9:05'), 545)
  assert.equal(parseTime('24:00'), null)
  assert.equal(parseTime('점심'), null)
})

test('직선 추정은 추정값 표시와 캐시를 지원하고, 아주 가까운 구간은 0분이다', () => {
  clearLegCache()
  const a = { lat: 34.6687, lng: 135.5013 }
  const b = { lat: 34.6873, lng: 135.5259 }
  const near = { lat: 34.66871, lng: 135.50131 }
  const first = estimateLeg(a, b, 'walk')
  const second = estimateLeg(a, b, 'walk')
  assert.ok(first.distanceMeters > 0)
  assert.ok(first.durationMinutes > 0)
  assert.equal(first.source, 'straight-line-estimate')
  assert.equal(first.estimated, true)
  assert.equal(second.cached, true)
  assert.deepEqual(
    { d: first.distanceMeters, t: first.durationMinutes },
    { d: second.distanceMeters, t: second.durationMinutes },
  )
  const zero = estimateLeg(a, near, 'transit')
  assert.equal(zero.distanceMeters, 0)
  assert.equal(zero.durationMinutes, 0)
})

test('최단 거리·최단 시간·추천은 서로 다른 목적식을 쓴다 (제공 행렬)', () => {
  const stops = makeFixtureStops(3, 'random', 300)
  const input = baseInput(stops, { mode: 'distance' })
  // A(원래 첫 장소)에서 C로 바로 가는 도로는 짧지만 시간이 길고,
  // A→B→C는 거리는 길지만 시간이 짧다.
  const matrix = new Map<string, TravelLeg>([
    [pair('f0', 'f1'), leg(1000, 10)],
    [pair('f1', 'f2'), leg(1000, 10)],
    [pair('f1', 'f0'), leg(1000, 10)],
    [pair('f2', 'f1'), leg(500, 20)],
    [pair('f0', 'f2'), leg(500, 20)],
    [pair('f2', 'f0'), leg(500, 20)],
  ])
  const custom = withLeg(input, (from, to) => matrix.get(pair(from.id, to.id)) ?? leg(500, 20))
  const distance = optimizeItinerary({ ...custom, settings: { ...custom.settings, mode: 'distance' } })
  const time = optimizeItinerary({ ...custom, settings: { ...custom.settings, mode: 'time' } })
  const recommended = optimizeItinerary({ ...custom, settings: { ...custom.settings, mode: 'recommended' } })
  assert.deepEqual(ids(distance), ['f0', 'f2', 'f1'])
  assert.deepEqual(ids(time), ['f0', 'f1', 'f2'])
  assert.deepEqual(ids(recommended), ['f0', 'f1', 'f2'])
  assert.equal(distance.after.distanceMeters, 1000)
  assert.equal(time.after.travelMinutes, 20)
  assert.ok(recommended.after.travelMinutes === 20)
})

test('추천 모드의 음식 연속 패널티는 이동 비용이 같을 때만 작동한다', () => {
  const stops = makeFixtureStops(3, 'random', 301).map((s, i) => ({
    ...s,
    cat: i < 2 ? 'restaurant' as const : 'sight' as const,
  }))
  const input = baseInput(stops, { mode: 'recommended' })
  // 세 장소 사이 모든 방향이 같은 비용이면, 음식점 두 곳을 붙이지 않는 순서가 더 좋다.
  const custom = withLeg(input, () => leg(1000, 10))
  const result = optimizeItinerary({ ...custom, settings: { ...custom.settings, mode: 'recommended' } })
  assert.deepEqual(ids(result), ['f0', 'f2', 'f1'])
  assert.equal(result.after.distanceMeters, 2000)
})

test('작은 일정의 최단 거리 결과는 실제 전수 탐색 최적해와 일치한다 (9곳, Held-Karp)', () => {
  const stops = makeFixtureStops(9, 'random', 302)
  const input = baseInput(stops, { mode: 'distance' })
  const result = optimizeItinerary(input)
  assert.equal(result.algorithm, 'held-karp')
  assert.equal(result.after.missingLegs, 0)
  // 독립적으로 9! 순열을 평가해 거리 최소값을 구한다. (최적해 비교용 기준해)
  const d = stops.map((a, i) => stops.map((b, j) => i === j ? 0 : estimateLeg(a, b, 'mixed').distanceMeters))
  const used = Array.from({ length: stops.length }, () => false)
  let best = Number.POSITIVE_INFINITY
  const walk = (last: number, count: number, total: number) => {
    if (total >= best) return
    if (count === stops.length) { best = total; return }
    for (let i = 0; i < stops.length; i++) {
      if (used[i]) continue
      used[i] = true
      walk(i, count + 1, total + (last < 0 ? 0 : d[last][i]))
      used[i] = false
    }
  }
  walk(-1, 0, 0)
  assert.equal(result.after.distanceMeters, Math.round(best))
})

test('최단 거리 모드는 거리를, 최단 시간 모드는 시간을 악화시키지 않는다', () => {
  for (const n of [4, 10, 20, 50]) {
    for (const scenario of ['random', 'zigzag', 'multi-region', 'cluster', 'mixed'] as const) {
      const stops = makeFixtureStops(n, scenario, 400 + n)
      const input = baseInput(stops)
      const distance = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'distance' } })
      const time = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'time' } })
      assert.ok(distance.after.distanceMeters <= distance.before.distanceMeters, `${n}/${scenario} distance`)
      assert.ok(time.after.travelMinutes <= time.before.travelMinutes, `${n}/${scenario} time`)
      assertNoMissingOrDuplicates(distance)
      assertNoMissingOrDuplicates(time)
      assert.equal(distance.after.places, n)
    }
  }
})

test('고정 장소는 원래 슬롯에 남고, 자유 장소의 순서만 바뀐다', () => {
  const stops = makeFixtureStops(6, 'zigzag', 500)
  const input = baseInput(stops)
  const locked = [stops[1].id, stops[4].id]
  const result = optimizeItinerary({ ...input, lockedIds: locked, settings: { ...input.settings, mode: 'distance' } })
  assert.equal(result.counts.fixedPlaces, 2)
  assert.equal(result.order[1].kind === 'place' ? result.order[1].id : '', stops[1].id)
  assert.equal(result.order[4].kind === 'place' ? result.order[4].id : '', stops[4].id)
  assert.equal(result.after.distanceMeters <= result.before.distanceMeters, true)
  assertNoMissingOrDuplicates(result)
})

test('시간이 지정된 장소는 일정 계산 없이 슬롯만 고정된다', () => {
  const stops = makeFixtureStops(5, 'random', 501)
  const input = baseInput(stops)
  const target = stops[2]
  const items = input.items.map(it => it.kind === 'place' && it.id === target.id ? { ...it, time: '12:00' } : it)
  const result = optimizeItinerary({ ...input, items, settings: { ...input.settings, mode: 'distance' } })
  assert.equal(result.order[2].kind === 'place' ? result.order[2].id : '', target.id)
  assert.equal(result.steps.find(s => s.itemId === target.id)?.fixed, true)
})

test('체류 시간은 순서 최적화 결과에 영향을 주지 않는다', () => {
  const stops = makeFixtureStops(5, 'random', 502)
  const input = baseInput(stops)
  const withStay = input.items.map(it => it.kind === 'place' ? { ...it, stay: 999 } : it)
  const a = optimizeItinerary(input)
  const b = optimizeItinerary({ ...input, items: withStay })
  assert.deepEqual(ids(a), ids(b))
  assert.equal(a.after.distanceMeters, b.after.distanceMeters)
})

test('메모와 좌표 없는 장소는 삭제되지 않고 원래 슬롯에 남는다', () => {
  const stops = makeFixtureStops(4, 'random', 503)
  const input = baseInput(stops)
  const memos: Item[] = [
    { id: 'm0', kind: 'memo', text: '아침' },
    ...input.items.slice(0, 2),
    { id: 'unknown', kind: 'place', placeId: 'no-such-place', alias: '좌표 없음' },
    ...input.items.slice(2),
    { id: 'm1', kind: 'memo', text: '저녁' },
  ]
  const result = optimizeItinerary({ ...input, items: memos })
  assert.equal(result.order[0].id, 'm0')
  assert.equal(result.order[3].id, 'unknown')
  assert.equal(result.order[result.order.length - 1].id, 'm1')
  assert.equal(result.counts.missingCoordinates, 1)
  // 좌표 없는 장소도 삭제하지 않고 order 에 남기므로 outputPlaces 는 5 이다.
  assert.equal(result.counts.outputPlaces, 5)
})

test('순환 경로는 출발지 복귀 구간을 포함하고 비순환 경로는 마지막 장소에서 끝난다', () => {
  const stops = makeFixtureStops(5, 'random', 504)
  const input = baseInput(stops)
  const open = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'distance' } })
  const round = optimizeItinerary({
    ...input,
    settings: { ...input.settings, mode: 'distance', route: 'roundTrip', start: FIXTURE_START, end: FIXTURE_END },
  })
  assert.equal(open.route, 'open')
  assert.equal(round.route, 'roundTrip')
  assert.equal(open.after.legs, stops.length - 1)
  assert.equal(round.after.legs, stops.length + 1)
  assert.ok(round.after.distanceMeters <= round.before.distanceMeters)
})

test('출발·도착이 고정된 경우에도 장소를 삭제하거나 중복하지 않는다', () => {
  const stops = makeFixtureStops(10, 'fixed-endpoints', 505)
  const input = makeFixtureInput(stops, {
    settings: { mode: 'time', route: 'roundTrip', start: FIXTURE_START, end: FIXTURE_END },
    lockEndpoints: true,
  })
  const result = optimizeItinerary(input)
  assert.equal(result.counts.outputPlaces, 10)
  assert.equal(result.counts.fixedPlaces, 2)
  assertNoMissingOrDuplicates(result)
  assert.ok(result.after.travelMinutes <= result.before.travelMinutes)
})

test('경로 데이터가 null인 구간은 0으로 바꾸지 않고 최적화를 중단한다', () => {
  const stops = makeFixtureStops(6, 'missing', 506)
  const input = makeFixtureInput(stops, { settings: { mode: 'distance' }, legMode: 'missing' })
  const result = optimizeItinerary(input)
  assert.ok(result.after.missingLegs > 0)
  assert.equal(result.changed, false)
  assert.ok(result.warnings.some(w => w.includes('경로 데이터가 없는')))
  assert.equal(result.after.distanceMeters, result.before.distanceMeters)
})

test('비대칭 행렬은 방향별 거리·시간을 그대로 사용한다', () => {
  const stops = makeFixtureStops(6, 'asymmetric', 507)
  const input = makeFixtureInput(stops, { settings: { mode: 'time' }, legMode: 'asymmetric' })
  const result = optimizeItinerary(input)
  assert.equal(result.after.missingLegs, 0)
  assert.ok(result.after.providedLegs > 0)
  assert.ok(result.after.travelMinutes <= result.before.travelMinutes)
  // 같은 장소 쌍이라도 방향에 따라 시간이 달라지는 행렬이므로, 결과의 각 구간 합이 총 시간과 같아야 한다.
  const sum = result.steps.reduce((acc, s) => acc + (s.legFromPrevious?.durationMinutes ?? 0), 0)
  assert.ok(Math.abs(sum - result.after.travelMinutes) < 0.1)
})

test('이미 최적화된 경로에서는 억지로 다른 순서를 만들지 않는다', () => {
  const stops = makeFixtureStops(4, 'optimized', 508).map(s => ({ ...s, cat: 'sight' as const }))
  const input = baseInput(stops)
  const distance = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'distance' } })
  const time = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'time' } })
  const recommended = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'recommended' } })
  assert.deepEqual(ids(distance), ids(time))
  assert.deepEqual(ids(distance), ids(recommended))
  assert.equal(distance.changed, false)
})

test('50·100곳은 휴리스틱으로 빠르게 계산하고 모든 장소를 보존한다', () => {
  for (const n of [50, 100]) {
    const stops = makeFixtureStops(n, 'random', 509)
    const input = baseInput(stops, { mode: 'recommended' })
    const result = optimizeItinerary(input)
    assert.equal(result.algorithm, 'heuristic')
    assert.equal(result.after.places, n)
    assertNoMissingOrDuplicates(result)
    assert.ok(result.durationMs < 5_000, `${n}곳 ${result.durationMs}ms`)
    assert.ok(result.matrixStats.places === n)
  }
})

test('같은 seed와 입력은 같은 결과를 낸다', () => {
  const stops = makeFixtureStops(30, 'mixed', 510)
  const input = baseInput(stops, { mode: 'recommended', seed: 42 })
  const a = optimizeItinerary(input)
  const b = optimizeItinerary(input)
  assert.deepEqual(ids(a), ids(b))
  assert.equal(a.after.distanceMeters, b.after.distanceMeters)
  assert.equal(a.evaluations, b.evaluations)
})

test('추천 모드도 이동 비용을 악화시키지 않는다', () => {
  const stops = makeFixtureStops(30, 'mixed', 511)
  const input = baseInput(stops)
  const result = optimizeItinerary({ ...input, settings: { ...input.settings, mode: 'recommended' } })
  assert.ok(result.after.distanceMeters <= result.before.distanceMeters)
  assert.ok(result.after.travelMinutes <= result.before.travelMinutes)
  assert.equal(result.counts.duplicates, 0)
})
