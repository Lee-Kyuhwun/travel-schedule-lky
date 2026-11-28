---
title: 폴더블·대화면 적응형 레이아웃
type: concept
updated: 2026-11-28
sources: [src/styles.css, src/Editor.tsx, src/Sheet.tsx, src/SearchControls.tsx, src/Vault.tsx, src/GoogleMap.tsx, wiki/artifacts/adaptive/metrics.json, wiki/artifacts/adaptive/check.json, wiki/artifacts/adaptive/index.html]
---

# 폴더블·대화면 적응형 레이아웃

폴더블을 펼친 화면과 태블릿에서 **지도와 장소 목록을 동시에** 쓰도록 PINLOG 편집 화면을 다시 짠 작업이다. 일반 폰·접힌 외부 화면의 모바일 레이아웃은 그대로 두고, 가용 폭에 따라 레이아웃 자체를 바꾼다. 기기명·User-Agent는 보지 않는다.

## 1. 한눈에

| 항목 | 이전 | 이후 |
|---|---|---|
| 600–1439px 내비 | 하단 내비(≥680 숨김) 또는 없음 | 56/68px **내비게이션 레일** |
| 지도 + 목록 | 700px 미만 세로 스택, 680px부터 50:50 | 600px부터 **목록 35–40% + 지도 60–65%** (레일 제외) |
| 장소 탐색 | 지도 위 검색 + 목록/지도 위를 덮는 패널 | 넓은 화면 **왼쪽 검색·카테고리·결과 / 오른쪽 지도** |
| 보관함 | 지도 아래 목록(단일 컬럼) | ≥840px **왼쪽 필터·목록 / 오른쪽 지도** |
| 바로가기 | 좁은 목록 열에서 가로로 잘림 | 600–1199px 숨김(레일 여행 도구로 이동), ≥1200px 줄바꿈 |
| 지도만 보기 | 없음 | 목록 열 0px, 지도 492→772px (840) |
| 여행 도구 | 840px 이상에서 진입 경로 없음 | 레일에서 **1탭**, 지도 옆 7개 목록 |
| 폴드 힌지 | 없음 | 가로/세로 segment에 패널 정렬 |
| 화면 전환 시 API | — | **0회**, 지도 객체·카메라 유지 (측정) |

## 2. 조사한 자료와 적용

