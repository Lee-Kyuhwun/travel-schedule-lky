/**
 * @file optimizer.ts — 하루 일정의 장소 순서만 바꾸는 동선 최적화 엔진
 *
 * 역할: 사용자가 이미 추가한 장소를 삭제하거나 다른 일차로 옮기지 않고, 같은 일차 안에서
 *       이동 거리 또는 이동 시간이 가장 짧은 순서를 제안한다.
 * 의존성: `logic.ts`의 Item/PlaceInfo/LatLng 타입과 Haversine 거리 함수만 쓴다.
 * 데이터 흐름: Editor(일차 항목) → optimizeItinerary(순수 계산) → order/메트릭 → 사용자 확인 → 적용.
 * Java 대응: DB·HTTP·React를 모르는 순수 도메인 서비스. 입력 DTO를 받아 결과 DTO를 반환한다.
 *
 * 설계 원칙
 * 1. 체류 시간·대기·식사·휴식·영업시간·하루 종료 시각은 비용에 넣지 않는다.
 *    이 값들은 "일정을 계획"하는 요소이고, 이 엔진은 "이미 정한 장소의 방문 순서"만 다룬다.
 * 2. 장소 카테고리는 추천 모드의 **동점 타이브레이커**로만 쓴다. 이동 비용을 악화시키지 않는다.
 * 3. 고정 장소는 원래 슬롯에 남는다. 시작·도착 지점은 별도 경계로 두고, 순환/비순환을 구분한다.
 * 4. 거리 행렬의 한 구간이라도 null 이면 0으로 바꾸지 않는다. 그 후보는 실행 불가로 표시하고
 *    원래 순서를 유지한다. 0으로 채우면 실제로 없는 이동을 "공짜"로 만드는 버그가 된다.
 * 5. 정확해는 작은 문제에서만 보장한다. 큰 문제는 결정론적 휴리스틱이며 UI에 "근사"라고 표시한다.
 *
 * 정확/근사 선택
 * - 고정 장소 없음, 자유 장소 2~8: 모든 순열을 평가하는 Brute Force.
 * - 고정 장소 없음, 자유 장소 9~14: Held-Karp DP (O(k^2·2^k)).
 * - 고정 장소 있음, 자유 장소 2~10: 고정 슬롯을 유지한 채 모든 자유 순열을 평가하는 Brute Force.
 *   (고정 슬롯을 사이에 둔 채 자유 장소가 서로 자리를 바꿀 수 있어 단순 구간 분해 DP를 쓰지 않는다.)
 * - 그 외: 원래 순서 + 여러 시작점의 Nearest Neighbor + 2-opt/relocate/swap + 결정론적 SA.
 *
 * 거리·시간은 기본적으로 Haversine 직선거리와 이동수단 보정으로 만든 **추정값**이다.
 * `input.leg`/`startLeg`/`endLeg`를 넘기면 실제 Distance Matrix나 고정 테스트 행렬을 그대로 쓸 수 있다.
 * 이 모듈은 fetch/Google SDK/Supabase를 import하지 않으므로 최적화 중 외부 API 호출은 구조적으로 0회다.
 */

import {
  catOf,
  distance,
  type Cat,
  type Item,
  type LatLng,
  type PlaceInfo,
} from './logic.ts'

// ───────────────────────── 공개 타입 (DTO) ─────────────────────────

export type OptimizeMode = 'recommended' | 'distance' | 'time'
export type TransportMode = 'walk' | 'transit' | 'bus' | 'mixed'
export type RouteShape = 'open' | 'roundTrip'
export type AlgorithmName = 'brute-force' | 'held-karp' | 'heuristic'

/** 실제/추정 구간 데이터. `estimated=false`는 외부 Distance Matrix 등에서 온 값이라는 뜻이다. */
export type TravelLeg = {
  distanceMeters: number
  durationMinutes: number
  source: 'straight-line-estimate' | 'distance-matrix' | 'route-api' | 'zero'
  estimated: boolean
}

/** 직선 추정 함수의 반환값. cached 는 세션 캐시 재사용 여부다. */
export type LegEstimate = TravelLeg & { cached: boolean }

export type OptimizeSettings = {
  mode: OptimizeMode
  transport: TransportMode
  /** open = 마지막 장소에서 종료, roundTrip = 출발지로 복귀. */
  route?: RouteShape
  /** 고정 출발 좌표. 없으면 첫 장소에서 시작한다. */
  start?: LatLng | null
  /** 고정 도착 좌표. 없으면 마지막 장소에서 끝난다. */
  end?: LatLng | null
  /** 기존 호출 호환: true 이고 start/route 가 없으면 숙소 출발·복귀(순환)로 본다. */
  useLodging?: boolean
  lodgingStart?: LatLng
  lodgingEnd?: LatLng
  seed?: number
  /**
   * 테스트·벤치마크용 정확 탐색 상한. 0이면 휴리스틱을 강제한다.
   * UI는 이 값을 노출하지 않는다.
   */
  exactLimit?: number
}

