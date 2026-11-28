/**
 * @file share/page.tsx — PWA Web Share Target 착륙 페이지
 *
 * 역할: Android·Chrome 공유 메뉴에서 넘어온 title/text/url 중 Google 지도 URL을 찾아
 *       sessionStorage에 저장한 뒤 앱 홈으로 보낸다. 로그인 전이면 proxy가 로그인으로 보내고,
 *       로그인 후 App이 저장된 URL을 이어서 연다.
 * 의존성: mapsLink.ts(URL 추출), lib/share.ts(로그인 전후 저장).
 * 데이터 흐름: 공유 → /share?text=... → saveShareUrl → / → (로그인) → App → LinkImport.
 * Java 대응: 인증 전 요청을 저장하는 컨트롤러. GET share_target이라 서비스워커 없이도 동작한다.
 * 학습 문법: 'use client', useEffect 1회, location.search, URLSearchParams, location.replace.
 */

'use client'

import { useEffect, useState } from 'react'
import { extractMapsUrl } from '../../lib/mapsLink'
import { saveShareUrl } from '../../lib/share'

export default function SharePage() {
  const [message, setMessage] = useState('공유한 링크를 확인하는 중…')

  useEffect(() => {
    const q = new URLSearchParams(location.search)
    // Android 공유는 url이 비고 text에 URL만 오는 경우가 많다. 한 필드에 제목과 URL이
    // 섞여 와도 찾을 수 있도록 셋을 합쳐서 Google 지도 URL만 꺼낸다.
    const raw = [q.get('url'), q.get('text'), q.get('title')].filter(Boolean).join(' ')
    const url = extractMapsUrl(raw)
    if (!url) {
      setMessage('Google 지도 링크를 찾지 못했어요. 지도 앱에서 장소를 연 뒤 공유해 주세요.')
      return
    }
    if (!saveShareUrl(url)) {
      setMessage('브라우저 저장소를 사용할 수 없어 링크를 이어갈 수 없어요. 앱에서 링크를 직접 붙여넣어 주세요.')
      return
    }
    location.replace('/')
  }, [])

  return (
    <main className="auth">
      <section className="form auth-card">
        <h1>PINLOG로 장소 공유</h1>
        <p className="hint" role="status">{message}</p>
        {message.startsWith('Google') || message.startsWith('브라우저') ? (
          <a className="btn primary big" href="/">앱 열기</a>
        ) : null}
      </section>
    </main>
  )
}
