import { expect, test } from '@playwright/test'

/**
 * 장소 상세(NOL·트리플 상세 구조): 사진 → 소개 → '이 근처 맛집·명소'(우리 DB) → 기본정보 → 리뷰 순서.
 * Google 한도를 막아 둔 채 DB 경로만으로 근처 추천이 채워지는지 확인한다.
 */
test.use({ serviceWorkers: 'block' })

test('장소 상세에 DB 근처 맛집·명소를 가까운 순으로 보여 준다', async ({ page }, run) => {
  await page.addInitScript(() => localStorage.setItem('pinlog.placeQuotaUntil', '1900000000000'))
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))

  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`detail-${run.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-place-detail-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('오사카 상세 확인')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2026-12-10')
  await page.getByLabel('종료일').fill('2026-12-12')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()

  // SNS 피드 첫 카드(DB 장소)의 이름 버튼으로 상세를 연다
  await page.locator('.discover-card').first().getByRole('button').first().click()

  const detail = page.getByRole('dialog', { name: '장소 상세' })
  const picks = detail.getByRole('region', { name: '이 근처 PINLOG 추천 맛집·명소' })
  await expect(picks).toBeVisible()
  await expect(picks.locator('.ui-place-card').first()).toBeVisible()
  const metas = await picks.locator('.ui-place-card-meta').allInnerTexts()
  expect(metas.length).toBeGreaterThan(0)
  // 가까운 순: 거리 표기(m/km)가 오름차순
  const meters = metas.map(m => { const d = m.match(/([\d.]+)(k?m)$/); return d ? Number(d[1]) * (d[2] === 'km' ? 1000 : 1) : NaN })
  expect(meters).toEqual([...meters].sort((a, b) => a - b))
  await expect(detail.getByRole('heading', { name: '기본정보' })).toBeVisible()
  // 첨부 간사이 사진(사용자 결정: 개인 저장용)이 갤러리 첫 장으로 실제 로드된다
  const photo = detail.locator('.pd-photo img').first()
  await photo.scrollIntoViewIfNeeded()
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 15_000 }).toBe(true)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  await detail.screenshot({ path: `test-results/place-detail-${run.project.name}.png` })
  expect(errors).toEqual([])
})
