import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })

test('맛집 탭은 PINLOG 추천 대신 도시·지역·정렬 필터가 있는 한 줄 목록을 보여 준다', async ({ page }, testInfo) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  // DB 실패 → 앱에 들어 있는 첨부 맛집 JSON 으로 대체
  await page.route('**/rest/v1/kansai_gourmet_catalog*', route => route.fulfill({ status: 503, json: { message: 'unavailable' } }))
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  await page.getByRole('navigation', { name: '여행 홈 카테고리' }).getByRole('button', { name: '맛집' }).click()

  await expect(page.getByText('PINLOG 추천 맛집')).toHaveCount(0)
  const list = page.getByRole('region', { name: '오사카 맛집 목록' })
  await expect(list.locator('[data-gourmet-row]')).toHaveCount(20)
  await expect(list.getByText('310곳 · 타베로그 기준')).toBeVisible()
  // 사진은 원격 URL 대신 앱에 들어 있는 로컬 파일을 먼저 쓰고, 실제로 그려진다.
  const thumb = list.locator('[data-gourmet-row] .th-thumb img').first()
  await thumb.scrollIntoViewIfNeeded()
  await expect(thumb).toHaveAttribute('src', /^\/kansai\/gourmet\/[\w-]+\.jpg$/)
  await expect.poll(() => thumb.evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

  // 트리플식 한 줄 설명: 이름 아래 추천 글의 설명 문장(점수·리뷰 수 없이)
  const desc = list.locator('[data-gourmet-row] .th-row-desc').first()
  await expect(desc).toBeVisible()
  await expect(desc).not.toHaveText(/\d\.\d+\s*점|리뷰\s*[\d,]+/u)
  await list.locator('[data-gourmet-row]', { has: page.locator('.th-row-desc') }).first().screenshot({ path: testInfo.outputPath('gourmet-row.png') })

  // 평점순: 위에서부터 점수가 내려간다
  const scores = await list.locator('.th-row-rating').allInnerTexts()
  const values = scores.map(text => Number(text.match(/\d\.\d\d/)?.[0]))
  expect(values).toEqual([...values].sort((a, b) => b - a))

  // 지역 칩: 우메다만
  await list.getByRole('group', { name: '지역' }).getByRole('button', { name: '우메다', exact: true }).click()
  await expect(list.getByText('41곳 · 타베로그 기준')).toBeVisible()
  await expect(list.locator('.th-row-meta').first()).toContainText('우메다')

  // 도시 칩: 교토로 바꾸면 지역 필터가 풀리고 교토 지역 칩으로 바뀐다
  await list.getByRole('group', { name: '도시' }).getByRole('button', { name: '교토' }).click()
  const kyoto = page.getByRole('region', { name: '교토 맛집 목록' })
  await expect(kyoto.getByText('171곳 · 타베로그 기준')).toBeVisible()
  await expect(kyoto.getByRole('group', { name: '지역' }).getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
  // 더 보기는 스크롤로 버튼이 보이면 자동으로 붙는다(누르지 않음).
  await kyoto.getByRole('button', { name: /더 보기 \(\d+\/171\)/ }).scrollIntoViewIfNeeded()
  await expect.poll(() => kyoto.locator('[data-gourmet-row]').count()).toBeGreaterThanOrEqual(40)
  await expect(kyoto.getByText(/&lt;|&gt;|&#39;/)).toHaveCount(0)

  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
    await kyoto.evaluate(element => { element.scrollIntoView({ block: 'start' }); scrollBy(0, -140) })
    await page.screenshot({ path: testInfo.outputPath(`gourmet-list-${width}.png`) })
  }
  const result = await new AxeBuilder({ page }).include('[aria-label="교토 맛집 목록"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(result.violations).toEqual([])
})
