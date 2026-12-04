/**
 * @file shopping-list.spec.ts — 사올 것 체크리스트 E2E
 *
 * 역할: 상품 추가·수정·삭제·구매 완료·사진·전체 금액 합계·새로고침 유지와
 *       모바일(390)·Galaxy Z Fold 안쪽(673)·데스크톱(1280) 가로 넘침을 실제 브라우저로 확인한다.
 * 실행: `npm run test:e2e -- tests/e2e/shopping-list.spec.ts`
 */

import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'e2e-shopping-1234'
const stamp = Date.now().toString(36)
const onePixelPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=',
  'base64',
)

const saved = (page: Page) => expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

async function signUp(page: Page, email: string) {
  await page.goto('/login?account=1')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기' }).click()
  await expect(page.getByRole('heading', { name: '첫 여행을 만들어보세요' })).toBeVisible()
}

test('사올 것 체크리스트는 추가·수정·삭제·완료·사진·합계를 저장하고 세 화면 폭에서 넘치지 않는다', async ({ page }, info) => {
  // 기존 환율 정보가 있을 때만 원화 보조 정보를 보여주는지 확인한다.
  await page.addInitScript(() => localStorage.setItem('pinlog.fx.jpy100krw', '900'))
  await signUp(page, `shopping-${info.project.name}-${stamp}@example.com`)

  // 2일짜리 여행을 만들고 사올 것 화면으로 바로 이동한다.
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('E2E 쇼핑 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2026-12-11')
  await page.getByLabel('종료일').fill('2026-12-12')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'E2E 쇼핑 여행' })).toBeVisible()
  await saved(page)

  const tripId = new URL(page.url()).hash.split('/')[2]
  await page.goto(`/#/trip/${tripId}/shopping`)
  const sheet = page.locator('aside.sheet')
  const form = sheet.locator('form.shop-form')
  const summary = sheet.locator('.shop-summary')
  await expect(sheet.getByRole('heading', { name: '사올 것 리스트' })).toBeVisible()
  await expect(summary).toContainText('¥0')

  // 1. 사진·메모·전체 가격이 있는 상품을 추가한다.
  await form.getByLabel('상품명').fill('립밤')
  await form.getByLabel(/가격/).fill('11000')
  await form.getByLabel('메모').fill('무향 · 2개')
  await form.getByLabel('사진 선택').setInputFiles({ name: 'lip.png', mimeType: 'image/png', buffer: onePixelPng })
  await expect(form.locator('.shop-preview')).toBeVisible()
  await form.getByRole('button', { name: '추가', exact: true }).click()

  const lip = sheet.locator('.shop-row').filter({ hasText: '립밤' })
  await expect(lip).toBeVisible()
  await expect(lip.locator('.shop-name')).toHaveText('립밤')
  await expect(lip.locator('.shop-price')).toHaveText('¥11,000')
  await expect(lip.locator('.shop-memo')).toHaveText('무향 · 2개')
  await expect(lip.locator('.shop-thumb img')).toBeVisible()
  await expect(summary).toContainText('¥11,000')
  await expect(summary).toContainText('99,000')

  // 2. 가격·메모·사진이 없는 상품은 빈 가격/메모/썸네일 영역을 만들지 않는다.
  await form.getByLabel('상품명').fill('치약')
  await form.getByRole('button', { name: '추가', exact: true }).click()
  const toothpaste = sheet.locator('.shop-row').filter({ hasText: '치약' })
  await expect(toothpaste).toBeVisible()
  await expect(toothpaste.locator('.shop-price')).toHaveCount(0)
  await expect(toothpaste.locator('.shop-memo')).toHaveCount(0)
  await expect(toothpaste.locator('.shop-thumb')).toHaveCount(0)
  await expect(toothpaste).not.toHaveClass(/has-image/)
  await expect(summary).toContainText('¥11,000')

  // 3. 수정 화면에는 전체 가격이 채워지고, 저장하면 합계가 즉시 바뀐다.
  await lip.getByRole('button', { name: '수정' }).click()
  await expect(form.getByLabel('상품명')).toHaveValue('립밤')
  await expect(form.getByLabel(/가격/)).toHaveValue('11000')
  await form.getByLabel(/가격/).fill('22000')
  await form.getByRole('button', { name: '수정 저장' }).click()
  await expect(lip.locator('.shop-price')).toHaveText('¥22,000')
  await expect(summary).toContainText('¥22,000')

  // 4. 삭제하면 합계에서 즉시 빠진다.
  await toothpaste.getByRole('button', { name: '삭제' }).click()
  await expect(sheet.locator('.shop-row')).toHaveCount(1)
  await expect(summary).toContainText('¥22,000')

  // 5. 구매 완료 체크는 왼쪽 체크박스로 토글하고 취소선을 표시한다.
  const done = lip.getByRole('checkbox', { name: '립밤 구매 완료' })
  await done.check()
  await expect(lip).toHaveClass(/is-done/)
  await expect(lip.locator('.shop-name')).toHaveCSS('text-decoration-line', 'line-through')
  await saved(page)

  // 6. 새로고침해도 가격·메모·사진·완료 상태가 유지된다.
  await page.reload()
  const reloaded = page.locator('aside.sheet')
  await expect(reloaded.locator('.shop-row')).toHaveCount(1)
  const reloadedLip = reloaded.locator('.shop-row').filter({ hasText: '립밤' })
  await expect(reloadedLip.locator('.shop-price')).toHaveText('¥22,000')
  await expect(reloadedLip.locator('.shop-memo')).toHaveText('무향 · 2개')
  await expect(reloadedLip.locator('.shop-thumb img')).toBeVisible()
  await expect(reloadedLip.getByRole('checkbox', { name: '립밤 구매 완료' })).toBeChecked()
  await expect(reloaded.locator('.shop-summary')).toContainText('¥22,000')

  // 7. 일반 모바일·Galaxy Z Fold 안쪽·데스크톱 폭에서 가로 넘침이 없어야 한다.
  for (const width of [390, 673, 1280]) {
    await page.setViewportSize({ width, height: width === 673 ? 841 : 900 })
    await expect(reloadedLip).toBeVisible()
    const overflow = await reloaded.evaluate(el => ({
      sheet: el.scrollWidth - el.clientWidth,
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }))
    expect(overflow.sheet, `${width}px 사올 것 시트 가로 넘침`).toBeLessThanOrEqual(1)
    expect(overflow.page, `${width}px 페이지 가로 넘침`).toBeLessThanOrEqual(1)
  }

  // 8. 편의점 도감에서 담아도 같은 사올 것 목록으로 들어온다.
  await page.goto(`/#/trip/${tripId}/convini`)
  const dogam = page.getByRole('link', { name: '영맛살 편의점 도감', exact: true })
  await expect(dogam).toBeVisible()
  await expect(dogam).toHaveAttribute('href', 'https://convini.youngmatsal.workers.dev/')
  await expect(dogam).toHaveAttribute('target', '_blank')
  await expect(dogam).toHaveAttribute('rel', /noopener/)
  await page.getByRole('button', { name: '담기', exact: true }).first().click()
  await expect(page.getByRole('button', { name: '내 사올 것 2' }).first()).toBeVisible()
  // 저장 debounce(0.4초)가 끝난 뒤 새로 열어 DB 반영까지 확인한다.
  await page.waitForTimeout(700)
  await page.goto(`/#/trip/${tripId}/shopping`)
  await expect(page.locator('aside.sheet').locator('.shop-row')).toHaveCount(2)
})
