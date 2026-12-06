---
title: Google Maps 복구와 지도 아키텍처 잠금
type: concept
updated: 2026-12-06
sources: [src/FallbackMap.tsx, src/FallbackMap.css, src/Editor.tsx, src/Vault.tsx, src/GoogleMap.tsx, src/MapView.tsx, src/lib/mapFallback.ts, src/lib/mapFallback.test.ts, src/places.ts, src/app/api/v1/nearby-pois/route.ts, scripts/check-map.mjs, scripts/map-lock.json, docs/PROJECT_ARCHITECTURE.md, AGENTS.md, DESIGN.md, CLAUDE.md, FREEBUFF.md]
---

# Google Maps 복구와 지도 아키텍처 잠금

## 결론

2026-12-01 현재 PINLOG의 기본이자 **유일한 대화형 지도 Provider는 Google Maps JavaScript API**다.
`src/Editor.tsx`와 `src/Vault.tsx`는 `GoogleMap`을 직접 사용한다. MapLibre·OpenFreeMap·OSM 래스터
렌더러와 지도 이동 시 주변 POI 를 자동 조회하던 경로는 삭제했다. Google Maps 를 사용할 수 없을 때는
오류를 알리고 일정 목록·저장된 좌표·보관함으로 계속 작업하며, 다른 Provider 로 자동 전환하지 않는다.

## 1. 원인

커밋 `7fa9678`(2026-11-30)에서 지도 Provider 가 Google Maps 에서 MapLibre + OpenFreeMap 으로 바뀌었다.

- `Editor.tsx`의 `MapImpl` 이 `GoogleMap` → `VectorMap` 으로 교체됐다.
- `Vault.tsx`도 `VectorMap` 을 직접 사용하게 됐다.
- `Editor` 가 지도 `idle` 마다 `loadNearbyPois(view)` 를 호출하고, 응답을 `.fm-poi` 라벨 레이어로 그렸다.
- `VectorMap` 은 OpenFreeMap Liberty 스타일을 쓰고, WebGL2 실패 시 `FreeMap` OSM 래스터로 자동 폴백했다.
- 지도 이동만으로 `/api/v1/nearby-pois` 가 호출되어 주변 DB 장소가 자동 표시됐다.
- 이 변경은 사용자가 요청한 지도 UI/UX 가 아니었고, Google 기본 POI·마커·카메라 동작과 달랐다.

## 2. 복구 내용

| 항목 | 복구 후 |
|---|---|
| 지도 렌더러 | `GoogleMap` (`google.maps.Map` + `AdvancedMarkerElement`) |
| Editor/Vault | 둘 다 `GoogleMap` 직접 사용, `MapImpl = GoogleMap` |
| 지도 스타일 | 기존 `GOOGLE_MAP_ID`·초기 중심 `34.75, 135.6`·줌 9 |
| 마커 | 일정 번호 핀, 검색 결과, 숙소, 내 위치, 일차별 점선 경로 |
| 카메라 | `fitBounds` 여백 100/56/40/40, 단일 핀 줌 15, fit 최대 줌 16 |
| Google 기본 POI | `clickableIcons: true` 로 네이티브 POI 클릭·정보창 유지 |
| 자동 POI | 지도 이동 시 조회 0회. 일정·숙소·검색·선택 카테고리·명시적 보관함·기존 경로만 표시 |
| 실패 시 | 로딩/오류/빈 상태 분리, 오류 원인·재시도·일정 목록 계속·외부 지도 링크, Provider 자동 전환 없음 |

`MapView`의 `pois`·`selectedPoiKey`·`onPoi`·`onVectorPoi` 계약과 `PoiPin` 타입도 제거했다.
`Editor`의 POI 상세 카드, 후보 선택, POI 저장·일정 추가 경로는 더 이상 존재하지 않는다.

## 3. 유지한 Google API 최적화

지도 렌더러 복구는 장소 데이터 조회 구조를 바꾸지 않았다.

- DB First: 저장 일정·보관함은 `places`·`place_snapshots`·30일 좌표 캐시를 먼저 쓴다.
- 이용 정책 준수 캐싱: Google Place ID·허용된 좌표만 저장하고 상세 콘텐츠는 영구 저장하지 않는다.
- Quota Manager: `withGoogleUsage()`·일/월/사용자 한도·70/90/100% 차단.
- 중복 요청 방지·Debounce·요청 병합: 검색·상세·카테고리 전환의 기존 경로 유지.
- 사용자 소유 스냅샷: `place_snapshots` 로 새로고침·재로그인·다른 기기에서 이름·좌표 복원.
- 좌표 기반 일정: Google 상세 조회가 실패해도 저장 좌표로 마커·동선 최적화.
- 오류·한도 대응: 403·429·네트워크 오류 안내와 재시도, 일정 목록 유지.

