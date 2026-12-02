---
title: Google Maps 복구와 지도 아키텍처 잠금
type: concept
updated: 2026-12-01
sources: [src/Editor.tsx, src/Vault.tsx, src/GoogleMap.tsx, src/MapView.tsx, src/places.ts, src/app/api/v1/nearby-pois/route.ts, scripts/check-map.mjs, scripts/map-lock.json, AGENTS.md, DESIGN.md, CLAUDE.md, FREEBUFF.md]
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
| 실패 시 | Google 지도 오류 안내 + 일정 목록 편집·길찾기 링크 유지, Provider 자동 전환 없음 |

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

## 6. 검증 (2026-12-01)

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
