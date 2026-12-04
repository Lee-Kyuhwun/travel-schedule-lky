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
npm test             # node --test (logic/optimizer/flight/db/usage/cache)
npm run bench:optimizer # 4/5/10/20/30/50/100곳 일정 최적화 재현 벤치마크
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
  optimizer.ts               하루 동선 최적화 엔진(순수 재배치, 정확/휴리스틱)
  optimizer.legacy.ts        비교용 과거 엔진(앱 import 금지, 벤치마크만)
  optimizerFixtures.ts       오사카·교토·나라 44개 장소·9개 시나리오·seed
  OptimizeDialog.tsx         동선 최적화 모달(3모드·고정·숙소 경계 미리보기)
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
scripts/bench-optimizer.mjs  동선 최적화 정확성·성능 벤치마크(API 0, JSON/CSV/HTML)
benchmarks/optimizer/      벤치마크 산출물(bench.json/csv/html)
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
| `src/optimizer.ts` | 하루 동선 최적화 도메인 서비스 | `@Service` 없이 DTO를 받아 결과를 반환하는 순수 서비스 |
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
- AI 모델·실제 경로 API 없음 → 동선 최적화는 Haversine 직선거리와 규칙 기반 비용 함수로 계산하며, 화면에 `추정`을 표시

## 11. 적응형 레이아웃 (폴더블·태블릿)

편집 화면(`Editor`)은 화면 폭과 viewport segment 에 따라 같은 DOM 을 다른 그리드로 배치합니다. 기기명·User-Agent 로 분기하지 않습니다.

| 폭 | 레이아웃 | 내비게이션 |
|---|---|---|
| <600px | 단일 컬럼: 지도(34dvh) → 일정 목록, 바텀시트 | 하단 내비 |
| 600–839px | 목록 220–276px + 지도 324–451px (레일 제외 40/60–37/63), 시트는 목록 열에 겹침 | 왼쪽 레일 56px |
| 840–1199px | 목록 281–343px + 지도 491–613px (레일 제외 36/64) | 레일 68px |
| ≥1200px | 목록 최대 480px + 지도 888px (레일 제외 35/65) | 레일 72px |

- **장소 탐색**은 600px 이상에서 `.show-pane-search`가 되면 지도 위 검색·카테고리를 결과 시트 안으로 옮깁니다. `SearchControls.tsx`의 같은 폼·칩이 `q`/`cat` 상태를 공유합니다. 600–999px는 카테고리 `<select>`, ≥1000px는 칩입니다.
- 시트는 목록과 **같은 열에 겹치는 사이드 패널**이고 지도 열을 줄이지 않습니다. 840px 시트 280 + 지도 492, 1440px 시트 432 + 지도 936.
- **보관함**(`Vault.tsx`)은 840px부터 왼쪽 필터·목록 / 오른쪽 지도 2단이고 왼쪽 목록만 스크롤합니다. 840px 측정 300 + 496.
- `.map-expand` 버튼은 목록 열을 0px 로 만들어 지도를 전체 폭으로 확장합니다(`mapOnly`). 이때 숨겨진 검색 패널 대신 지도 위 검색이 다시 나타납니다.
- 600–1199px에서는 좁은 목록에서 잘리던 바로가기를 숨기고 레일의 `여행 도구`로 모읍니다. ≥1200px는 바로가기를 줄바꿈합니다.
- `.editor` 그리드는 `100dvh` 와 `env(safe-area-inset-*)` 를 쓰고, 목록과 지도는 각각 독립 스크롤합니다.
- `horizontal-viewport-segments: 2` / `vertical-viewport-segments: 2` 가 지원되면 레일+목록과 지도를 힌지 양쪽에 맞춥니다. 미지원 브라우저는 위 미디어 쿼리만으로 동작합니다.
- 지도 컨테이너 크기 변경은 `GoogleMap` 의 `ResizeObserver` 가 rAF 로 합쳐 `resize` 이벤트만 보냅니다. 지도 객체·중심·줌은 유지되고 API 를 다시 호출하지 않습니다.
- 상태 보존: 시트·목록은 DOM 에 남고, `mapOnly`만 `visibility`+0px 열을 씁니다. 검색어·카테고리·스크롤·포커스가 유지됩니다. 검증 값(React 커밋 0, API 0, CLS 0, 34.6–40.4ms)은 [wiki/concepts/adaptive-foldable-layout.md](../wiki/concepts/adaptive-foldable-layout.md) 에 있습니다.

측정 산출물: `wiki/artifacts/adaptive/`의 `metrics.json`·`check.json`·갤러리. 전체 해상도 캡처와 재측정 스크립트는 저장소 밖에서 로컬 보관한다.

