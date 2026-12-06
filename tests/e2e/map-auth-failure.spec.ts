import { expect, test } from '@playwright/test'
import { DESIGN_STATE, DESIGN_TRIP_ID } from './fixtures/design-state'

test.use({ serviceWorkers: 'block' })

// Google 은 키 인증·하루 할당량 실패를 스크립트 로드 '뒤' gm_authFailure 로 알린다.
// 그때 앱이 '준비 완료' 상태로 남아 빈 지도 안내를 덮어 쓰지 않고, 대체 지도·원인 안내로 바뀌어야 한다.
test('지도 생성 뒤 gm_authFailure 가 오면 대체 지도와 원인 안내를 보여준다', async ({ page }) => {
  await page.addInitScript(value => {
    ;(window as Window & { __PINLOG_DESIGN_FIXTURE__?: unknown }).__PINLOG_DESIGN_FIXTURE__ = value
  }, DESIGN_STATE)
  // 실제 키를 쓰지 않는 최소 SDK 스텁: 로드 콜백 → 잠시 뒤 인증 실패.
  await page.route('**/maps.googleapis.com/maps/api/js*', route => route.fulfill({
    contentType: 'text/javascript',
    body: `
      // 어떤 메서드를 불러도 아무것도 하지 않는 객체(지도·마커·경계 공용).
      const noop = () => new Proxy(() => {}, { get: (t, k) => k === 'then' ? undefined : noop(), apply: () => undefined, construct: () => noop() })
      window.google = { maps: Object.assign(noop(), { importLibrary: async () => ({}) }) }
      window.__pinlogGm()
      setTimeout(() => window.gm_authFailure(), 300)
    `,
  }))
  await page.route(/tile\.openstreetmap\.org/, route => route.abort())
  await page.goto(`/design-fixture#/trip/${DESIGN_TRIP_ID}/plan`)
  // 일정 좌표가 있으므로 오류 카드 대신 대체 지도 + 원인 안내. 빈 지도 안내는 없어야 한다.
  const notice = page.locator('.map-state.is-fallback')
  await expect(notice).toContainText('하루 사용량 한도')
  await expect(page.locator('[data-map-status]')).toHaveAttribute('data-map-status', 'error')
  await expect(page.locator('.map-fallback .pin').first()).toBeVisible()
  await expect(page.locator('.map-empty')).toHaveCount(0)
  await expect(notice.getByRole('link', { name: '외부 지도 열기 ↗' })).toHaveAttribute('href', /google\.com\/maps/)
})
