/**
 * @file place-image/route.ts — Google 장소 사진 대신 Wikimedia Commons 사진 찾기
 *
 * 역할: 좌표 주변(250m)의 Commons 파일 중 장소 이름이 제목에 들어간 사진을 최대 3장 돌려준다.
 *      Google Maps Demo Key 는 사용자 사진을 제공하지 않으므로(표준 결제 키 필요) 대체 소스다.
 * 의존성: Wikimedia Commons API(무료, API 키 불필요).
 * 데이터 흐름: GET ?lat&lng&name&native → Commons geosearch+imageinfo → { photos: [...] } (1일 캐시).
 * Java 대응: @RestController 에서 외부 API(RestClient)를 호출해 DTO 로 변환하는 코드.
 * 학습 문법: Route Handler(GET), URLSearchParams, fetch + AbortSignal.timeout, 구조 분해, 정규식.
 */

// Next.js 응답 객체 (JSON + 상태 코드 + 헤더)
import { NextResponse } from 'next/server'

/** Commons 사진 1장. page 는 파일 설명 페이지(출처·라이선스 확인용). */
type CommonsPhoto = {
  url: string
  page: string
  credit?: string
  license?: string
}

// Wikimedia API 는 식별 가능한 User-Agent 를 권장한다(브라우저 기본값 대신 서버에서 지정).
const UA = 'PINLOG/0.1 (personal travel planner)'

// extmetadata 값은 HTML 을 포함할 수 있어 태그와 기본 엔티티를 제거한다.
const strip = (s?: string) =>
  s
    ?.replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()

/** 좌표·이름으로 Commons 사진을 찾는다. 실패해도 빈 배열(화면은 기본 일러스트). */
export async function GET(req: Request) {
  const url = new URL(req.url)
  const lat = Number(url.searchParams.get('lat'))
  const lng = Number(url.searchParams.get('lng'))
  const name = (url.searchParams.get('name') ?? '').trim()
  const native = (url.searchParams.get('native') ?? '').trim()

  // 좌표가 없거나 이름이 비면 조회하지 않는다
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !name) {
    return NextResponse.json({ photos: [] })
  }

  // Commons geosearch: 좌표 주변 파일( namespace 6 = File )을 가져오고 썸네일 URL·메타데이터를 요청
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'geosearch',
    ggscoord: `${lat}|${lng}`,
    ggsradius: '250',
    ggslimit: '20',
    ggsnamespace: '6',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '800',
  })

  try {
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, {
      headers: { 'User-Agent': UA },
      // 5초 넘으면 포기하고 기본 일러스트를 쓴다
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return NextResponse.json({ photos: [] })

    // 응답 구조: query.pages{ pageId: { title, imageinfo:[{ thumburl, descriptionurl, extmetadata }] } }
    const json = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            title?: string
            imageinfo?: {
              thumburl?: string
              descriptionurl?: string
              extmetadata?: Record<string, { value?: string }>
            }[]
          }
        >
      }
    }

    // 이름 토큰: "가니도라쿠 도톤보리 본점" + 현지어 "かに道楽 道頓堀本店" → [가니도라쿠, 도톤보리, ...]
    // 제목에 이 토큰이 들어간 사진만 쓴다. (주변의 무관한 풍경 사진을 장소 사진으로 오해하지 않게)
    const tokens = `${name} ${native}`
      .toLowerCase()
      .normalize('NFKC')
      .split(/[\s,()[\]\-·・/]+/)
      .filter(t => t.length >= 2)

    const photos: CommonsPhoto[] = []
    for (const page of Object.values(json.query?.pages ?? {})) {
      const info = page.imageinfo?.[0]
      const photoUrl = info?.thumburl
      const pageUrl = info?.descriptionurl
      if (!photoUrl || !pageUrl) continue

      const title = (page.title ?? '').replace(/^File:/, '').toLowerCase().normalize('NFKC')
      if (!tokens.some(t => title.includes(t))) continue

      const meta = info?.extmetadata ?? {}
      const credit = strip(meta.Artist?.value)
      const license = strip(meta.LicenseShortName?.value)
      photos.push({
        url: photoUrl,
        page: pageUrl,
        ...(credit ? { credit } : {}),
        ...(license ? { license } : {}),
      })
      // 갤러리는 최대 3장이면 충분하다
      if (photos.length >= 3) break
    }

    return NextResponse.json(
      { photos },
      // 같은 장소를 다시 열 때 외부 API 를 반복 호출하지 않도록 캐시한다
      { headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800' } }
    )
  } catch {
    // 네트워크·타임아웃·JSON 오류 모두 빈 배열로 처리 (사진은 부가 정보)
    return NextResponse.json({ photos: [] })
  }
}