## 12. 동선 최적화 (순수 순서 재배치)

일차별로 사용자가 이미 넣은 장소의 **순서만** 바꾼다. 체류·대기·식사·휴식·하루 시작/종료·
영업시간·체크인/아웃은 계산하지 않는다. UI는 `Editor`의 일차 헤더 `동선 최적화`에서 열고,
모달은 `src/OptimizeDialog.tsx`, 계산은 `src/optimizer.ts`가 맡는다.

```
OptimizeDialog (3모드 / 이동수단 / 숙소 출발·복귀 / 장소 고정)
        ↓ OptimizeInput (items, coord, info, leg?, startLeg?, endLeg?, settings)
optimizer.ts
  ├─ 고정 없는 2~8곳: Brute Force / 9~14곳: Held-Karp (정확)
  ├─ 고정 있는 2~10곳: 고정 슬롯을 유지한 Brute Force (정확)
  ├─ 그 외: 원래 순서 + 여러 시작점 NN + 2-opt/relocate/swap + SA (근사)
  ├─ O(n²) 방향성 거리 행렬, 누락(null)은 0으로 대체하지 않음
  └─ order / steps / before / after / improvement / warnings / matrixStats
        ↓ onApply (사용자 확인 후)
Editor: trip.days[d] 교체 → 기존 0.4초 저장 → 한 번 되돌리기
```

- **목적**: `distance`=총 거리, `time`=총 시간, `recommended`=0.7×시간+0.3×(거리/250)의 혼합값.
  음식점/술집 연속 카테고리는 추천 모드에서 **이동 비용이 같을 때만** 1의 하위 패널티를 준다.
- **고정/경계**: 고정 item은 원래 슬롯에 남는다. `route:'open'`은 마지막 장소에서 끝나고,
  `route:'roundTrip'`은 `start`로 돌아온다. `end`가 있으면 마지막 장소 뒤 구간을 합계에 넣는다.
- **순수 함수 경계**: `optimizer.ts`는 React·Supabase·Google API를 import하지 않는다.
  `node --test`로 9! 독립 전수 탐색, 비대칭 행렬, 누락, 고정, 50·100곳을 검증한다.
- **정확/근사**: n≤10의 정확해는 고정 출발/도착이 없는 조건에서만 비교한다. n>10은
  `exact:false`와 경고로 근사임을 드러내며 “최적”이라고 부르지 않는다.
- **거리**: 실제 경로 API 없이 Haversine × 이동수단 우회·속도·대기로 추정한다. 호출자가
  `leg`를 넘기면 고정/실제 행렬을 쓰며, `null` 구간은 실행 불가로 처리한다. 화면에 추정/제공을 표시한다.
- **복잡도**: 행렬 O(n²), 평가 O(n), 전수 O(n!·n), Held-Karp O(n²2ⁿ), 휴리스틱 예산
  60,000/20,000/9,000. 벤치마크 100곳 P95 약 40ms(Node 22 arm64).
- **UI**: 3모드, 이동수단, 숙소 출발·복귀, 장소 고정만 노출한다. 모바일 ≤760px 전체 화면
  1열, 840px 이상 2열, 세로 힌지는 위·아래로 쌓는다. 적용 전 원본 불변.
- **DB 변경 없음**: 기존 장소 좌표·API 호출 제한·캐시를 그대로 쓴다. 경로 데이터 캐시는
  실제 provider와 약관 확인 전까지 추가하지 않는다.

자세한 알고리즘 비교·비용식·정확도 표·한계는 [wiki/concepts/itinerary-optimization.md](../wiki/concepts/itinerary-optimization.md)에 있다. 재현: `npm run bench:optimizer`.

## 13. 개발 규칙 (Ponytail Full)

Ponytail **v5.3.3**(upstream `96608e07`, MIT) 원문을 `docs/ponytail/upstream/`에 그대로 두고,
`AGENTS.md`·`CLAUDE.md`·`FREEBUFF.md`가 원문 `AGENTS.md`와 필요한 `skills/*/SKILL.md`를 읽도록 지시한다.
Freebuff/Codebuff는 slash-command host가 아니므로 `/ponytail-*` 명령 대신 원문 절차를 직접 수행한다.

