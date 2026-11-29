/**
 * @file layout.tsx — App Router 의 루트 레이아웃(모든 페이지 공통 껍데기)
 *
 * 역할: <html lang="ko">, 전역 CSS 로드, 메타데이터(title/themeColor) 정의.
 * 의존성: `../styles.css`(부수효과 import), next 의 Metadata/Viewport 타입.
 * 데이터 흐름: Next.js 가 이 컴포넌트로 모든 page.tsx 를 감싼다(children).
 * Java 대응: 공통 레이아웃 템플릿(fragment/decorator). 서버에서 렌더되는 Server Component 다.
 * 학습 문법: export const metadata(프레임워크가 읽는 설정), 구조 분해 props, children, JSX.
 */

// Next.js 메타데이터 타입 import (type = 타입 전용)
import type { Metadata, Viewport } from 'next'
// 전역 CSS 로드 (부수효과 import)
import '../styles.css'
import '../ui-system.css'
// 설치 가능한 PWA와 Web Share Target을 위한 서비스워커 등록
import { PwaRegister } from './PwaRegister'

// metadata: 페이지 <title> 등 메타정보 상수 (Next.js가 읽어 사용)
export const metadata: Metadata = {
  title: 'PINLOG · 여행 일정 짜기',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
}
// viewport: 브라우저 테마색 설정
import { DESIGN_PALETTE } from '../designPalette'

export const viewport: Viewport = { themeColor: DESIGN_PALETTE.bg }

// RootLayout: 모든 페이지를 감싸는 루트 레이아웃 컴포넌트 (React 컴포넌트 = 화면을 반환하는 함수, 템플릿 같은 역할)
export default function RootLayout({ children }: { children: React.ReactNode }) {
  // JSX(HTML 비슷한 문법) 반환: children = 현재 페이지가 들어갈 자리 (Thymeleaf layout fragment 비슷)
  return <html lang="ko"><body><PwaRegister /><div id="root">{children}</div></body></html>
}
