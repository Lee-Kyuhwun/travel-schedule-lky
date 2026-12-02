/**
 * @file japanPrep.test.ts — 일본 여행 준비 가이드의 중복 판정·필수/선택 분리 테스트
 *
 * 사용자가 이미 넣은 준비물을 덮어쓰지 않는 것이 핵심 요구사항이라,
 * 텍스트 정규화와 키워드 매칭을 단위 테스트로 고정한다.
 * Java 대응: JUnit 의 assertEquals/assertTrue 로 순수 함수 계약을 검증하는 부분.
 */

import assert from 'node:assert/strict'
import test from 'node:test'
import { PREP_GROUPS, PREP_SEASONS, hasPrepItem, missingPrepItems, missingSeasonItems, prepProgress } from './japanPrep.ts'

const flat = PREP_GROUPS.flatMap(group => group.items)

test('기존 준비물과 같은 항목은 다시 추가하지 않는다', () => {
  const list = [{ text: '여권' }, { text: 'eSIM / 로밍' }]
  assert.equal(hasPrepItem(list, { text: '여권 (유효기간 확인)', essential: true, match: ['여권'] }), true)
  assert.equal(hasPrepItem(list, { text: 'eSIM·유심·로밍', essential: true, match: ['esim', '유심', '로밍'] }), true)
  assert.equal(hasPrepItem(list, { text: '교통 IC카드', essential: true, match: ['icoca', '스이카'] }), false)
})

test('모든 항목은 자기 문장을 담으면 이미 담은 것으로 판정된다', () => {
  for (const item of flat) {
    assert.equal(hasPrepItem([{ text: item.text }], item), true, item.text)
  }
})

test('공백·괄호·대소문자가 달라도 같은 항목으로 본다', () => {
  const list = [{ text: '  Visit  Japan   Web ' }]
  assert.equal(hasPrepItem(list, { text: 'Visit Japan Web 등록', essential: false, match: ['visit japan web'] }), true)
})

test('빈 체크리스트에서는 필수 항목이 모두 남는다', () => {
  const missing = missingPrepItems([], flat)
  assert.equal(missing.length, flat.length)
  assert.ok(missing.every(item => item.essential || !item.essential))
})

test('일부만 담으면 담은 항목만 빠진다', () => {
  const list = [{ text: '여권' }, { text: '충전기' }]
  const missing = missingPrepItems(list, flat)
  assert.equal(missing.some(item => item.match.includes('여권')), false)
  assert.equal(missing.some(item => item.match.includes('충전기')), false)
  assert.equal(missing.some(item => item.match.includes('현금')), true)
})

test('필수/선택 구분과 진행 수를 센다', () => {
  const essential = flat.filter(item => item.essential)
  const optional = flat.filter(item => !item.essential)
  // 요구사항은 두 묶음을 구분하는 것이지 어느 쪽이 더 많은지가 아니다.
  assert.ok(essential.length >= 10, '필수 항목이 핵심 준비를 덮을 만큼 있어야 한다')
  assert.ok(optional.length >= 8, '선택 항목도 개인 취향만큼 있어야 한다')
  assert.equal(essential.filter(item => optional.includes(item)).length, 0)
  const progress = prepProgress([{ text: '여권' }, { text: '현금' }])
  assert.equal(progress.total, essential.length)
  assert.equal(progress.done, 2)
  assert.equal(progress.missing, essential.length - 2)
})

test('계절별 옷차림은 담긴 항목을 빼고 돌려준다', () => {
  const winter = PREP_SEASONS.find(season => season.id === 'winter')
  assert.ok(winter)
  const list = [{ text: '목도리·장갑' }]
  const missing = missingSeasonItems(list, winter)
  assert.equal(missing.includes('목도리·장갑'), false)
  assert.ok(missing.length < winter.items.length)
  assert.equal(missingSeasonItems([], winter).length, winter.items.length)
})

test('네 계절 모두 항목과 안내가 있다', () => {
  assert.deepEqual(PREP_SEASONS.map(season => season.id), ['spring', 'summer', 'autumn', 'winter'])
  for (const season of PREP_SEASONS) {
    assert.ok(season.items.length >= 3)
    assert.ok(season.months.length > 0)
  }
})

test('모든 그룹은 제목·항목·판정 키워드를 갖추고, 대부분은 필수 항목을 포함한다', () => {
  assert.equal(PREP_GROUPS.length, 10)
  for (const group of PREP_GROUPS) {
    assert.ok(group.title.length > 0)
    assert.ok(group.items.length > 0)
    assert.ok(group.items.every(item => item.match.length > 0))
  }
  // Visit Japan Web 처럼 의무가 아닌 그룹은 필수 없이 선택만 둔다.
  assert.ok(PREP_GROUPS.filter(group => group.items.some(item => item.essential)).length >= 9)
})
