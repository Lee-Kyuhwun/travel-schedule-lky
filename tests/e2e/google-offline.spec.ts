/**
 * @file google-offline.spec.ts — Google API 를 전부 차단한 상태의 일정 회귀 테스트
 *
 * 검증: 직접 등록(좌표 없음/좌표 있음) → DB 저장 → 지도 마커 → 동선 최적화 → 일차 이동
 *       → 새로고침 → 로그아웃·재로그인 → 다른 기기.
 * Google 요청은 route abort 로 막고, 한 번이라도 시도하면 calls 단언에서 실패한다.
 */
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'e2e-offline-1234'
const stamp = Date.now().toString(36)
const saved = (page: Page) => expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

test('Google 없이 수동 장소·좌표 마커가 저장·새로고침·재로그인·다른 기기에서도 남는다', async ({ page, browser }, info) => {
  const email = `offline-${info.project.name}-${stamp}@example.com`
  const calls: string[] = []
  const errors: string[] = []
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => {
    calls.push(route.request().url())
    return route.abort()
  })
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()) })

  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('Google 없는 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-04-01')
  await page.getByLabel('종료일').fill('2027-04-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('Google 없는 여행', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Google 없는 여행' })).toBeVisible()
  await saved(page)

  await page.getByRole('button', { name: '장소 탐색' }).click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill('위치 미확인 우동집')
  await page.getByLabel('주소 (선택)').fill('오사카시 주소 미확인')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  await saved(page)

  await page.getByLabel('장소 이름 (필수)').fill('직접 좌표 카페')
  await page.getByLabel('위도 (선택)').fill('34.6937')
  await page.getByLabel('경도 (선택)').fill('135.5023')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  await saved(page)

  await page.getByLabel('장소 이름 (필수)').fill('두번째 좌표 식당')
  await page.getByLabel('위도 (선택)').fill('34.6730')
  await page.getByLabel('경도 (선택)').fill('135.5010')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  await saved(page)

  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()
  await expect(page.locator('.map-canvas.freemap')).toBeVisible()
  await expect(page.getByText('지도 위치 미확인 · 일정과 메모는 정상 저장됨')).toBeVisible()
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await expect(page.locator('.fm-pin[aria-label*="직접 좌표 카페"]')).toHaveCount(1)
  await expect(page.locator('.fm-pin[aria-label*="두번째 좌표 식당"]')).toHaveCount(1)
  await expect(page.getByText('위치 미확인 우동집', { exact: true }).first()).toBeVisible()
  const tripUrl = page.url()

  // 좌표 2곳이면 Google 경로 데이터 없이 직선거리 추정으로 최적화한다.
  await page.getByRole('button', { name: '동선 최적화' }).first().click()
  const optimizer = page.getByRole('dialog', { name: '동선 최적화' })
  await expect(optimizer).toContainText('외부 API 호출 0회')
  await expect(page.getByRole('button', { name: /순서 적용/ })).toBeEnabled()
  await optimizer.getByRole('button', { name: '닫기', exact: true }).click()

  // 같은 장소를 2일차로 옮겨도 좌표 마커가 유지되는지 확인한다(좌표 없는 장소는 이동 전 1일차에 남는다).
  const cafeCard = page.locator('li').filter({ hasText: '직접 좌표 카페' }).first()
  await cafeCard.getByRole('button', { name: '더보기' }).click()
  await page.getByRole('menuitem', { name: /2일차/ }).click()
  await expect(page.getByText('장소 1개를 2일차로 옮겼어요.')).toBeVisible()
  await saved(page)

  await page.reload()
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await expect(page.locator('.fm-pin[aria-label*="직접 좌표 카페"]')).toHaveCount(1)
  await expect(page.getByText('지도 위치 미확인 · 일정과 메모는 정상 저장됨')).toBeVisible()

  // 폴더블(673×841)과 가로 접기(841×673)에서도 마커가 유지되는지 확인한다.
  await page.setViewportSize({ width: 673, height: 841 })
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await page.setViewportSize({ width: 841, height: 673 })
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await page.setViewportSize(info.project.name === 'mobile' ? { width: 412, height: 915 } : { width: 1280, height: 720 })

  await page.goto('/')
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(page).toHaveURL(/\/login$/)
  // 로그아웃은 location.assign으로 로그인 화면을 새로 띄운다. hydration이 끝나기 전에
  // 입력하면 React 상태가 초기화되어 브라우저 required 검증에 걸릴 수 있다.
  await page.waitForLoadState('networkidle')
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await expect(page.getByLabel('이메일')).toHaveValue(email)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  await expect(page.getByText('Google 없는 여행', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '이어서 편집' }).click()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await expect(page.getByText('위치 미확인 우동집', { exact: true }).first()).toBeVisible()
  // 로그아웃 전과 같은 여행 ID 로 돌아왔는지 확인한다(마지막 화면은 달라도 된다).
  expect(new URL(page.url()).hash).toContain(new URL(tripUrl).hash.split('/')[2])

  // 다른 기기: 새 브라우저 컨텍스트(로컬 메모리·세션 없음)에서 같은 계정으로 로그인해도 DB 스냅샷으로 복원된다.
  const other = await browser.newContext()
  const otherPage = await other.newPage()
  const otherCalls: string[] = []
  await otherPage.route(/maps\.googleapis\.com|maps\.google\.com/, route => {
    otherCalls.push(route.request().url())
    return route.abort()
  })
  await otherPage.goto('/login')
  await otherPage.getByLabel('이메일').fill(email)
  await otherPage.getByLabel('비밀번호').fill(PASSWORD)
  await otherPage.getByRole('button', { name: '로그인', exact: true }).click()
  await otherPage.locator('[data-sync]').waitFor()
  await otherPage.goto(tripUrl)
  await expect(otherPage.locator('.fm-pin')).toHaveCount(2)
  await expect(otherPage.getByText('위치 미확인 우동집', { exact: true }).first()).toBeVisible()
  expect(otherCalls).toEqual([])
  await other.close()

  expect(calls).toEqual([])
  expect(errors).toEqual([])
})