| 자료 | 확인한 내용 | PINLOG 적용 |
|---|---|---|
| [Android canonical layouts](https://developer.android.com/develop/adaptive-apps/guides/canonical-layouts) | list-detail, supporting pane, feed. expanded 폭에서 목록과 상세를 동시에, 좁아지면 상세를 유지하고 목록을 숨긴다 | 일정 목록 + 지도 = list-detail. 검색 목록 + 지도 = supporting pane |
| [Android foldables](https://developer.android.com/develop/adaptive-apps/guides/foldables/learn-about-foldables) | 펼친 가로 화면은 태블릿과 같아 2-pane + navigation rail이 잘 맞고, 접으면 단일 컬럼 + bottom nav가 자연스럽다 | 접힘/일반 폰은 기존 bottom nav, 펼침은 rail + 2-pane |
| [Material 3](https://m3.material.io/) breakpoints | Compact <600, Medium 600–839, Expanded 840–1199, Large 1200+ | 600/840/1200을 1차 후보로 두고 콘텐츠 폭으로 재조정 |
| [MDN Viewport Segments API](https://developer.mozilla.org/en-US/docs/Web/API/Viewport_segments_API) | `horizontal-viewport-segments`, `vertical-viewport-segments` media query와 `viewport-segment-*` env | 지원 시에만 힌지 기준으로 패널을 나눔 |
| [Chrome 138 viewport segments](https://developer.chrome.com/blog/viewport-segments-api-shipped) | Chrome 138+에서 사용 가능, 미지원 브라우저는 일반 미디어 쿼리로 폴백 | 기능 감지 없이 CSS만으로 점진 강화 |
| [Surface Duo 대화면 패턴](https://devblogs.microsoft.com/surface-duo/large-screen-design-patterns) | list+map dual view: 목록 선택이 지도 핀을 바꾸고, 지도는 패널 밖으로 넘치지 않게 clip | 목록↔마커 선택 동기화, 지도는 자기 그리드 셀 안에서만 렌더 |
| [Airbnb map platform](https://www.adamshutsa.com/map-platform), [지도 UI 가이드](https://www.perpetualny.com/blog/incorporating-maps-into-your-app-a-practical-designers-guide) | 넓은 화면은 지도와 리스트를 나란히, 좁은 화면은 지도 전체 화면 토글 | 지도 확장 버튼 + 좁은 화면은 기존 바텀시트 |
| Google Maps 장소 검색 | 검색 결과 사이드바 + 지도 | 탐색 시 좌측 검색 패널 + 우측 지도 |

Triple은 넓은 화면 UI를 설명하는 공식 문서를 찾지 못해 디자인 근거로 쓰지 않았다. Airbnb·Google Maps도 공식 디자인 스펙 문서가 아니라 공개된 화면·사례 글을 참고했다.

## 3. Breakpoint 선정

600/840/1200을 그대로 쓰지 않고, **목록 카드가 읽히는 최소 폭**과 **지도 하단 Google 로고·저작권이 가려지지 않는 높이**를 기준으로 실제 값을 정했다. 비율은 내비게이션 레일을 제외한 콘텐츠 영역에서 계산했다.

| 구간 | 레이아웃 | 레일 | 목록 | 지도 | 근거 |
|---|---|---|---|---|---|
| <600 | 단일 컬럼, 지도 위·목록 아래, 하단 내비, 바텀시트 | — | 100% | 100% (높이 34dvh) | 접힌 폰·일반 폰. 기존 동작 유지 |
| 600–839 | 2단, 하단 내비 대신 레일 | 56px | 220–276px (36.7–40.4%) | 324–451px (59.6–63.3%) | 600에서 하단 내비를 쓰면 지도 하단 80px가 가려져 Google attribution이 잘린다. 레일은 지도 높이를 보존한다 |
| 840–1199 | 2단, 레일 확대 | 68px | 281–343px (35.9–36.4%) | 491–613px (63.6–64.1%) | M3 Expanded. 카드가 281px에서도 한 줄 제목·2줄 이름으로 읽힌다 |
| ≥1200 | 2단 + 넓은 레일 | 72px | 402–480px (35.1–35.6%) | 888px 내외 (64.4–64.9%) | 데스크톱 기존 대화면을 유지하면서 레일을 추가 |

- 목록 35–40%·지도 60–65%를 **레일 제외 콘텐츠 영역** 기준으로 맞췄다. 840px: 281/491, 1024px: 343/613, 1440px: 480/888.
- 600px에서 목록을 220px 아래로 줄이면 카드 제목이 세로로 쪼개져 220px를 최소로 두었다. 그래서 600px만 목록 40.4%로 범위 상단에 붙는다.
- 1440px 전체 폭 기준으로는 레일 72px(5%), 목록 480px(33.3%), 지도 888px(61.7%)다. 기존 지도 980px보다 9.4% 줄었지만, 요구 범위 60–65% 안에 들어오고 레일로 여행 도구 진입을 얻었다.
- 1200 경계는 레일 폭(68→72)과 목록 상한(460→480)만 바뀐다. 1024와 1440 모두 2단이므로 사용자 경험의 단절은 없다.

## 4. 구현

### 4.1 그리드

`src/styles.css`의 `.editor`가 화면 폭에 따라 `grid-template-columns/areas`를 바꾼다.

```
<600   : 한 컬럼. head, tabs, map(34dvh), list. bnav fixed, sheet fixed
≥600   : 'rail head' 'rail tabs' 'rail list' / 'rail map' → rail + 목록 + 지도
≥840   : rail 68px, 목록 33.5% (레일 제외 36%)
≥1200  : rail 72px, 목록 상한 480px
```

- 내비게이션은 기존 `.bnav` DOM을 재사용해 `position: static` 레일로 바꾼다. 하단 내비용 컴포넌트를 새로 만들지 않았다.
- 지도와 목록은 각각 `overflow: auto`로 독립 스크롤한다. 지도는 `min-height: 0`으로 그리드 셀에 갇힌다.
- `100dvh` + `env(safe-area-inset-*)`로 주소창 변화와 노치를 처리한다.

### 4.2 검색이 왼쪽으로 — supporting pane

`src/SearchControls.tsx`의 같은 `PlaceSearchForm`·`CategoryChips`를 지도 오버레이와 결과 패널이 공유한다. `Editor`가 `q`·`cat` 상태를 소유하므로 두 곳의 입력이 같은 값이다.

- `screen=explore && sheet=add/place && !mapOnly`이면 `.show-pane-search`가 붙는다.
- ≥600px에서 지도 위 검색·카테고리 칩을 숨기고, 결과 시트 상단에 검색과 카테고리를 둔다. 지도에는 내 위치·지도 확대 버튼만 남는다.
- 600–999px는 좌측이 240–343px로 좁아 카테고리를 한 줄 `<select>`로, ≥1000px는 칩으로 보여준다.
- <600px는 `.pane-filters`를 숨기고 기존 지도 위 검색 + 하단 시트를 그대로 쓴다. 입력값·카테고리는 같은 상태라 접기/펼치기에서 바뀌지 않는다.
- 600–999px에서 추가 탭 4개는 2×2, 결과/Hot Pepper/보관함 탭은 3등분해 글자 단위 줄바꿈과 잘림을 없앴다.

### 4.3 사이드 패널 (시트)

모바일의 `.sheet`를 그대로 두고 넓은 화면에서 열 폭만 바꾼다.

- ≥600: `rail | minmax(240px, 36%) | 1fr`; ≥840: `rail | clamp(280px, 30%, 420px) | 1fr`; ≥1200: `rail | clamp(320px, 30%, 440px) | 1fr`.
- 시트는 목록과 같은 열에 겹쳐 그려지고 지도 열은 줄이지 않는다. 목록은 DOM에 남아 스크롤·포커스가 보존된다.
- 840px 기준 시트 280px, 지도 492px. 1440px 기준 시트 432px, 지도 936px.
- `display:none`이 아니라 시트를 겹치는 방식이라 입력 중인 폼이 리셋되지 않는다.

### 4.4 지도만 크게

`.map-expand` 버튼이 `mapOnly` 상태를 토글한다. `.editor.map-only`는 목록 열을 0px로 만들어 지도가 남는 폭을 모두 쓴다. 840px에서 지도 492→772px, 목록 스크롤 240은 복원 후에도 240이었다. 지도 객체와 카메라는 그대로다. `mapOnly`에서는 검색 패널이 숨겨지므로 지도 위 검색이 다시 나타난다.

### 4.5 보관함 목록-상세

`src/Vault.tsx`를 `.vault-body`(지도 + `.vault-side`)로 묶었다.

- 모바일: 지도(46dvh) → 카테고리·컬렉션 칩 → 목록. 기존 순서 유지.
- ≥840px: 화면 높이를 `100dvh`로 두고 `clamp(300px, 36%, 460px) | 1fr` 2단. 왼쪽 필터·목록은 독립 스크롤, 오른쪽 지도는 남는 높이를 모두 쓴다. 840px 측정: 왼쪽 300px, 지도 496px.
- 상세 카드는 지도 위쪽에 띄워 Google 로고·저작권(하단)을 가리지 않는다.
- 보관함 칩은 가로 스크롤 대신 줄바꿈한다.

### 4.6 좁은 목록의 카드·바로가기

- `.e-list`에 container query를 걸어 **360px 이하**에서 동작 버튼을 카드 아래 줄로 내리고, 제목은 2줄 clamp, 주소는 1줄 ellipsis로 바꿨다.
- 600–1199px에서는 바로가기(항공권·숙소·준비물…)가 좁은 목록 열에서 잘려 600–1199px에서 숨긴다. 같은 기능은 레일의 **여행 도구**에 모두 있다. ≥1200px에서는 줄바꿈해 잘림을 없앤다.
- 지도 카테고리 칩은 600–999px에서도 한 줄 가로 스크롤 대신 여러 줄로 접는다.
- 600–999px의 카테고리는 검색 패널 안에서 `<select>`를 써서 세로 공간을 아낀다.

### 4.7 지도 리사이즈

`src/GoogleMap.tsx`에 `ResizeObserver`가 있다. 컨테이너 크기가 바뀌면 `requestAnimationFrame`으로 합쳐 `google.maps.event.trigger(map, 'resize')`만 호출한다. 중심·줌을 다시 잡지 않고, 지도 객체를 새로 만들지 않는다. 기존 `memo(MapCanvas)`도 유지했다.

### 4.8 선택 연동

- 목록 카드 선택 → `selectedResultId` 변경 → 지도 마커 강조.
- 지도 마커 클릭 → 같은 상태 변경 → 목록 카드 강조 + `scrollIntoView({block:'nearest'})`로 해당 카드가 보이게 한다.
- 지도 위 장소 카드는 기존 `PlaceDetail` 오버레이를 그대로 쓴다.

### 4.9 힌지

```css
@media (horizontal-viewport-segments: 2) { /* 세로 접는 선 */
  rail + 목록 = 첫 segment, 지도 = 둘째 segment
}
@media (vertical-viewport-segments: 2) { /* 가로 접는 선 */
  목록 행 = segment 0의 남는 높이, 지도 행 = segment 1 높이
}
```

- 세로 폴드 800×800: rail 0–56, 목록/시트 56–400, 지도 400–800. 경계가 정확히 400이었다.
- 가로 폴드 800×800: 헤더·탭·목록이 167–400, 지도가 400–800. 지도 행을 `env(viewport-segment-height 1 0)`로 잡아 힌지에 걸치지 않는다.
- API를 지원하지 않으면 두 media query가 모두 거짓이라 일반 600/840 규칙으로 떨어진다. JS 분기나 UA 검사는 없다.

### 4.10 터치·뷰포트

- 넓은 화면 아이콘 48×48, 지도 검색 입력·버튼 48px, 레일 항목 52px, 기본 `.btn` 44px.
- 모바일 입력 44px, 아이콘 44×44, 기본 `.btn` 40px. 카테고리 칩 40px, 카드 동작 44px.
- 48px를 모든 인라인 링크·칩에 적용하지는 못했다. 자동 측정에서 44px 미만 interactive는 320–390px 59개, 600px 71개, 840px 68개다(주로 텍스트 링크·칩·작은 보조 버튼).

## 5. 상태 유지 — 측정

Playwright에서 700×850 → 840×720으로 뷰포트를 바꾸며 확인했다. 시트는 장소 탐색 상태, 검색어 `라멘`, 목록 스크롤 240에서 시작했다.

| 항목 | 결과 |
|---|---|
| 시트 열림 | 유지 (폭 280) |
| 지도 폭 | 492 |
| 검색 입력 | `라멘` 유지 (좌측 패널 입력) |
| 카테고리 | `restaurant` 유지, 840px에서 `<select>`로 표시 |
| 목록 스크롤 | 240 → 240 |
| 지도 객체 | 동일 (`same: true`) |
| 중심·줌 | 34.66865 / 135.50310, zoom 15 → 동일 |
| Google API 호출 | **0** |
| React 커밋 | **0** (DevTools hook 으로 직접 카운트) |
| React가 그리는 영역의 DOM 변경 | **0** |
| 접기/펼치기 중 CLS | **0** |
| 레이아웃 전환 시간 | **34.6–40.4ms** (2회 측정, Playwright 왕복 포함 상한, 2 rAF) |

지도 확장(492→772)에서도 지도 객체·카메라·목록 스크롤이 유지됐다. 접힌 폰 390×844에서 탐색 패널·검색어 `라멘`을 연 뒤 700×850으로 다시 펼쳐도 시트 열림, 검색어, 카테고리 `restaurant`, 지도 객체·카메라가 유지됐고 Google 호출·React 커밋은 0이었다. 카테고리 변경 시 중심·줌을 유지하는 동작은 이전 작업에서 검증됐고, 이번 레이아웃은 그 상태 키(`fitKey = trip.id + ':' + tab`)를 건드리지 않았다.

## 6. 클릭·화면 전환

| 작업 | 이전 (840–1440) | 이후 |
|---|---|---|
| 장소 탐색 열기 | 하단 내비 없음 → `추가` 시트 1탭 (지도 위를 덮음) | 레일 1탭, 왼쪽 검색·결과 + 오른쪽 지도 |
| 여행 도구 | **진입 경로 없음** | 레일 1탭, 지도 옆 7개 행 |
| 장소 선택 → 지도 확인 | 목록/지도가 같은 화면에 없어 닫고 확인 | 같은 화면에서 카드·마커 동시 강조 |
| 숙소·항공권 | 좁은 목록에서 바로가기 잘림 | 레일 여행 도구 1탭 → 시트(지도 유지) |
| 지도만 보기 | 없음 | 버튼 1탭 |

라우트 이동은 없다. 편집 화면 안에서 패널만 바뀐다. 1440에서 검색 패널을 열면 지도 폭은 936px를 유지한다.

## 7. 성과

### 7.1 화면 공간

| Viewport | 지도 면적 이전 | 이후 | 변화 | 비고 |
|---|---|---|---|---|
| 600×800 | 600×272 = 163,200 | 324×800 = 259,200 | **+58.8%** | 세로 스택 → 2단 |
| 700×850 | 350×850 = 297,500 | 406×850 = 345,100 | **+16.0%** | 50:50 → 목록 37 / 지도 63 |
| 840×720 | 420×720 = 302,400 | 491×720 = 353,520 | **+16.9%** | 레일 + 2단 |
| 1024×768 | 512×768 = 393,216 | 613×768 = 470,784 | **+19.7%** | 2단 |
| 1440×900 | 980×900 = 882,000 | 888×900 = 799,200 | **−9.4%** | 레일 72px + 목록 480px, 지도는 전체의 61.7% |

### 7.2 성능·API

| 지표 | 값 | 근거 |
|---|---|---|
| 지도 재생성 | 0회 | 지도 인스턴스 동일 (측정) |
| 리사이즈 시 Google API 호출 | 0회 | API 카운터 (측정) |
| 접기/펼치기 시 React 커밋 | 0회 | DevTools hook 카운트 (측정) |
| React 영역 DOM 변경 | 0건 | MutationObserver, 지도 타일 제외 (측정) |
| CLS | 0 | layout-shift observer (측정) |
| 레이아웃 전환 | 34.6–40.4ms | 2 rAF까지, Playwright 왕복 포함 상한 (2회 측정) |

리사이즈 처리 자체는 CSS Grid가 하고, 지도만 ResizeObserver로 한 프레임에 합쳐 `resize` 이벤트를 보낸다. React 상태를 바꾸지 않아 커밋이 발생하지 않는다.

## 8. 검증 범위와 한계

- 9개 뷰포트(320×720, 360×800, 390×844, 600×800, 700×850, 768×1024, 840×720, 1024×768, 1440×900)에서 전후 스크린샷과 DOM 치수를 남겼다. 측정값은 `wiki/artifacts/adaptive/metrics.json`, 비교 갤러리는 `wiki/artifacts/adaptive/index.html`에 보관했다.
- 가로·세로 쓰기 방향, 700→840 접기/펼치기, 지도 확장, 힌지 2종, 보관함 2단을 Playwright로 확인했다. `documentElement.scrollWidth - clientWidth`는 모든 기본 뷰포트에서 0이었다.
- **실제 Galaxy Z Fold 기기는 없다.** 힌지는 Chrome CDP `Emulation.setDisplayFeaturesOverride`로 주입했다. 물리 힌지 두께, 접는 각도, 자세 전환 애니메이션, 실제 Chrome Android의 `env()` 값은 검증하지 못했다.
- Playwright 기본 스크린샷은 CDP 힌지 오버레이를 반영하지 않아, 힌지 이미지는 `Page.captureScreenshot`으로 다시 찍었다.
- Google Places 일일 한도가 소진되어 실제 검색 결과·핀 갱신·장소 추가 흐름은 빈 결과 상태로만 확인했다. 마지막 재검증 중에는 **Google Maps JavaScript 2D 일일 할당량**도 소진되어 지도가 부분 타일을 그린 뒤 오류 상태로 바뀌었다. 600×800의 정상 지도 캡처는 소진 전에 찍은 것이며, 이는 레이아웃 문제가 아니라 Demo Key 사용량 한계다.
- Triple의 대화면 패턴은 공식 자료를 찾지 못했다.
- 44px 미만 보조 요소는 남아 있다. 48px 목표를 모든 곳에 적용했다고 말할 수 없다.

## 관련 페이지

- [지도 장소 카드·검색](../features/map-place-card-and-search.md) — 카메라 유지·검색·시트
- [보관함과 지도 연동](../features/vault-map.md) — 저장 장소 목록-상세
- [적응형 갤러리 스냅샷](../sources/adaptive-gallery-snapshot.md) — Wiki에 보관한 HTML·미리보기·측정 JSON과 원본 링크
- [성능·비용 성과 지표](performance-and-cost-metrics.md) — 측정/계산/추정 등급과 기존 수치
- [여행 지도 초기 위치](map-initial-view.md) — 카메라를 한 번만 잡는 규칙
