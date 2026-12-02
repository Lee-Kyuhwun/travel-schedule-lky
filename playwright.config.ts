// Playwright E2E 설정. 실제 Next 개발 서버 + 실제 Supabase(로컬) 를 대상으로 돈다.
import { defineConfig, devices } from '@playwright/test'

// 개발 서버는 `npm run dev` = next dev -p 3010 으로 고정한다.
// 다른 포트를 쓰면 E2E_BASE_URL 로 바꿔 지정한다.
const base = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:3010'

export default defineConfig({
  testDir: 'tests/e2e',
  // 한 시나리오가 앞 단계의 데이터에 의존하므로 순서대로 한 워커에서 실행
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: [['list']],
  use: { baseURL: base, actionTimeout: 15_000, trace: 'retain-on-failure', screenshot: 'only-on-failure', locale: 'ko-KR' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // 모바일 화면(Pixel 7 크기)에서도 같은 시나리오를 검증
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
    // 엔진 회귀: 전체 스위트는 Chromium 두 프로젝트에서 돌리고, Firefox/WebKit 은
    // 지도·디자인 레이아웃 스모크만 별도 파일로 실행해 시간을 통제한다.
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testMatch: /(map-browser|design-browser)\.spec\.ts$/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testMatch: /(map-browser|design-browser)\.spec\.ts$/ },
  ],
  // 서버가 이미 떠 있으면 재사용, 없으면 띄운다
  webServer: { command: 'npm run dev', url: base + '/login', reuseExistingServer: true, timeout: 120_000 },
})
