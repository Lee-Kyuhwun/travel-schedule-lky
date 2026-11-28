/**
 * @file optimizer.legacy.ts — 과거 동선 최적화 엔진의 비교용 스냅샷
 *
 * 주의: 앱 코드는 이 파일을 import하지 않는다. `scripts/bench-optimizer.mjs`가
 *       개선 전/후 비교 기준을 재현할 때만 사용한다. 새 기능은 optimizer.ts를 고친다.
 *
 * @file optimizer.ts — 하루 일정 동선 최적화 엔진 (UI·API와 분리된 순수 함수)
 *
 * 역할: 장소 목록과 좌표를 받아 ① 이동 거리 ② 이동 시간 ③ 권장 시간대 ④ 식사 연속성
 *       ⑤ 지역 묶음 ⑥ 숙소 출발·복귀 ⑦ 고정 시간/예약을 함께 평가하고 방문 순서를 제안한다.
 * 의존성: `logic.ts`의 Item/PlaceInfo/LatLng/OpenPeriod 타입과 직선거리 함수만 쓴다.
 * 데이터 흐름: Editor(일정) → optimizeItinerary(순수 계산) → order/메트릭 → 사용자 확인 → 적용.
 * Java 대응: @Service 없는 순수 도메인 서비스. 입력 DTO를 받아 결과 DTO를 반환하고
 *            DB·네트워크·React에 의존하지 않는다. 그래서 node:test로 그대로 검증할 수 있다.
 *
 * 알고리즘 선택
 * - 자유 장소 8곳 이하: 모든 순열을 평가하는 exact 탐색. 하루 일정 규모에서는 8! = 40,320이라
 *   사용자가 기다릴 수 있는 시간 안에 전역 최적해를 보장한다.
 * - 9곳 이상: Nearest Neighbor로 여러 초기해를 만든 뒤 2-opt(구간 뒤집기) · relocate(한 곳 이동)
 *   · swap(두 곳 교환) · 결정론적 Simulated Annealing으로 개선한다. TSPTW/다목적 비용은
 *   정확해도 현실적인 시간에 풀기 어렵기 때문에, 실제 여행 앱에서 널리 쓰는 메타휴리스틱 조합이다.
 * - 거리 행렬은 O(n²)로 한 번만 만들고, 후보 해 평가는 O(n)이다.
 *
 * 주의: 실제 길찾기 API를 호출하지 않는다. 이동 시간은 직선거리×우회계수÷속도로 추정하며
 *       결과에 `estimated: true`로 표시한다. 정규 영업시간은 상세 카드에서 미리 받아 둔
 *       `regularOpeningHours`가 있을 때만 Hard Constraint로 쓰고, 없으면 '미확인'으로 남긴다.
 */

import {
  catOf,
  distance,
  type Cat,
  type Cuisine,
  type Item,
  type LatLng,
  type OpenPeriod,
  type PlaceInfo,
} from './logic.ts'

// ───────────────────────── 공개 타입 (DTO) ─────────────────────────

/** 사용자가 고르는 최적화 목적. 가중치 프리셋과 이름이 1:1 대응한다. */
export type OptimizeMode = 'recommended' | 'distance' | 'time' | 'relaxed'

/** 이동 수단. 실제 경로 API가 없으므로 거리 보정·속도·대기 시간만 바꾼다. */
export type TransportMode = 'walk' | 'transit' | 'bus' | 'mixed'

/**
 * 다목적 비용의 가중치.
 * 값이 클수록 그 요소를 더 강하게 피한다. 모든 값은 0 이상이며 합이 1일 필요는 없다.
 * Java로 치면 `record Weights(double distance, ...)`에 해당한다.
 */
export type OptimizerWeights = {
  /** 총이동 거리 (km) */
  distance: number
  /** 총이동 시간 (분) */
  travelTime: number
  /** 권장 시간대·영업시간·대기 (분) */
  timing: number
  /** 식사 연속·식사 간격·같은 카테고리 반복 */
  variety: number
  /** 동일 지역 묶음·왕복/백트래킹 */
  area: number
  /** 장시간 활동 뒤 휴식 부족 */
  rest: number
}

/** 모드별 기본 가중치. 거리 최소 모드는 거리, 시간 최소 모드는 이동 시간에 무게를 준다. */
export const MODE_WEIGHTS: Record<OptimizeMode, OptimizerWeights> = {
  recommended: { distance: 0.30, travelTime: 0.25, timing: 0.20, variety: 0.15, area: 0.10, rest: 0.05 },
  distance: { distance: 0.65, travelTime: 0.15, timing: 0.07, variety: 0.05, area: 0.08, rest: 0.00 },
  time: { distance: 0.20, travelTime: 0.55, timing: 0.12, variety: 0.05, area: 0.08, rest: 0.00 },
  relaxed: { distance: 0.20, travelTime: 0.22, timing: 0.20, variety: 0.15, area: 0.13, rest: 0.10 },
}

export type OptimizeSettings = {
  mode: OptimizeMode
  /** 하루 시작 시각 (자정부터 분). 09:00 = 540 */
  startMinute: number
  /** 하루 종료 시각 (분). 21:00 = 1260 */
  endMinute: number
  transport: TransportMode
  /** 숙소 좌표가 있을 때 출발·복귀 동선을 비용에 포함할지 */
  useLodging: boolean
  /** 숙소 출발 좌표. 없으면 첫 장소에서 시작한다. */
  lodgingStart?: LatLng
  /** 숙소 복귀 좌표. 없으면 lodgingStart를 다시 쓴다. */
  lodgingEnd?: LatLng
  /** 여행 일차의 요일 (0=일요일). 정규 영업시간 판정에만 쓴다. */
  weekday: number
  /** 사용자 정의 가중치. 일부만 넘기면 모드 기본값과 병합한다. */
  weights?: Partial<OptimizerWeights>
  /** 결정론적 난수 시드. 같은 입력이면 같은 결과가 나온다. */
  seed?: number
}

