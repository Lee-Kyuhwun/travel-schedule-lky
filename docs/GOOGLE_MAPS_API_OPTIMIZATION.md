# Google Maps API 호출 최적화 · 사용량 보호 설계

> 대상: PINLOG (Next.js 16 App Router + React 19 + TypeScript + Supabase)
> 범위: 앱이 브라우저에서 직접 호출하는 Google Maps Platform 호출 전체와, 그 호출을 감싸는 사용량 계층
> 최종 수정: 2026-11-29

> **2026-12-07 갱신**: 남아 있던 자동 GetPlace 4경로(일정 이름 자동 복원 `ensurePlaceNames`, 좌표 없는 장소의 `ensure()` 자동 조회, 탭 복귀·1분 자동 재조회, 검색 결과 상세 자동 조회)를 제거하고 모두 버튼 요청으로 바꿨다. 같은 Place ID 기본 조회는 single-flight로 1회만 나간다. 근거·전후 수치는 [Wiki: Google Maps DB First §0](../wiki/concepts/google-db-first.md).

> **2026-11-29 갱신**: 저장 별칭·PINLOG/OSM 이름·30일 좌표로 먼저 최소 카드를 만들고, Google 상세는 사용자가 `Google 정보 불러오기`를 눌렀을 때만 호출하는 DB First 경로를 추가했다. 월간 API/사용자/전체 예산과 11인자 `reserve_google_api_call`도 추가했다. 최신 구조·호출 전수표·한계는 [Wiki: Google Maps DB First](../wiki/concepts/google-db-first.md)를 우선한다.

---

## 1. 요약

- 앱-주도 Google 호출을 **`src/googleUsage.ts`의 `withGoogleUsage()` 한 계층**으로 모았다.
- 실제 Google 호출 직전에 **Supabase RPC `reserve_google_api_call()`** 로 원자적으로 예약한다. 새로고침·서버 재시작·여러 브라우저에서도 사용자/전체 카운터가 초기화되지 않는다.
- 마이그레이션 전이거나 네트워크가 끊기면 **localStorage 폴백**으로 동작하고, 모니터에 `로컬 폴백`으로 명시한다.
- 70% 경고, 90% 비필수 호출(홈 추천·현지어 이름) 중지, 100% 신규 호출 차단. 429/`OVER_QUERY_LIMIT`는 재시도하지 않고 태평양시 자정까지 차단하며, 차단 상태를 `google_api_blocks`에 저장해 다른 브라우저/사용자도 공유한다.
- 홈 인기 장소는 **페이지 진입 시 자동 2회 호출 → 사용자 버튼을 눌렀을 때 명소→맛집 순차 1회씩**으로 바꿨다.
- 검색은 **최소 2자·동일 요청 병합·60초 런타임 캐시**를 적용했다. 현재 검색 UI는 제출형이라 키 입력마다 호출하지 않는다.
- 보관함 장소는 여행 편집 화면 진입 시 전체 조회하지 않고, **보관함 화면/보관함 탭을 열 때** 조회한다.
- 개발자 모니터(`#/usage`)에서 API별/일별/잔여/차단/오류/중복 병합/최근 내역을 확인한다.

> **가장 중요한 한계**: Google Maps JS SDK는 브라우저가 직접 호출한다. 개발자도구로 SDK를 직접 호출하면 이 계층을 우회할 수 있다. 이 설계는 *앱이 만드는 호출*을 줄이고 한도 초과를 조기에 막는 안전장치이며, Google Cloud Console의 실제 할당량을 대체하지 않는다.

---

## 2. 기존 구조와 문제점

### 2.1 기존 호출 구조

```text
브라우저
 ├─ loadGoogle() ................ Maps JavaScript API 스크립트 1회
 ├─ Place.searchByText() ....... 도시 검색어 / 여행 도시명 검색
 ├─ Place.searchNearby() ....... 도시 카테고리(인기순+거리순 2회), 숙소 주변 검색
 ├─ Place.searchNearby() ....... 홈 인기 명소/맛집(카테고리별 1회, 마운트 시 자동 2회)
 └─ Place.fetchFields() ........ GetPlace: 검색 결과 캐시 미스, 상세 카드, 현지어 이름
```

- Geocoding / Directions / Routes / Distance Matrix / Autocomplete / Place Photos API 호출은 **없다**.
- 길찾기는 `Google Maps URL`로 열고, 직선거리는 Haversine으로 계산한다.
- 사진은 Google Photo API가 아니라 GetPlace 응답의 `photos` 필드에서 URL을 받아 `<img loading="lazy">`로 표시한다. Demo Key에서는 이 필드가 비어 Wikimedia Commons 폴백을 쓴다.

### 2.2 문제

1. **홈 진입만으로 Nearby 2회**: `PopularPlaces`가 마운트되면 명소·맛집을 동시에 조회했다. 사용자가 보지 않아도 호출이 발생하고, 개발 Strict Mode에서는 effect가 두 번 실행되어 중복될 수 있었다.
2. **동일 검색 중복**: 빠르게 같은 검색을 제출하거나 두 컴포넌트가 같은 도시를 조회하면 요청이 각각 나갔다.
3. **여행 편집 진입 시 보관함 전체 GetPlace**: `state.vault`의 모든 Place ID를 `ensure()`에 넣어, 보관함을 열지 않아도 상세 기본 조회가 발생했다.
4. **일일 한도가 브라우저 메모리/localStorage에만 존재**: 다른 브라우저·사용자·기기에서 각자 카운트되어 전체 프로젝트 한도를 보호하지 못했다.
5. **한도 도달 전 예방 부재**: 429가 난 뒤에야 막았고, 70/90% 단계·비필수 기능 제한이 없었다.
6. **상세 중복 요청**: 같은 장소 카드를 반복해서 열거나 현지어 조회가 겹칠 때 캐시 외 경로가 있었다.
7. **검색어 1자/빈 검색**: Google이 400을 주거나 품질이 낮은 호출이 발생할 수 있었다.

---

## 3. API별 호출 위치 · 조건 · 빈도 · 과금/집계 · Demo 지원

