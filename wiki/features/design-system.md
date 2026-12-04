---
title: PINLOG 디자인 시스템 — 트리플 기반 UI/UX
type: feature
updated: 2026-12-03
sources: [DESIGN.md, AGENTS.md, CLAUDE.md, FREEBUFF.md, src/design-tokens.css, src/ui-system.css, src/ui/index.tsx, src/designPalette.ts, scripts/check-design.mjs, tests/e2e/design.spec.ts, tests/e2e/design-rich.spec.ts, tests/e2e/design-browser.spec.ts, tests/e2e/fixtures/design-state.ts, .github/workflows/design-check.yml]
---

# PINLOG 디자인 시스템 — 트리플 기반 UI/UX

기능 추가 과정에서 화면마다 색·간격·카드·모달·내비게이션이 달라진 문제를 **하나의 토큰·컴포넌트·검증 계층**으로 고정한 작업이다. 디자인 기준은 루트 [`DESIGN.md`](../../DESIGN.md), 레퍼런스 분석은 [트리플 UI/UX 레퍼런스 분석](../concepts/triple-ui-reference.md)에 있다.

## 1. 문제와 목표

- **문제**: 기존 `styles.css`가 1,700줄 이상으로 커지며 화면별 임의 hex, 서로 다른 버튼 높이·카드 반경·모달, 중복 내비게이션 마크업이 생겼다.
- **목표**: 흰 배경·파란 주요 액션·명확한 제목·사진 중심·간결한 목록이라는 트리플의 인상을 유지하면서, 320~2560px와 Galaxy Z Fold에서 같은 정체성을 유지한다.
- **비목표**: 트리플 로고·콘텐츠 복제, 트리플 공식 토큰이라고 주장하기, 새 UI 라이브러리(Tailwind 포함) 도입.

## 2. 구조 — 왜 CSS Variables인가

Tailwind는 이 프로젝트에 없고, 디자인 요구를 위해 새 빌드 의존성을 추가하지 않는다. 기존 Next.js/React 구성에서 가장 작은 변경은 CSS Variables + 공통 컴포넌트였다.

| 계층 | 파일 | 역할 |
|---|---|---|
| 토큰 | `src/design-tokens.css` | 색·타이포·간격·반경·컨트롤·레이아웃·그림자·모션의 단일 소스 |
| 화면 공통 | `src/ui-system.css` | 토큰을 소비하는 전역 타이포, 버튼·입력·내비, 화면 레이아웃, 반응형 |
| 프리미티브 | `src/ui/index.tsx` | Button·Header·BottomNavigation·SectionTitle·PlaceCard·PlaceList·FilterChip·SearchInput·EmptyState·Toast·Modal·BottomSheet |
| 비CSS 예외 | `src/designPalette.ts` | Canvas/SVG가 CSS 변수를 읽지 못하는 경우의 미러. 검사 스크립트가 토큰과 비교 |
| 레거시 | `src/styles.css` | 기존 1,700줄. 상단에서 토큰을 import하고, 새 화면은 `ui-system.css`가 후순위로 덮는다 |

`src/styles.css` 전체를 한 번에 삭제하지 않았다. 기존 기능·데이터 흐름을 유지하면서 새 레이어를 먼저 적용하고, 이미 검증된 화면부터 옮기는 방식이다. 장기적으로 legacy 규칙은 줄일 수 있지만 이번 작업에서 기능 회귀를 만들지 않는 것이 우선이었다.

## 3. 확정 토큰

### 3.1 색과 대비

| 역할 | 값 | 대비·용도 |
|---|---|---|
| `--color-brand` | `#368FFF` | 흰 글자 3.22:1. 로고·큰 면적·커버 전용 |
| `--color-action` | `#1F6FE5` | 흰 글자 4.70:1. 주요 버튼 |
| `--color-action-ink` | `#0B57C2` | 흰 배경 6.65:1. 링크·선택 글자 |
| `--color-action-soft` | `#F1F7FF` | 선택 칩·정보 패널 |
| `--color-bg` | `#FFFFFF` | 화면 |
| `--color-surface` | `#F5F6F7` | 입력·비활성·구분 면 |
| `--color-heading` | `#1B1D1F` | 제목 |
| `--color-body` | `#3A3E41` | 본문 |
| `--color-muted` | `#686E75` | 보조 문구 5.15:1 |
| `--color-border` | `#E8EAEC` | 1px 구분선 |
| `--color-border-control` | `#8A929B` | 입력·칩 경계 3.15:1 |
| `--color-danger` | `#B02A30` | 오류·삭제 |
| `--color-success` | `#157347` | 완료·영업 중 |
| `--color-warning` | `#8A5805` | 주의 |

