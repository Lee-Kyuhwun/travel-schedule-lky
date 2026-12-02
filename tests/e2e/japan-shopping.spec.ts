import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })
test('첨부 상품을 검색·필터·상세 확인한다', async ({ page }) => {
  await page.addInitScript(value => { (window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value }, DESIGN_STATE)
  const sql = readFileSync('supabase/manual/japan_shopping_catalog.sql', 'utf8')
  const products: { no: number }[] = JSON.parse(sql.split('$pinlog$')[1])
  await page.route('**/rest/v1/japan_shopping_products*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(products.map(data => ({ id: data.no, data }))) }))
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/japan-shopping`)
  await expect(page.getByRole('heading', { name: '일본 쇼핑 목록' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '768개 상품' })).toBeVisible()
  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}px`).toBeLessThanOrEqual(1)
  }
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(result.violations.map(v => v.id)).toEqual([])
  }
  await page.getByLabel('매장·종류').selectOption({ label: 'KALDI' })
  await expect(page.getByRole('status').filter({ hasText: '46개 상품' })).toBeVisible()
  await page.getByLabel('매장·종류').selectOption({ label: '전체' })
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
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/japan-shopping/convenience`)
  await expect(page.getByRole('heading', { name: '편의점 상품', exact: true })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '139개 상품' })).toBeVisible()
})

test('비로그인 여행은 이 기기에 저장되고 새로고침 후 유지된다', async ({ page }) => {
  await page.goto('/')
  await expect(page).not.toHaveURL(/\/login/)
  const protectedApi = await page.request.get('/api/v1/discovery?city=osaka', { maxRedirects: 0 })
  expect(protectedApi.status()).toBe(307)
  await expect(page.getByRole('link', { name: '로그인', exact: true })).toHaveCount(0)
  await expect(page.getByText('여행·일정·보관함은 이 기기에 저장돼요.', { exact: false })).toBeVisible()
  await page.goto('/login?account=1')
  await expect(page.getByRole('heading', { name: '로그인', exact: true })).toBeVisible()
  await page.goto('/login')
  await expect(page).not.toHaveURL(/\/login/)
  await expect(page.getByRole('heading', { name: '첫 여행을 만들어보세요' })).toBeVisible()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('비로그인 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2026-12-11')
  await page.getByLabel('종료일').fill('2026-12-12')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.locator('[data-sync]')).toHaveText('이 기기에 저장됨')
  await page.reload()
  await expect(page.getByText('비로그인 여행').first()).toBeVisible()
})

test('상품 DB 오류는 빈 목록 대신 재시도 안내로 표시한다', async ({ page }) => {
  await page.addInitScript(value => { (window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value }, DESIGN_STATE)
  await page.route('**/rest/v1/japan_shopping_products*', route => route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }))
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/japan-shopping`)
  await expect(page.getByText('상품을 불러오지 못했어요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '다시 시도' })).toBeVisible()
})
