import { expect, test, type Page } from '@playwright/test'

// 목적지(일본) 시간대 기준 오늘. 앱의 tripPhase.todayInZone 과 같은 규칙을 쓴다.
const todayJst = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const shift = (iso: string, days: number) => {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const PASSWORD = 'e2e-status-local-1234'

async function signUp(page: Page, email: string) {
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
}

async function createTrip(page: Page, start: string, end: string, name: string) {
  await page.getByLabel('여행 이름').fill(name)
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill(start)
  await page.getByLabel('종료일').fill(end)
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: /오사카에서/ })).toBeVisible()
}

// 기존 내비게이션·전체보기(카테고리)는 상태와 무관하게 남아 있어야 한다.
async function expectBaseNav(page: Page) {
  await expect(page.getByRole('navigation', { name: '여행 홈 카테고리' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '여행 메뉴' })).toBeVisible()
  await expect(page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true })).toBeVisible()
}

test('여행 전: D-day와 준비 바로가기를 먼저 보여주고 기존 내비를 유지한다', async ({ page }, run) => {
  await signUp(page, `status-before-${run.project.name}-${Date.now()}@example.com`)
  await createTrip(page, shift(todayJst, 5), shift(todayJst, 7), '여행 전 상태')

  const panel = page.getByRole('region', { name: '여행 준비' })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('여행 전')).toBeVisible()
  await expect(panel.getByRole('heading', { name: '출발까지 D-5' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '준비물 체크' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '공항 이동·긴급 정보' })).toBeVisible()
  // 여행 기록 요약은 여행 후에만 나온다.
  await expect(page.getByRole('region', { name: '여행 기록 요약' })).toHaveCount(0)
  await expectBaseNav(page)
})

test('여행 중: 오늘 일정·지도 바로가기를 먼저 보여준다', async ({ page }, run) => {
  await signUp(page, `status-during-${run.project.name}-${Date.now()}@example.com`)
  await createTrip(page, todayJst, shift(todayJst, 2), '여행 중 상태')

  const panel = page.getByRole('region', { name: '여행 중 안내' })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('여행 중')).toBeVisible()
  await expect(panel.getByRole('heading', { name: /여행 1일차/ })).toBeVisible()
  await expect(panel.getByRole('button', { name: '일정', exact: true })).toBeVisible()
  await expect(panel.getByRole('button', { name: '지도 열기' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '교통·긴급 정보' })).toBeVisible()
  // 여행 기록 요약은 여행 중에는 나오지 않는다.
  await expect(page.getByRole('region', { name: '여행 기록 요약' })).toHaveCount(0)
  await expectBaseNav(page)
})

test('여행 후: 기록·구매·목록 바로가기와 여행 기록 요약을 보여준다', async ({ page }, run) => {
  await signUp(page, `status-after-${run.project.name}-${Date.now()}@example.com`)
  await createTrip(page, shift(todayJst, -5), shift(todayJst, -3), '여행 후 상태')

  // 요약 섹션('여행 기록 요약')과 구분해 상태 패널만 고른다.
  const panel = page.getByRole('region', { name: '여행 기록', exact: true })
  await expect(panel).toBeVisible()
  await expect(panel.getByText('여행 후')).toBeVisible()
  await expect(panel.getByRole('heading', { name: '여행을 마쳤어요' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '전체 일정 보기' })).toBeVisible()
  await expect(panel.getByRole('button', { name: '지난 여행 목록' })).toBeVisible()

  // 여행 기록 요약: 기간·등록 일정·경비·사올 것·메모만 보여주고,
  // 저장된 값이 없는 방문 완료·사진은 '기록 없음'으로 밝힌다(방문 추정 금지).
  const record = page.getByRole('region', { name: '여행 기록 요약' })
  await expect(record).toBeVisible()
  await expect(record.getByRole('heading', { name: '여행 기록' })).toBeVisible()
  await expect(record.getByText('여행 기간', { exact: true })).toBeVisible()
  await expect(record.getByText('실제 방문', { exact: true })).toBeVisible()
  await expect(record.getByText('여행 사진', { exact: true })).toBeVisible()
  await expect(record.getByText('기록 없음').first()).toBeVisible()
  // 모바일(390px)·데스크톱 모두 가로 넘침이 없어야 한다.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  await expectBaseNav(page)
})