| API / SDK | 코드 위치 | 실행 조건 | 호출 빈도(코드 경로) | 중복 방지 | 과금·집계 기준 | Demo Key |
|---|---|---|---|---|---|---|
| Maps JavaScript API | `places.ts` `loadGoogle()` | 지도/Places 라이브러리 최초 사용 | 페이지 생애 1회 (`loading` Promise + `importLibrary` 존재 검사) | 모듈 Promise 싱글톤 | Maps JS 지도 로드(동적 지도) SKU, 스크립트 로드 1회를 앱에서 1 unit으로 예약 | 지원 |
| Places API (New) Text Search | `places.ts` `searchText()` | 도시 페이지 검색 제출, 여행 도시명으로 중심 찾기 | 검색 1회당 1요청, 최대 20결과 | 최소 2자, 동일 요청 병합, 60초 캐시, `SEARCH_FIELDS` | Text Search 요청 1회. 검색은 목록 필드만, 상세에서 사진·후기·요약 추가 | 지원(사진·후기 필드 제외) |
| Places API (New) Nearby Search | `places.ts` `searchNearby()` | 도시 카테고리 선택, 숙소 주변 검색 | 호출 1회당 **2요청**(인기순+거리순) | 동일 카테고리·영역 병합, 60초 캐시, 단일 예약에 2 units | Nearby Search 요청 수 기준 | 지원 |
| Places API (New) Nearby Search(인기) | `places.ts` `searchPopular()` | 홈 인기 장소 버튼 | 카테고리 1회당 1요청, 사용자 클릭 시 명소→맛집 순차 | 60초 런타임 캐시, 90%에서 중지 | Nearby Search 요청 1회 | 지원 |
| Places API (New) GetPlace | `places.ts` `details()`, `ensureDetail()` | 검색 결과 캐시 미스, 상세 카드 열기, 현지어 이름 | 기본 1 + 상세 1 + 현지어 1(국가별) | `cache`/`detailsCache`, `ensure` 중복 제거, 300ms 직렬화 | GetPlace 요청 수. **실제 확인: `GetPlaceRequest per day` 100/프로젝트(Demo Key)** | 지원(사진·후기·`googleMapsLinks`는 제외) |
| Place Photos API | 없음 | — | 0 | — | — | — |
| Autocomplete | 없음 | — | 0 | — | — | — |
| Geocoding | 없음 | — | 0 | — | — | — |
| Directions / Routes / Distance Matrix | 없음(URL/Haversine) | 사용자가 길찾기 링크를 열 때만 | 0 (앱 API 호출 없음) | — | — | — |

### 3.1 공식 한도에 대한 정직한 범위

