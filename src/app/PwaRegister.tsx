/**
 * @file PwaRegister.tsx — 서비스워커 등록 (브라우저에서만)
 *
 * 역할: /sw.js 를 등록해 설치 가능한 PWA와 Web Share Target 조건을 갖춘다.
 * 의존성: navigator.serviceWorker.
 * 데이터 흐름: 레이아웃 마운트 → register('/sw.js') → 브라우저 설치/공유 대상.
 * Java 대응: 애플리케이션 시작 리스너. 실패해도 일반 링크 붙여넣기 기능은 그대로 동작한다.
 * 학습 문법: 'use client', useEffect, optional chaining, catch 무시.
 */

'use client'

import { useEffect } from 'react'

export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    // HTTPS(또는 localhost)에서만 등록된다. 실패해도 앱 기능에는 영향이 없다.
    navigator.serviceWorker.register('/sw.js').catch(() => { /* 미지원·개발 환경 */ })
  }, [])
  return null
}
