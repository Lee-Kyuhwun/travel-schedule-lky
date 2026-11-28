# PINLOG 아키텍처 — Java/Spring 개발자용

> 이 문서는 **이 저장소에 실제로 있는 코드**만 설명합니다. 사용하지 않는 기술(Redux, JPA, Jest, Tailwind, NextAuth 등)은 "사용하지 않음"으로 적었습니다.

## 1. 기술 스택 (실제 의존성)

| 구분 | 사용 기술 | Java/Spring 에서의 대응 |
|---|---|---|
| 프레임워크 | Next.js 16.4 (App Router, Turbopack) | Spring Boot + 템플릿 엔진 |
| UI | React 19 + TypeScript 7 | JSP/Thymeleaf + 타입 있는 DTO |
| 상태 | React `useState`/`useRef` + 커스텀 훅(`src/store.ts`) | `@Service` 가 들고 있는 애플리케이션 상태 (단, 요청 스코프가 아니라 브라우저 탭 스코프) |
| DB | Supabase Postgres + PostgREST | JPA 없이 HTTP 로 테이블을 조회/저장. 트랜잭션은 RPC(PL/pgSQL) |
| 인증 | Supabase Auth (이메일+비밀번호, 쿠키 세션) | Spring Security + 세션 쿠키 |
| 권한 | Postgres RLS 정책 | `@PreAuthorize` 대신 DB 가 최종 강제 |
| 지도 | Google Maps JavaScript API + Places API (New) | 외부 API 클라이언트 |
| 스타일 | `src/styles.css` 한 파일 + CSS 변수 | 단일 CSS + 디자인 토큰 |
| 테스트 | `node:test`(단위·RLS), Playwright(e2e) | JUnit + Testcontainers + Selenium |
| 린트 | **설정 없음**(`eslint` 의존성/스크립트 없음) | checkstyle 미적용 상태 |
| 배포 | Vercel(Git push) + Supabase Cloud | WAR 배포 + 관리형 DB |

## 2. 실행·검증 명령

```bash
npm install
cp .env.example .env.local        # NEXT_PUBLIC_* 4개
npm run db:start                  # 로컬 Supabase(Docker, storage-api 등 제외)
npx supabase migration up         # 마이그레이션 적용
npm run dev                       # http://localhost:3000

npm run check        # tsc --noEmit + 단위 테스트
npm test             # node --test (logic/flight/db)
npm run test:rls     # 실제 DB 에 사용자 A·B 를 만들어 RLS 검증
npm run test:e2e     # Playwright
npm run wiki:check   # 코드 변경 시 위키 로그가 따라왔는지 검사
```

## 3. 디렉터리 구조 (실제 파일)

```
src/
  app/                       # Next.js App Router (서버 영역)
    layout.tsx               루트 레이아웃(메타데이터, 전역 CSS)
    page.tsx                 "/" → ClientApp
    ClientApp.tsx            'use client' + dynamic(ssr:false) 로 SPA 로드
    login/page.tsx           로그인/회원가입/비밀번호 찾기 화면
    auth/confirm/route.ts    이메일 인증·OAuth 콜백
    auth/reset-password/page.tsx 비밀번호 재설정 링크 처리·새 비밀번호 입력
    api/v1/health/route.ts   DB ping 헬스체크
    api/v1/translate/route.ts 문장 번역(gtx → MyMemory)
    api/v1/place-image/route.ts Wikimedia Commons 장소 사진(Google 사진 없을 때)
    api/v1/city-image/route.ts Wikipedia/Commons 도시 대표 사진(홈 카드·히어로)
  proxy.ts                   세션 갱신 + 비로그인 차단 (옛 middleware)
  lib/
    db.ts                    Repository: 행 ↔ AppState, 변경분 저장
    database.types.ts        Supabase 생성 타입(자동 생성, 주석 없음)
    supabase/{env,client,server}.ts
  logic.ts                   순수 도메인 로직·모델
  store.ts                   전역 상태 + 낙관적 저장/롤백
  places.ts                  Google Places 제공자 + 런타임 캐시
  GoogleMap.tsx / MapView.tsx 지도 구현과 지도 props
  Editor.tsx / Sheet.tsx     여행 편집 화면 / 하단 입력 시트
  App.tsx                    해시 라우팅 + 내 여행 홈
  Explore.tsx / cities.ts    여행 탐색 홈·도시 상세 / 도시 카탈로그
  Vault.tsx                  보관함 지도 화면
  PlaceDetail.tsx            장소 상세 카드(사진 갤러리)
  placeName.tsx              장소명 한국어 표시
  photos.ts                  Google 사진 없을 때 Commons 사진 조회 훅
  translate.ts               번역 클라이언트 캐시·대기열
  flight.ts / image.ts / exportImage.ts / Cover.tsx / Hold.tsx
supabase/migrations/         스키마·RLS·RPC (init, shopping, stay_days)
tests/rls.test.ts            실제 DB RLS 통합 테스트
tests/e2e/flow.spec.ts       Playwright
wiki/                        프로젝트 지식 베이스(LLM 이 유지)
docs/                        이 문서들 + ERD + ADR
```