export type OptimizeInput = {
  /** 현재 일차의 전체 항목 (메모 포함). 메모·좌표 없는 항목은 제자리에 고정된다. */
  items: Item[]
  /** 항목의 좌표. 상세 캐시 또는 DB L2 좌표에서 온다. */
  coord: (item: Item) => LatLng | null
  /** 항목의 장소 정보. 없으면 이름/카테고리 없이 좌표만으로 평가한다. */
  info: (item: Item) => PlaceInfo | null
  /** 선택: 상세 카드에서 이미 받아 둔 정규 영업시간. 새 API 호출을 하지 않는다. */
  opening?: (item: Item) => OpenPeriod[] | undefined
  /** 표시용 이름. 없으면 별칭/기본값을 쓴다. */
  name?: (item: Item) => string
  /** 순서를 바꾸지 않을 항목 id. 시간이 지정된 항목은 자동으로 고정된다. */
  lockedIds?: string[]
  settings: OptimizeSettings
}

export type OptimizerMetrics = {
  /** 숙소 출발→마지막 장소→숙소 복귀까지의 추정 거리 (m) */
  distanceMeters: number
  /** 이동 시간 합 (분, 소수) */
  travelMinutes: number
  /** 시간대에 맞추기 위해 기다린 시간 (분) */
  waitMinutes: number
  /** 장소 체류 시간 합 (분) */
  visitMinutes: number
  /** 하루 시작부터 귀가까지 (분) */
  totalMinutes: number
  /** 마지막 장소/귀가 시각 (분) */
  endMinute: number
  /** 권장 시간대를 벗어난 정도의 합 (분) */
  windowPenaltyMinutes: number
  /** 사용자가 지정한 시간보다 늦은 정도의 합 (분) — Hard 위반 */
  fixedLateMinutes: number
  /** 설정한 종료 시각을 넘긴 정도 (분) — Hard 위반에 가까운 큰 패널티 */
  overEndMinutes: number
  /** 확인된 정규 영업시간을 위반한 장소 수 — Hard 위반 */
  openingViolations: number
  /** 영업시간을 확인하지 못한 장소 수 (제약 아님, 표시용) */
  unknownHours: number
  /** 음식점·술집이 연속 배치된 횟수 */
  foodRuns: number
  /** 식사 간격이 150분 미만인 횟수 */
  mealGapViolations: number
  /** 같은 카테고리가 연속된 횟수 (음식 외) */
  categoryRepeats: number
  /** 지역이 바뀐 횟수 */
  areaSwitches: number
  /** A→B→A 형태의 불필요한 왕복으로 추정한 거리 (km) */
  backtrackKm: number
  /** 장시간 활동으로 휴식이 부족하다고 본 정도 (분) */
  restPenaltyMinutes: number
  /** 항상 true: 실제 경로가 아닌 추정치 */
  estimated: true
  /** 계산된 비용 (낮을수록 좋음). UI에는 노출하지 않는다. */
  score: number
}

export type ScheduledStop = {
  itemId: string
  placeId: string
  name: string
  cat?: Cat
  /** 권장 시간대 라벨 (아침·점심·관광 등) */
  profileLabel: string
  startMinute: number
  endMinute: number
  stayMinutes: number
  waitMinutes: number
  fixedTime: boolean
  /** 권장 시간대 안에 시작했는지 */
  inWindow: boolean
  /** 영업시간 판정: known(확인됨) / unknown(미확인) / closed(위반) */
  hours: 'known' | 'unknown' | 'closed'
  /** 검색 시점에 영업 종료였는지 (미래 일정의 영업 여부는 아님) */
  currentlyClosed: boolean
}

export type ItineraryImprovement = {
  distancePct: number | null
  travelPct: number | null
  totalPct: number | null
  waitDeltaMinutes: number
}

export type OptimizerResult = {
  /** 적용할 전체 일차 항목 (메모 포함, 길이 동일) */
  order: Item[]
  /** 최적화된 순서의 예상 시간표 */
  stops: ScheduledStop[]
  before: OptimizerMetrics
  after: OptimizerMetrics
  improvement: ItineraryImprovement
  /** 원래 순서와 달라졌는지 */
  changed: boolean
  warnings: string[]
  /** exact = 전수 탐색, heuristic = 근사 탐색 */
  algorithm: 'exact' | 'heuristic'
  /** 비용 함수 평가 횟수 (벤치마크·복잡도 설명용) */
  evaluations: number
  /** 실행 시간 (ms, 같은 기기에서 상대 비교용) */
  durationMs: number
  matrixStats: { places: number; computedEdges: number; lookups: number; hitRate: number }
  settings: OptimizeSettings
}

// ───────────────────────── 기본 프로필 · 시간 유틸 ─────────────────────────

export const DEFAULT_START = 9 * 60
export const DEFAULT_END = 21 * 60

type ProfileKind = 'breakfast' | 'lunch' | 'dinner' | 'cafe' | 'sight' | 'shopping' | 'bar' | 'night' | 'lodging' | 'other'

