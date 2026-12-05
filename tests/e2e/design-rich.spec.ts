/**
 * @file design-rich.spec.ts — 실제 콘텐츠 기반 디자인 검증
 *
 * 로그인·DB·Google API 없이 `tests/e2e/fixtures/design-state.ts`의 AppState와
 * 로컬 DB에서 캡처한 검증된 발견/SNS·POI 응답을 사용한다. 화면은 실제 앱 컴포넌트와
 * 동일한 상태 경로로 렌더된다. 기존 `design.spec.ts`의 38개 기준 스크린샷은 건드리지 않는다.
 *
 * 검증 범위:
 *  - 20곳 일정, 5일·숙소 2곳, 보관함 12곳, 긴 한·일 이름, 사진/가격 없음, 구매 완료
 *  - SNS·미쉐린·타베로그 선정 피드 (로컬 DB 캡처)
 *  - 편의점 상품과 사올 것 8개
 *  - 320~2560, Z Fold 외부 344·내부 673/841, 연속 Resize, 하단 시트/지도 크기
 *  - 사진 실제 로드, 지도 캔버스·POI 레이어 렌더
 *  - WCAG 2.2 AA axe 스캔
 */
import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

const MASK_CSS = 'tests/e2e/design-mask.css'

// PWA 서비스 워커가 API route 가로채기를 우회하지 않게 하고, 시트/스크린샷 애니메이션을 고정한다.
test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })
const DISCOVERY = JSON.parse(readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')) as unknown
const VIEWPORTS = [
  { width: 320, height: 720 },
  { width: 344, height: 882 }, // Galaxy Z Fold 외부 화면
  { width: 390, height: 844 },
  { width: 673, height: 841 }, // Galaxy Z Fold 내부 화면
  { width: 841, height: 701 }, // Fold 내부 가로
  { width: 1024, height: 900 },
  { width: 1280, height: 900 },
  { width: 2560, height: 1080 },
] as const

const overflowOf = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

async function installFixture(page: Page, state: unknown = DESIGN_STATE) {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, state)
  await page.route('**/api/v1/discovery*', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISCOVERY) }))
}

async function openFixture(page: Page, route: string) {
  await page.goto(`/design-fixture#${route}`)
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
}

async function axeViolations(page: Page, label: string) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  const summary = result.violations.map(violation => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 4).map(node => node.target.join(' ')),
  }))
  expect(summary, `${label} axe violations: ${JSON.stringify(summary, null, 2)}`).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-30T03:00:00Z'))
  await installFixture(page)
})

test('rich fixture: 20곳 일정·5일·숙소·긴 이름·사진 없음이 320~2560에서 넘치지 않는다', async ({ page }) => {
  for (const viewport of VIEWPORTS) {
    await page.setViewportSize(viewport)
    await openFixture(page, `/trip/${DESIGN_TRIP_ID}`)
    await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
    expect(await overflowOf(page), `${viewport.width}px 여행 홈`).toBeLessThanOrEqual(0)

    await openFixture(page, `/trip/${DESIGN_TRIP_ID}/plan`)
    await expect(page.locator('.day')).toHaveCount(5)
    await expect(page.locator('.day .card:not(.memo)')).toHaveCount(20)
    await expect(page.locator('.day .card.memo')).toHaveCount(2)
    await expect(page.locator('.day-stay')).toHaveCount(7) // 첫 숙소 5일 + 둘째 숙소 2일
    expect(await overflowOf(page), `${viewport.width}px 일정`).toBeLessThanOrEqual(0)

    await openFixture(page, `/trip/${DESIGN_TRIP_ID}/shopping`)
    const sheet = page.locator('aside.sheet')
    await expect(sheet.locator('.shop-row')).toHaveCount(8)
    await expect(sheet.locator('.shop-row .shop-thumb')).toHaveCount(5)
    await expect(sheet.locator('.shop-row').filter({ hasText: '치약·칫솔 여행 세트' }).locator('.shop-thumb')).toHaveCount(0)
    await expect(sheet.locator('.shop-summary')).toContainText('¥1,455')
    expect(await overflowOf(page), `${viewport.width}px 사올 것`).toBeLessThanOrEqual(0)

    await openFixture(page, `/vault`)
    await expect(page.getByRole('heading', { name: '보관함' })).toBeVisible()
    await expect(page.locator('.ui-place-card')).toHaveCount(12)
    expect(await overflowOf(page), `${viewport.width}px 보관함`).toBeLessThanOrEqual(0)
  }
})

