---
title: Google 장소 데이터 규칙
type: concept
updated: 2026-11-29
sources: [docs/database.md, README.md, src/places.ts, src/googleUsage.ts, src/usageLimits.ts, src/logic.ts, src/lib/requestCache.ts, src/Sheet.tsx, src/Explore.tsx, src/PlaceDetail.tsx, src/lib/mapsLink.ts, src/mapsLinkClient.ts, 1fed483, 6173ae3]
---

# Google 장소 데이터 규칙

> 2026-11-29 정책 재확인: [Places API 정책](https://developers.google.com/maps/documentation/places/web-service/policies)은 `place_id`를 캐시 제한의 예외로 두고, 그 밖의 콘텐츠는 허용된 예외 외 저장·재배포를 금지한다. [Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)는 Places API의 위도·경도만 최대 30일 보관을 허용한다. 이름·주소·평점·리뷰·영업시간·사진·검색 결과는 영구 저장하지 않는다. 전체 표는 [DB First](google-db-first.md#3-공식-저장-정책).

- **영구 저장은 Place ID 만.** Google이 제공한 이름·주소·평점·리뷰는 저장하지 않고 열 때마다 조회한다(Google 약관 준수). 장소 정보는 `src/places.ts` 의 런타임 캐시에만 있고 localStorage 에도 넣지 않는다.
- **사용자 입력 이름은 저장 가능(2026-11-28).** Google이 제공한 장소명을 자동 저장하는 것은 금지되지만, 사용자가 직접 입력한 가게 이름(`alias`)은 Google 콘텐츠가 아니므로 `itinerary_items.alias`/`saved_places.alias`에 저장한다. 보관함 저장 시 별칭을 받을 수 있다. 2026-12-02부터 일정 추가에서는 별칭이 선택이며 Google 이름은 저장하지 않고 화면에서 조회해 표시한다.
- **예외: Places API latitude/longitude는 최대 30일 Service Specific Terms 15.3에 따라 DB 캐시 허용.** 이 앱은 `google_place_coords`에 `place_id`·`lat`·`lng`만 저장하고, 이름/평점/리뷰/사진 URL/검색 결과는 저장하지 않는다 → [좌표 DB 캐시](google-place-cache.md).
- **DB First 최소 카드(2026-11-29)**: 저장 별칭·PINLOG/OSM 이름·좌표만으로 카드를 먼저 만들고, Google 이름·평점·사진은 저장하지 않는다. 상세 카드의 `Google 정보 불러오기`를 눌렀을 때만 GetPlace를 호출한다 → [DB First](google-db-first.md).
- API: Maps JavaScript API + Places API (New). 키는 브라우저에 노출되므로 HTTP 리퍼러·API 제한 필수. 지도 ID 가 없으면 `DEMO_MAP_ID` 로 동작한다.
- 후기 요약(Gemini 기반)은 영어로만 내려온다 → [한국어화](../features/korean-translation.md).
- 정렬: 음식점·카페·술집·빵집은 평점 → 평가 수 순, 평점 없는 곳은 뒤에 `평점 없음`.
- 일본의 음식 카테고리는 `타베로그에서 확인` 링크만 제공한다. 확인된 URL 이 없으면 일본어 상점명 + 지역으로 검색하는 링크이고, **타베로그 점수는 표시하지 않는다**.
- 검색 확장(1fed483): 빵집·마트 카테고리 추가, 쇼핑 매장 유형 확대, 인기순·거리순 결과를 합쳐 동네 상점이 빠지지 않게 함.
- `이 지역 ○○ 찾기`는 사용자가 누를 때만 조회한다(지도 이동만으로는 조회하지 않음). 늦게 도착한 이전 응답은 무시한다.
- 검색은 **2자 이상**만 요청하고, 같은 검색어·영역은 60초 런타임 캐시/동시 요청 병합을 쓴다. Google 콘텐츠는 localStorage에 저장하지 않는다. 현재 UI는 제출형이라 키 입력 디바운스가 필요한 자동완성 경로가 없다.
- 여행 탐색 홈의 인기 장소는 진입 시 자동 조회하지 않고, 사용자 버튼으로 명소→맛집을 순차 조회한다. 보관함은 화면/탭을 열 때만 조회한다.
- **공유 링크(2026-11-28)**: Google Maps URL의 장소명·좌표·Place ID는 **요청을 확인하기 위한 힌트**로만 쓰고, 서버나 DB에 Google 콘텐츠로 저장하지 않는다. 최종 장소는 기존 Places SDK의 GetPlace/Text Search가 돌려준 `PlaceInfo`이고, 영구 저장은 기존 정책대로 Place ID와 사용자 입력 alias뿐이다. 지도 중심(`@`)은 검색 기준일 뿐 장소 좌표로 등록하지 않는다. URL 해석 자체는 Google API가 아니므로 새 키·새 결제 경로가 없다 → [구글 지도 공유 링크로 장소 추가](../features/maps-link-import.md).
- **음식 종류 한글 라벨(2026-11-28)**: 검색 `SEARCH_FIELDS`에 이미 포함된 `primaryType`·`types`만 사용해 `PlaceInfo.cuisineLabel`을 계산한다. 추가 필드·HTTP 호출·DB 저장은 없다. `japanese_restaurant`/`restaurant` 같은 포괄 타입은 표시하지 않고, 이름은 명시적 음식 단어가 있을 때만 보조로 쓴다 → [음식 종류별 아이콘·한글 라벨·대체 사진](../features/cuisine-icons-and-photos.md).
- **현재 영업 여부**: 검색·상세 field mask에 `currentOpeningHours`와 `utcOffsetMinutes`를 요청한다. JavaScript SDK에는 `openNow` getter가 없고 `Place.isOpen()`은 beta 채널 전용이므로, `src/logic.ts`의 `isOpenNow()`가 `periods`와 UTC 오프셋으로 계산한다. `PlaceInfo.openNow`는 런타임 캐시에만 두고 DB/localStorage에 저장하지 않는다. `currentOpeningHours`는 Nearby Search/Place Details의 Enterprise SKU 트리거지만 기존 검색의 `rating` 등과 함께 요청되어 HTTP 호출을 추가하지 않는다. ([Place Data Fields](https://developers.google.com/maps/documentation/places/web-service/data-fields))
- **Maps Demo Key 는 사진·후기를 주지 않는다**(2026-11-27 확인). 사진이 없을 때는 Wikimedia Commons 에서 이름이 맞는 주변 사진을 찾아 출처와 함께 보여준다 → [음식 종류별 아이콘과 대체 사진](../features/cuisine-icons-and-photos.md). Google 문서: "User-generated content, such as user-submitted photos and reviews, is not available through the Maps Demo Key." 실제로 에펠탑 Place Details 가 평점 4.7·리뷰 501,749개인데도 `photos: 0`, `reviews: 0` 으로 왔다. 같은 키에 결제 계정을 연결하면 코드 변경 없이 채워진다. 앱은 사진이 없을 때 "사진을 불러올 수 없어요" + Google 지도 사진 링크를 보여준다(`src/PlaceDetail.tsx`).

## GetPlace 일일 할당량·400/429 처리 (2026-11-27)
- Places API (New) `GetPlace` 는 검색과 **별도**로 프로젝트당 **하루 100회**(`GetPlaceRequestPerDayPerProject`, `quota_limit_value: 100`) 제한이 있다. Demo Key 로 실제 429 응답에서 확인했다.
- 증상: 앱을 열 때 저장된 장소 ID 를 `ensure()` 로 한꺼번에 조회하면서 3건이 동시에 429 가 났고, 상세를 열면 추가로 429 가 났다. 응답 메시지가 `limit 'GetPlaceRequest per day'` 라서 재시도로는 풀리지 않는 **일일 소진**이었다.
- 대응: `withGoogleUsage()` 가 실제 호출 직전에 Supabase RPC로 1회를 **원자 예약**하고, `enqueuePlace()` 가 GetPlace 를 한 번에 하나씩 300ms 간격으로 보낸다. 429 를 만나면 `pinlog.placeQuotaUntil` + `googleUsage` 의 **GetPlace 전용** 차단을 **다음 태평양 자정**(Google 할당량 초기화 시각)까지 기록한다. 그날은 네트워크 요청 없이 `error` 상태로 두고, 검색 등 다른 API는 계속 쓸 수 있다. 상세 사진은 Commons 폴백을 계속 시도하고, 현지어 이름 조회도 할당량이 없으면 건너뛴다.
- 화면: 일정 첫 진입의 **빨간 오류 배너와 "정보를 불러오지 못한 장소" 문구를 없앴다**. 정보가 없으면 alias → 실시간 이름 → `장소`/`숙소` 중립 라벨을 쓰고, 상세가 없어도 일정 행은 항상 남긴다. 장소·숙소·보관함 추가/수정 폼에서 사용자가 직접 별칭을 입력할 수 있으며, Google 이름을 자동으로 저장하지 않는다. 할당량 소진 시에만 회색 `hint` 로 안내한다. 편집 시트의 재시도는 유지한다.
- **자동 복구(2026-11-27)**: 실패한 place ID 를 `failedIds` 에 남기고, 한도 차단 중에는 요청 없이 1분마다 만료를 확인하다가 풀리면 `retryFailed()` 가 자동 재조회한다. 탭 복귀·네트워크 복구에도 확인하므로, 예전처럼 사용자가 검색해 캐시를 다시 채우지 않아도 이름이 돌아온다. `ensure()` 에서 2곳 이상이 동시에 실패하면 무조건 일일 소진으로 보던 휴리스틱은 400·네트워크 오류 한 번으로 GetPlace 를 하루 종일 막을 수 있어 제거했다(실제 429는 `isQuotaError`/`withGoogleUsage` 가 GetPlace 전용으로 차단한다).
- 소진 중에는 Google 콘텐츠 저장 금지 원칙 때문에 이름을 대신 채울 수 없다. 별칭 또는 중립 라벨이 정상 동작이고, 복구는 자동이다.
- **검색 더 불러오기(2026-11-27)**: JS SDK 3.66 에는 검색 `pageToken` 이 없어 `searchMore()` 가 지도 영역을 3×3 칸으로 나눠 칸당 1회씩 최대 8칸을 조회한다. 이미 본 place ID 는 제외하고, `essential: false` 라 90%에서 멈춘다 → [지도 장소 카드·검색](../features/map-place-card-and-search.md).
- `SearchText` 400: `locationBias` 사각형의 폭이 180°를 넘으면 `Invalid rectangle viewport`(400) 다. 도시 이름으로 처음 지도 위치를 잡을 때 쓰던 전 세계 범위(east 180 / west -180)가 원인이었다. `searchText()` 는 **빈 검색어를 요청하지 않고**, 폭이 180°를 넘는 bias 는 생략한다.
- 한계: 회로 차단은 429 **반복**을 막을 뿐 Google 할당량을 늘리지 않는다. 지속적으로 상세를 보려면 결제 계정을 연결한 표준 키가 필요하다. 앱 쪽에서는 보관함 지연 조회·동일 요청 병합·60초 캐시로 호출을 줄였다. 검증 중 앱 활동으로 Nearby 성공 12 units·GetPlace `RESOURCE_EXHAUSTED` 1건이 모니터에 기록됐지만, 통제된 429 재현은 하지 않았다.
- 앱이 확인한 SearchText/Nearby/Maps JS의 공식 일일 한도는 없다. 따라서 앱 기본 한도는 GetPlace 100 외에는 0(제한 없음)이며, Google Cloud Console 할당량이 최종 기준이다. 전체 구조는 [Google API 사용량 보호](google-api-usage-guard.md).
- **SearchText 일일 429 UI 처리 (2026-11-28 수정)**: `withGoogleUsage('places-search-text', …)`가 429에서 `places-search-text` 차단을 기록하지만, 여행 홈의 Hot Pepper 단독 가게 모달은 `e.message`를 그대로 렌더해 `RESOURCE_EXHAUSTED ... SearchTextRequest per day` 원문이 보였다. `places.ts`의 `searchErrorMessage()`가 `searchQuotaDead()`/`isQuotaLike()`로 한도 소진을 판정해 “오늘 Google 장소 검색 한도를 모두 사용했어요…” 안내로 바꾸고, Hot Pepper 정보는 유지한다. 같은 원문 노출을 `Editor` 탐색·`Explore` 검색·숙소 검색에서도 제거했다. 차단 중에는 Places 검색 요청을 보내지 않고 재시도 버튼도 숨긴다. 실제 Google 429 재현 대신 localStorage 차단 상태와 Hot Pepper mock으로 확인했다.

## 개인·비공개·비상업 앱도 같은 약관 (2026-11-28 질의)
- Google Maps Platform 약관과 Places 정책에는 개인용·비상업·비공개 예외가 없다(찾은 범위 안에서). API 키로 호출하는 순간 같은 캐싱 제한이 적용된다. 따라서 Google 장소명을 자동으로 DB 에 저장하는 것은 비공개 개인 앱에서도 위반이다.
- 현실적 위험: 혼자 쓰는 앱이 적발될 가능성은 낮지만, 제재가 오면 대상은 API 키·결제 계정 정지다.
- 대안: ① 사용자가 직접 입력한 이름을 `alias` 로 저장(현재 구현) ② 결제 계정을 연결해 GetPlace 100회/일 한도를 풀고 이름을 매번 실시간 조회. ②면 이름을 저장할 이유 자체가 사라진다.
- Google 이름을 입력란에 미리 채워 두고 저장하는 방식은 자동 저장과 사실상 같아 회색 지대다.

화면 동작은 [지도 장소 카드·검색](../features/map-place-card-and-search.md).