type Profile = {
  kind: ProfileKind
  label: string
  /** 권장 방문 시작 구간 (자정부터 분). 여러 개면 그중 하나에 들어가면 된다. */
  windows: [number, number][]
  defaultStay: number
}

/** 이름에 들어간 야경 키워드. 카테고리만으로는 야경 명소를 구분할 수 없어 보조 신호로만 쓴다. */
const NIGHT_WORDS = /(야경|夜景|전망대|展望台|타워|タワー|sky|night view|observatory)/i
/** 아침 식사 가능 신호. 'restaurant' 전체를 오전에 배치하지 않기 위한 보수적 판정. */
const BREAKFAST_WORDS = /(조식|아침|모닝|breakfast|brunch|브런치|카페|coffee|토스트|샌드위치)/i

/**
 * 장소의 권장 시간대를 정한다. 실제 영업시간이 아니라 **기본 추정값**이다.
 * 음식점은 원칙적으로 점심/저녁에만 배치하고, 베이커리·카페·아침 키워드가 있을 때만 아침을 허용한다.
 */
export function profileOf(cat?: Cat, cuisine?: Cuisine, name = ''): Profile {
  const n = name.toLowerCase()
  const breakfastFriendly = BREAKFAST_WORDS.test(n) || cuisine === 'bread' || cuisine === 'coffee' || cuisine === 'dessert'
  if (cat === 'cafe') return { kind: 'cafe', label: '카페', windows: [[600, 1020]], defaultStay: 40 }
  if (cat === 'bakery') return { kind: 'breakfast', label: '아침·빵', windows: [[420, 600], [600, 1020]], defaultStay: 30 }
  if (cat === 'bar') return { kind: 'bar', label: '저녁·술집', windows: [[1080, 1380]], defaultStay: 90 }
  if (cat === 'restaurant') {
    if (breakfastFriendly) return { kind: 'breakfast', label: '아침 식사', windows: [[420, 600], [660, 840]], defaultStay: 50 }
    return { kind: 'lunch', label: '점심·저녁', windows: [[660, 840], [1020, 1260]], defaultStay: 60 }
  }
  if (cat === 'shopping' || cat === 'supermarket') return { kind: 'shopping', label: '쇼핑', windows: [[600, 1200]], defaultStay: 75 }
  if (cat === 'sight') {
    if (NIGHT_WORDS.test(n)) return { kind: 'night', label: '야경', windows: [[1080, 1380]], defaultStay: 40 }
    return { kind: 'sight', label: '관광', windows: [[540, 1020]], defaultStay: 75 }
  }
  if (cat === 'lodging') return { kind: 'lodging', label: '숙소', windows: [[0, 1440]], defaultStay: 0 }
  if (cat === 'airport') return { kind: 'other', label: '공항', windows: [[0, 1440]], defaultStay: 0 }
  return { kind: 'other', label: '장소', windows: [[420, 1380]], defaultStay: 60 }
}

/** 사용자가 체류 시간을 입력하지 않았을 때 쓰는 기본값. */
export function defaultStayMinutes(cat?: Cat, cuisine?: Cuisine, name = ''): number {
  return profileOf(cat, cuisine, name).defaultStay
}

/** 'HH:MM'을 자정부터 분으로. 형식이 틀리면 null (예약 시간을 임의로 해석하지 않는다). */
export function parseTime(value?: string): number | null {
  if (!value) return null
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim())
  if (!m) return null
  const h = Number(m[1]), min = Number(m[2])
  if (h > 23 || min > 59) return null
  return h * 60 + min
}

/** 분을 'HH:MM'으로. 24시를 넘는 귀가 시각도 다음 날로 표시한다. */
export function formatMinute(value: number): string {
  const v = Math.max(0, Math.round(value))
  const day = Math.floor(v / 1440)
  const rest = v % 1440
  const hh = String(Math.floor(rest / 60)).padStart(2, '0')
  const mm = String(rest % 60).padStart(2, '0')
  return (day ? `+${day}일 ` : '') + `${hh}:${mm}`
}

// ───────────────────────── 이동 시간 추정 · 거리 행렬 ─────────────────────────

export type LegEstimate = {
  meters: number
  minutes: number
  source: 'straight-line-estimate'
  cached: boolean
}

// 같은 좌표(소수 4자리 ≈ 11m)와 이동수단이면 재사용한다. DB가 아니라 런타임 메모리 캐시다.
const legCache = new Map<string, Omit<LegEstimate, 'cached'>>()

/** 테스트에서 캐시 상태를 초기화할 때만 사용한다. */
export function clearLegCache() {
  legCache.clear()
}

/**
 * 직선거리 기반 이동 추정.
 * - 도보: 우회 1.25, 4.5km/h
 * - 지하철: 우회 1.35, 18km/h + 8분(대기·환승)
 * - 버스: 우회 1.40, 13km/h + 6분
 * - 혼합: 1.2km 미만은 도보, 그 이상은 지하철
 * - 15km 이상(오사카↔교토·나라 등): 광역철도로 보고 32km/h + 12분
 * 실제 경로 API가 없으므로 도보/대중교통의 도로·환승을 보수적으로 추정한 값이다.
 */
