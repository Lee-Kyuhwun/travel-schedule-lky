import { expect, test, type Page } from '@playwright/test'

// 목적지(일본) 시간대 기준 오늘. 앱의 tripPhase.todayInZone 과 같은 규칙을 쓴다.
const todayJst = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const shift = (iso: string, days: number) => {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}
const PASSWORD = 'e2e-jp-tools-local-1234'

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

test('여행 도구: 긴급·안전 정보와 상황별 일본어를 복사·큰 글자로 쓴다', async ({ page }, run) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await signUp(page, `jp-tools-${run.project.name}-${Date.now()}@example.com`)
  await createTrip(page, shift(todayJst(), 3), shift(todayJst(), 5), '도구 확인')

  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '여행 도구' }).click()

  // 긴급 연락처: 접지 않고 바로 걸 수 있는 tel 링크
  const safety = page.getByRole('region', { name: '긴급·안전 정보' })
  await expect(safety).toBeVisible()
  await expect(safety.getByRole('heading', { level: 3, name: '긴급·안전 정보' })).toBeVisible()
  await expect(safety.getByRole('link', { name: /110번으로 전화/ })).toHaveAttribute('href', 'tel:110')
  await expect(safety.getByRole('link', { name: /119번으로 전화/ })).toHaveAttribute('href', 'tel:119')

  // 접힌 항목: 여권 분실·지진·의료 안내와 공식 링크
  await safety.getByText('여권 분실 대응', { exact: true }).click()
  await expect(safety.getByText(/6,240엔/)).toBeVisible()
  await safety.getByText('지진·재난 발생 시', { exact: true }).click()
  await expect(safety.getByRole('link', { name: /Safety tips/ }).first()).toHaveAttribute('href', 'https://www.jnto.go.jp/safety-tips/kor/index.html')
  await safety.getByText('외국인 의료기관', { exact: true }).click()
  await expect(safety.getByText(/119에 신고/)).toBeVisible()
  await expect(safety.getByText(/확인 출처/)).toBeVisible()

  // 상황별 일본어: 카테고리 전환 → 원문 복사 → 큰 글자 모달
  const phrases = page.getByRole('region', { name: '상황별 일본어' })
  await expect(phrases).toBeVisible()
  await phrases.getByRole('button', { name: '긴급 상황' }).click()
  await expect(phrases.getByText('助けてください')).toBeVisible()
  await phrases.getByRole('button', { name: '복사' }).first().click()
  await expect(page.getByText(/일본어 원문을 복사했어요/)).toBeVisible()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('助けてください')

  await phrases.getByRole('button', { name: '크게 보기' }).first().click()
  const dialog = page.getByRole('dialog', { name: '일본어 크게 보기' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByText('助けてください')).toBeVisible()
  await dialog.getByRole('button', { name: '닫기' }).click()
  await expect(dialog).toBeHidden()

  // 정적 콘텐츠뿐이라 도구 화면에서 외부 요청 없이 보이고, 가로 넘침도 없다.
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
})
