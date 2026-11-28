// 현실 조건 일정 최적화 비교 (포트폴리오 수치 재현용)
// 실행: node portfolio/bench-realistic.mjs
// 조건: 하루 4·6·8곳, 오사카 시내 3개 상권(난바·우메다·오사카성), 시드 100개, 09:00~21:00, 혼합 이동, 숙소 출발·복귀.
// 비교: 기존 단순 거리순(suggestOrder, 최근접 이웃) → 새 최적화(distance / recommended 모드). 거리·시간은 직선거리 추정.
import { suggestOrder } from '../src/logic.ts'
import { optimizeItinerary } from '../src/optimizer.ts'

const AREAS = [{ lat: 34.6687, lng: 135.5013 }, { lat: 34.7025, lng: 135.4959 }, { lat: 34.6873, lng: 135.5262 }]
const CATS = ['restaurant', 'sight', 'cafe', 'shopping', 'bar', 'bakery']
const rnd = seed => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) }
const med = a => { const b = [...a].sort((x, y) => x - y); return b[Math.floor(b.length / 2)] }

for (const mode of ['distance', 'recommended']) for (const n of [4, 6, 8]) {
  const cuts = [], times = [], win0 = [], win1 = []
  let worse = 0, over0 = 0, over1 = 0
  for (let seed = 1; seed <= 100; seed++) {
    const r = rnd(seed * 31 + n)
    const stops = Array.from({ length: n }, (_, i) => {
      const a = AREAS[Math.floor(r() * 3)], ang = r() * 6.283, rad = 0.002 + r() * 0.01
      return { id: 'p' + i, name: 'p' + i, lat: a.lat + Math.sin(ang) * rad, lng: a.lng + Math.cos(ang) * rad, cat: CATS[Math.floor(r() * CATS.length)], stay: 45 + Math.floor(r() * 4) * 15 }
    })
    const by = new Map(stops.map(s => [s.id, s]))
    const items = stops.map(s => ({ id: s.id, kind: 'place', placeId: s.id }))
    const sorted = suggestOrder(items, it => by.get(it.placeId)) ?? items
    const res = optimizeItinerary({
      items: sorted,
      coord: it => by.get(it.placeId) ?? null,
      info: it => ({ ...by.get(it.placeId), source: 'google' }),
      name: it => it.placeId,
      settings: { mode, startMinute: 540, endMinute: 1260, transport: 'mixed', useLodging: true, lodgingStart: AREAS[0], lodgingEnd: AREAS[0], weekday: 5, seed: 20261128 },
    })
    const d0 = res.before.distanceMeters, d1 = res.after.distanceMeters
    cuts.push((1 - d1 / d0) * 100); times.push(res.durationMs); if (d1 > d0) worse++
    win0.push(res.before.windowPenaltyMinutes); win1.push(res.after.windowPenaltyMinutes)
    if (res.before.overEndMinutes > 0) over0++
    if (res.after.overEndMinutes > 0) over1++
  }
  console.log(`${mode.padEnd(11)} ${n}곳 | 거리 절감 중앙값 ${med(cuts).toFixed(1)}% (늘어난 경우 ${worse}/100) | 시간대 이탈 중앙값 ${med(win0)}→${med(win1)}분 | 종료 초과 ${over0}→${over1}/100 | 실행 중앙값 ${med(times).toFixed(1)}ms`)
}