초기 참고값 `#7E848A`(3.78:1)는 작은 글자에 쓰지 않고 `--color-subtle`로만 남겼다. `#368FFF`를 작은 CTA 배경에 쓰지 않는 이유도 같은 접근성 기준이다.

### 3.2 타이포·간격·모양

- 폰트: 시스템 산세리프. 웹폰트 요청 0회.
- 크기: 12 caption / 13 meta / 15 body / 16 card title / 20 heading / 22 section / 28 title / 34 display / 40 hero.
- 행간: 1.2 tight / 1.3 title / 1.55 body / 1.65 relaxed.
- 간격: 4px 기반 4·8·12·16·20·24·28·32·40·48·64·80.
- 반경: 4/8/12/16/20/pill. 일반 카드는 8~12, 히어로·모달만 16.
- 컨트롤: 36/44/52/56. 터치 목표 44px.
- 그림자: 기본 카드는 1px border, 지도 floating·모달·시트만 그림자.
- 레이아웃: `--layout-max` 1200 → 1440+ 1280 → 1920+ 1440, gutter 20 → 40/48, rail 72, reading 720.

### 3.3 이미지 비율

- SNS·숏폼: 4:5
- 장소 카드: 4:3
- 매거진 리드: 16:9
- 도시 커버: 모바일 3:2, 데스크톱 16:10
- 목록 썸네일: 1:1 (48~72px)
- 사진이 없으면 빈 회색 박스 대신 글 카드·아이콘 타일. 출처는 10~12px muted.

## 4. 공통 컴포넌트

코드: [`src/ui/index.tsx`](../../src/ui/index.tsx). 같은 이름의 화면 전용 구현을 새로 만들지 않는다.

| 컴포넌트 | 핵심 규칙 |
|---|---|
| `Button` | default·primary·secondary·strong·ghost·danger·glass. primary는 pill·46px, secondary는 흰 면+action 테두리, ghost는 면·테두리 없음. 최소 44px, 화면당 primary 1개 우선 |
| `IconButton` | 44px 목표, accessible name 필수 |
| `Header` | 뒤로 + 제목 + 개수 + actions. 44px, 흰 배경, 1px 하단 |
| `BottomNavigation` | 3~5개, 600px+ 여행/편집은 rail, 홈은 1024px+ 헤더 링크 |
| `SectionTitle` | h2 + 설명 + 전체보기. 섹션마다 다른 크기 금지 |
| `PlaceCard` | 48px 미디어 + 이름 1줄 + 메타 1줄 + 선택 soft blue |
| `PlaceList` | 세로 목록, 1px 구분, 12px 간격 |
| `FilterChip` | 44px pill(터치 목표), active soft blue + action ink + 1px brand |
| `SearchInput` | 52px, 돋보기, clear, focus wash |
| `Modal` | 네이티브 dialog, 16px, Esc/배경 닫기, 포커스 복귀 |
| `BottomSheet` | 상단 12px, handle, max 76dvh, 840px+ 패널/모달 |
| `Toast` | action soft, 1px, role=status, 닫기 |
| `Badge` | neutral·action·success·warning·danger tonal badge, 짧은 상태 라벨만 |
| `EmptyState` | 중앙 정렬, 다음 행동 1개(primary CTA). 오류를 빈 상태로 숨기지 않음 |
| `ErrorState` | `EmptyState` + `role=alert`, 원인 설명 + 재시도 CTA 1개 |

