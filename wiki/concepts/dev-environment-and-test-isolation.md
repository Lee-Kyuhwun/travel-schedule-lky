---
title: 개발 환경·HMR·운영 DB 단일화와 테스트 격리
type: concept
updated: 2026-11-30
sources: [next.config.ts, package.json, playwright.config.ts, scripts/assert-test-db.mjs, src/app/login/page.tsx, README.md, docs/supabase-remote-apply.md]
---

# 개발 환경·HMR·운영 DB 단일화와 테스트 격리

> **한 줄 결론:** HMR 오류는 프록시가 아니라 **Next.js 16 dev의 오리진 차단**(`allowedDevOrigins` 미설정)이었다.
> 로컬·Preview·Production은 **같은 운영 Supabase**를 쓰고, 데이터를 쓰는 테스트는
> `scripts/assert-test-db.mjs`가 운영 host에서 **실행을 차단**한다.

## 1. HMR WebSocket 오류의 원인

증상: 브라우저 콘솔에 `WebSocket connection to 'ws://127.0.0.1:3010/_next/hmr' failed`.

확인한 사실:

- `lsof -iTCP:3010` → 리스너는 `node 40616 next-server` 하나. 포트 중복·좀비 프로세스 없음.
- dev 서버 stderr:
  `To allow this host in development, add it to "allowedDevOrigins" in next.config.js`
- `curl`로 Upgrade 요청: `Origin: http://127.0.0.1:3010` → **403** (허용 전), 수정 후 **101**.
- `next.config.ts`에 `allowedDevOrigins: ['127.0.0.1', 'localhost', '192.168.50.80']` 추가 → 콘솔에 `[HMR] connected`, Turbopack 메시지 `isrManifest`/`turbopack-connected`/`built` 수신.
- 실제 반영 검증: `page.tsx`의 제목을 임시로 `로그인 HMR확인`으로 바꾸자 dev 로그 `✓ Compiled in 9ms`, 열려 있던 탭이 **새로고침 없이** 새 텍스트로 갱신. 원복 후 다시 원래 텍스트로 돌아옴.

`ERR_INVALID_HTTP_RESPONSE`/`ERR_CONNECTION_REFUSED`가 섞여 보인 것은 서버 재시작 중의 일시적 현상이며, 최종 상태는 연결됨이다.

### 파생 문제: 비밀번호가 URL에 남는 GET 제출

HMR이 끊긴 탭에서는 React 하이드레이션이 실패해 `<form onSubmit>`이 붙지 않는다. 그러면 폼 기본값인
**GET**으로 제출되어 `?email=...&password=...`가 URL·dev 로그·브라우저 기록에 남는다(실제 로그에서 확인).
`<form method="post" action="/login">`으로 바꿔 JS가 없을 때도 쿼리로 새지 않게 했다.
해당 URL이 기록에 남아 있다면 비밀번호를 변경하고 방문 기록을 지운다.

## 2. 포트·실행 명령 일원화

- `package.json`의 `dev` = `next dev -p 3010` (기존 `next dev`는 3000이었다).
- `playwright.config.ts` 기본 baseURL = `http://127.0.0.1:3010`.
- 이전에 쓰던 주소가 `localhost:3000`/`127.0.0.1:3011`로 섞여 있던 것이 혼란의 원인이었다.

## 3. DB 구성

| 환경 | DB | 근거 |
| --- | --- | --- |
| 로컬 dev | 운영 프로젝트 `fpaipezxxykjxbzkptpb.supabase.co` | `.env.local` (host만 확인, 값 비노출) |
| Vercel Preview / Production | 같은 운영 프로젝트 | 대시보드 환경변수(값은 저장소에 없음) |
| RLS/E2E 테스트 | 로컬 Supabase(54321) | `supabase status -o env` 주입 |

- 키-프로젝트 일치 확인: `GET /auth/v1/health` + `apikey` → **200**. (`/rest/v1/trips` 401 `42501`은 GRANT 문제로 별개)
- `SUPABASE_SERVICE_ROLE_KEY`는 `src/`에 없고 수집·큐레이션 스크립트에서만 읽는다.

## 4. 테스트 격리 안전장치

`scripts/assert-test-db.mjs`가 `.env.local`(또는 `TEST_ENV_FILE`)과 `process.env`의 URL host를 보고:

- `localhost`/`127.0.0.1`/`::1` 또는 포트 `54321`/`54322` → 통과
- 그 외 → **exit 1** + 로컬 DB 실행 안내
- `ALLOW_PRODUCTION_TESTS=1`을 명시할 때만 경고 후 통과

`test:rls`·`test:e2e` 앞에 연결되어 있어 운영 DB에 사용자 생성·여행 저장·삭제가 자동 실행되지 않는다.
`test:rls:local`은 종전처럼 로컬 키를 주입한다.

## 5. 검증 결과 (2026-11-30)

- WebSocket Upgrade: 수정 전 403 → 수정 후 **101**, 콘솔 `[HMR] connected`
- HMR 반영: 임시 텍스트 변경 → `✓ Compiled in 9ms` → 새로고침 없이 DOM 갱신 → 원복 확인
- `node scripts/assert-test-db.mjs` → 운영 host에서 **exit 1(차단)**
- `GET /auth/v1/health` → **200** (URL·키 동일 프로젝트)
- `npm run test:rls:local` → **14/14**
- `npm run check` → 디자인 11, ecc 9, tsc 0, unit 202
- `npm run build` → 성공

## 6. 미해결·외부 설정 필요

- **운영 DB 스키마 반영**: 원격 REST가 여전히 `42501`/`PGRST205`이므로 `awards`·`discovery_*` 등 일부 테이블이 없다. `docs/supabase-remote-apply.md`의 순서로 **승인 후** 적용해야 로그인 후 화면이 실제 데이터를 읽는다.
- **Supabase Auth Redirect URLs**: `http://127.0.0.1:3010`, `http://localhost:3010`(+`/auth/confirm`, `/auth/reset-password`)와 운영 도메인 등록은 대시보드에서만 가능하다. 이 저장소에서는 변경·확인하지 못했다.
- **Vercel 환경변수**: Preview/Production에 같은 URL·publishable key가 있는지는 대시보드 접근이 필요해 미확인.
- HMR 검증은 로컬 Chromium Preview에서만 했다. 실기기·Safari는 미검증.
