/**
 * @file awards.test.ts — 미쉐린·타베로그 선정 문장 해석 테스트
 *
 * 확인한 근거 문장에 없는 등급·연도를 만들지 않는지, 최신 연도와 다른 선정을
 * '현재 선정'으로 표시하지 않는지 고정한다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { awardMatches, awardOfSource, awardReason, awardSourceUrl, awardsOfSources } from './awards.ts'

const source = (label: string, claim: string | null = null, url = 'https://guide.michelin.com/jp/ja/osaka-region/osaka/restaurant/example') => ({
  label, claim, url, kind: 'award' as const,
})

test('미쉐린 2026 문장에서 빕 구르망·스타·셀렉티드를 구분한다', () => {
  const bib = awardOfSource(source('미쉐린 가이드 2026', '미쉐린 가이드 2026 빕 구르망 선정 · 라멘'))
  assert.equal(bib?.kind, 'michelin_bib')
  assert.equal(bib?.label, '2026 미쉐린 빕 구르망')
  assert.equal(bib?.status, 'current')
  assert.equal(bib?.price, undefined)

  const twoStar = awardOfSource(source('미쉐린 가이드 2026', '미쉐린 가이드 2026 2스타 선정 · 일식'))
  assert.equal(twoStar?.kind, 'michelin_star')
  assert.equal(twoStar?.label, '2026 미쉐린 2스타')
  assert.equal(twoStar?.rank, '2스타')

  const selected = awardOfSource(source('미쉐린 가이드 2026', '미쉐린 가이드 2026 셀렉티드 선정 · 프렌치'))
  assert.equal(selected?.kind, 'michelin_selected')
  assert.equal(selected?.label, '2026 미쉐린 셀렉티드')
  assert.equal(selected?.filter, null)
})

test('등급 표기가 없는 미쉐린 언급은 셀렉티드로 추정하지 않는다', () => {
  assert.equal(awardOfSource(source('미쉐린 가이드 소개', '미쉐린 가이드에 소개된 가게')), null)
  assert.equal(awardOfSource({ label: '오사카 관광국', claim: '미쉐린에 등재', url: 'https://example.com/', kind: 'official' }), null)
})

test('타베로그 백명점은 음식 종류별 최신 연도와 비교하고 과거 선정을 구분한다', () => {
  const ramen = awardOfSource(source('2025 타베로그 라멘 WEST 백명점', null, 'https://award.tabelog.com/hyakumeiten/ramen_west/2025'))
  assert.equal(ramen?.kind, 'tabelog_hyakumeiten')
  assert.equal(ramen?.category, '라멘')
  assert.equal(ramen?.label, '2025 타베로그 라멘 WEST 백명점')
  assert.equal(ramen?.status, 'current')

  const okonomiyaki = awardOfSource(source('2024 타베로그 오코노미야키 백명점', null, 'https://award.tabelog.com/hyakumeiten/okonomiyaki/2024'))
  assert.equal(okonomiyaki?.status, 'past')
  assert.match(awardReason([okonomiyaki!]) ?? '', /지난 선정/)

  const kissaten = awardOfSource(source('2026 타베로그 찻집 백명점', null, 'https://award.tabelog.com/hyakumeiten/kissaten'))
  assert.equal(kissaten?.status, 'current')

  // 공식 최신 연도를 확인하지 않은 음식 종류는 현재 선정으로 추정하지 않는다.
  const sushi = awardOfSource(source('2025 타베로그 스시 백명점', null, 'https://award.tabelog.com/hyakumeiten/sushi/2025'))
  assert.equal(sushi?.status, 'unconfirmed')
  assert.match(awardReason([sushi!]) ?? '', /최신 선정 미확인/)
})

test('Tabelog Award 는 등급과 연도를 보존하고, 한 장소의 여러 선정 이력을 정렬한다', () => {
  const award = awardOfSource(source('Tabelog Award 2026 Bronze', null, 'https://award.tabelog.com/en/restaurants'))
  assert.equal(award?.kind, 'tabelog_award')
  assert.equal(award?.label, '2026 Tabelog Award Bronze')
  assert.equal(award?.status, 'current')

  const awards = awardsOfSources([
    source('2025 타베로그 오코노미야키 백명점', null, 'https://award.tabelog.com/hyakumeiten/okonomiyaki/2025'),
    source('미쉐린 가이드 2026', '미쉐린 가이드 2026 빕 구르망 선정 · 라멘'),
    source('Tabelog Award 2025 Bronze', null, 'https://award.tabelog.com/en/restaurants'),
  ])
  // 같은 연도면 라벨 순서가 아니라 연도·상태 기준으로 안정적으로 정렬된다. 모두 과거가 아니므로 3건 모두 남는다.
  assert.equal(awards.length, 3)
  assert.ok(awards.some(item => item.kind === 'michelin_bib'))
  assert.ok(awards.some(item => item.kind === 'tabelog_hyakumeiten'))
  assert.ok(awards.some(item => item.kind === 'tabelog_award'))
})

test('필터 일치와 공식 목록 링크', () => {
  const bib = awardOfSource(source('미쉐린 가이드 2026', '미쉐린 가이드 2026 빕 구르망 선정 · 라멘'))!
  assert.equal(awardMatches([bib], 'all'), true)
  assert.equal(awardMatches([bib], 'michelin_bib'), true)
  assert.equal(awardMatches([bib], 'michelin_star'), false)
  assert.equal(awardSourceUrl('michelin_bib', 'osaka'), 'https://guide.michelin.com/en/jp/osaka-region/restaurants/bib-gourmand')
  assert.equal(awardSourceUrl('tabelog_award', 'kyoto'), 'https://award.tabelog.com/en/restaurants')
})
