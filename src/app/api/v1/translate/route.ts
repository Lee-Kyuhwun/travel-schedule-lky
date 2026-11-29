/**
 * @file api/v1/translate/route.ts — 문장 번역 API(서버 전용)
 *
 * 역할: 1순위 Google gtx(키 없음) → 2순위 MyMemory(ja|ko).
 *       `persist:true`(ODbL OSM 이름 등 재사용 허용 원문)만 원문 SHA-256 해시로 Supabase 에 캐시한다.
 *       Google/Hot Pepper 원문은 약관상 DB 에 저장하지 않고 클라이언트 메모리 캐시만 쓴다.
 * 의존성: 외부 HTTP(fetch), `lib/supabase/server`(로그인 세션·RLS), `node:crypto`.
 * 데이터 흐름: POST {text,persist?} → 길이 검증(≤1200) → persist 면 translation_cache 조회 → 없으면 번역 → persist 면 upsert → {text}.
 * Java 대응: RestTemplate/WebClient 를 쓰는 @RestController + 번역 캐시 Repository.
 * 정책: 유료 번역 API 는 쓰지 않는다. 실패해도 화면이 깨지지 않도록 200 + 빈 문자열을 돌려준다.
 */

import { createHash } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createClient } from '../../../../lib/supabase/server'

// 구글 번역(gtx) 응답 형식: [[["번역문", "원문", ...], ...], null, "en", ...]
type Gtx = [Array<[string, string]>, unknown, string]

// gtx: 키 없이 쓰는 구글 번역 엔드포인트 (서버에서만 호출해 CORS·키 노출을 피한다)
const gtx = (text: string) =>
  `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ko&dt=t&q=${encodeURIComponent(text)}`

// 1순위: 구글 번역 (문장 품질이 좋다)
async function viaGoogle(text: string) {
  const res = await fetch(gtx(text), { headers: { 'User-Agent': 'Mozilla/5.0' }, cache: 'no-store' })
  if (!res.ok) throw new Error(`gtx ${res.status}`)
  const json = (await res.json()) as Gtx
  return (json[0] ?? []).map(seg => seg[0]).join('')
}

// 2순위: MyMemory 공개 API. 일본어 원문이므로 반드시 ja|ko 를 쓴다(기존 en|ko 는 오류).
// q 는 500바이트 제한이라 일본어 150자로 자른다. 원문 전체 캐시는 성공한 결과에만 저장한다.
async function viaMemory(text: string) {
  const q = text.slice(0, 150)
  const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=ja|ko`, { cache: 'no-store' })
  if (!res.ok) throw new Error(`mymemory ${res.status}`)
  const json = (await res.json()) as { responseData?: { translatedText?: string } }
  return json.responseData?.translatedText ?? ''
}

const sourceHash = (text: string) => createHash('sha256').update(`ja\0${text}`).digest('hex')

/** POST /api/v1/translate — 가게 설명을 한국어로 바꾼다. 한국어가 아니면 빈 문자열을 돌려준다. */
export async function POST(req: Request) {
  let text = ''
  let persist = false
  try {
    const body = (await req.json()) as { text?: unknown; persist?: unknown }
    if (typeof body.text === 'string') text = body.text
    persist = body.persist === true
  } catch {
    // 잘못된 본문은 아래에서 400 으로 처리
  }
  // 가게 설명은 몇 문장이라 이 길이면 충분하다 (남용 방지)
  if (!text.trim() || text.length > 1200) {
    return NextResponse.json({ text: '' }, { status: 400 })
  }

  const hash = sourceHash(text)
  let supabase: Awaited<ReturnType<typeof createClient>> | null = null
  let dbError = false
  if (persist) {
    try {
      supabase = await createClient()
      const { data } = await supabase
        .from('translation_cache')
        .select('target_text')
        .eq('source_hash', hash)
        .maybeSingle()
      const cached = typeof data?.target_text === 'string' ? data.target_text : ''
      if (cached) {
        return NextResponse.json({ text: cached }, {
          headers: { 'Cache-Control': 'private, max-age=86400', 'X-Translate-Cache': 'hit' },
        })
      }
    } catch {
      // 캐시 테이블이 아직 없거나 RLS 로 막혀도 번역 자체는 계속한다.
      dbError = true
    }
  }

  for (const [provider, run] of [['google', viaGoogle], ['mymemory', viaMemory]] as const) {
    try {
      const ko = await run(text)
      if (!/[가-힣]/.test(ko)) continue
      if (supabase) {
        try {
          await supabase.from('translation_cache').upsert({
            source_hash: hash,
            source_text: text,
            target_text: ko,
            provider,
            updated_at: new Date().toISOString(),
          }, { onConflict: 'source_hash' })
        } catch {
          // 캐시 저장 실패는 번역 결과를 막지 않는다.
          dbError = true
        }
      }
      return NextResponse.json({ text: ko }, {
        headers: {
          'Cache-Control': 'private, max-age=86400',
          'X-Translate-Cache': dbError ? 'db-error' : 'miss',
        },
      })
    } catch (e) {
      console.error('[translate]', (e as Error).message)
    }
  }
  return NextResponse.json({ text: '' }, {
    headers: { 'Cache-Control': 'private, max-age=60', 'X-Translate-Cache': dbError ? 'db-error' : 'miss' },
  })
}
