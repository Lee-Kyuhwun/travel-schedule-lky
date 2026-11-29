---
title: PINLOG 디자인 시스템 — 트리플 기반 UI/UX
type: feature
updated: 2026-11-29
sources: [DESIGN.md, AGENTS.md, src/design-tokens.css, src/ui-system.css, src/ui/index.tsx, src/designPalette.ts, scripts/check-design.mjs, tests/e2e/design.spec.ts, .github/workflows/design-check.yml]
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
| `Button` | default·primary·strong·ghost·danger·glass. primary는 pill·46px, 최소 44px, 화면당 1개 우선 |
| `IconButton` | 44px 목표, accessible name 필수 |
| `Header` | 뒤로 + 제목 + 개수 + actions. 44px, 흰 배경, 1px 하단 |
| `BottomNavigation` | 3~5개, 600px+ 여행/편집은 rail, 홈은 1024px+ 헤더 링크 |
| `SectionTitle` | h2 + 설명 + 전체보기. 섹션마다 다른 크기 금지 |
| `PlaceCard` | 48px 미디어 + 이름 1줄 + 메타 1줄 + 선택 soft blue |
| `PlaceList` | 세로 목록, 1px 구분, 12px 간격 |
| `FilterChip` | 40px pill, active soft blue + action ink + 1px brand |
| `SearchInput` | 52px, 돋보기, clear, focus wash |
| `Modal` | 네이티브 dialog, 16px, Esc/배경 닫기, 포커스 복귀 |
| `BottomSheet` | 상단 12px, handle, max 76dvh, 840px+ 패널/모달 |
| `Toast` | action soft, 1px, role=status, 닫기 |
| `EmptyState` | 중앙 정렬, 다음 행동 1개. 오류를 빈 상태로 숨기지 않음 |

적용 화면: `App`(홈·헤더), `TripHome`(내비·모달·섹션·토스트), `Editor`(내비), `SnsTrend`(칩·빈 상태), `Vault`(헤더·필터·카드·목록·빈 상태), `Explore`(검색·필터·빈 상태), `TripDiscovery`(검색), `Sheet`(바텀시트).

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
| 편의점·사올 것 | 브랜드 색은 작은 콘텐츠 식별 배지로만. 상품 4:3, 가격·면세·수량. 599px 이하 헤더 1열 |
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

측정: 홈·여행 홈을 320/390/673/841/1024/1280/1440/2560, 일정·탐색·보관함·편의점을 390/673/1280/2560에서 확인했다. 모든 캡처에서 `documentElement.scrollWidth == viewport width`였다(아래 검증).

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

2026-11-29 실행 결과: **PASS — 8 passed, 1 warning, 0 errors**. 경고 1건은 `#368FFF` 흰 글자 3.22:1이며, 브랜드 면적 전용이라는 의도된 경고다.

### 8.2 Playwright Visual Regression

`tests/e2e/design.spec.ts`:

- 로그인 화면: 320/390/673/841/1024/1280/1440/2560 (8개)
- 로그인 후 홈·여행 홈: 같은 8개 viewport (16개)
- 일정·탐색·보관함: 390/1280 (6개)
- 총 **30개 기준 스크린샷**
- 이미지·지도 로딩 차이는 `tests/e2e/design-mask.css`로 숨기고 레이아웃 박스는 유지
- `maxDiffPixelRatio 0.02~0.03`, 인증 화면은 `E2E_DESIGN_EMAIL/PASSWORD/TRIP_ID`가 없으면 skip

`.github/workflows/design-check.yml`(macOS-14)이 `design:check`, `tsc`, 단위 테스트, build, 로그인 visual/layout regression을 실행한다. 인증 화면 baseline은 CI에 테스트 계정 secret이 있을 때만 비교한다.

## 9. 검증 결과

2026-11-29 로컬 Next.js 개발 서버(`127.0.0.1:3010`)와 로컬 Supabase에서 실행했다.

| 검사 | 결과 |
|---|---|
| `npx tsc --noEmit` | 0 errors (디자인 변경 시점) |
| `npm test` | 164/164 통과 |
| `npm run build` | 성공, 14개 route |
| `npm run design:check` | PASS — 8 passed, 1 warning |
| 로그인 Visual Regression | 8/8 통과 |
| 인증 Visual Regression | 2/2 (30 baselines) 통과 |
| 320~2560 실제 캡처 | 36장 + 모달·시트 3장, 페이지 가로 넘침 0 |
| SNS 종류 칩 | 중복 active 제거, 다시 누르면 전체로 복귀 |
| 1024px+ 홈 | 하단 내비 숨김, 헤더 `보관함` 노출 |

전후 캡처와 viewport별 링크는 [디자인 v5 전후 스크린샷](../artifacts/design-v5/README.md)에 있다.

### 마지막 확인에서 발견한 외부 변경

디자인 검증을 마친 뒤 같은 작업 트리에서 다른 편집 세션이 `src/logic.ts`의 쇼핑 타입·함수를 축소하고 `src/Sheet.tsx`·`src/convini.ts`를 수정했다. 그 시점의 최종 `npx tsc --noEmit`은 `shopAmount`·`shopGroups`·`ShopItem` 필드 불일치로 실패한다. 이는 이번 디자인 변경이 만든 오류가 아니며, 해당 파일을 되돌리거나 다른 작업의 변경을 덮어쓰지 않았다. 최종 응답에도 이 상태를 명시한다.

15:33 재확인에서 디자인 계층 검사는 `design:check` PASS(8 passed, 1 warning), `wiki:check` PASS였다. 전체 `npx tsc --noEmit`은 위 외부 변경 때문에 실패했고, `npm test`는 **119/122**였다. 실패 3건은 모두 외부 쇼핑 모델 변경과 기존 파일의 불일치다: `convini.test.ts`(`defaultUseFor` 없음), `logic.test.ts`(`shopAmount`·`shopGroups`·`shopSummary` 없음), `db.test.ts`(구 쇼핑 컬럼 기대). 디자인 파일을 되돌려 통과시키지 않았고, 해당 쇼핑 모델 작업이 정리된 뒤 전체 검사를 다시 실행해야 한다.

## 10. 한계

- 실제 Galaxy Z Fold 물리 기기에서 검증하지 못했다. 673/841 viewport와 CSS 힌지 규칙으로만 확인했다.
- CI workflow는 GitHub Actions에서 실제 실행하지 못했다.
- 2020 트리플의 공식 픽셀 토큰은 공개 자료로 확정할 수 없다.
- 원격 Supabase·Vercel 배포 환경, 실제 Google Maps 타일·장소 상세 정상 응답은 미확인이다.
- Visual Regression은 이미지를 마스킹하므로 사진 내용·색 정확도는 비교하지 않는다. 실제 사진 검토는 `wiki/artifacts/design-v5/after-*`로 한다.
- 1024px 미만 홈은 하단 내비, 1024px+는 헤더 링크라는 분기가 있다. 실제 사용자가 데스크톱에서 “하단 내비”를 기대하면 다르게 느낄 수 있다.

## 관련 페이지

- [트리플 UI/UX 레퍼런스 분석](../concepts/triple-ui-reference.md)
- [디자인 v5 전후 스크린샷](../artifacts/design-v5/README.md)
- [폴더블·대화면 적응형 레이아웃](../concepts/adaptive-foldable-layout.md)
- [여행 홈](trip-home.md)
- [여행 탐색 홈과 도시 상세](explore-home.md)
- [보관함과 지도 연동](vault-map.md)
- [일본 편의점 도감](convini-guide.md)
