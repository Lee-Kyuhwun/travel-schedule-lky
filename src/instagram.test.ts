/**
 * @file instagram.test.ts — 약관 경계를 고정한다: 저장 필드 화이트리스트, oEmbed 응답 본문 비저장,
 *       임의 URL 거부, 한도·장애 때 판단 보류.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  canonicalInstagramUrl, checkEmbeddable, evidenceRowFromQueueItem, instagramPostsFromEvidence,
  instagramShortcode, INSTAGRAM_EVIDENCE_FIELDS, parseInstagramQueueItem,
} from './instagram.ts'

const GOOD = { city: 'osaka', place_key: 'osaka:osm-node-1', url: 'https://www.instagram.com/p/AbC123_-x/?utm_source=ig_web',
  postedAt: '2026-11-20', note: '도톤보리 근처 신상 카페를 소개한 게시물', ad: false }

test('게시물·릴스 주소만 같은 형태로 정리한다', () => {
  assert.equal(canonicalInstagramUrl('https://www.instagram.com/p/AbC123_-x/?utm_source=ig_web#top'), 'https://www.instagram.com/p/AbC123_-x/')
  assert.equal(canonicalInstagramUrl('https://instagram.com/reel/ZzZ999aaa'), 'https://www.instagram.com/reel/ZzZ999aaa/')
  assert.equal(instagramShortcode(GOOD.url), 'AbC123_-x')
  for (const bad of ['https://www.instagram.com/explore/tags/osaka/', 'https://www.instagram.com/someone/', 'http://www.instagram.com/p/AbC123_-x/',
    'https://www.instagram.com.evil.example/p/AbC123_-x/', 'https://evil.example/https://www.instagram.com/p/AbC123_-x/', 'javascript:alert(1)', '']) {
    assert.equal(canonicalInstagramUrl(bad), null, bad)
  }
})

test('큐 한 줄 검증: 잘못된 입력과 광고 표시 게시물은 저장하지 않는다', () => {
  assert.equal(parseInstagramQueueItem(GOOD).ok, true)
  for (const [patch, why] of [
    [{ url: 'https://www.instagram.com/explore/tags/osaka/' }, '해시태그 주소'],
    [{ city: 'tokyo' }, '지원하지 않는 도시'],
    [{ place_key: 'kyoto:osm-node-1' }, '도시와 장소 불일치'],
    [{ postedAt: '2026-13-40' }, '잘못된 날짜'],
    [{ note: '짧' }, '너무 짧은 메모'],
    [{ ad: undefined }, '광고 여부를 적지 않음'],
    [{ ad: true }, '광고 표시 게시물'],
  ] as const) {
    assert.equal(parseInstagramQueueItem({ ...GOOD, ...patch }).ok, false, why)
  }
})

test('저장 행에는 화이트리스트 필드만 있고 반응 수치는 만들지 않는다', () => {
  const parsed = parseInstagramQueueItem(GOOD)
  assert.ok(parsed.ok)
  const row = evidenceRowFromQueueItem(parsed.item, '2026-11-29')
  assert.deepEqual(Object.keys(row).sort(), [...INSTAGRAM_EVIDENCE_FIELDS].sort())
  assert.equal(row.engagement, null)
  assert.equal(row.excerpt, null)
  assert.equal(row.claim, GOOD.note) // 우리가 쓴 메모만 들어간다
  assert.equal(row.source_url, 'https://www.instagram.com/p/AbC123_-x/')
  assert.equal(row.platform, 'instagram')
  assert.equal(row.ad_status, 'unknown')
})

test('oEmbed 확인은 상태만 보고 본문을 쓰지 않는다 (한도·장애는 판단 보류)', async () => {
  const reply = (status: number, body: unknown) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch
  const secretBody = { html: '<blockquote>게시물 내용</blockquote>', author_name: '누군가', thumbnail_url: 'x' }
  assert.equal(await checkEmbeddable(GOOD.url, reply(200, secretBody)), 'ok')
  assert.equal(await checkEmbeddable(GOOD.url, reply(400, { error: { error_subcode: 2207047 } })), 'gone')
  assert.equal(await checkEmbeddable(GOOD.url, reply(400, { error: { error_subcode: 1 } })), 'retry')
  assert.equal(await checkEmbeddable(GOOD.url, reply(429, {})), 'retry')
  assert.equal(await checkEmbeddable(GOOD.url, reply(503, {})), 'retry')
  assert.equal(await checkEmbeddable(GOOD.url, (async () => { throw new Error('network') }) as unknown as typeof fetch), 'retry')
})

test('화면에는 최근에 재확인된 Instagram 근거만 내려간다', () => {
  const rows = [
    { platform: 'instagram', source_url: 'https://www.instagram.com/p/AbC123_-x/', claim: '메모 A', checked_at: '2026-11-28', place_key: 'osaka:a' },
    { platform: 'instagram', source_url: 'https://www.instagram.com/p/OLD00000/', claim: '오래됨', checked_at: '2026-09-01', place_key: 'osaka:a' },
    { platform: 'youtube', source_url: 'https://www.youtube.com/watch?v=abc', claim: '영상', checked_at: '2026-11-28', place_key: 'osaka:a' },
    { platform: 'instagram', source_url: 'https://www.instagram.com/p/NOPLACE1/', claim: '장소 없음', checked_at: '2026-11-28', place_key: 'osaka:zzz' },
  ]
  const posts = instagramPostsFromEvidence(rows, key => (key === 'osaka:a' ? '리쿠로 카페 피카' : null), '2026-11-29')
  assert.deepEqual(posts, [{ url: 'https://www.instagram.com/p/AbC123_-x/', note: '메모 A', placeName: '리쿠로 카페 피카' }])
})
