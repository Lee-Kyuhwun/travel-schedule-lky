/**
 * @file api/v1/instagram-embed/route.ts — 고른 Instagram 게시물의 공식 oEmbed 조각을 가져온다 (서버 전용)
 *
 * 역할: 브라우저가 graph.facebook.com 을 직접 부르지 않도록(CORS·버전 변경) 서버가 한 번 대신 부른다.
 * 안전: discovery_evidence(platform=instagram)에 같은 URL 이 있을 때만 처리한다(큐 스크립트가 검증해 넣은 것).
 *       임의 URL 을 대신 호출하는 프록시가 아니다. 주소 형식은 저장 시점과 같은 canonicalInstagramUrl 로 맞춘다.
 * 저장: oEmbed 내용은 화면 표시용으로만 쓸 수 있어 DB·캐시에 저장하지 않는다(Cache-Control: no-store).
 * 인증: 로그인 사용자만. 비용: 외부 호출 1회(토큰 없는 oEmbed, 호출 한도는 Meta 문서 기준이며 미확인 부분 있음).
 */
import { NextResponse } from 'next/server'
import { createClient } from '../../../../lib/supabase/server'
import { canonicalInstagramUrl } from '../../../../instagram'

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('url') ?? ''
  const url = canonicalInstagramUrl(raw)
  if (!url) return reply({ error: 'bad_request', message: '게시물 주소를 확인해 주세요.' }, 400)

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return reply({ error: 'unauthorized' }, 401)
  const known = await supabase.from('discovery_evidence').select('id', { head: true, count: 'exact' })
    .eq('platform', 'instagram').eq('source_url', url)
  if (known.error || !known.count) return reply({ error: 'bad_request', message: '등록된 게시물이 아니에요.' }, 400)

  const endpoint = new URL('https://graph.facebook.com/v25.0/instagram_oembed')
  endpoint.searchParams.set('url', url)
  endpoint.searchParams.set('omitscript', 'true')
  endpoint.searchParams.set('maxwidth', '480')
  try {
    const res = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return reply({ error: 'upstream', message: 'Instagram에서 게시물을 불러오지 못했어요.' }, 502)
    const data = await res.json() as { html?: unknown }
    // 공식 임베드 조각(blockquote)만 받는다. 다른 모양이면 버린다.
    if (typeof data.html !== 'string' || !data.html.trimStart().startsWith('<blockquote class="instagram-media"')) {
      return reply({ error: 'upstream', message: '게시물을 임베드할 수 없어요.' }, 502)
    }
    return reply({ html: data.html })
  } catch {
    return reply({ error: 'upstream', message: 'Instagram에서 게시물을 불러오지 못했어요.' }, 502)
  }
}
