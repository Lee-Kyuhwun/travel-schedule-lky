import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'
test.use({ serviceWorkers: 'block' })
/**
 * 가로 스크롤 줄(overflow 숨김) 안의 칩·버튼 테두리가 위아래로 잘리지 않는지 화면별로 검사한다.
 * 회귀 사례: 맛집 칩 아래 테두리 1px 잘림(예전 밑줄 탭의 margin-bottom:-1px, 2026-12-06).
 */
test('스크롤 줄 안의 칩 테두리가 잘리지 않는다', async ({ page }) => {
  await page.addInitScript(v => { (window as any).__PINLOG_DESIGN_FIXTURE__ = v }, DESIGN_STATE)
  const discovery = readFileSync(new URL('./fixtures/discovery-osaka.json', import.meta.url), 'utf8')
  await page.route('**/api/v1/discovery*', r => r.fulfill({ status: 200, contentType: 'application/json', body: discovery }))
  const out: string[] = []
  for (const route of [`/trip/${DESIGN_TRIP_ID}`, `/trip/${DESIGN_TRIP_ID}/plan`, `/trip/${DESIGN_TRIP_ID}/explore`, `/trip/${DESIGN_TRIP_ID}/tools`, `/trip/${DESIGN_TRIP_ID}/shopping`, '/vault', '/explore', '']) {
    await page.goto(`/design-fixture#${route}`)
    await page.waitForTimeout(2000)
    for (let y = 0; y < 20; y++) { await page.mouse.wheel(0, 1500); await page.waitForTimeout(120) }
    const found = await page.evaluate(() => {
      const res: string[] = []
      for (const c of document.querySelectorAll<HTMLElement>('body *')) {
        const cs = getComputedStyle(c)
        if (!/(auto|scroll|hidden)/.test(cs.overflowX + cs.overflowY)) continue
        const cr = c.getBoundingClientRect(); if (!cr.width || !cr.height) continue
        const top = cr.top + parseFloat(cs.borderTopWidth), bottom = cr.bottom - parseFloat(cs.borderBottomWidth)
        for (const el of c.querySelectorAll<HTMLElement>('button, a, [role=tab], input, select')) {
          if (el.closest('.th-modal') && !c.closest('.th-modal')) continue
          const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue
          if (getComputedStyle(el).borderTopWidth === '0px' && getComputedStyle(el).borderBottomWidth === '0px') continue
          const cut = Math.max(top - r.top, r.bottom - bottom)
          if (cut > 0.5 && cut < 6) res.push(`${c.className || c.tagName} > ${el.className || el.tagName} "${(el.textContent || '').trim().slice(0, 14)}" cut ${cut.toFixed(1)}px`)
        }
      }
      return [...new Set(res)]
    })
    out.push(...found.map(f => `${route || 'home'}: ${f}`))
  }
  expect(out).toEqual([])
})