## 4. 실행 영역(서버 vs 브라우저)

```
[브라우저]                        [Vercel/Next 서버]                 [Supabase]
  앱 번들(App.tsx)                   proxy.ts (모든 요청)
     │  GET /  ─────────────────────▶  쿠키 세션 검증
     │  ◀──── HTML(껍데기) ───────────  layout + page(ClientApp)
     │
     │  hydrate → App 실행
     │  supabase-js ───────────────────────────────────────────▶ PostgREST ─▶ Postgres(RLS)
     │  Google Maps SDK ──▶ maps.googleapis.com
     │  POST /api/v1/translate ──────▶ route.ts ──▶ gtx/MyMemory
     │  GET /api/v1/health ──────────▶ route.ts ──▶ rpc('ping')
```

- **화면 데이터는 대부분 브라우저가 직접 Supabase 를 호출**합니다. 서버는 세션 확인과 소수의 API 만 담당합니다.
- 그래서 `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` 는 공개 키이고, 실제 데이터 경계는 **RLS** 입니다.
- Google Maps 키도 브라우저에 노출되므로 HTTP 리퍼러·API 제한이 필수입니다.

## 5. 레이어와 Java 대응

| 이 프로젝트 | 역할 | Java/Spring 대응 |
|---|---|---|
| `src/app/**/page.tsx`, `layout.tsx` | 라우트 진입점, 공통 껍데기 | `@Controller` + 뷰 리졸버, 레이아웃 템플릿 |
| `src/app/api/**/route.ts` | 서버 API | `@RestController` |
| `src/proxy.ts` | 인증 필터 | `OncePerRequestFilter`, `SecurityFilterChain` |
| `src/store.ts` | 상태 + 저장 오케스트레이션 | `@Service` + `@Transactional` 경계(실제 트랜잭션은 RPC) |
| `src/lib/db.ts` | DB 접근·매핑 | `@Repository` + DTO Mapper |
| `src/logic.ts` | 도메인 규칙 | 도메인 서비스의 정적 유틸, 엔티티 검증 |
| `src/places.ts` | 외부 API + 캐시 | `RestClient` + `@Cacheable` 성격의 인메모리 캐시 |
| `AppState`, `Trip`, `Stay` … | 데이터 모델 | DTO/record |

## 6. 데이터 모델 (마이그레이션 기준)

```
profiles(id=auth.users.id, display_name, last_trip_id)
trips(id, user_id, name, city, country, start_date, end_date)
  ├─ itinerary_items(id, trip_id, day_index, position, kind, place_id, alias, visit_time, stay_minutes, memo)
  ├─ flights(id, trip_id, position, flight_no, from_code, dep_date, dep_time, to_code, arr_date, arr_time)
  ├─ stays(id, trip_id, position, place_id, alias, check_in, check_out, day_indexes int[])
  ├─ checklist_items(id, trip_id, position, text, done)
  ├─ shopping_items(id, trip_id, position, text, done, qty, image)
  └─ expenses(id, trip_id, position, spent_on, title, amount, currency)
places(id, provider, provider_place_id)        # Google Place ID 만 저장
saved_places(id, user_id, place_id, alias, note, position)
collections(id, user_id, name, position)
collection_places(collection_id, saved_place_id)
```

RPC 3개: `ping()`, `save_trip(p jsonb)`, `save_library(p_vault, p_collections)`.

핵심 규칙:
- Google 콘텐츠(이름·주소·평점·좌표·사진)는 **저장하지 않는다**. Place ID 만 저장하고 열 때 다시 조회한다.
- 자식 행의 순서는 `position`, 일차는 `day_index`(0부터). `(trip_id, position)` 유니크 제약으로 순서 중복을 막는다.
- `save_trip` 은 한 여행의 자식 행을 **지우고 다시 넣는** 방식(한 트랜잭션)이라 부분 저장 상태가 남지 않는다.

## 7. 인증 흐름

1. `/login` 에서 `supabase.auth.signInWithPassword()` → 세션 쿠키 저장
2. `location.assign('/')` 로 전체 새로고침 → **proxy.ts** 가 `getUser()` 로 토큰 검증
3. 통과하면 `/` → `ClientApp` → `store` 가 `loadState()` 로 본인 데이터 조회
4. 저장 요청은 RLS(`user_id = auth.uid()`)가 최종 검사. `save_trip` 은 `security invoker` 라 호출자 권한으로 실행된다.

