---
title: 낙관적 동기화와 인증
type: concept
updated: 2026-11-27
sources: [src/store.ts, src/lib/db.ts, src/proxy.ts, docs/adr-0001-nextjs-supabase.md, 9512b63]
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
- `src/proxy.ts`(Next 16 에서 middleware 의 새 이름)가 모든 요청에서 만료 토큰을 갱신하고 비로그인을 `/login` 으로 보낸다. 공개 경로: `/login`, `/auth`, `/api/v1/health`.
- 배포 시: Supabase Redirect URL 에 `https://<도메인>/auth/confirm` 추가, Google API 키 HTTP 리퍼러에 도메인 추가 (README 참고).