export function estimateLeg(a: LatLng, b: LatLng, mode: TransportMode): LegEstimate {
  // 위치가 같은 두 장소는 0분으로 둔다 (같은 건물 안 이동 등).
  const straight = distance(a, b)
  if (straight < 20) return { meters: 0, minutes: 0, source: 'straight-line-estimate', cached: true }
  const actualMode: TransportMode = mode === 'mixed' ? (straight < 1200 ? 'walk' : 'transit') : mode
  const route = actualMode === 'walk' ? { detour: 1.25, speed: 4.5, wait: 0 }
    : actualMode === 'bus' ? { detour: 1.40, speed: 13, wait: 6 }
      : { detour: 1.35, speed: 18, wait: 8 }
  const intercity = straight >= 15_000
  const detour = intercity ? 1.15 : route.detour
  const speed = intercity ? 32 : route.speed
  const wait = intercity ? Math.max(route.wait, 12) : route.wait
  const meters = Math.round(straight * detour)
  const minutes = Math.round((wait + meters / (speed * 1000 / 60)) * 10) / 10
  const key = `${a.lat.toFixed(4)},${a.lng.toFixed(4)}|${b.lat.toFixed(4)},${b.lng.toFixed(4)}|${mode}`
  if (legCache.has(key)) return { ...legCache.get(key)!, cached: true }
  const value = { meters, minutes, source: 'straight-line-estimate' as const }
  legCache.set(key, value)
  return { ...value, cached: false }
}

// ───────────────────────── 내부 표현 ─────────────────────────

type Stop = {
  itemId: string
  placeId: string
  name: string
  lat: number
  lng: number
  cat?: Cat
  cuisine?: Cuisine
  area?: string
  profile: Profile
  stayMinutes: number
  fixedTime: number | null
  /** fixedTime 또는 사용자가 고정한 항목은 슬롯 자체를 고정한다. */
  locked: boolean
  opening?: OpenPeriod[]
  openNow?: boolean
}

type Matrix = {
  stops: Stop[]
  /** itemId → stops 인덱스. 평가마다 Map을 새로 만들지 않도록 행렬에 함께 둔다. */
  index: Map<string, number>
  /** stops[i] → stops[j] */
  get: (i: number, j: number) => LegEstimate
  /** 숙소 → 첫 장소 */
  startLegs: LegEstimate[] | null
  /** 마지막 장소 → 숙소 */
  endLegs: LegEstimate[] | null
  computedEdges: number
  lookups: number
}

type InternalEval = {
  distanceMeters: number
  travelMinutes: number
  waitMinutes: number
  visitMinutes: number
  endMinute: number
  windowPenalty: number
  fixedLate: number
  overEnd: number
  openingViolations: number
  unknownHours: number
  foodRuns: number
  mealGap: number
  categoryRepeats: number
  areaSwitches: number
  backtrackKm: number
  restPenalty: number
  stopSchedule: ScheduledStop[]
  score: number
}

// Hard Constraint 패널티. 일반 Soft 비용(수백~수천)보다 훨씬 크게 두어,
// 시간을 지키는 후보가 가능하면 그 후보가 항상 선택되게 한다.
// 제약상 불가능한 일정은 후보를 버리지 않고 경고로 드러낸다.
const HARD_LATE = 10_000
const HARD_OVER_END = 10_000
const HARD_OPEN = 10_000

// ───────────────────────── 입력 → Stop 변환 ─────────────────────────

function asStop(it: Item, inp: OptimizeInput, lockedIds: Set<string>): Stop | null {
  if (it.kind !== 'place') return null
  const p = inp.coord(it)
  if (!p) return null
  const info = inp.info(it)
  const name = inp.name?.(it) ?? it.alias ?? info?.name ?? '장소'
  const profile = profileOf(info?.cat, info?.cuisine, `${name} ${it.alias ?? ''} ${info?.name ?? ''}`)
  const fixed = parseTime(it.time)
  const stay = it.stay ?? profile.defaultStay
  return {
    itemId: it.id,
    placeId: it.placeId,
    name,
    lat: p.lat,
    lng: p.lng,
    cat: info?.cat,
    cuisine: info?.cuisine,
    area: info?.area,
    profile,
    stayMinutes: Math.max(0, Math.min(1440, Math.round(stay))),
    fixedTime: fixed,
    // 예약/방문 시간이 있는 항목은 위치도 고정한다. 사용자가 명시적으로 고른 항목도 포함.
    locked: fixed != null || lockedIds.has(it.id),
    opening: inp.opening?.(it),
    openNow: info?.openNow,
  }
}

/** 영업시간 배열이 없으면 undefined(=미확인), 있으면 방문 구간 전체가 열려 있는지 boolean. */
function openingState(periods: OpenPeriod[] | undefined, weekday: number, start: number, stay: number): boolean | undefined {
  if (!periods?.length) return undefined
  const startAbs = weekday * 1440 + start
  const endAbs = startAbs + Math.max(1, stay)
  for (const p of periods) {
    const open = p.open.day * 1440 + p.open.hour * 60 + p.open.minute
    let close = p.close ? p.close.day * 1440 + p.close.hour * 60 + p.close.minute : open + 1440
    if (close <= open) close += 7 * 1440
    // 주간 경계(일→월)를 넘는 구간도 검사한다.
    for (const shift of [-7 * 1440, 0, 7 * 1440]) {
      if (startAbs >= open + shift && endAbs <= close + shift) return true
    }
  }
  return false
}

// ───────────────────────── 비용 함수 · 시간표 평가 ─────────────────────────

