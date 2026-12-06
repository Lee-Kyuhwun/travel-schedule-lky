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
  await expect(picks.locator('.pd-pick-card').first()).toBeVisible()
  await expect(picks.locator('.pd-pick-card .pd-pick-tile').first()).toBeVisible()
  const metas = await picks.locator('.pd-pick-card span:last-child').allInnerTexts()
  expect(metas.length).toBeGreaterThan(0)
  // 사진 없는 DB 장소도 무엇을 파는지: OSM 영문 cuisine 값 대신 한국어 음식 종류 라벨(poiCuisineOf)
  expect(metas.join(' ')).not.toMatch(/\b(barbecue|chinese|japanese|coffee_shop|beef_bowl)\b/)
  // 가게 사진이 없으면 음식 대표 사진: 카드에 '대표 사진' 표기, 대체 텍스트, 목록 아래 Commons 출처(CC 라이선스)
  const sample = picks.locator('img.pd-pick-tile[alt*="대표 사진"]').first()
  await expect(sample).toBeVisible()
  await expect.poll(() => sample.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { timeout: 15_000 }).toBe(true)
  expect(metas.some(m => m.includes('대표 사진'))).toBe(true)
  await expect(picks.locator('.pd-credit')).toContainText('이 가게의 사진이 아니에요')
  await expect(picks.locator('.pd-credit a').first()).toHaveAttribute('href', /commons\.wikimedia\.org\/wiki\/File:/)
  await picks.screenshot({ path: `test-results/place-detail-picks-${run.project.name}.png` })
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
  // 근처 추천을 누르면 Google 지도 대신 그 장소의 상세로 바뀌고, 닫으면 원래 상세로 돌아온다
  const first = picks.locator('.pd-pick-card').first()
  const pickName = (await first.locator('b').innerText()).trim()
  const before = await detail.locator('.pd-title').innerText()
  await first.click()
  await expect(page.getByRole('dialog', { name: '장소 상세' }).locator('.pd-title')).toHaveText(pickName)
  await page.getByRole('button', { name: '원래 장소로 돌아가기' }).click()
  await expect(detail.locator('.pd-title')).toHaveText(before)
  expect(pickName.length).toBeGreaterThan(0)
  expect(page.context().pages()).toHaveLength(1)
  expect(errors).toEqual([])
})