## 8. 저장 흐름(낙관적 업데이트)

```
사용자 조작 → update(draft => ...)        (structuredClone 으로 복사 후 수정)
   → setState → 화면 즉시 반영
   → 400ms 디바운스
   → pushDiff(synced, latest)
        ├─ 바뀐 여행: rpc('save_trip')
        ├─ 보관함/컬렉션: rpc('save_library')
        ├─ 삭제된 여행: delete trips (cascade)
        └─ profiles.last_trip_id 갱신
   → 성공: synced = latest / 실패: loadState() 로 되돌리고 오류 안내
```

이 구조 덕분에 네트워크가 느려도 UI 가 즉시 반응하고, 실패하면 서버 상태로 복구됩니다.

## 9. 렌더링 방식

- `/` 는 **정적 페이지(SSG)** 로 미리 만들어지고, 안에서 `ClientApp` 이 `ssr:false` 로 앱을 띄웁니다(CSR).
- `/api/v1/*` 와 `/auth/confirm` 은 요청마다 실행되는 **동적 Route Handler** 입니다.
- 즉 이 앱은 "Next.js 를 쓰지만 화면은 SPA" 구조입니다. 검색 노출이 중요한 마케팅 페이지에는 맞지 않지만, 로그인 후 지도 중심 도구에는 단순하고 빠릅니다.
- 지도 카메라 상태는 React 렌더 상태와 분리합니다. 보이는 영역은 `view.current`(useRef)에만 저장하고, 지도 객체는 마운트 시 1회만 만듭니다. 검색어·시트 같은 UI 상태가 바뀌어도 지도·마커를 다시 만들지 않으며(`GoogleMap` 은 `memo`), 카메라를 옮기는 것은 일정 탭/핀 변경(`fit`)과 명시적 이동 요청(`focus`)뿐입니다.

## 10. 이 프로젝트에 없는 것 (오해 방지)

- JPA/Hibernate, QueryDSL 없음 → PostgREST + SQL RPC
- Redux/Zustand/React Query 없음 → 커스텀 훅 + `useState`
- Tailwind/CSS-in-JS 없음 → 전역 CSS + 클래스
- Jest 없음 → `node:test`
- ESLint 설정 없음 → 타입 검사와 테스트로 대체
- 이미지 업로드 서버 없음 → 브라우저에서 640px JPEG data URL 로 축소해 DB text 컬럼에 저장

## 11. 적응형 레이아웃 (폴더블·태블릿)

편집 화면(`Editor`)은 화면 폭과 viewport segment 에 따라 같은 DOM 을 다른 그리드로 배치합니다. 기기명·User-Agent 로 분기하지 않습니다.

| 폭 | 레이아웃 | 내비게이션 |
|---|---|---|
| <600px | 단일 컬럼: 지도(34dvh) → 일정 목록, 바텀시트 | 하단 내비 |
| 600–839px | 목록 34% + 지도 66%, 시트는 목록 자리 | 왼쪽 레일 56px |
| 840–1199px | 목록 32% + 지도 68% | 레일 68px |
| ≥1200px | 목록 32% + 지도 63% (레일 72px) | 레일 72px |

- 장소 탐색 시트는 넓은 화면에서 목록 열을 대체하는 **사이드 패널**이 됩니다. 1440px 에서는 목록·시트·지도 3열 대신 시트+지도 2열을 써서 지도가 936px 를 차지합니다.
- `.map-expand` 버튼은 목록 열을 0px 로 만들어 지도를 전체 폭으로 확장합니다(`mapOnly`).
- `.editor` 그리드는 `100dvh` 와 `env(safe-area-inset-*)` 를 쓰고, 목록과 지도는 각각 독립 스크롤합니다.
- `horizontal-viewport-segments: 2` / `vertical-viewport-segments: 2` 가 지원되면 레일+목록과 지도를 힌지 양쪽에 맞춥니다. 미지원 브라우저는 위 미디어 쿼리만으로 동작합니다.
- 지도 컨테이너 크기 변경은 `GoogleMap` 의 `ResizeObserver` 가 rAF 로 합쳐 `resize` 이벤트만 보냅니다. 지도 객체·중심·줌은 유지되고 API 를 다시 호출하지 않습니다.
- 상태 보존: `display:none` 대신 0px 열+`visibility` 를 써서 검색어·스크롤·포커스를 유지합니다. 검증 값은 [wiki/concepts/adaptive-foldable-layout.md](../wiki/concepts/adaptive-foldable-layout.md) 에 있습니다.

측정 산출물: `portfolio/adaptive/{before,after}/`, `portfolio/adaptive/index.html`. 재현: `OUT=portfolio/adaptive/after node portfolio/adaptive.mjs`, `node portfolio/adaptive-check.mjs` (개발 서버 필요).
