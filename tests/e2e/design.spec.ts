/**
 * 디자인 시스템 Visual Regression + 레이아웃 회귀.
 *
 * 로그인 화면은 외부 데이터 없이 모든 뷰포트에서 검사한다.
 * 로그인 후 화면은 E2E_DESIGN_EMAIL/PASSWORD/TRIP_ID 가 있으면 그 고정 계정으로
 * 스냅샷을 비교하고, 없으면 새 테스트 계정·여행을 만들어 레이아웃(가로 넘침·헤딩)을
 * 항상 검사한다. 따라서 환경변수 부재로 테스트를 통째로 skip 하지 않는다.
 * 사진은 로딩 편차를 없애기 위해 design-mask.css 로 숨기고 레이아웃 박스는 유지한다.
 */
import { expect, test, type Page } from '@playwright/test'

const WIDTHS = [320, 390, 673, 841, 1024, 1280, 1440, 2560] as const
const EMAIL = process.env.E2E_DESIGN_EMAIL
const PASSWORD = process.env.E2E_DESIGN_PASSWORD
const TRIP_ID = process.env.E2E_DESIGN_TRIP_ID
const VISUAL = Boolean(EMAIL && PASSWORD && TRIP_ID)
const MASK_CSS = 'tests/e2e/design-mask.css'
let signupSeq = 0

async function noHorizontalOverflow(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
}

async function signIn(page: Page) {
  await page.goto('/login?account=1')
  await page.getByLabel('이메일').fill(EMAIL!)
  await page.getByLabel('비밀번호').fill(PASSWORD!)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await page.waitForURL(url => !url.pathname.startsWith('/login'))
}

/** 고정 계정이 있으면 로그인하고, 없으면 이 테스트 전용 계정과 2일 여행을 만든다. */
async function ensureSession(page: Page, project: string): Promise<string> {
  if (VISUAL) {
    await signIn(page)
    return TRIP_ID!
  }
  const seq = signupSeq++
  const email = `design-${project}-${seq}-${Date.now()}@example.com`
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill('design-e2e-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('디자인 회귀 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-09-01')
  await page.getByLabel('종료일').fill('2027-09-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('디자인 회귀 여행', { exact: true }).first()).toBeVisible()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true }).click()
  await page.waitForURL(url => /#\/trip\//.test(url.href))
  const id = page.url().match(/#\/trip\/([^/]+)/)?.[1]
  expect(id).toBeTruthy()
  // 첫 여행 저장은 0.4초 디바운스 뒤 DB 로 간다. 새로고침 전에 저장 완료를 기다린다.
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  return id!
}

async function openTrip(page: Page, tripId: string) {
  await page.goto(`/#/trip/${tripId}`)
  await expect(page.getByRole('navigation', { name: '여행 메뉴' })).toBeVisible()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  await page.evaluate(() => document.querySelectorAll('img').forEach(img => img.setAttribute('loading', 'eager')))
}

for (const width of WIDTHS) {
  test(`login layout ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
    await page.goto('/login?account=1')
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
  // CI의 placeholder Supabase로는 계정·여행을 만들 수 없다. 실제 테스트 프로젝트가 준비되기 전에는
  // 로그인 8개 + rich fixture 5개를 비교하고, 인증 30개 기준은 로컬 고정 계정으로 검증한다.
  test.skip(process.env.E2E_SKIP_AUTH === '1', 'authenticated baselines need a reachable Supabase test project')

  test('home and trip home at mobile/foldable/desktop', async ({ page }, info) => {
    await page.clock.setFixedTime(new Date('2026-11-29T03:00:00Z'))
    const tripId = await ensureSession(page, info.project.name)
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
      await page.goto('/')
      await expect(page.getByRole('heading', { name: /다음 여행/ })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      if (VISUAL) {
        await expect(page).toHaveScreenshot(`home-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
      }

      await openTrip(page, tripId)
      await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.scrollingElement!.scrollTop = 0 })
      await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      if (VISUAL) {
        await expect(page).toHaveScreenshot(`trip-home-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
      }
    }
  })

  test('itinerary split, explore and vault at foldable/desktop', async ({ page }, info) => {
    await page.clock.setFixedTime(new Date('2026-11-29T03:00:00Z'))
    const tripId = await ensureSession(page, info.project.name)
    for (const width of [390, 1280] as const) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
      await page.goto(`/#/trip/${tripId}/plan`)
      await expect(page.getByRole('navigation', { name: '여행 메뉴' })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      if (VISUAL) {
        await expect(page).toHaveScreenshot(`itinerary-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
      }

      await page.goto('/#/explore')
      await expect(page.getByRole('heading', { name: '어디로 떠날까요?' })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      if (VISUAL) {
        await expect(page).toHaveScreenshot(`explore-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
      }

      await page.goto('/#/vault')
      await expect(page.getByRole('heading', { name: '보관함' })).toBeVisible()
      expect(await noHorizontalOverflow(page)).toBeLessThanOrEqual(0)
      if (VISUAL) {
        await expect(page).toHaveScreenshot(`vault-${width}.png`, { animations: 'disabled', maxDiffPixelRatio: 0.03, stylePath: MASK_CSS })
      }
    }
  })
})
