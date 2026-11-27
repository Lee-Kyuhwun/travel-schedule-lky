/**
 * @file city-image/route.ts — 도시 카드·히어로에 쓸 실사진(Wikipedia/Wikimedia Commons)
 *
 * 역할: 한국어 Wikipedia 문서의 대표 이미지를 Commons 메타데이터(작가·라이선스)와 함께 돌려준다.
 *      국기·로고 같은 문서 대표 이미지가 부적합하면 좌표 주변 Commons 사진으로 대체한다.
 * 의존성: ko.wikipedia.org pageimages API, commons.wikimedia.org imageinfo/geosearch API (키 불필요).
 * 데이터 흐름: GET ?name=오사카&lat&lng → Wikipedia 대표 파일 → Commons 정보 → { photo } (7일 캐시).
 * Java 대응: 외부 API 2개를 순차 호출해 DTO 로 변환하는 @RestController.
 * 학습 문법: Route Handler, URLSearchParams, fetch + AbortSignal.timeout, 구조 분해, 정규식 필터.
 */

import { NextResponse } from 'next/server'

/** 도시 사진 1장. page 는 파일 설명 페이지(작가·라이선스 확인). */
type Photo = { url: string; page: string; credit?: string; license?: string }

/** Commons imageinfo 응답 중 우리가 쓰는 필드만. */
type Info = {
  thumburl?: string
  descriptionurl?: string
  mime?: string
  width?: number
  height?: number
  extmetadata?: Record<string, { value?: string }>
}

// Wikimedia API 는 식별 가능한 User-Agent 를 권장한다.
const UA = 'PINLOG/0.1 (personal travel planner)'

// extmetadata 값의 HTML 태그·기본 엔티티 제거
const strip = (s?: string) =>
  s
    ?.replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()

// 국기·로고·지도 같은 문서 대표 이미지는 도시 풍경이 아니므로 제외한다.
const badTitle = (title: string) => /flag|logo|coat[ _]of[ _]arms|emblem|seal|diagram|_map_|^map|map[ _]of/i.test(title)

// 카드/히어로에 쓸 수 있는 가로형 래스터 이미지만 통과 (SVG·세로 사진 제외)
const usable = (i?: Info) =>
  !!i?.thumburl &&
  !!i.descriptionurl &&
  !!i.mime?.startsWith('image/') &&
  i.mime !== 'image/svg+xml' &&
  (i.width ?? 0) >= 900 &&
  (i.height ?? 0) <= (i.width ?? 0) * 1.6

// Commons imageinfo → 앱 DTO
function toPhoto(i: Info): Photo {
  const meta = i.extmetadata ?? {}
  const credit = strip(meta.Artist?.value)
  const license = strip(meta.LicenseShortName?.value)
  return {
    url: i.thumburl!,
    page: i.descriptionurl!,
    ...(credit ? { credit } : {}),
    ...(license ? { license } : {}),
  }
}

// 공통 fetch (타임아웃 6초, 실패 시 null)
async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(6000) })
    return res.ok ? ((await res.json()) as T) : null
  } catch {
    return null
  }
}

/** 한국어 Wikipedia 문서의 대표 이미지 파일명 (없으면 null). */
async function wikiPageImage(name: string): Promise<string | null> {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    titles: name,
    prop: 'pageimages',
    piprop: 'name',
    redirects: '1',
  })
  const json = await getJson<{ query?: { pages?: Record<string, { pageimage?: string }> } }>(
    `https://ko.wikipedia.org/w/api.php?${q}`
  )
  const page = Object.values(json?.query?.pages ?? {})[0]
  return page?.pageimage ?? null
}

/** Commons 파일 1개의 URL·출처·라이선스. */
async function commonsPhoto(file: string): Promise<Photo | null> {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    titles: `File:${file}`,
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime|size',
    iiurlwidth: '1200',
  })
  const json = await getJson<{ query?: { pages?: Record<string, { title?: string; imageinfo?: Info[] }> } }>(
    `https://commons.wikimedia.org/w/api.php?${q}`
  )
  const page = Object.values(json?.query?.pages ?? {})[0]
  const info = page?.imageinfo?.[0]
  return info && usable(info) && !badTitle(page?.title ?? '') ? toPhoto(info) : null
}

/** 좌표 주변 Commons 사진 중 풍경 사진 1장 (도시 대표 이미지가 부적합할 때). */
async function commonsNearby(lat: number, lng: number): Promise<Photo | null> {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    generator: 'geosearch',
    ggscoord: `${lat}|${lng}`,
    ggsradius: '5000',
    ggslimit: '12',
    ggsnamespace: '6',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime|size',
    iiurlwidth: '1200',
  })
  const json = await getJson<{ query?: { pages?: Record<string, { title?: string; imageinfo?: Info[] }> } }>(
    `https://commons.wikimedia.org/w/api.php?${q}`
  )
  for (const page of Object.values(json?.query?.pages ?? {})) {
    if (badTitle(page.title ?? '')) continue
    const info = page.imageinfo?.[0]
    if (info && usable(info)) return toPhoto(info)
  }
  return null
}

/** 도시 이름·좌표로 사진을 찾는다. 없으면 null (화면은 SVG 표지로 폴백). */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const name = (url.searchParams.get('name') ?? '').trim()
  const lat = Number(url.searchParams.get('lat'))
  const lng = Number(url.searchParams.get('lng'))

  if (!name) return NextResponse.json({ photo: null })

  try {
    // 1순위: Wikipedia 문서 대표 이미지 (편집자가 고른 도시 풍경)
    const file = await wikiPageImage(name)
    const fromWiki = file ? await commonsPhoto(file) : null
    if (fromWiki) return respond(fromWiki)

    // 2순위: 좌표 주변 Commons 사진 (국기·로고만 있거나 대표 이미지가 없을 때)
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      const nearby = await commonsNearby(lat, lng)
      if (nearby) return respond(nearby)
    }
    return respond(null)
  } catch {
    return respond(null)
  }
}

// 사진은 자주 바뀌지 않으므로 7일 캐시 (외부 API 호출 절감)
function respond(photo: Photo | null) {
  return NextResponse.json(
    { photo },
    { headers: { 'Cache-Control': 'public, max-age=604800, s-maxage=604800, stale-while-revalidate=2592000' } }
  )
}
