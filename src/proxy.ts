/**
 * @file proxy.ts — Next.js 16 의 프록시(예전 middleware). 모든 요청 앞에서 세션 갱신·API 접근 차단
 *
 * 역할: ① 만료된 Supabase 세션 토큰을 쿠키에 갱신 ② 보호 API를 차단하고 비로그인 페이지 접근을 임시 허용.
 * 의존성: `@supabase/ssr`(쿠키 기반 서버 클라이언트), `lib/supabase/env.ts`.
 * 데이터 흐름: 요청 → getUser() 로 토큰 검증(인증 서버 왕복) → 통과/리다이렉트 → 라우트/페이지.
 * Java 대응: Spring Security 의 OncePerRequestFilter + SecurityFilterChain. `config.matcher` 는 필터 제외 패턴이다.
 * 학습 문법: NextRequest/NextResponse, async 함수, 옵셔널 체이닝, `some`, 정규식 matcher.
 */

// Next.js 16 의 proxy (예전 middleware.ts). 모든 요청 앞에서 실행된다 (Spring 의 OncePerRequestFilter).
// 비로그인 페이지는 임시 허용하고 보호 API는 인증을 유지한다.
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { supabaseEnv } from './lib/supabase/env'

// 로그인 없이 열 수 있는 경로
const PUBLIC = [
  '/login', '/auth', '/api/v1/health', '/share', '/manifest.webmanifest', '/sw.js', '/icons',
  // 오프라인 안전망: 인터넷이 없을 때도 열려야 하므로 인증 리다이렉트에서 제외한다(읽기 전용 저장본).
  '/offline.html',
  // 디자인 QA fixture는 개발 서버에서만 공개한다. 운영 빌드에서는 page가 404를 반환한다.
  ...(process.env.NODE_ENV !== 'production' ? ['/design-fixture'] : []),
]

export async function proxy(request: NextRequest) {
  // 기본 응답: 요청을 그대로 다음 단계로 전달
  let response = NextResponse.next({ request })
  const path = request.nextUrl.pathname
  // 디자인 QA fixture는 개발 서버에서만 인증·DB 없이 열린다.
  // 운영 빌드에서는 page의 notFound()보다 먼저 404를 확정해 로그인으로 새지 않게 한다.
  if (path === '/design-fixture') {
    if (process.env.NODE_ENV === 'production') return new NextResponse(null, { status: 404 })
    return response
  }
  const { url, key } = supabaseEnv()
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      // 갱신된 토큰을 요청·응답 양쪽 쿠키에 반영
      setAll: list => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  // getUser(): 인증 서버에 토큰을 검증받는다. 쿠키 값만 믿는 getSession() 을 서버 판단에 쓰면 안 된다.
  // 인증 서버가 일시적으로 응답하지 않으면 보호 경로는 로그인으로 돌린다(fail-closed).
  let user: Awaited<ReturnType<typeof supabase.auth.getUser>>['data']['user'] = null
  try {
    const { data } = await supabase.auth.getUser()
    user = data.user
  } catch {
    user = null
  }

  const isPublic = PUBLIC.some(p => path === p || path.startsWith(p + '/'))
  // 보호 API는 기존 인증을 유지한다.
  if (!user && !isPublic && path.startsWith('/api/')) {
    const to = request.nextUrl.clone()
    to.pathname = '/login'
    to.search = ''
    return NextResponse.redirect(to)
  }
  // 기존 로그인 주소로 들어와도 게스트 홈을 연다. 계정·재설정 화면은 명시적 요청일 때 유지한다.
  if (path === '/login' && (user || (!request.nextUrl.searchParams.has('account') && !request.nextUrl.searchParams.has('reset') && !request.nextUrl.searchParams.has('error')))) {
    const to = request.nextUrl.clone()
    to.pathname = '/'
    to.search = ''
    return NextResponse.redirect(to)
  }
  return response
}

// 정적 파일은 건너뛴다 (필터 매핑의 exclude 패턴)
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'] }
