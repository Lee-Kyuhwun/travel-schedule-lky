import { expect, test, type Page } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })

const VIEWPORTS = [
  { width: 360, height: 844, label: '모바일 360' },
  { width: 390, height: 844, label: '모바일 390' },
  { width: 430, height: 844, label: '모바일 430' },
  { width: 344, height: 882, label: 'Fold 접힘' },
  { width: 673, height: 841, label: 'Fold 펼침' },
  { width: 720, height: 900, label: '태블릿 720' },
  { width: 768, height: 900, label: '태블릿 768' },
  { width: 840, height: 900, label: '태블릿 840' },
  { width: 1024, height: 900, label: '데스크톱 1024' },
  { width: 1280, height: 900, label: '데스크톱 1280' },
  { width: 1440, height: 900, label: '데스크톱 1440' },
]

async function installFixture(page: Page) {
  await page.addInitScript(state => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = state
  }, DESIGN_STATE)
  // 실제 Google 키 할당량에 의존하지 않도록 지도 요청만 막는다. 일정·목록은 fixture로 검증한다.
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => route.abort())
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('지정 폭에서 홈·일정·보관함의 가로 넘침이 없고 핵심 컨트롤이 보인다', async ({ page }) => {
  await installFixture(page)

  for (const viewport of VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    const prefix = `${viewport.label} ${viewport.width}px`

    await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
    await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
    expect(await overflow(page), `${prefix} 여행 홈 가로 넘침`).toBeLessThanOrEqual(0)
    await expect(page.getByRole('button', { name: '장소 추가' })).toBeVisible()

    await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)
    await expect(page.locator('.day .card:not(.memo)')).toHaveCount(20)
    expect(await overflow(page), `${prefix} 일정 가로 넘침`).toBeLessThanOrEqual(0)
    await expect(page.getByRole('button', { name: '더보기' }).first()).toBeVisible()
    // 44px 터치 계약은 좁은 화면에서 특히 중요하다.
    const moreHeight = await page.getByRole('button', { name: '더보기' }).first().evaluate(el => el.getBoundingClientRect().height)
    expect(moreHeight, `${prefix} 더보기 터치 높이`).toBeGreaterThanOrEqual(44)

    await page.goto('/design-fixture#/vault')
    await expect(page.locator('.ui-place-card')).toHaveCount(12)
    expect(await overflow(page), `${prefix} 보관함 가로 넘침`).toBeLessThanOrEqual(0)
  }
})
