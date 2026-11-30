/**
 * @file design-fixture/page.tsx — 개발 전용 디자인 QA 진입점
 *
 * 역할: Playwright가 실제 AppState fixture를 주입해 로그인·DB 없이 주요 화면을
 *       같은 컴포넌트와 같은 데이터 경로로 렌더하게 한다. 운영 빌드에서는 404다.
 * 의존성: `../ClientApp`, Next.js `notFound`.
 * 데이터 흐름: 테스트 addInitScript → window.__PINLOG_DESIGN_FIXTURE__ → useStore.
 */
import { notFound } from 'next/navigation'
import ClientApp from '../ClientApp'

export default function DesignFixturePage() {
  // NODE_ENV는 빌드 시 치환된다. 운영 번들에서는 이 분기가 남아 있어도 항상 404다.
  // proxy도 운영에서 같은 경로를 404로 끝내 로그인 화면으로 새지 않게 한다.
  if (process.env.NODE_ENV === 'production') notFound()
  return <ClientApp />
}
