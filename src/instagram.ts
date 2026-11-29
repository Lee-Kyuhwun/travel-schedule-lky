/**
 * @file instagram.ts — 사람이 고른 Instagram 게시물 목록과 URL 검증 (순수 함수)
 *
 * 왜 이렇게 만들었나:
 *  - Instagram 해시태그·검색 페이지는 iframe 으로 띄울 수 없고(X-Frame-Options: DENY), 공식 해시태그 검색은
 *    사업자 인증·앱 심사가 필요하다. 게시물 한 건 단위의 공식 oEmbed 만 개인 프로젝트가 쓸 수 있다.
 *  - oEmbed 로 받은 내용은 화면에 표시하는 용도로만 쓸 수 있고 저장·가공·분석은 금지다.
 *    그래서 DB 에는 아무것도 저장하지 않고, 아래 목록(URL 과 우리가 쓴 한 줄 설명)만 코드에 둔다.
 *  - 서버 라우트가 이 목록에 있는 URL 만 oEmbed 로 요청한다. 임의 URL 을 대신 호출하는 프록시가 되지 않는다.
 *
 * 게시물 추가 방법: 아래 INSTAGRAM_POSTS 에 { city, url, note } 한 줄을 넣는다.
 *   url 은 공개 게시물/릴스 주소(https://www.instagram.com/p/… 또는 /reel/…)여야 하고,
 *   note 는 게시물 내용을 복사하지 말고 우리가 쓴 한 줄 안내로 적는다.
 */
import type { CityId } from './discoveryOsm.ts'

export type InstagramPost = { city: CityId; url: string; note: string }

/** 사람이 직접 확인해 고른 공개 게시물. 비어 있으면 화면에 Instagram 항목이 나타나지 않는다. */
export const INSTAGRAM_POSTS: readonly InstagramPost[] = []

const POST_URL = /^https:\/\/(?:www\.)?instagram\.com\/(p|reel)\/([A-Za-z0-9_-]{5,40})\/?$/

/** 게시물/릴스 주소만 허용하고, 추적 파라미터·해시를 떼어 한 가지 형태로 맞춘다. 아니면 null. */
export function canonicalInstagramUrl(raw: string): string | null {
  let url: URL
  try { url = new URL(raw) } catch { return null }
  const match = POST_URL.exec(`${url.origin}${url.pathname}`)
  return match ? `https://www.instagram.com/${match[1]}/${match[2]}/` : null
}

export function instagramPostsFor(city: string, posts: readonly InstagramPost[] = INSTAGRAM_POSTS): InstagramPost[] {
  return posts.filter(post => post.city === city && canonicalInstagramUrl(post.url) !== null)
}

/** 목록에 있는 게시물만 돌려준다(서버 라우트의 허용 목록 검사). */
export function findInstagramPost(raw: string, posts: readonly InstagramPost[] = INSTAGRAM_POSTS): InstagramPost | null {
  const wanted = canonicalInstagramUrl(raw)
  if (!wanted) return null
  return posts.find(post => canonicalInstagramUrl(post.url) === wanted) ?? null
}