- **확인된 값**: 실제 429 응답의 `quota_limit_value: "100"`, `quota_metric: GetPlaceRequest`, `quota_id: GetPlaceRequestPerDayPerProject`. 초기화는 태평양시 자정. 이 값만 `NEXT_PUBLIC_GOOGLE_GET_PLACE_DAILY_LIMIT=100` 기본값으로 반영했다.
- **확인하지 못한 값**: Text Search / Nearby Search / Maps JS의 프로젝트별 일일 한도는 이 프로젝트에서 429로 확인하지 못했다. 따라서 **임의의 숫자를 기본 한도로 넣지 않았고** 기본값을 `0`(앱 제한 없음)으로 두었다. 필요하면 `.env.local`에서 사용자가 명시한다.
- **과금**: New Places는 요청 제품/SKU와 Field Mask에 따라 과금이 달라질 수 있다. 이 문서는 "요청 횟수"를 앱 집계 단위로 쓰며, 금액을 임의로 계산하지 않는다. 최종 금액·할당량은 Google Cloud Console이 기준이다.
- 공식 문서: [Places API usage and billing](https://developers.google.com/maps/documentation/places/web-service/usage-and-billing), [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript), [Google Maps Platform Terms](https://cloud.google.com/maps-platform/terms).

---

## 4. 개선된 아키텍처

```text
[화면]
  Explore / Editor / Sheet / Vault / GoogleMap
        │  searchText, searchNearby, searchPopular, ensure, ensureDetail
        ▼
[장소 서비스]  src/places.ts
  ├─ 최소 길이 / Field Mask / 300ms 직렬화 / 런타임 캐시
  ├─ sharedRequest()  ← src/lib/requestCache.ts
  │  같은 키의 동시 요청은 Promise 1개, 60초 TTL
  └─ 장소 좌표 L2 캐시  ← src/lib/placeCoordCache.ts
     place_id/lat/lng만, 최대 30일, 50개 batch read
        ▼
[사용량 계층]  src/googleUsage.ts
  ├─ usageLimits.ts: parseLimit, decide, 70/90/100, PT 자정
  ├─ reserve(): Supabase RPC (원자 카운터)
  ├─ local fallback: localStorage (마이그레이션 전/오프라인)
  ├─ finish(): 성공·오류·429 결과 기록, 429면 google_api_blocks에 차단 저장
  └─ usageQuotaDead(): 일일 차단 상태
        │
        ▼
[Supabase PostgreSQL]
  google_api_usage           (user, day, api)  ← 사용자·API 일일
  google_api_usage_minute    (user, minute, api)
  google_api_usage_global    (day, api)        ← 전체 사용자 합계
  google_api_events          (최근 이벤트, Google 콘텐츠 없음)
  google_api_blocks          (API별 429 차단, 다른 브라우저와 공유)
  google_place_coords        (place_id/lat/lng만, 최대 30일)
  reserve_google_api_call()  security definer, UPSERT 행 잠금
  finish_google_api_event()
        │
        ▼
[Google Maps Platform]  실제 SDK 호출 (앱이 통제 가능한 경로)
```

### 4.1 예약 흐름

1. 화면이 `searchText` 등을 호출한다.
2. `places.ts`가 캐시/최소 길이/동일 요청 병합을 먼저 검사한다.
3. `withGoogleUsage()`가 `reserve_google_api_call(p_api, p_feature, p_units, ...)`을 호출한다.
4. RPC는 `google_api_blocks`의 유효한 429 차단을 먼저 확인한다. 차단 중이면 Google 호출 없이 `quota-block`을 돌려준다.
5. 차단이 아니면 사용자·일·API UPSERT, 분당 UPSERT, 전체 UPSERT를 한 트랜잭션에서 수행하고 한도 판정 결과를 돌려준다.
6. 허용이면 실제 Google SDK 호출, 끝나면 `finish_google_api_event()`로 성공/오류/할당량 초과를 기록한다. `quota`면 `google_api_blocks`에 차단을 저장한다.
7. 거부면 Google을 호출하지 않고 `GoogleUsageError`를 던진다.

### 4.2 원자성

- `insert ... on conflict do update set calls = u.calls + excluded.calls`는 Postgres 행 잠금으로 동시 요청을 직렬화한다.
- 예약과 차단 판정이 같은 RPC 트랜잭션이므로, 두 탭이 동시에 99/100을 읽고 둘 다 통과하는 경쟁 조건을 피한다.
- 사용자 전체/전체 사용자 합계는 같은 트랜잭션의 `sum(calls)`로 계산한다.
- 429 차단은 localStorage뿐 아니라 `google_api_blocks`에 저장한다. 다른 브라우저/사용자도 같은 API를 호출하기 전에 RPC에서 거부되므로, 각 브라우저가 429를 한 번씩 맞는 일을 줄인다.
- 브라우저 로컬 폴백은 원자적이지 않다(브라우저 하나 한정). 이 한계는 모니터에 `로컬 폴백`으로 표시한다.

### 4.3 DB L2 장소 좌표 캐시 — 정책상 허용된 범위만

Google Maps Platform Service Specific Terms 15.3은 **Places API의 latitude/longitude만 최대 30일** 캐시하도록 허용하고, place_id는 기간 제한 없이 저장할 수 있다. 이름·주소·평점·리뷰·사진 URL·검색 결과는 이 예외에 포함되지 않으므로 **전체 응답을 DB에 저장하지 않았다**. 전체 응답 캐시는 Terms 3.2.3(b)와 Places 정책에 어긋난다.

- 테이블: `google_place_coords(place_id, lat, lng, fetched_at, expires_at)`. 이름/평점/리뷰 컬럼 자체가 없다.
- 마이그레이션: `20261127134000_google_place_coords.sql`. `expires_at <= fetched_at + interval '30 days'` CHECK로 상한을 DB가 강제한다.
- 쓰기: `upsert_google_place_coords(jsonb)` security definer RPC, 최대 100개 batch. 앱은 검색·상세 성공 시 80ms 동안 모아서 한 번만 쓴다.
- 읽기: 메모리 L1 → Supabase L2 cache-aside. L2는 50개씩 `.in()` batch SELECT라 장소 수가 늘어도 N+1 쿼리가 생기지 않는다. 만료 행은 RLS SELECT 정책에서도 숨긴다.
- 정리: `prune_google_place_coords()`가 만료된 행을 한 번에 최대 500개 지운다. 오래된 행을 읽지도 않으므로 TTL이 지나면 Google 호출에 영향을 주지 않는다.
- **효과의 한계**: 이름·평점 자체는 캐시할 수 없다. 다만 2026-11-29부터 저장 별칭/PINLOG 이름과 좌표를 결합한 최소 카드로 반복 GetPlace를 생략하고, 사용자가 `Google 정보 불러오기`를 눌렀을 때만 상세를 새로 받는다. 좌표가 없는 장소는 최초 1회 GetPlace가 필요하다.

---

## 5. 사용량 제한 정책

| 단계 | 동작 |
|---|---|
| 70% | 개발자 콘솔 경고 1회, 모니터에 `70% 경고` 배지. 호출은 계속 |
| 90% | 홈 인기 장소(`searchPopular`)와 현지어 이름(`native-name`) 같은 **비필수** 호출 중지. 검색·상세 등 핵심 기능은 유지 |
| 100% | 해당 일일/전체 한도 소진. 앱-주도 Google 호출 전체 차단, 태평양시 자정까지 유지. 일정·메모·보관함·지도 표시는 계속 동작 |
| 429 / `OVER_QUERY_LIMIT` | 재시도하지 않음. 태평양시 자정(분당 제한이면 1분)까지 차단하고, `google_api_blocks`로 다른 브라우저/사용자와 공유 |
| 일시적 네트워크/5xx | 600ms 후 **1회만** 재시도. 400/401/403/429는 재시도하지 않음 |

- 한도 값이 `0`이면 그 항목은 검사하지 않는다. 공식 Google 한도를 확인하지 않은 API에 임의 숫자를 넣지 않기 위한 규칙이다.
- 90% 판정은 예약 시점의 카운터 기준이다. 이미 진행 중인 요청은 취소하지 않는다(브라우저 `fetch`/SDK 중단은 보장되지 않음).
- 분당 제한은 **API별**(`p_api_minute`)과 **사용자 전체 합계**(`p_user_minute`)를 별도로 센다. 100% 차단과 달리 다음 분에 자동 해제된다.
- 날짜 키는 `(now() at time zone 'America/Los_Angeles')::date`로 서버에서 계산한다. 브라우저 시간대가 달라도 Google 일일 할당량과 같은 날짜를 쓴다.

---

## 6. 기능별 최적화

### 6.1 지도

- 스크립트는 `loading` Promise로 1회만 추가하고, 이미 `google.maps.importLibrary`가 있으면 재사용한다.
- `GoogleMap`은 `useEffect([])`에서 `new google.maps.Map`을 한 번만 만들고 `map.current`를 재사용한다.
- 마커/폴리라인은 지도 재생성 없이 기존 `drawn`만 제거·추가한다.
- `idle` 이벤트는 보이는 영역을 콜백에 전달할 뿐 Google API를 호출하지 않는다. 지도 이동·확대/축소로 검색하지 않는다.
- 첫 진입 위치는 한 번만 계산하고 `watchPosition`으로 계속 따라가지 않는다.
- **카메라를 옮기는 코드는 두 곳뿐**: `fit(pins)`(여행/일차 탭 변경·일정 핀 수 변경)와 `focus`(텍스트 검색 결과·내 위치·보관함 선택). 카테고리 칩·시트 열림·목록 선택은 카메라를 건드리지 않는다.
- `fitKey` 는 `여행ID:일차탭` 만 쓴다. 2026-11-28 이전에는 시트 열림 여부(`:sheet`)까지 포함해, 카테고리를 누를 때 시트가 열리며 `fit(pins)` 가 실행되고 지도가 일정 핀 전체에 맞춰지며 도시 전체로 축소됐다(사용자가 본 "지도 초기화"). 시트는 카메라와 무관하므로 키에서 뺐다.
- `GoogleMap` 은 `memo` 로 감싸고 부모 콜백(`onPin`/`onResult`/`onView`)을 `useCallback` 으로 고정했다. 검색어 입력·시트 토글 같은 무관한 상태 변경은 지도 컴포넌트를 다시 렌더하지 않는다. 지도 객체와 마커는 `useRef` 에 살아 있어 재생성되지 않는다.
- 카메라 영역은 `view.current`(ref)에만 저장하고 렌더 상태로 승격하지 않는다. 지도 이동·확대/축소 자체는 API 를 부르지 않으므로 이동 디바운스가 필요한 지점이 없다. 호출이 몰리는 곳은 연속 카테고리 변경뿐이라 250ms 디바운스와 "같은 카테고리 재탭 시 재조회 금지"를 적용했다.

### 6.2 검색

- 검색어는 `trim()` 후 **2자 미만이면 요청하지 않는다**. 빈 검색어 400도 방지한다.
- 현재 도시/장소 검색은 **폼 제출형**이다. 키 입력마다 호출하지 않으므로 디바운스 상수를 두지 않는다. 향후 자동완성을 붙일 때 그 경로에만 디바운스를 추가한다.
- `sharedRequest()`가 같은 검색어·영역의 동시 요청을 하나의 Promise로 합친다.
- 60초 TTL 런타임 캐시로 같은 도시/카테고리 탭을 오갈 때 재호출하지 않는다. localStorage에 Google 콘텐츠를 저장하지 않는다.
- `maxResultCount: 20`으로 결과 수를 제한한다.
- 오래된 응답은 화면의 `req.current` 요청 번호로 무시한다(`CityPage`, `Editor`).
- Autocomplete를 사용하지 않으므로 세션 토큰도 없다. 도입 시 `AutocompleteSessionToken`을 검색 세션당 1개 만들고, 세션 종료 시 Place Details로 전환하는 패턴이 필요하다.

### 6.3 장소 상세

- 목록 조회는 `SEARCH_FIELDS`(id·이름·주소·좌표·평점·타입·현재 영업시간·영업상태)만 요청한다.
- 상세 카드를 열 때만 `DETAIL_FIELDS`(사진·후기·리뷰 요약·정규 영업시간·웹사이트·링크·가격대)를 요청한다.
- `ensure()`/`ensureDetail()`이 캐시와 로딩 상태를 확인해 같은 장소의 동시 중복 요청을 막는다.
- `enqueuePlace()`가 GetPlace를 300ms 간격으로 직렬화해 연속 호출 429를 줄인다.
- 한국어 `requestedLanguage: 'ko'`를 우선 사용하고, 일본 등 지원 국가에서만 현지어 이름을 **추가 1회** 조회한다. 현지어 조회는 90%에서 생략된다.
- 상세 카드가 닫혀도 캐시는 유지하지만, Google 콘텐츠를 영구 저장하지 않는다.

### 6.4 장소 이미지

- 별도 Place Photos API 호출은 없다. GetPlace의 `photos` 필드를 상세 카드에서 최대 4장만 사용한다.
- `<img loading="lazy" decoding="async">`로 화면에 가까운 사진만 브라우저가 요청한다.
- Demo Key에서 `photos`가 비면 Wikimedia Commons 폴백(서버 API `/api/v1/place-image`)을 쓴다. 그마저 없으면 **갤러리 영역 자체를 렌더하지 않는다**(2026-11-28). 기본 이미지·빈 영역·깨진 아이콘을 남기지 않고 이름·평점·주소가 바로 올라온다.
- `<img onError>` 로 실패한 URL 은 모듈 스코프 `Set` 에 기록해 다시 `<img>` 로 걸지 않는다. 카드를 닫았다 다시 열어도 같은 URL 을 재요청하지 않는다. Hot Pepper 카드도 사진이 없거나 실패하면 이미지 영역을 렌더하지 않는다.
- 사진 URL·리뷰를 DB/localStorage에 영구 저장하지 않는다. 표준 키 전환 후에도 이 정책을 유지한다.

### 6.5 보관함·일정

- 저장하는 것은 Place ID, 사용자가 쓴 alias/note, 그리고 정책상 허용된 좌표뿐이다.
- 여행 편집 화면에서 `state.vault` 전체를 `ensure()`에 넣지 않는다. 일정·숙소만 조회한다.
- 보관함 화면(`VaultScreen`)과 하단 시트의 보관함 탭(`VaultView`)을 실제로 열 때만 `ensure()`한다.
- 지도 마커를 바꾸거나 목록에서 선택하는 것만으로 상세 GetPlace를 호출하지 않는다. 상세는 카드가 열릴 때만(`useDetail`) 호출한다.
- 보관함을 다시 클릭해도 캐시가 있으면 재조회하지 않는다.

### 6.6 한도 소진 시 저장된 일정 표시

- 저장된 일정 행은 Google 상세 조회 성공 여부와 무관하게 **항상 렌더링**한다.
- 표시 우선순위: 사용자 alias → 메모리 상세 이름 → 중립 라벨 `장소`/`숙소`.
- 로딩·오류 문구(`불러오는 중…`, `정보를 불러오지 못한 장소`)를 저장된 행의 이름으로 쓰지 않는다.
- 상세가 없어도 `google_place_coords`의 좌표로 지도 핀·직선거리·길찾기 링크를 만든다. 좌표도 없으면 핀만 생략하고 일정 행은 남긴다.
- 장소/숙소/보관함 추가 폼에서 **사용자 별칭**을 입력할 수 있다. Google 이름을 복사해 저장하는 것이 아니라 사용자가 직접 쓴 값만 DB에 남긴다.
- 이 동작은 Google 콘텐츠 캐시가 아니며, 이름·평점·사진은 한도 회복 뒤 다시 조회한다.

### 6.7 현재 영업중 표시·필터

- `Nearby Search`·`Text Search`의 field mask에 `currentOpeningHours`와 `utcOffsetMinutes`를 포함한다. 호출 횟수는 늘지 않고, 기존 검색 응답에서 영업 여부를 계산한다.
- Google Maps JavaScript API의 `OpeningHours`에는 `openNow` getter가 없고 `Place.isOpen()`은 beta 채널 전용이다. 이 앱은 `currentOpeningHours.periods`와 `utcOffsetMinutes`로 **장소 현지 시각의 영업 여부를 로컬 계산**한다(`src/logic.ts`의 `isOpenNow`).
- `PlaceInfo.openNow`는 검색 결과의 **런타임 캐시에만** 둔다. Google 콘텐츠이므로 DB/localStorage에 저장하지 않는다.
- 장소 목록의 `현재 영업중` 버튼은 `openNow === true`인 항목만 남기고, 지도 결과 핀도 같은 상태로 필터한다. 영업 여부가 `undefined`인 장소는 필터에서 제외하며 빈 결과 안내에 그 수를 표시한다.
- Google 공식 Place Data Fields 기준 `currentOpeningHours`는 Nearby Search·Place Details의 Enterprise SKU 트리거다. 현재 Nearby/Text 검색은 이미 `rating` 등을 요청해 Enterprise/Pro 범주이며, 이번 필드는 **추가 HTTP 호출을 만들지 않는다**(과금 등급은 Google 콘솔·공식 SKU 문서가 최종 기준).
- 실제 확인: 2026-11-27 오사카 주변 음식점 26곳을 조회했을 때 영업 중 1곳·영업 종료 다수·영업시간 미등록 일부가 표시됐고, `현재 영업중`을 누르자 목록과 지도 핀이 1곳으로 줄었다.
- **음식 종류 한글 라벨(2026-11-28)**: 검색 `SEARCH_FIELDS` 에 이미 포함된 `primaryType`·`types` 만 `cuisineLabelOf()` 로 해석한다. 추가 HTTP 호출·field mask·응답 크기 변화는 없고, 검색 결과 1건당 정적 매핑 1회(20만 회 139.9ms·0.70µs/회, 단일 측정)다. 라벨은 런타임 `PlaceInfo` 에만 두고 DB/localStorage 에 저장하지 않는다.

### 6.8 거리·길찾기

- 직선거리는 Haversine으로 계산한다.
- 실제 경로·소요 시간은 사용자가 `길찾기`를 눌러 Google Maps URL을 열 때 Google 지도에서 계산한다. 앱은 Directions/Routes/Distance Matrix를 호출하지 않는다.
- 일정 전체의 이동 경로를 자동으로 반복 계산하지 않는다.

### 6.9 메인·추천

- 홈 인기 장소는 **진입 시 자동 조회하지 않는다.** 사용자가 `인기 장소 불러오기`를 누르면 명소 → 맛집을 **순차** 조회한다.
- 이미 60초 런타임 캐시가 있으면 버튼을 눌러도 API 0회다.
- 자체 도시 카탈로그(`cities.ts`)와 계절 추천은 Google 호출 없이 표시한다.
- 백그라운드 자동 갱신·프리페치 없음.

### 6.10 스크롤 더 불러오기·실패 자동 재조회

- JS Places SDK(3.66)는 Text/Nearby 검색에 `pageToken`을 노출하지 않는다. `src/places.ts`의 `searchMore()`가 검색 영역을 3×3으로 나눠 가운데를 뺀 8칸을 칸당 HTTP 1회로 조회하고, 이미 본 place ID는 제외한다.
- 텍스트 검색은 결과 중심으로 칸을 잡고(`viewAround`) 칸 사각형 `locationRestriction` 안에서 다시 검색하며, 주변 검색은 칸 중심·반경의 인기순 1회만 쓴다. 60초 `sharedRequest` 캐시와 `essential: false`(90% 중지)를 적용한다.
- 실패한 GetPlace ID는 `failedIds`로 추적한다. 한도 차단 중에는 요청 없이 1분마다 만료를 확인하고, 풀리면 `retryFailed()`가 자동 재조회한다. 탭 복귀·네트워크 복구에도 확인한다. 2곳 이상 동시 실패를 무조건 일일 소진으로 보던 휴리스틱은 제거했다.

---

## 7. 캐싱·데이터 정책

| 데이터 | 저장 위치 | 기간 | 근거 |
|---|---|---|---|
| Place ID, alias, note | Supabase (기존 테이블) | 사용자 데이터 유지 | Google 정책상 Place ID는 저장 허용, 사용자 작성 데이터는 자체 데이터 |
| Place 좌표(lat/lng) | Supabase `google_place_coords` | `fetched_at`부터 최대 30일 | Service Specific Terms 15.3의 Places API 좌표 캐시 예외 |
| 검색 결과(PlaceInfo) | 브라우저 메모리(`Map`) | 60초 TTL, 페이지 생애 | Google 콘텐츠 영구 저장 금지. 화면 전환 중복 호출만 방지 |
| 현재 영업 여부(`openNow`) | 브라우저 메모리(`PlaceInfo`) | 검색 결과와 같은 런타임 TTL | Google 콘텐츠. `currentOpeningHours`를 DB/localStorage에 저장하지 않음 |
| 음식 종류 라벨(`cuisineLabel`) | 브라우저 메모리(`PlaceInfo`) | 검색 결과와 같은 런타임 TTL | Google `types` 파생 표시값. DB/localStorage에 저장하지 않음 |
| 상세(사진 URL·리뷰) | 브라우저 메모리(`detailsCache`) | 페이지 생애 | 영구 저장 금지. 사진/리뷰는 재배포·재조회 시 새로 받음 |
| 사용량 카운터 | Supabase 테이블 | 일/분 단위 | Google 콘텐츠가 아닌 호출 메타데이터 |
| 429 API 차단 | Supabase `google_api_blocks` | API별, 자정/1분 | 다른 브라우저도 같은 429를 반복하지 않게 함 |
| 최근 호출 이벤트 | Supabase `google_api_events` | 최근 30건 조회 | API 종류·기능·결과만. 장소명·좌표·리뷰 없음 |
| 로컬 폴백 | localStorage | 일/분 키로 초기화 | 마이그레이션 전·오프라인 임시 |
| 사진/리뷰 원문 | 저장하지 않음 | — | Google Maps Platform 약관의 caching 제한 준수 |

- 사진 URL은 만료·정책 변경 가능성이 있으므로 DB에 저장하지 않는다.
- `reviewSummary` 같은 Google 생성 콘텐츠도 저장하지 않고 응답을 화면에만 쓴다.
- 이름·주소·평점·검색 결과는 30일 캐시 예외가 아니므로 **DB 전체 응답 캐시를 의도적으로 구현하지 않았다**. `google_place_coords`에는 좌표 컬럼만 존재해 잘못 저장할 컬럼 자체가 없다.
- 캐시 키에는 Google 콘텐츠(장소명 등)를 넣지 않고 검색어/좌표/카테고리만 사용한다.

---

## 8. 환경변수

`.env.example` 참고. 모두 브라우저에 노출되는 `NEXT_PUBLIC_*`이며 비밀 키가 아니다. 서버용 Google 키는 이 앱에서 사용하지 않는다.

| 변수 | 기본 | 의미 |
|---|---|---|
| `NEXT_PUBLIC_GOOGLE_GET_PLACE_DAILY_LIMIT` | `100` | GetPlace 앱 일일 상한. Demo Key에서 확인한 100 |
| `NEXT_PUBLIC_GOOGLE_GET_PLACE_MONTHLY_LIMIT` | `800` | GetPlace 월간 상한. Enterprise 무료 1,000의 80% 가정 |
| `NEXT_PUBLIC_GOOGLE_SEARCH_TEXT_MONTHLY_LIMIT` | `4000` | Text Search 월간 상한. Pro 무료 5,000의 80% 가정 |
| `NEXT_PUBLIC_GOOGLE_SEARCH_NEARBY_MONTHLY_LIMIT` | `4000` | Nearby 월간 상한. Pro 무료 5,000의 80% 가정 |
| `NEXT_PUBLIC_GOOGLE_MAPS_JS_MONTHLY_LIMIT` | `8000` | Maps JS 월간 상한. Essentials 무료 10,000의 80% 가정 |
| `NEXT_PUBLIC_GOOGLE_SEARCH_TEXT_DAILY_LIMIT` | `0` | Text Search 앱 일일 상한(0=제한 없음) |
| `NEXT_PUBLIC_GOOGLE_SEARCH_NEARBY_DAILY_LIMIT` | `0` | Nearby 앱 일일 상한(0=제한 없음) |
| `NEXT_PUBLIC_GOOGLE_MAPS_JS_DAILY_LIMIT` | `0` | Maps JS 로드 앱 일일 상한 |
| `NEXT_PUBLIC_GOOGLE_API_MINUTE_LIMIT` | `0` | API별 분당 상한(각 API에 동일 값 적용, 0=제한 없음) |
| `NEXT_PUBLIC_GOOGLE_USER_DAILY_LIMIT` | `0` | 사용자별 전체 Google 호출 일일 상한 |
| `NEXT_PUBLIC_GOOGLE_USER_MINUTE_LIMIT` | `0` | 사용자 전체(모든 API 합계) 분당 상한 |
| `NEXT_PUBLIC_GOOGLE_GLOBAL_DAILY_LIMIT` | `0` | 전체 사용자 합계 일일 상한 |

- `0`은 "앱 자체 제한 없음"이지 "Google 무료"가 아니다. Google Cloud Console 할당량은 별도다.
- 값을 바꾸면 Next.js를 재시작한다(`NEXT_PUBLIC_*`는 빌드 시 인라인).
- Supabase 마이그레이션: `20261127130000_google_usage.sql`, `...131000_google_usage_grants.sql`, `...132000_google_usage_api_minute.sql`, `...133000_google_usage_blocks.sql`, `...134000_google_place_coords.sql`. 로컬은 `npm run db:start`/`db:reset`, 운영은 `docs/database.md`의 절차로 적용한다. 적용 전에는 모니터가 `로컬 폴백`으로 표시된다.

---

## 9. Google Cloud Console 설정

1. **API 사용 설정**: Maps JavaScript API, Places API (New). (Legacy Places, Geocoding, Directions, Routes, Distance Matrix는 이 앱에서 사용하지 않으므로 켤 필요 없음)
2. **API 키 제한**:
   - 애플리케이션 제한: HTTP 리퍼러에 `http://localhost:3000/*`, `http://127.0.0.1:3010/*`, 배포 도메인만.
   - API 제한: Maps JavaScript API + Places API (New)만 허용.
   - 브라우저 키는 원래 공개된다. **서버용/서비스 계정 키를 `NEXT_PUBLIC_*`에 넣지 않는다.**
3. **할당량**: Google Cloud Console → Google Maps Platform → 할당량에서 프로젝트 일일 한도를 확인한다. 앱의 `.env` 한도는 이 값보다 **작게** 두어 앱이 먼저 부드럽게 차단하도록 한다.
4. **예산 알림**: 결제 계정에 예산·알림을 설정한다. 이 앱은 결제 계정을 자동 연결하거나 Demo에서 유료로 자동 전환하지 않는다.
5. **Demo vs 표준 키**: Demo Key는 지도·검색은 되지만 사용자 사진·후기·`googleMapsLinks`를 응답에서 제외한다. 표준 키로 바꿀 때는 같은 키에 결제를 연결하고, 위 API 제한을 다시 확인한다.
6. **모니터링**: 앱 모니터(`#/usage`)는 앱 예약 기준, Cloud Console은 Google 실제 사용량 기준이다. 두 숫자가 다를 수 있음을 전제로 본다.

---

## 10. 개선 전후 호출 횟수 (코드 경로 기준)

> 아래는 실제 Google 청구서/콘솔 측정값이 아니라 **코드가 만들 수 있는 요청 수를 시나리오별로 계산한 값**이다. 실제 감소율은 사용자 행동·캐시 적중·Demo Key 상태에 따라 달라진다. 검증되지 않은 절감률을 주장하지 않는다.

| 시나리오 | 개선 전 | 개선 후 | 비고 |
|---|---:|---:|---|
| 여행 탐색 홈 진입 후 인기 섹션을 보지 않고 이탈 | Nearby 2 (자동) | Nearby 0 | 홈 인기 장소 자동 조회 제거 |
| 여행 탐색 홈에서 인기 장소 1회 보기 | Nearby 2 (자동) | Nearby 2 (버튼, 명소→맛집 순차) | 사용자 의도 기반, 60초 캐시 시 0 |
| 같은 검색어 2회 연속 제출 | Text 2 | Text 1 | 동시/60초 캐시 병합 |
| 도시 카테고리 관광→맛집→관광 | Nearby 6 | Nearby 4 | 세 번째는 캐시 |
| 보관함 10곳이 있는 여행을 열기만 함 | GetPlace 기본 10 | GetPlace 0 | 보관함 화면을 열 때만 조회 |
| 같은 장소 상세 카드 3회 열기 | GetPlace 상세 3(+현지어 3) | 1(+현지어 1) | `detailsCache` |
| 지도 이동·확대/축소 10회 | 0 | 0 | 기존에도 호출 없음, 회귀 방지 |
| 1글자 검색 | Text 1(400 가능) | 0 | 최소 2자 |
| Strict Mode 여행 탐색 홈 진입(개발) | Nearby 4 가능 | 0 (버튼 전) | effect 자동 호출 제거 |

**해석 시 주의**: Nearby는 호출 1회당 실제 HTTP 2회(인기순·거리순)다. 표의 "Nearby 2"는 HTTP 2회를 뜻한다. GetPlace 상세는 기본 상세 1회 + 지원 국가의 현지어 1회를 별도로 센다.

---

## 11. 기술적 의사결정

### 11.1 Supabase RPC를 쓴 이유

- 서버리스/Vercel 환경에서도 **DB가 단일 기준**이 된다. 브라우저 메모리/localStorage는 기기·탭마다 분리된다.
- 별도 백엔드 서버나 Redis 없이 기존 Supabase(Postgres·RLS)를 재사용한다.
- `security definer` RPC로 클라이언트가 카운터를 직접 조작하지 못하게 하고, `auth.uid()`로 사용자를 서버에서 결정한다.
- RLS는 사용자별 select만 허용하고, 쓰기는 RPC로만 한다.

### 11.2 localStorage 폴백을 둔 이유

- 마이그레이션 미적용/오프라인에서도 앱이 완전히 막히지 않게 한다. 대신 `persisted=false`로 **명시**해 전체 보호가 아니라는 점을 숨기지 않는다.
- 5분간 DB 재시도를 쉬어 매 호출마다 RPC 실패 로그가 쌓이지 않게 한다.

### 11.3 60초 메모리 캐시를 쓴 이유

- Google 정책상 장소 콘텐츠를 영구 저장하지 않으면서, 탭 전환·동일 검색의 중복 호출만 줄인다.
- 60초는 개발 중 반복 탐색을 줄이는 보수적 값이며, Google 정책의 최대 캐시 기간을 주장하는 값이 아니다.
- 장기 캐시가 필요하면 Place ID와 사용자 데이터만 저장하고, 표시 데이터는 다시 조회한다.

### 11.4 429에 재시도하지 않는 이유

- 일일 할당량 초과는 기다린다고 풀리지 않는다. 재시도는 429만 늘리고 다른 기능의 지연을 만든다.
- 429를 감지하면 태평양시 자정까지 앱 호출을 차단하고, `google_api_blocks`에 API별 차단을 기록해 새로고침·다른 브라우저에서도 Google 호출 전에 거부한다. 일정·메모·보관함은 Google 없이 계속 동작한다.
- 일시적 네트워크/5xx만 600ms 후 1회 재시도한다. 무한 루프·무한 재귀 없음.

### 11.5 GetPlace 300ms 직렬화를 유지한 이유

- 상세 카드가 여러 개 열리거나 현지어 조회가 겹칠 때 동시 GetPlace가 몰리면 429 위험이 커진다.
- `enqueuePlace()`는 Promise 체인으로 한 번에 하나씩 처리한다. 대기 시간은 사용자에게 로딩으로 보인다.
- 검색/Nearby는 병렬성이 필요하므로 직렬화하지 않고, 동일 요청 병합으로 중복만 막는다.

### 11.6 Field Mask

- 목록과 상세를 분리해 목록에서 비싼 `photos`/`reviews`를 요청하지 않는다.
- 상세에서도 필요한 필드만 요청한다. 단, GetPlace는 한 번의 요청에 여러 필드를 담으므로 "필드 수만큼 요청"이 아니라 "한 요청의 SKU"가 달라질 수 있다.
- 사진·후기 원문은 DB에 저장하지 않는다.

### 11.7 자동완성을 넣지 않은 이유

- 현재 UX는 검색 버튼/Enter 제출형이다. 입력마다 호출하는 Autocomplete를 추가하면 오히려 호출이 늘어난다.
- 필요해지면 500ms 디바운스 + 최소 2자 + 세션 토큰 + 결과 선택 시에만 Details 호출을 한 세트로 도입한다.

### 11.8 Java/Spring Boot 비교

| 이 프로젝트 | Java/Spring Boot 유사 구현 | 차이·주의 |
|---|---|---|
| `withGoogleUsage()` 래퍼 | `@Around` AOP + `RateLimiter`/`Bucket4j` | 브라우저 SDK 호출은 서버 AOP로 강제할 수 없어 앱 코드 경로에만 적용된다 |
| `reserve_google_api_call` UPSERT | `@Transactional` + `UPDATE ... SET calls = calls + 1` / `SELECT FOR UPDATE` | Postgres 행 잠금이 분산 서버의 동시성도 처리한다 |
| `sharedRequest()` | `ConcurrentHashMap.computeIfAbsent` + `CompletableFuture` | 실패 시 캐시 제거, TTL 60초 |
| `enqueuePlace()` | `@Async` 단일 스레드 Executor / `Semaphore(1)` | 300ms 간격으로 GetPlace 직렬화 |
| 70/90/100 단계 | Resilience4j `CircuitBreaker` + 사용자 정의 임계치 | 100%에서 열림, PT 자정에 half-open |
| 429 시 차단 | `@Retryable`에서 429 제외 + `@Recover` | 일일 초과는 재시도 금지 |
| 일시 오류 1회 재시도 | `@Retryable(maxAttempts=2, backoff=600ms)` | 400/401/403/429 제외 |
| 날짜 초기화 | `@Scheduled(cron="0 0 * * *", zone="America/Los_Angeles")` 또는 날짜 키 | 서버리스에서는 스케줄러 대신 날짜 키로 자연 초기화 |
| 사용량 모니터 | Actuator + Micrometer + Grafana | 이 앱은 `#/usage` 읽기 전용 화면 |
| Field Mask | 요청 DTO의 `@JsonInclude`/GraphQL selection set | Google API의 필드 마스크는 과금·응답 크기에 영향 |

---

## 12. 검증

### 12.1 Mock 기반 단위 테스트

- `src/usage.test.ts`: `parseLimit`, 70/90/100 경계, API/사용자/분당/전체 우선순위, 0=무제한, 태평양 날짜/자정, 검색 키 정규화.
- `src/lib/requestCache.test.ts`: 동시 요청 1회 실행, TTL 재사용/만료, 실패 시 캐시 제거, 중복 콜백.
- `src/lib/placeCoordCache.test.ts`: place_id/좌표 범위 검증, 30일 TTL 상수, 만료·깨진 DB 행 무시.
- 기존 `src/logic.test.ts`, `src/flight.test.ts`, `src/lib/db.test.ts` 유지.
- 실행: `npm test` (실제 Google 호출 없음).

### 12.2 시나리오 체크리스트

| 상황 | 기대 |
|---|---|
| React Strict Mode 개발 진입 | 홈 인기 자동 호출 0, 지도 스크립트 1회 |
| 새로고침 | Supabase 카운터 유지(마이그레이션 적용 시), 로컬 폴백이면 브라우저 카운터 유지 |
| 빠른 연속 동일 검색 | `sharedRequest`로 실제 요청 1회, 60초 내 재검색 0회 |
| 1글자/빈 검색 | Google 요청 0 |
| 지도 이동·확대/축소 | Google Places 호출 0 |
| 보관함 반복 클릭 | 첫 조회 후 캐시, 추가 GetPlace 0 |
| 같은 상세 카드 반복 | `detailsCache`로 1회 |
| 다중 사용자 | 사용자별 RLS 카운터 + 전체 합계 RPC(마이그레이션 적용 시) |
| 429 | 재시도 0, 차단 상태 표시, 일정/메모/보관함 정상 |
| 90% | 홈 추천·현지어 이름 중지, 검색/상세 유지 |
| 100% | 앱 Google 호출 차단, 기존 데이터 기능 유지 |

### 12.3 이번 검증에서 확인한 것과 못 한 것

- 확인: `npx tsc --noEmit` 0, `npm test` **40/40**, `npm run build` 성공, `npm run wiki:check` 통과. 오사카 주변 음식점 26곳에서 영업 중 1곳을 실제로 확인하고 필터 후 목록·지도 핀이 1곳으로 줄어드는 것을 확인했다.
- 확인: 로컬 Supabase에 다섯 마이그레이션을 적용하고, `authenticated` 역할 + JWT sub로 RPC를 **트랜잭션 롤백**으로 호출했다. 1번째 `allowed=true`, 2번째 `reason=api-daily`(한도 1), API별 분당 한도 1에서는 2번째가 `reason=api-minute`, `resetAt` 태평양 자정. 같은 역할의 테이블 직접 insert는 `permission denied`.
- 확인: 좌표 캐시 RPC에 유효 1건·잘못된 2건을 넣어 **1건만 저장**되고 `expires_at - fetched_at <= 30 days`임을 확인. 31일 TTL 직접 INSERT는 CHECK 위반, 만료 행은 RLS SELECT 0건, authenticated 직접 INSERT는 `permission denied`(모두 롤백).
- 확인: 두 사용자의 사용량 행을 넣고 한 사용자로 RLS select → 자기 행 1개/2 calls만 보이고 다른 사용자 7 calls는 보이지 않았다(트랜잭션 롤백).
- 확인: 공유 429 차단 행을 넣은 뒤 reserve가 `reason=quota-block`, `allowed=false`로 Google 호출 전에 거부했고, finish에 `quota`를 넘기면 `google_api_blocks`에 차단이 저장됐다(둘 다 롤백).
- 확인: `#/usage`가 `Supabase 원자 카운터`로 렌더되고 API별/전체/잔여/분당/최근 내역을 표시. `#/explore` 진입 후 브라우저 네트워크에 Google Maps/Places 요청 0(도시 사진은 Wikimedia).
- 확인 못 함: 좌표 L2 캐시의 실제 Google 호출 절감률. 좌표는 이름·평점을 대체하지 않으므로 GetPlace 호출을 대체하지 않으며, 캐시 hit/miss 운영 수치는 아직 계측하지 않았다.
- 확인(검증 중 앱 활동으로 발생한 실제 호출): `google_api_events`/모니터에 Nearby Search 성공 12 units, GetPlace 1건 `RESOURCE_EXHAUSTED`(일일 한도), Maps JS 1건이 기록됐고 GetPlace 차단 해제가 태평양 자정으로 표시됐다. **앱 카운터의 GetPlace 1회는 새 계층 도입 후 집계분이며, Google 실제 일일 100회는 그 전 사용으로 이미 소진된 상태다.** 통제된 429 재현이 아니라 기존 앱 사용으로 발생한 관측이다.
- 확인 못 함: 운영 Supabase에는 아직 적용하지 않았다. 운영에 적용하기 전에는 모니터가 `로컬 폴백`으로 표시되고 다중 사용자 보호가 꺼진다.
- 확인 못 함: 통제된 실제 Google 성공/429 시나리오(일부러 추가 호출하지 않음), 전체 사용자·다중 기기에서의 실제 분산 경쟁.
- 확인 못 함: Google Cloud Console의 실제 프로젝트 할당량/청구서와 앱 카운터의 일치율. 서로 다른 집계임을 전제로 한다.

---

## 13. 검증 가능한 성과

- Google 호출 표면 **4종**(Maps JS, Text Search, Nearby Search, GetPlace)을 `places.ts` 한 곳으로 모으고, 모든 앱-주도 호출을 `withGoogleUsage()`로 통일했다.
- **2계층 저장**: Supabase 원자 RPC + localStorage 폴백. 5개 사용량/차단 테이블과 2개 RPC, RLS·권한 분리.
- **3단계 보호**: 70% 경고 / 90% 비필수 중지 / 100% 차단. 429는 재시도하지 않고 PT 자정까지 차단.
- **중복 억제**: 동시 요청 병합 + 60초 TTL + GetPlace 300ms 직렬화 + 상세 캐시.
- **UI 비용 절감**: 홈 진입 자동 Nearby 2회를 0회로, 보관함 10곳이 있는 여행 편집 진입 시 GetPlace 10회를 0회로(보관함 화면을 열 때만 조회).
- **운영 가시성**: API별/기능별/일별/잔여/차단/오류/최근 내역을 보여주는 `#/usage` 모니터. Key 비노출.
- **정직한 한도 설계**: 실제 확인한 GetPlace 100/일만 기본값으로 반영하고, 확인되지 않은 Search/Nearby/Maps JS 한도는 0(제한 없음)으로 두어 임의 수치를 만들지 않았다.
- **정책 준수 L2 캐시**: Places API에서 허용된 place_id·lat·lng만 Supabase에 저장. 30일 TTL을 DB CHECK로 강제하고, 50개 batch read·80ms write coalescing·만료 인덱스로 성능을 제한한다. 전체 응답 캐시는 약관상 의도적으로 제외.
- **테스트**: 위 경계/병합 로직과 좌표 캐시 검증을 실제 Google 호출 없이 Mock으로 확인하고, 기존 여행·항공·DB 테스트를 유지한다.

> 위 수치는 코드 경로에서 계산·검증 가능한 값이다. "실제 Google 사용량 X% 절감" 같은 청구서 기반 수치는 이번 작업에서 측정하지 않았으므로 주장하지 않는다.

---

## 14. 남은 한계와 다음 단계

1. **브라우저 SDK 우회**: 개발자도구로 직접 호출하면 앱 카운터를 건너뛴다. 완전한 통제는 서버 프록시/세션 기반 키 발급이 필요하지만, Maps JS의 특성상 서버 키를 브라우저에 내려보내는 순간 노출된다. 현재는 앱 코드 경로 보호 + Cloud Console 할당량/키 제한을 함께 쓰는 현실적 절충이다.
2. **운영 마이그레이션**: 운영 Supabase에 `20261127130000_google_usage.sql`부터 `...134000_google_place_coords.sql`까지 다섯 파일을 적용해야 다중 사용자/기기 보호, 429 공유 차단, 좌표 L2 캐시가 켜진다. 미적용 시 모니터의 `로컬 폴백` 표시를 확인한다.
3. **90% 비필수 판정**: 예약 시점 기준이라 이미 시작한 요청은 취소하지 못한다. 필요하면 AbortController/요청 취소를 추가한다.
4. **Autocomplete**: 도입 시 세션 토큰·디바운스·최소 2자·선택 시 Details 패턴을 함께 설계한다.
5. **실제 사용량 대조**: Cloud Console 로그와 앱 `google_api_events`를 주기적으로 비교해 한도 기본값을 조정한다. 이 비교 없이 절감률을 확정하지 않는다.