- 적용·업데이트: `docs/ponytail/UPSTREAM.md`
- 진단 결과·Before/After·측정 근거: `wiki/concepts/ponytail-development-rules.md`
- 원칙: 새 코드 전 필요성 → 기존 재사용 → 언어/프레임워크 기본 기능 → 설치된 라이브러리 → 더 단순한 구현 순으로 검토한다.
- 보안, 데이터·DB 스키마 호환성, 기존 기능, 접근성, Java 학습용 주석은 단순화 대상이 아니다.
- 린트는 여전히 설정하지 않았다. TypeScript 7.0에는 `typescript-eslint`가 요구하는 컴파일러 API가 없어
  `eslint-config-next`가 시작 시 실패한다. 도입하려면 TS 6 사이드카 구성을 별도로 결정해야 한다.

## 14. UI/UX Phase 0 기준선과 지도 실패 복구 (2026-12-03)

> 이 절은 UI/UX 감사 보고서의 Phase 0(저장소·디자인 시스템 기준선)과 Phase 1(지도 실패 UX)에서
> 실제 코드로 확인한 내용만 기록한다. 구현 원인을 확인하기 전에 단정하지 않는다.

### 14.1 확인한 구조

| 영역 | 실제 구조 | 근거 파일 |
|---|---|---|
| 화면 진입 | Next.js `/`는 정적 껍데기, 내부 화면은 `ClientApp` CSR | `src/app/page.tsx`, `src/app/ClientApp.tsx` |
| 내부 라우팅 | `location.hash` + `hashchange`: `#/trip/<id>`, `#/trip/<id>/plan|explore|tools`, `#/explore`, `#/city/<id>`, `#/vault`, `#/usage` | `src/App.tsx` |
| 상태 | `useState`/`useRef` 커스텀 훅. 로그인은 Supabase DB, 게스트는 localStorage, 0.4초 디바운스 저장, 실패 시 DB 재조회·롤백 | `src/store.ts`, `src/lib/db.ts` |
| 오프라인 | 마지막 서버 일치 상태를 IndexedDB에 두고 실패 시 **읽기 전용**으로 표시 | `src/lib/offlineCache.ts`, `public/sw.js` |
| 지도 초기화 | `loadGoogle()`이 `<script>`를 1회만 추가하고 10초 타임아웃, `GoogleMap`이 `google.maps.Map`을 마운트 시 1회 생성 | `src/places.ts`, `src/GoogleMap.tsx` |
| 지도 계약 | `MapProps`(pins/results/stays/selected/fitKey/focus/me/onPin/onResult/onView/onContinue) | `src/MapView.tsx` |
| 장소·일정 타입 | `PlaceInfo`, `Item`(place|memo 판별 유니온), `Trip`(`days: Item[][]`) | `src/logic.ts` |
| 반응형 | DESIGN 기준 320/360/600/840/1024/1440/1920, CSS 주요 분기 600px·840px·1000px | `DESIGN.md` §2.5, `src/styles.css` |
| 이미지 | Google Places 사진이 없으면 `/api/v1/place-image`의 Wikimedia Commons 폴백. 사용자 업로드는 브라우저에서 640px JPEG data URL로 축소 | `src/photos.ts`, `src/app/api/v1/place-image/route.ts`, `src/image.ts` |
| 린트 | ESLint 설정·스크립트 없음(TypeScript 7.0 호환 문제). `check`는 design/map/ECC/tsc/unit로 구성 | `package.json`, `docs/ponytail/UPSTREAM.md` |

### 14.2 변경 없이 재현하는 QA 명령

```bash
npm run dev                 # 127.0.0.1:3010 고정
npm run check               # design:check + map:check + ecc:check + tsc + unit
npm run build               # Next 프로덕션 빌드
npm run test:e2e            # 로컬 테스트 DB 격리 후 Playwright
npm run wiki:check          # 코드 변경 시 위키 로그 동반 검사
```

- `npm run test:e2e`는 `scripts/assert-test-db.mjs`가 운영 host를 차단하므로 로컬 Supabase가 필요하다.
  이번 작업에서는 기존 공유 DB를 건드리지 않기 위해 실행하지 않았다.
- 2026-12-03 Phase 0 기준선에서 `npx tsc --noEmit`은 0 errors였다. 전체 `npm run check`·build 결과는
  Phase 1 변경 후 아래 14.4에 기록한다.

### 14.3 지도 초기화 상태와 복구

`src/GoogleMap.tsx`는 다음 네 상태를 분리한다.

| 상태 | 화면 | 사용자가 할 수 있는 일 |
|---|---|---|
| `loading` | 지도 영역 중앙에 스피너와 “지도를 불러오는 중이에요” | 일정 목록·탭·저장은 그대로 사용 |
| `ready` | Google 지도·마커·동선 | 지도 검색·핀 선택 |
| `ready` + 좌표 0 | “지도에 표시할 장소가 아직 없어요” 안내(지도는 유지) | 장소 추가 |
| `error` | 원인 문구 + `다시 시도` + `일정 목록 계속` + `외부 지도 열기` | 재시도, 목록 편집, Google Maps에서 좌표 확인 |