export type OptimizeInput = {
  /** 현재 일차의 전체 항목. 메모와 좌표 없는 장소는 원래 슬롯에 남는다. */
  items: Item[]
  coord: (item: Item) => LatLng | null
  info: (item: Item) => PlaceInfo | null
  name?: (item: Item) => string
  /** 순서를 바꾸지 않을 항목 id. `time`이 있는 장소도 자동으로 고정된다. */
  lockedIds?: string[]
  /**
   * 장소 사이의 실제/고정 행렬. null 은 "계산 실패"이며 0으로 대체하지 않는다.
   * 넘기지 않으면 Haversine 추정값을 쓴다.
   */
  leg?: (from: Item, to: Item) => TravelLeg | null
  /** 고정 출발지 → 첫 장소. 생략하면 직선 추정. */
  startLeg?: (to: Item) => TravelLeg | null
  /** 마지막 장소 → 고정 도착지. 생략하면 직선 추정. */
  endLeg?: (from: Item) => TravelLeg | null
  settings: OptimizeSettings
}

export type RouteStep = {
  itemId: string
  placeId: string
  name: string
  cat?: Cat
  fixed: boolean
  /** 이 장소로 오는 구간. 첫 장소이고 고정 출발지가 없으면 null. */
  legFromPrevious: TravelLeg | null
}

export type OptimizerMetrics = {
  distanceMeters: number
  travelMinutes: number
  places: number
  /** 실제로 계산된 구간 수(출발/도착 구간 포함). */
  legs: number
  estimatedLegs: number
  providedLegs: number
  missingLegs: number
  /** 예상값이 하나라도 포함되면 true. */
  estimated: boolean
}

export type ItineraryImprovement = {
  distancePct: number | null
  travelPct: number | null
}

export type OptimizerCounts = {
  inputPlaces: number
  outputPlaces: number
  duplicates: number
  missingCoordinates: number
  fixedPlaces: number
}

export type OptimizerResult = {
  /** 적용할 전체 일차 항목. 길이와 메모 위치가 원본과 같다. */
  order: Item[]
  steps: RouteStep[]
  before: OptimizerMetrics
  after: OptimizerMetrics
  improvement: ItineraryImprovement
  changed: boolean
  warnings: string[]
  algorithm: AlgorithmName
  exact: boolean
  evaluations: number
  durationMs: number
  route: RouteShape
  matrixStats: {
    places: number
    edges: number
    computedEdges: number
    providedEdges: number
    missingEdges: number
    lookups: number
    cacheHitRate: number
  }
  counts: OptimizerCounts
  settings: OptimizeSettings
}

// ───────────────────────── 시간·카테고리 유틸 ─────────────────────────

