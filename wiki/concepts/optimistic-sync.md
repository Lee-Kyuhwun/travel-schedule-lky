---
title: 낙관적 동기화와 인증
type: concept
updated: 2026-11-27
sources: [src/store.ts, src/lib/db.ts, src/proxy.ts, src/app/login/page.tsx, src/app/auth/reset-password/page.tsx, docs/adr-0001-nextjs-supabase.md, 9512b63]
---

# 낙관적 동기화와 인증

## 상태 저장
- `src/store.ts` 의 `update()` 가 상태를 **즉시** 바꾼다(낙관적 업데이트). 0.4초 뒤 변경분만 `pushDiff`(`src/lib/db.ts`)로 저장한다.
- 저장이 실패하면 DB 를 다시 조회해 실제 상태로 되돌리고 오류를 알린다(롤백). 상태 표시: `loading | saved | saving | error`.
- Realtime 은 쓰지 않는다. 한 사용자가 여러 탭에서 동시에 편집하면 **마지막 저장이 이긴다**. 공동 편집이 필요해지면 도입한다.

## 예전 localStorage 이전
로그인 도입 전 키 `pinlog.v2` 를 첫 로그인 때 한 번만 읽어 계정으로 옮긴다(`...migrated` 표시로 중복 방지). id 가 `s-` 로 시작하는 장소는 삭제된 데모 데이터라 버린다.

## 입력 검증
가져오기는 `validateState`, 저장은 DB 의 CHECK/FK/UNIQUE 가 맡는다. Zod 는 같은 일을 하는 코드가 있어 넣지 않았다.

## 인증과 접근 차단
- Supabase Auth 이메일+비밀번호. 이메일 인증·OAuth 콜백은 `src/app/auth/confirm/route.ts`.
- 비밀번호 찾기: 로그인 화면의 `resetPasswordForEmail` 이 `redirectTo=/auth/reset-password` 로 메일을 보낸다. `@supabase/ssr` 의 브라우저 클라이언트는 PKCE flow라서 메일 링크의 `code` 를 자동 교환하고, 페이지는 복구 세션을 확인한 뒤 `updateUser({ password })` 로 새 비밀번호를 저장한다. 처리 후 세션을 지우고 `/login?reset=1` 로 보낸다.
- 재설정 링크는 요청한 브라우저의 PKCE verifier 쿠키가 필요하다. 다른 기기에서 열면 만료로 보일 수 있으므로 같은 브라우저에서 연다.
- `src/proxy.ts`는 세션을 갱신하고 페이지 비로그인 접근을 허용한다. 예전 `/login`은 홈으로 보내며 `/login?account=1`은 계정 로그인, `reset`·`error` 쿼리는 복구 안내에 사용한다. 개인 데이터 RLS와 보호 API 인증은 유지한다. 비로그인 데이터는 브라우저에만 저장한다.
- 배포 시: Supabase Redirect URL 에 `https://<도메인>/auth/confirm` 과 `https://<도메인>/auth/reset-password` 를 추가하고, Google API 키 HTTP 리퍼러에 도메인 추가 (README 참고).
