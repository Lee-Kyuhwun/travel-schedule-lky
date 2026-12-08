import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })

// 맛집 탭은 검증 후보 DB(discovery)가 아니라 보내 준 맛집 패키지의 분류 필드로 나뉜다.
test('맛집 탭을 보내 준 패키지 분류로 채운다', async ({ page }, testInfo) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  const discovery = readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 200, contentType: 'application/json', body: discovery }))
  // DB 행에는 분류 필드가 아직 없다(운영 DB 상태) → 앱 JSON 의 같은 id 값으로 채워져야 한다.
  const restaurants: Record<string, unknown>[] = JSON.parse(readFileSync(new URL('../../src/kansaiGourmet.json', import.meta.url), 'utf8'))
  const strip = ({ localRecommended, hiddenGem, snsPopular, priceTier, why, prosCons, ...rest }: Record<string, unknown>) => rest
  let mode: 'error' | 'ready' = 'error'
  await page.route('**/rest/v1/kansai_gourmet_catalog*', route => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, OPTIONS' }
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (mode === 'error') return route.fulfill({ status: 503, headers, json: { message: 'unavailable' } })
    const city = new URL(route.request().url()).searchParams.get('city')?.replace(/^eq\./, '')
    return route.fulfill({ status: 200, headers, json: restaurants.filter(place => place.city === city).map(place => ({ id: place.id, city: place.city, data: strip(place) })) })
  })
  await page.route('**/tblg.k-img.com/**', route => route.abort())
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  const tablist = page.getByRole('tablist', { name: '맛집 선정 기준' })
  // 위 섹션 사진이 늦게 들어오며 스크롤 위치가 밀릴 수 있어, 탭이 보일 때까지 맛집 섹션으로 다시 스크롤한다.
  const reachEat = () => expect.poll(async () => {
    await page.locator('#discover-eat').scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {})
    return tablist.isVisible()
  }, { timeout: 20_000 }).toBe(true)
  await reachEat()
  const tab = (name: string) => tablist.getByRole('tab', { name: new RegExp(`^${name}`) })

  // DB 실패 → 앱 JSON. 원본 패키지 집계(오사카)와 같은 숫자.
  await expect(tab('현지인 추천')).toHaveAttribute('aria-selected', 'true')
  // '지도에서 보기': 지금 기준(현지인 추천)의 맛집을 맛집 지도 화면으로 띄우고, 닫으면 목록으로 돌아온다.
  await page.locator('#discover-eat').getByRole('button', { name: '지도에서 보기' }).first().click()
  const map = page.getByRole('dialog', { name: '오사카 맛집 지도' })
  await expect(map).toBeVisible()
  await map.getByRole('button', { name: '목록으로 돌아가기' }).click()
  await expect(map).toHaveCount(0)
  const panel = page.getByRole('tabpanel')
  await expect(panel.getByRole('status').filter({ hasText: '저장된 목록으로 보는 중' })).toBeVisible()
  for (const [name, count] of [['현지인 추천', 131], ['한국인 여행객', 86], ['줄 서는 맛집', 9], ['미쉐린·타베로그 선정', 251], ['가성비', 185], ['오사카식 한 끼', 118], ['전체', 310]] as const) {
    await expect(tab(name).locator('small')).toHaveText(String(count))
  }
  await expect(panel.locator('[data-gourmet]')).toHaveCount(20)
  await expect(panel.getByText('패키지 분류 · 현지인 추천')).toBeVisible()

  // DB 성공(분류 필드 없음)이어도 같은 숫자 = 앱 JSON 분류가 합쳐진다.
  mode = 'ready'
  await panel.getByRole('button', { name: '다시 시도' }).click()
  await expect(panel.getByRole('alert')).toHaveCount(0)
  await expect(tab('현지인 추천').locator('small')).toHaveText('131')

  await tab('줄 서는 맛집').click()
  await expect(panel.locator('[data-gourmet]')).toHaveCount(9)
  await tab('한국인 여행객').click()
  await expect(panel.locator('[data-now^="t:"]').first()).toBeVisible()
  await tab('가성비').click()
  // 레일 옆으로 늘리는 '더 보기' 대신 '전체보기'로 세로 격자를 펼치고, 내리면 이어서 붙는다.
  await expect(panel.getByRole('button', { name: /^더 보기/ })).toHaveCount(0)
  await panel.getByRole('button', { name: '전체보기 185' }).click()
  await expect(panel.locator('.discover-grid [data-gourmet]')).toHaveCount(20)
  await panel.getByRole('button', { name: '더 보기 (20/185)' }).scrollIntoViewIfNeeded()
  await expect.poll(() => panel.locator('.discover-grid [data-gourmet]').count()).toBeGreaterThanOrEqual(40)
  await panel.getByRole('button', { name: '접기' }).click()
  await expect(panel.locator('.discover-rail [data-gourmet]')).toHaveCount(20)
  await tab('전체').click()
  await panel.getByRole('searchbox', { name: '맛집 검색' }).fill('하시모토야')
  await expect(panel.getByRole('status')).toHaveText('1곳')
  await expect(panel.getByRole('link', { name: '타베로그 원본 ↗' })).toHaveAttribute('href', /tabelog\.com/)

  // 키보드로 탭 이동
  await tab('전체').focus()
  await page.keyboard.press('Home')
  await expect(tab('현지인 추천')).toBeFocused()
  // 탐닉 선반은 한국인 여행객 탭으로 합쳐 따로 보이지 않는다.
  await expect(page.getByText('유튜버가 먹어 보고 평가한 맛집')).toHaveCount(0)

  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
    await tablist.scrollIntoViewIfNeeded()
    await page.screenshot({ path: testInfo.outputPath(`eat-tabs-${width}.png`) })
  }
  const result = await new AxeBuilder({ page }).include('.discover-curation').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(result.violations).toEqual([])

  for (const [city, local, korean] of [['kyoto', '57', '57'], ['nara', '10', '2']]) {
    await page.getByLabel('여행 도시 변경').selectOption(city)
    await reachEat()
    await expect(tab('현지인 추천').locator('small')).toHaveText(local)
    await expect(tab('한국인 여행객').locator('small')).toHaveText(korean)
  }
  expect(errors).toEqual([])
})

