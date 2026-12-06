/**
 * @file discoverySocial.test.ts — SNS·현지 매체 트렌드 규칙 고정
 * 확인되지 않은 반응 수치를 만들거나, 120일 지난 글을 ‘지금 뜨는’으로 노출하면 실패한다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildSnsTrendFeed, canonicalPostUrl, dedupeEvidence, extractCandidateNames, hasAdDisclosure,
  inferCity, isAllowedOriginalUrl, kindCounts, matchPostToPlaces, normalizePlaceName,
  parseFeed, parseOpeningDate, platformOfUrl, snsTrendSignals, youtubeVideosToEntries,
} from './discoverySocial.ts'
import type { EvidenceRow, PlaceRow } from './discoveryBuild.ts'

const TODAY = '2026-11-29'

const place = (key: string, ja: string, ko: string, kind: PlaceRow['kind'] = 'food', area = '미나미'): PlaceRow => ({
  place_key: key, city: 'osaka', kind, name_ko: ko, name_ja: ja, area, tag: '대표 메뉴', intro: '소개',
  lat: 34.66, lng: 135.50, cuisine: null, website: null, source_label: 'OpenStreetMap',
  source_url: 'https://www.openstreetmap.org/node/1', source_license: 'ODbL 1.0', source_checked_at: TODAY,
})

const evidence = (
  key: string,
  overrides: Partial<EvidenceRow> = {},
): EvidenceRow => ({
  place_key: key, category: 'sns', source_label: '원본 영상', source_url: 'https://www.youtube.com/watch?v=abc',
  publisher: '테스트 채널', source_kind: 'social', published_at: '2026-11-20', checked_at: TODAY,
  claim: null, platform: 'youtube', external_id: 'abc', engagement: null, ad_disclosure: false, excerpt: '오사카 맛집',
  ...overrides,
})

test('RSS/Atom 을 파싱하고 같은 링크 중복을 제거한다', () => {
  const xml = `<rss><channel>
    <item><title><![CDATA[오사카 새 카페]]></title><link>https://example.com/a?utm_source=x</link><pubDate>Fri, 28 Nov 2026 10:00:00 GMT</pubDate><description><![CDATA[<p>소개</p>]]></description></item>
    <item><title>두 번째</title><link>https://example.com/b</link><pubDate>Thu, 27 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>중복</title><link>https://example.com/a?utm_source=x</link><pubDate>Wed, 26 Nov 2026 10:00:00 GMT</pubDate></item>
  </channel></rss>`
  const entries = parseFeed(xml)
  assert.equal(entries.length, 2)
  assert.equal(entries[0]?.title, '오사카 새 카페')
  assert.equal(entries[0]?.publishedAt, '2026-11-28')
  assert.equal(entries[0]?.summary, '소개')
})

test('플랫폼 URL 은 호스트로 판별하고 허용 목록과 맞춘다', () => {
  assert.equal(platformOfUrl('https://youtu.be/abc'), 'youtube')
  assert.equal(platformOfUrl('https://www.instagram.com/p/abc/'), 'instagram')
  assert.equal(platformOfUrl('https://blog.naver.com/a/1'), 'naver_blog')
  assert.equal(platformOfUrl('https://example.com/post'), 'web')
  assert.equal(isAllowedOriginalUrl('youtube', 'https://www.youtube.com/watch?v=abc'), true)
  assert.equal(isAllowedOriginalUrl('youtube', 'https://example.com/watch?v=abc'), false)
  assert.equal(canonicalPostUrl('https://youtu.be/abc?t=30&si=x'), 'https://youtu.be/abc')
})

test('장소 이름은 접미사를 지우고, 체인처럼 같은 이름이 여러 곳이면 제목만으로 특정하지 않는다', () => {
  assert.equal(normalizePlaceName('一蘭 道頓堀店'), '一蘭道頓堀')
  const places = [
    place('osaka:a', '一蘭 道頓堀店', '이치란 도톤보리점'),
    place('osaka:b', '一蘭 梅田店', '이치란 우메다점', 'food', '키타'),
    place('osaka:c', '中谷堂', '나카타니도', 'dessert', '나라마치'),
    place('osaka:d', 'たこ焼き 道頓堀', '다코야키 도톤보리'),
  ]
  const chain = matchPostToPlaces({ title: '一蘭でラーメン' }, places)
  assert.deepEqual(chain, [])
  const unique = matchPostToPlaces({ title: '奈良の中谷堂でよもぎ餅' }, places)
  assert.deepEqual(unique.map(hit => hit.place.place_key), ['osaka:c'])
  // 짧은 라틴 이름은 단어 경계가 아니면(platform 속 la) 매칭하지 않고, 요약문은 보지 않는다.
  const short = [
    place('osaka:la', 'la', 'la'), place('osaka:don', 'DON', 'DON'), place('osaka:usj', 'USJ', 'USJ'),
    place('osaka:hands', 'HANDS', 'HANDS'), place('osaka:port', 'ポート', 'ポート'),
  ]
  assert.deepEqual(matchPostToPlaces({ title: 'Kyoto Station Platform A', summary: 'DON USJ' }, short), [])
  assert.deepEqual(matchPostToPlaces({ title: 'USJすぐの食べ放題' }, short).map(hit => hit.place.place_key), ['osaka:usj'])
  assert.deepEqual(matchPostToPlaces({ title: 'Hands-Free Travel Osaka' }, short), [])
  assert.deepEqual(matchPostToPlaces({ title: '国内市場調査レポート' }, short), [])
})

test('제목에서 새 장소 후보와 오픈 날짜를 뽑는다', () => {
  const names = extractCandidateNames('大阪・梅田に「イマーシブジャーニー」が12月開業、新店「麺屋 新大阪店」も')
  assert.ok(names.some(name => name.includes('イマーシブジャーニー')))
  assert.ok(names.some(name => name.includes('麺屋 新大阪店')))
  assert.equal(parseOpeningDate('2026年12月1日オープン', TODAY), '2026-12-01')
  assert.equal(parseOpeningDate('12月1日オープン', TODAY), '2026-12-01')
  assert.equal(parseOpeningDate('1月5日オープン', TODAY), '2027-01-05')
  assert.equal(parseOpeningDate('昔からある店', TODAY), null)
  assert.equal(hasAdDisclosure('【PR】新店レポート'), true)
  assert.equal(hasAdDisclosure('新店レポート'), false)
})

test('중복 게시물은 외부 ID·추적 파라미터 제거 URL·재게시 제목으로 한 번만 센다', () => {
  const rows = [
    evidence('a'),
    evidence('a', { source_url: 'https://www.youtube.com/watch?v=abc&t=30', category: 'local' }),
    evidence('a', { external_id: 'other', source_url: 'https://youtu.be/zzz', publisher: '다른 채널', excerpt: '다른 글' }),
  ]
  assert.equal(dedupeEvidence(rows).length, 2)
})

test('최근성·독립 발행처·확인된 반응만 점수에 넣고, 오래된 글은 보이되 점수가 낮다', () => {
  const fresh = snsTrendSignals(place('a', '新店', '신점'), [evidence('a')], TODAY)
  const stale = snsTrendSignals(place('a', '新店', '신점'), [evidence('a', { published_at: '2026-07-01' })], TODAY)
  assert.equal(fresh.eligible, true)
  assert.ok(fresh.score > 0)
  assert.equal(stale.eligible, true)
  assert.ok(stale.score < fresh.score)
  assert.ok(stale.missing.includes('최근 소개 날짜'))
  assert.ok(fresh.missing.includes('확인 가능한 반응'))
  assert.equal(fresh.popularityVerified, false)

  const two = snsTrendSignals(place('a', '新店', '신점'), [
    evidence('a'),
    evidence('a', { publisher: '두 번째 채널', external_id: 'def', source_url: 'https://youtu.be/def' }),
  ], TODAY)
  assert.ok(two.score > fresh.score)
  assert.equal(two.popularityVerified, false)

  const measured = snsTrendSignals(place('a', '新店', '신점'), [
    evidence('a', { engagement: { value: 900, max: 1000, capturedAt: '2026-11-28', metric: 'views' } }),
  ], TODAY)
  assert.equal(measured.popularityVerified, true)
  assert.ok(measured.parts.some(part => part.label.includes('확인된 반응')))
  // 값의 크기(max 정규화)로 점수를 바꾸지 않는다. 실제 지표가 확인됐다는 사실만 반영한다.
  const smaller = snsTrendSignals(place('a', '新店', '신점'), [
    evidence('a', { engagement: { value: 9, max: 1000, capturedAt: '2026-11-28', metric: 'views' } }),
  ], TODAY)
  assert.equal(smaller.score, measured.score)
})

test('광고 표시 글은 후보에서 빼고, 일부만 광고면 점수를 깎는다', () => {
  const adOnly = snsTrendSignals(place('a', '新店', '신점'), [evidence('a', { ad_disclosure: true, ad_status: 'ad' })], TODAY)
  assert.equal(adOnly.eligible, false)
  const mixed = snsTrendSignals(place('a', '新店', '신점'), [
    evidence('a'),
    evidence('a', { publisher: '광고 채널', external_id: 'ad', source_url: 'https://youtu.be/ad', ad_disclosure: true }),
  ], TODAY)
  assert.equal(mixed.eligible, true)
  assert.ok(mixed.score < snsTrendSignals(place('a', '新店', '신점'), [evidence('a')], TODAY).score)
})

test('SNS 와 현지 매체를 분리하고, 1곳 소개는 인기라고 부르지 않는다', () => {
  const places = [
    place('osaka:a', '新店 カフェ', '신점 카페', 'cafe'),
    place('osaka:b', '大阪城', '오사카성', 'sight', '오사카성'),
    place('osaka:c', '中谷堂', '나카타니도', 'dessert'),
  ]
  const rows: EvidenceRow[] = [
    evidence('osaka:a', { category: 'new', published_at: '2026-11-25' }),
    evidence('osaka:b', { category: 'local', source_kind: 'editorial', platform: 'web', source_url: 'https://www.lmaga.jp/news/1', publisher: 'Lmaga.jp', external_id: null }),
    evidence('osaka:c', { category: 'sns', published_at: '2026-10-18', platform: 'reddit', source_url: 'https://www.reddit.com/r/test/1', publisher: '여행자', external_id: null }),
  ]
  const feed = buildSnsTrendFeed({ city: 'osaka', places, evidence: rows, today: TODAY })
  const social = feed.sections.find(section => section.id === 'social')!
  assert.deepEqual(social.items.map(item => item.key).sort(), ['osaka:a', 'osaka:c'])
  assert.equal(social.basis, '최근 소개')
  const media = feed.sections.find(section => section.id === 'media')!
  assert.deepEqual(media.items.map(item => item.key), ['osaka:b'])
  const newcafe = feed.sections.find(section => section.id === 'newcafe')!
  assert.deepEqual(newcafe.items.map(item => item.key), ['osaka:a'])
  const sight = feed.sections.find(section => section.id === 'sight')!
  assert.deepEqual(sight.items.map(item => item.key), ['osaka:b'])
  assert.deepEqual(kindCounts([...social.items, ...media.items]).map(row => row.kind).sort(), ['cafe', 'dessert', 'sight'])
})

test('같은 장소가 원본과 매체에 모두 있어도 주제 카드에는 한 번만, 원본 우선으로 보인다', () => {
  const places = [{ ...place('osaka:a', '陸カフェfika', '리쿠로 카페 피카', 'cafe'), opened_at: '2026-09-24' }]
  const rows: EvidenceRow[] = [
    evidence('osaka:a', { publisher: 'Mullae Walk', excerpt: '일본 나라공원 산책', source_url: 'https://www.youtube.com/watch?v=abc' }),
    evidence('osaka:a', {
      category: 'new', source_kind: 'official', platform: 'web',
      source_url: 'https://www.rikuro.co.jp/newsother/6184.html', publisher: '리쿠로오지상', external_id: null,
      published_at: '2026-09-11', excerpt: '2026年9月24日オープン',
    }),
  ]
  const feed = buildSnsTrendFeed({ city: 'osaka', places, evidence: rows, today: TODAY })
  const newcafe = feed.sections.find(section => section.id === 'newcafe')!
  assert.equal(newcafe.items.length, 1)
  assert.equal(newcafe.items[0]?.family, 'social')
  assert.ok(feed.sections.find(section => section.id === 'korean')?.items.some(item => item.key === 'osaka:a'))
})

test('도시 추론은 관서 전역 피드 제목에서 도시를 찾는다', () => {
  assert.equal(inferCity('大阪・梅田に新店'), 'osaka')
  assert.equal(inferCity('京都・嵐山の紅葉'), 'kyoto')
  assert.equal(inferCity('奈良公園の鹿'), 'nara')
  assert.equal(inferCity('神戸の夜景'), null)
})

test('YouTube API 결과는 제목·링크·게시일·채널·실측 조회수만 담고, 없는 값은 만들지 않는다', () => {
  const entries = youtubeVideosToEntries([
    { id: 'abc123XYZ_-', snippet: { title: '大阪の新店カフェ', description: 'd'.repeat(400), channelTitle: '맛집채널', publishedAt: '2026-11-01T09:00:00Z' }, statistics: { viewCount: '12000' } },
    { id: 'def456UVW_-', snippet: { title: '京都ランチ', channelTitle: '', publishedAt: '2026-10-20T00:00:00Z' }, statistics: {} },
    { id: 'abc123XYZ_-', snippet: { title: '중복 영상' } },
    { id: '', snippet: { title: 'id 없음' } },
    { id: 'ghi789RST_-', snippet: { title: '   ' } },
  ], TODAY)
  assert.equal(entries.length, 2)
  assert.equal(entries[0]?.url, 'https://www.youtube.com/watch?v=abc123XYZ_-')
  assert.equal(entries[0]?.publishedAt, '2026-11-01')
  assert.equal(entries[0]?.summary?.length, 300)
  assert.deepEqual(entries[0]?.engagement, { value: 12000, max: 12000, capturedAt: TODAY, metric: 'views' })
  assert.equal(entries[1]?.engagement, undefined) // 조회수를 숨긴 영상에 반응 수치를 만들지 않는다
  assert.equal(entries[1]?.publisher, 'YouTube')
  assert.equal(isAllowedOriginalUrl('youtube', entries[0]!.url), true)
})

test('SNS 피드: 날짜가 오래된 원본 글도 보여 주고, 확인 30일이 지난 YouTube API 행만 뺀다', () => {
  const places = [place('osaka:old', '老舗', '오래된 집'), place('osaka:yt', '動画', '영상 집')]
  const rows: EvidenceRow[] = [
    evidence('osaka:old', { published_at: '2025-01-10', platform: 'reddit', source_url: 'https://www.reddit.com/r/test/2', publisher: '여행자', external_id: null }),
    evidence('osaka:yt', { checked_at: '2026-10-01', published_at: '2026-09-30' }),
  ]
  const social = buildSnsTrendFeed({ city: 'osaka', places, evidence: rows, today: TODAY }).sections.find(section => section.id === 'social')!
  assert.deepEqual(social.items.map(item => item.key), ['osaka:old'])
})
