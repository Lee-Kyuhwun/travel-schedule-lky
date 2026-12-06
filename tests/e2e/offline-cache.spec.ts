import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'e2e-offline-cache-1234'
const TRIP = '오프라인 저장본'

async function signUpAndCreate(page: Page, email: string) {
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill(TRIP)
  await page.getByLabel('여행 도시').fill('오사카')
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  await page.getByLabel('시작일').fill(today)
  await page.getByLabel('종료일').fill(today)
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
  await expect(page.locator('.sync').first()).toHaveAttribute('data-sync', 'saved')
}

async function countCachedStates(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('pinlog-offline', 1)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    if (!db.objectStoreNames.contains('states')) return 0
    return new Promise<number>(resolve => {
      const req = db.transaction('states', 'readonly').objectStore('states').count()
      req.onsuccess = () => resolve(req.result)
    })
  })
}

test('오프라인으로 새로고침해도 마지막 저장본의 여행·일정이 보이고 저장됨으로 표시하지 않는다', async ({ page, context }, info) => {
  await signUpAndCreate(page, `offline-cache-${info.project.name}-${Date.now()}@example.com`)

  // 앱 셸(문서·청크)을 캐시하도록 홈을 한 번 정상 로드하고 SW 제어를 확인한다.
  await page.goto('/')
  await expect(page.getByText(TRIP).first()).toBeVisible()
  await page.evaluate(async () => { await navigator.serviceWorker.ready })
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, undefined, { timeout: 15_000 })
  await page.goto('/')
  await expect(page.locator('.sync').first()).toHaveAttribute('data-sync', 'saved')
  expect(await countCachedStates(page)).toBeGreaterThan(0)

  await context.setOffline(true)
  await page.reload()

  // SW 가 오프라인 내비게이션을 안전망 화면으로 대체하고, IndexedDB 저장본을 읽는다.
  await expect(page.getByRole('heading', { name: 'PINLOG 오프라인 저장본' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(TRIP).first()).toBeVisible()
  await expect(page.getByText('지금은 읽기만 가능하고 변경은 저장되지 않아요.')).toBeVisible()
  await context.setOffline(false)
})

test('로그아웃하면 이 기기의 오프라인 캐시를 지운다', async ({ page }, info) => {
  await signUpAndCreate(page, `offline-logout-${info.project.name}-${Date.now()}@example.com`)
  expect(await countCachedStates(page)).toBeGreaterThan(0)

  await page.goto('/')
  await page.getByRole('button', { name: '로그아웃' }).click()

  await expect(page).not.toHaveURL(/\/login/)
  const after = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('pinlog-offline', 1)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
    if (!db.objectStoreNames.contains('states')) return -1
    return new Promise<number>(resolve => {
      const req = db.transaction('states', 'readonly').objectStore('states').count()
      req.onsuccess = () => resolve(req.result)
    })
  })
  expect(after).toBeLessThanOrEqual(0)
})

test('Supabase 조회가 실패해도 마지막 저장본을 읽기 전용으로 보여준다', async ({ page, context }, info) => {
  await signUpAndCreate(page, `supabase-fail-${info.project.name}-${Date.now()}@example.com`)
  await context.route('**/rest/v1/**', route => route.abort())

  await page.goto('/')
  await expect(page.getByText(TRIP).first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.sync').first()).toHaveAttribute('data-sync', 'offline')
  await expect(page.getByText(/오프라인 저장본을 보여주고 있어요/)).toBeVisible()
})

test('외부 콘텐츠 수집 실패는 정적 추천으로 폴백하고 화면을 비우지 않는다', async ({ page, context }, info) => {
  await signUpAndCreate(page, `discovery-fail-${info.project.name}-${Date.now()}@example.com`)
  const tripId = page.url().split('/trip/')[1].split('/')[0]
  await context.route('**/api/v1/discovery**', route => route.abort())

  await page.goto(`/#/trip/${tripId}`)
  await expect(page.locator('.discover-feed').first()).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText('추천을 불러오는 중…')).toHaveCount(0)
})

test('Google 지도 장애 + 표시할 좌표 없음: 일정 목록을 지우지 않고 대체 지도도 띄우지 않는다', async ({ page }, info) => {
  await signUpAndCreate(page, `map-fail-${info.project.name}-${Date.now()}@example.com`)
  const tripId = page.url().split('/trip/')[1].split('/')[0]
  const fallback: string[] = []
  page.on('request', request => {
    if (/openfreemap|maplibre|leaflet|tile\.openstreetmap/i.test(request.url())) fallback.push(request.url())
  })
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => route.abort())

  await page.goto(`/#/trip/${tripId}/plan`)
  await expect(page.getByText('Google 지도를 불러오지 못했어요')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.map-canvas')).toBeVisible()
  await expect(page.getByText('일정 목록 편집과 길찾기 링크는 계속 사용할 수 있어요.')).toBeVisible()
  expect(fallback, `금지 Provider 요청: ${fallback.join(', ')}`).toEqual([])
})
