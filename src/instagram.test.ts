/**
 * @file instagram.test.ts — 임의 URL 프록시가 되지 않도록 허용 목록·형식 검사를 고정한다.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonicalInstagramUrl, findInstagramPost, instagramPostsFor, type InstagramPost } from './instagram.ts'

const POSTS: InstagramPost[] = [
  { city: 'osaka', url: 'https://www.instagram.com/p/AbC123_-x/?utm_source=ig_web', note: '오사카 예시' },
  { city: 'kyoto', url: 'https://www.instagram.com/reel/ZzZ999aaa/', note: '교토 예시' },
  { city: 'nara', url: 'https://example.com/p/AbC123_-x/', note: '잘못된 주소' },
]

test('게시물·릴스 주소만 같은 형태로 정리한다', () => {
  assert.equal(canonicalInstagramUrl('https://www.instagram.com/p/AbC123_-x/?utm_source=ig_web#top'), 'https://www.instagram.com/p/AbC123_-x/')
  assert.equal(canonicalInstagramUrl('https://instagram.com/reel/ZzZ999aaa'), 'https://www.instagram.com/reel/ZzZ999aaa/')
  for (const bad of ['https://www.instagram.com/explore/tags/osaka/', 'https://www.instagram.com/someone/', 'http://www.instagram.com/p/AbC123_-x/',
    'https://evil.example/https://www.instagram.com/p/AbC123_-x/', 'https://www.instagram.com.evil.example/p/AbC123_-x/', 'javascript:alert(1)', '']) {
    assert.equal(canonicalInstagramUrl(bad), null, bad)
  }
})

test('도시별 목록에는 올바른 주소만 들어간다', () => {
  assert.deepEqual(instagramPostsFor('osaka', POSTS).map(post => post.note), ['오사카 예시'])
  assert.equal(instagramPostsFor('nara', POSTS).length, 0)
})

test('목록에 없는 주소는 찾지 못한다 (추적 파라미터만 다른 같은 게시물은 찾는다)', () => {
  assert.equal(findInstagramPost('https://www.instagram.com/p/AbC123_-x/', POSTS)?.city, 'osaka')
  assert.equal(findInstagramPost('https://www.instagram.com/p/NOTLISTED1/', POSTS), null)
})