/** 권장 시간대에 맞추기 위해 기다릴 최대 시간. 초과하면 기다리지 않고 벗어남 패널티를 준다. */
function windowStart(start: number, windows: [number, number][], maxWait: number): { start: number; wait: number; inWindow: boolean; penalty: number } {
  for (const [s, e] of windows) {
    if (start >= s && start <= e) return { start, wait: 0, inWindow: true, penalty: 0 }
  }
  let best = { start, wait: 0, inWindow: false, penalty: Number.POSITIVE_INFINITY }
  for (const [s, e] of windows) {
    if (start < s && s - start <= maxWait) {
      const candidate = { start: s, wait: s - start, inWindow: true, penalty: 0 }
      if (candidate.wait < best.wait || !Number.isFinite(best.penalty)) best = candidate
    }
    const penalty = start < s ? s - start : Math.max(0, start - e)
    if (penalty < best.penalty) best = { start, wait: 0, inWindow: false, penalty }
  }
  return best
}

/** 방문 구간이 사전에 확인된 영업시간 밖이면 위반으로 센다. 미확인이면 unknownHours에만 센다. */
function hoursOf(stop: Stop, weekday: number, start: number): 'known' | 'unknown' | 'closed' {
  const open = openingState(stop.opening, weekday, start, stop.stayMinutes)
  if (open === undefined) return 'unknown'
  return open ? 'known' : 'closed'
}

/**
 * 순서 하나를 실제 시간표로 펼치고 비용을 계산한다.
 * 비용은 "작을수록 좋음"이며 Hard Constraint는 큰 상수로, Soft Constraint는 가중치로 더한다.
 */
function evaluate(solution: Stop[], matrix: Matrix, settings: OptimizeSettings, weights: OptimizerWeights, withSchedule = false): InternalEval {
  const endLimit = settings.endMinute >= settings.startMinute ? settings.endMinute : settings.endMinute + 1440
  const minFixed = solution.reduce((m, s) => (s.fixedTime != null ? Math.min(m, s.fixedTime) : m), settings.startMinute)
  // 예약이 시작보다 이르면 그 예약에 맞춰 하루를 일찍 시작한다. 예약 시간은 최우선이다.
  let cursor = Math.min(settings.startMinute, minFixed)
  let distanceM = 0
  let travel = 0
  let wait = 0
  let visit = 0
  let windowPenalty = 0
  let fixedLate = 0
  let openingViolations = 0
  let unknownHours = 0
  let foodRuns = 0
  let mealGap = 0
  let categoryRepeats = 0
  let areaSwitches = 0
  let backtrackKm = 0
  let restPenalty = 0
  let active = 0
  let lastMealStart: number | null = null
  let lastCat: Cat | undefined
  let lastArea: string | undefined
  let prev: Stop | null = null
  let prevPrev: Stop | null = null
  const schedule: ScheduledStop[] = []
  const maxWait = settings.mode === 'relaxed' ? 120 : 75
  const buffer = settings.mode === 'relaxed' ? 10 : 0

  // 숙소 → 첫 장소. 숙소가 없으면 첫 장소에서 바로 시작한다.
  if (solution.length && matrix.startLegs && settings.useLodging) {
    const leg = matrix.startLegs[0]
    distanceM += leg.meters
    travel += leg.minutes
    cursor += leg.minutes
  }

  for (let i = 0; i < solution.length; i++) {
    const stop = solution[i]
    let legM = 0
    let legMin = 0
    if (prev) {
      // prev가 solution의 이전 항목이므로 미리 만든 id→index 맵으로 O(1) 조회한다.
      const pi = matrix.index.get(prev.itemId) ?? -1
      const ci = matrix.index.get(stop.itemId) ?? -1
      const leg = matrix.get(pi, ci)
      legM = leg.meters
      legMin = leg.minutes
      cursor += leg.minutes
      // A→B→A 형태(직전 직전 장소가 지금 장소와 가까움)를 싼 비용으로 감지한다.
      if (prevPrev && prevPrev !== stop && legM > 1000) {
        const back = distance(prevPrev, stop)
        if (back < legM * 0.55) backtrackKm += (legM - back) / 1000
      }
    }

    let start: number
    let inWindow = false
    let waitHere = 0
    let deviation = 0
    if (stop.fixedTime != null) {
      // 예약·사용자 지정 시간: 도착이 늦으면 Hard 위반, 일찍 도착하면 기다린다.
      if (cursor > stop.fixedTime + 0.5) fixedLate += cursor - stop.fixedTime
      start = Math.max(cursor, stop.fixedTime)
      waitHere = Math.max(0, start - cursor)
      wait += waitHere
      inWindow = true
    } else {
      const snapped = windowStart(cursor, stop.profile.windows, maxWait)
      start = snapped.start
      waitHere = snapped.wait
      wait += waitHere
      inWindow = snapped.inWindow
      deviation = snapped.penalty
      windowPenalty += deviation
    }
    const stay = stop.stayMinutes + buffer
    const end = start + stay
    const hours = hoursOf(stop, settings.weekday, start)
    if (hours === 'closed') openingViolations++
    if (hours === 'unknown') unknownHours++
    cursor = end
    visit += stay
    distanceM += legM
    travel += legMin

    // 음식점·술집 연속과 식사 간격. 카페는 휴식으로 보고 연속 음식 판정에서 제외한다.
    const isFood = stop.cat === 'restaurant' || stop.cat === 'bar'
    if (isFood) {
      if (lastCat === 'restaurant' || lastCat === 'bar') foodRuns++
      if (lastMealStart != null && start - lastMealStart < 150) mealGap += 150 - (start - lastMealStart)
      lastMealStart = start
      active = 0
    } else if (stop.cat === 'cafe' || stop.cat === 'bakery') {
      active = 0
    } else {
      active += stay + legMin
      if (active > 300) { restPenalty += active - 300; active = 0 }
    }
    if (lastCat && stop.cat && lastCat === stop.cat && !isFood && stop.cat !== 'sight') categoryRepeats++
    if (lastArea && stop.area && lastArea !== stop.area && legM > 1600) areaSwitches++
    lastArea = stop.area ?? lastArea
    lastCat = stop.cat

    if (withSchedule) {
      schedule.push({
        itemId: stop.itemId, placeId: stop.placeId, name: stop.name, cat: stop.cat,
        profileLabel: stop.profile.label, startMinute: start, endMinute: end,
        stayMinutes: stay, waitMinutes: waitHere, fixedTime: stop.fixedTime != null,
        inWindow, hours, currentlyClosed: stop.openNow === false,
      })
    }
    prevPrev = prev
    prev = stop
  }

  // 마지막 장소 → 숙소 복귀.
  if (solution.length && matrix.endLegs && settings.useLodging) {
    const leg = matrix.endLegs[solution.length - 1]
    distanceM += leg.meters
    travel += leg.minutes
    cursor += leg.minutes
  }

  const overEnd = Math.max(0, cursor - endLimit)
  const score =
    fixedLate * HARD_LATE + overEnd * HARD_OVER_END + openingViolations * HARD_OPEN +
    weights.distance * (distanceM / 1000) +
    weights.travelTime * (travel / 10) +
    weights.timing * (windowPenalty / 30 + wait / 30) +
    weights.variety * (foodRuns * 1.5 + mealGap / 45 + categoryRepeats * 0.6) +
    weights.area * (areaSwitches * 1.2 + backtrackKm * 0.8) +
    weights.rest * (restPenalty / 60)
  return {
    distanceMeters: Math.round(distanceM), travelMinutes: Math.round(travel * 10) / 10,
    waitMinutes: Math.round(wait), visitMinutes: Math.round(visit),
    endMinute: Math.round(cursor), windowPenalty: Math.round(windowPenalty),
    fixedLate: Math.round(fixedLate), overEnd: Math.round(overEnd),
    openingViolations, unknownHours, foodRuns, mealGap: Math.round(mealGap),
    categoryRepeats, areaSwitches, backtrackKm: Math.round(backtrackKm * 10) / 10,
    restPenalty: Math.round(restPenalty), stopSchedule: schedule, score,
  }
}