적용 화면: `App`(홈·헤더), `TripHome`(내비·모달·섹션·토스트), `Editor`(내비), `SnsTrend`(칩·빈 상태), `Vault`(헤더·필터·카드·목록·빈 상태), `Explore`(검색·필터·빈 상태), `TripDiscovery`(검색), `Sheet`(바텀시트), `ConviniScreen`(버튼·검색·필터·모달·토스트·빈 상태), `Usage`(버튼·빈 상태), `HotPepperTab`(버튼·검색·빈 상태), `InstagramEmbed`(버튼·모달), 로그인(버튼).

2026-12-03 확인: 주요 화면 13개가 15개 공통 프리미티브(Button·IconButton·Header·BottomNavigation·SectionTitle·PlaceCard·PlaceList·FilterChip·SearchInput·Modal·BottomSheet·EmptyState·ErrorState·Badge·Toast)를 사용한다. `scripts/check-design.mjs`가 15개 이름의 화면 내 중복 정의를 막는다. 화면 전용 `PlaceCard`는 공통 `PlaceCard`와 구분해 `Sheet.tsx`에서 `PlaceResultCard`로 이름 붙였다.

## 5. 화면별 적용

| 화면 | 적용 |
|---|---|
| 여행 선택·홈 | 로고·탐색·보관함·새 여행, 질문형 h1, 4:3 히어로, 여행 카드 그리드. 1024px+는 하단 내비 대신 헤더 보관함 |
| 도시·여행 홈 | 사진 히어로, 질문형 제목, 주제 칩, SNS 4:5 레일, 챕터형 섹션, 600px+ 2열 |
| SNS·맛집 | 주제 칩과 종류 칩을 분리. 종류 칩은 다시 누르면 전체로 토글해 중복 active 제거 |
| 매거진·가이드 | 16:9 리드, 발행처·확인일, 72ch 본문 |
| 음식점·카페·관광·쇼핑 | 48~72px 썸네일, 이름→설명→메타→평점, 저장 북마크 |
| 장소 상세·지도 | 지도 위 floating 카드, 4:3 갤러리, 저장·일정·길찾기, 모바일 시트 |
| 일정·최적화 | 날짜 칩, 일차 타임라인, 840px+ 목록/지도 2열, 원본 보존·실행 취소 |
| 보관함 | 모바일 지도→필터→목록, 840px+ 2단. 0곳이면 필터·지도 대신 EmptyState+여행 탐색 |
| 편의점·사올 것 | 브랜드 색은 작은 콘텐츠 식별 배지로만. 상품 카드 4:3, 공식 표시가. 사올 것은 상품명·전체 금액·메모·사진 체크리스트. 599px 이하 헤더 1열 |
| 여행 도구 | 44px 행, 아이콘 타일, KPI 대시보드 금지 |
| 검색·필터·모달·시트 | 52px 검색, pill 필터, dialog/sheet 공통, Esc·배경·닫기 |
| 로그인 | 420px 흰 카드, 로고→제목→입력→primary. 배경 장식 없음 |

## 6. 반응형·폴더블

| 구간 | 주요 배치 |
|---|---|
| 320–359 | gutter 14, 1열, 칩 가로 스크롤, 홈 헤더 라벨 축약 |
| 360–599 | 하단 내비, 1열, 시트 |
| 600–839 | 여행·편집 rail, 1~2열, 시트/패널 |
| 840–1023 | 2열, 보관함·일정 지도 분할 |
| 1024–1439 | 홈 하단 내비 → 헤더 보관함, 3~4열, max 1200 |
| 1440–1919 | max 1280, gutter 48 |
| 1920–2560 | max 1440, 중앙 정렬 |

`horizontal-viewport-segments: 2`는 힌지 양쪽을 별도 읽기 열로 취급하고, 미지원 브라우저는 일반 미디어 쿼리로 폴백한다. 화면 크기에 따라 **배치만** 바꾸고 토큰·컴포넌트 정체성은 유지한다.

측정: 홈·여행 홈을 320/390/673/841/1024/1280/1440/2560, 일정·탐색·보관함·편의점을 390/673/1280/2560에서 확인했다. 2026-11-30에는 Fold 외부 344·내부 673/841·가로 841×673·390·1024·2560을 연속 Resize하며 일정·지도·시트를 확인했고, 모든 캡처에서 `documentElement.scrollWidth == viewport width`였다(아래 검증).

## 7. 거버넌스 — 미래의 AI 모델도 같은 규칙을 따르게