`/api/v1/nearby-pois` 는 삭제하지 않았다. 지도 자동 레이어가 아니라, 장소 상세의
`방문이 어려울 때 · 주변 대체 장소`처럼 **사용자가 명시적으로 요청한** 기능만 이 RPC 를 쓴다.

## 4. 삭제한 코드·의존성

- 렌더러: `src/VectorMap.tsx`, `src/FreeMap.tsx`
- 자동 POI: `src/lib/mapPois.ts`, `src/lib/poiLookup.ts`, `src/lib/osmLookup.ts`, `src/poi.ts`,
  `src/poiDisplay.ts`, `src/poiLayout.ts` 와 관련 unit test
- 서버: `src/app/api/v1/poi-lookup/route.ts`
- 자산·도구: `public/maplibre/`, `scripts/copy-maplibre-worker.mjs`, `scripts/bench-map-poi.mjs`,
  `maplibre-gl` 의존성, `predev`/`prebuild` worker 복사, `bench:map`
- 테스트: MapLibre 전용 `map-browser.spec.ts`·`map-poi.spec.ts`, `nearby-pois.json` fixture
- CSS: `.freemap*`, `.fm-poi*`, `.poi-lookup`, `.poi-candidates`, Leaflet 잔여 선택자

OSM 장소 카탈로그(`discovery_places`), PostGIS `nearby_discovery_places` RPC, 수집·추천 데이터,
장소 스냅샷은 지도 렌더러와 독립적이므로 유지한다. DB 삭제·파괴적 Migration 은 하지 않았다.

## 5. 자동 방지 체계

`AGENTS.md`·`DESIGN.md`·`CLAUDE.md`·`FREEBUFF.md` 에 `[MAP ARCHITECTURE LOCK]` 을 두었다.
`npm run map:check` (`npm run check` 에 포함)가 다음을 검사한다.

1. Editor 의 `MapImpl = GoogleMap`, Vault 의 `<GoogleMap>` 사용
2. `google.maps.Map` 초기화, `clickableIcons: true`, Google SDK·`GOOGLE_MAP_ID` 설정
3. `MapProps` 에 자동/벡터 POI 계약이 없음
4. `src/**` 의 금지 Provider 문자열·import·자동 POI 호출·`poiPins`/`selectedPoiKey`
5. `package.json` 의 금지 지도 의존성, `.env.example` 의 금지 환경변수
6. `src/GoogleMap.tsx`·`src/MapView.tsx` 의 SHA-256 지문
7. `AGENTS.md`·`DESIGN.md` 의 MAP LOCK 원문

보호 파일 지문이 바뀌면 검사가 실패한다. 승인된 변경은 `npm run map:lock` 으로 갱신한다.
이 명령은 개발자가 실행할 수 있으므로 **완전한 보안 경계가 아니다.** 검사는 실수·무단 자동 변경을
막는 장치이고, 최종 방어선은 코드 리뷰와 사용자 승인이다. 자세한 우회 가능성은 [issues](../issues.md)에 적는다.

## 6. 지도 초기화 상태와 실패 복구 (2026-12-03)

`GoogleMap`은 지도 초기화를 `loading | ready | error`로 분리하고, 정상 로드 뒤 좌표가 0곳이면
빈 상태 안내를 따로 보여 준다. 이전에는 로딩 중 빈 회색 영역만 있고, 실패하면 오류 문구만 있어
사용자가 재시도하거나 지도 없이 계속할 선택지가 없었다.

| 상태 | 구현 |
|---|---|
| `loading` | `.map-loading` 스피너와 “일정 목록은 아래에서 바로 확인하고 편집할 수 있어요.” 지도 영역 높이는 그대로 둔다. |
| `ready` | Google 지도·커스텀 핀·동선. |
| `ready` + 0곳 | `.map-empty` 안내. 지도 자체는 계속 조작할 수 있다. |
| `error` | `.map-error`에 원인, `다시 시도`, `일정 목록 계속`, `외부 지도 열기`를 제공한다. 오류 카드는 `.e-map` 안에만 있고 `.e-list`를 덮지 않는다. |