/** 'HH:MM'을 자정부터 분으로. 시간이 있는 장소는 순서 고정에만 쓰고 비용에는 쓰지 않는다. */
export function parseTime(value?: string): number | null {
  if (!value) return null
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

const isHeavyFood = (cat?: Cat) => cat === 'restaurant' || cat === 'bar'

/** 추천 모드에서만 쓰는 아주 작은 동점 패널티. 이동 비용의 1차 목적을 바꾸지 않는다. */
function categoryTiePenalty(from?: Cat, to?: Cat): number {
  return isHeavyFood(from) && isHeavyFood(to) ? 1 : 0
}

// ───────────────────────── 이동 추정·캐시 ─────────────────────────

const legCache = new Map<string, TravelLeg>()
const LEG_CACHE_LIMIT = 50_000

/** 테스트에서 세션 캐시를 비울 때 사용한다. */
export function clearLegCache() {
  legCache.clear()
}

/**
 * Haversine 직선거리 기반 이동 추정.
 * - 도보: 우회 1.25, 4.5km/h
 * - 지하철: 우회 1.35, 18km/h + 8분(대기·환승)
 * - 버스: 우회 1.40, 13km/h + 6분
 * - 혼합: 1.2km 미만 도보, 이상 지하철
 * - 15km 이상(오사카↔교토·나라): 광역철도 32km/h + 최소 12분
 * 실제 경로 API가 아니므로 항상 estimated=true 이다.
 */
export function estimateLeg(a: LatLng, b: LatLng, mode: TransportMode): LegEstimate {
  const straight = distance(a, b)
  const key = `${mode}|${a.lat.toFixed(4)},${a.lng.toFixed(4)}|${b.lat.toFixed(4)},${b.lng.toFixed(4)}`
  const hit = legCache.get(key)
  if (hit) return { ...hit, cached: true } as LegEstimate
  const actualMode: TransportMode = mode === 'mixed' ? (straight < 1200 ? 'walk' : 'transit') : mode
  const route = actualMode === 'walk' ? { detour: 1.25, speed: 4.5, wait: 0 }
    : actualMode === 'bus' ? { detour: 1.40, speed: 13, wait: 6 }
      : { detour: 1.35, speed: 18, wait: 8 }
  const intercity = straight >= 15_000
  const detour = intercity ? 1.15 : route.detour
  const speed = intercity ? 32 : route.speed
  const wait = intercity ? Math.max(route.wait, 12) : route.wait
  const meters = straight < 20 ? 0 : Math.round(straight * detour)
  const minutes = straight < 20 ? 0 : Math.round((wait + meters / (speed * 1000 / 60)) * 10) / 10
  const value: TravelLeg = { distanceMeters: meters, durationMinutes: minutes, source: 'straight-line-estimate', estimated: true }
  // Map 은 삽입 순서를 유지하므로 가장 오래된 키를 하나 지운다. 무한 메모리 증가 방지.
  if (legCache.size >= LEG_CACHE_LIMIT) {
    const oldest = legCache.keys().next().value
    if (oldest) legCache.delete(oldest)
  }
  legCache.set(key, value)
  return { ...value, cached: false } as LegEstimate
}

// ───────────────────────── 내부 표현 ─────────────────────────

type Stop = {
  itemId: string
  placeId: string
  name: string
  lat: number
  lng: number
  cat?: Cat
  locked: boolean
}

type Matrix = {
  rows: (TravelLeg | null)[][]
  startLegs: (TravelLeg | null)[] | null
  endLegs: (TravelLeg | null)[] | null
  index: Map<string, number>
  get: (i: number, j: number) => TravelLeg | null
  computedEdges: number
  providedEdges: number
  missingEdges: number
  lookups: number
  edges: number
}

type Evaluation = {
  distanceMeters: number
  travelMinutes: number
  objective: number
  categoryPenalty: number
  foundLegs: number
  estimatedLegs: number
  providedLegs: number
  missingLegs: number
  feasible: boolean
  primary: number
  steps: RouteStep[]
}

const ZERO_LEG: TravelLeg = { distanceMeters: 0, durationMinutes: 0, source: 'zero', estimated: false }

/**
 * 한 구간을 목적별 스칼라로 바꾼다.
 * - distance: 거리(m)가 1차, 시간(0.1분)이 2차
 * - time: 시간(0.1분)이 1차, 거리(m)가 2차
 * - recommended: 0.7×시간 + 0.3×(거리×4분/km)을 0.1분 단위로 반올림한 값이 1차.
 *   카테고리 패널티는 1e6 배수보다 작은 하위 자리에만 넣어, 이동 비용이 다르면 절대 순서를 바꾸지 않는다.
 */
function legScore(leg: TravelLeg, mode: OptimizeMode): number {
  const d = Math.max(0, Math.round(leg.distanceMeters))
  const t10 = Math.max(0, Math.round(leg.durationMinutes * 10))
  if (mode === 'distance') return d * 1e7 + t10
  if (mode === 'time') return t10 * 1e9 + d
  // 0.001분 정밀도로 반올림한다. 카테고리 +1은 이보다 훨씬 작은 하위 자리라,
  // 실제 이동 비용이 0.001분이라도 다르면 카테고리가 순서를 뒤집지 못한다.
  const r1000 = Math.max(0, Math.round((0.7 * leg.durationMinutes + 0.3 * (leg.distanceMeters / 250)) * 1000))
  return r1000 * 1e6
}

function edgeScore(a: Stop | null, b: Stop | null, leg: TravelLeg | null, mode: OptimizeMode): number {
  if (!leg) return Number.POSITIVE_INFINITY
  return legScore(leg, mode) + (mode === 'recommended' && a && b ? categoryTiePenalty(a.cat, b.cat) : 0)
}

function addLeg(e: Evaluation, leg: TravelLeg | null, from: Stop | null, to: Stop | null, mode: OptimizeMode) {
  if (!leg) {
    e.missingLegs++
    e.feasible = false
    e.objective = Number.POSITIVE_INFINITY
    return
  }
  e.distanceMeters += leg.distanceMeters
  e.travelMinutes += leg.durationMinutes
  e.foundLegs++
  if (leg.estimated) e.estimatedLegs++
  else e.providedLegs++
  if (mode === 'recommended' && from && to) e.categoryPenalty += categoryTiePenalty(from.cat, to.cat)
  e.objective += edgeScore(from, to, leg, mode)
}

function evalPrimary(e: Evaluation, mode: OptimizeMode): number {
  if (mode === 'distance') return e.distanceMeters
  if (mode === 'time') return Math.round(e.travelMinutes * 10)
  return Math.round((0.7 * e.travelMinutes + 0.3 * (e.distanceMeters / 250)) * 1000)
}

function emptyEvaluation(): Evaluation {
  return {
    distanceMeters: 0, travelMinutes: 0, objective: 0, categoryPenalty: 0,
    foundLegs: 0, estimatedLegs: 0, providedLegs: 0, missingLegs: 0,
    feasible: true, primary: 0, steps: [],
  }
}

function toMetrics(e: Evaluation): OptimizerMetrics {
  return {
    distanceMeters: Math.round(e.distanceMeters),
    travelMinutes: Math.round(e.travelMinutes * 10) / 10,
    places: e.steps.length,
    legs: e.foundLegs,
    estimatedLegs: e.estimatedLegs,
    providedLegs: e.providedLegs,
    missingLegs: e.missingLegs,
    estimated: e.estimatedLegs > 0,
  }
}

// ───────────────────────── 입력 → Stop ─────────────────────────

function asStop(it: Item, input: OptimizeInput, lockedIds: Set<string>): Stop | null {
  if (it.kind !== 'place') return null
  const point = input.coord(it)
  if (!point) return null
  const info = input.info(it)
  const name = input.name?.(it) ?? it.alias ?? info?.name ?? '장소'
  return {
    itemId: it.id,
    placeId: it.placeId,
    name,
    lat: point.lat,
    lng: point.lng,
    ...(info?.cat ? { cat: info.cat } : {}),
    // `time` 은 예약 시간표가 아니라 "이 장소의 현재 슬롯을 고정"하는 신호로만 쓴다.
    locked: lockedIds.has(it.id) || parseTime(it.time) != null,
  }
}

/** 자유 장소를 고정 슬롯에 채운다. 메모/좌표 없음/고정 항목은 원래 인덱스 그대로다. */
function fillSlots(items: Item[], freeSlots: number[], freeOrder: Stop[]): Item[] {
  const out = items.slice()
  const byId = new Map(items.map(it => [it.id, it]))
  for (let k = 0; k < freeSlots.length; k++) {
    const stop = freeOrder[k]
    const item = stop ? byId.get(stop.itemId) : undefined
    if (item) out[freeSlots[k]] = item
  }
  return out
}

// ───────────────────────── 목적별 평가 ─────────────────────────

/**
 * 후보 순서 하나를 평가한다. 순서 배열은 장소만 담고, 메모는 이미 제외된 상태다.
 * 구간이 null 이면 0으로 대체하지 않고 missingLegs/feasible=false 로 남긴다.
 */
function evaluate(
  route: Stop[],
  matrix: Matrix,
  mode: OptimizeMode,
  withSteps = false,
): Evaluation {
  const e = emptyEvaluation()
  let prev: Stop | null = null
  for (let i = 0; i < route.length; i++) {
    const stop = route[i]
    const si = matrix.index.get(stop.itemId) ?? -1
    let leg: TravelLeg | null = null
    if (prev) {
      const pi = matrix.index.get(prev.itemId) ?? -1
      leg = matrix.get(pi, si)
    } else if (matrix.startLegs) {
      leg = matrix.startLegs[si] ?? null
    }
    // 출발지가 없고 첫 장소라면 '구간 없음'이 정상이다. 그 외 null 은 실패다.
    if (prev || matrix.startLegs) addLeg(e, leg, prev, stop, mode)
    if (withSteps) {
      e.steps.push({
        itemId: stop.itemId,
        placeId: stop.placeId,
        name: stop.name,
        ...(stop.cat ? { cat: stop.cat } : {}),
        fixed: stop.locked,
        legFromPrevious: leg,
      })
    }
    prev = stop
  }
  if (route.length && matrix.endLegs) {
    const last = route[route.length - 1]
    const li = matrix.index.get(last.itemId) ?? -1
    // 도착지에는 카테고리가 없으므로 from/to 를 둘 다 넘기지 않는다. (같은 장소끼리 음식점 패널티가 붙는 버그 방지)
    addLeg(e, matrix.endLegs[li] ?? null, null, null, mode)
  }
  e.primary = evalPrimary(e, mode)
  if (!e.feasible) e.objective = Number.POSITIVE_INFINITY
  return e
}

// ───────────────────────── 거리 행렬 ─────────────────────────

function buildMatrix(
  stops: Stop[],
  input: OptimizeInput,
  start: LatLng | null,
  end: LatLng | null,
  itemsById: Map<string, Item>,
): Matrix {
  const n = stops.length
  const rows: (TravelLeg | null)[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => null))
  let computedEdges = 0
  let providedEdges = 0
  let missingEdges = 0
  const count = (leg: TravelLeg | null, custom: boolean) => {
    if (!leg) { missingEdges++; return }
    if (custom) providedEdges++
    else if (leg.estimated) computedEdges++
    else providedEdges++
  }
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) { rows[i][j] = ZERO_LEG; continue }
      const fromItem = itemsById.get(stops[i].itemId)
      const toItem = itemsById.get(stops[j].itemId)
      const custom = input.leg && fromItem && toItem ? input.leg(fromItem, toItem) : null
      const leg = custom ?? (input.leg ? null : estimateLeg(stops[i], stops[j], input.settings.transport))
      rows[i][j] = leg
      count(leg, !!custom)
    }
  }
  const startLegs = start
    ? stops.map(s => {
      const item = itemsById.get(s.itemId)
      const custom = input.startLeg && item ? input.startLeg(item) : null
      const leg = custom ?? (input.startLeg ? null : estimateLeg(start, s, input.settings.transport))
      count(leg, !!custom)
      return leg
    })
    : null
  const endLegs = end
    ? stops.map(s => {
      const item = itemsById.get(s.itemId)
      const custom = input.endLeg && item ? input.endLeg(item) : null
      const leg = custom ?? (input.endLeg ? null : estimateLeg(s, end, input.settings.transport))
      count(leg, !!custom)
      return leg
    })
    : null
  const index = new Map(stops.map((s, i) => [s.itemId, i]))
  const matrix: Matrix = {
    rows, startLegs, endLegs, index,
    computedEdges, providedEdges, missingEdges, lookups: 0,
    edges: n * n + (start ? n : 0) + (end ? n : 0),
    get: (i, j) => {
      matrix.lookups++
      if (i < 0 || j < 0 || i === j) return ZERO_LEG
      return rows[i][j]
    },
  }
  return matrix
}