test('rich fixture: SNS·미쉐린·타베로그·편의점 화면이 실제 데이터로 렌더된다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}`)
  await page.locator('#sns-trend-title').scrollIntoViewIfNeeded()
  await expect(page.getByRole('heading', { name: '지금 SNS에서 뜨는 곳' })).toBeVisible()
  await expect(page.locator('.sns-card')).not.toHaveCount(0)
  await page.getByRole('link', { name: '믿고 가는 맛집' }).click()
  await page.getByRole('tab', { name: /미쉐린·타베로그 선정/ }).click()
  await expect(page.getByText('미쉐린 1스타').first()).toBeVisible()
  await expect(page.getByText(/타베로그/).first()).toBeVisible()
  expect(await overflowOf(page), '390px 여행 홈 피드').toBeLessThanOrEqual(0)

  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/convini`)
  await expect(page.locator('.cv-card')).not.toHaveCount(0)
  await expect(page.locator('.cv-card').filter({ hasText: '가격 미확인' }).first()).toBeVisible()
  const firstCard = page.locator('.cv-card').first()
  await expect(firstCard).toBeVisible()
  expect(await overflowOf(page), '390px 편의점').toBeLessThanOrEqual(0)

  await openFixture(page, `/explore`)
  await expect(page.getByRole('heading', { name: '어디로 떠날까요?' })).toBeVisible()
  await expect(page.locator('.city-card')).not.toHaveCount(0)
  expect(await overflowOf(page), '390px 탐색').toBeLessThanOrEqual(0)
})

test('rich fixture: 장소 1·5·10·20개가 일차별로 늘어나도 390/1280에서 넘치지 않는다', async ({ page }) => {
  const base = DESIGN_STATE.trips[0]
  const all = base.days.flatMap(day => day.filter(item => item.kind === 'place'))
  for (const count of [1, 5, 10, 20]) {
    const variant = JSON.parse(JSON.stringify(DESIGN_STATE)) as typeof DESIGN_STATE
    // 5일 전체 합계가 정확히 count가 되도록 경계를 나눈다(1곳이면 마지막 날 1곳, 나머지는 빈 상태).
    variant.trips[0].days = Array.from({ length: 5 }, (_, d) => all.slice(Math.floor(d * count / 5), Math.floor((d + 1) * count / 5)))
    const variantPage = await page.context().newPage()
    await installFixture(variantPage, variant)
    try {
      for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
        await variantPage.setViewportSize(viewport)
        await openFixture(variantPage, `/trip/${DESIGN_TRIP_ID}/plan`)
        await expect(variantPage.locator('.day .card:not(.memo)')).toHaveCount(count)
        await expect(variantPage.locator('.day')).toHaveCount(5)
        expect(await overflowOf(variantPage), `${count}곳 ${viewport.width}px`).toBeLessThanOrEqual(0)
      }
    } finally {
      await variantPage.close()
    }
  }
})

test('rich fixture: 발견 API 장애 시 정적 추천으로 폴백하고 오류 화면을 노출하지 않는다', async ({ page }) => {
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' }))
  await page.setViewportSize({ width: 390, height: 844 })
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}`)
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
  await expect(page.locator('.discover-feed')).toBeVisible()
  await expect(page.getByText('불러오지 못했어요')).toHaveCount(0)
  expect(await overflowOf(page)).toBeLessThanOrEqual(0)
})

