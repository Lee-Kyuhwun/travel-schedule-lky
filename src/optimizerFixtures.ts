/**
 * @file optimizerFixtures.ts — 오사카·교토·나라 실제 장소 기반 재현 가능 테스트 데이터
 *
 * 목적: 벤치마크·단위 테스트가 네트워크/Google API/현재 시각에 의존하지 않도록,
 *       실제 여행지 이름과 대략적인 좌표를 고정 데이터로 제공한다.
 * 주의: 좌표는 공개 지도에서 확인한 대략값이며 Google Places 실시간 데이터가 아니다.
 *       거리·시간은 optimizer.ts의 Haversine 추정값 또는 테스트용 고정 행렬을 쓴다.
 *       따라서 이 파일의 결과는 "실측"이 아니라 "재현 가능한 시뮬레이션"이다.
 *
 * seed: 같은 (n, scenario, seed) 조합이면 항상 같은 장소·좌표·순서가 만들어진다.
 * Java 대응: Test Fixture Builder. 테스트용 DTO 목록과 고정 행렬을 만드는 유틸리티.
 */

import type { Cat, Item, LatLng, PlaceInfo } from './logic.ts'
import { estimateLeg, type OptimizeInput, type OptimizeSettings, type TravelLeg } from './optimizer.ts'

export type FixtureCity = '오사카' | '교토' | '나라'
export type FixtureScenario =
  | 'random'
  | 'optimized'
  | 'zigzag'
  | 'multi-region'
  | 'cluster'
  | 'mixed'
  | 'fixed-endpoints'
  | 'asymmetric'
  | 'missing'

export type FixtureStop = {
  id: string
  placeId: string
  name: string
  city: FixtureCity
  area: string
  lat: number
  lng: number
  cat: Cat
}

type Poi = Omit<FixtureStop, 'id' | 'placeId'>

export const FIXTURE_SCENARIOS: FixtureScenario[] = [
  'random', 'optimized', 'zigzag', 'multi-region', 'cluster', 'mixed', 'fixed-endpoints', 'asymmetric', 'missing',
]

export const SCENARIO_LABELS: Record<FixtureScenario, string> = {
  random: '무작위 배치',
  optimized: '이미 최적화된 경로',
  zigzag: '왕복이 많은 경로',
  'multi-region': '여러 지역 분산',
  cluster: '동일 상권 밀집',
  mixed: '카테고리 혼합',
  'fixed-endpoints': '출발·도착 고정',
  asymmetric: '직선은 짧고 시간은 긴 경로',
  missing: '일부 경로 누락',
}

