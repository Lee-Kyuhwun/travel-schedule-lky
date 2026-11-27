/**
 * @file page.tsx — "/" 경로의 페이지(라우트 진입점)
 *
 * 역할: 클라이언트 앱 컴포넌트(ClientApp)를 렌더한다.
 * 의존성: `./ClientApp`(내부에서 'use client' + dynamic ssr:false 로 SPA 를 로드).
 * 데이터 흐름: 요청 "/" → layout → page → ClientApp → App(브라우저) → store 가 Supabase 조회.
 * Java 대응: @GetMapping("/") 컨트롤러가 뷰 이름을 반환하는 것과 같은 "라우트 → 뷰" 연결.
 * 학습 문법: 파일 기반 라우팅, default export 컴포넌트, Server Component(지시어 없음).
 */

// 클라이언트 전용 앱 컴포넌트 import
import ClientApp from './ClientApp'

// Page: "/" 경로에 대응하는 페이지 컴포넌트 (@GetMapping("/") 컨트롤러 비슷), ClientApp을 렌더
export default function Page() { return <ClientApp /> }