- **재시도**: `attempt` state만 증가시키고 지도 DOM은 재사용한다. `map.current`가 이미 있으면
  `google.maps.Map`을 다시 만들지 않는다. 실패한 `loadGoogle()`의 Promise 캐시는 로더가 비우므로
  새 `<script>` 요청이 1회 발생한다.
- **외부 지도**: `src/lib/mapFallback.ts`의 `externalMapUrl()`이 일정 핀·숙소 좌표를 첫 장소→마지막
  장소 길찾기로 바꾼다. 1곳이면 좌표 검색, 0곳이면 Google 지도 홈이다. 경유지는 Google 제한인 9개까지다.
- **목록 계속**: `onContinue` prop이 `#e-list`로 포커스·스크롤한다. Vault처럼 콜백이 없으면
  `.e-list, .vault-list, .vault-main` 중 가까운 목록으로 스크롤한다.
- **선택 동기화**: 기존 `sel` 하나를 그대로 쓴다. 목록 카드 클릭 → `.row.sel` + `.pin.sel`,
  지도 핀 클릭 → `setSel` + 해당 행 스크롤. 상세 카드가 열려도 선택 상태는 유지된다.
- **함정**: 루트 클래스를 `map-` + 상태로 만들면 `map-error`가 오류 카드 선택자와 충돌해
  지도 루트에 오류 카드 스타일(absolute inset)이 적용됐다. `is-error`로 분리해 해결했다.

검증(2026-12-03, 게스트 390×844):

- 정상 0·1·2곳: 1곳은 `ready`·핀 1개·오류 0개·목록 1행·URL 유지, 2곳은 핀 2개와 목록↔지도 선택 동기화.
- 목록→지도·지도→목록 실제 마우스 클릭 모두 같은 장소를 선택.
- 로딩 2.5초 지연: 스피너 표시, 지도 영역 높이 287px → 287px(차이 0).
- SDK 403: 오류 원인·복구 버튼 3개 표시, 재시도 시 Google 요청 1→2회, 목록 계속 시 `#e-list` 포커스·`scrollY 405`.
- SDK 403 중 편집: 오류 카드를 유지한 채 순서 `a,b → b,a`, 첫 항목 2일차 이동(`1일차 a`, `2일차 b`)이 게스트 저장에 반영되고 URL도 유지됨.
- 1차 SDK 로드를 abort한 뒤 재시도: `error → ready`, 오류 카드 0개, 핀 1개, `.gm-style` 1개(지도 중복 생성 없음).
- 빈 일정: 지도 로드 후 `.map-empty` 안내.
- `npm run check` 301/301(design 11, map 10, ECC 9, tsc 0), `npm run build` 성공.

**2026-12-03 보강.** Google Demo Key 쿼터가 소진된 상태에서 `AdvancedMarkerElement` 생성 중 SDK 내부 예외가
React 루트까지 전파되어 일정 화면 전체가 “This page couldn’t load”가 되는 경로를 재현했다. 마커 다시 그리기를
`try/catch`로 격리하고 부분 마커를 정리한 뒤 `error` 상태로 전환하도록 했다. 지도 오류 카드가 열린 장소
상세 카드를 가리지 않도록 상세 카드의 z-index도 오류 카드보다 위로 올렸다. Provider·마커 정책·카메라
동작은 바꾸지 않았고, 승인된 오류 격리 변경으로 `npm run map:lock` 지문을 갱신했다. Google 403·429·abort
회귀는 `google-offline.spec.ts` 1/1로 통과했다. 실제 정상 타일은 쿼터 소진으로 미확인이다.

## 7. 검증 (2026-12-01)

- `npm run check`: design 11/0/0, map 10/0, ECC 9/0/0, `tsc` 0, unit **273/273**.
- `npm run build`: 성공, 18 routes. `/api/v1/poi-lookup`은 목록에서 사라졌고 `/api/v1/nearby-pois`는 남았다.
- `npm run map:check`: 통과 10개. 의도적 위반 테스트에서 `MapImpl = FreeMap` 변조와
  `loadPois(v)` 호출 파일 주입이 각각 실패했고, 원복 후 다시 통과했다.
- `tests/e2e/map-google.spec.ts`: desktop/mobile 2/2. Google 타일·`.gm-style`, 일정 핀 20·숙소 핀 2,
  Polyline 존재, 데스크톱 카테고리 변경 후 중심·줌 유지, 동선 최적화 적용 후 재렌더,
  344/673/841 Fold 유지, 금지 Provider·자동 POI 요청 0회.
