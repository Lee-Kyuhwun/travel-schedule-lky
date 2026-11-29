#!/usr/bin/env node
/**
 * @file bench-ranking.mjs — 맛집 추천순 비교 시뮬레이션 (npm run bench:ranking)
 *
 * 왜 시뮬레이션인가: 실제 맛집의 '정답 순위'(전문가 평가·방문 만족도)가 없어서 실데이터로는 정확도를 잴 수 없다.
 * 그래서 가게마다 '실제 품질 θ'를 먼저 정하고, 그 품질에서 리뷰 평점을 표본 추출해 관측 평균·리뷰 수를 만든 뒤,
 * 각 정렬 방법이 θ 순서를 얼마나 되살리는지 측정한다. 결과는 이 가정(아래 MODEL) 안에서만 유효하다.
 *
 * MODEL (가정):
 *  - θ ~ N(4.05, 0.30²)을 [1,5]로 자름. 리뷰 1건 = round(N(θ, 1.4²)) 를 [1,5]로 자름.
 *  - 리뷰 수 n ~ 로그정규(중앙값 150, σ=1.6) → 1~수만. 체인점 15%는 n×5(품질 분포는 같음).
 *  - 음식 종류 불일치 25%(정답 관련도 0). 평점 없는 후보(Hot Pepper 단독 가정) 15%: 품질 미상이라 관련도 0으로 채점.
 *  - 관측 평점은 Google 처럼 소수 첫째 자리로 반올림.
 * 지표: Precision@K(상위 K 중 '실제 상위 K 관련 가게' 비율), NDCG@K(관련도 등급 0~3), 종류 일치율@K,
 *       저리뷰 고평점(n<10, 관측≥4.8)의 평균 순위 백분위(클수록 아래), 체인 비율@K(기준 15%), 정렬 시간.
 */
import { performance } from 'node:perf_hooks'
import { rankLegacy, rankRecommended } from '../src/ranking.ts'

const K = 10
const SIZES = [10, 50, 100, 500, 1000]
const RUNS = 40

