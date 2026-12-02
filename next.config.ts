// Next.js 설정 타입 import
import type { NextConfig } from 'next'

// Next.js 16: next dev 는 기본이 Turbopack. 별도 설정 없음.
// allowedDevOrigins: dev 서버가 자기 오리진(localhost)과 다른 호스트로 들어오는 요청을 막는다.
//   브라우저 Preview 가 http://127.0.0.1:3010 으로 열리면 HMR WebSocket Upgrade 가 거부되어
//   "ws://127.0.0.1:3010/_next/hmr failed" 가 반복된다. 개발에서 쓰는 호스트만 허용한다.
//   운영 빌드에는 영향이 없다(dev 전용 옵션).
// reactStrictMode: 개발 중 이중 렌더링으로 문제 조기 발견
// devIndicators: 개발 모드의 'N' 배지가 모바일 하단 내비게이션 버튼을 가려서 끈다 (운영 빌드에는 원래 없음)
const nextConfig: NextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  allowedDevOrigins: ['127.0.0.1', 'localhost', '192.168.50.80'],
}
// 기본 export = 설정 파일의 public 반환값
export default nextConfig
