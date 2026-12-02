/**
 * @file jpPhrases.test.ts — 상황별 일본어 데이터가 8가지 상황을 모두 담고 비어 있지 않은지 고정한다.
 * 한국어 의미·일본어 원문·발음이 빠지거나 같은 표현이 중복되면 실패한다.
 */
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JP_PHRASE_CATEGORIES, JP_PHRASE_CHECKED_AT } from './jpPhrases.ts'

const IDS = ['food', 'shopping', 'stock', 'convini', 'transit', 'hotel', 'directions', 'emergency']

test('요청한 8가지 상황을 순서대로 모두 담는다', () => {
  assert.deepEqual(JP_PHRASE_CATEGORIES.map(group => group.id), IDS)
  for (const group of JP_PHRASE_CATEGORIES) {
    assert.ok(group.label.trim(), `${group.id} 라벨 누락`)
    assert.ok(group.intro.trim(), `${group.id} 안내 누락`)
    assert.ok(group.phrases.length >= 4, `${group.id} 표현이 4개 미만`)
  }
})

test('모든 표현은 한국어 의미·일본어 원문·발음이 있고 서로 다르다', () => {
  for (const group of JP_PHRASE_CATEGORIES) {
    const japanese = group.phrases.map(phrase => phrase.ja)
    assert.equal(new Set(japanese).size, japanese.length, `${group.id} 일본어 중복`)
    for (const phrase of group.phrases) {
      assert.ok(phrase.ko.trim(), `${group.id} 한국어 의미 누락`)
      assert.ok(phrase.ja.trim(), `${group.id} 일본어 원문 누락`)
      assert.ok(phrase.reading.trim(), `${group.id} 발음 누락`)
      // 일본어 원문에 한글이 섞이면 현지에서 그대로 보여줄 수 없다.
      assert.equal(/[가-힣]/.test(phrase.ja), false, `${phrase.ja} 에 한글 혼입`)
      // 발음은 가나/라틴 문자만 쓴다.
      assert.equal(/[가-힣]/.test(phrase.reading), false, `${phrase.reading} 에 한글 혼입`)
    }
  }
})

test('긴급 상황 표현은 도움 요청·신고·여권 분실을 담는다', () => {
  const emergency = JP_PHRASE_CATEGORIES.find(group => group.id === 'emergency')
  assert.ok(emergency)
  const japanese = emergency.phrases.map(phrase => phrase.ja)
  assert.ok(japanese.includes('助けてください'))
  assert.ok(japanese.some(ja => ja.includes('警察')))
  assert.ok(japanese.some(ja => ja.includes('パスポート')))
  assert.ok(japanese.some(ja => ja.includes('通訳')))
})

test('확인일은 ISO 날짜이고 모든 카테고리 id 가 유일하다', () => {
  assert.match(JP_PHRASE_CHECKED_AT, /^\d{4}-\d{2}-\d{2}$/)
  const ids = JP_PHRASE_CATEGORIES.map(group => group.id)
  assert.equal(new Set(ids).size, ids.length)
})