1. `DESIGN.md`가 UI 단일 기준이다. 모든 UI 작업 전에 읽는다.
2. `AGENTS.md`에 7개 강제 규칙을 추가했다: 토큰·공통 컴포넌트 우선, 승인 없는 새 스타일 금지, 기능 추가를 이유로 전체 디자인 변경 금지, 충돌 시 완료 처리 금지, 예외는 §8만, 검증 없이 “트리플스럽다” 금지.
3. `CLAUDE.md`·`FREEBUFF.md`도 같은 규칙을 요약해 참조한다. 특정 AI 모델·도구에 종속되지 않는다.
4. 새 토큰·컴포넌트가 필요하면 `DESIGN.md` §8 절차대로 이유·영향·대안을 먼저 제시하고 승인받는다.
5. 예외 allowlist는 지도·Canvas·데이터 시각화·자동 생성 타입뿐이며, 예외 파일에서도 새 임의 색을 추가하지 않는다.

## 8. 자동 검증

### 8.1 `npm run design:check`

`scripts/check-design.mjs`가 문서만으로 끝나지 않도록 코드 수준에서 검사한다.

- 필수 토큰 40개 존재
- `designPalette.ts` ↔ CSS 토큰 일치
- 텍스트·컨트롤 대비 9쌍
- 토큰 밖 raw hex/rgba 0건 (allowlist 제외)
- 주요 화면의 공통 UI import
- 공통 컴포넌트 중복 정의 0건
- `DESIGN.md`·`AGENTS.md` 거버넌스 문구
- 반응형 브레이크포인트·레이어

2026-11-30 실행 결과: **PASS — 11 passed, 0 warnings, 0 errors**. `#368FFF`는 토큰 정의·Canvas 팔레트·Cover 그래픽·1px 테두리에만 남아 있고, 작은 흰 글자 배경에는 쓰이지 않는다. 검사 강화 후 위반 파일(`#ff0000`, inline shadow, `.bnav` 중복)을 임시로 넣었을 때 **8 passed, 4 errors, exit 1**로 실제 실패하는 것을 확인했다. 임시 파일은 즉시 삭제했다.

### 8.2 Playwright Visual Regression

`tests/e2e/design.spec.ts`:

- 로그인 화면: 320/390/673/841/1024/1280/1440/2560 (8개)
- 로그인 후 홈·여행 홈: 같은 8개 viewport (16개)
- 일정·탐색·보관함: 390/1280 (6개)
- 총 **38개 기준 스크린샷** (2026-11-30 재실행에서 desktop 10/10 통과)
- 이미지·지도 로딩 차이는 `tests/e2e/design-mask.css`로 숨기고 레이아웃 박스는 유지
- `maxDiffPixelRatio 0.02~0.03`, 인증 화면은 `E2E_DESIGN_EMAIL/PASSWORD/TRIP_ID`가 없으면 skip

`tests/e2e/design-rich.spec.ts`의 5개 실제 데이터 기준:

- 여행 홈 1280, 일정 1280, 보관함 1280, 편의점 390, 탐색 390
- 일정·보관함의 지도 영역은 외부 타일·WebGL 변동을 막기 위해 `#eef1f4`로 마스킹한다. 실제 canvas·핀·POI는 같은 파일의 별도 테스트가 확인한다.
- 기준은 desktop Chromium에서만 생성하고, mobile 프로젝트는 기능·접근성만 실행한다.

Firefox/WebKit은 `design-browser.spec.ts`가 로그인·여행 홈·일정·보관함의 344/673/841/390/1024/1280 넘침 0을 확인한다. axe-core는 `@axe-core/playwright`로 로그인과 5개 화면을 390/1280에서 WCAG 2.2 AA 태그로 검사한다.

`.github/workflows/design-check.yml`은 `static`(Ubuntu: design, tsc, unit, build) → `visual-macos`(macOS-14: 로그인 8 + rich 5, rich Fold, axe)와 `engine-smoke`(Ubuntu: Firefox/WebKit)로 나뉜다. `workflow_dispatch`와 실패 trace artifact 업로드가 있다. CI의 placeholder Supabase로는 계정·여행을 만들 수 없으므로 `E2E_SKIP_AUTH=1`로 인증 30개를 skip하고, 그 30개는 로컬 고정 계정으로만 비교한다. 로컬에서 같은 skip 경로를 `design.spec.ts --project=desktop`으로 실행해 **8 passed / 2 skipped**를 확인했다. 2026-11-30 기준 원격 GitHub Actions에서 실제 실행하지 못했으므로 runner 성공을 주장하지 않는다.

