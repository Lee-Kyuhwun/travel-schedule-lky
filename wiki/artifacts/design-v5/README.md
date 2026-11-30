# PINLOG 디자인 v5 — 트리플 기반 전후 스크린샷 (2026-11-30)

로컬 Next.js 개발 서버(`http://127.0.0.1:3010`)와 로컬 Supabase, Playwright Chromium에서 실제 화면을 캡처했다. 디자인 기준은 [`DESIGN.md`](../../../DESIGN.md), 검증·토큰 설명은 [디자인 시스템](../../features/design-system.md)에 있다.

## 캡처 조건

- 고정 시각: `2026-11-29T03:00:00Z` (D-Day·여행 기간이 흔들리지 않게)
- 테스트 여행: `간사이 3일` · 오사카/교토/나라 · 2026.11.30–12.02
- 로컬 테스트 계정만 사용. 실제 사용자 이메일·세션은 캡처에 없다.
- 뷰포트 높이: 320/390 → 844, 600px 이상 → 900.
- 홈·여행 홈은 8개 폭, 일정·탐색·보관함·편의점은 390/673/1280/2560.
- 탐색은 도시 사진 8~9장이 실제로 로드된 뒤 캡처했다. 다른 화면은 550ms 대기 후 캡처했다.
- 페이지 전체가 아니라 **viewport**를 캡처했다. 스크롤 아래 콘텐츠는 일부만 보인다.

## 개선 전

초기 상태의 일부 화면만 보관했다. 390/673/1280에서 촬영했으며 모든 폭의 전 화면을 남긴 것은 아니다.

| 화면 | 파일 |
|---|---|
| 홈 390 | [before-home-390.png](before-home-390.png) |
| 여행 홈 390 | [before-trip-home-390.png](before-trip-home-390.png) |
| 여행 홈 673 | [before-trip-home-673.png](before-trip-home-673.png) |
| 여행 홈 1280 | [before-trip-home-1280.png](before-trip-home-1280.png) |
| 탐색 390 | [before-explore-390.png](before-explore-390.png) |

개선 전 문제: 화면마다 다른 카드 반경·그림자·버튼, 임의 색, 중복 내비게이션, 320px 홈 헤더 잘림, 편의점 헤더가 화면 끝에 붙던 문제, 저장 상태 배지가 화면 상단을 가리던 문제.

## 개선 후 — 홈

| 320 | 390 | 673 | 841 |
|---|---|---|---|
| [홈](after-home-320.png) | [홈](after-home-390.png) | [홈](after-home-673.png) | [홈](after-home-841.png) |

| 1024 | 1280 | 1440 | 2560 |
|---|---|---|---|
| [홈](after-home-1024.png) | [홈](after-home-1280.png) | [홈](after-home-1440.png) | [홈](after-home-2560.png) |

- 320: 헤더의 `새 여행` 라벨을 아이콘으로 축약하고 로그아웃·검색이 잘리지 않게 했다.
- 1024px+: 하단 3개 내비를 숨기고 헤더의 `보관함` 링크로 대체했다. 2560px에서 하단 내비가 화면 전체를 가로지르던 문제를 없앴다.
- 1440px+: 로그인 이메일을 표시하되 max-width로 자른다.

## 개선 후 — 여행 홈

| 320 | 390 | 673 | 841 |
|---|---|---|---|
| [여행 홈](after-trip-home-320.png) | [여행 홈](after-trip-home-390.png) | [여행 홈](after-trip-home-673.png) | [여행 홈](after-trip-home-841.png) |

| 1024 | 1280 | 1440 | 2560 |
|---|---|---|---|
| [여행 홈](after-trip-home-1024.png) | [여행 홈](after-trip-home-1280.png) | [여행 홈](after-trip-home-1440.png) | [여행 홈](after-trip-home-2560.png) |