/** 실제 장소 이름 + 대략 좌표. 좌표 정밀도는 테스트용으로 소수점 4자리까지 사용한다. */
export const OSAKA_KYOTO_NARA_POIS: Poi[] = [
  // 오사카
  { name: '도톤보리 글리코', city: '오사카', area: '난바', lat: 34.6687, lng: 135.5013, cat: 'restaurant' },
  { name: '신사이바시스지', city: '오사카', area: '신사이바시', lat: 34.6720, lng: 135.5012, cat: 'shopping' },
  { name: '구로몬 시장', city: '오사카', area: '난바', lat: 34.6654, lng: 135.5062, cat: 'restaurant' },
  { name: '난바 야사카 신사', city: '오사카', area: '난바', lat: 34.6617, lng: 135.5002, cat: 'sight' },
  { name: '오사카성', city: '오사카', area: '오사카성', lat: 34.6873, lng: 135.5259, cat: 'sight' },
  { name: '우메다 스카이 빌딩', city: '오사카', area: '우메다', lat: 34.7052, lng: 135.4903, cat: 'sight' },
  { name: '그랜드 프론트 오사카', city: '오사카', area: '우메다', lat: 34.7025, lng: 135.4959, cat: 'shopping' },
  { name: '나카자키초', city: '오사카', area: '나카자키초', lat: 34.7072, lng: 135.5013, cat: 'cafe' },
  { name: '텐진바시스지', city: '오사카', area: '텐마', lat: 34.7105, lng: 135.5116, cat: 'shopping' },
  { name: '쓰루하시', city: '오사카', area: '쓰루하시', lat: 34.6695, lng: 135.5305, cat: 'restaurant' },
  { name: '신세카이', city: '오사카', area: '신세카이', lat: 34.6523, lng: 135.5063, cat: 'sight' },
  { name: '아베노 하루카스', city: '오사카', area: '아베노', lat: 34.6462, lng: 135.5137, cat: 'shopping' },
  { name: '오사카 해유관', city: '오사카', area: '베이', lat: 34.6545, lng: 135.4289, cat: 'sight' },
  { name: '나카노시마', city: '오사카', area: '나카노시마', lat: 34.6928, lng: 135.4935, cat: 'sight' },
  { name: '후쿠시마', city: '오사카', area: '후쿠시마', lat: 34.6963, lng: 135.4836, cat: 'restaurant' },
  { name: '쿄바시', city: '오사카', area: '쿄바시', lat: 34.6968, lng: 135.5340, cat: 'cafe' },
  { name: '나가이 공원', city: '오사카', area: '나가이', lat: 34.6099, lng: 135.5137, cat: 'sight' },
  { name: '스미요시 타이샤', city: '오사카', area: '스미요시', lat: 34.6129, lng: 135.4933, cat: 'sight' },
  { name: '신이마미야', city: '오사카', area: '신이마미야', lat: 34.6539, lng: 135.5018, cat: 'restaurant' },
  { name: '덴노지 공원', city: '오사카', area: '덴노지', lat: 34.6503, lng: 135.5086, cat: 'sight' },
  // 교토
  { name: '아라시야마 대나무숲', city: '교토', area: '아라시야마', lat: 35.0094, lng: 135.6668, cat: 'sight' },
  { name: '텐류지', city: '교토', area: '아라시야마', lat: 35.0156, lng: 135.6738, cat: 'sight' },
  { name: '킨카쿠지', city: '교토', area: '기타', lat: 35.0394, lng: 135.7292, cat: 'sight' },
  { name: '니시키 시장', city: '교토', area: '가와라마치', lat: 35.0050, lng: 135.7649, cat: 'restaurant' },
  { name: '기온', city: '교토', area: '기온', lat: 35.0037, lng: 135.7752, cat: 'sight' },
  { name: '기요미즈데라', city: '교토', area: '히가시야마', lat: 34.9949, lng: 135.7850, cat: 'sight' },
  { name: '후시미 이나리', city: '교토', area: '후시미', lat: 34.9671, lng: 135.7727, cat: 'sight' },
  { name: '교토역', city: '교토', area: '교토역', lat: 34.9858, lng: 135.7588, cat: 'shopping' },
  { name: '폰토초', city: '교토', area: '폰토초', lat: 35.0050, lng: 135.7705, cat: 'bar' },
  { name: '긴카쿠지', city: '교토', area: '사쿄', lat: 35.0270, lng: 135.7982, cat: 'sight' },
  { name: '철학의 길', city: '교토', area: '사쿄', lat: 35.0270, lng: 135.7944, cat: 'sight' },
  { name: '산주산겐도', city: '교토', area: '히가시야마', lat: 34.9878, lng: 135.7719, cat: 'sight' },
  { name: '니조성', city: '교토', area: '니조', lat: 35.0142, lng: 135.7481, cat: 'sight' },
  { name: '니시진', city: '교토', area: '니시진', lat: 35.0300, lng: 135.7500, cat: 'shopping' },
  { name: '가와라마치', city: '교토', area: '가와라마치', lat: 35.0038, lng: 135.7690, cat: 'shopping' },
  { name: '도후쿠지', city: '교토', area: '히가시야마', lat: 34.9760, lng: 135.7740, cat: 'sight' },
  // 나라
  { name: '나라 공원', city: '나라', area: '나라공원', lat: 34.6851, lng: 135.8430, cat: 'sight' },
  { name: '도다이지', city: '나라', area: '나라공원', lat: 34.6889, lng: 135.8398, cat: 'sight' },
  { name: '가스가 타이샤', city: '나라', area: '나라공원', lat: 34.6811, lng: 135.8483, cat: 'sight' },
  { name: '나라마치', city: '나라', area: '나라마치', lat: 34.6790, lng: 135.8310, cat: 'restaurant' },
  { name: '고후쿠지', city: '나라', area: '나라마치', lat: 34.6830, lng: 135.8310, cat: 'sight' },
  { name: '나라역', city: '나라', area: '나라역', lat: 34.6806, lng: 135.8189, cat: 'shopping' },
  { name: '야쿠시지', city: '나라', area: '니시노쿄', lat: 34.6680, lng: 135.7850, cat: 'sight' },
  { name: '헤이조궁', city: '나라', area: '헤이조', lat: 34.6930, lng: 135.7950, cat: 'sight' },
]

export const DEFAULT_FIXTURE_SEED = 20261128

