/**
 * @file reorder.spec.ts — 일정 순서 변경 회귀
 *
 * 데스크톱: 마우스 HTML5 드래그·위/아래 버튼. 모바일: HTML5 draggable 이 터치에서 동작하지 않아
 * 왼쪽 번호(레일)를 끄는 포인터 드래그로 순서를 바꾼다. 새로고침 뒤에도 순서가 남아야 한다.
 */
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'e2e-reorder-1234'
const saved = (page: Page) => expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')
const planTab = (page: Page) => page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true })

async function addDirect(page: Page, name: string, lat: string, lng: string) {
  await page.getByRole('button', { name: '장소 추가', exact: true }).first().click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill(name)
  await page.getByLabel('위도 (선택)').fill(lat)
  await page.getByLabel('경도 (선택)').fill(lng)
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  const close = page.getByRole('button', { name: '상세 닫기' })
  if (await close.isVisible().catch(() => false)) await close.click()
  await planTab(page).click()
  await saved(page)
}

test('일정 순서를 버튼·드래그(모바일은 터치)로 바꾸고 새로고침 뒤에도 유지한다', async ({ page }, info) => {
  await page.route(/maps\.googleapis\.com|tile\.openstreetmap\.org/, route => route.abort())
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(`reorder-${info.project.name}-${Date.now()}@example.com`)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('순서 변경 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-10-01')
  await page.getByLabel('종료일').fill('2027-10-01')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await planTab(page).click()
  await saved(page)
  for (const [name, lat] of [['가 장소', '34.6937'], ['나 장소', '34.6900'], ['다 장소', '34.6850']]) await addDirect(page, name, lat, '135.5023')

  const list = page.locator('.e-list')
  const order = () => list.locator('.row .card b').allInnerTexts()
  await expect.poll(order).toEqual(['가 장소', '나 장소', '다 장소'])

  // 버튼: 첫 항목을 아래로
  await list.locator('.row').first().getByRole('button', { name: '아래로 이동' }).click()
  await expect.poll(order).toEqual(['나 장소', '가 장소', '다 장소'])

  // 드래그: 세 번째를 맨 위로
  const rows = list.locator('.row')
  if (info.project.name === 'mobile') {
    await rows.nth(2).scrollIntoViewIfNeeded()
    const a = (await rows.nth(2).locator('.rail').boundingBox())!, b = (await rows.nth(0).locator('.rail').boundingBox())!
    const cdp = await page.context().newCDPSession(page)
    const at = (y: number) => [{ x: a.x + a.width / 2, y }]
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(a.y + a.height / 2) })
    for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(a.y + a.height / 2 + (b.y - a.y) * i / 10) })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } else {
    await rows.nth(2).dragTo(rows.nth(0))
  }
  await expect.poll(order).toEqual(['다 장소', '나 장소', '가 장소'])
  // 터치 드래그가 길게 누르기(선택 모드)로 바뀌지 않아야 한다.
  await expect(list.locator('.row input[type="checkbox"]')).toHaveCount(0)

  await saved(page)
  await page.reload()
  await planTab(page).click().catch(() => {})
  await expect.poll(order).toEqual(['다 장소', '나 장소', '가 장소'])
})
