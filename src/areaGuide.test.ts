/**
 * @file areaGuide.test.ts — 지역 가이드·테마 코스 정적 데이터 계약
 * 실행: `npm test`. 지역 누락, 없는 장소 key 참조, 코스 중복 정류장, 확인하지 않은 분 단위 시간이
 * 다시 들어오면 여기서 막는다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SPOTS } from './curation.ts'
import {
  AREA_GUIDES, COURSE_ESTIMATE_NOTE, THEME_COURSES,
  areaGuidesOfCity, areaPlaces, courseStops, selectableStops,
} from './areaGuide.ts'

const keys = new Set(SPOTS.map(spot => spot.key))

test('지역 가이드는 요청한 17개 지역을 도시별로 모두 담는다', () => {
  assert.equal(AREA_GUIDES.length, 17)
  assert.deepEqual(areaGuidesOfCity('osaka').map(area => area.ko), [
    '난바·도톤보리', '신사이바시·아메리카무라', '우메다', '덴노지·신세카이', '기타하마·나카자키초', '오사카성 주변',
  ])
  assert.deepEqual(areaGuidesOfCity('kyoto').map(area => area.ko), [
    '교토역 주변', '기온·히가시야마', '가와라마치·니시키시장', '아라시야마', '후시미 이나리', '우지',
  ])
  assert.deepEqual(areaGuidesOfCity('nara').map(area => area.ko), [
    '나라공원', '도다이지', '나라마치', '가스가타이샤', '긴테쓰나라역 주변',
  ])
})

test('지역마다 성격·목적·관광지·먹거리·쇼핑·역·출처가 있다', () => {
  const ids = new Set(AREA_GUIDES.map(area => area.id))
  for (const area of AREA_GUIDES) {
    assert.ok(area.intro.length >= 30, area.id)
    assert.ok(area.purposes.length >= 2, area.id)
    assert.ok(area.sights.length >= 1, area.id)
    assert.ok(area.foods.length >= 1, area.id)
    assert.ok(area.shopping.length >= 1, area.id)
    assert.ok(area.stations.length >= 1, area.id)
    assert.equal(area.checkedAt, '2026-12-01')
    assert.ok(area.sources.length >= 1, area.id)
    for (const source of area.sources) {
      assert.match(source.url, /^https:\/\//, area.id + ' ' + source.url)
      assert.ok(source.label.length > 0)
    }
    for (const nearby of area.nearby) {
      assert.ok(ids.has(nearby), `${area.id} → ${nearby}`)
      assert.notEqual(nearby, area.id)
    }
  }
})

test('지역 장소 key 는 기존 카탈로그에 있고 같은 도시다', () => {
  for (const area of AREA_GUIDES) {
    for (const key of area.spotKeys) {
      assert.ok(keys.has(key), `${area.id} → ${key}`)
      assert.equal(SPOTS.find(spot => spot.key === key)?.city, area.city, `${area.id} → ${key}`)
    }
    assert.equal(new Set(area.spotKeys).size, area.spotKeys.length, area.id)
    assert.equal(areaPlaces(area).length, area.spotKeys.length, area.id)
  }
  // 카탈로그에 현지 장소가 없는 우지는 빈 목록을 유지한다. 다른 지역 장소로 채우지 않는다.
  assert.deepEqual(AREA_GUIDES.find(area => area.id === 'kyoto-uji')?.spotKeys, [])
})

test('테마 코스 8개는 요청한 주제를 모두 담고 기존 장소로만 구성한다', () => {
  assert.equal(THEME_COURSES.length, 8)
  assert.deepEqual(THEME_COURSES.map(course => course.title), [
    '오사카 대표 관광 코스', '난바·신사이바시 쇼핑 코스', '우메다 쇼핑 및 카페 코스', '오사카 먹거리 탐방',
    '교토 전통 거리 탐방', '교토 말차·디저트 코스', '나라 당일치기 코스', '일본 빈티지 쇼핑 코스',
  ])
  const areaIds = new Set(AREA_GUIDES.map(area => area.id))
  for (const course of THEME_COURSES) {
    assert.ok(course.intro.length >= 30, course.id)
    assert.ok(course.span.includes('추정'), course.id)
    assert.ok(course.stops.length >= 3, course.id)
    assert.ok(course.sources.length >= 1, course.id)
    const stops = course.stops.map(stop => stop.key)
    assert.equal(new Set(stops).size, stops.length, course.id)
    assert.equal(courseStops(course).length, stops.length, course.id)
    for (const key of stops) {
      assert.ok(keys.has(key), `${course.id} → ${key}`)
      assert.equal(SPOTS.find(spot => spot.key === key)?.city, course.city, `${course.id} → ${key}`)
    }
    for (const area of course.areaIds) assert.ok(areaIds.has(area), `${course.id} → ${area}`)
  }
  assert.match(COURSE_ESTIMATE_NOTE, /추정/)
  // 실제 경로를 확인한 것처럼 분 단위 시간을 만들지 않는다.
  for (const course of THEME_COURSES) {
    assert.doesNotMatch(course.span, /\d+\s*분/, course.id)
  }
})

test('이미 일정에 있는 장소는 선택 기본값에서 빠진다', () => {
  const course = THEME_COURSES.find(item => item.id === 'osaka-food')!
  const planned = new Set(['osaka:mizuno'])
  const selectable = selectableStops(course, planned)
  assert.equal(selectable.length, course.stops.length - 1)
  assert.ok(!selectable.includes('osaka:mizuno'))
  assert.deepEqual(selectableStops(course, new Set()), course.stops.map(stop => stop.key))
})
