import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })

test('첨부 맛집을 검색하고 원본을 확인한다', async ({ page }) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  const discovery = readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 200, contentType: 'application/json', body: discovery }))
  const restaurants: { id: string; city: string }[] = JSON.parse(readFileSync(new URL('../../src/kansaiGourmet.json', import.meta.url), 'utf8'))
  let unavailable = true
  await page.route('**/rest/v1/kansai_gourmet_catalog*', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (unavailable) return route.fulfill({ status: 503, headers, json: { message: 'unavailable' } })
    return route.fulfill({ status: 200, headers, json: restaurants.filter(place => place.city === 'osaka').map(place => ({ id: place.id, city: place.city, data: place })) })
  })
  await page.route('**/tblg.k-img.com/**', route => route.abort())
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  await page.locator('#discover-eat').scrollIntoViewIfNeeded()
  const button = page.getByRole('button', { name: '전달받은 맛집 목록 보기' })
  await button.scrollIntoViewIfNeeded()
  await button.click()
  const dialog = page.getByRole('dialog', { name: '전달받은 맛집 목록' })
  await expect(dialog.getByRole('alert')).toContainText('저장된 목록을 보여드려요')
  await expect(dialog.getByRole('status')).toHaveText('310곳')
  unavailable = false
  await dialog.getByRole('button', { name: '다시 시도' }).click()
  await expect(dialog.getByRole('status')).toHaveText('310곳')
  await dialog.getByRole('button', { name: /더 보기/ }).click()
  await expect(dialog.locator('li')).toHaveCount(40)
  await dialog.getByRole('searchbox', { name: '맛집 검색' }).fill('하시모토야')
  await expect(dialog.getByRole('status')).toHaveText('1곳')
  await dialog.locator('summary').click()
  await expect(dialog.getByText(/타베로그 4.03점/)).toBeVisible()
  await expect(dialog.getByRole('link', { name: '타베로그 원본 ↗' })).toHaveAttribute('href', /tabelog\.com/)
  await expect(dialog.getByRole('button', { name: '장소 검색' })).toBeVisible()
  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
    if (width === 390 || width === 1280) {
      const result = await new AxeBuilder({ page }).include('dialog').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      expect(result.violations).toEqual([])
    }
  }
})
