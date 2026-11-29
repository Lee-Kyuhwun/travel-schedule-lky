/**
 * 디자인 시스템 Visual Regression + 레이아웃 회귀.
 *
 * 로그인 화면은 외부 데이터 없이 모든 뷰포트에서 검사하므로 CI에서 항상 실행한다.
 * 로그인 후 주요 화면은 로컬 Supabase 테스트 계정이 필요하다. E2E_DESIGN_EMAIL,
 * E2E_DESIGN_PASSWORD, E2E_DESIGN_TRIP_ID 가 없으면 skip 하고, 그 사실을 테스트 결과에 남긴다.
 * 사진은 로딩 편차를 없애기 위해 design-mask.css 로 숨기고 레이아웃 박스는 유지한다.
 */
import { expect, test, type Page } from '@playwright/test'

const WIDTHS = [320, 390, 673, 841, 1024, 1280, 1440, 2560] as const
const EMAIL = process.env.E2E_DESIGN_EMAIL
const PASSWORD = process.env.E2E_DESIGN_PASSWORD
const TRIP_ID = process.env.E2E_DESIGN_TRIP_ID
const MASK_CSS = 'tests/e2e/design-mask.css'

async function noHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

async function signIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('이메일').fill(EMAIL!)
  await page.getByLabel('비밀번호').fill(PASSWORD!)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.waitForURL(url => !url.pathname.startsWith('/login'))
}

async function openTrip(page: Page) {
  await page.goto(`/#/trip/${TRIP_ID}`)
  await expect(page.getByRole('navigation', { name: '여행 메뉴' })).toBeVisible()
  await page.evaluate(() => document.querySelectorAll('img').forEach(img => img.setAttribute('loading', 'eager')))
}

for (const width of WIDTHS) {
  test(`login layout ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
    await page.goto('/login')
    await expect(page.getByRole('heading', { name: '로그인', exact: true })).toBeVisible()
    expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
    await expect(page).toHaveScreenshot(`login-${width}.png`, {
      animations: 'disabled',
      maxDiffPixelRatio: 0.02,
      stylePath: MASK_CSS,
    })
  })
}

test.describe('authenticated major screens', () => {
  test.skip(!EMAIL || !PASSWORD || !TRIP_ID, 'E2E_DESIGN_EMAIL/PASSWORD/TRIP_ID 가 없어 주요 화면 Visual Regression 을 건너뜁니다.')

  test('home and trip home at mobile/foldable/desktop', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-29T03:00:00Z'))
    await signIn(page)
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
      await page.goto('/')
      await expect(page.getByRole('heading', { name: /다음 여행/ })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expect(page).toHaveScreenshot(`home-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })

      await openTrip(page)
      await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.scrollingElement!.scrollTop = 0 })
      await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expect(page).toHaveScreenshot(`trip-home-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
    }
  })

  test('itinerary split, explore and vault at foldable/desktop', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-29T03:00:00Z'))
    await signIn(page)
    for (const width of [390, 1280] as const) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
      await page.goto(`/#/trip/${TRIP_ID}/plan`)
      await expect(page.getByRole('navigation', { name: '여행 메뉴' })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expect(page).toHaveScreenshot(`itinerary-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })

      await page.goto('/#/explore')
      await expect(page.getByRole('heading', { name: '어디로 떠날까요?' })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expect(page).toHaveScreenshot(`explore-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })

      await page.goto('/#/vault')
      await expect(page.getByRole('heading', { name: '보관함' })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      await expect(page).toHaveScreenshot(`vault-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
    }
  })
})