function toMetrics(e: InternalEval, start: number): OptimizerMetrics {
  return {
    distanceMeters: e.distanceMeters,
    travelMinutes: e.travelMinutes,
    waitMinutes: e.waitMinutes,
    visitMinutes: e.visitMinutes,
    totalMinutes: Math.round(e.endMinute - start),
    endMinute: e.endMinute,
    windowPenaltyMinutes: e.windowPenalty,
    fixedLateMinutes: e.fixedLate,
    overEndMinutes: e.overEnd,
    openingViolations: e.openingViolations,
    unknownHours: e.unknownHours,
    foodRuns: e.foodRuns,
    mealGapViolations: e.mealGap > 0 ? 1 : 0,
    categoryRepeats: e.categoryRepeats,
    areaSwitches: e.areaSwitches,
    backtrackKm: e.backtrackKm,
    restPenaltyMinutes: e.restPenalty,
    estimated: true,
    score: Math.round(e.score * 100) / 100,
  }
}

function pct(before: number, after: number): number | null {
  if (before <= 0) return null
  return Math.round(((before - after) / before) * 1000) / 10
}

// ───────────────────────── 해 탐색 ─────────────────────────

function buildMatrix(stops: Stop[], settings: OptimizeSettings): Matrix {
  const n = stops.length
  const rows: LegEstimate[][] = Array.from({ length: n }, () => Array.from({ length: n }))
  let computed = 0
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) { rows[i][j] = { meters: 0, minutes: 0, source: 'straight-line-estimate', cached: true }; continue }
      const leg = estimateLeg(stops[i], stops[j], settings.transport)
      rows[i][j] = leg
      if (!leg.cached) computed++
    }
  }
  const startLegs = settings.useLodging && settings.lodgingStart && n
    ? stops.map(s => estimateLeg(settings.lodgingStart!, s, settings.transport))
    : null
  const end = settings.lodgingEnd ?? settings.lodgingStart
  const endLegs = settings.useLodging && end && n
    ? stops.map(s => estimateLeg(s, end, settings.transport))
    : null
  const matrix: Matrix = {
    stops, startLegs, endLegs, computedEdges: computed, lookups: 0,
    index: new Map(stops.map((s, i) => [s.itemId, i])),
    get: (i, j) => {
      matrix.lookups++
      if (i < 0 || j < 0 || i === j) return { meters: 0, minutes: 0, source: 'straight-line-estimate', cached: true }
      return rows[i][j]
    },
  }
  return matrix
}

/** 슬롯(전체 items)에 자유 장소 순열을 채운다. 메모·좌표 없음·고정 항목은 원래 자리 그대로. */
function fillSlots(items: Item[], freeSlots: number[], freeStops: Stop[], order: Stop[]): Item[] {
  const out = items.slice()
  const byId = new Map(order.map(s => [s.itemId, s]))
  const src = new Map(freeStops.map(s => [s.itemId, s]))
  for (let k = 0; k < freeSlots.length; k++) {
    const stop = byId.get(order[k]?.itemId) ?? src.get(freeStops[k].itemId)!
    out[freeSlots[k]] = items.find(it => it.id === stop.itemId)!
  }
  return out
}

// 결정론적 PRNG (같은 seed → 같은 결과). Math.random을 쓰면 벤치마크가 재현되지 않는다.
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

