---
title: 추천 장소의 '지도에서 보기'와 좌표 폴백
type: feature
updated: 2026-12-07
sources: [src/lib/mapFocus.ts, src/App.tsx, src/Editor.tsx, src/TripHome.tsx, src/Vault.tsx, src/places.ts, src/GoogleMap.tsx, src/lib/placeCoordCache.ts, src/lib/placeCoord.ts, src/PlaceDetail.tsx, src/logic.test.ts]
---

# 추천 장소의 '지도에서 보기'와 좌표 폴백

간사이 맛집 목록의 여러 장소를 한 번에 보는 기능은 패키지에 이미 있는 좌표를 검색 결과 핀으로 전달한다. 목록에서 명시적으로 열 때만 동작하며, 아래의 단일 장소 지도 이동과 같은 Google 지도 컴포넌트를 사용한다. [맛집 목록의 지도 보기](kansai-gourmet-package.md#2026-12-07-맛집-목록의-지도-보기).

## 증상과 실제 원인
Google Places GetPlace 일일 한도가 소진돼 여행 홈 추천 장소의 상세가 `error` 인 상태에서 `지도에서 보기`를 눌러도, 지도 탐색 탭으로만 이동하고 **중심 이동·마커 강조·선택 카드가 모두 일어나지 않았다**.

원인은 `src/Editor.tsx` 의 기존 `homeShown` effect였다.

```tsx
const p = infoOf(get(showPlaceId))
if (!p) return // 정보가 아직 없으면 다음 렌더에서 다시 시도한다
```

- `showPlaceId` 는 Place ID 문자열 하나뿐이라 추천 데이터의 위도·경도를 지도 화면까지 전달하지 못했다.
- `GetPlace` 가 429/한도 오류로 끝나면 `infoOf('error')` 는 `null` 이므로 위 effect가 **아무 상태도 바꾸지 않고 반환**했다. `setFocus`, `setSel`, `setExplore` 가 모두 실행되지 않았다.
- effect가 다시 실행되려면 `get` 이나 `showPlaceId` 가 바뀌어야 하는데, 추천 장소가 일정에 없으면 `ensure(ids)` 의 `ids` 에도 포함되지 않아 상세 조회 자체를 재시도하지 않았다.
- `Info`/`PlaceDetail` 의 사진·평점·영업시간과 지도 이동이 같은 `PlaceInfo` 에 묶여 있었다. 부가 상세 조회 실패가 지도 기능까지 막은 것이다.
- 지도 초기화 전 요청은 `GoogleMap` 의 `[ready, focus?.key]` effect가 보존하고 있었지만, 애초에 `focus` 가 설정되지 않아 무관했다.

## 기존 데이터 흐름 (수정 전)
1. `TripHome` 카드 탭 → `resolveSpot()` 이 Place ID를 확보하고 `PlaceDetail` 을 연다(필요 시 Text Search/GetPlace).
2. `지도에서 보기` → `onOpenMap('plan', placeId)` → `App` 의 `showPlace` ref(string) → `#/trip/<id>/plan`.
3. `Editor` 마운트 → `ensure(ids)` 는 **일정·숙소 ID만** 조회한다. 추천 장소가 일정에 없으면 대상이 아니다.
4. `homeShown` 이 런타임 캐시의 `PlaceInfo` 를 찾는다. 한도 소진으로 `error` 이면 `null` → 조기 반환.
5. 지도는 초기 위치(도시/첫 일정/숙소)에 머물고, 선택 카드·강조 마커가 없다.

## 수정한 지도 이동 방식
### 1) 공통 target과 좌표 해석
`src/lib/mapFocus.ts` 에 화면이 넘기는 최소 타입과 순수 함수를 두었다.

- `MapPlaceTarget = { id, lat?, lng?, name? }`
- `coordOfTarget(target, info, cached)` 우선순위: **런타임 PlaceInfo → Supabase L2 좌표(30일) → 화면이 넘긴 추천 좌표**. `place_id` 와 위·경도 범위를 검증하고, 모두 없거나 잘못되면 `null`.
- `resolveMapFocus()` 는 좌표와 표시 이름을 확정한다. 좌표가 없으면 `null` 이라 호출부가 엉뚱한 위치로 이동하지 않는다.
- `placeInfoOfFocus()` 는 상세가 없을 때 이름·좌표만 담은 최소 `PlaceInfo` 를 만든다. `PlaceDetail` 의 카드·저장·일정 추가 UI를 그대로 재사용한다.

### 2) 여행 홈 → 지도 화면
- `TripHome` `mapTarget()` 이 `info ?? spot` 의 좌표와 `spot.ko ?? info.name` 을 함께 넘긴다. 추천 카드가 이미 가진 좌표를 버리지 않는다.
- `App` 의 `showPlace` ref 타입을 `MapPlaceTarget` 로 바꾸고, `Editor` 가 요청을 한 번 소비한 뒤 `onShowPlaceDone` 으로 비운다. 같은 장소가 다음 방문에 재실행되지 않는다.
- `Editor` 는 `focusTarget` 을 화면 수명 동안 유지하고, L2 조회 ID에 대상 ID를 포함한다. 상세·캐시·추천 좌표 중 하나라도 있으면 즉시 `setFocus({ points: [coord] })` 한다.
- 대상이 일정에 있으면 해당 항목을 선택한다. 이미 일차 탭을 보고 있었다면 그 일차 탭으로 맞추고, `전체` 탭이면 전체 일정에서 선택해 불필요한 탭 전환을 하지 않는다. 일정에 없으면 탐색 결과 1건으로 넣어 기존 상세 카드와 일정 추가 폼을 쓴다. 상세가 없으면 `placeInfoOfFocus` 로 최소 카드를 만든다.
- Place ID만 있고 좌표가 전혀 없을 때만, L2 조회가 끝난 뒤 `ensure([id])` 로 상세를 **한 번** 시도한다. 그마저 `error` 이면 지도 위에 좌표를 확인할 수 없다는 안내를 띄운다.

### 3) 카테고리 필터와 카메라 정책
- `results` 는 `openOnly` 필터와 무관하게 `selResult` 를 강제로 포함한다. 사용자가 직접 고른 장소가 영업 여부 미확인 때문에 사라지지 않는다.
- `Editor` 의 `fitKey` 는 `trip.id:tab` 뿐이다. 카테고리 변경은 `setFocus` 를 호출하지 않고 마커만 갱신한다.
- `VaultScreen` 도 같은 `resolveMapFocus` 로 L2 좌표 마커·상세 카드를 만들고, 최초 결과가 들어올 때만 fit 한다(`vault:fitted`). 카테고리 변경은 중심·확대를 유지한다.
- `GoogleMap` 은 수정하지 않았다. `ready` 가 false일 때 들어온 `focus` 는 `ready` 가 true가 될 때 같은 `focus.key` 로 적용되므로 초기화 전 요청이 유실되지 않는다. 한 점이면 `setCenter` + `setZoom(15)`.

### 4) 화면별 적용
- 여행 홈 추천 상세·추가 완료 토스트, `Editor` 의 상세 카드·일차별 일정, 보관함: `MapPlaceTarget`/`resolveMapFocus` 공통 경로.
- 장소 탐색 결과: 텍스트 검색은 기존처럼 결과에 맞춰 이동하고, 카테고리 주변 검색은 이동하지 않는다. 선택 결과는 필터와 무관하게 핀에 남긴다.
- Google Maps 공유 링크로 추가한 장소·숙소: 일정 항목의 `coord()` 가 기존처럼 런타임 상세 → L2 좌표 순으로 폴백한다. 쇼핑 항목은 지도 마커 대상이 아니므로 카메라 이동 경로가 없다.

## API 한도 초과 대응
- 좌표가 이미 있으면 지도 이동은 **Google Places 호출 0회**다. 추천 `Spot` 좌표, 런타임 `PlaceInfo`, L2 `google_place_coords` 중 하나를 쓴다.
- L2에는 약관이 허용하는 `place_id`·`lat`·`lng` 만 30일 저장한다. 이름·주소·평점·사진은 저장하지 않는다([Google 장소 좌표 DB 캐시](../concepts/google-place-cache.md)).
- Place ID만 있으면 L2를 먼저 확인하고, 없을 때만 `GetPlace` 1회를 시도한다. 한도 차단 상태에서는 `withGoogleUsage` 가 네트워크 없이 `error` 로 끝나며, 안내만 표시한다.
- 좌표가 없거나 범위를 벗어나면 이동하지 않는다. 마지막 지도 위치로 대충 이동하지 않고, 유효 범위를 통과한 좌표만 `setCenter` 에 넘긴다.
- OSM 등 다른 무료 지도 Provider를 추가하지 않았다. Google Places에서 얻은 장소·좌표를 다른 지도에 표시하는 것은 약관상 별도 검토가 필요하고, 이번 문제는 이미 확보한 좌표를 지도 컴포넌트에 전달하지 않은 결함이었다([무료 지도·장소 API 대안 검토](../concepts/map-api-alternatives.md)).

## 수정 전후 API 호출 횟수
아래는 계측된 프로덕션 측정이 아니라 코드 경로 추적이다. 지도 타일·SDK 로딩은 Places 호출과 별개다.

| 상황 | 수정 전 `지도에서 보기` 추가 호출 | 수정 후 추가 호출 |
|---|---|---|
| 추천 좌표 또는 L2 좌표 있음 | Google 0회, 그러나 이동·카드 없음 | Google 0회, Supabase L2 SELECT 1 batch, 이동·카드 있음 |
| Place ID만, 한도 여유 | Google 0회, 이동 없음 | L2 miss 시 `GetPlace` 1회, Supabase SELECT 1 batch |
| Place ID만, 한도 소진 | Google 0회, 이동 없음 | Google 0회(차단), Supabase SELECT 1 batch, 안내 |
| 일정에 이미 있는 장소 | Google 0회, 상세 없으면 카드 없음 | 좌표 있으면 Google 0회, 최소 카드 |

- 화면 진입 시 기존 `ensure(ids)` 는 일정·숙소 ID에 대해서만 별도로 실행된다. 이번 변경은 그 목록에 추천 대상 ID를 더하지 않고, 지도 대상 전용 L2 batch에만 추가했다.
- `PlaceDetail` 이 최소 카드로 열리면 `useDetail` 이 실행될 수 있지만, 한도 차단 상태에서는 네트워크 요청이 없다. 사진·평점을 못 받아도 카드 제목·좌표·저장·일정 추가는 동작한다.

## 검증
- `npm run check`: `tsc --noEmit` 0, **110/110** 통과. `src/logic.test.ts` 에 좌표 우선순위·무효 좌표·이름 폴백 테스트 2개를 추가했다.
- 실제 브라우저(로컬 Next dev, 320×950, 오사카 2026 여행, Place 한도 소진 상태):
  - 추천 `미즈노` 상세에서 한도 안내 확인 → `지도에서 보기` → `#/trip/<id>/plan`, 상세 카드 표시. 첫 진입에서 결과 마커 `button "미즈노"` 확인.
  - 이어 `리쿠로오지상 난바 본점` 도 상세 카드와 지도 이동 확인. 네트워크에 `StaticMapService.GetMapImage` 줌 15 요청이 있었고, 이 두 이동에서 `places.googleapis.com` Places 호출은 관찰되지 않았다.
  - 일정에 이미 있는 `이치란 도톤보리점` 은 일정 항목이 선택된 상태로 상세 카드가 표시됐다. 상세가 없어도 이름·좌표 기반 최소 카드가 열렸다.
  - `#/vault` 는 보관함이 비어 있어 실제 저장 장소 화면을 검증하지 못했다.
- 미확인/한계:
  - 로컬 `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` 가 없어 `DEMO_MAP_ID` 가 쓰였고, 콘솔에 `Unable to fetch configuration for mapId DEMO_MAP_ID` 와 고급 마커 사용 불가 오류가 있었다. 재진입 후 `.gm-pin` 이 0개가 되어 **AdvancedMarker의 시각적 렌더링은 일관되게 확인하지 못했다**. 줌 15 지도 요청과 대상 카드는 확인했지만, 중심 좌표가 대상과 정확히 일치하는지는 별도로 계측하지 않았다.
  - 실제 Google API 정상 상태, Place ID만 있는 UI 경로, 좌표 누락 안내 UI는 한도 소진·데이터 조건 때문에 브라우저에서 강제로 재현하지 않았다. 전자는 단위 테스트로, 후자는 코드 경로로 확인했다.
  - 일반 모바일 320px만 확인했고 폴더블 실기기·데스크톱 넓은 화면의 이 흐름은 이번에 다시 클릭하지 않았다. E2E 테스트는 추가하지 않았다.
  - Vault 카테고리 변경 시 카메라 유지는 코드 경로(`fitKey` 고정)로만 확인했고, 저장 장소가 있는 브라우저 세션에서 실측하지 않았다.

## 관련 페이지
- [지도 장소 카드·검색](map-place-card-and-search.md)
- [여행 홈](trip-home.md)
- [보관함과 지도 연동](vault-map.md)
- [Google 장소 좌표 DB 캐시](../concepts/google-place-cache.md)
- [무료 지도·장소 API 대안 검토](../concepts/map-api-alternatives.md)

## 버그: '지도에서 위치 보기'를 눌러도 장소로 가지 않음 (2026-12-09)
- **재현(운영)**: 맛집 상세 → '지도에서 위치 보기'. 카드는 열리지만 지도는 간사이 전체(일정 핀 범위)로 돌아간다.
- **원인**
  - 지도는 `[ready, fitKey, pins.length, stayFitKey]` 가 바뀔 때마다 일정 핀 전체로 다시 맞춘다.
  - 장소로 이동(`focus`)한 직후 일정 핀 좌표가 늦게 도착하면 `pins.length` 가 바뀌어 이동을 덮어썼다.
- **수정**
  - `MapProps.focus.hold` 를 추가했다. 사용자가 고른 장소로 이동할 때(여행 홈 '지도에서 보기', 일정의 '지도에서 보기')만 `hold: true` 를 준다.
  - `hold` 이동 뒤에는 같은 `fitKey`(여행·탭) 동안 핀 자동 맞춤을 건너뛴다.
  - 여행을 처음 열 때 도시로 이동하는 경우는 `hold` 가 없으므로, 핀 좌표가 오면 지금처럼 다시 맞춘다.
  - 적용 파일: `GoogleMap.tsx`, `FallbackMap.tsx`, `Editor.tsx`, `MapView.tsx` (MAP LOCK 지문 갱신).
- **미검증**: 운영 배포 후 확인이 필요하다. 이 흐름을 다루는 E2E 는 없다.