// ───────────────────────── 정확 탐색 ─────────────────────────

/**
 * 고정 장소가 있을 때 자유 장소의 모든 순열을 평가한다.
 * 고정 슬롯은 fillSlots/routeOf 가 원래 위치에 남기므로, 자유 장소가 고정 장소를
 * 사이에 두고 서로 자리를 바꾸는 경우도 정확히 포함된다.
 */
function bruteForceOrder(
  free: Stop[],
  routeOf: (order: Stop[]) => Stop[],
  matrix: Matrix,
  mode: OptimizeMode,
  initial: Evaluation,
): { order: Stop[]; evaluation: Evaluation; evaluations: number } {
  let bestOrder = free.slice()
  let best = initial
  let evaluations = 0
  const used = Array.from({ length: free.length }, () => false)
  const current: Stop[] = []
  const visit = () => {
    if (current.length === free.length) {
      const ev = evaluate(routeOf(current), matrix, mode)
      evaluations++
      if (ev.feasible && ev.objective < best.objective) {
        best = ev
        bestOrder = current.slice()
      }
      return
    }
    for (let i = 0; i < free.length; i++) {
      if (used[i]) continue
      used[i] = true
      current.push(free[i])
      visit()
      current.pop()
      used[i] = false
    }
  }
  visit()
  return { order: bestOrder, evaluation: best, evaluations }
}

