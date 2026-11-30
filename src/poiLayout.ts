/**
 * @file poiLayout.ts — 지도 POI 라벨이 서로 겹치지 않게 배치하는 순수 계산
 *
 * 역할: 화면 좌표로 바뀐 POI 목록을 받아, 각 라벨의 왼쪽·위 위치를 정한다.
 *       일정 핀·검색 핀 상자는 장애물로 예약해 라벨이 마커 클릭을 가리지 않게 한다.
 * 원칙: 화면 밖/장애물과 겹치면 위·아래·좌우 순서로 자리를 옮기고, 모든 후보가
 *       막히면 그 라벨은 그리지 않는다(지도 텍스트를 장소로 오인하지 않게).
 * 의존성: 없음. 순수 함수라 단위 테스트한다.
 */

export type LabelItem = { key: string; name: string; x: number; y: number }
export type LabelBox = { x: number; y: number; w: number; h: number }
export type PoiLabel<T extends LabelItem = LabelItem> = {
  item: T
  left: number
  top: number
  width: number
  height: number
}
export type Viewport = { w: number; h: number }

const HEIGHT = 24
const PAD = 8
const GAP = 2
// 기본값은 확대 수준 정책(poiDisplay)과 별개로 호출자가 정한다. 20개 고정 제한은 없앴다.
const DEFAULT_LIMIT = 80

/**
 * 라벨 폭을 실제 DOM보다 넉넉히 추정한다. 600 11px 폰트에서 영문 `mine`의 실제
 * 폭이 60px까지 나오므로, 아이콘·패딩 기본값과 글자 폭을 보수적으로 잡는다.
 * CSS max-width(168px)와 같은 상한을 쓴다.
 */
export function labelWidth(name: string): number {
  let w = 34 // 아이콘 18 + 간격 4 + 좌우 패딩 9 + 테두리 여유
  for (const ch of name) w += /[\u3000-\u9fff\uac00-\ud7af]/.test(ch) ? 11.4 : 7.2
  return Math.min(168, Math.ceil(w))
}

const overlaps = (a: LabelBox, b: LabelBox) =>
  a.x < b.x + b.w + GAP && a.x + a.w + GAP > b.x &&
  a.y < b.y + b.h + GAP && a.y + a.h + GAP > b.y

const inside = (b: LabelBox, v: Viewport) =>
  b.x >= PAD && b.y >= PAD && b.x + b.w <= v.w - PAD && b.y + b.h <= v.h - PAD

/**
 * POI 라벨을 겹치지 않게 배치한다. `items` 순서(서버가 가까운 순)를 우선하고,
 * 호출자가 넘긴 상한까지만 그린다(기본 80). 반환된 목록만 실제 DOM 에 그려진다.
 */
export function layoutPoiLabels<T extends LabelItem>(
  items: readonly T[],
  viewport: Viewport,
  obstacles: readonly LabelBox[] = [],
  limit = DEFAULT_LIMIT,
): PoiLabel<T>[] {
  const placed: LabelBox[] = obstacles.map(b => ({ ...b }))
  const out: PoiLabel<T>[] = []
  for (const item of items) {
    if (out.length >= limit) break
    const w = labelWidth(item.name)
    const h = HEIGHT
    const x = item.x
    const y = item.y
    const right = x + 12
    const left = x - w - 12
    const up = y - h - 14
    const down = y + 14
    const candidates: { x: number; y: number }[] = [
      { x: right, y: y - h / 2 },
      { x: left, y: y - h / 2 },
      { x: x - w / 2, y: up },
      { x: x - w / 2, y: down },
    ]
    for (let step = 1; step <= 6; step += 1) {
      const dy = step * (h + 4)
      candidates.push({ x: right, y: y - h / 2 - dy })
      candidates.push({ x: left, y: y - h / 2 - dy })
      candidates.push({ x: right, y: y - h / 2 + dy })
      candidates.push({ x: left, y: y - h / 2 + dy })
      candidates.push({ x: x - w / 2, y: up - dy })
      candidates.push({ x: x - w / 2, y: down + dy })
    }
    for (const c of candidates) {
      const box = {
        x: Math.round(Math.max(PAD, Math.min(c.x, viewport.w - w - PAD))),
        y: Math.round(Math.max(PAD, Math.min(c.y, viewport.h - h - PAD))),
        w,
        h,
      }
      if (!inside(box, viewport)) continue
      if (placed.some(other => overlaps(box, other))) continue
      placed.push(box)
      out.push({ item, left: box.x, top: box.y, width: w, height: h })
      break
    }
  }
  return out
}

/** 일정·검색·숙소 마커가 라벨에 가려지지 않도록 화면 좌표 주변을 예약한다. */
export const markerBox = (x: number, y: number, w = 38, h = 42): LabelBox => ({
  x: x - w / 2,
  y: y - h / 2,
  w,
  h,
})