- 오류 카드는 `.e-map` 안에만 있고 `.e-list`를 덮지 않는다. 그래서 지도 실패 중에도 순서 이동·일차 이동·저장이 가능하다.
- `다시 시도`는 `attempt`만 증가시키고 지도 DOM은 재사용한다. 이미 지도가 있으면 `google.maps.Map`을 다시 만들지 않는다.
- 외부 지도 링크는 일정 핀·숙소 좌표를 우선하고, 2곳 이상이면 첫 장소→마지막 장소 길찾기(경유지 최대 9곳)를 만든다.
- 선택 동기화는 기존 `sel` 하나로 양방향이다. 목록 카드 클릭 → `.row.sel` + 지도 핀 `sel`, 지도 핀 클릭 → `setSel` + 해당 행 스크롤.

### 14.4 실제 브라우저 검증 (2026-12-03, 게스트 390×844)

| 시나리오 | 확인 결과 |
|---|---|
| 정상, 일정 1곳 | `data-map-status=ready`, 핀 1개, 오류 0개, 목록 1행, URL `#/trip/t/plan` 유지 |
| 정상, 일정 2곳 | `data-map-status=ready`, 커스텀 핀 2개, 부트스트랩 Maps 스크립트 요청 1회 |
| 목록 → 지도 | 두 번째 일정 카드 클릭 시 `.row.sel`과 `.pin.sel`이 같은 2번 장소를 가리킴 |
| 지도 → 목록 | 첫 번째 핀을 실제 마우스로 클릭했을 때 첫 번째 일정 행이 선택됨 |
| 로딩 | Google 스크립트를 2.5초 지연해 스피너·안내 표시, 지도 영역 높이 287px → 287px(차이 0) |
| 빈 일정 | 지도는 정상 로드되고 “지도에 표시할 장소가 아직 없어요” 안내 표시 |
| SDK 403 오류 | 오류 원인·다시 시도·일정 목록 계속·외부 지도 링크 표시, 일정 목록 유지 |
| 재시도 | Google 스크립트 요청이 1회 → 2회로 증가해 새 시도를 실제로 보냄 |
| 재시도 성공 | 1차 스크립트를 abort한 뒤 재시도에서 `error → ready`, 오류 카드 0개, 핀 1개, `.gm-style` 1개로 지도 인스턴스 중복 없음 |
| 일정 목록 계속 | `#e-list`가 포커스를 받고 `scrollY 405`, 목록 상단이 화면 상단에 맞춰짐 |
| 지도 실패 중 편집 | 오류를 유지한 채 순서 `a,b → b,a` 저장, 첫 항목을 2일차로 이동(`1일차 a`, `2일차 b`), URL `#/trip/t/plan` 유지 |

### 14.5 기준선·검증 스크린샷

- [홈 1280×1100](baseline/2026-12-03-home-1280.png)
- [일정 320×844, 빈 일정](baseline/2026-12-03-plan-empty.png) — Phase 1 적용 직후 캡처이며 빈 상태 안내를 포함한다.
- [지도 로딩](baseline/2026-12-03-map-loading.png)
- [지도 SDK 오류](baseline/2026-12-03-map-error.png)
- [지도 선택 동기화](baseline/2026-12-03-map-selection.png)
- [Manus 감사 후속 문제별 상태·전후](ui-ux-audit/STATUS.md) — MAP-001 마커 예외 격리, PLAN-003 더보기/추정 시간, RESP-005 11개 폭 게이트. 원본 03·05·07·09는 미제공.

### 14.6 확인 한계

- 재현은 390×844 게스트 세션에서 했다. 로그인 사용자의 기존 여행 데이터는 수정하지 않았다.
- 2026-12-03 감사 후속에서 `google-offline.spec.ts` 1/1로 403·429·network abort를 다시 확인했고,
  `audit-responsive.spec.ts` 1/1로 360/390/430/344/673/720/768/840/1024/1280/1440px의 홈·일정·보관함을 확인했다.
  이 테스트는 기존 테스트 계정 생성 흐름을 사용하므로 공유 DB에 테스트 계정이 생성된다. 운영 데이터는 건드리지 않았다.
- Firefox 320/344/673/841/1280 레이아웃 스모크는 지도 요청을 abort한 상태에서 2/2 통과했고 WebKit도 통과했다.
  실제 Galaxy Z Fold·스마트폰·실제 Safari/iOS·스크린리더·200% 확대·2560px는 미검증이다.
