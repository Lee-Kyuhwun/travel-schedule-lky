/**
 * scripts/curateVerify.test.mjs — 근거 본문 확인 규칙 테스트
 * 실행: node --test scripts/curateVerify.test.mjs
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchesEvidenceContent, pageText } from './curateVerify.mjs'

test('본문에 장소명과 근거 문자열이 모두 있으면 통과한다', () => {
  const html = '<html><body><h1>炭火焼鳥 とり鉄</h1><p>2026年 食べログ Award 百名店に選出</p><script>var x="hide"</script></body></html>'
  assert.deepEqual(matchesEvidenceContent(pageText(html), {
    placeName: '炭火焼鳥 とり鉄', tokens: ['2026年', 'Award'],
  }), { ok: true })
})

test('장소명이나 근거 문자열이 하나라도 없으면 실패한다', () => {
  const text = pageText('<p>とり鉄 2025年 受賞</p>')
  const result = matchesEvidenceContent(text, { placeName: 'とり鉄', tokens: ['2026年'] })
  assert.equal(result.ok, false)
  assert.deepEqual(result.missing, ['2026年'])
})

test('스크립트·스타일 안의 문자열은 본문 근거로 인정하지 않는다', () => {
  const html = '<script>"2026年 受賞"</script><style>.a{content:"店名"}</style><p>다른 내용</p>'
  const result = matchesEvidenceContent(pageText(html), { placeName: '店名', tokens: ['2026年'] })
  assert.equal(result.ok, false)
  assert.equal(result.missing.length, 2)
})

test('확인할 문자열이 비어 있으면 실패한다', () => {
  const result = matchesEvidenceContent('아무文本', { placeName: '', tokens: [] })
  assert.equal(result.ok, false)
})