test('rich fixture: 발견 API 로딩 중에는 role=status 안내를 보여주고 완료 뒤 피드로 전환한다', async ({ page }) => {
  let release: () => void = () => {}
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.unroute('**/api/v1/discovery*')
  await page.route('**/api/v1/discovery*', async route => {
    await gate
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISCOVERY) })
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  const loading = page.locator('.discover-loading')
  await expect(loading).toBeVisible()
  await expect(loading).toHaveAttribute('role', 'status')
  release()
  await expect(loading).toHaveCount(0)
  await expect(page.locator('.discover-feed')).toBeVisible()
})

test('rich fixture: Google 한도 초과 상태가 원문 429 대신 안내와 차단 상태로 표시된다', async ({ page }) => {
  await page.addInitScript(() => {
    const until = String(Date.now() + 86_400_000)
    localStorage.setItem('pinlog.placeQuotaUntil', until)
    localStorage.setItem('pinlog.googleUsage.blockedUntil', until)
    localStorage.setItem('pinlog.googleUsage.blockedUntil.places-get-place', until)
  })
  await page.route('**/rest/v1/**', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"message":"fixture"}' }))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/design-fixture#/usage')
  await expect(page.getByRole('heading', { name: 'Google API 사용량' })).toBeVisible()
  await expect(page.locator('.usage-badge.usage-blocked').first()).toBeVisible()
  await expect(page.getByText(/RESOURCE_EXHAUSTED/)).toHaveCount(0)
  expect(await overflowOf(page)).toBeLessThanOrEqual(0)
})