## 9. 검증 결과

2026-11-30 로컬 Next.js 개발 서버(`127.0.0.1:3010`), 프로덕션 빌드(`127.0.0.1:3011`), 로컬 Supabase에서 실행했다.

| 검사 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 errors |
| `npm test` | **201/201** 통과 |
| `npm run build` | 성공, **18개 route** |
| `npm run design:check` | **PASS — 11 passed, 0 warnings, 0 errors** |
| 기존 Visual Regression | desktop 10/10, **38 baselines** 유지·통과 |
| 실제 데이터 Visual | 5개 신규, desktop 5/5 통과 |
| 실제 콘텐츠·Fold·axe·quota | desktop 15/15 + mobile 10/10, visual 5 skip |
| 전체 E2E (84 tests) | **76 passed / 8 skipped / 0 failed**, exit 0 |
| CI skip 경로 (`E2E_SKIP_AUTH=1`) | 8 passed / 2 skipped |
| Firefox/WebKit | 2/2 통과 |
| axe WCAG 2.2 AA | 로그인 + 5개 화면 × 390/1280, **위반 0** |
| 로컬 RLS | **14/14** 통과 |
| 로컬 migration | 최신 `20261130120000`까지 적용 |
| 320~2560 실제 캡처 | 36장 + 모달·시트 3장, 페이지 가로 넘침 0 |
| production `/design-fixture` | **404** (로그인 redirect 아님) |

전후 캡처와 viewport별 링크는 [디자인 v5 전후 스크린샷](../artifacts/design-v5/README.md)에 있다.

전체 E2E 84개 중 8개는 기존 visual의 mobile 중복 기준과 CI용 인증 화면을 만들 수 없는 경로를 skip한 것이다. 최종 재실행은 **76 passed / 8 skipped / 0 failed, exit 0**이었다. discovery 로딩 중 `role=status` 안내가 보이고 응답 뒤 피드로 전환되는 테스트도 포함한다. 앞선 실행에서 WebKit 1건이 Playwright trace cleanup `ENOENT`로 실패했지만 앱 assertion은 없었고, 같은 테스트 단독 1/1과 최종 전체 재실행에서 통과해 인프라 flake로 분리했다.

### 9.1 실제 데이터와 접근성

`tests/e2e/fixtures/discovery-osaka.json`(245K, 9 sections, award 246, budget 251, table 234, SNS 7/media 30)을 로컬 API에서 캡처해 고정했다. fixture 여행은 5일·20곳·숙소 2·보관함 12·사올 것 8·컬렉션 2다. 2026-11-29 당시 사용한 `nearby-pois.json`은 2026-12-01 자동 POI 제거로 삭제했다.

- 1·5·10·20곳 일정, 긴 한·일 상호, 사진·가격 없음, SNS 6카드, 미쉐린 1스타·타베로그 선정 탭, 편의점 상품 그리드, quota 429/Google 한도 차단을 실제 컴포넌트로 확인했다.
- API 503에서 정적 추천 폴백이 보이고 오류 화면이 새지 않았다.
- 사진 `naturalWidth > 0`, 지도 canvas, 22핀, 확대 후 `/api/v1/nearby-pois`와 `.fm-poi`를 확인했다. **이는 2026-11-29 MapLibre 시절 기록이다.** 현재는 Google Maps 복구로 자동 POI 레이어를 쓰지 않으며, 지도 검증은 [지도 아키텍처 잠금](../concepts/map-architecture-lock.md)과 `npm run map:check`가 담당한다.
- Convini 모달은 Tab 8회 가두기, Esc 닫기, 트리거 포커스 복원을 확인했다.
- `#368FFF`는 텍스트 사용 0건이다. 브랜드 면적·Cover fill·1px 테두리만 남겼고, 흰 글자 대비 3.22:1은 비텍스트 3:1 기준으로만 통과한다.
- `discover-feed`가 수집 피드 도착 전에 먼저 그려지고 SNS가 위에 삽입되며 **CLS 0.219**가 나던 문제를 찾았다. 성공·실패가 확정된 뒤 SNS·피드·추천 기준을 함께 렌더하도록 고쳐 **CLS 0**으로 만들었다.

