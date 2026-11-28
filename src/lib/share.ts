/**
 * @file share.ts — 모바일 공유로 받은 URL을 로그인 전후에 이어 주는 저장소
 *
 * 역할: /share 페이지가 받은 링크를 sessionStorage(없으면 localStorage)에 잠깐 두고,
 *       로그인 후 앱이 한 번만 꺼내 쓴다.
 * 의존성: 브라우저 Storage. 서버에서는 호출하지 않는다.
 * 데이터 흐름: Web Share Target → /share → saveShareUrl → 로그인 → App takeShareUrl → LinkImport.
 * Java 대응: 로그인 전 요청을 세션에 담아 두는 SavedRequest 와 비슷하다.
 * 학습 문법: try/catch 로 storage 접근 실패를 무시, 옵셔널 체이닝, 모듈 상수.
 */

export const SHARE_KEY = 'pinlog.share.url'

/** 공유 링크를 저장한다. 시크릿 모드 등 저장소가 막히면 조용히 넘어간다. */
export function saveShareUrl(url: string): boolean {
  try { sessionStorage.setItem(SHARE_KEY, url); return true } catch { /* 다음 저장소 시도 */ }
  try { localStorage.setItem(SHARE_KEY, url); return true } catch { return false }
}

/** 저장된 공유 링크를 한 번 꺼내고 지운다. 로그인 전에 저장된 값도 같은 탭이면 남아 있다. */
export function takeShareUrl(): string | undefined {
  let url: string | null = null
  try {
    url = sessionStorage.getItem(SHARE_KEY)
    sessionStorage.removeItem(SHARE_KEY)
  } catch { /* 무시 */ }
  if (!url) {
    try {
      url = localStorage.getItem(SHARE_KEY)
      localStorage.removeItem(SHARE_KEY)
    } catch { /* 무시 */ }
  }
  return url ?? undefined
}
