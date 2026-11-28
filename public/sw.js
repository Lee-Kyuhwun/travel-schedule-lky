/*
 * PINLOG service worker — 설치 가능한 PWA와 Web Share Target을 위한 최소 구현.
 * 캐시하지 않고 네트워크로 그대로 전달한다. 앱 데이터 캐시 정책은 기존 계층(메모리·Supabase)이 담당한다.
 * GET만 처리하며, 인증 쿠키가 필요한 요청도 브라우저 기본 credentials(same-origin)를 유지한다.
 */
self.addEventListener('install', () => { self.skipWaiting() })
self.addEventListener('activate', event => { event.waitUntil(self.clients.claim()) })
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (url.origin !== self.location.origin) return
  event.respondWith(fetch(event.request))
})
