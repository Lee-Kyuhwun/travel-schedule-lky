import { expect, test } from '@playwright/test'

/**
 * 추천 피드의 커서 페이지네이션과 DB 근거 섹션을 실제 로그인 세션에서 검증한다.
 * 오프셋과 달리 다음 페이지에 중복·누락이 없고, 초기 응답에 모든 장소를 담지 않는다.
 */
test('카테고리별 커서 페이지네이션은 전체를 중복 없이 읽고 초기 응답을 줄인다', async ({ page }, run) => {
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`pagination-${run.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill('e2e-pagination-local-1234')
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await expect(page.getByRole('button', { name: '새 여행 만들기' }).first()).toBeVisible()

  const initial = await page.evaluate(async () => {
    const res = await fetch('/api/v1/discovery?city=osaka')
    return { status: res.status, body: await res.json() }
  })
  expect(initial.status).toBe(200)
  const table = initial.body.sections.find((section: { category: string }) => section.category === 'table')
  expect(table).toBeTruthy()
  expect(table.total).toBeGreaterThan(40)
  expect(table.items.length).toBeLessThanOrEqual(40)
  expect(table.nextCursor).toBeTruthy()

  // 커서를 따라가며 전체 키를 모은다. 마지막 페이지에서 커서가 null 이어야 한다.
  const collected = await page.evaluate(async () => {
    const keys: string[] = []
    let cursor: string | null = null
    for (let i = 0; i < 40; i++) {
      const query = new URLSearchParams({ city: 'osaka', category: 'table', limit: '20' })
      if (cursor) query.set('cursor', cursor)
      const res = await fetch(`/api/v1/discovery?${query}`)
      if (!res.ok) return { error: res.status, keys }
      const page = await res.json()
      keys.push(...page.items.map((item: { key: string }) => item.key))
      cursor = page.nextCursor
      if (!cursor) return { error: null, keys, pages: i + 1 }
    }
    return { error: 'too many pages', keys }
  })
  expect(collected.error).toBeNull()
  expect(new Set(collected.keys).size).toBe(collected.keys.length)
  expect(collected.keys.length).toBe(table.total)
})