### 9.2 Phase 2 공통 디자인 시스템 (2026-12-03)

- **버튼 위계**: `Button`에 `secondary`(흰 면 + action 테두리)와 `ghost`(면·테두리 없음)를 실제 CSS로 추가했다. 기존 `ghost`는 타입에만 있고 스타일이 없어 홈 헤더 버튼이 기본 버튼처럼 보이던 문제를 고쳤다.
- **상태 표현**: `Badge`와 `ErrorState`를 공통 프리미티브로 추가하고, 홈의 최근 여행 배지와 탐색의 오류·빈 상태에 적용했다. `EmptyState`는 action을 `.empty-action`으로 감싸 단일 primary CTA의 간격을 통일했다.
- **보관함·일정 빈 상태**: 보관함 필터 결과 없음에 `필터 초기화` primary CTA를, 일정 빈 상태에 `장소 추가` primary CTA를 넣었다. 기존 문구·데이터 모델은 유지했다.
- **바텀시트 접근성**: `BottomSheet`가 열릴 때 첫 가시 컨트롤로 포커스를 옮기고, Esc 닫기와 연 트리거 포커스 복귀를 담당한다. `Sheet.tsx`의 전역 Esc 리스너는 제거해 중복 처리를 없앴다. 시트는 비모달 `role=dialog`로 두어 데스크톱 사이드 패널에서 지도 조작을 막지 않는다.
- **44px 터치**: FilterChip·탭·지도 카테고리·바로가기·일정 카드 액션을 `--control-md`(44px)로 올렸다. 인라인 `.link`는 시각 높이를 유지하면서 의사요소로 히트 영역을 44px로 넓혔다. `--control-md`와 기존 semantic 토큰만 사용했고 새 토큰은 만들지 않았다.
- **대비·접근 이름**: 저장된 장소 버튼의 보이는 문구가 `저장됨`인데 접근 이름이 `저장 해제`만 되어 axe `label-content-name-mismatch`가 났다. 접근 이름에 `저장됨`을 포함해 고쳤고, 지도 캔버스에 `role=region`, 클러스터 마커의 화면 텍스트를 `8곳`으로 맞춰 `aria-prohibited-attr`·`label-content-name-mismatch`를 없앴다.
- **검증**: axe WCAG 2.2 AA 로그인 + 여행 홈·일정·보관함·편의점·탐색 × 390/1280 **위반 0**. BottomSheet Esc/포커스 복귀, 390px 주요 컨트롤 44px 이상, 200% 확대 상당(640 CSS px·DPR 2) 4개 화면 넘침 0을 Playwright로 확인했다. `npm run check` 301/301(design 11, map 10, ECC 9, tsc 0), `npm run build` 성공(17 routes), `npm run wiki:check` 통과.
- **남은 한계**: 실제 브라우저 200% 확대·실기기·스크린리더는 미확인이다. visual baseline 2개(여행 홈 1280·편의점 390)는 44px 변화를 반영해 갱신했고 2/2 통과했다. 전체 `design-rich`는 반복 실행에서 14~16/20으로 흔들렸다: 현재 IA에 없는 ‘믿고 가는 맛집’ 링크·503 문구를 기대하는 오래된 테스트 3건과 `next build` 뒤 공유 dev 서버가 일부 라우트를 mount하지 못한 flake다. 신규 3개+axe 1개(desktop), axe 1개(mobile)는 별도 실행에서 통과했다.

### 9.3 성능 (로컬 측정, field 아님)

동일한 Playwright Chromium, `serviceWorkers: block`, 캐시 없는 새 context, loopback에서 측정했다.