function nearestOrder(stops: Stop[], startAt: LatLng | null): Stop[] {
  const left = stops.slice()
  const out: Stop[] = []
  let cur: LatLng | null = startAt
  while (left.length) {
    let best = 0
    if (cur) {
      let bestD = distance(cur, left[0])
      for (let i = 1; i < left.length; i++) {
        const d = distance(cur, left[i])
        if (d < bestD) { bestD = d; best = i }
      }
    }
    const pick = left.splice(best, 1)[0]
    out.push(pick)
    cur = pick
  }
  return out
}

function timeOrder(stops: Stop[]): Stop[] {
  return stops.slice().sort((a, b) => {
    const at = a.fixedTime ?? a.profile.windows[0][0]
    const bt = b.fixedTime ?? b.profile.windows[0][0]
    return at - bt
  })
}

export function optimizeItinerary(input: OptimizeInput): OptimizerResult {
  const started = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const settings = input.settings
  const weights = { ...MODE_WEIGHTS[settings.mode], ...settings.weights }
  const locked = new Set(input.lockedIds ?? [])
  const allStops = input.items.flatMap(it => { const s = asStop(it, input, locked); return s ? [s] : [] })
  const stopById = new Map(allStops.map(s => [s.itemId, s]))
  const freeSlots: number[] = []
  input.items.forEach((it, i) => {
    const s = it.kind === 'place' ? stopById.get(it.id) : undefined
    if (!s || s.locked) return
    freeSlots.push(i)
  })
  const freeStops = freeSlots.flatMap(i => { const s = stopById.get(input.items[i].id); return s ? [s] : [] })
  // 각 슬롯의 Stop(메모·좌표 없음은 null). 후보 해는 이 배열에 자유 순서를 끼워 O(n)에 만든다.
  const slotStops = input.items.map(it => stopById.get(it.id) ?? null)
  const freeSlotSet = new Set(freeSlots)
  const allRoute = slotStops.filter((s): s is Stop => !!s)
  const routeOf = (freeOrder: Stop[]): Stop[] => {
    const route: Stop[] = []
    let k = 0
    for (let i = 0; i < slotStops.length; i++) {
      if (freeSlotSet.has(i)) { if (k < freeOrder.length) route.push(freeOrder[k++]) }
      else if (slotStops[i]) route.push(slotStops[i]!)
    }
    return route
  }
  const matrix = buildMatrix(allStops.length ? allStops : [], settings)
  const originalEval = evaluate(allRoute, matrix, settings, weights, true)
  const start = Math.min(settings.startMinute, allRoute.reduce((m, s) => (s.fixedTime != null ? Math.min(m, s.fixedTime) : m), settings.startMinute))
  const before = toMetrics(originalEval, start)

  let bestOrder: Stop[] = allRoute.slice()
  let best = originalEval
  let evaluations = 1
  let algorithm: 'exact' | 'heuristic' = 'exact'
  const slotItems = input.items

  // 후보 해 평가는 Stop 경로만 만들고, Item[] 재구성은 최종 적용 직전에 한 번만 한다.
  // (전수/지역 탐색에서 매 후보마다 fillSlots(O(n²))를 하면 100곳에서 수 초가 걸린다.)
  const makeEval = (freeOrder: Stop[]) => {
    const route = routeOf(freeOrder)
    const ev = evaluate(route, matrix, settings, weights, false)
    evaluations++
    return { ev, route }
  }

  if (freeStops.length <= 1) {
    // 자유 장소가 0~1개면 바꿀 순서가 없다.
    bestOrder = allRoute.slice()
  } else if (freeStops.length <= 8) {
    // 전수 탐색: 자유 슬롯 수만큼 순열을 만들고 각각 전체 비용을 계산한다.
    const used = Array.from({ length: freeStops.length }, () => false)
    const current: Stop[] = []
    const visit = () => {
      if (current.length === freeStops.length) {
        const candidate = makeEval(current)
        if (candidate.ev.score < best.score) { best = candidate.ev; bestOrder = candidate.route }
        return
      }
      for (let i = 0; i < freeStops.length; i++) {
        if (used[i]) continue
        used[i] = true; current.push(freeStops[i])
        visit()
        current.pop(); used[i] = false
      }
    }
    visit()
  } else {
    algorithm = 'heuristic'
    // 여러 초기해: 원래 순서, 최근접 이웃, 시간대 정렬.
    const initial = [
      freeStops.slice(),
      nearestOrder(freeStops, settings.useLodging ? settings.lodgingStart ?? null : null),
      timeOrder(freeStops),
    ]
    for (const order of initial) {
      const candidate = makeEval(order)
      if (candidate.ev.score < best.score) { best = candidate.ev; bestOrder = candidate.route }
    }

    // 큰 일정에서 UI가 멈추지 않도록 평가 횟수에 상한을 둔다. 작은 일정은 충분히 탐색한다.
    const evalBudget = freeStops.length > 60 ? 6000 : freeStops.length > 30 ? 15000 : 80000
    // 2-opt(자유 구간 뒤집기) + relocate + swap을 반복하는 지역 탐색.
    let currentOrder = freeStops.slice()
    let current = evaluate(routeOf(currentOrder), matrix, settings, weights)
    const maxRounds = 3
    for (let round = 0; round < maxRounds; round++) {
      let improved = false
      // 구간 뒤집기: 자유 순서 배열에서만 뒤집으므로 고정 항목의 슬롯은 움직이지 않는다.
      for (let i = 0; i < currentOrder.length - 1; i++) {
        for (let j = i + 1; j < currentOrder.length; j++) {
          if (evaluations >= evalBudget) break
          if (j - i < 1) continue
          const next = currentOrder.slice(0, i).concat(currentOrder.slice(i, j + 1).reverse(), currentOrder.slice(j + 1))
          const candidate = makeEval(next)
          if (candidate.ev.score < current.score) { current = candidate.ev; currentOrder = next; improved = true }
        }
      }
      // 한 곳을 다른 위치로 이동.
      for (let i = 0; i < currentOrder.length; i++) {
        for (let j = 0; j < currentOrder.length; j++) {
          if (evaluations >= evalBudget) break
          if (i === j) continue
          const next = currentOrder.slice()
          const [moved] = next.splice(i, 1)
          next.splice(j, 0, moved)
          const candidate = makeEval(next)
          if (candidate.ev.score < current.score) { current = candidate.ev; currentOrder = next; improved = true }
        }
      }
      if (current.score < best.score) { best = current; bestOrder = routeOf(currentOrder) }
      if (!improved) break
    }

    // 결정론적 담금질: 지역 최적해를 벗어나기 위해 확률적으로 나쁜 이동도 받는다.
    let saOrder = currentOrder.slice()
    let saScore = current.score
    const random = rng(settings.seed ?? 20261128)
    const iterations = Math.min(9000, Math.max(1500, freeStops.length * 80))
    let temp = 24
    for (let it = 0; it < iterations; it++) {
      if (evaluations >= evalBudget) break
      const a = Math.floor(random() * saOrder.length)
      let b = Math.floor(random() * saOrder.length)
      if (a === b) b = (b + 1) % saOrder.length
      const next = saOrder.slice()
      if (random() < 0.55) {
        // swap
        ;[next[a], next[b]] = [next[b], next[a]]
      } else {
        // relocate
        const [moved] = next.splice(a, 1)
        next.splice(b, 0, moved)
      }
      const candidate = makeEval(next)
      const delta = candidate.ev.score - saScore
      if (delta < 0 || Math.exp(-delta / Math.max(0.001, temp)) > random()) {
        saOrder = next; saScore = candidate.ev.score
        if (candidate.ev.score < best.score) { best = candidate.ev; bestOrder = candidate.route }
      }
      temp *= 0.996
    }
  }

  // bestOrder는 전체 경로이므로 슬롯에 채울 때는 자유 장소만 순서대로 추출한다.
  const freeIdSet = new Set(freeStops.map(f => f.itemId))
  const freeOrder = bestOrder.filter(s => freeIdSet.has(s.itemId))
  const order = fillSlots(slotItems, freeSlots, freeStops, freeOrder.length ? freeOrder : freeStops)
  // exact 후보가 원래 순서보다 나쁘면 원래 순서를 유지한다.
  const finalEval = evaluate(routeOf(freeOrder.length ? freeOrder : freeStops), matrix, settings, weights, true)
  const final = finalEval.score <= before.score ? { order, ev: finalEval } : { order: slotItems.slice(), ev: originalEval }
  const metrics = toMetrics(final.ev, start)
  const schedule = final.ev.stopSchedule
  const warnings: string[] = []
  if (metrics.fixedLateMinutes > 0) warnings.push(`지정 시간에 늦는 일정이 ${metrics.fixedLateMinutes}분 있어요. 예약 시간을 우선했습니다.`)
  if (metrics.overEndMinutes > 0) warnings.push(`설정한 종료 시각을 ${metrics.overEndMinutes}분 넘겨요. 일부 장소를 줄이거나 시작을 앞당기세요.`)
  if (metrics.openingViolations > 0) warnings.push(`확인된 영업시간을 벗어난 장소가 ${metrics.openingViolations}곳 있어요.`)
  if (metrics.unknownHours > 0) warnings.push(`영업시간을 확인하지 못한 장소 ${metrics.unknownHours}곳은 권장 시간대만 반영했어요.`)
  if (metrics.windowPenaltyMinutes > 0) warnings.push(`권장 시간대를 크게 벗어난 장소가 있어요(합 ${metrics.windowPenaltyMinutes}분).`)
  if (metrics.restPenaltyMinutes > 0) warnings.push('이동·관광이 길게 이어져요. 카페나 식사 휴식을 중간에 넣는 것을 검토하세요.')
  if (allStops.length < allRoute.length) warnings.push('좌표가 없는 장소는 순서를 바꾸지 않았어요.')

  const changed = order.some((it, i) => it.id !== input.items[i]?.id)
  const durationMs = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - started) * 10) / 10
  return {
    order: final.order,
    stops: schedule,
    before,
    after: metrics,
    improvement: {
      distancePct: pct(before.distanceMeters, metrics.distanceMeters),
      travelPct: pct(before.travelMinutes, metrics.travelMinutes),
      totalPct: pct(before.totalMinutes, metrics.totalMinutes),
      waitDeltaMinutes: metrics.waitMinutes - before.waitMinutes,
    },
    changed,
    warnings,
    algorithm,
    evaluations,
    durationMs,
    matrixStats: {
      places: allStops.length,
      computedEdges: matrix.computedEdges,
      lookups: matrix.lookups,
      hitRate: matrix.lookups ? Math.round((1 - matrix.computedEdges / matrix.lookups) * 1000) / 10 : 0,
    },
    settings,
  }
}

export const optimizerMeta = {
  exactLimit: 8,
  description: '8곳 이하는 전수 탐색, 9곳 이상은 NN+2-opt+relocate+SA',
  catLabel: (cat?: Cat) => catOf(cat)?.label ?? '장소',
}
