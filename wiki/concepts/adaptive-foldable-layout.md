---
title: 폴더블·대화면 적응형 레이아웃
type: concept
updated: 2026-11-28
sources: [src/styles.css, src/Editor.tsx, src/GoogleMap.tsx, src/Sheet.tsx, portfolio/adaptive.mjs, portfolio/adaptive-check.mjs, portfolio/adaptive/]
---

# 폴더블·대화면 적응형 레이아웃

폴더블을 펼친 화면과 태블릿에서 **지도와 장소 목록을 동시에** 쓰도록 PINLOG 편집 화면을 다시 짠 작업이다. 일반 폰·접힌 외부 화면의 모바일 레이아웃은 그대로 두고, 가용 폭에 따라 레이아웃 자체를 바꾼다. 기기명·User-Agent는 보지 않는다.

## 1. 한눈에

| 항목 | 이전 | 이후 |
|---|---|---|
| 600–1439px 내비 | 하단 내비(≥680 숨김) 또는 없음 | 56/68px **내비게이션 레일** |
| 지도 + 목록 | 700px 미만 세로 스택, 680px부터 50:50 | 600px부터 **목록 32–34% + 지도 66–68%** |
| 장소 탐색 | 시트가 목록/지도 위를 덮음 | 넓은 화면에서 **좌측 사이드 패널** |
| 지도만 보기 | 없음 | 목록 열 0px, 지도 492→772px (840) |
| 여행 도구 | 840px 이상에서 진입 경로 없음 | 레일에서 **1탭**, 지도 옆 7개 목록 |
| 폴드 힌지 | 없음 | 가로/세로 segment에 패널 정렬 |
| 화면 전환 시 API | — | **0회**, 지도 객체·카메라 유지 (측정) |

## 2. 조사한 자료와 적용

