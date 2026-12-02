/*
 * PINLOG service worker — 오프라인 안전망.
 *
 * 정책:
 *  - same-origin GET 내비게이션만 다룬다. 실패하면 미리 캐시한 /offline.html 을 보여준다.
 *  - /offline.html 은 IndexedDB 의 마지막 저장본(사용자 소유 일정·메모·보관함·사올 것)을 읽는다.
 *  - Supabase·Google·OSM 타일 등 외부 요청은 건드리지 않는다(이용 정책 준수).
 *  - /api/*·/auth/*·/login 응답은 캐시하지 않는다.
 *  - 로그아웃 시 페이지가 clear 메시지를 보내면 오프라인 안전망 캐시도 지운다.
 */
const CACHE = 'pinlog-offline-v1'
const OFFLINE = '/offline.html'

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(OFFLINE)).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith('pinlog-') && key !== CACHE).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data?.type !== 'clear') return
  event.waitUntil(caches.delete(CACHE))
})

self.addEventListener('fetch', event => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return
  // 화면 이동만 오프라인 안전망으로 대체한다. 정적 자산은 브라우저 기본 동작에 맡긴다.
  if (req.mode !== 'navigate') return

  event.respondWith((async () => {
    try {
      return await fetch(req)
    } catch {
      const cached = await caches.match(OFFLINE, { ignoreVary: true })
      return cached ?? new Response('오프라인 상태예요. 연결된 뒤 다시 시도해 주세요.', {
        status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' },
      })
    }
  })())
})
