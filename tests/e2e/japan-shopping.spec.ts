import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })
test('첨부 상품을 검색·필터·상세 확인한다', async ({ page }) => {
  await page.addInitScript(value => { (window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value }, DESIGN_STATE)
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/japan-shopping`)
  await expect(page.getByRole('heading', { name: '일본 쇼핑 목록' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '703개 상품' })).toBeVisible()
  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px`).toBeLessThanOrEqual(1)
  }
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(result.violations.map(v => v.id)).toEqual([])
  }
  await page.getByLabel('지역').selectOption({ label: '오사카' })
  await expect(page.getByRole('status').filter({ hasText: '25개 상품' })).toBeVisible()
  await page.getByLabel('지역').selectOption({ label: '전체' })
  await page.getByLabel('쇼핑 상품 검색').fill('まぜまぜスイーツ クリスマス')
  await expect(page.getByRole('status').filter({ hasText: '1개 상품' })).toBeVisible()
  const cardImage = page.getByRole('list', { name: '쇼핑 상품' }).locator('img').first()
  await expect(cardImage).toHaveAttribute('src', '/convini/trend-1.jpg')
  await expect.poll(() => cardImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await page.getByRole('button', { name: /마제마제 스위츠/ }).click()
  await expect(page.getByRole('dialog').getByRole('img', { name: /마제마제 스위츠/ })).toHaveAttribute('src', '/convini/trend-1.jpg')
  await expect(page.getByRole('dialog')).toContainText('확인되지 않았어요')
  await expect(page.getByRole('button', { name: '사올 것에 담기' })).toBeEnabled()
})