| 자료 | 확인한 내용 | PINLOG 적용 |
|---|---|---|
| [Android canonical layouts](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts) | list-detail, supporting pane, feed. 창 크기 class(compact/medium/expanded)에 따라 배치를 바꾼다 | 일정 목록 + 지도 = list-detail. 검색 목록 + 지도 = supporting pane |
| [Android foldables](https://developer.android.com/develop/adaptive-apps/guides/foldables/learn-about-foldables) | 펼친 가로 화면은 태블릿과 같아 **2-pane + navigation rail**이 잘 맞고, 접으면 단일 컬럼 + bottom nav가 자연스럽다 | 접힘/일반 폰은 기존 bottom nav, 펼침은 rail + 2-pane |
| [Material 3](https://m3.material.io/) breakpoints | Compact <600, Medium 600–839, Expanded 840–1199, Large 1200+ | 600/840/1200을 1차 후보로 두고 콘텐츠 폭으로 재조정 |
| [MDN Viewport Segments API](https://developer.mozilla.org/en-US/docs/Web/API/Viewport_segments_API) | `horizontal-viewport-segments`, `vertical-viewport-segments` media query와 `viewport-segment-*` env | 지원 시에만 힌지 기준으로 패널을 나눔 |
| [Chrome 138 viewport segments](https://developer.chrome.com/blog/viewport-segments-api-shipped) | Chrome 138+에서 사용 가능, 미지원 브라우저는 일반 미디어 쿼리로 폴백 | 기능 감지 없이 CSS만으로 점진 강화 |
| [Surface Duo 대화면 패턴](https://devblogs.microsoft.com/surface-duo/large-screen-design-patterns) | list+map **dual view**: 목록 선택이 지도 핀을 바꾸고, 지도 이동이 목록을 필터링. 지도는 패널 밖으로 넘치지 않게 clip | 목록↔마커 선택 동기화, 지도는 자기 그리드 셀 안에서만 렌더 |
| [Airbnb map platform](https://www.adamshutsa.com/map-platform), [지도 UI 가이드](https://www.perpetualny.com/blog/incorporating-maps-into-your-app-a-practical-designers-guide) | 넓은 화면은 지도와 리스트를 나란히, 좁은 화면은 지도 전체 화면 토글. 지도 확장 버튼으로 목록을 접는다 | 지도 확장 버튼 + 좁은 화면은 기존 바텀시트 |
| Google Maps 장소 검색 | 검색 결과 사이드바 + 지도 | 탐색 시 좌측 검색 패널 + 우측 지도 |

Triple은 넓은 화면 UI를 설명하는 공식 문서를 찾지 못해 디자인 근거로 쓰지 않았다. Airbnb·Google Maps도 공식 디자인 스펙 문서가 아니라 공개된 화면·사례 글을 참고했다.

## 3. Breakpoint 선정

600/840/1200을 그대로 쓰지 않고, **목록 카드가 읽히는 최소 폭**과 **지도 하단 Google 로고·저작권이 가려지지 않는 높이**를 기준으로 실제 값을 정했다.

| 구간 | 레이아웃 | 레일 | 목록 | 지도 | 근거 |
|---|---|---|---|---|---|
| <600 | 단일 컬럼, 지도 위·목록 아래, 하단 내비, 바텀시트 | — | 100% | 100% (높이 34dvh) | 접힌 폰·일반 폰. 기존 동작 유지 |
| 600–839 | 2단, 하단 내비 대신 레일 | 56px | 34% (600에서 220px) | 66% (324px) | 600에서 하단 내비를 쓰면 지도 하단 80px가 가려져 Google attribution이 잘린다. 레일은 지도 높이를 보존한다 |
| 840–1199 | 2단, 레일 확대 | 68px | 32% (840에서 269px) | 68% (503px) | M3 Expanded. 카드가 269px에서도 한 줄 제목·2줄 이름으로 읽힌다 |
| ≥1200 | 2단 + 넓은 레일 | 72px | 32% (1440에서 461px) | 63% (907px) | 데스크톱 기존 대화면을 유지하면서 레일을 추가 |

- 목록 35–40%는 600px에서 210–240px밖에 되지 않아 카드가 세로로 쪼개졌다. **34%**로 시작해 840 이상에서 32%로 줄였다. 지도는 66–68%로 요구 범위(60–65%)보다 약간 넓지만, 실제 가용 폭에서 목록 가독성을 지키는 쪽을 택했다.
- 1440에서는 레일 72px 때문에 지도가 980→907px로 7% 줄었다. 그래도 화면의 63%를 지도가 차지하고, 여행 도구 진입이라는 기능을 얻었다.
- 1200 경계는 레일 폭(68→72)과 목록 폭(432→461)만 바뀐다. 1024와 1440 모두 2단이므로 사용자 경험의 단절은 없다.

## 4. 구현

### 4.1 그리드

`src/styles.css`의 `.editor`가 화면 폭에 따라 `grid-template-columns/areas`를 바꾼다.

```
<600   : 한 컬럼. head, tabs, map(34dvh), list. bnav fixed, sheet fixed
≥600   : 'rail head' 'rail tabs' 'rail list' / 'rail map' → rail + 목록 + 지도
≥840   : rail 68px, 목록 32%
≥1200  : rail 72px
```

- 내비게이션은 기존 `.bnav` DOM을 재사용해 `position: static` 레일로 바꾼다. 하단 내비용 컴포넌트를 새로 만들지 않았다.
- 지도와 목록은 각각 `overflow: auto`로 독립 스크롤한다. 지도는 `min-height: 0`으로 그리드 셀에 갇힌다.
- `100dvh` + `env(safe-area-inset-*)`로 주소창 변화와 노치를 처리한다.

### 4.2 시트 → 사이드 패널

모바일의 `.sheet`를 그대로 두고 넓은 화면에서 열 폭만 바꾼다.

- 600–1439: `.editor.with-sheet`에서 목록 열을 0px로 만들고 시트를 그 자리에 놓는다. 지도 열은 유지된다.
- ≥1440: 목록·시트·지도 3열이 아니라 **시트 + 지도 2열**로 바꿨다. 검색 중에도 지도가 936px를 차지한다(이전 3열 600px).
- `display: none`이 아니라 `visibility` + 0px 열을 써서 입력값·스크롤·포커스 상태를 보존한다.

### 4.3 지도만 크게

`.map-expand` 버튼이 `mapOnly` 상태를 토글한다. `.editor.map-only`는 목록 열을 0px로 만들어 지도가 남는 폭을 모두 쓴다. 840px에서 지도 492→772px, 목록 스크롤 240은 복원 후에도 240이었다. 지도 객체와 카메라는 그대로다.

### 4.4 카드가 좁은 목록에서 깨지는 문제

269px 목록에서 카드의 아이콘·텍스트·동작 버튼이 한 줄에 들어가지 않아 글자가 세로로 쪼개졌다. `.e-list`에 container query를 걸어 **360px 이하**에서 동작 버튼을 카드 아래 줄로 내리고, 제목은 2줄 clamp, 주소는 1줄 ellipsis로 바꿨다.

### 4.5 지도 리사이즈

`src/GoogleMap.tsx`에 `ResizeObserver`를 추가했다. 컨테이너 크기가 바뀌면 `requestAnimationFrame`으로 합쳐 `google.maps.event.trigger(map, 'resize')`만 호출한다. 중심·줌을 다시 잡지 않고, 지도 객체를 새로 만들지 않는다. 기존 `memo(MapCanvas)`도 유지했다.

### 4.6 선택 연동

- 목록 카드 선택 → `selectedResultId` 변경 → 지도 마커 강조.
- 지도 마커 클릭 → 같은 상태 변경 → 목록 카드 강조 + `scrollIntoView({block:'nearest'})`로 해당 카드가 보이게 한다.
- 지도 위 장소 카드는 기존 `PlaceDetail` 오버레이를 그대로 쓴다.

### 4.7 힌지

```css
@media (horizontal-viewport-segments: 2) { /* 세로 접는 선 */
  rail + 목록 = 첫 segment, 지도 = 둘째 segment
}
@media (vertical-viewport-segments: 2) { /* 가로 접는 선 */
  목록 행 = segment 0의 남는 높이, 지도 행 = segment 1 높이
}
```

- 세로 폴드 800×800: rail 0–56, 목록/시트 56–400, 지도 400–800. 경계가 정확히 400이었다.
- 가로 폴드 800×800: 헤더·탭·목록이 215–400, 지도가 400–800. 지도 행을 `env(viewport-segment-height 1 0)`로 잡아 힌지에 걸치지 않는다.
- API를 지원하지 않으면 두 media query가 모두 거짓이라 일반 600/840 규칙으로 떨어진다. JS 분기나 UA 검사는 없다.

## 5. 상태 유지 — 측정

`portfolio/adaptive-check.mjs`가 Playwright에서 700×850 → 840×720으로 뷰포트를 바꾸며 확인했다. 시트는 열린 상태, 검색어 `라멘`, 목록 스크롤 240에서 시작했다.

| 항목 | 결과 |
|---|---|
| 시트 열림 | 유지 (폭 280) |
| 지도 폭 | 492 |
| 검색 입력 | `라멘` 유지 |
| 목록 스크롤 | 240 → 240 |
| 지도 객체 | 동일 (`same: true`) |
| 중심·줌 | 34.66842 / 135.50322, zoom 15 → 동일 |
| Google API 호출 | **0** |
| React가 그리는 영역의 DOM 변경 | **0** |
| 접기/펼치기 중 CLS | **0** |

지도 확장(492→772)에서도 지도 객체·카메라·목록 스크롤이 유지됐다. 카테고리 변경 시 중심·줌을 유지하는 동작은 이전 작업에서 검증됐고, 이번 레이아웃은 그 상태 키(`fitKey = trip.id + ':' + tab`)를 건드리지 않았다.

## 6. 클릭·화면 전환

| 작업 | 이전 (840–1440) | 이후 |
|---|---|---|
| 장소 탐색 열기 | 하단 내비 없음 → `추가` 시트 1탭 (지도 위를 덮음) | 레일 1탭, 목록+지도 동시 |
| 여행 도구 | **진입 경로 없음** | 레일 1탭, 지도 옆 7개 행 |
| 장소 선택 → 지도 확인 | 목록/지도가 같은 화면에 없어 닫고 확인 | 같은 화면에서 카드·마커 동시 강조 |
| 지도만 보기 | 없음 | 버튼 1탭 |

라우트 이동은 없다. 편집 화면 안에서 패널만 바뀐다. 1440에서 검색 패널을 열면 지도 폭은 600(3열 계산) → 936(측정)으로 +56%다.

## 7. 성능

| 지표 | 값 | 근거 |
|---|---|---|
| 지도 재생성 | 0회 | 지도 인스턴스 동일 (측정) |
| 리사이즈 시 Google API 호출 | 0회 | API 카운터 (측정) |
| React 영역 DOM 변경 | 0건 | MutationObserver, 지도 타일 제외 (측정) |
| CLS | 0 | layout-shift observer (측정) |
| 지도 면적 600×800 | 163k → 259k px² (+59%) | DOM rect (측정) |
| 지도 면적 840×720 | 302k → 362k px² (+20%) | DOM rect (측정) |
| 지도 면적 1440×900 | 882k → 816k px² (−7%) | 레일 72px 비용 (측정) |
| 레이아웃 전환 시간(ms) | 미측정 | 프레임 시간·long task를 재지 않았다 |

리사이즈 처리 자체는 CSS Grid가 하고, 지도만 ResizeObserver로 한 프레임에 합쳐 `resize` 이벤트를 보낸다. React 상태를 바꾸지 않아 리렌더가 발생하지 않는다. **"리렌더 0"은 DOM 변경 0을 뜻하며, React 커밋 횟수를 직접 센 것은 아니다.**

## 8. 터치 영역

| 요소 | 크기 |
|---|---|
| 레일 항목 | 52px 높이 (≥600) |
| 지도 아이콘 버튼 | 44×44 |
| 지도 확장 버튼 | 44×44 |
| 카테고리 칩 | 38px 높이 |
| 카드 동작 버튼 | 40px |

48×48을 모든 보조 요소에 적용하지는 못했다. 칩·카드 보조 버튼은 38–40px이고, 주요 내비·지도 조작은 44px 이상이다. 48px로 키우면 600px 목록에서 카드가 다시 깨져 40px를 택했다.

## 9. 검증 범위와 한계

- 9개 뷰포트(320×720, 360×800, 390×844, 600×800, 700×850, 768×1024, 840×720, 1024×768, 1440×900)에서 전후 스크린샷과 DOM 치수를 남겼다: `portfolio/adaptive/{before,after}/`, `metrics.json`.
- 가로·세로 쓰기 방향, 700→840 접기/펼치기, 지도 확장, 힌지 2종을 Playwright로 확인했다.
- **실제 Galaxy Z Fold 기기는 없다.** 힌지는 Chrome CDP `Emulation.setDisplayFeaturesOverride`로 주입했다. 물리 힌지 두께, 접는 각도, 자세 전환 애니메이션, 실제 Chrome Android의 `env()` 값은 검증하지 못했다.
- Playwright 기본 스크린샷은 CDP 힌지 오버레이를 반영하지 않아, 힌지 이미지는 `Page.captureScreenshot`으로 다시 찍었다.
- Google Places 일일 한도가 소진되어 실제 검색 결과·핀 갱신·장소 추가 흐름은 빈 결과 상태로만 확인했다.
- Triple의 대화면 패턴은 공식 자료를 찾지 못했다.

## 관련 페이지

- [지도 장소 카드·검색](../features/map-place-card-and-search.md) — 카메라 유지·검색·시트
- [성능·비용 성과 지표](performance-and-cost-metrics.md) — 측정/계산/추정 등급과 기존 수치
- [여행 지도 초기 위치](map-initial-view.md) — 카메라를 한 번만 잡는 규칙
