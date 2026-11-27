/**
 * @file server.ts — 서버(Route Handler/Server Component)용 Supabase 클라이언트
 *
 * 역할: 요청 쿠키의 세션으로 동작하는 클라이언트를 요청마다 새로 만든다. 사용자 권한(RLS)이 그대로 적용된다.
 * 의존성: `next/headers` 의 cookies(), `@supabase/ssr`.
 * 데이터 흐름: 요청 → cookies() → createServerClient → 인증/DB 호출. 토큰 갱신은 proxy.ts 가 담당.
 * Java 대응: 요청 스코프 빈(@RequestScope) + HttpServletRequest 쿠키 접근.
 * 학습 문법: async 함수의 Promise 반환, try/catch 로 무시 가능한 예외 구분, 구조 분해.
 */

// 서버(Route Handler / Server Component)용 Supabase 클라이언트. 요청마다 새로 만든다 (요청 스코프 빈).
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '../database.types'
import { supabaseEnv } from './env'

/** 요청 쿠키의 세션으로 동작하는 클라이언트. 사용자의 권한(RLS)이 그대로 적용된다. */
export async function createClient() {
  // Next.js 16: cookies() 는 Promise 를 돌려준다
  const store = await cookies()
  const { url, key } = supabaseEnv()
  return createServerClient<Database>(url, key, {
    cookies: {
      // 요청에 실려 온 세션 쿠키 읽기
      getAll: () => store.getAll(),
      // 토큰이 갱신되면 응답 쿠키에 다시 쓴다
      setAll: list => {
        try {
          list.forEach(({ name, value, options }) => store.set(name, value, options))
        } catch {
          // Server Component 에서는 쿠키를 쓸 수 없다. 세션 갱신은 proxy.ts 가 처리하므로 무시해도 안전하다.
        }
      },
    },
  })
}
