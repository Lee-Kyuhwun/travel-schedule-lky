import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block', reducedMotion: 'reduce' })

test('지도에서 보기로 선택한 도시·지역의 전체 결과를 보고 목록으로 돌아온다', async ({ page }, testInfo) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  await page.route('**/rest/v1/kansai_gourmet_catalog*', route => route.fulfill({ status: 503, json: {} }))
  const placesCalls: string[] = []
  await page.route('**/maps.googleapis.com/maps/api/js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      class TestMap {
        constructor(el) { this.el = el }
        addListener() { return { remove() {} } }
        fitBounds(bounds) { this.el.dataset.fitCount = bounds.points.length }
        getBounds() { return undefined }
        getCenter() { return undefined }
        getZoom() { return 15 }
        panTo() {}
        setCenter() {}
        setZoom() {}
      }
      class TestBounds {
        points = [];
        extend(point) { this.points.push(point) }
      }
      class TestMarker {
        constructor({ map, title, content }) {
          this.button = document.createElement('button')
          this.button.setAttribute('aria-label', title)
          this.button.append(content)
          map.el.append(this.button)
        }
        addEventListener(_, click) { this.button.addEventListener('click', click) }
        set map(value) { if (!value) this.button.remove() }
      }
      window.google = { maps: {
        Map: TestMap, LatLngBounds: TestBounds, marker: { AdvancedMarkerElement: TestMarker },
        importLibrary: async name => {
          if (name === 'places') window.__gourmetPlacesCalls = (window.__gourmetPlacesCalls ?? 0) + 1
          return {}
        },
        event: { addListenerOnce() {}, trigger() {} }
      }}
      window.__pinlogGm?.()
    `,
  }))
  page.on('request', request => {
    if (new URL(request.url()).hostname === 'places.googleapis.com') placesCalls.push(request.url())
  })

  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}`)
  await page.getByRole('navigation', { name: '여행 홈 카테고리' }).getByRole('button', { name: '맛집' }).click()
  await page.getByRole('button', { name: '교토', exact: true }).click()
  const kyoto = page.getByRole('region', { name: '교토 맛집 목록' })
  await kyoto.getByRole('button', { name: '기온', exact: true }).click()
  await kyoto.getByRole('button', { name: '리뷰 많은순' }).click()
  const mapButton = kyoto.getByRole('button', { name: '지도에서 보기', exact: true })
  await expect(mapButton).toBeVisible({ timeout: 4_000 })
  await mapButton.focus()
  await mapButton.press('Enter')

  const dialog = page.getByRole('dialog', { name: '교토 맛집 지도' })
  const map = dialog.getByRole('region', { name: '일정 지도' })
  await expect(dialog.getByText('기온 · 21곳')).toBeVisible()
  await expect(map.getByRole('button')).toHaveCount(21)
  await expect(map).toHaveAttribute('data-fit-count', '21')
  await expect(map.getByRole('button', { name: '야마모토 멘조', exact: true })).toHaveCount(0)
  await map.getByRole('button', { name: '스미비 가포 이후키', exact: true }).click()
  const select = dialog.getByRole('combobox', { name: '지도에서 찾을 맛집' })
  await expect(select).toHaveValue('kyoto-26017706')
  await expect(dialog.getByRole('button', { name: /스미비 가포 이후키.*타베로그/ })).toBeVisible()
  await select.selectOption({ label: '기온 도쿠야' })
  await expect(dialog.getByRole('button', { name: /기온 도쿠야.*상세 보기/ })).toBeVisible()
  await expect(dialog.getByRole('button', { name: '목록으로 돌아가기' })).toBeVisible()

  for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await dialog.evaluate(el => el.scrollWidth - el.clientWidth), `${width}px`).toBeLessThanOrEqual(0)
    if (width === 390 || width === 1280) {
      const axe = await new AxeBuilder({ page }).include('dialog[open]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      expect(axe.violations).toEqual([])
      await page.screenshot({ path: testInfo.outputPath(`gourmet-map-${width}.png`) })
    }
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(mapButton).toBeFocused()
  await expect(kyoto.getByRole('button', { name: '기온', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(kyoto.getByRole('button', { name: '리뷰 많은순' })).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => (window as Window & { __gourmetPlacesCalls?: number }).__gourmetPlacesCalls ?? 0)).toBe(0)
  expect(placesCalls).toHaveLength(0)
})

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