- Google Demo Key 쿼터가 소진되어 정상 타일 렌더링은 확인하지 못했다. 쿼터 상태에서 SDK가 로드되면 지도 안에
  Google 자체 한도 문구가 남고 `ready`가 될 수 있으며, Firefox 개발 환경에서는 그 console error가 Next 오버레이를 띄운다.
  운영 빌드의 동일 상태는 미확인이고, 403/429/abort fallback만 검증했다.
- Google Maps 키·할당량·결제 상태는 저장소에서 확인할 수 없다. 지도 타일이 보이는 환경과 그렇지 않은 환경을 구분해 기록한다.

## 15. UI/UX Phase 2 공통 디자인 시스템 (2026-12-03)

> 기존 토큰·컴포넌트를 유지하면서 비어 있거나 일관되지 않은 상태 표현만 보완했다. 새 색상·폰트·토큰은 추가하지 않았다.

### 15.1 구현

| 영역 | 변경 | 근거 |
|---|---|---|
| 버튼 위계 | `secondary`(흰 면+action 테두리), `ghost`(면·테두리 없음) CSS 추가. 홈 헤더를 공통 `Button`으로 교체 | `src/ui/index.tsx`, `src/ui-system.css`, `src/App.tsx` |
| 상태 표현 | `Badge`(neutral/action/success/warning/danger), `ErrorState`(`role=alert`+재시도 1개) 추가. `EmptyState` action을 `.empty-action`으로 통일 | `src/ui/index.tsx`, `src/ui-system.css` |
| 빈 화면 CTA | 보관함 필터 결과 없음 `필터 초기화`, 일정 빈 상태 `장소 추가`, 탐색 검색/지역 결과 없음 `검색 지우기`·`이 지역 다시 찾기` | `src/Vault.tsx`, `src/Editor.tsx`, `src/Explore.tsx` |
| 바텀시트 | 열릴 때 첫 가시 컨트롤 포커스, Esc 닫기, 연 트리거 복귀. 비모달 `role=dialog`. `Sheet.tsx` 전역 Esc 제거 | `src/ui/index.tsx`, `src/Sheet.tsx` |
| 44px | FilterChip·탭·지도 카테고리·바로가기·일정 카드 액션을 `--control-md`로. 인라인 링크는 의사요소 히트 영역 | `src/ui-system.css` |
| 접근 이름 | 저장된 장소 `저장됨 · 저장 해제`, 지도 캔버스 `role=region`, 클러스터 표시 `n곳` | `src/TripHome.tsx`, `src/SnsTrend.tsx`, `src/TripDiscovery.tsx`, `src/AreaCourseGuide.tsx`, `src/JapanThemes.tsx`, `src/GoogleMap.tsx`, `src/MapView.tsx` |

지도 protected 파일 변경은 `role=region`과 클러스터 화면 문구뿐이며 Provider·마커 정책·카메라 동작은 바꾸지 않았다. `npm run map:lock`으로 지문을 갱신했고 `npm run map:check` 10개 확인을 통과했다.

### 15.2 검증

- `npm run check`: design 11/0, map 10/0, ECC 9/0, `tsc` 0, unit 301/301.
- `npm run build`: 성공 (17 pages).
- axe WCAG 2.2 AA: 로그인 + 여행 홈·일정·보관함·편의점·탐색 × 390/1280 **위반 0** (desktop·mobile project).
- Playwright: BottomSheet Esc 닫기·트리거 포커스 복귀, 390px 주요 컨트롤 44px 이상, 200% 확대 상당(640 CSS px·DPR 2) 4개 화면 가로 넘침 0.
- visual baseline 2개(여행 홈 1280·편의점 390)는 44px 변화를 반영해 갱신했고 관련 visual 2/2가 통과했다.
- `design-rich.spec.ts` 전체 스위트는 반복 실행에서 14~16/20으로 흔들렸다. 현재 여행 홈 IA에 없는 `믿고 가는 맛집` 링크와 503 폴백 문구를 기대하는 오래된 테스트 3건, 그리고 `next build` 뒤 공유 dev 서버가 일부 라우트를 mount하지 못한 flake가 원인이다. 신규 3개+axe 1개(desktop), axe 1개(mobile)는 별도 실행에서 통과했다. 실제 `npm run test:e2e`는 공유 DB 보호를 위해 실행하지 않았다.
- 실제 브라우저 200% 확대, 실기기·Safari·스크린리더는 확인하지 않았다.
