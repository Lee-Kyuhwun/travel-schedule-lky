/**
 * @file map-poi.spec.ts — 1~4일차 저장·복원과 빠른 지도 이동 회귀
 *
 * 기존 테스트는 2일차까지만 확인했다. 이 파일은 4일 각각에 좌표 장소를 넣고 새로고침한 뒤
 * 마커 4개가 모두 복원되는지, 지도를 빠르게 연속 이동해도 POI 레이어가 최신 뷰에 남는지 본다.
 * Google 요청은 모두 차단한다.
 */
import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'e2e-map-1234'
const stamp = Date.now().toString(36)
const saved = (page: Page) => expect(page.locator('[data-sync]')).toHaveAttribute('data-sync', 'saved')

async function signUpAndTrip(page: Page, name: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: '계정이 없나요? 회원가입' }).click()
  const slug = name.replace(/[^a-z0-9]/gi, '').slice(0, 20) || 'trip'
  await page.getByLabel('이메일').fill(`map-${slug}-${stamp}@example.com`)
  await page.getByLabel('비밀번호').fill(PASSWORD)
  await page.getByRole('button', { name: '가입하기', exact: true }).click()
  await page.getByRole('button', { name: '새 여행 만들기' }).first().click()
  await page.getByLabel('여행 이름').fill(name)
  await page.getByLabel('여행 도시').fill('오사카')
  await page.getByLabel('시작일').fill('2027-08-01')
  await page.getByLabel('종료일').fill('2027-08-04')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await page.getByRole('button', { name: '내 일정 보기' }).click()
  await saved(page)
}

async function addDirect(page: Page, name: string, lat: string, lng: string) {
  await page.getByRole('button', { name: '장소 탐색' }).click()
  await page.getByText('목록에 없는 장소 직접 등록').click()
  await page.getByLabel('장소 이름 (필수)').fill(name)
  await page.getByLabel('위도 (선택)').fill(lat)
  await page.getByLabel('경도 (선택)').fill(lng)
  await page.getByRole('button', { name: '이 장소를 일정에 추가' }).click()
  await expect(page.getByLabel('장소 이름 (필수)')).toHaveValue('')
  const close = page.getByRole('button', { name: '상세 닫기' })
  if (await close.isVisible().catch(() => false)) await close.click()
  await page.getByRole('navigation', { name: '여행 메뉴' }).getByRole('button', { name: '일정' }).click()
}

test('1~4일차 각각 일정을 추가하고 새로고침해도 마커가 모두 복원된다', async ({ page }, info) => {
  const calls: string[] = []
  await page.route(/maps\.googleapis\.com|maps\.google\.com/, route => {
    calls.push(route.request().url())
    return route.abort()
  })
  await signUpAndTrip(page, '4일 POI 여행')

  for (let day = 0; day < 4; day += 1) {
    await page.getByRole('tab', { name: new RegExp(`${day + 1}일차`) }).click()
    await addDirect(page, `${day + 1}일차 장소`, (34.661 + day * 0.0015).toFixed(5), (135.501 + day * 0.0015).toFixed(5))
  }
  await page.getByRole('tab', { name: '전체' }).click()
  await expect(page.locator('.fm-pin')).toHaveCount(4)
  await saved(page)

  await page.reload()
  await expect(page.locator('.fm-pin')).toHaveCount(4)
  for (let day = 0; day < 4; day += 1) {
    await expect(page.locator('.fm-pin[aria-label*="' + (day + 1) + '일차 장소"]')).toHaveCount(1)
  }
  expect(calls).toEqual([])
})

test('빠르게 지도를 연속 이동해도 최신 영역의 POI가 남고 마커가 사라지지 않는다', async ({ page }, info) => {
  await signUpAndTrip(page, '빠른 지도 여행')
  await addDirect(page, '빠른 이동 기준점', '34.6617', '135.5019')
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await expect(page.locator('.fm-poi').first()).toBeVisible({ timeout: 15000 })

  // 지도 인스턴스를 직접 움직여 디바운스·stale 응답 경로를 반복 실행한다.
  await page.evaluate(async () => {
    const el = document.querySelector('.map-canvas.freemap') as (HTMLElement & { __pinlogMap?: any }) | null
    const map = el?.__pinlogMap
    if (!map) throw new Error('map not ready')
    for (let i = 0; i < 10; i += 1) {
      map.jumpTo({ center: [135.5019 + i * 0.0007, 34.6617 + i * 0.0004], zoom: i % 2 ? 16 : 15 })
      await new Promise(resolve => setTimeout(resolve, 40))
    }
  })
  await page.waitForTimeout(800)
  await expect(page.locator('.fm-pin')).toHaveCount(1)
  await expect(page.locator('.fm-poi').first()).toBeVisible({ timeout: 15000 })

  // 렌더된 POI 라벨끼리 실제 DOM 사각형이 겹치지 않아야 한다.
  const overlaps = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.fm-poi')]
    const boxes = nodes.map(el => el.getBoundingClientRect())
    const pairs: string[] = []
    for (let i = 0; i < boxes.length; i += 1) {
      for (let j = i + 1; j < boxes.length; j += 1) {
        const a = boxes[i], b = boxes[j]
        if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) {
          pairs.push(`${nodes[i].textContent?.trim()} @${Math.round(a.left)},${Math.round(a.top)} ${Math.round(a.width)}×${Math.round(a.height)} / ${nodes[j].textContent?.trim()} @${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}×${Math.round(b.height)}`)
        }
      }
    }
    return { n: pairs.length, pairs }
  })
  expect(overlaps.n, JSON.stringify(overlaps.pairs)).toBe(0)
})
