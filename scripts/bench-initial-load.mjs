#!/usr/bin/env node
/**
 * @file bench-initial-load.mjs — 로그인 후 첫 화면(내 여행)이 보이기까지의 시간을 운영 빌드에서 잰다.
 *
 * 사용: npm run build && npx next start -p 3020  →  node --env-file=.env.local scripts/bench-initial-load.mjs [baseUrl] [runs]
 * 대상: 로컬 Supabase 전용(호스팅 주소면 거부). 임시 계정을 만들고 끝나면 지운다(여행은 FK cascade).
 * 조건: Chromium, CPU 4배 감속, 왕복 지연 150ms·다운로드 10Mbps(호스팅 Supabase 왕복 78~400ms 측정값의 중간대).
 *   서버 쪽 proxy 의 getUser 는 로컬 Supabase(약 1ms)로 가므로 실제보다 짧게 잡힌다.
 * 측정: ① 첫 로그인 = 캐시 없는 새 브라우저에서 로그인 버튼 클릭 → 여행 이름 표시
 *       ② 재방문 = 같은 브라우저에서 '/' 새로 열기 → 여행 이름 표시. 각 runs 회, 중앙값.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { chromium } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

const base = process.argv[2] ?? 'http://127.0.0.1:3020'
const runs = Number(process.argv[3] ?? 5)
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const service = process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ?? ''
const anon = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url) || !service) {
  console.error('로컬 Supabase(NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:...)와 SUPABASE_LOCAL_SERVICE_ROLE_KEY 가 필요합니다.')
  process.exit(1)
}

const admin = createClient(url, service, { auth: { persistSession: false } })
const email = `bench-${randomBytes(4).toString('hex')}@pinlog.local`
const password = randomBytes(18).toString('base64url')
const tripName = '벤치 오사카 여행'
const { data: created, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
if (createError) throw createError

const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]
const throttle = async page => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Network.enable')
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 10e6 / 8, uploadThroughput: 5e6 / 8 })
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
}
const jsBytes = page => page.evaluate(() => performance.getEntriesByType('resource')
  .filter(entry => entry.initiatorType === 'script' || entry.name.endsWith('.js'))
  .reduce((sum, entry) => sum + (entry.transferSize || 0), 0))

try {
  // 여행 2개를 넣어 실제 사용자처럼 4개 조회가 데이터를 돌려주게 한다.
  const user = createClient(url, anon, { auth: { persistSession: false } })
  const { error: signError } = await user.auth.signInWithPassword({ email, password })
  if (signError) throw signError
  for (const [name, start, end] of [[tripName, '2027-03-01', '2027-03-04'], ['벤치 교토 여행', '2027-05-01', '2027-05-03']]) {
    const days = Array.from({ length: (Date.parse(end) - Date.parse(start)) / 864e5 + 1 }, () => [])
    const { error } = await user.rpc('save_trip', { p: { id: randomUUID(), name, city: 'osaka', country: '일본', start, end, days, flights: [], stays: [], checklist: [], expenses: [], shopping: [] } })
    if (error) throw error
  }

  const first = [], repeat = [], bytes = []
  const browser = await chromium.launch()
  for (let i = 0; i < runs; i++) {
    const context = await browser.newContext({ locale: 'ko-KR', serviceWorkers: 'block' })
    const page = await context.newPage()
    await throttle(page)
    await page.goto(base + '/login?account=1')
    await page.getByLabel('이메일').fill(email)
    await page.getByLabel('비밀번호').fill(password)
    const t0 = Date.now()
    await page.getByRole('button', { name: '로그인', exact: true }).click()
    await page.getByText(tripName).first().waitFor({ timeout: 60_000 })
    first.push(Date.now() - t0)
    bytes.push(await jsBytes(page))

    const t1 = Date.now()
    await page.goto(base + '/')
    await page.getByText(tripName).first().waitFor({ timeout: 60_000 })
    repeat.push(Date.now() - t1)
    await context.close()
  }
  await browser.close()
  console.log(JSON.stringify({
    base, runs, condition: 'CPU 4x, RTT 150ms, 10Mbps',
    firstLoginMs: { median: median(first), all: first },
    repeatVisitMs: { median: median(repeat), all: repeat },
    firstLoginJsKB: Math.round(median(bytes) / 1024),
  }, null, 2))
} finally {
  await admin.auth.admin.deleteUser(created.user.id)
}