test('지도 기본 POI 를 클릭해 상세 확인·2일차 추가·새로고침 복원까지 Google 호출 없이 된다', async ({ page }, info) => {
  const email = `poi-${info.project.name}-${stamp}@example.com`
  const calls: string[] = []
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => {
    calls.push(route.request().url())
    return route.abort()
  })

  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('지도 POI 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-05-01')
  await page.getByLabel('종료일').fill('2027-05-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('지도 POI 여행', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '지도 POI 여행' })).toBeVisible()
  await saved(page)

  // 지도가 난바로 확대되도록 기준 좌표를 하나 넣는다. 이 좌표 주변의 DB POI 가 클릭 레이어로 뜬다.
  await page.getByRole('button', { name: '장소 탐색' }).click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill('난바 기준점')
  await page.getByLabel('위도 (선택)').fill('34.6617')
  await page.getByLabel('경도 (선택)').fill('135.5019')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await saved(page)
  // 직접 등록 카드가 지도 위에 남아 있으면 POI 클릭을 가로막으므로 기존 닫기 경로로 닫는다.
  await page.getByRole('button', { name: '상세 닫기' }).click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(1)

  // OSM 타일 픽셀이 아니라 DB 카탈로그에서 그린 클릭 가능한 POI 인지 확인한다.
  const poi = page.locator('.fm-poi')
  await expect(poi.first()).toBeVisible({ timeout: 15000 })
  const parks = page.locator('.fm-poi').filter({ hasText: '난바 파크스' }).first()
  const museum = page.locator('.fm-poi').filter({ hasText: 'なんばパークスミュージアム' }).first()
  await expect(parks).toBeVisible()
  await expect(museum).toBeVisible()

  // 같은 건물(난바 파크스) 안의 다른 장소도 좌표만으로 합치지 않고 별도 상세를 연다.
  await museum.click()
  await expect(page.getByRole('region', { name: 'なんばパークスミュージアム 상세' })).toBeVisible()
  await page.getByRole('region', { name: 'なんばパークスミュージアム 상세' }).getByRole('button', { name: '상세 닫기' }).click()
  await expect(page.getByRole('region', { name: 'なんばパークスミュージアム 상세' })).toBeHidden()

  // 상세를 열고 닫아도 지도 카메라(중심·줌)는 그대로다. 모바일에서는 상세 시트가
  // 페이지를 스크롤해 DOM boundingBox y가 달라질 수 있으므로 카메라 값을 직접 비교한다.
  const camera = () => page.evaluate(() => {
    const el = document.querySelector('.map-canvas.freemap') as (HTMLElement & { __pinlogMap?: any }) | null
    const map = el?.__pinlogMap
    if (!map) return null
    const c = map.getCenter()
    return { lat: c.lat, lng: c.lng, zoom: map.getZoom() }
  })
  const before = await camera()
  await parks.click()
  const detail = page.getByRole('region', { name: '난바 파크스 상세' })
  await expect(detail).toBeVisible()
  await detail.getByRole('button', { name: '상세 닫기' }).click()
  await expect(detail).toBeHidden()
  const after = await camera()
  expect(before).not.toBeNull()
  expect(after?.lat).toBeCloseTo(before?.lat ?? 0, 5)
  expect(after?.lng).toBeCloseTo(before?.lng ?? 0, 5)
  expect(after?.zoom).toBeCloseTo(before?.zoom ?? 0, 2)
  await parks.click()
  await expect(detail).toBeVisible()
  await expect(detail).toContainText('미나미')
  await expect(detail).toContainText('쇼핑몰')
  await expect(detail).toContainText('なんばパークス')
  await expect(detail.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute('href', 'https://www.openstreetmap.org/way/451572345')
  await expect(detail.getByLabel('저장할 가게 이름')).toHaveValue('난바 파크스')
  // 저장도 Google 호출 없이 places 행·스냅샷을 보장한 뒤 보관함에 들어간다.
  await detail.getByRole('button', { name: '저장', exact: true }).click()
  await expect(detail.getByRole('button', { name: '저장됨' })).toBeVisible()
  await saved(page)

  // 현재 일차(1일차)가 기본값이고, 2일차로 바꿔 바로 추가할 수 있다.
  await expect(detail.getByLabel('추가할 일차')).toHaveValue('0')
  await detail.getByLabel('추가할 일차').selectOption('1')
  await detail.getByRole('button', { name: '일정 추가' }).click()
  await expect(detail).toBeHidden()
  // 추가한 2일차 탭으로 전환되어 그 일차 마커 1개가 즉시 보인다.
  await expect(page.getByRole('tab', { name: /2일차/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await saved(page)
  // 전체 탭에서는 1일차 기준점까지 2개가 함께 보인다.
  await page.getByRole('tab', { name: '전체' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(2)

  // 새로고침 후에도 사용자 스냅샷으로 이름·좌표가 복원되고 기존 일정 핀을 다시 열 수 있다.
  await page.reload()
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await page.locator('.fm-pin[aria-label*="난바 파크스"]').click()
  const planned = page.getByRole('region', { name: '난바 파크스 상세' })
  await expect(planned).toBeVisible()
  await expect(planned.getByRole('button', { name: '일정 추가' })).toHaveCount(0)

  // 폴더블 안쪽·가로 접기에서도 레이어와 저장 마커가 유지된다.
  await page.setViewportSize({ width: 673, height: 841 })
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await page.setViewportSize({ width: 841, height: 673 })
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await page.setViewportSize(info.project.name === 'mobile' ? { width: 412, height: 915 } : { width: 1280, height: 720 })

  expect(calls).toEqual([])
  await saved(page)
})

test('Google 429·403 응답에서도 저장된 좌표 마커는 그대로 보인다', async ({ page }, info) => {
  const email = `offline-quota-${info.project.name}-${stamp}@example.com`
  let status = 429
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route =>
    route.fulfill({ status, contentType: 'text/javascript', body: '' }))

  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('Google 쿼터 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-05-01')
  await page.getByLabel('종료일').fill('2027-05-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await saved(page)
  await page.getByRole('button', { name: '장소 탐색' }).click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill('쿼터에도 남는 카페')
  await page.getByLabel('위도 (선택)').fill('34.6937')
  await page.getByLabel('경도 (선택)').fill('135.5023')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  await saved(page)
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(1)

  status = 403
  await page.reload()
  await expect(page.locator('.fm-pin')).toHaveCount(1)

  status = 429
  await page.reload()
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await expect(page.getByText('쿼터에도 남는 카페', { exact: true }).first()).toBeVisible()
})

test('지도에 그려진 벡터 POI를 클릭해 DB 조회·무료 폴백·2일차 추가까지 된다', async ({ page }, info) => {
  const email = `vector-${info.project.name}-${stamp}@example.com`
  const calls: string[] = []
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => {
    calls.push(route.request().url())
    return route.abort()
  })

  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('벡터 POI 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-06-01')
  await page.getByLabel('종료일').fill('2027-06-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await saved(page)

  // 지도를 난바로 고정할 기준 좌표 하나를 직접 등록한다.
  await page.getByRole('button', { name: '장소 탐색' }).click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill('벡터 지도 기준점')
  await page.getByLabel('위도 (선택)').fill('34.6617')
  await page.getByLabel('경도 (선택)').fill('135.5019')
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await page.getByRole('button', { name: '상세 닫기' }).click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await expect(page.locator('.fm-poi').first()).toBeVisible({ timeout: 15000 })

  // MapLibre 캔버스에는 DOM 라벨이 없으므로 렌더된 feature 좌표를 읽어 실제로 클릭한다.
  // DB DOM 라벨을 숨겨 클릭이 `.fm-poi` 버튼에 가로채이지 않게 한다.
  await page.addStyleTag({ content: '.fm-poi,.fm-poi-anchor{display:none!important}' })
  // DB 라벨이 먼저 떠도 벡터 타일·심볼 레이어는 아직 로딩 중일 수 있다. 모바일에서
  // queryRenderedFeatures 결과가 비어 있는 타이밍을 기다린 뒤 클릭 지점을 고른다.
  await page.waitForFunction(() => {
    const el = document.querySelector('.map-canvas.freemap') as (HTMLElement & { __pinlogMap?: any }) | null
    const map = el?.__pinlogMap
    if (!map) return false
    const layers = map.getStyle().layers
      .filter((l: any) => l.type === 'symbol' && l['source-layer'] === 'poi')
      .map((l: any) => l.id)
    return layers.length > 0 && map.queryRenderedFeatures({ layers }).length > 0
  }, null, { timeout: 20000 })
  const target = await page.evaluate(() => {
    const el = document.querySelector('.map-canvas.freemap') as (HTMLElement & { __pinlogMap?: any }) | null
    const map = el?.__pinlogMap
    if (!el || !map) return null
    const layers = map.getStyle().layers
      .filter((l: any) => l.type === 'symbol' && l['source-layer'] === 'poi')
      .map((l: any) => l.id)
    const box = el.getBoundingClientRect()
    for (const feature of map.queryRenderedFeatures({ layers })) {
      if (!Number.isFinite(feature.id)) continue // 앱은 디코딩 가능한 OSM feature ID만 받는다.
      const props = feature.properties ?? {}
      const name = props['name:ko'] || props['name:ja'] || props.name || props['name:en']
      if (!name) continue
      const at = feature.geometry?.type === 'Point' ? map.project(feature.geometry.coordinates) : null
      if (!at) continue
      // 모바일 지도는 높이가 300px 안팎이라 100px 상단 여백을 두면 후보가 모두 걸러진다.
      // 지도 컨테이너 자체의 가장자리만 피하고, 실제 캔버스 좌표를 클릭한다.
      if (at.x < 16 || at.y < 16 || at.x > box.width - 16 || at.y > box.height - 16) continue
      return { name, x: at.x, y: at.y, id: feature.id }
    }
    return null
  })
  expect(target).not.toBeNull()
  const box = await page.locator('.map-canvas.freemap').boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.click(box!.x + target!.x, box!.y + target!.y)

  // 로딩이 끝나면 상세 카드가 바로 열리거나(단일 확인) 후보 목록이 뜬다(여러 후보).
  const chooser = page.getByRole('dialog', { name: '지도 장소 확인' })
  await expect.poll(async () =>
    (await page.locator('.place-detail').count()) + (await chooser.locator('button.pick-row').count()),
  { timeout: 20000 }).toBeGreaterThan(0)
  if (await chooser.locator('button.pick-row').count()) {
    await chooser.locator('button.pick-row').first().click()
  }
  const detail = page.locator('.place-detail').first()
  await expect(detail).toBeVisible({ timeout: 20000 })
  await expect(detail).toContainText('OpenStreetMap', { timeout: 10000 })
  await detail.getByLabel('추가할 일차').selectOption('1')
  await detail.getByRole('button', { name: '일정 추가' }).click()
  await expect(detail).toBeHidden()
  // 추가 후 그 일차 탭으로 이동하므로 2일차 핀 1개만 보인다. 전체 탭에서 둘을 확인한다.
  await expect(page.getByRole('tab', { name: /2일차/ })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await page.getByRole('tab', { name: '전체' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(2)
  await saved(page)
  expect(calls).toEqual([])
})

test('무료 Provider 조회가 실패해도 클릭한 이름·좌표로 manual 폴백을 준다', async ({ page }, info) => {
  const email = `vector-fallback-${info.project.name}-${stamp}@example.com`
  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill('POI 폴백 여행')
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-07-01')
  await page.getByLabel('종료일').fill('2027-07-02')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await saved(page)

  // 태평양 한가운데의 존재하지 않는 OSM id → DB·Overpass 모두 결과 없음.
  const body = await page.evaluate(async () => {
    const res = await fetch('/api/v1/poi-lookup?osmType=node&osmId=999999999&name=' + encodeURIComponent('지도에서 고른 이름') + '&lat=0&lng=0')
    return res.json()
  })
  expect(body.status).toBe('manual')
  expect(body.origin).toBe('vector')
  expect(body.poi.name).toBe('지도에서 고른 이름')
})