/**
 * 고정 장소가 없을 때의 Held-Karp. 시작/도착 경계를 더미 노드로 다룬다.
 * open route 는 시작 또는 끝이 자유로울 수 있고, round trip 은 start=end 로 들어온다.
 * 반환값의 order 는 free 배열의 인덱스를 실제 Stop 으로 바꾼 순서다.
 */
function heldKarpOrder(
  free: Stop[],
  matrix: Matrix,
  mode: OptimizeMode,
  hasStart: boolean,
  hasEnd: boolean,
): { order: Stop[]; evaluations: number } | null {
  const k = free.length
  if (k === 0) return { order: [], evaluations: 0 }
  if (k === 1) return { order: [free[0]], evaluations: 1 }
  const size = (1 << k) * k
  const dp = new Float64Array(size).fill(Number.POSITIVE_INFINITY)
  const parent = new Int16Array(size).fill(-1)
  const idx = free.map(s => matrix.index.get(s.itemId) ?? -1)
  const startCost = (i: number): number => {
    if (!hasStart) return 0
    return edgeScore(null, free[i], matrix.startLegs?.[idx[i]] ?? null, mode)
  }
  const endCost = (i: number): number => {
    if (!hasEnd) return 0
    const leg = matrix.endLegs?.[idx[i]] ?? null
    if (!leg) return Number.POSITIVE_INFINITY
    // 도착 경계에는 장소 카테고리가 없으므로 순수 이동 비용만 더한다.
    return legScore(leg, mode)
  }
  const between = (i: number, j: number): number => {
    const leg = matrix.get(idx[i], idx[j])
    return edgeScore(free[i], free[j], leg, mode)
  }
  for (let i = 0; i < k; i++) {
    const s = startCost(i)
    if (Number.isFinite(s)) dp[(1 << i) * k + i] = s
  }
  const full = (1 << k) - 1
  let evaluations = 0
  for (let mask = 1; mask <= full; mask++) {
    for (let last = 0; last < k; last++) {
      if (!(mask & (1 << last))) continue
      const base = dp[mask * k + last]
      if (!Number.isFinite(base)) continue
      for (let next = 0; next < k; next++) {
        if (mask & (1 << next)) continue
        const add = between(last, next)
        if (!Number.isFinite(add)) continue
        evaluations++
        const nm = mask | (1 << next)
        const cand = base + add
        if (cand < dp[nm * k + next]) {
          dp[nm * k + next] = cand
          parent[nm * k + next] = last
        }
      }
    }
  }
  let bestLast = -1
  let bestCost = Number.POSITIVE_INFINITY
  for (let i = 0; i < k; i++) {
    const base = dp[full * k + i]
    if (!Number.isFinite(base)) continue
    const total = base + endCost(i)
    if (total < bestCost) { bestCost = total; bestLast = i }
  }
  if (bestLast < 0 || !Number.isFinite(bestCost)) return null
  const orderIdx: number[] = []
  let mask = full
  let cur = bestLast
  while (cur >= 0) {
    orderIdx.push(cur)
    const p = parent[mask * k + cur]
    mask ^= 1 << cur
    cur = p
  }
  orderIdx.reverse()
  return { order: orderIdx.map(i => free[i]), evaluations }
}