- 390: 상단 로고·검색·카테고리 칩, 질문형 제목, 4:3 사진, SNS NOW.
- 673/841: rail + 2열 히어로, SNS 4:5 레일.
- 1280/2560: rail + 텍스트/사진 2열, 최대 1440 중앙 정렬.
- SNS 주제 칩과 종류 칩을 분리하고, 종류 칩은 active를 다시 누르면 전체로 돌아간다. `전체`와 `모든 종류`가 동시에 active로 보이던 중복을 없앴다.

## 개선 후 — 일정

| 320 | 390 | 673 | 1280 | 2560 |
|---|---|---|---|---|
| [일정](after-itinerary-320.png) | [일정](after-itinerary-390.png) | [일정](after-itinerary-673.png) | [일정](after-itinerary-1280.png) | [일정](after-itinerary-2560.png) |

- 모바일: 지도 → 날짜/일차 탭 → 타임라인 → 하단 5개 내비. 320px에서도 가로 넘침 0.
- 840px+: 일정 목록 + 지도 분할, 왼쪽 rail.
- 초기 캡처는 Google Maps Demo Key 할당량 소진으로 타일이 비어 있었다. 할당량 회복 뒤 320/390/673/1280/2560을 실제 지도 타일이 보이는 상태로 다시 캡처했다.

## 개선 후 — 탐색

| 320 | 390 | 673 | 1280 | 2560 |
|---|---|---|---|---|
| [탐색](after-explore-320.png) | [탐색](after-explore-390.png) | [탐색](after-explore-673.png) | [탐색](after-explore-1280.png) | [탐색](after-explore-2560.png) |

- 320: 1열 도시 카드, 390: 2열, 673: 3열, 1280/2560: 5열.
- 실제 Commons 사진이 로드된 뒤 캡처했다. 사진 실패 시에만 기존 일러스트 폴백을 쓴다.
- 2560에서도 카드·검색이 최대 1440 안에 중앙 정렬된다.

## 개선 후 — 보관함

| 320 | 390 | 673 | 1280 | 2560 |
|---|---|---|---|---|
| [보관함](after-vault-320.png) | [보관함](after-vault-390.png) | [보관함](after-vault-673.png) | [보관함](after-vault-1280.png) | [보관함](after-vault-2560.png) |

- 320px에서도 가로 넘침 0.
- 로컬 테스트 계정의 보관함이 **0곳**이라 빈 상태를 캡처했다.
- 기존에는 0곳에서도 필터·빈 지도·늘어난 버튼이 남았다. 지금은 `보관함이 비어 있어요` + `여행 탐색` CTA만 보여 준다.
- 지도가 있는 채워진 상태는 별도로 `SNS 저장 테스트` 1곳을 저장→삭제해 기능만 확인했고, 캡처는 남기지 않았다.

## 개선 후 — 편의점 도감

| 320 | 390 | 673 | 1280 | 2560 |
|---|---|---|---|---|
| [편의점](after-convini-320.png) | [편의점](after-convini-390.png) | [편의점](after-convini-673.png) | [편의점](after-convini-1280.png) | [편의점](after-convini-2560.png) |

- 320: 필터 라벨·컨트롤을 1열로 쌓고 상품 1열. 브랜드·테마 칩은 가로 스크롤.
- 390: 좌우 20px 거터, 제목·`내 사올 것` 버튼 1열, 검색·필터·브랜드 칩, 상품 2열.
- 599px 이하에서 가이드 헤더를 1열로 바꿔 `내 사올 것` 버튼이 화면 밖으로 잘리지 않게 했다.
- 1280/2560: 최대 1180px, 상품 4열.

## 실제 데이터 화면 (2026-11-30)

`tests/e2e/fixtures/design-state.ts`의 5일·20곳·숙소 2·보관함 12·사올 것 8 여행과 실제 로컬 discovery/nearby 응답으로 캡처했다.

