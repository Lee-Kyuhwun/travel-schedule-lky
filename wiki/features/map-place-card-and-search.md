---
title: 지도 장소 카드·검색
type: feature
updated: 2026-12-08
sources: [src/kansaiPlaces.ts, src/kansaiPlaces.json, scripts/import-kansai-places.mjs, 1fed483, 6173ae3, src/Editor.tsx, src/lib/nearbyAlternatives.ts, src/app/api/v1/nearby-pois/route.ts, tests/e2e/map-saved-nearby.spec.ts, src/Sheet.tsx, src/SearchControls.tsx, src/places.ts, src/PlaceDetail.tsx, src/Explore.tsx, src/logic.ts, src/logic.test.ts, src/googleUsage.ts, src/lib/requestCache.ts, src/styles.css, README.md]
---

# 지도 장소 카드·검색

## 2026-12-08 내장 간사이 장소 검색

- 텍스트 검색(`searchText`, `src/places.ts`)은 먼저 내장 간사이 데이터(명소 570 + 역·거점 162 = 732곳, `src/kansaiPlaces.json`)에서 한·일·영 이름이 맞는 곳을 최대 8곳 찾아 맨 위에 둔다(완전 일치 > 앞부분 > 포함). 그 뒤에 Google 결과를 Place ID 중복 없이 붙인다. Google이 한도·오류로 실패해도 내장 결과가 있으면 그것만 보여준다.
- 결과 ID는 패키지의 Google Place ID라 일정·보관함 저장 형식이 기존과 같다. 이미 받은 실제 Google 정보가 캐시에 있으면 덮어쓰지 않는다.
- 지도가 없을 때(Google 실패·핀 없음)도 텍스트 검색은 위치 가중치 없는 범위로 실행한다(`Editor.run`). 주변 검색은 여전히 지도 영역이 필요하다.
- 만료 후 갱신(2026-12-08): 내장 좌표가 30일을 넘은 후보는 `searchText`가 Place ID로 30일 좌표 캐시(`loadPlaceCoords`, L1 메모리 → L2 `google_place_coords`)를 조회해 새 좌표로 보여준다. 같은 장소가 Google 검색 결과에 한 번 나오면 기존 `infos()`→`rememberPlaceCoords`가 그 좌표를 30일 동안 저장하므로 만료가 갱신되는 셈이다. 캐시에도 없으면 결과에서 뺀다. L2는 로그인 사용자만 읽을 수 있고 비로그인은 같은 탭 메모리 캐시만 쓴다.
- 맛집·탐닉 추가(2026-12-08): `src/kansaiPlaces.json`이 명소·거점 731 + 첨부 맛집 541(좌표 없는 2곳 제외) + 탐닉 137(맛집과 같은 일본어 이름 8곳 제외) = 1,409곳이 됐다. 맛집은 좌표가 타베로그·OSM이라 Google 약관 대상이 아니어서 확인일(`d`)이 없고 만료되지 않으며 ID는 `pinlog-kansai-gourmet-<id>`다. 탐닉은 Google Place ID·좌표라 수집일 2026-12-04부터 30일 만료(2027-01-03). 사진은 기존 `public/kansai/gourmet`·`public/tamnik`과 `src/kansaiPhotos.json`이 이름·좌표로 자동 연결된다. 음식 분류는 `catOfKansai`가 restaurant·cafe·bakery·bar로 나눈다.
- 단어별 일치(2026-12-08): "교토 요도바시"처럼 순서가 다르거나 도시(오사카·교토·나라)·지역 이름이 붙어도, 모든 단어가 이름·도시·지역에 있고 그중 하나가 이름에 있으면 찾는다(`matchKansaiPlaces`). 도시 이름만으로는 결과를 내지 않는다.
- PINLOG DB 카탈로그 이름 검색(2026-12-08): `searchCatalogByName`(`src/places.ts`)이 `discovery_places`(OSM 기반, 만료 없음)를 가장 긴 단어로 `ilike` 조회(최대 40곳)한 뒤 나머지 단어로 거른다. ID는 `이 지역 찾기`와 같은 `pinlog-<key>`. RLS상 로그인 세션이 있을 때만 요청한다(비로그인 401 방지). 순서: 내장 간사이 → DB 카탈로그(같은 이름 제외) → Google.
- 갱신: 30일 안에 새 패키지를 받으면 `node scripts/import-kansai-places.mjs <명소·거점 폴더> <맛집 폴더> <탐닉 폴더>`를 다시 실행한다.
- Google 약관 준수(2026-12-08 사용자 결정 변경): 패키지의 Google 평점·리뷰 수·영어 이름·사진은 넣지 않는다. 저장은 Place ID(영구 허용)와 패키지의 한/일 이름·지역·분류, 좌표와 확인일(`d`)뿐이다. 좌표는 약관상 최대 30일이라 `coordFresh`가 확인일+30일이 지난 항목을 검색에서 빼고, `src/kansaiPlaces.test.ts`가 그때부터 실패해 갱신·삭제를 알린다(명소 2026-12-03 확인분은 2027-01-02 만료). 지도 표시(Maps JavaScript) Demo Key 한도는 이 데이터로 해결되지 않는다.
- 검증: `src/kansaiPlaces.test.ts`, 로컬에서 Google 키 없이 `나라역` 검색 4건 → 긴테쓰나라역 일정 추가 → 새로고침 후 이름 유지.

