/**
 * @file ClientApp.tsx — 브라우저에서만 앱을 렌더하는 얇은 클라이언트 래퍼
 *
 * 역할: localStorage/window 를 쓰는 SPA 라서 ssr:false 로 동적 import 한다(하이드레이션 불일치 방지).
 * 의존성: next/dynamic, `../App`.
 * 데이터 흐름: 서버는 껍데기만 보내고, 브라우저가 App 번들을 받아 실행 → store 가 세션/DB 조회.
 * Java 대응: CSR 진입점(index.html + main.js). Spring 의 뷰 렌더링과 달리 첫 화면 데이터는 브라우저가 가져온다.
 * 학습 문법: 'use client' 지시어, dynamic import, ssr:false 옵션, default export.
 */

'use client'
// localStorage / window 를 쓰는 기존 SPA 라서 SSR 을 끄고 브라우저에서만 렌더 (하이드레이션 불일치 방지).
// dynamic: 지연 로딩 도구 (필요할 때 import, Lazy 빈 비슷)
import dynamic from 'next/dynamic'

// App을 동적 import, ssr:false = 서버 렌더링 끔
// 앱 코드를 받는 동안 빈 화면 대신 App 의 첫 조회 안내와 같은 문구를 보여 준다.
const App = dynamic(() => import('../App'), { ssr: false, loading: () => <p className="empty boot" role="status">여행을 불러오는 중…</p> })
// ClientApp: App을 감싸는 클라이언트 컴포넌트 (위 "use client" 지시어로 브라우저 실행 표시)
export default function ClientApp() { return <App /> }
