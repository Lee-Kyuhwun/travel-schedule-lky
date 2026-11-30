/**
 * @file design-browser.spec.ts — Firefox/WebKit 디자인·레이아웃 스모크
 *
 * Chromium 스냅샷과 별도로, 다른 엔진에서 실제 AppState fixture의 여행 홈·일정·보관함이
 * 같은 공통 컴포넌트로 렌더되고 320/Fold/데스크톱에서 가로 넘침이 없는지 확인한다.
 * Chromium은 design.spec.ts / design-rich.spec.ts가 담당하므로 이 파일은 건너뛴다.
 */
import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

const DISCOVERY = JSON.parse(readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')) as unknown
const POIS = JSON.parse(readFileSync(new URL('./fixtures/nearby-pois.json', import.meta.url), 'utf8')) as unknown

test.skip(({ browserName }) => browserName === 'chromium', 'Chromium은 design.spec.ts / design-rich.spec.ts에서 검사')
// PWA 서비스 워커가 fixture API 응답을 우회하지 않게 한다.
test.use({ serviceWorkers: 'block' })

async function install(page: Page) {
  await page.addInitScript(state => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = state
  }, DESIGN_STATE)
  await page.route('**/api/v1/discovery*', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(DISCOVERY) }))
  await page.route('**/api/v1/nearby-pois*', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(POIS) }))
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('Firefox/WebKit: 로그인·여행 홈·일정·보관함이 Fold/모바일/데스크톱에서 넘치지 않는다', async ({ page }) => {
  await install(page)
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: '로그인', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '로그인', exact: true })).toBeVisible()

  for (const viewport of [
    { width: 320, height: 720 },
    { width: 344, height: 882 },
    { width: 673, height: 841 },
    { width: 841, height: 701 },
    { width: 1280, height: 900 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
    await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
    expect(await overflow(page), `${viewport.width}px 여행 홈`).toBeLessThanOrEqual(0)

    await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)
    await expect(page.locator('.day .card:not(.memo)')).toHaveCount(20)
    await expect(page.locator('.day .card.memo')).toHaveCount(2)
    expect(await overflow(page), `${viewport.width}px 일정`).toBeLessThanOrEqual(0)

    await page.goto('/design-fixture#/vault')
    await expect(page.locator('.ui-place-card')).toHaveCount(12)
    expect(await overflow(page), `${viewport.width}px 보관함`).toBeLessThanOrEqual(0)
  }
})