test('rich fixture: 사진은 실제로 로드되고 지도 컨테이너는 주변 POI 자동 조회 없이 그려진다', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const forbidden: string[] = []
  page.on('request', request => {
    if (/openfreemap|maplibre|leaflet|tile\.openstreetmap|api\/v1\/nearby-pois/i.test(request.url())) forbidden.push(request.url())
  })
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}`)
  const discoveryPhoto = page.locator('.discover-photo img').first()
  await discoveryPhoto.scrollIntoViewIfNeeded()
  await expect(discoveryPhoto).toBeVisible({ timeout: 30_000 })
  await expect.poll(() => discoveryPhoto.evaluate(img => (img as HTMLImageElement).complete)).toBe(true)
  expect(await discoveryPhoto.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/shopping`)
  const shopPhoto = page.locator('.shop-thumb img').first()
  await expect(shopPhoto).toBeVisible()
  await expect.poll(() => shopPhoto.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/plan`)
  await expect(page.locator('.map-canvas')).toBeVisible({ timeout: 30_000 })
  expect(await page.locator('.map-canvas').evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(0)
  expect(forbidden, `금지 지도 Provider/자동 POI 요청: ${forbidden.join(', ')}`).toEqual([])
})

test('Fold 외부·내부·가로 전환과 연속 Resize에서 넘침·시트·지도 크기가 유지된다', async ({ page }) => {
  const sequence = [
    { width: 344, height: 882 }, // 외부 세로
    { width: 673, height: 841 }, // 내부 세로
    { width: 841, height: 701 }, // 내부 가로
    { width: 673, height: 841 },
    { width: 344, height: 882 },
    { width: 390, height: 844 },
    { width: 1024, height: 900 },
    { width: 2560, height: 1080 },
    { width: 320, height: 720 },
    { width: 1280, height: 900 },
  ]
  for (const viewport of sequence) {
    await page.setViewportSize(viewport)
    await openFixture(page, `/trip/${DESIGN_TRIP_ID}/shopping`)
    await page.waitForTimeout(300) // 시트 진입 애니메이션(220ms) 종료 후 위치를 잰다.
    expect(await overflowOf(page), `${viewport.width}px 연속 Resize 페이지`).toBeLessThanOrEqual(0)
    const sheet = page.locator('aside.sheet')
    const box = await sheet.boundingBox()
    expect(box, `${viewport.width}px 시트 box`).not.toBeNull()
    expect(box!.width, `${viewport.width}px 시트 폭`).toBeLessThanOrEqual(viewport.width + 1)
    if (viewport.width < 840) {
      expect(box!.y + box!.height, `${viewport.width}px 시트 하단`).toBeLessThanOrEqual(viewport.height + 2)
    }

    await openFixture(page, `/trip/${DESIGN_TRIP_ID}/plan`)
    const map = await page.locator('.map-canvas').boundingBox()
    expect(map, `${viewport.width}px 지도 box`).not.toBeNull()
    expect(map!.width, `${viewport.width}px 지도 폭`).toBeGreaterThan(0)
    expect(map!.height, `${viewport.width}px 지도 높이`).toBeGreaterThan(0)
    expect(await overflowOf(page), `${viewport.width}px 지도 페이지`).toBeLessThanOrEqual(0)
  }
})

test.describe('visual baselines (desktop Chromium only)', () => {
  // 기준 스크린샷은 darwin 데스크톱 Chromium에서 생성한다. mobile 프로젝트는 기능·접근성
  // 검증만 하고, 같은 파일의 스냅샷을 중복 생성하지 않는다.
  test.skip(({ isMobile }) => isMobile, 'visual baselines use the desktop Chromium project')

  for (const route of [
    { path: '/trip/design-trip-osaka-5d', name: 'rich-trip-home' },
    { path: '/trip/design-trip-osaka-5d/plan', name: 'rich-plan' },
    { path: '/vault', name: 'rich-vault' },
  ] as const) {
    test(`visual fixture desktop ${route.name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 })
      await openFixture(page, route.path)
      await expect(page).toHaveScreenshot(`${route.name}-1280.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
        stylePath: MASK_CSS,
        maskColor: '#eef1f4',
        // 지도 타일·WebGL은 외부 네트워크에 의존한다. 지도 영역은 별도 실제 렌더 테스트가 담당하고,
        // Visual 기준은 지도 크기·주변 레이아웃만 안정적으로 비교한다.
        mask: route.name === 'rich-plan'
          ? [page.locator('.e-map')]
          : route.name === 'rich-vault' ? [page.locator('.vault-map')] : [],
      })
    })
  }

  for (const route of [
    { path: '/trip/design-trip-osaka-5d/convini', name: 'rich-convini' },
    { path: '/explore', name: 'rich-explore' },
  ] as const) {
    test(`visual fixture mobile ${route.name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openFixture(page, route.path)
      await expect(page).toHaveScreenshot(`${route.name}-390.png`, {
        animations: 'disabled',
        maxDiffPixelRatio: 0.02,
        stylePath: MASK_CSS,
      })
    })
  }
})

test('axe WCAG 2.2 AA: 로그인과 실제 콘텐츠 주요 화면에 390/1280 위반이 없다', async ({ page }) => {
  const routes = [
    ['/trip/design-trip-osaka-5d', 'trip home'],
    ['/trip/design-trip-osaka-5d/plan', 'itinerary'],
    ['/vault', 'vault'],
    ['/trip/design-trip-osaka-5d/convini', 'convini'],
    ['/explore', 'explore'],
  ] as const
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport)
    await page.goto('/login?account=1')
    await expect(page.getByRole('heading', { name: '로그인', exact: true })).toBeVisible()
    await axeViolations(page, `login ${viewport.width}`)
    for (const [route, label] of routes) {
      await openFixture(page, route)
      await page.waitForTimeout(200)
      await axeViolations(page, `${label} ${viewport.width}`)
    }
  }
})