2026-12-07부터 탐색 결과와 마커 미리보기는 장소별 첨부 사진이 있으면 로컬 사진을, 없으면 종류 아이콘을 표시한다. [첨부 간사이 맛집 목록](kansai-gourmet-package.md#2026-12-07-첨부-장소-사진-연결).

## 장소 상세 카드 (1fed483)
지도에서 장소를 누르면 **사진·후기 요약·업종·영업시간·링크**가 담긴 카드가 떠서 어떤 곳인지 바로 판단할 수 있다. 목록 카드에도 같은 후기 요약을 보여준다(6173ae3). 요약은 영어라 [한국어화](korean-translation.md)를 거친다.

## 일정에 바로 추가 (6173ae3)
예전에는 카드 → 시트 → 추가로 두 번 눌러야 했다. 지금은 카드에서 **일차를 골라 한 번에** 넣는다.

## 등록한 장소의 일차 이동 (2026-11-28)
- 카드의 `더보기` → `다른 일차로 이동`, 수정 시트의 `일차`, 선택 모드의 일괄 이동 바로 이미 등록한 장소를 삭제·재검색 없이 옮긴다. `전체` 보기에서는 일차 카드 간 드래그도 된다. 날짜·요일을 함께 보여 주고 현재 일차는 비활성이다.
- 기존 Item 객체를 `days` 사이에서 옮기고 `save_trip`이 `day_index`·`position`만 다시 쓰므로 별칭·메모·시간·Place ID가 유지된다. 대상 일차에 같은 Place ID가 있으면 이동하지 않고 안내하며, 실행 취소 스냅샷을 제공한다. 상세는 [일정 장소 일차 이동](itinerary-day-move.md).

## 검색 범위 (1fed483)
- 빵집·마트 카테고리 추가, 쇼핑 매장 유형 확대.
- 인기순·거리순 결과를 합쳐 동네 상점이 빠지지 않게 한다.
- 일본 음식점: 타베로그 링크는 일본어 상점명 + 지역으로 검색해 전국 목록이 아니라 해당 가게가 나온다. 점수는 표시하지 않는다.
- 규칙 전체는 [Google 장소 데이터 규칙](../concepts/google-places-policy.md).

## 그 외 지도 기능 (README 기준)
검색창, `내 위치`, 카테고리 칩, `이 지역 ○○ 찾기`, 번호 핀·일차별 색상·점선 동선, 구간 거리 `직선 750m` 버튼(Google Maps 길찾기로 연결), 거리순 재정렬 미리보기(시간 지정 항목 고정).

## 검색·중복 최적화 (2026-11-27)
- 검색어 2자 미만은 요청하지 않고, 같은 검색어·영역의 동시 요청은 `sharedRequest` 로 하나로 합친다. 60초 동안 같은 결과를 재사용하며, 이 캐시는 메모리에만 둔다(Google 콘텐츠 영구 저장 금지).
- 상세 카드는 열릴 때만 요청하고 `detailsCache` 로 같은 장소의 반복 호출을 막는다. 현지어 이름은 지원 국가에서만 1회 추가하며, 90% 사용량에서는 생략된다.
- 전체 사용량·한도·모니터는 [Google API 사용량 보호](../concepts/google-api-usage-guard.md).

## 현재 영업중 표시·필터 (2026-11-27)
- 지도 주변 검색 결과에 `영업 중`/`영업 종료` 배지를 표시하고, 장소 시트의 **`현재 영업중`** 버튼으로 `openNow === true`인 항목만 목록과 지도 핀에 남긴다. 영업 여부가 확인되지 않은 항목은 필터에서 제외한다.
- `src/places.ts`의 검색 field mask에 `currentOpeningHours`와 `utcOffsetMinutes`를 넣는다. JavaScript Places SDK의 `OpeningHours`에는 `openNow` getter가 없어 `src/logic.ts`의 `isOpenNow()`가 `periods`와 UTC 오프셋으로 장소 현지 시각을 계산한다. `openNow`는 검색 결과 런타임 캐시에만 있다.
- Google 콘텐츠이므로 DB/localStorage에 저장하지 않는다. `currentOpeningHours`는 Nearby Search/Place Details의 Enterprise SKU 트리거지만, 검색은 이미 `rating` 등을 요청하므로 HTTP 호출을 추가하지 않는다. 자세한 정책은 [Google 장소 데이터 규칙](../concepts/google-places-policy.md).
- 검증: 실제 오사카 주변 음식점 26곳 중 영업 중 1곳을 확인했고, 필터 후 목록과 지도 핀이 1곳으로 줄었다. `isOpenNow` 단위 테스트 3개 포함 `npm test` 40/40.

## 스크롤로 더 불러오기·실패 자동 복구 (2026-11-27)
- Places API (New) JavaScript SDK(타입 3.66)는 Text/Nearby 검색에 `pageToken`·`nextPageToken`을 노출하지 않는다. 대신 `src/places.ts`의 `searchMore()`가 마지막 검색 영역을 3×3 칸으로 나누고, 이미 조회한 가운데 칸을 뺀 8칸을 스크롤할 때 하나씩 조회한다. 칸당 HTTP 1회, 최대 8칸, 60초 `sharedRequest` 캐시.
- 주변 검색은 칸 중심·반경의 인기순 1회(`places-search-nearby`), 텍스트 검색은 칸 사각형 `locationRestriction` 안에서 1회(`places-search-text`). 텍스트 결과가 지도 밖(다른 도시)이면 `viewAround()`가 결과들의 중심을 칸 영역으로 잡는다.
- 이미 본 `place.id`는 빼고 목록·지도 핀에 이어 붙인다. 시트 본문 스크롤이 바닥에서 240px 안으로 들어오면 다음 칸을 요청하고(`src/Sheet.tsx`), 한 번에 최대 2칸·800ms 잠금으로 요청이 몰리지 않게 한다. `essential: false`라 사용량 90%에서 멈춘다.
- GetPlace 실패는 `failedIds`에 남기고, 한도 차단 중에는 네트워크 없이 1분마다 만료를 확인하다가 풀리면 `retryFailed()`가 자동 재조회한다. 탭 복귀(`visibilitychange`)·네트워크 복구(`online`)에도 확인한다. 예전의 "2곳 이상 동시 실패 = 일일 소진" 휴리스틱은 400·네트워크 오류 한 번으로 GetPlace를 하루 종일 막을 수 있어 제거했다.
- 한도가 실제로 소진된 동안에는 Google 콘텐츠를 저장하지 않는 정책 때문에 이름 자체를 표시할 수 없다. alias/중립 라벨을 쓰고, 한도가 풀리면 **검색하지 않아도** 이름이 자동으로 돌아온다. 일정 상단의 `지금 다시 시도`로 즉시 확인할 수 있다.

## 영업중 필터의 짧은 목록 자동 더 불러오기 (2026-11-28)
- 증상: `현재 영업중` 필터로 목록이 2곳만 남으면 목록이 화면보다 짧아져 `.sheet-body`의 scroll 이벤트가 발생하지 않았다. `more`는 `idle`에 머물고 "스크롤하면 장소를 더 불러와요" 안내만 보여 다음 칸을 요청하지 못했다.
- 수정: `src/Sheet.tsx` `PlaceTab`이 목록 끝 sentinel을 결과 0개일 때도 렌더링하고, sentinel이 `.sheet-body` 안(아래 40px 포함)에 보이면 `loadMoreRef.current()`로 다음 칸을 자동 요청한다. `peek`(시트 접힘)일 때는 쉬고, 최신 `onLoadMore`는 ref로 유지해 effect 재실행과 오래된 콜백을 막는다. `more=error`에는 `다시 시도`, `idle`에는 `더 찾기` 버튼을 둔다.
- 과호출 제한(2026-11-28): 자동 조회는 **표시 목록이 늘어날 때만** 이어간다. 직전 자동 조회의 표시 개수(`autoFrom`)와 현재 `visible.length`를 비교해 늘지 않았으면 `stalled`로 멈추고 남은 칸은 사용자가 `더 찾기`로 요청한다. 새 검색·필터 변경 때는 자동 조회를 다시 시도한다. 이전의 "영업중 결과 4곳 미만이면 무조건 조회" 규칙은 목록이 이미 스크롤 가능해도 칸을 조회해 제거했다.
- 기존의 긴 목록 스크롤 경로(바닥 240px 전, 800ms 잠금)는 유지한다. 자동 요청도 `src/Editor.tsx`의 `moreBusy`와 `MORE_PAGES`(최대 8칸) 안에서 동작하고 `withGoogleUsage` 보호를 탄다.
- 검증(2026-11-28, 로그인 세션·실제 Google 응답):
  - 우메다 음식점 26곳 → 필터 후 15곳. 목록이 길어 자동 조회 0회. 목록 끝까지 스크롤하면 1칸 조회로 26→36곳·15→24곳.
  - `十皿 西天満` 검색 3곳(영업 중 2곳)에서 필터를 켜자 스크롤 없이 2칸을 자동 조회해 4곳이 됐고, 표시가 2곳 그대로라 `stalled`로 멈춰 "더 찾을 장소가 남아 있다면 더 찾기…"를 보였다. `더 찾기`를 누르면 2칸을 더 조회하고 "더 불러올 장소가 없어요."로 끝났다.
  - 목록 끝을 화면 안에 고정하도록 카드 3번째부터 임시로 숨긴 실험에서는 자동 조회가 8칸까지 연달아 나가 22→162곳이 됐다. 스크롤 없이 자동 조회가 동작함과 동시에 무제한 연쇄의 위험을 확인해 위 `stalled` 규칙을 넣었다.
- 미확인: `peek`(접힌 시트) 상태의 자동 조회 중지, 영업 중 0곳인 지역의 빈 결과 문구는 클릭으로 확인하지 않았다.

## 음식 종류 한글 라벨 (2026-11-28)
- 검색 결과 카드 이름 아래에 `cuisineLabel` 을 표시한다. `PlaceCard`(`Sheet.tsx`)와 `CityPlace`(`Explore.tsx`)가 같은 필드를 쓰고, 카테고리·주소·평점·영업시간 줄은 그대로 둔다.
- Google `SEARCH_FIELDS` 에 이미 있는 `primaryType`·`types` 만 사용하므로 검색 HTTP 호출·field mask·응답 크기를 늘리지 않는다. 상세·보관함도 기존 `ensure()`/`useDetail()` 응답으로 같은 라벨을 채운다.
- `japanese_restaurant`/`restaurant` 같은 포괄 타입만 있거나 이름에도 음식 단어가 없으면 줄을 숨긴다. 이름 기반은 명시적 음식 단어만 보조로 쓰고 추측하지 않는다. 분류표·검증·한계는 [음식 종류별 아이콘·한글 라벨·대체 사진](cuisine-icons-and-photos.md).
- 음식 종류별 필터는 이번에 추가하지 않았다. 기존 카테고리 칩과 Google 주변 검색 구조를 유지하고, 필요하면 라벨 문자열이 아니라 확인된 Google 타입 키로 클라이언트 필터를 검토한다(추가 API 0회).

## 넓은 화면 검색 패널 (2026-11-28)
- 600px 이상에서 장소 탐색 패널이 열리면 `.show-pane-search`가 붙고, 지도 위 검색·카테고리 칩을 숨긴다. 같은 상태를 쓰는 `PlaceSearchForm`/`CategoryChips`가 결과 패널 위쪽으로 이동한다.
- 600–999px는 좁은 왼쪽 열(240–343px)에서 카테고리를 `<select>` 한 줄로, ≥1000px는 칩으로 보여준다. 결과/Hot Pepper/보관함 탭은 600–999px에서 3등분, 추가 탭은 2×2로 접어 잘림을 없앤다.
- 600–999px의 추가 탭이 4열일 때 `항공편`이 글자 단위로 쪼개지던 문제, 결과 탭 `Hot Pepper`가 패널 밖으로 잘리던 문제를 이 규칙으로 고쳤다.
- 검색어·카테고리는 `Editor`의 `q`/`cat` 하나이므로 접기/펼치기에서 유지된다. 검증: `라멘`/`restaurant` 유지, 리사이즈 중 Google 호출 0.

## 지도 카메라 상태·카테고리 전환 (2026-11-28)
- 증상: 지도에서 음식점·카페 같은 카테고리 칩을 누르면 지도가 도시 전체(초기 뷰)로 튀었다.
- 원인: `src/Editor.tsx` 의 `fitKey={trip.id + ':' + tab + (sheet ? ':sheet' : '')}`. 카테고리 선택은 결과 시트를 여는데, 그때 `sheet` 가 바뀌어 `fitKey` 가 달라지고 `GoogleMap` 의 `useEffect(fit(pins), [ready, fitKey, pins.length])` 가 실행돼 **일정 핀 전체에 맞춰 `fitBounds`/`setCenter`/`setZoom`** 했다. 핀이 도시 곳곳에 있으면 도시 전체로 축소돼 "초기화"처럼 보였다. 핀이 없으면 `fit` 이 일찍 반환해 증상이 드러나지 않는다.
- 수정: `fitKey` 에서 시트 여부를 제거하고 `여행ID:일차탭` 만 남겼다. 카메라를 옮기는 경로는 `fit(pins)`(여행/탭/핀 수 변경)과 `focus`(텍스트 검색 결과·내 위치·보관함 선택)뿐이고, 카테고리 변경은 마커만 갱신한다.
- 카테고리 주변 검색은 `onView` 가 저장한 현재 지도 영역(`view.current`)을 쓴다. 결과가 없어도 `focus` 를 설정하지 않으므로 지도가 움직이지 않는다. 텍스트 검색만 결과가 있을 때 카메라를 옮긴다(기존 동작 유지).
- 중복 호출 방지: 같은 카테고리를 다시 누르면 API 를 재호출하지 않고 시트만 연다. 연속 변경은 250ms 디바운스로 마지막 선택만 조회하며, 이전 응답은 기존 `req.current` 요청 번호가 버린다. 같은 영역·카테고리의 60초 캐시(`searchNearby`)는 그대로 재사용한다.
- 렌더 분리: `GoogleMap` 을 `memo` 로 감싸고 `onPin`/`onResult`/`onView` 를 `useCallback` 으로 고정했다. 검색어 입력·시트 토글로 지도 컴포넌트가 다시 렌더되지 않고, 지도 객체·마커는 ref 에 있어 재생성되지 않는다.
- 검증(2026-11-28, 브라우저 모바일 390×844): 지도를 중심 34.7031/135.4952·줌 17 로 옮긴 뒤 `카페` 칩을 눌러도 중심·줌이 그대로였고, `fitBounds`/`setCenter`/`setZoom`/`panTo` 호출 0회, `new google.maps.Map` 0회였다. React fiber 로 읽은 `fitKey` 는 시트 열림/닫힘 모두 `...:all` 로 같았다(수정 전에는 `...:all:sheet`).
- 미확인: 좌표 핀이 있는 여행에서의 재현은 이 여행에 좌표 핀이 없어 직접 재현하지 못했다(키 문자열로 원인 확인). 검증 중 Google 검색 일일 한도를 소진해 카테고리 검색 결과·핀 갱신은 당일 확인하지 못했다.

## 할당량·검색 오류 처리 (2026-11-27)
- `GetPlace` 는 하루 100회(프로젝트 기준)라서, 저장된 장소를 한꺼번에 조회하거나 상세를 여러 번 열면 429 가 난다. `withGoogleUsage()` 로 호출을 예약하고, 요청을 300ms 간격으로 직렬화하며, 429 후에는 **GetPlace만** 그날 요청을 멈춘다.
- 첫 진입에서 빨간 오류 배너를 띄우지 않는다. 정보가 없으면 이름 대신 `장소`/`숙소` 중립 라벨을 쓰고, 할당량 소진 시에만 회색 안내를 보여준다. 편집 시트의 재시도는 유지한다.
- 지도 첫 위치를 도시 이름으로 잡을 때 전 세계 범위를 `locationBias` 로 보내 400 이 났다. 폭 180° 초과 시 bias 를 생략하고 빈 검색어는 요청하지 않는다.
- 원인·한계는 [Google 장소 데이터 규칙](../concepts/google-places-policy.md).

## 상세 실패와 무관한 지도 이동 (2026-11-28)
- 증상: 여행 홈 추천 상세에서 `지도에서 보기` 를 눌러도 지도 탭만 열리고 카메라·선택 카드가 바뀌지 않았다. GetPlace 한도 소진으로 상세가 `error` 인 것이 방아쇠였지만, 근본 원인은 `Editor` 의 `homeShown` effect 가 `infoOf(showPlaceId)` 가 truthy 일 때만 focus/선택을 설정한 것이다.
- 상세 조회와 지도 이동을 분리했다. 화면은 `MapPlaceTarget`(`id`·추천 좌표·이름)을 넘기고, `src/lib/mapFocus.ts` 의 `resolveMapFocus` 가 런타임 상세 → L2 좌표 → 추천 좌표 순으로 해석한다. 좌표가 없으면 이동하지 않고 안내한다.
- Place ID만 있으면 L2를 먼저 읽고, 없을 때만 `ensure([id])` 를 한 번 시도한다. 한도 차단 중에는 네트워크 없이 안내만 한다. 상세가 없으면 `placeInfoOfFocus` 로 이름·좌표만 담은 카드를 열어 저장·일정 추가 UI를 재사용한다.
- 카테고리 필터(`openOnly`)와 무관하게 선택한 결과를 목록·핀에 강제 포함한다. 카테고리 변경은 `setFocus` 를 부르지 않아 카메라를 유지한다(위 카메라 절과 같은 정책).
- 검증: `npm run check` 110/110, 브라우저 320px에서 한도 소진 상태로 `미즈노`·`리쿠로오지상 난바 본점`·일정 내 `이치란 도톤보리점` 의 카드·이동 확인. AdvancedMarker는 `DEMO_MAP_ID` 오류로 일관되게 확인하지 못했다. 전체 원인·호출 횟수·한계는 [추천 장소의 '지도에서 보기'와 좌표 폴백](map-focus-from-recommendation.md).

## 가게 이름 필수 입력·저장 (2026-11-28 과거 동작)

> 2026-12-02부터 일정 추가·수정의 필수 입력은 해제됐다. 현재 동작은 아래 항목 참조.
- Google Places 이름은 저장 금지(Place ID만 영구, 좌표 30일). 이 앱은 **사용자가 직접 입력한 가게 이름만** `itinerary_items.alias`/`saved_places.alias`로 저장한다. 입력 필드에 Google 이름을 자동으로 채우지 않는다.
- `src/Sheet.tsx` 장소 카드: 일정 추가 폼과 보관함 저장 폼 모두 `가게 이름 (필수)`. 이름이 없으면 저장 버튼을 비활성화하고, 보관함 저장 시 이름 입력 폼을 연다.
- `src/Explore.tsx` 도시 결과: 일정 추가·보관함 저장 모두 `가게 이름 (필수)`. `src/PlaceDetail.tsx`: 보관함 저장·일정 추가 공통 이름 입력.
- `src/Editor.tsx` `addFromMap(id, alias)`가 `itinerary_items.alias`로 저장. `src/Sheet.tsx` 일정 항목 수정도 장소 항목은 이름 필수이며, 보관함 저장에 같은 alias를 넘긴다.
- `src/styles.css` `.pd-name`.
- 한계: 기존에 alias 없이 저장된 행은 여전히 중립 라벨이다. 수정·추가 시 가게 이름을 입력해야 한다. Google 이름 자동 저장은 하지 않는다.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check`. 브라우저에서 폼 동작은 미확인.

## 구글 지도 링크로 장소 추가 (2026-11-28)
- 장소 시트 상단 `LinkImport` 에 Google Maps 공유 링크를 붙여넣으면 URL을 분석해 장소 미리보기와 일차 선택 폼을 보여 준다. Place ID가 있으면 검색 없이 GetPlace 1회, 이름+실제 좌표면 500m 검색 후 150m 안 단일 후보만 자동 확정, 이름만/지도 중심만이면 후보 선택 또는 수동 검색으로 간다.
- 정확히 식별되면 장소 검색 목록을 거치지 않고 바로 추가할 수 있고, 현재 일차가 기본값이다. 같은 일차의 같은 Place ID는 중복 안내로 추가를 막는다.
- 상세·비용·보안·실측과 한계는 [구글 지도 공유 링크로 장소 추가](maps-link-import.md).

구현 위치: `src/Editor.tsx`(카드·편집), `src/places.ts`(제공자·캐시·할당량 차단), `src/GoogleMap.tsx`(지도).

## 2026-12-02 일정 추가 이름 입력 선택화

지도 검색·상세 카드와 도시 탐색에서 별칭을 입력하지 않고 일정에 추가할 수 있다. 화면에는 기존 장소 정보를 표시하며, Google 이름은 자동으로 영구 저장하지 않고 Place ID로 다시 조회한다. 사용자가 입력한 별칭은 저장한다. 장소 직접 등록은 이름이 필요하다. 기존 별칭 없는 일정도 수정할 수 있다. Google 조회 실패·할당량 소진 시 장소명은 중립 라벨로 표시될 수 있다. 일정 수정의 체류 시간은 기존 1~1440분 검증과 일치하게 1분 단위로 입력받는다. 근거: `src/Sheet.tsx`, `src/PlaceDetail.tsx`, `src/Explore.tsx`, `src/Editor.tsx`.

## 2026-12-02 별칭 없는 일정 장소명 복원

로컬 브라우저에서 Google 검색의 나라역 응답이 `나라`인 것과 GU Nara Family가 새로고침 뒤 `저장된 장소`로 바뀌는 것을 재현했다. Google의 철도역·지하철역 유형에서 한 단어 한국어 이름에만 `역`을 붙이고, 별칭·자체 이름이 없는 장소는 화면 요청당 최대 10개를 기존 할당량 관리자와 직렬 큐를 거쳐 다시 조회해 메모리에서 표시한다. 기존 별칭은 보존한다. Google 이름 영구 저장은 하지 않는다. 실패·할당량 초과 시 기존 정보가 유지되며, 10개를 초과한 항목은 일차 탭을 선택하면 추가 조회할 수 있으며, 한 번에 보이는 이름 없는 항목이 10개를 넘으면 나머지는 자동 복원이 보장되지 않는다. 로컬 브라우저에서 나라역과 GU Nara Family 추가 및 새로고침을 확인했다. `npm run check` 292개 통과, `npm run build`와 `npm run wiki:check` 통과. 운영 배포 후 동작과 실기기는 미확인이다. 성능 전후는 측정하지 않았다. 근거: `src/logic.ts`, `src/places.ts`, `src/Editor.tsx`.

## '이 지역 찾기'·카테고리 칩 = 저장 장소만 (2026-12-06)
- 사용자 요청: 지도에서 이 근방 장소를 찾을 때 Google 검색 대신 그동안 저장한 데이터만. 텍스트 검색창은 그대로 Google.
- 흐름: `Editor.run({ kind: 'nearby' })` → `loadSavedInView(cat, view.bounds)`(`src/lib/nearbyAlternatives.ts`) → `GET /api/v1/nearby-pois?cat=` → `discovery_places` 를 화면 영역·kind 로 읽어 60곳(2026-12-07부터 화면 전체에 고르게, 아래 참고). Google Places 호출 0회, '더 불러오기'(Google `searchMore`) 꺼짐.
- 카테고리 → DB: 음식점=food, 카페=cafe·dessert, 쇼핑=shopping, 관광=sight. 술집·빵집·마트는 kind + tag 정규식(이자카야/bar·pub, 빵/베이커리, 마트/편의점/드럭)으로 거르며 저장 데이터가 적어 거의 비어 있다. 숙소·공항은 빈 결과.
- 결과는 `pinlog-<key>` id 의 minimal PlaceInfo → 추천 카드와 같은 id 라 일정·보관함에 넣어도 Google 상세를 조회하지 않는다. 목록 머리말은 "PINLOG에 저장한 장소 · 지도 화면 전체에서 고르게", 저장 결과에는 '현재 영업중' 필터와 '평점 없음'을 숨긴다.
- 왜 RPC 가 아닌 표 직접 조회: `nearby_discovery_places` RPC 는 kind 조건 없이 가까운 120곳만 돌려줘 카페·관광지가 거의 남지 않는다. 표 조회는 PostgREST 1,000행 한도라 아주 촘촘한 영역에서는 일부만 보고 거리순으로 자른다(`ponytail:` 주석).
- MAP LOCK: 지도 이동만으로는 조회하지 않는다(버튼·칩을 눌렀을 때만). `map-google.spec.ts` 는 `cat=` 요청만 사용자 요청으로 허용.
- **2026-12-07 쏠림·교토 0건 수정**. ① 운영에서 오사카 60곳이 화면 중심 약 300m 안에 몰렸다(중심 거리순 자르기). 이제 route 가 화면을 4분면으로 나눠 각 `order(place_key).limit(1000)`로 읽고(PostgREST 1,000행 상한 편향 방지), `spreadInView()`(`src/lib/nearbyAlternatives.ts`)가 6×6 칸을 돌아가며 뽑는다. 칸 안에서는 OSM 보다 미쉐린·공식 출처 먼저, 같은 입력이면 같은 결과. E2E `map-saved-nearby.spec.ts`가 3×3 칸 점유 ≥8 확인(수정 전 1칸). ② 운영 `discovery_places`에 교토·나라 행이 없었다(운영 API 교토·나라 0건, 로컬 4,594·860). 운영 점검 결과 discovery 스키마(postgis·열 18·함수 6·인덱스 7·트리거 1)와 데이터가 빠져 있어 `supabase/manual/prod_sync_20261207.sql` 한 파일(converge 본문 + 쇼핑 카탈로그 + 로컬 데이터 `on conflict do nothing`, 단일 트랜잭션)로 2026-12-07 운영에 적용했다(Session pooler `aws-1-ap-southeast-1`, 직접 연결은 IPv6 전용이라 불가). 적용 후 운영 API 교토·나라·오사카 각 60곳, 3×3 칸 9칸 모두 점유.
- 한계: 숙소 시트의 '주변 숙소'는 여전히 Google 주변 검색. Google 지도 실패 시 대체 지도는 화면 영역을 알려 주지 않아 '이 지역 찾기'를 쓸 수 없다. 이름이 일본어로만 저장된 장소는 일본어로 보인다.
- 근거: E2E `tests/e2e/map-saved-nearby.spec.ts`(SDK 스텁, Places 호출 0회·결과·일정 추가).

## 탐색 결과 카드 사진 (2026-12-07)
- `PlaceResultCard`(`src/Sheet.tsx`)가 DB 장소에 사진을 붙인다. 순서: ① 첨부 패키지 실제 사진 `findKansaiPhoto`(이름 + 300m) ② 없으면 음식 종류 예시 `cuisinePhotoOf` + "사진은 음식 종류 예시(이 가게 아님)" 문구 ③ 둘 다 없으면 아이콘 타일. 썸네일은 `PickThumb`(`src/PlaceDetail.tsx`에서 export)를 재사용한다.
- 함정: DB 16,352곳 중 실제 사진 매칭은 약 250곳(음식 128·카페 18·명소 84·쇼핑 18)뿐이다. 대부분 OpenStreetMap 출처라 사진이 없어서 예시 사진이 주로 보인다. 예시 사진은 외부(위키미디어)에서 lazy로 받는다. E2E `map-saved-nearby.spec.ts`는 `naturalWidth > 0`까지 기다려 빈 상자 회귀를 잡는다.

## 마커 위 미리보기 카드 → 전체 화면 상세 (2026-12-07, 사용자 승인)
- 트리플식 흐름: 일정 편집 지도에서 마커(또는 결과 카드)를 고르면 **마커 바로 위 작은 카드**(`PlacePeek`, `src/PlaceDetail.tsx`)에 사진·이름·종류와 저장 / N일차에 추가 / 자세히 보기만 보인다. '자세히 보기'는 기존 `PlaceDetail`을 `Modal` + `th-place-page`(TripHome 장소 상세와 같은 전체 화면 스타일)로 연다(`src/Editor.tsx`). 예전 `.map-card-wrap` 큰 카드는 없앴다.
- 지도 계약: `MapProps.popup = { key, at, padTop, node }`(`src/MapView.tsx`). Google은 `OverlayView`(floatPane, `preventMapHitsAndGesturesFrom`), 대체 지도는 Leaflet popupPane에 포털로 그린다(`src/GoogleMap.tsx`, `src/FallbackMap.tsx`). 보호 파일 변경이라 사용자 승인(2026-12-07) 후 `npm run map:lock`. 마커·줌·fit·경로 정책은 그대로다.
- 뒤로가기: 열 때 `history.pushState(... '/place')`, `popstate`면 상세만 닫혀 지도 위치·선택이 남는다. 새로고침으로 `/place`에 들어오면 주소만 정리한다.
- 함정 ① 카드 가운데 정렬을 `transform`으로 하면 `fade` 키프레임의 `transform`이 덮어써 처음 측정이 틀어진다 → `left: calc(var(--peek-w) / -2)`. ② 선택과 함께 진행 중이던 카메라 이동이 끝나면 다시 재야 한다 → 열린 뒤 첫 `idle`(Google)/`moveend`(Leaflet)에 한 번 더 `popupShift`(`src/lib/mapFallback.ts`)로 민다. ③ 카드 전체 버튼에 다른 aria-label을 주면 axe `label-content-name-mismatch`.
- 테스트: 단위 `mapFallback.test.ts`(popupShift), E2E `map-saved-nearby.spec.ts`(카드 표시·왼쪽 끝 잘림 보정·axe·Esc), `db-first-getplace.spec.ts`(자세히 보기 → 전체 화면 → 뒤로가기, GetPlace 0회), `google-offline.spec.ts`(대체 지도 카드). 테스트용 Google 스텁에 최소 `OverlayView`·`panBy`를 넣었다.

## 실제 가게 사진 매칭 확대 (2026-12-07)
- 사진 색인 `src/kansaiPhotos.json`
  - 탐닉 145곳의 실제 가게 사진(`public/tamnik/<id>.jpg`)을 추가했다. 파일은 앱에 이미 있었는데 색인에서만 빠져 있었다.
  - 합계: 명소 546, 맛집 543, 탐닉 145, 총 1,232건.
- `findKansaiPhoto` 매칭 순서: Place ID → 이름 일치 + 300m → 이름 포함 + 150m.
  - 이름 포함 조건 1: 짧은 이름이 긴 이름의 절반 이상이어야 한다.
  - 이름 포함 조건 2: 색인 이름이 더 짧으면 4자 이상이어야 하고, 명소 사진은 쓰지 않는다. 지역명 오매칭(예: "道頓堀 一明" → 道頓堀 명소)을 막기 위해서다.
- 측정(로컬 DB `discovery_places` 1만6,352곳): 실제 사진이 붙는 곳이 250곳에서 318곳으로 늘었다.
- 한계: 나머지는 OSM 장소이고 첨부 자료에 사진이 없다. 이런 곳은 계속 음식 종류 예시 사진("이 가게 아님")을 쓴다.

## 2026-12-08 선택 가게 이름 입력란 제거 (사용자 요청)

사용자 요청 "가게 이름 (선택) 이거 입력하는거 지워줘"에 따라 장소 추가 폼·일정 수정 시트(`src/Sheet.tsx`)와 도시 탐색 일정 추가 폼(`src/Explore.tsx`)의 선택 이름 입력란을 없앴다. 일정 추가 시 `entryName()`이 보이던 이름을 별칭으로 자동 저장하는 동작과, 수정 시 기존 별칭 보존은 그대로다. 사용자가 이름을 직접 바꾸는 수단은 이 화면들에서 없어졌다. 저장 목록의 필수 이름 입력(`가게 이름 (필수)`)·저장 장소 별칭·숙소 별칭 입력은 유지한다. 로컬에서 일정 수정 시트에 입력란이 없는 것을 확인했다. 장소 추가 폼·탐색 폼 화면은 미검증(코드 확인만).

## 2026-12-08 검색·이 지역 찾기는 첨부 데이터만 (사용자 결정)

- 사용자 결정: "내가 넣은 데이터 외에는 안뜨게". 운영(대체 지도)에서 `京都ラーメン研究所`·`蔵元 豊祝 奈良店` 같은 일본어 가게가 뜬 원인은 OSM 기반 `discovery_places`였다(`/api/v1/nearby-pois` 카테고리 조회, `searchCatalogByName` 이름 검색).
- 카테고리 칩·`이 지역 찾기`: `kansaiInView`(`src/kansaiPlaces.ts`)가 `src/kansaiPlaces.json` 중 지도 영역·카테고리가 맞고 좌표가 유효한 곳만 최대 60곳(초과 시 고르게 건너뜀) 보여준다. 음식은 이름·소분류로 음식 종류 아이콘을 붙인다. 타베로그 맛집(`pinlog-kansai-gourmet-*`, 만료 없음)이 여기에 뜬다. `nearby-pois` 조회 0회.
- 텍스트 검색 `searchText`(`src/places.ts`): DB 카탈로그 검색을 없앴고, 첨부 데이터에 맞는 곳이 있으면 그것만(최대 40곳) 보여준다. 없을 때만 Google 검색(간사이 밖 숙소·지명). 첨부 결과만이면 Google `더 불러오기`를 끈다.
- 30일이 지난 Google 좌표 항목(명소·거점)은 `이 지역 찾기`에 나오지 않는다(이름 검색은 좌표 캐시 갱신 시 나옴).
- `이 지역 찾기` 버튼: 마커 카드가 열려 있어도 지도를 움직이면 보인다(`!detail` 대신 `!full`). 대체 지도는 빈 곳을 눌러 카드를 닫을 수 없어 버튼이 계속 숨었다.
- 검증: `npm run check` 실패 2(기존)만, 단위 테스트 `kansaiInView` 추가, E2E `map-auth-failure`·`map-saved-nearby`(desktop) 새 동작으로 고쳐 통과, `map-google` 통과. 로컬 Google 지도에서 오사카 `이 지역 맛집 찾기`·`라멘` 검색이 첨부 데이터만 보여 주는 것 확인. 운영 대체 지도·모바일 프로젝트 E2E는 미검증.

## 2026-12-08 첨부 맛집 타베로그 점수 표시

- 증상: 첨부 맛집(`pinlog-kansai-gourmet-*`) 검색 결과·상세가 "평점 없음". 원인: `src/kansaiPlaces.json` 맛집 행에 타베로그 점수가 없고 `ratingLabel`은 Google 평점만 봤다.
- `src/kansaiPlaces.json` 맛집 541곳에 `ts`(타베로그 점수)·`tr`(리뷰 수)·`tu`(매장 URL)를 같은 원본(`src/kansaiGourmet.json`)에서 붙였고, `scripts/import-kansai-places.mjs`도 같은 값을 만든다. `PlaceInfo.tabelogScore/tabelogReviews` 추가.
- `ratingLabel`(`src/logic.ts`): Google 평점이 있으면 그대로, 없고 타베로그 점수가 있으면 `타베로그 ★ 4.03 · 리뷰 752개`(출처 표기). `hasRating`으로 '평점 없음' 회색 스타일 판단(Explore·LinkImport·Sheet·PlaceDetail).
- 새로고침 뒤 일정 장소(스냅샷)는 점수가 없으므로 `seedPlaces`가 내장 데이터(`tabelogOf`)로 다시 붙인다.
- 검증: 단위 테스트 2건, 로컬에서 하시모토야 검색 목록·상세, 새로고침 뒤 일정 장소 상세 모두 `타베로그 ★ 4.03 · 리뷰 752개` 확인. Google 평점 정렬(`sortResults`)에는 타베로그 점수를 쓰지 않는다.

## 마커를 누르면 그 마커로 지도 이동 (2026-12-08)
- 이전에는 선택한 위치가 화면 밖일 때만 `panTo` 했고, 그 밖에는 카드가 잘리지 않을 만큼만 `popupShift` 로 밀었다. 그래서 마커가 화면 구석에 남았고, 지도는 엉뚱한 곳으로 조금씩 움직였다.
- 변경 후: 선택이 바뀌면 항상 그 마커로 `panTo` 한다.
  - Google 지도: `src/GoogleMap.tsx`
  - Leaflet 대체 지도: `src/FallbackMap.tsx`(이전에는 이동이 없었다)
- 카드 맞춤(`popupShift`)은 지도가 멈춘 뒤(`idle`)에 한 번 더 실행되므로 그대로 둔다.
- MAP LOCK 보호 파일이다. 사용자 요청으로 수정했고 `npm run map:lock` 으로 지문을 갱신했다.

## 지도 기본 아이콘 → PINLOG 카드, 카드에서 일차 고르기, 검색은 여행 도시 근방만 (2026-12-09)
- **기본 아이콘 클릭**
  - Google 지도의 기본 아이콘(예: 후시미 이나리 신사)을 누르면 `click` 이벤트의 `placeId` 로 첨부 데이터(`kansaiPlaces.json`의 `p`)를 찾는다.
  - 있으면 탐색 결과에 붙이고 마커 위 카드를 연다. 이때 `e.stop()` 으로 Google 기본 정보창은 띄우지 않는다.
  - 없으면 Google 기본 동작을 그대로 둔다.
  - 근거: `MapProps.onPoi`, `GoogleMap.tsx`, `kansaiByPlaceId`, `Editor.onMapPoi`.
  - 사용자가 누를 때만 동작하고, 주변 POI 를 자동 조회하지 않는다.
- **카드의 일정 추가**
  - 버튼 이름을 "N일차에 추가"에서 "일정 추가"로 바꿨다.
  - 누르면 같은 자리에서 일차 선택(`.pd-day`)·취소·추가 줄로 바뀐다. `addFromMap(id, alias, day)`.
- **대체 지도의 마커 이동**
  - `panTo(..., { animate: false })` 로 즉시 옮긴다. 그래야 카드 맞춤이 옮긴 뒤 위치로 계산되어, 모바일에서 카드가 칩 아래로 숨지 않는다.
- **장소 검색 범위**
  - `searchText(q, view, near)`: 여행 도시(`citiesOfTrip`) 중심에서 150km(`TRIP_RADIUS_M`) 밖의 Google 결과는 뺀다(`nearTrip`). 예: 교토 여행에서 '철학자의 길' → 독일 결과 제외.
  - 도시가 없으면 거르지 않는다. 탐색 홈(`Explore.tsx`) 검색은 여행과 무관하므로 그대로 둔다.
- **한계**
  - 모바일 대체 지도에서는 OSM 안내가 카드를 가린다(기존 한계, '안내 닫기' 필요).
  - 실제 Google 지도에서의 아이콘 클릭은 미검증이다. E2E 스텁에 클릭 이벤트가 없다.

## 버그: 결과를 누르면 일정의 마지막 장소로 이동 (2026-12-09)
- **원인**
  - 선택 이동 effect 가 `pins.find(selectedId) ?? results.find(selectedResultId)` 로 일정 핀을 먼저 찾았다.
  - 일정 핀 선택(`sel`, 방금 추가한 마지막 장소)이 남아 있으면, 검색 결과를 눌러도 그 핀으로 `panTo` 했다.
  - 이 문제는 2026-12-08 "항상 panTo" 변경으로 드러났다.
- **수정**: 일정 핀(`selectedId`)과 검색 결과(`selectedResultId`) effect 를 나눴다. 방금 바뀐 선택으로만 이동한다. 적용 파일은 `GoogleMap.tsx` 와 `FallbackMap.tsx` 다.
- **재현 근거**: 사용자 화면 기록(2026-12-09). 결과 카드 클릭 → 지도가 8번 핀으로 이동했다.
- **미검증**: 회귀 E2E 는 없다. 스텁 지도에 일정 핀 선택 상태를 만드는 시나리오가 없어서다. 실제 Google 지도 확인도 안 했다.