/** 목적 함수가 같은지(부동소수 오차 포함) 비교한다. */
function isBetter(a: Evaluation, b: Evaluation): boolean {
  return a.feasible && (!b.feasible || a.objective < b.objective)
}

// ───────────────────────── 휴리스틱 ─────────────────────────

// 결정론적 LCG. Math.random 을 쓰지 않아 같은 seed/입력이면 같은 결과가 나온다.
function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 좌표가 아니라 주어진 행렬의 비용으로 다음 장소를 선택한다(비대칭 행렬도 지원). */
function nearestOrder(
  free: Stop[],
  matrix: Matrix,
  start: LatLng | null,
  first: Stop | null,
  mode: OptimizeMode,
): Stop[] {
  const left = free.slice()
  const out: Stop[] = []
  let prev: Stop | null = null
  if (first) {
    const at = left.findIndex(s => s.itemId === first.itemId)
    if (at >= 0) { out.push(left.splice(at, 1)[0]); prev = first }
  }
  while (left.length) {
    let best = 0
    let bestScore = Number.POSITIVE_INFINITY
    for (let i = 0; i < left.length; i++) {
      const si = matrix.index.get(left[i].itemId) ?? -1
      const leg = prev
        ? matrix.get(matrix.index.get(prev.itemId) ?? -1, si)
        : (start ? matrix.startLegs?.[si] ?? null : ZERO_LEG)
      const score = edgeScore(prev, left[i], leg, mode)
      if (score < bestScore) { bestScore = score; best = i }
    }
    if (!Number.isFinite(bestScore)) break
    const pick = left.splice(best, 1)[0]
    out.push(pick)
    prev = pick
  }
  // 행렬 일부가 없더라도 누락 장소를 버리지 않는다. 평가에서 missing 으로 처리된다.
  if (out.length < free.length) out.push(...left)
  return out
}

/**
 * 큰 문제용. 원래 순서와 여러 시작점 NN을 초기해로 두고,
 * 2-opt·relocate·swap local search 후 결정론적 SA로 지역 최적을 탈출한다.
 */
function heuristicOrder(
  free: Stop[],
  matrix: Matrix,
  routeOf: (order: Stop[]) => Stop[],
  mode: OptimizeMode,
  start: LatLng | null,
  initial: Evaluation,
  seed: number,
): { order: Stop[]; evaluation: Evaluation; evaluations: number } {
  let evaluations = 0
  let bestOrder = free.slice()
  let best = initial
  const evalOrder = (order: Stop[]) => {
    const ev = evaluate(routeOf(order), matrix, mode)
    evaluations++
    if (isBetter(ev, best)) { best = ev; bestOrder = order.slice() }
    return ev
  }

  // 초기해 1: 원래 순서.
  evalOrder(free)
  // 초기해 2: 시작점이 있으면 그 곳에서 NN, 없으면 앞쪽 여러 장소를 각각 시작점으로 시도.
  if (free.length > 1) {
    if (start) evalOrder(nearestOrder(free, matrix, start, null, mode))
    else {
      const starts = free.slice(0, Math.min(8, free.length))
      for (const s of starts) evalOrder(nearestOrder(free, matrix, null, s, mode))
    }
  }

  let currentOrder = bestOrder.slice()
  let current = best
  const n = free.length
  const budget = n > 60 ? 9_000 : n > 30 ? 20_000 : 60_000
  const rounds = 3

  // 2-opt는 구간을 뒤집고, relocate는 한 장소를 다른 위치로 옮기며, swap은 두 장소를 교환한다.
  for (let round = 0; round < rounds && evaluations < budget; round++) {
    let improved = false
    for (let i = 0; i < n - 1 && evaluations < budget; i++) {
      for (let j = i + 1; j < n && evaluations < budget; j++) {
        const next = currentOrder.slice(0, i).concat(currentOrder.slice(i, j + 1).reverse(), currentOrder.slice(j + 1))
        const ev = evalOrder(next)
        if (isBetter(ev, current)) { current = ev; currentOrder = next; improved = true }
      }
    }
    for (let i = 0; i < n && evaluations < budget; i++) {
      for (let j = 0; j < n && evaluations < budget; j++) {
        if (i === j) continue
        const next = currentOrder.slice()
        const [moved] = next.splice(i, 1)
        next.splice(j, 0, moved)
        const ev = evalOrder(next)
        if (isBetter(ev, current)) { current = ev; currentOrder = next; improved = true }
      }
    }
    // swap은 relocate와 별도로 두어 2-opt가 못 잡는 두 점 교환을 찾는다.
    for (let i = 0; i < n - 1 && evaluations < budget; i++) {
      for (let j = i + 1; j < n && evaluations < budget; j++) {
        const next = currentOrder.slice()
        ;[next[i], next[j]] = [next[j], next[i]]
        const ev = evalOrder(next)
        if (isBetter(ev, current)) { current = ev; currentOrder = next; improved = true }
      }
    }
    if (!improved) break
  }

  // 담금질: 나쁜 이동도 확률적으로 받아 지역 최적에서 탈출한다. seed 고정.
  const random = rng(seed)
  const iterations = Math.min(5_000, Math.max(800, n * 45))
  const saStart = currentOrder.slice()
  let saOrder = saStart
  let saScore = current.objective
  let temp = Math.max(1, 10 / Math.max(1, n / 10))
  for (let it = 0; it < iterations && evaluations < budget; it++) {
    const a = Math.floor(random() * n)
    let b = Math.floor(random() * n)
    if (a === b) b = (b + 1) % n
    const next = saOrder.slice()
    if (random() < 0.55) [next[a], next[b]] = [next[b], next[a]]
    else {
      const [moved] = next.splice(a, 1)
      next.splice(b, 0, moved)
    }
    const ev = evalOrder(next)
    const delta = ev.objective - saScore
    if (Number.isFinite(delta) && (delta < 0 || Math.exp(-delta / Math.max(0.001, temp)) > random())) {
      saOrder = next
      saScore = ev.objective
    }
    temp *= 0.996
  }
  return { order: bestOrder, evaluation: best, evaluations }
}

