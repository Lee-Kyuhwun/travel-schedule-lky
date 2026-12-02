import { expect, test } from '@playwright/test'

/**
 * SNS·현지 매체 피드가 DB 수집 데이터로 렌더되고, 카드에서 저장·일정 추가가 되는지 확인한다.
 * 수집 데이터가 없는 깨끗한 DB 에서는 섹션이 숨겨지는 것이 정상이므로, 이 테스트는
 * 로컬 수집 데모 데이터가 있는 환경에서만 실행한다.
 */
test('SNS DB 피드가 모바일·Fold·데스크톱에서 원본 출처와 저장·일정 추가를 제공한다', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', '뷰포트를 테스트 안에서 직접 바꾸므로 한 번만 실행한다')
  await page.clock.setFixedTime(new Date('2026-11-30T03:00:00Z'))
  await page.addInitScript(() => localStorage.setItem('pinlog.placeQuotaUntil', '1900000000000'))
  const externalSns: string[] = []
  page.on('request', request => {
    if (/youtube\.com\/feeds|googleapis\.com\/youtube|instagram\.com|tiktok\.com|blog\.naver\.com/.test(request.url())) {
      externalSns.push(request.url())
    }
  })

  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`sns-${info.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-sns-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('SNS 검증 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2026-11-30')
  await page.getByLabel('종료일').fill('2026-12-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

  const section = page.locator('section.sns-trend')
  await expect(section).toBeVisible({ timeout: 30_000 })
  await expect(section.getByRole('heading', { name: '지금 SNS에서 뜨는 곳' })).toBeVisible()
  const rangeGroup = section.getByRole('group', { name: 'SNS 트렌드 기간' })
  await expect(rangeGroup.getByRole('button', { name: /7일/ })).toBeVisible()
  await rangeGroup.getByRole('button', { name: /7일/ }).click()
  await expect(section.locator('.sns-card').first()).toBeVisible()
  await rangeGroup.getByRole('button', { name: /전체 기간/ }).click()
  await expect(section.locator('.sns-card').first()).toBeVisible()
  await expect(section.locator('.sns-card-original').first()).toBeVisible()
  await expect(section.locator('.sns-card-checked').first()).toContainText('확인')

  // 초기에는 6장 미리보기다. 전체보기를 펼치면 API 가 내려준 social/media 카드가 6장보다 많다.
  await section.getByRole('button', { name: /전체보기/ }).click()
  await expect.poll(() => section.locator('.sns-card').count()).toBeGreaterThan(6)

  const card = section.locator('.sns-card').first()
  const name = (await card.locator('h3 button').innerText()).trim()
  const save = card.getByRole('button', { name: `${name} 저장`, exact: true })
  await save.click()
  await expect(save).toHaveAttribute('aria-pressed', 'true')
  await card.getByRole('button', { name: `${name} 일정 추가`, exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '추가했어요' })).toBeVisible()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

  for (const width of [390, 673, 1280] as const) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 })
    await expect(section).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `${width}px 에서 가로 넘침`).toBeLessThanOrEqual(0)
  }

  // 새로고침 뒤에도 일정에 남아 있는지 확인한다(토스트만 보고 끝내지 않는다).
  await page.reload()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
  expect(externalSns).toEqual([])
})
