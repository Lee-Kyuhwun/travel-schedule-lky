import { expect, test } from '@playwright/test'

/**
 * 방송·유튜브 맛집 탭의 실제 사용자 흐름.
 * Google Places 한도를 막아 둔 채로도 정적 큐레이션 → 상세 → 저장 → 일정 → 지도 연결이 되는지 확인한다.
 */
test('방송에서 만난 맛집을 프로그램별로 찾고 저장·일정·지도로 연결한다', async ({ page }, run) => {
  await page.clock.setFixedTime(new Date('2026-12-01T03:00:00Z'))
  await page.addInitScript(() => localStorage.setItem('pinlog.placeQuotaUntil', '1900000000000'))
  const calls: string[] = []
  const errors: string[] = []
  page.on('request', request => {
    if (/maps\.google|googleapis\.com|\/api\/v1\/hotpepper/.test(request.url())) calls.push(request.url())
  })
  page.on('pageerror', error => errors.push(error.message))

  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`broadcast-${run.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-broadcast-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('오사카 방송 맛집 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2026-12-04')
  await page.getByLabel('종료일').fill('2026-12-06')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()

  await page.getByRole('button', { name: '음식·쇼핑', exact: true }).click()
  await expect(page.getByRole('heading', { name: '무엇을 먹고, 어디서 봤고, 무엇을 살까' })).toBeVisible()
  await page.getByRole('button', { name: '방송 맛집', exact: true }).click()

  const panel = page.locator('.bf-panel')
  await expect(panel.getByRole('heading', { name: '방송에서 만난 맛집' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '전체 41', exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: '오사카 오쌍뽀 31', exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: '고독한 미식가 2', exact: true })).toBeVisible()

  await panel.getByRole('button', { name: '성시경의 먹을텐데 2', exact: true }).click()
  await expect(panel.locator('.discover-card')).toHaveCount(2)
  await expect(panel.getByRole('button', { name: '타코우메 본점', exact: true })).toBeVisible()
  await panel.getByRole('button', { name: '타코우메 본점', exact: true }).click()

  const detail = page.getByRole('dialog', { name: '장소 상세' })
  await expect(detail.getByRole('heading', { name: '타코우메 본점' })).toBeVisible()
  await expect(detail.locator('.discover-broadcast')).toContainText('오사카 특집 2편 · 2022-10-15')
  await expect(detail.locator('.discover-broadcast')).toContainText('광고·협찬 표기 미확인')
  await expect(detail.getByRole('link', { name: '방송 원본 보기 ↗' }))
    .toHaveAttribute('href', 'https://www.youtube.com/watch?v=kSoZA3FPOQs')
  await expect(detail.getByRole('link', { name: 'Google Maps ↗' })).toHaveAttribute('href', /google\.com\/maps/)

  await detail.getByRole('button', { name: '저장', exact: true }).click()
  await expect(detail.getByRole('button', { name: '저장됨', exact: true })).toBeVisible()
  await detail.getByRole('combobox', { name: '추가할 일차', exact: true }).selectOption('1')
  await detail.getByRole('button', { name: '일정 추가', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: /2일차에/ })).toBeVisible()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

  // 상세·저장·일정 추가까지는 Google Places/지도 요청이 0회여야 한다.
  expect(calls).toEqual([])
  expect(errors).toEqual([])

  // 모바일·폴더블·데스크톱에서 가로 스크롤 없이 같은 콘텐츠가 보인다.
  for (const viewport of [{ width: 390, height: 844 }, { width: 673, height: 841 }, { width: 1280, height: 900 }]) {
    await page.setViewportSize(viewport)
    await expect(panel.getByRole('heading', { name: '방송에서 만난 맛집' })).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `${viewport.width}px 가로 스크롤`).toBeLessThanOrEqual(1)
  }
  await page.setViewportSize({ width: 1280, height: 900 })

  // 명시적으로 '지도에서 보기'를 눌렀을 때만 기존 일정 지도로 이동한다.
  await page.getByRole('status').filter({ hasText: /2일차에/ }).getByRole('button', { name: '지도에서 보기' }).click()
  await expect(page).toHaveURL(/\/plan$/)
  await expect(page.getByText('타코우메 본점').first()).toBeVisible()
})
