/**
 * @file broadcastGuide.test.ts — 방송·유튜브 맛집 데이터 무결성
 * 화면에 빈 필터·중복 장소·깨진 원본 링크가 나가지 않도록 데이터 수와 계약을 고정한다.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BROADCAST_CHECKED_AT, BROADCAST_COUNTS, BROADCAST_PROGRAMS, BROADCAST_SPOTS, broadcastSpotsOf,
} from './broadcastGuide.ts'
import { SPOTS } from './curation.ts'

test('방송 맛집은 50곳이고 key·이름이 중복되지 않는다', () => {
  assert.equal(BROADCAST_SPOTS.length, 50)
  assert.equal(new Set(BROADCAST_SPOTS.map(spot => spot.key)).size, 50)
  assert.equal(new Set(BROADCAST_SPOTS.map(spot => spot.ko)).size, 50)
  assert.equal(BROADCAST_COUNTS.total, 50)
  assert.deepEqual(BROADCAST_COUNTS.byCity, { osaka: 41, kyoto: 4, nara: 5 })
  assert.equal(BROADCAST_COUNTS.meal + BROADCAST_COUNTS.visitOnly, 50)
})

test('기존 PINLOG 카탈로그와 key·이름이 겹치지 않아 같은 가게를 두 번 등록하지 않는다', () => {
  const keys = new Set(SPOTS.map(spot => spot.key))
  const names = new Set(SPOTS.map(spot => spot.ko))
  for (const spot of BROADCAST_SPOTS) {
    assert.equal(keys.has(spot.key), false, `${spot.key}: 기존 key 중복`)
    assert.equal(names.has(spot.ko), false, `${spot.key}: 기존 이름 중복`)
  }
})

test('프로그램별 확보 수가 합계와 맞고 모든 프로그램이 실제 데이터와 연결된다', () => {
  assert.deepEqual(BROADCAST_COUNTS.byProgram, {
    ossampo: 31, otonatabi: 8, kodoku: 3, osakasa: 3, sung: 2, baek: 3,
  })
  assert.equal(Object.values(BROADCAST_COUNTS.byProgram).reduce((sum, n) => sum + n, 0), 50)
  for (const program of BROADCAST_PROGRAMS) {
    assert.ok(broadcastSpotsOf('osaka').concat(broadcastSpotsOf('kyoto'), broadcastSpotsOf('nara'))
      .some(spot => spot.broadcast.programId === program.id), `${program.id}: 데이터 없음`)
  }
})

test('모든 장소에 공식 원본·방송일·회차·방문 근거·주소·좌표가 있다', () => {
  for (const spot of BROADCAST_SPOTS) {
    const b = spot.broadcast
    assert.match(spot.key, /^(osaka|kyoto|nara):broadcast-[a-z0-9-]+$/, spot.key)
    assert.ok(spot.ko.length > 1 && spot.ja.length > 1, spot.key)
    assert.ok(spot.intro.length >= 20 && spot.intro.length <= 400, spot.key)
    assert.ok(Number.isFinite(spot.lat) && spot.lat > 30 && spot.lat < 46, spot.key)
    assert.ok(Number.isFinite(spot.lng) && spot.lng > 129 && spot.lng < 146, spot.key)
    assert.ok(spot.tag.length > 0 && spot.area.length > 0, spot.key)
    assert.match(spot.source.url, /^https:\/\//, spot.key)
    assert.match(b.sourceUrl, /^https:\/\//, spot.key)
    assert.match(b.airedAt, /^\d{4}-\d{2}-\d{2}$/, spot.key)
    assert.equal(b.checkedAt, BROADCAST_CHECKED_AT, spot.key)
    assert.ok(b.episode.length > 0 && b.address.length > 0, spot.key)
    assert.ok(b.status.length > 0, spot.key)
    assert.ok(b.visit === 'meal' || b.visit === 'visit', spot.key)
    assert.ok(['exact', 'block', 'secondary'].includes(b.coordPrecision), spot.key)
    assert.ok(spot.evidence?.sources.length, spot.key)
    for (const source of spot.evidence!.sources) assert.match(source.url, /^https:\/\//, spot.key)
    assert.equal(spot.evidence!.sources[0].url, b.sourceUrl, `${spot.key}: 첫 근거는 방송 원본`)
    // 블로그·커뮤니티 글만으로 방송 출연을 등록하지 않는다. 방송 원본은 방송사·공식 채널이어야 한다.
    const host = new URL(b.sourceUrl).host
    assert.ok(['www.tv-osaka.co.jp', 'www.tv-tokyo.co.jp', 'www.youtube.com'].includes(host), `${spot.key}: ${host}`)
    for (const source of spot.evidence!.sources) {
      assert.doesNotMatch(source.url, /blog|ameblo|naver|tistory|note\.com/i, `${spot.key}: 블로그 출처`)
    }
  }
})

test('방송 출연을 인기·품질 순위나 현재 영업으로 과장하지 않는다', () => {
  const text = JSON.stringify(BROADCAST_SPOTS)
  for (const banned of ['현재 영업 중', '인기 1위', '맛집 1위', '조회수', '★5', '광고·협찬 없음']) {
    assert.equal(text.includes(banned), false, `금지 표현: ${banned}`)
  }
  assert.ok(BROADCAST_SPOTS.every(spot => spot.broadcast.adDisclosure === 'unknown'))
})

test('좌표 정확도는 정확한 지번·블록·2차 자료로 구분해 표시한다', () => {
  assert.deepEqual({
    exact: BROADCAST_COUNTS.exactCoord,
    block: BROADCAST_COUNTS.blockCoord,
    secondary: BROADCAST_COUNTS.secondaryCoord,
  }, { exact: 46, block: 2, secondary: 2 })
  for (const spot of BROADCAST_SPOTS.filter(item => item.broadcast.coordPrecision !== 'exact')) {
    assert.ok(spot.broadcast.coordPrecision === 'block' || spot.broadcast.coordPrecision === 'secondary', spot.key)
  }
})