test('일정 편집 시트는 열릴 때 포커스를 받고 Esc로 닫으면 연 버튼으로 돌아간다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/plan`)
  const trigger = page.locator('.day li').filter({ has: page.locator('.card:not(.memo)') }).first().getByRole('button', { name: '수정' })
  await trigger.focus()
  await trigger.click()
  const sheet = page.locator('aside.sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('button', { name: '닫기' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('주요 터치 컨트롤은 390px에서 44px 이상이다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  for (const route of ['/vault', `/trip/${DESIGN_TRIP_ID}/plan`] as const) {
    await openFixture(page, route)
    const undersized = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.btn, .icon, [role="tab"], .vault-chips button, .shortcuts button, .trip-acts .btn, .acts button')]
      .filter(element => element.getClientRects().length > 0)
      .map(element => ({ label: (element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 40), height: Math.round(element.getBoundingClientRect().height) }))
      .filter(({ height }) => height < 44))
    expect(undersized, `${route} 44px 미만`).toEqual([])
  }
})

test('200% 확대 상당(640 CSS px·DPR 2)에서 주요 화면이 넘치지 않는다', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 640, height: 450 },
    deviceScaleFactor: 2,
    locale: 'ko-KR',
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  await page.clock.setFixedTime(new Date('2026-11-30T03:00:00Z'))
  await installFixture(page)
  try {
    for (const route of ['/trip/design-trip-osaka-5d', `/trip/${DESIGN_TRIP_ID}/plan`, '/vault', '/explore'] as const) {
      await openFixture(page, route)
      expect(await page.evaluate(() => window.devicePixelRatio)).toBe(2)
      expect(await overflowOf(page), `${route} 200% 상당`).toBeLessThanOrEqual(0)
    }
  } finally {
    await context.close()
  }
})

test('convini 상세 모달은 포커스를 가두고 Esc로 닫으면 연 카드로 돌려준다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/convini`)
  const trigger = page.locator('.cv-card-open').first()
  await trigger.focus()
  await trigger.click()
  const dialog = page.getByRole('dialog').first()
  await expect(dialog).toBeVisible()
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('dialog')), `Tab ${i + 1}`).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})


test('음식 후보는 실시간 검색 전에 제공받은 목록을 보여 준다', async ({ page }) => {
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}`)
  await page.getByRole('link', { name: '믿고 가는 맛집' }).click()
  await page.getByRole('button', { name: '다코야키 맛집 찾기' }).click()
  const dialog = page.getByRole('dialog', { name: '다코야키 가게 목록' })
  await expect(dialog).toContainText('아이즈야 본점')
  await expect(dialog.getByRole('link', { name: '타베로그에서 확인 ↗' }).first()).toHaveAttribute('href', /tabelog\.com/)
  await expect(dialog.getByRole('button', { name: '실시간 맛집 더 찾기' })).toBeVisible()
  for (const viewport of [...VIEWPORTS, { width: 1440, height: 900 }]) {
    await page.setViewportSize(viewport)
    expect(await overflowOf(page), `${viewport.width}px 후보 목록`).toBeLessThanOrEqual(1)
  }
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await axeViolations(page, `${width}px 후보 목록`)
  }
})

test('별칭 없이 저장된 장소의 일정을 수정할 수 있다', async ({ page }) => {
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/plan`)
  const card = page.locator('.day li').filter({ has: page.locator('.card:not(.memo)') }).first()
  await card.getByRole('button', { name: '수정' }).click()
  const sheet = page.locator('aside.sheet')
  const alias = sheet.getByLabel('가게 이름 (선택)')
  await expect(alias).toHaveValue('')
  await sheet.locator('textarea').fill('이름 없이 수정')
  await sheet.getByRole('button', { name: '저장', exact: true }).click()
  await expect(alias).toBeHidden()
})

test('일차마다 지도 핀·일차 점 색이 서로 달라 한눈에 구분된다', async ({ page }) => {
  await openFixture(page, `/trip/${DESIGN_TRIP_ID}/plan`)
  const dots = page.locator('.daydot')
  await expect(dots.first()).toBeVisible()
  const colors = await dots.evaluateAll(els => els.map(e => getComputedStyle(e).backgroundColor))
  expect(colors.length).toBeGreaterThan(1)
  expect(new Set(colors).size).toBe(colors.length)
})