// 재현 가능한 난수 (mulberry32)
function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
const normal = r => { const u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
const clip = (x, a, b) => Math.max(a, Math.min(b, x))

function makeSet(size, seed) {
  const r = rng(seed)
  return Array.from({ length: size }, (_, i) => {
    const theta = clip(4.05 + 0.3 * normal(r), 1, 5)
    const chain = r() < 0.15
    const match = r() >= 0.25
    const unrated = r() < 0.15
    const n = Math.min(60000, Math.max(1, Math.round(Math.exp(Math.log(150) + 1.6 * normal(r)) * (chain ? 5 : 1))))
    // 평균만 필요하므로 최대 400건을 뽑고, n 이 더 크면 표준오차를 √(400/n) 로 줄여 근사한다
    const draws = Math.min(n, 400)
    let sum = 0
    for (let j = 0; j < draws; j++) sum += clip(Math.round(theta + 1.4 * normal(r)), 1, 5)
    let mean = sum / draws
    if (n > draws) mean = theta + (mean - theta) * Math.sqrt(draws / n)
    const value = Math.round(clip(mean, 1, 5) * 10) / 10
    return { key: 'p' + i, name: 'p' + String(i).padStart(4, '0'), theta, chain, match, unrated: unrated ? 1 : 0, n, value }
  })
}

const toInput = x => ({ item: x, key: x.key, name: x.name, kindMatch: x.match, ratings: x.unrated ? {} : { google: { value: x.value, count: x.n } } })

const METHODS = {
  '개선 전 추천순(평점→리뷰수)': set => rankLegacy(set.map(toInput)),
  '단순 평점순': set => [...set].sort((a, b) => (a.unrated - b.unrated) || b.value - a.value),
  '리뷰 많은순': set => [...set].sort((a, b) => (a.unrated - b.unrated) || b.n - a.n),
  '베이지안(고정 m=리뷰수 중앙값, 종류 무시)': set => {
    const rated = set.filter(x => !x.unrated)
    const C = rated.reduce((s, x) => s + x.value, 0) / Math.max(1, rated.length)
    const ns = rated.map(x => x.n).sort((a, b) => a - b), m = ns[Math.floor(ns.length / 2)] ?? 1
    const wr = x => (x.n * x.value + m * C) / (x.n + m)
    return [...set].sort((a, b) => (a.unrated - b.unrated) || wr(b) - wr(a))
  },
  '최종(종류 일치 → 경험적 베이즈 σ²=1.96)': set => rankRecommended(set.map(toInput)).map(r => r.item),
  '하한 z=0.5': set => rankRecommended(set.map(toInput), 1.96, undefined, 0.5).map(r => r.item),
  '하한 z=1.0': set => rankRecommended(set.map(toInput), 1.96, undefined, 1.0).map(r => r.item),
  '민감도 σ²=1.0': set => rankRecommended(set.map(toInput), 1.0).map(r => r.item),
  '민감도 σ²=3.0': set => rankRecommended(set.map(toInput), 3.0).map(r => r.item),
  '민감도 넓은범위 평균 3.8': set => rankRecommended(set.map(toInput), 1.96, { mean: 3.8, k: 14.6 }).map(r => r.item),
}

// 관련도 등급: 종류 불일치·평점 없음 = 0, 나머지는 관련 후보 안의 θ 순위로 상위10% 3 / 30% 2 / 60% 1 / 그 외 0
function grades(set) {
  const rel = set.filter(x => x.match && !x.unrated).sort((a, b) => b.theta - a.theta)
  const g = new Map(set.map(x => [x.key, 0]))
  rel.forEach((x, i) => { const q = i / rel.length; g.set(x.key, q < 0.1 ? 3 : q < 0.3 ? 2 : q < 0.6 ? 1 : 0) })
  return { g, idealTop: new Set(rel.slice(0, K).map(x => x.key)), ideal: rel.map(x => g.get(x.key)) }
}
const dcg = gs => gs.reduce((s, g, i) => s + (2 ** g - 1) / Math.log2(i + 2), 0)

const rows = []
for (const size of SIZES) {
  const acc = {}
  for (let run = 0; run < RUNS; run++) {
    const set = makeSet(size, 1000 * size + run)
    const { g, idealTop, ideal } = grades(set)
    const k = Math.min(K, size)
    const idcg = dcg(ideal.slice(0, k)) || 1
    for (const [name, fn] of Object.entries(METHODS)) {
      const t0 = performance.now()
      const out = fn(set)
      const ms = performance.now() - t0
      const top = out.slice(0, k)
      const low = set.filter(x => !x.unrated && x.n < 10 && x.value >= 4.8)
      const a = (acc[name] ??= { p: 0, ndcg: 0, match: 0, chain: 0, low: [], ms: [] })
      a.p += idealTop.size ? top.filter(x => idealTop.has(x.key)).length / Math.min(k, idealTop.size) : 0
      a.ndcg += dcg(top.map(x => g.get(x.key))) / idcg
      a.match += top.filter(x => x.match).length / k
      a.chain += top.filter(x => x.chain).length / k
      for (const x of low) a.low.push(out.indexOf(x) / Math.max(1, size - 1))
      a.ms.push(ms)
    }
  }
  for (const [name, a] of Object.entries(acc)) {
    const med = [...a.ms].sort((x, y) => x - y)[Math.floor(a.ms.length / 2)]
    rows.push({
      '후보': size, '방법': name,
      [`P@${K}`]: (a.p / RUNS).toFixed(3), [`NDCG@${K}`]: (a.ndcg / RUNS).toFixed(3),
      [`종류일치@${K}`]: (a.match / RUNS).toFixed(2), [`체인@${K}`]: (a.chain / RUNS).toFixed(2),
      '저리뷰고평점 위치%': a.low.length ? (100 * a.low.reduce((s, x) => s + x, 0) / a.low.length).toFixed(0) : '-',
      'ms': med.toFixed(3),
    })
  }
}
console.table(rows)
console.log(`RUNS=${RUNS}, K=${K}. 체인 기준 비율 0.15, 종류 일치 기준 비율 0.75. 정렬 단계 외부 API 호출 0회(조회는 Google 검색 1회 + Hot Pepper 1회).`)