// ───────────────────────── 시작/도착 경계 ─────────────────────────

function resolveRoute(settings: OptimizeSettings): {
  start: LatLng | null
  end: LatLng | null
  route: RouteShape
  warnings: string[]
} {
  const warnings: string[] = []
  const start = settings.start ?? (settings.useLodging ? settings.lodgingStart ?? null : null)
  let route: RouteShape = settings.route ?? (settings.useLodging ? 'roundTrip' : 'open')
  let end = settings.end ?? null
  if (route === 'roundTrip') {
    if (!start) {
      warnings.push('순환 경로는 출발지가 있어야 해요. 마지막 장소에서 끝나는 비순환 경로로 계산했어요.')
      route = 'open'
    } else {
      end = end ?? settings.lodgingEnd ?? settings.lodgingStart ?? start
    }
  }
  return { start, end, route, warnings }
}

// ───────────────────────── 공개 진입점 ─────────────────────────

export function optimizeItinerary(input: OptimizeInput): OptimizerResult {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const settings = input.settings
  const mode = settings.mode
  const locked = new Set(input.lockedIds ?? [])
  const warnings: string[] = []
  const itemsById = new Map(input.items.map(it => [it.id, it]))
  const allStops = input.items.flatMap(it => {
    const s = asStop(it, input, locked)
    return s ? [s] : []
  })
  const stopById = new Map(allStops.map(s => [s.itemId, s]))
  const freeSlots: number[] = []
  input.items.forEach((it, i) => {
    const s = it.kind === 'place' ? stopById.get(it.id) : undefined
    if (s && !s.locked) freeSlots.push(i)
  })
  const freeStops = freeSlots.flatMap(i => {
    const s = stopById.get(input.items[i].id)
    return s ? [s] : []
  })
  const slotStops = input.items.map(it => stopById.get(it.id) ?? null)
  const freeSlotSet = new Set(freeSlots)
  const routeOf = (freeOrder: Stop[]): Stop[] => {
    const route: Stop[] = []
    let k = 0
    for (let i = 0; i < slotStops.length; i++) {
      if (freeSlotSet.has(i)) {
        if (k < freeOrder.length) route.push(freeOrder[k++])
      } else if (slotStops[i]) route.push(slotStops[i]!)
    }
    return route
  }
  const allRoute = routeOf(freeStops)
  const endpoints = resolveRoute(settings)
  warnings.push(...endpoints.warnings)
  const matrix = buildMatrix(allStops, input, endpoints.start, endpoints.end, itemsById)
  const originalEv = evaluate(allRoute, matrix, mode, true)
  const before = toMetrics(originalEv)

  let bestOrder = freeStops.slice()
  let bestEv = originalEv
  let algorithm: AlgorithmName = 'brute-force'
  let evaluations = 1

  if (freeStops.length > 1) {
    const lockedCount = allStops.length - freeStops.length
    const exactLimit = Math.max(0, settings.exactLimit ?? (lockedCount ? 10 : 14))
    if (exactLimit > 0 && freeStops.length <= exactLimit) {
      if (lockedCount > 0) {
        // 고정 슬롯을 유지한 전수 탐색. 고정 장소가 자유 장소 사이를 가르는 모델에서도 정확하다.
        algorithm = 'brute-force'
        const brute = bruteForceOrder(freeStops, routeOf, matrix, mode, {
          ...originalEv,
          // originalEv 는 전체 경로 기준. 비교 기준이 후보보다 크면 첫 후보가 선택된다.
        })
        bestOrder = brute.order
        bestEv = brute.evaluation
        evaluations += brute.evaluations
      } else if (freeStops.length <= 8) {
        algorithm = 'brute-force'
        const brute = bruteForceOrder(freeStops, routeOf, matrix, mode, {
          ...originalEv,
        })
        bestOrder = brute.order
        bestEv = brute.evaluation
        evaluations += brute.evaluations
      } else {
        algorithm = 'held-karp'
        const hk = heldKarpOrder(freeStops, matrix, mode, !!endpoints.start, !!endpoints.end)
        if (hk) {
          const order = hk.order
          const ev = evaluate(routeOf(order), matrix, mode)
          evaluations += hk.evaluations
          if (ev.feasible) { bestOrder = order; bestEv = ev }
        }
      }
    } else {
      algorithm = 'heuristic'
      const h = heuristicOrder(freeStops, matrix, routeOf, mode, endpoints.start, originalEv, settings.seed ?? 20261128)
      bestOrder = h.order
      bestEv = h.evaluation
      evaluations += h.evaluations
    }
  }

  // 원래 순서가 더 좋거나, 후보/원본에 경로 누락이 있으면 절대 "개선"을 주장하지 않는다.
  // 원본에 누락 구간이 있으면 비교 기준 자체가 불완전하므로, 후보가 그럴듯해도 적용하지 않는다.
  const finalFree = originalEv.feasible && bestEv.feasible && isBetter(bestEv, originalEv) ? bestOrder : freeStops
  const finalEv = finalFree === bestOrder && bestEv.feasible
    ? evaluate(routeOf(finalFree), matrix, mode, true)
    : evaluate(allRoute, matrix, mode, true)
  const after = toMetrics(finalEv)
  const order = fillSlots(input.items, freeSlots, finalFree)
  const changed = order.some((it, i) => it.id !== input.items[i]?.id)

  if (originalEv.missingLegs > 0 || finalEv.missingLegs > 0) {
    warnings.push(`경로 데이터가 없는 구간이 ${Math.max(originalEv.missingLegs, finalEv.missingLegs)}개 있어 순서를 바꾸지 않았어요. 0으로 처리하지 않습니다.`)
  } else if (freeStops.length > 0 && finalEv.feasible) {
    if (algorithm === 'heuristic') warnings.push('큰 일정이라 근사해를 계산했어요. 최적해를 보장하지 않습니다.')
    if (changed) warnings.push('장소의 개수와 일차는 그대로 두고 순서만 바꿨어요.')
  }
  const inputPlaces = input.items.filter(it => it.kind === 'place').length
  const outputPlaceItems = order.filter(it => it.kind === 'place')
  const outputIds = outputPlaceItems.map(it => it.id)
  const counts: OptimizerCounts = {
    inputPlaces,
    outputPlaces: outputPlaceItems.length,
    duplicates: outputPlaceItems.length - new Set(outputIds).size,
    missingCoordinates: inputPlaces - allStops.length,
    fixedPlaces: allStops.length - freeStops.length,
  }
  const durationMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started) * 10) / 10
  const comparable = before.missingLegs === 0 && after.missingLegs === 0
  const pct = (from: number, to: number) => comparable && from > 0 ? Math.round((from - to) / from * 1000) / 10 : null
  return {
    order,
    steps: finalEv.steps,
    before,
    after,
    improvement: { distancePct: pct(before.distanceMeters, after.distanceMeters), travelPct: pct(before.travelMinutes, after.travelMinutes) },
    changed,
    warnings: [...new Set(warnings)],
    algorithm,
    exact: algorithm !== 'heuristic',
    evaluations,
    durationMs,
    route: endpoints.route,
    matrixStats: {
      places: allStops.length,
      edges: matrix.edges,
      computedEdges: matrix.computedEdges,
      providedEdges: matrix.providedEdges,
      missingEdges: matrix.missingEdges,
      lookups: matrix.lookups,
      cacheHitRate: matrix.edges ? Math.round((1 - matrix.computedEdges / Math.max(1, matrix.edges)) * 1000) / 10 : 0,
    },
    counts,
    settings: {
      ...settings,
      route: endpoints.route,
      ...(endpoints.start ? { start: endpoints.start } : {}),
      ...(endpoints.end ? { end: endpoints.end } : {}),
    },
  }
}

export const optimizerMeta = {
  exactLimitWithoutFixed: 14,
  exactLimitWithFixed: 10,
  bruteForceLimit: 8,
  description: '8곳 이하 Brute Force · 9~14곳 Held-Karp · 고정 10곳 이하 Brute Force · 그 외 NN+2-opt+relocate+swap+SA',
  catLabel: (cat?: Cat) => catOf(cat)?.label ?? '장소',
}