test('첨부 카드는 검색 순위나 장애와 상관없이 선택한 지점 사진을 보여 준다', async ({ page }, testInfo) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  const discovery = readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')
  await page.route('**/api/v1/discovery*', route => route.fulfill({ status: 200, contentType: 'application/json', body: discovery }))
  await page.route('**/rest/v1/kansai_gourmet_catalog*', route => route.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: {} }))
  await page.route('**/tblg.k-img.com/**', route => route.abort())
  await page.route('**/maps.googleapis.com/maps/api/js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      window.__textCalls = 0
      const noop = () => new Proxy(() => {}, { get: (t, k) => k === 'then' ? undefined : noop(), apply: () => undefined, construct: () => noop() })
      const partial = obj => new Proxy(obj, { get: (t, k) => k in t ? t[k] : k === 'then' ? undefined : noop() })
      class Place {
        static async searchByText({ textQuery }) {
          window.__textCalls++;
          if (textQuery.includes('橋本屋')) throw new Error('fixture search failure');
          return { places: [
            { id: 'ChIJgourmetWrong01', displayName: '가르', formattedAddress: '다른 지점', location: { lat: () => 34.69, lng: () => 135.49 }, types: ['restaurant'], rating: 2, userRatingCount: 123 },
            { id: 'ChIJgourmetDetail01', displayName: '가르', formattedAddress: '오사카', location: { lat: () => 34.687246, lng: () => 135.495418 }, types: ['restaurant'], rating: 4.4, userRatingCount: 628 }
          ] };
        }
      }
      class LatLngBounds { extend() { return this } }
      window.google = { maps: partial({ LatLngBounds, importLibrary: async name => name === 'places' ? partial({ Place }) : partial({}) }) }
      window.__pinlogGm?.()
    `,
  }))
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  const card = page.getByRole('button', { name: '가르 상세 보기' })
  await expect.poll(async () => {
    await page.locator('#discover-eat').scrollIntoViewIfNeeded({ timeout: 1500 }).catch(() => {})
    return card.isVisible()
  }, { timeout: 20_000 }).toBe(true)
  await card.click()
  const dialog = page.getByRole('dialog', { name: '장소 상세' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('region', { name: '가르 상세' })).toBeVisible()
  await expect(dialog.getByText('(628)').first()).toBeVisible()
  const gallery = dialog.getByRole('group', { name: '장소 사진' })
  const first = gallery.getByRole('img', { name: '가르 사진 1' })
  await expect(first).toHaveAttribute('src', '/kansai/gourmet/osaka-ghar.jpg')
  await expect.poll(() => first.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await expect(page.getByText('평점·평가 수는 Google 실시간 값이에요.')).toHaveCount(0)
  expect(await page.evaluate(() => (window as Window & { __textCalls?: number }).__textCalls)).toBe(1)
  await gallery.screenshot({ path: testInfo.outputPath('attached-place-gallery.png') })
  const axe = await new AxeBuilder({ page }).include('.pd-gallery').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(axe.violations).toEqual([])

  await dialog.getByRole('button', { name: '뒤로' }).click()
  await page.getByRole('tab', { name: /^전체/ }).click()
  await page.getByRole('searchbox', { name: '맛집 검색' }).fill('하시모토야')
  await page.getByRole('button', { name: '하시모토야 상세 보기' }).click()
  await expect(gallery.getByRole('img', { name: '하시모토야 사진 1' })).toHaveAttribute('src', '/kansai/gourmet/osaka-hashimotoya.jpg')
  await expect(dialog).not.toContainText('이 가게의 사진이 아니에요')
})