| 화면 | 파일 | 확인한 것 |
|---|---|---|
| 여행 홈 1280 | [after-rich-trip-home-1280.png](after-rich-trip-home-1280.png) | 5일 여행, SNS NOW, 필터·추천 섹션 |
| 일정 1280 | [after-rich-plan-1280.png](after-rich-plan-1280.png) | 5일·20곳 타임라인, 숙소 2, 지도 분할. 지도 타일은 Visual mask |
| 보관함 1280 | [after-rich-vault-1280.png](after-rich-vault-1280.png) | 12곳 목록·클러스터, 필터 |
| 편의점 390 | [after-rich-convini-390.png](after-rich-convini-390.png) | 상품 2열, 사진·가격 없는 상품, 390px 넘침 0 |
| 탐색 390 | [after-rich-explore-390.png](after-rich-explore-390.png) | 도시 카드·검색·필터, 390px 넘침 0 |

이 캡처는 **실제 데이터가 들어간 최종 레이아웃**을 검토하기 위한 것이다. 일정·보관함의 지도 영역은 외부 타일·WebGL 변동을 막기 위해 `#eef1f4`로 마스킹했고, 실제 canvas·핀·POI 렌더는 `design-rich.spec.ts`의 별도 테스트가 확인한다. 모바일·Fold·axe 결과는 [디자인 시스템](../../features/design-system.md) §9에 기록했다.

## 모달·시트·상세

| 화면 | 파일 |
|---|---|
| 장소 상세(모바일 시트) | [after-sns-detail-390.png](after-sns-detail-390.png) |
| 장소 탐색 Bottom Sheet | [after-sheet-390.png](after-sheet-390.png) |
| 새 여행 Modal | [after-trip-dialog-390.png](after-trip-dialog-390.png) |

## 스크린샷과 Visual Regression의 차이

- `tests/e2e/design.spec.ts-snapshots/`의 **38개** PNG는 기존 로그인·홈·여행 홈·일정·탐색·보관함 **레이아웃 회귀**용이다. 사진·지도는 `tests/e2e/design-mask.css`로 숨겨 픽셀 차이를 줄인다.
- `tests/e2e/design-rich.spec.ts-snapshots/`의 **5개** PNG는 실제 데이터가 들어간 화면 기준이다. 일정·보관함 지도는 중립색으로 마스킹한다.
- 이 디렉터리의 `after-*.png`는 **실제 사진이 보이는 검토용** 캡처다. 사진 내용·색은 Visual Regression이 비교하지 않는다.
- 기준 스크린샷은 macOS-14 GitHub Actions와 같은 `*-desktop-darwin.png` 이름을 쓴다. 2026-11-30 로컬 재실행에서 기존 38개는 desktop 10/10, 실제 데이터 5개는 5/5로 통과했고, mobile 프로젝트는 기준을 중복 생성하지 않도록 visual을 skip한다.
- 전체 E2E 84개 최종 실행은 **76 passed/8 skipped/0 failed(exit 0)**였다. 앞선 실행의 WebKit trace cleanup `ENOENT` 1건은 앱 assertion이 아니었고 단독 1/1과 최종 전체 재실행에서 통과했다.

## 한계

- 실제 Galaxy Z Fold·태블릿·Safari가 아니라 Playwright Chromium viewport다. Firefox/WebKit은 별도 스모크만 통과했다.
- 기존 보관함·일정 캡처는 빈 상태이고, 채워진 상태는 위 `after-rich-*` 5개로 보완했다. 스크롤 아래 전체 콘텐츠는 캡처하지 않았다.
- 지도 타일·WebGL은 외부 의존이라 Visual에서 마스킹했다. 실제 canvas·핀·POI는 기능 테스트로만 확인했고, 운영 타일 품질은 미검증이다.
- 원격 Supabase·Vercel·CI 실행 결과는 포함하지 않는다. 로컬 migration은 최신 `20261130120000`까지 적용했다.