| 환경 | LCP | CLS | long task | JS transfer | CSS transfer | DOM |
|---|---:|---:|---:|---:|---:|---:|
| production `/login` 390 (3회) | 28–44ms | 0 | 0 | 209,151B | 35,952B | 47 |
| production `/login` 1280 (3회) | 28ms | 0 | 0 | 209,151B | 35,952B | 47 |
| dev rich 여행 홈 1280 | 356ms | **0** | 0 | 1,737,139B | 41,862B | 927 |
| dev rich 여행 홈 390 | 356ms | **0** | 0 | 1,737,139B | 41,862B | 927 |
| dev rich 일정 1280 | 456ms | 0 | 193ms | 1,737,139B | 41,862B | 966 |
| dev rich 탐색 390 | 364ms | 0 | 0 | 1,737,139B | 41,862B | 955 |
| dev rich 편의점 390 | 392ms | 0 | 0 | 1,737,139B | 41,862B | 663 |

- production 로그인 총 전송량은 **237,776B**(JS 209,151 + CSS 35,952 + 기타). dev 수치는 HMR·비압축 번들이라 production과 직접 비교하지 않는다.
- 공통 컴포넌트 재사용: 주요 화면 13개가 15개 프리미티브를 사용한다. `scripts/check-design.mjs`가 13개 화면의 import와 15개 이름의 중복 정의를 강제한다.
- 편의점 카드 탭의 event timing 최대 72ms, 카드→모달 체감 105ms였다. 이는 field INP가 아니라 단일 상호작용의 실험실 대리값이다.
- 이전 디자인 버전의 동일 성능 수치가 남아 있지 않아 전후 성능 비교는 **부분 해결**이다. 기능 회귀는 전체 E2E로 확인했다.

### 외부 쇼핑 모델 변경 — 해결

디자인 검증 뒤 같은 작업 트리에서 다른 편집 세션이 `src/logic.ts`의 쇼핑 타입·함수를 축소해 `tsc`가 `shopAmount`·`shopGroups`·`ShopItem` 불일치로 실패했었다. 2026-11-29 사올 것 간소화 작업이 UI·테스트·DB 매핑을 함께 정리해 최종 `design:check` 11 passed/0 warnings, `npx tsc --noEmit` 0, `npm test` **201/201**, `npm run build` 18 routes를 확인했다. 사올 것 E2E는 desktop/mobile **2/2**다. 디자인 파일을 되돌려 통과시키지 않았다.

## 10. 한계

- 실제 Galaxy Z Fold·iPhone·Android·Safari 물리 기기에서 검증하지 못했다. 344/673/841 viewport와 CSS 힌지 규칙, Firefox/WebKit 엔진 스모크로만 확인했다.
- CI workflow는 GitHub Actions에서 실제 실행하지 못했다. YAML·명령·의존성은 로컬에서 검토했지만 runner 성공은 미검증이다.
- 2020 트리플의 공식 픽셀 토큰은 공개 자료로 확정할 수 없다.
- 원격 Supabase·Vercel Preview·운영 배포, 실제 Google Maps 타일·장소 상세 정상 응답은 미확인이다. 로컬 마이그레이션은 최신 `20261130120000`까지 적용했다.
- Visual Regression은 이미지·지도 타일을 마스킹하므로 사진 내용·색 정확도는 비교하지 않는다. 실제 사진 검토는 `wiki/artifacts/design-v5/after-*`로 한다.
- 성능은 로컬 loopback 개발 서버·프로덕션 빌드 측정이다. 실제 네트워크·기기·Vercel 환경의 field LCP/INP가 아니며, 디자인 변경 전 버전의 동일 성능 수치는 남아 있지 않아 전후 비교가 제한된다.
- 1024px 미만 홈은 하단 내비, 1024px+는 헤더 링크라는 분기가 있다. 실제 사용자가 데스크톱에서 “하단 내비”를 기대하면 다르게 느낄 수 있다.

## 관련 페이지

- [트리플 UI/UX 레퍼런스 분석](../concepts/triple-ui-reference.md)
- [디자인 v5 전후 스크린샷](../artifacts/design-v5/README.md)
- [폴더블·대화면 적응형 레이아웃](../concepts/adaptive-foldable-layout.md)
- [여행 홈](trip-home.md)
- [여행 탐색 홈과 도시 상세](explore-home.md)
- [보관함과 지도 연동](vault-map.md)
- [일본 편의점 도감](convini-guide.md)
