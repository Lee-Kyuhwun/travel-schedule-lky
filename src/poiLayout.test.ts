/**
 * @file poiLayout.test.ts — 지도 POI 라벨 충돌 회피 테스트
 *
 * 확인: 가까운 두 POI 라벨이 서로 겹치지 않는지, 일정 마커 상자를 피하는지,
 *       화면 밖으로 나가지 않는지, 최대 개수를 지키는지.
 */

import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { labelWidth, layoutPoiLabels, markerBox, type PoiLabel } from './poiLayout.ts'

const viewport = { w: 800, h: 600 }
const boxOf = (l: PoiLabel) => ({ x: l.left, y: l.top, w: l.width, h: l.height })
const overlap = (a: ReturnType<typeof boxOf>, b: ReturnType<typeof boxOf>) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y

test('같은 지점의 두 POI 라벨을 서로 겹치지 않게 배치한다', () => {
  const labels = layoutPoiLabels([
    { key: 'a', name: '난바 파크스', x: 400, y: 300 },
    { key: 'b', name: 'To The Herbs', x: 400, y: 300 },
  ], viewport)
  assert.equal(labels.length, 2)
  assert.equal(overlap(boxOf(labels[0]), boxOf(labels[1])), false)
  for (const l of labels) {
    assert.ok(l.left >= 8 && l.top >= 8)
    assert.ok(l.left + l.width <= viewport.w - 8)
    assert.ok(l.top + l.height <= viewport.h - 8)
  }
})

test('일정 마커 상자를 예약하고 라벨을 그 위에 놓지 않는다', () => {
  const obstacle = markerBox(400, 300)
  const [label] = layoutPoiLabels([{ key: 'a', name: '난바 파크스', x: 400, y: 300 }], viewport, [obstacle])
  assert.ok(label)
  assert.equal(overlap(boxOf(label), obstacle), false)
})

test('화면 가장자리 라벨도 화면 안으로 당겨 배치한다', () => {
  const [label] = layoutPoiLabels([{ key: 'a', name: '난바 파크스', x: 4, y: 4 }], viewport)
  assert.ok(label)
  assert.ok(label.left >= 8)
  assert.ok(label.top >= 8)
})

test('호출자가 정한 상한을 넘는 POI 는 그리지 않고, 긴 이름 폭은 168px 로 제한한다', () => {
  const items = Array.from({ length: 30 }, (_, i) => ({ key: String(i), name: `장소 ${i}`, x: 100 + (i % 5) * 80, y: 100 + (i % 3) * 60 }))
  assert.equal(layoutPoiLabels(items, viewport, [], 12).length, 12)
  assert.equal(labelWidth('가'.repeat(40)), 168)
})
