/**
 * 지도 POI 성능 벤치마크.
 *
 * 실행: 서버가 떠 있는 상태에서 `npm run bench:map` (기본 http://127.0.0.1:3010).
 * 1) poiLayout 의 20/50/100/300/1000 후보 라벨 배치 시간
 * 2) 인증된 실제 /api/v1/nearby-pois 응답 시간·행 수·네트워크 요청 수
 * 3) MapLibre 심볼 레이어 20/50/100/300/1000개의 추가→idle 시간, 1.5초 팬 FPS
 * 4) Chromium JS heap 사용량
 *
 * 결과는 콘솔 Markdown 표와 data/reports/map-poi-bench.json(무시된 리포트)에 쓴다.
 * Google 요청은 모두 차단한다.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from '@playwright/test'
import { layoutPoiLabels } from '../src/poiLayout.ts'
import { poiLabelLimitForZoom } from '../src/poiDisplay.ts'

const BASE = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3010'
const COUNTS = [20, 50, 100, 300, 1000]
const PASSWORD = 'bench-map-1234'
const stamp = Date.now().toString(36)

function layoutBench() {
  const rows = []
  for (const n of COUNTS) {
    const items = Array.from({ length: n }, (_, i) => ({
      key: `p${i}`,
      name: `장소 ${i}`,
      x: 40 + (i % 25) * 47,
      y: 60 + Math.floor(i / 25) * 31,
    }))
    const cap = poiLabelLimitForZoom(17) // 고배율 정책 상한(120)
    const start = performance.now()
    let placed = 0
    for (let run = 0; run < 5; run += 1) placed = layoutPoiLabels(items, { w: 1280, h: 720 }, [], cap).length
    rows.push({ count: n, ms: Number(((performance.now() - start) / 5).toFixed(2)), labels: placed })
  }
  return rows
}

async function signupAndTrip(page) {
  const email = `bench-map-${stamp}@example.com`
  await page.goto(`${BASE}/login`)
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('지도 성능 벤치마크')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-10-01')
  await page.getByLabel('종료일').fill('2027-10-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await page.waitForURL(url => /#\/trip\//.test(url.href))
  await page.locator('[data-sync]').getAttribute('data-sync')
}

async function main() {
  const layout = layoutBench()
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ko-KR' })
  const googleCalls = []
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => {
    googleCalls.push(route.request().url())
    return route.abort()
  })
  await signupAndTrip(page)
  await page.waitForFunction(() => Boolean(document.querySelector('.map-canvas.freemap')?.__pinlogMap))

  const api = await page.evaluate(async (counts) => {
    const map = document.querySelector('.map-canvas.freemap').__pinlogMap
    map.jumpTo({ center: [135.5019, 34.6617], zoom: 15 })
    await new Promise(resolve => setTimeout(resolve, 900))
    const b = map.getBounds()
    const rows = []
    for (const limit of counts) {
      const qs = new URLSearchParams({
        north: String(b.getNorth()), south: String(b.getSouth()),
        east: String(b.getEast()), west: String(b.getWest()), limit: String(limit),
      })
      const started = performance.now()
      const res = await fetch(`/api/v1/nearby-pois?${qs}`, { credentials: 'same-origin' })
      const body = await res.json().catch(() => ({}))
      rows.push({
        requested: limit,
        status: res.status,
        ms: Number((performance.now() - started).toFixed(1)),
        items: Array.isArray(body.items) ? body.items.length : 0,
      })
    }
    return rows
  }, COUNTS)

  const render = await page.evaluate(async (counts) => {
    const map = document.querySelector('.map-canvas.freemap').__pinlogMap
    const center = map.getCenter()
    const rows = []
    for (const count of counts) {
      const features = Array.from({ length: count }, (_, i) => ({
        type: 'Feature',
        id: i,
        properties: { name: `후보 ${i}` },
        geometry: {
          type: 'Point',
          coordinates: [center.lng - 0.006 + (i % 40) * 0.0003, center.lat - 0.004 + Math.floor(i / 40) * 0.00028],
        },
      }))
      if (map.getLayer('bench-poi')) map.removeLayer('bench-poi')
      if (map.getSource('bench-poi')) map.removeSource('bench-poi')
      map.addSource('bench-poi', { type: 'geojson', data: { type: 'FeatureCollection', features } })
      const started = performance.now()
      map.addLayer({
        id: 'bench-poi', type: 'symbol', source: 'bench-poi',
        layout: {
          'text-field': ['get', 'name'], 'text-size': 11,
          'text-font': ['Noto Sans Regular'], 'text-allow-overlap': true,
        },
        paint: { 'text-color': '#1b1d1f', 'text-halo-color': '#ffffff', 'text-halo-width': 1 },
      })
      await new Promise(resolve => {
        let done = false
        const finish = () => { if (!done) { done = true; resolve() } }
        map.once('idle', finish)
        setTimeout(finish, 900)
      })
      const renderMs = performance.now() - started
      let frames = 0
      const t0 = performance.now()
      const tick = () => { frames += 1; if (performance.now() - t0 < 1500) requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
      map.panBy([160, 70], { duration: 1500 })
      await new Promise(resolve => setTimeout(resolve, 1550))
      rows.push({
        count,
        renderMs: Number(renderMs.toFixed(1)),
        fps: Number((frames / 1.5).toFixed(1)),
        heapMB: performance.memory ? Number((performance.memory.usedJSHeapSize / 1048576).toFixed(1)) : null,
      })
      if (map.getLayer('bench-poi')) map.removeLayer('bench-poi')
      if (map.getSource('bench-poi')) map.removeSource('bench-poi')
    }
    return rows
  }, COUNTS)

  const result = { at: new Date().toISOString(), base: BASE, layout, api, render, googleCalls }
  mkdirSync('data/reports', { recursive: true })
  writeFileSync('data/reports/map-poi-bench.json', JSON.stringify(result, null, 2))
  console.log('\nlayout (5 runs average)\n')
  console.log('| candidates | layout ms | labels |')
  console.log('|---:|---:|---:|')
  for (const r of layout) console.log(`| ${r.count} | ${r.ms} | ${r.labels} |`)
  console.log('\nnearby API (one request per row)\n')
  console.log('| requested | status | ms | rows |')
  console.log('|---:|---:|---:|---:|')
  for (const r of api) console.log(`| ${r.requested} | ${r.status} | ${r.ms} | ${r.items} |`)
  console.log('\nMapLibre symbol render + 1.5s pan\n')
  console.log('| candidates | add→idle ms | FPS | heap MB |')
  console.log('|---:|---:|---:|---:|')
  for (const r of render) console.log(`| ${r.count} | ${r.renderMs} | ${r.fps} | ${r.heapMB ?? '-'} |`)
  console.log(`\nGoogle calls: ${googleCalls.length}`)
  await browser.close()
}

await main()
