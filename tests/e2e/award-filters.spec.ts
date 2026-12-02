import { expect, test } from '@playwright/test'

/**
 * 미쉐린·타베로그 선정 탭의 등급별 개수와 필터를 실제 로컬 DB로 확인한다.
 * - 미쉐린 2026 오사카: 빕 구르망 59, 스타 78, 셀렉티드 108
 * - 기존에 검증한 타베로그 백명점 1곳(후쿠타로)
 * - Tabelog Award 는 이용 조건상 전문을 저장하지 않아 공식 목록 링크로 보완
 */
test('선정 탭은 등급별 필터와 공식 목록 연결을 제공하고 선정 카드에서 저장·일정 추가가 된다', async ({ page }, run) => {
  await page.addInitScript(() => localStorage.setItem('pinlog.placeQuotaUntil', '1900000000000'))
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`award-${run.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-award-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('오사카 미식 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2026-11-30')
  await page.getByLabel('종료일').fill('2026-12-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()

  const initial = await page.evaluate(async () => {
    const res = await fetch('/api/v1/discovery?city=osaka')
    return { status: res.status, body: await res.json() }
  })
  expect(initial.status).toBe(200)
  const award = initial.body.sections.find((section: { category: string }) => section.category === 'award')
  expect(award.total).toBeGreaterThan(200)
  expect(initial.body.awardFacets.counts).toMatchObject({
    all: award.total,
    michelin_bib: 59,
    michelin_star: 78,
    tabelog_hyakumeiten: 1,
    tabelog_award: 0,
  })

  const bib = await page.evaluate(async () => {
    const res = await fetch('/api/v1/discovery?city=osaka&category=award&award=michelin_bib&limit=60')
    return { status: res.status, body: await res.json() }
  })
  expect(bib.status).toBe(200)
  expect(bib.body.total).toBe(59)
  expect(bib.body.items).toHaveLength(59)
  expect(new Set(bib.body.items.map((item: { key: string }) => item.key)).size).toBe(59)
  expect(bib.body.items.every((item: { award?: { kind: string } }) => item.award?.kind === 'michelin_bib')).toBe(true)

  const star = await page.evaluate(async () => {
    const res = await fetch('/api/v1/discovery?city=osaka&category=award&award=michelin_star&limit=60')
    return { status: res.status, body: await res.json() }
  })
  expect(star.body.total).toBe(78)
  expect(star.body.items.every((item: { award?: { kind: string } }) => item.award?.kind === 'michelin_star')).toBe(true)

  await page.locator('#discover-eat').scrollIntoViewIfNeeded()
  await page.getByRole('tab', { name: /미쉐린·타베로그 선정/ }).click()
  const panel = page.getByRole('tabpanel', { name: /미쉐린·타베로그 선정/ })
  await expect(page.getByRole('button', { name: '전체보기 246', exact: true })).toBeVisible()
  await panel.getByLabel('가격대').selectOption('¥¥¥¥')
  await expect(page.getByRole('button', { name: '전체보기 32', exact: true })).toBeVisible()
  await panel.getByLabel('가격대').selectOption('')
  await page.getByRole('button', { name: '미쉐린 빕 구르망 선정만 보기' }).click()
  await expect(page.getByRole('button', { name: '전체보기 59', exact: true })).toBeVisible()
  await expect(panel.locator('.discover-reason').filter({ hasText: '2026 미쉐린 빕 구르망' }).first()).toBeVisible()
  const firstBib = panel.locator('.discover-card').first()
  await firstBib.locator('h4 button').click()
  const detail = page.getByRole('dialog', { name: '장소 상세' })
  await expect(detail.getByText('2026 미쉐린 빕 구르망')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(detail).toBeHidden()
  await expect(panel.getByLabel('가격대')).toBeVisible()
  await panel.getByLabel('가격대').selectOption('¥')
  await expect(page.getByRole('button', { name: '전체보기 20', exact: true })).toBeVisible()
  await panel.getByLabel('가격대').selectOption('')
  await panel.getByLabel('음식 종류').selectOption('스시')
  await expect(panel.locator('.discover-card')).toHaveCount(3)
  await panel.getByLabel('음식 종류').selectOption('')
  await panel.getByLabel('지역').selectOption('키타')
  await expect(page.getByRole('button', { name: '전체보기 31', exact: true })).toBeVisible()
  await panel.getByLabel('지역').selectOption('')
  await expect(page.getByRole('button', { name: '전체보기 59', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '전체보기 59', exact: true }).click()
  await expect(panel.locator('.discover-card')).toHaveCount(10)
  await panel.getByRole('button', { name: '더 보기 (10/20)' }).click()
  await expect(panel.locator('.discover-card')).toHaveCount(20)
  await panel.getByRole('button', { name: '검증된 다음 20곳 불러오기' }).click()
  await expect(panel.locator('.discover-card')).toHaveCount(40)

  await page.getByRole('button', { name: '타베로그 백명점 선정만 보기' }).click()
  await expect(panel.locator('.discover-card')).toHaveCount(1)
  const fukutaro = panel.locator('.discover-card').filter({ hasText: '후쿠타로 본점' }).first()
  await expect(fukutaro).toBeVisible()
  await fukutaro.getByRole('button', { name: '후쿠타로 본점', exact: true }).click()

  await expect(detail.getByRole('heading', { name: '후쿠타로 본점' })).toBeVisible()
  await detail.getByRole('button', { name: '저장', exact: true }).click()
  await expect(detail.getByRole('button', { name: '저장됨', exact: true })).toBeVisible()
  await detail.getByRole('button', { name: '일정 추가', exact: true }).click()
  await expect(page.getByRole('status').filter({ hasText: /일차에/ })).toBeVisible()

  await page.getByRole('button', { name: 'Tabelog Award 선정만 보기' }).click()
  await expect(panel.getByText('조건에 맞는 선정 음식점이 없어요.')).toBeVisible()
  await expect(panel.getByRole('link', { name: '공식 선정 명단 ↗' })).toHaveAttribute('href', 'https://award.tabelog.com/en/restaurants')

  // 일정 추가 토스트에서 지도로 넘어가도 추천 좌표로 핀·카드가 보여야 한다.
  await page.getByRole('status').filter({ hasText: /일차에/ }).getByRole('button', { name: '지도에서 보기' }).click()
  await expect(page).toHaveURL(/\/plan$/)
  await expect(page.getByText('후쿠타로 본점').first()).toBeVisible()
})
