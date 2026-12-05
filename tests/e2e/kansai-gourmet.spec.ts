import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })

test('첨부 맛집을 검색하고 원본을 확인한다', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error' && message.text().includes('Each child in a list should have a unique')) errors.push(message.text()) })
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  const discovery = readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 200, contentType: 'application/json', body: discovery }))
  const restaurants: { id: string; city: string }[] = JSON.parse(readFileSync(new URL('../../src/kansaiGourmet.json', import.meta.url), 'utf8'))
  let mode: 'error' | 'empty' | 'ready' = 'error'
  let emptyRequests = 0
  await page.route('**/rest/v1/kansai_gourmet_catalog*', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (mode === 'error') return route.fulfill({ status: 503, headers, json: { message: 'unavailable' } })
    if (mode === 'empty') { emptyRequests++; return route.fulfill({ status: 200, headers, json: [] }) }
    const city = new URL(route.request().url()).searchParams.get('city')?.replace(/^eq\./, '')
    return route.fulfill({ status: 200, headers, json: restaurants.filter(place => place.city === city).map(place => ({ id: place.id, city: place.city, data: place })) })
  })
  await page.route('**/tblg.k-img.com/**', route => route.abort())
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  await page.locator('#discover-eat').scrollIntoViewIfNeeded()
  const tab = page.getByRole('tab', { name: '추가 맛집' })
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  const dialog = page.getByRole('tabpanel', { name: '추가 맛집' })
  await expect(dialog.getByRole('alert')).toContainText('저장된 목록을 보여드려요')
  await expect(dialog.getByRole('status')).toHaveText('310곳')
  mode = 'empty'
  await dialog.getByRole('button', { name: '다시 시도' }).click()
  await expect.poll(() => emptyRequests).toBeGreaterThan(0)
  await expect(dialog.getByRole('alert')).toContainText('저장된 목록을 보여드려요')
  await expect(dialog.getByRole('status')).toHaveText('310곳')
  mode = 'ready'
  await dialog.getByRole('button', { name: '다시 시도' }).click()
  await expect(dialog.getByRole('status')).toHaveText('310곳')
  await dialog.getByRole('button', { name: /더 보기/ }).click()
  await expect(dialog.locator('.discover-rail > article')).toHaveCount(40)
  await dialog.getByRole('searchbox', { name: '맛집 검색' }).fill('하시모토야')
  await expect(dialog.getByRole('status')).toHaveText('1곳')
  await expect(dialog.getByText(/타베로그 4.03점/)).toBeVisible()
  await dialog.getByText('영업 정보').click()
  await expect(dialog.getByText(/영업시간:/)).toBeVisible()
  await expect(dialog.getByRole('link', { name: '타베로그 원본 ↗' })).toHaveAttribute('href', /tabelog\.com/)
  await expect(dialog.getByRole('button', { name: '하시모토야 장소 검색' })).toBeVisible()
  // 검증 후보가 적은 탭도 첨부 맛집 캐러셀로 채운다
  for (const name of [/현지인 추천/, /한국인 여행객/, /줄 서는 맛집/, /가성비/]) {
    await page.getByRole('tab', { name }).click()
    const extra = page.getByRole('tabpanel', { name }).getByRole('region', { name: '첨부 맛집에서 더 보기' })
    await expect(extra.locator('article')).toHaveCount(6)
    await expect(extra.getByRole('button', { name: /전체보기 20/ })).toBeVisible()
  }
  await page.getByRole('tab', { name: /미쉐린·타베로그 선정/ }).click()
  await expect(page.getByRole('button', { name: '미쉐린 빕 구르망 선정만 보기' })).toBeVisible()
  await tab.click()
  await expect(dialog.getByRole('status')).toHaveText('310곳')
  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
    if (width === 390 || width === 1280) {
      await tab.scrollIntoViewIfNeeded()
      await page.screenshot({ path: testInfo.outputPath(`eat-${width}.png`) })
      const result = await new AxeBuilder({ page }).include('.discover-curation').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      expect(result.violations).toEqual([])
    }
  }
  for (const [city, count] of [['kyoto', '171곳'], ['nara', '62곳']]) {
    await page.getByLabel('여행 도시 변경').selectOption(city)
    await expect.poll(async () => {
      try { await page.locator('#discover-eat').scrollIntoViewIfNeeded({ timeout: 1500 }); return true } catch { return false }
    }).toBe(true)
    await expect(page.getByRole('tabpanel', { name: '추가 맛집' }).getByRole('status')).toHaveText(count)
  }
  expect(errors).toEqual([])
})