// LCG. benchmark/test 모두 같은 seed에서 같은 결과를 얻기 위해 Math.random 을 쓰지 않는다.
function seeded(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const BASE_CENTER: LatLng = { lat: 34.6687, lng: 135.5013 }

function jitter(base: LatLng, random: () => number, radiusKm: number): LatLng {
  const angle = random() * Math.PI * 2
  const radius = Math.sqrt(random()) * radiusKm
  // 위도 1도 ≈ 111km, 경도 1도 ≈ 91km(오사카 위도)
  return {
    lat: base.lat + Math.sin(angle) * radius / 111,
    lng: base.lng + Math.cos(angle) * radius / 91,
  }
}

function nearestHaversine(stops: FixtureStop[], start: LatLng): FixtureStop[] {
  const left = stops.slice()
  const out: FixtureStop[] = []
  let cur = start
  while (left.length) {
    let best = 0
    let bestD = Number.POSITIVE_INFINITY
    for (let i = 0; i < left.length; i++) {
      const dx = (left[i].lat - cur.lat) * 111
      const dy = (left[i].lng - cur.lng) * 91
      const d = dx * dx + dy * dy
      if (d < bestD) { bestD = d; best = i }
    }
    const pick = left.splice(best, 1)[0]
    out.push(pick)
    cur = pick
  }
  return out
}

function expandedBase(n: number, seed: number): FixtureStop[] {
  const random = seeded(seed)
  const out: FixtureStop[] = []
  const cities: FixtureCity[] = ['오사카', '교토', '나라']
  const buckets = cities.map(city => OSAKA_KYOTO_NARA_POIS.filter(p => p.city === city))
  for (let i = 0; i < n; i++) {
    // 작은 n 에서도 오사카·교토·나라가 섞이도록 도시를 번갈아 고른다.
    const bucket = buckets[i % buckets.length]
    const poi = bucket[Math.floor(i / cities.length) % bucket.length]
    const extra = i >= OSAKA_KYOTO_NARA_POIS.length
    const point = extra ? jitter(poi, random, 0.55) : { lat: poi.lat, lng: poi.lng }
    out.push({
      ...poi,
      ...point,
      id: `f${i}`,
      placeId: `fixture-${i}`,
      name: extra ? `${poi.name} ${Math.floor(i / OSAKA_KYOTO_NARA_POIS.length) + 1}` : poi.name,
    })
  }
  return out
}

function orderForScenario(stops: FixtureStop[], scenario: FixtureScenario, seed: number): FixtureStop[] {
  if (stops.length <= 1) return stops.slice()
  if (scenario === 'optimized') return nearestHaversine(stops, BASE_CENTER)
  if (scenario === 'zigzag') {
    const left = stops.slice()
    const out: FixtureStop[] = []
    let takeFront = true
    while (left.length) {
      out.push(takeFront ? left.shift()! : left.pop()!)
      takeFront = !takeFront
    }
    // 앞/뒤를 번갈아 꺼내는 것만으로도 큰 왕복이 생긴다.
    return out
  }
  if (scenario === 'multi-region') {
    // 오사카 → 교토 → 나라를 반복해 지역 간 이동을 일부러 많이 만든다.
    const cities: FixtureCity[] = ['오사카', '교토', '나라']
    const buckets = cities.map(c => stops.filter(s => s.city === c))
    const out: FixtureStop[] = []
    const seen = new Set<string>()
    let k = 0
    while (out.length < stops.length && k < stops.length * 4) {
      for (const bucket of buckets) {
        if (!bucket.length) continue
        const s = bucket[k % bucket.length]
        if (!seen.has(s.id)) { seen.add(s.id); out.push(s) }
        if (out.length >= stops.length) break
      }
      k++
    }
    const rest = stops.filter(s => !seen.has(s.id))
    return out.concat(rest)
  }
  if (scenario === 'cluster') {
    // 같은 상권(난바) 안에서 반경 0~1.2km로 밀집시킨다.
    const random = seeded(seed ^ 0x9e3779b9)
    return stops.map((s, i) => {
      const point = jitter(BASE_CENTER, random, 1.2)
      return { ...s, ...point, name: `난바 밀집 ${i + 1}` }
    })
  }
  if (scenario === 'mixed') {
    // 음식점·카페·쇼핑·관광·술집을 번갈아 배치한다. 위치는 원래 장소를 유지한다.
    const cats: Cat[] = ['restaurant', 'cafe', 'shopping', 'sight', 'bar', 'bakery']
    return stops.map((s, i) => ({ ...s, cat: cats[i % cats.length] }))
  }
  return stops
}

export function makeFixtureStops(
  n: number,
  scenario: FixtureScenario = 'random',
  seed = DEFAULT_FIXTURE_SEED,
): FixtureStop[] {
  if (!Number.isInteger(n) || n < 0) throw new Error('n must be a non-negative integer')
  const random = seeded(seed + n * 7919 + scenario.length * 104729)
  const bases = expandedBase(n, seed + n)
  let stops: FixtureStop[]
  if (scenario === 'cluster') {
    stops = orderForScenario(bases, scenario, seed + n)
  } else {
    // 무작위/최적화/왕복/지역/혼합 모두 같은 장소 집합을 쓰되, 섞는 방식만 다르게 한다.
    stops = bases.slice()
    for (let i = stops.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[stops[i], stops[j]] = [stops[j], stops[i]]
    }
    stops = orderForScenario(stops, scenario, seed + n)
  }
  return stops.map((s, i) => ({ ...s, id: `f${i}`, placeId: `fixture-${i}` }))
}

export type FixtureLegMode = 'default' | 'asymmetric' | 'missing'

export type FixtureInputOptions = {
  settings?: Partial<OptimizeSettings>
  legMode?: FixtureLegMode
  /** fixed-endpoints 시나리오에서 첫/마지막 장소를 고정할지. */
  lockEndpoints?: boolean
}

/** 고정 행렬을 만들기 위한 Item ↔ 좌표 매핑을 가진 입력 DTO. */
export function makeFixtureInput(
  stops: FixtureStop[],
  options: FixtureInputOptions = {},
): OptimizeInput {
  const byPlace = new Map(stops.map(s => [s.placeId, s]))
  const items: Item[] = stops.map(s => ({ id: s.id, kind: 'place', placeId: s.placeId, alias: s.name }))
  const coord = (it: Item): LatLng | null => {
    if (it.kind !== 'place') return null
    const s = byPlace.get(it.placeId)
    return s ? { lat: s.lat, lng: s.lng } : null
  }
  const info = (it: Item): PlaceInfo | null => {
    if (it.kind !== 'place') return null
    const s = byPlace.get(it.placeId)
    return s ? {
      id: s.placeId, name: s.name, address: `${s.city} ${s.area}`, lat: s.lat, lng: s.lng,
      cat: s.cat, source: 'google', country: 'Japan', area: s.area,
    } : null
  }
  const settings: OptimizeSettings = {
    mode: 'recommended',
    transport: 'mixed',
    route: 'open',
    seed: DEFAULT_FIXTURE_SEED,
    ...options.settings,
  }
  const locked = options.lockEndpoints ? [stops[0]?.id, stops[stops.length - 1]?.id].filter(Boolean) : undefined
  const legMode = options.legMode ?? 'default'
  const leg = legMode === 'default' ? undefined : (from: Item, to: Item): TravelLeg | null => {
    if (from.kind !== 'place' || to.kind !== 'place') return null
    const a = byPlace.get(from.placeId)
    const b = byPlace.get(to.placeId)
    if (!a || !b) return null
    const base = estimateLeg({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }, settings.transport)
    if (legMode === 'missing') {
      // 일부 방향 구간만 누락한다. 0으로 대체되면 안 되는 케이스를 재현한다.
      const ai = Number(a.id.replace(/\D/g, ''))
      const bi = Number(b.id.replace(/\D/g, ''))
      const code = (ai * 7 + bi * 11) % 17
      // 첫 구간은 반드시 누락해 '원래 경로에도 없는 구간'과 '후보에서만 없는 구간'을 모두 재현한다.
      if ((ai === 0 && bi === 1) || code === 0 || code === 5) return null
    }
    if (legMode === 'asymmetric') {
      // 직선거리는 그대로지만 실제 이동 시간이 2~4배인 일방통행/공사 구간을 흉내 낸다.
      const code = (Number(a.id.replace(/\D/g, '')) * 13 + Number(b.id.replace(/\D/g, '')) * 3) % 9
      const factor = code === 0 ? 3.6 : code === 1 ? 2.2 : 1
      return {
        distanceMeters: Math.round(base.distanceMeters * (code === 0 ? 1.05 : 1)),
        durationMinutes: Math.round(base.durationMinutes * factor * 10) / 10,
        source: 'distance-matrix', estimated: false,
      }
    }
    return { distanceMeters: base.distanceMeters, durationMinutes: base.durationMinutes, source: 'distance-matrix', estimated: false }
  }
  return {
    items,
    coord,
    info,
    name: it => it.kind === 'place' ? byPlace.get(it.placeId)?.name ?? '장소' : it.text,
    ...(locked && locked.length === 2 ? { lockedIds: locked } : {}),
    ...(leg ? { leg } : {}),
    settings,
  }
}

/** 고정 출발/도착 좌표. fixed-endpoints 시나리오에서 사용한다. */
export const FIXTURE_START: LatLng = { lat: 34.6665, lng: 135.5002 } // 난바역
export const FIXTURE_END: LatLng = { lat: 34.7025, lng: 135.4959 } // 우메다역

export function fixtureSettings(
  scenario: FixtureScenario,
  base: Partial<OptimizeSettings> = {},
): Partial<OptimizeSettings> {
  if (scenario === 'fixed-endpoints') {
    return { ...base, start: FIXTURE_START, end: FIXTURE_END, route: 'open' }
  }
  return { ...base, route: base.route ?? 'open' }
}
