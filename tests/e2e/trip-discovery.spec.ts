import { expect, test } from '@playwright/test'

test('도시별 여행 홈에서 Google 상세 한도 없이 저장하고 일정에 추가한다', async ({ page }, run) => {
  await page.clock.setFixedTime(new Date('2026-11-28T03:00:00Z'))
  await page.addInitScript(() => localStorage.setItem('pinlog.placeQuotaUntil', '1900000000000'))
  const calls: string[] = []
  const errors: string[] = []
  page.on('request', request => {
    if (/maps\.google|googleapis\.com|\/api\/v1\/hotpepper/.test(request.url())) calls.push(request.url())
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error' && /same key|hydration/i.test(message.text())) errors.push(message.text())
  })

  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`discovery-${run.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-discovery-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('간사이 여행')
  await page.getByLabel('여행 도시').fill('오사카 · 교토 · 나라')
  await page.getByLabel('시작일').fill('2026-11-30')
  await page.getByLabel('종료일').fill('2026-12-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()

  const city = page.getByLabel('여행 도시 변경')
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
  const opening = page.getByRole('region', { name: '새로 문을 연 장소' })
  // DB 근거 피드가 로드되면 opened_at 확인 장소 수(현재 1곳), 실패하면 정적 폴백 3곳이다.
  // 데이터.source 와 무관하게 섹션이 카드를 렌더하는지 확인한다.
  await expect(opening.locator('.discover-card').first()).toBeVisible()
  await city.selectOption('kyoto')
  await expect(page.getByRole('heading', { level: 1, name: /교토의 골목/ })).toBeVisible()
  await city.selectOption('nara')
  await expect(page.getByRole('heading', { level: 1, name: /사슴 공원 너머/ })).toBeVisible()
  await city.selectOption('osaka')

  const search = page.getByRole('searchbox', { name: '장소, 음식, 지역 검색' })
  await search.fill('기쓰네 우동')
  await page.getByRole('button', { name: '도톤보리 이마이 본점 일정 추가', exact: true }).click()
  const detail = page.getByRole('dialog', { name: '장소 상세' })
  await expect(detail.getByRole('heading', { name: '도톤보리 이마이 본점' })).toBeVisible()
  await detail.getByText('추천 출처', { exact: false }).click()
  await expect(detail.getByRole('link', { name: '이마이 공식 메뉴' })).toBeVisible()
  await expect(detail.getByRole('link', { name: 'Google Maps' })).toHaveAttribute('href', /google\.com\/maps/)
  await expect(detail.getByText(/Google 장소 조회 한도/)).toBeVisible()

  await detail.getByRole('button', { name: '저장', exact: true }).click()
  await expect(detail.getByRole('button', { name: '저장됨', exact: true })).toBeVisible()
  await detail.getByRole('combobox', { name: '추가할 일차', exact: true }).selectOption('1')
  await detail.getByRole('button', { name: '일정 추가', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: '2일차에' })).toBeVisible()
  await expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
  expect(calls).toEqual([])
  expect(errors).toEqual([])

  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('도톤보리 이마이 본점', { exact: true }).first()).toBeVisible()
})