- `tests/e2e/google-offline.spec.ts`: desktop/mobile 2/2. Google 403·429·네트워크 abort 에서
  오류 안내·일정 유지·금지 Provider 요청 0회.
- `tests/e2e/offline-cache.spec.ts`의 지도 장애 1/1, `flow.spec.ts` 1/1(검색·일정 추가·순서·복원),
  `award-filters.spec.ts` 1/1(`지도에서 보기`), `design-rich.spec.ts` 지도 fixture 1/1.
- 브라우저 화면: Playwright 스크린샷에서 Google 지도 타일·라벨·일정 번호 핀·일차 경로가 실제로 보였다.
  Desktop Preview 탭은 배경 탭(`document.hidden`)이라 Google Maps 가 렌더를 보류했으므로,
  실제 렌더 검증은 visible headless Chromium 에서 수행했다.

### 미검증·한계

- **Google 기본 POI 클릭**: `clickableIcons: true` 와 소스 가드는 적용했지만, 좌표를 계산해 클릭한
  자동 probe 에서 `.gm-style-iw` 정보창을 재현하지 못했다. 앱 마커가 클릭을 가로챈 경우가 있어
  자동화로 통과를 선언하지 않는다. 실제 키·마우스로 직접 확인해야 한다.
- **모바일 동선 최적화 적용**: 모바일 fixture 에서 하단 내비가 시트 하단 적용 버튼을 가려 클릭이
  차단됐다. 지도·핀은 mobile 390/344/673/841 에서 확인했고, 최적화 적용은 desktop 에서만 확인했다.
- **Google 실제 쿼터 소진**: 403·429 는 Playwright route 로 모사했다. 실제 Google Cloud 일일 쿼터·
  결제 계정 상태를 소진시키지 않았다.
- **지도 없이 핀**: Google 지도 장애 시 의도적으로 지도 마커를 그리지 않는다. 일정 목록·좌표·보관함은 남는다.

## 예외: Google 실패 시 대체 지도 (2026-12-06, 사용자 승인)
- 사용자 요청("대체 지도 진행")으로 잠금 규칙에 예외를 하나 두었다. **Google 지도가 오류 상태이고 표시할 좌표가 있을 때만** `src/FallbackMap.tsx`(Leaflet + OpenStreetMap 타일)로 저장 좌표의 일정 번호 핀·일차별 점선 동선·숙소·검색 결과를 그린다. 정상일 때는 항상 Google 지도다.
- 구조: `GoogleMap.tsx` 오류 분기에서 `next/dynamic` 으로만 불러온다 → Leaflet(운영 빌드 약 150KB 청크)은 평소 번들에 없다. 좌표가 없으면 기존 오류 카드(다시 시도·일정 목록 계속·외부 지도).
- 안내: 지도 아래쪽 `.map-state.is-fallback`(원인, Google 지도 다시 시도, 외부 지도, 안내 닫기). 모바일에서 안내가 핀을 가려 "안내 닫기"를 두었다.
- 마커는 기존 `pinHtml/stayHtml/rpinHtml` 을 그대로 쓰고 `src/FallbackMap.css` 의 `translate: -50% -50%` 로 원 중심을 좌표에 맞춘다(`.pin.sel` 의 transform 과 충돌하지 않음). 확대 버튼은 axe target-size 위반이라 끔(휠·핀치·키보드 확대).
- 검사: `scripts/check-map.mjs` 는 Leaflet·OSM 타일을 `src/FallbackMap.tsx`·`src/FallbackMap.css`, 의존성 `leaflet`·`@types/leaflet` 에만 허용하고, GoogleMap 오류 분기의 dynamic import 만 허용한다. MapLibre·OpenFreeMap·자동 POI 금지는 그대로.
- 한계: Google Places 로 얻은 좌표를 비 Google 지도에 표시하는 것은 Google 약관 위반 소지가 있다([대안 검토](map-api-alternatives.md)). 개인 비영리 앱이라는 전제에서 사용자가 승인했다. OSM 타일 정책상 출처 표기가 필수이며 대량 사용은 안 된다. 대체 지도에는 장소 검색·Google POI 클릭이 없다.
- 근거: E2E `tests/e2e/google-offline.spec.ts`(403·429·네트워크 → 핀 2개·안내·재시도·핀 클릭), `map-auth-failure.spec.ts`(gm_authFailure → 대체 지도), `offline-cache.spec.ts`(좌표 없음 → 오류 카드).
