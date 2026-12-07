import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test.use({ serviceWorkers: 'block' })

test('DB 후보 검색과 검증된 NOW 장소를 연결한다', async ({ page }, info) => {
  await page.addInitScript(() => localStorage.setItem('pinlog.placeQuotaUntil', '1900000000000'))
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`spots-${info.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-kansai-spots-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('간사이 장소 확인')
  await page.getByLabel('여행 도시').fill('오사카 · 교토 · 나라')
  await page.getByLabel('시작일').fill('2026-12-06')
  await page.getByLabel('종료일').fill('2026-12-08')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

  // NOW: 첨부 패키지의 SNS 화제 장소(오사카성 천수각 화제도 98 등)가 사진과 함께 보인다
  const buzz = page.getByRole('region', { name: 'SNS에서 소개된 장소' })
  await buzz.getByRole('button', { name: /전체보기/ }).click()
  await expect(buzz.getByRole('button', { name: '오사카성 천수각 상세 보기' })).toBeAttached()
  const buzzImg = buzz.locator('[data-now] img').first()
  await buzzImg.scrollIntoViewIfNeeded()
  await expect.poll(() => buzzImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 15_000 }).toBe(true)
  // 사진은 원본 비율과 무관하게 정사각형으로 보인다
  const box = await buzzImg.boundingBox()
  expect(Math.abs((box?.width ?? 0) - (box?.height ?? 1))).toBeLessThanOrEqual(1)
  await buzz.screenshot({ path: `test-results/now-buzz-${info.project.name}.png` })
  // 패키지 태그로 만든 신규·급상승 선반도 함께 보인다
  const fresh = page.getByRole('region', { name: '새로 문을 연 장소' })
  await fresh.getByRole('button', { name: /전체보기/ }).click()
  await expect(fresh.locator('[data-now]').first()).toBeAttached()
  // 다른 테마 선반은 위 선반과 같은 장소를 보여 주지 않는다
  const night = page.getByRole('region', { name: '야경이 예쁜 곳' })
  await expect(night.locator('[data-now]').first()).toBeVisible()
  const socialKeys = await page.getByRole('region', { name: 'SNS에서 소개된 장소' }).locator('[data-now]').evaluateAll(els => els.map(e => e.getAttribute('data-now')))
  const nightKeys = await night.locator('[data-now]').evaluateAll(els => els.map(e => e.getAttribute('data-now')))
  expect(nightKeys.filter(k => socialKeys.includes(k))).toEqual([])
  // 첨부 장소 이름을 누르면 검색 목록을 거치지 않고 바로 상세가 열린다
  // 이름이 아니라 사진(카드 아무 곳)을 눌러도 상세 페이지가 열린다
  const castle = buzz.locator('[data-now]').filter({ hasText: '오사카성 천수각' })
  await castle.locator('img').click({ force: true })
  const pickDialog = page.getByRole('dialog', { name: '장소 상세' })
  await expect(pickDialog.locator('.pd-title')).toContainText('오사카성')
  await expect(pickDialog.getByRole('group', { name: '장소 사진' }).getByRole('img').first()).toHaveAttribute('src', await castle.locator('img').getAttribute('src') ?? '')
  // 바텀시트가 아니라 화면 전체를 쓰는 페이지, 주소에 /place 가 붙는다
  const vp = page.viewportSize()!
  const box2 = await pickDialog.boundingBox()
  expect(box2!.width).toBeGreaterThanOrEqual(vp.width - 1)
  expect(box2!.height).toBeGreaterThanOrEqual(vp.height - 1)
  await expect(page).toHaveURL(/\/place$/)
  // 브라우저 뒤로가기로 닫히고, 다시 열면 상단 ‘뒤로’ 버튼으로도 닫힌다
  await page.goBack()
  await expect(pickDialog).toBeHidden()
  await expect(page).not.toHaveURL(/\/place$/)
  await castle.locator('img').click({ force: true })
  await pickDialog.getByRole('button', { name: '뒤로' }).click()
  await expect(pickDialog).toBeHidden()
  await expect(page).not.toHaveURL(/\/place$/)
  // 첨부 탐닉 맛집(영상 평가)은 맛집 탭의 '한국인 여행객'으로 옮겼다: 극찬 맛집이 먼저, 패키지 실사 사진
  await page.locator('#discover-eat').scrollIntoViewIfNeeded()
  await page.getByRole('tablist', { name: '맛집 선정 기준' }).getByRole('tab', { name: /^한국인 여행객/ }).click()
  const tamnik = page.getByRole('tabpanel')
  await expect(tamnik.locator('[data-now]').first()).toContainText('극찬')
  await expect(tamnik.locator('[data-now] img').first()).toHaveAttribute('src', /^\/tamnik\/[\w-]{12}\.jpg$/)
  const opening = page.getByRole('region', { name: '새로 문을 연 장소' })
  const pending = opening.locator('[data-now="s:osaka_spot_017"]')
  await expect(pending.getByRole('link', { name: '오사카 지점 공식 안내 ↗' })).toHaveAttribute('href', 'https://immersivejourney.jp/locations/osaka/')
  await expect(pending.locator('img')).toHaveCount(0)
  const social = page.getByRole('region', { name: 'SNS에서 소개된 장소' })
  const tower = opening.locator('[data-spot="osaka:yodoyabashi-gate-tower"]')
  const forest = social.locator('[data-spot="osaka:umekita-forest"]')
  await expect(tower).toBeVisible()
  await expect(forest).toBeVisible()
  await forest.getByText('정보 출처').click()
  await expect(forest.getByRole('link', { name: /원본 영상/ })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=VhSKsOq0Fws')
  await forest.getByRole('button', { name: /저장/ }).click()
  await expect(forest.getByRole('button', { name: /저장/ })).toHaveAttribute('aria-pressed', 'true')
  await tower.getByRole('button', { name: /일정 추가/ }).click()
  await expect(page.locator('.ui-toast')).toContainText('일차에')
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  const candidates = page.getByRole('region', { name: '첨부한 간사이 장소' })
  await candidates.getByRole('button', { name: '장소 목록 보기' }).click()
  await expect(candidates.getByRole('status')).toHaveText('223곳')
  await candidates.getByRole('searchbox', { name: '간사이 장소 검색' }).fill('요도야바시 게이트타워')
  await expect(candidates.getByRole('status')).toHaveText('1곳')
  await expect(candidates.getByRole('button', { name: '상세 보기' })).toBeVisible()
  if (info.project.name === 'desktop') {
    for (const width of [320, 390, 673, 841, 1024, 1280, 1440, 2560]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0)
      if (width === 390 || width === 1280) {
        const result = await new AxeBuilder({ page }).include('#discover-trend').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
        expect(result.violations).toEqual([])
      }
    }
  }
  await page.reload()
  await expect(social.locator('[data-spot="osaka:umekita-forest"]').getByRole('button', { name: /저장/ })).toHaveAttribute('aria-pressed', 'true')
  for (const [city, count] of [['kyoto', '224곳'], ['nara', '123곳']]) {
    await page.getByLabel('여행 도시 변경').selectOption(city)
    const guide = page.getByRole('region', { name: '첨부한 간사이 장소' })
    await expect(guide).toHaveAttribute('data-city', city)
    await guide.getByRole('button', { name: '장소 목록 보기' }).click()
    await expect(guide.getByRole('status')).toHaveText(count)
  }
})
