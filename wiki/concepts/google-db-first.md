---
title: Google Maps DB First 조회와 호출 예산
type: concept
updated: 2026-12-07
sources: [supabase/migrations/20261207100000_place_snapshot_catalog_backfill.sql, tests/e2e/db-first-getplace.spec.ts, src/Usage.tsx, src/places.ts, src/lib/placeHydration.ts, src/lib/placeSnapshot.ts, src/lib/placeSnapshotCache.ts, src/GoogleMap.tsx, src/googleUsage.ts, src/usageLimits.ts, src/PlaceDetail.tsx, src/Editor.tsx, src/Vault.tsx, supabase/migrations/20261129170000_place_snapshots.sql, supabase/migrations/20261129140000_google_usage_monthly.sql, supabase/migrations/20261127134000_google_place_coords.sql, scripts/bench-google-db-first.mjs, https://developers.google.com/maps/documentation/places/web-service/policies, https://cloud.google.com/maps-platform/terms/maps-service-terms, https://developers.google.com/maps/billing-and-pricing/pricing, https://developers.google.com/maps/billing-and-pricing/manage-costs]
---

# Google Maps DB First 조회와 호출 예산

## 0. 2026-12-07 자동 GetPlace 0회 전환

사용자 보고: 월 186/800, 분당 9회, 병합 0. 원인은 12-01 DB First 이후에도 남은 **자동 GetPlace 4경로**였다.

| 경로 | 이전 | 이후 |
|---|---|---|
| 일정 진입·새로고침·일차 전환 (`Editor` → `ensurePlaceNames`) | 별칭·스냅샷 이름 없는 장소를 화면마다 최대 10곳 자동 GetPlace (12-02 도입) | 0. 안내 문구의 `Google에서 이름 불러오기` 버튼을 눌렀을 때만(10곳씩) |
| 좌표 없는 장소 (`ensure()` 비fresh) | L2 좌표가 없으면 자동 GetPlace. 게다가 `'loading'` 상태를 `seedPlaces`가 건너뛰어 L2 좌표가 있어도 GetPlace로 갔다(버그) | 0. L2 좌표를 먼저 반영하고 나머지는 '정보 없음'. `retry()`(fresh)만 호출 |
| 실패 자동 재조회 (`visibilitychange`·`online`·1분 타이머 → `retryFailed`) | 탭 복귀마다 재조회 | 제거. `다시 시도` 버튼만 |
| 상세 카드 열기 (`useDetail` auto) | 검색 결과 카드는 열자마자 GetPlace(+일본 현지어 1회) | 0. `Google 정보 불러오기` 버튼만. 검색 응답의 이름·평점·영업 여부로 바로 그린다 |

- **single-flight**: `details(id)`가 진행 중 Promise를 공유해 링크 가져오기·이름 불러오기·재시도가 겹쳐도 Place ID당 외부 호출 1회. 합친 횟수는 `noteDeduped`로 `#/usage` 병합 카운터에 잡힌다. 상세(`ensureDetail`)는 기존 `detailsCache 'loading'`으로 이미 1회.
- **데이터 이전**: `fill_place_snapshots_from_catalog()`(security invoker, RLS) + `place_catalog_snapshot_candidates` 뷰. 일정·숙소·보관함이 참조하는 Google 장소 중 `curated_place_ids`→`discovery_places`로 연결되는 곳의 OSM/편집 이름·좌표·카테고리를 `place_snapshots` 빈 칸에만 채운다. 마이그레이션 때 전체 1회(로컬 108행, 재실행 0행, `itinerary_items` md5 동일), 이후 `loadPlaceSnapshots()`가 세션당 1회 본인 것만. Google API 일괄 호출 없음.
- **모니터링**: `#/usage`에 `DB 조회 성공`(seedPlaces가 GetPlace 없이 채운 장소 수 = 절약한 GetPlace, 비율 = DB ÷ (DB + 오늘 GetPlace))과 `GetPlace 월 잔여` 추가. DB 조회 수는 **이 브라우저·태평양 일자 기준 localStorage 카운터**이며 서버 집계가 아니다.
- **전후 측정 (E2E 스텁, 로컬)**: 별칭 15·카탈로그 5·이름 없음 10곳 30곳 여행. 이전 코드 = 진입 6회, 2일차 전환 누적 10회, 새로고침 1회당 8회, 진입+새로고침 10회(각 0.7초 대기) 동안 22회. 이후 = 진입·새로고침 10회·일차 전환·상세 열기·같은 장소 두 번째 여행 모두 0회. 버튼 2회 연타 시 장소당 1회·최대 10회. `tests/e2e/db-first-getplace.spec.ts`는 이전 코드에서 실패하도록 호출 기록을 sessionStorage에 누적한다.
- **하지 않은 것**: 서버 공통 GetPlace 프록시·인스턴스 간 single-flight. 호출 표면이 브라우저 Maps JS SDK이고, Google 콘텐츠는 사용자 간 공유 캐시가 금지라 서버에서 합칠 데이터가 없다. 사용량 예약·차단은 이미 서버 RPC 원자 카운터다. 스냅샷 컬럼 확장(현지어명·전화·홈페이지·태그 등)도 채울 출처가 없어 추가하지 않았다(`discovery_places`에 이미 있음).
- **2026-12-07 후속: 자체 데이터 장소 이름 유실 수정**. 저장 장소(DB)·추천·방송·행사 카드에서 넣은 `pinlog-<key>` 장소는 `places` 행(Place ID 자리)만 남고 이름은 메모리에만 있어 새로고침하면 `저장된 장소`가 됐다(로컬 재현: ミオバル → 저장된 장소). 이 데이터는 Google 이 아니므로 영구 저장한다. ① `ownPlaceSeeds()`(`src/places.ts`)를 Editor·Vault 백필 effect 가 써서 추가 직후 스냅샷 저장, `savePlaceSnapshots`가 RPC 전에 `places` 행을 upsert(저장 debounce 보다 먼저 와도 건너뛰지 않게). ② `curatedSpotForId`가 `pinlog-` ID를 `SPOTS`·`BROADCAST_SPOTS`·`KANSAI_EVENTS`(`eventSpot` 를 `src/events.ts`로 이동)에서 찾는다. ③ `20261207120000_place_snapshot_pinlog_backfill.sql`이 뷰에 `osm-<type>-<id>`→`discovery_places(osm_type, osm_id)`, key 복원→`place_key` 매칭을 더해 기존 행을 채운다(로컬 15ms, 재실행 0행). E2E `map-saved-nearby.spec.ts`에 새로고침 2회 뒤 같은 이름 단언 추가(데스크톱·모바일 통과).
- **2026-12-07 후속 2: 일정 장소 이름 DB 저장 (사용자 결정)**. 운영 여행에서 Google 검색으로 넣은 `ChIJ…` 장소 9곳이 별칭 없이 저장돼 새로고침마다 `저장된 장소`로 보였다(IndexedDB 오프라인 캐시로 확인). 사용자가 "비영리 개인 사용이니 그냥 저장"으로 결정해, 일정에 넣는 순간 보이던 이름을 항목 별칭(`itinerary_items.alias`·`stays.alias`)으로 저장한다. `entryName()`(`src/places.ts`, `저장된 장소` 같은 자리표시 이름 제외·120자 자름)을 `Sheet.addItem`·`Editor.addFromMap`·`Explore.addPlace`가 쓴다. 별칭 없는 기존 항목은 `Google에서 이름 불러오기`를 한 번 누르면 Editor effect 가 받은 이름을 별칭으로 저장해 이후 GetPlace 0회. E2E `db-first-getplace.spec.ts` 검색 추가·기존 항목 2건이 DB 별칭을 직접 조회해 확인. Google 표시 이름 영구 저장은 약관상 위험(사용자 수용) → [issues](../issues.md).
- **한계**: 카탈로그와 연결되지 않고 별칭도 없는 기존 Google 장소는 버튼을 누르기 전까지 `저장된 장소`로 보이고, 30일 좌표가 만료되면 핀이 없다. 운영 DB 적용·실제 Google Cloud 지표 전후 비교는 미검증.

## 결론

PINLOG의 Google 호출은 **Maps JavaScript 로드, Places Text Search, Nearby Search, GetPlace** 네 표면뿐이다. 사진은 상세 응답의 photo URI를 `<img>`로 읽는 경로가 있지만 별도 Places Photos SDK 호출은 없다. Geocoding·Autocomplete·Routes·Distance Matrix·Directions API는 쓰지 않는다.

한도 초과의 핵심 원인은 캐시 테이블이 없어서가 아니라, **Google이 허용하지 않는 이름·평점·주소·사진을 영구 저장할 수 없는데도 화면이 새로고침·탭 전환·상세 열기마다 GetPlace를 자동 호출**한 것이다. 기존 60초 캐시는 탭·브라우저·서버 인스턴스마다 분리되고, `detailsCache`도 메모리라 새로고침에 사라진다.

그래서 Google 응답을 통째로 저장하는 대신, **저장 가능한 값(Place ID, 최대 30일 좌표, 사용자 별칭, PINLOG/OSM 자체 데이터)** 으로 최소 카드를 먼저 만들고, 평점·사진·영업시간은 사용자가 `Google 정보 불러오기`를 눌렀을 때만 GetPlace로 가져오도록 바꿨다. 저장 여행·보관함·추천 카드는 새로고침 뒤에도 Google 0회로 이름·좌표·지도·일정 추가가 동작한다.

## 1. 호출 전수 조사

| 기능/경로 | Google 호출 | 횟수·조건 | 중복 제어 | 앱 사용량 집계 |
|---|---|---|---:|---|
| 지도 화면 진입·`GoogleMap` | Maps JavaScript 1 | 페이지당 1회 (`loadGoogle` Promise 캐시) | 모듈 Promise | `maps-js` 1 |
| 지도 이동·확대·축소 | 없음 | 0 | 카메라만 갱신 | — |
| 여행 홈 진입 | 없음 | 0 | 정적 추천·DB 발견 피드 | — |
| 여행 홈 추천 카드 열기 | GetPlace **이제 0** | 자체 이름·좌표로 최소 카드. 버튼을 누를 때만 1회 | `seedPlaces` + `minimal` | `places-get-place` |
| 추천 카드 첫 연결 | Text Search 0~1 | `curated_place_ids`에 Place ID가 없을 때만 | L1/L2 ID, 60초 검색 캐시 | `places-search-text` |
| 텍스트 검색 제출 | Text Search 1 | 검색어 2자 이상, 제출 시 | 동시 병합 + 60초 캐시 | `places-search-text` |
| 카테고리/주변 검색 | Nearby Search 2 | 인기순+거리순을 합쳐 최대 40곳 | 동시 병합 + 60초 캐시 | `places-search-nearby`, units 2 |
| 홈 인기 명소/맛집 버튼 | Nearby Search 1 | 사용자가 버튼을 누를 때만, 카테고리당 1회 | 60초 캐시 | `places-search-nearby` |
| 스크롤 더 불러오기 | Text/Nearby 1 | 칸당 1회, 최대 8칸, 90%에서 중지 | 칸별 60초 캐시 | 해당 검색 API |
| 검색 결과 상세 열기 | GetPlace **0 (2026-12-07~)**, 버튼 시 1 (+현지어 1) | `Google 정보 불러오기`를 누를 때. 현지어는 JP/CN/TW/HK/MO/TH/VN만 | 메모리 상세 캐시, 300ms 큐 | `places-get-place` |
| 저장 장소·일정 새로고침 | GetPlace **0 (2026-12-07~ 항상)** | 이름·좌표가 없어도 자동 호출 없음, 버튼 시에만 | `google_place_coords` L2 + seed | `places-get-place` |
| 보관함/보관함 시트 | GetPlace **0 (좌표·별칭 있음)** | 동일 | L2 + seed | `places-get-place` |
| 상세 카드의 사진 | photo URI `<img>` | 최대 4장, 지연 로딩. 앱 카운터 밖의 Place Photos 미디어 요청일 수 있음 | 실패 URL Set | 별도 집계 없음(한계) |
| 공유 링크 가져오기 | Text 0~1, GetPlace 0~1 | Place ID가 있으면 GetPlace 1, 이름+좌표면 주변 Text 1 | 링크 캐시 60초 | 해당 API |
| 동선 최적화/거리 | 없음 | Haversine 추정만 | 좌표 캐시 | — |
| Geocoding/Autocomplete/Routes/Distance Matrix/Directions | 없음 | 0 | — | — |

호출 표면은 `places.ts` 한 파일에 모여 있고, 모든 앱 호출은 `withGoogleUsage()`를 통과한다. 단, 브라우저 개발자도구로 SDK를 직접 호출하거나 사진 `<img>`가 만드는 미디어 요청은 이 계층을 우회할 수 있다.

## 2. 한도 초과 원인

1. **Google Cloud 쿼터**: Demo Key에서 `GetPlaceRequestPerDayPerProject` 100회/일을 실제 확인했다. 검색·Nearby·Maps JS의 프로젝트 쿼터는 이 환경에서 확인하지 못했다.
2. **앱 자체 일일 제한**: `NEXT_PUBLIC_GOOGLE_GET_PLACE_DAILY_LIMIT=100`이 실제 429와 같은 값으로 설정돼 있었다. 즉 Google 쿼터와 앱 제한이 같은 지점에서 먼저 막는다.
3. **월간 무료 구간**: Places API는 SKU별로 월 무료 이벤트가 다르다. Pro 5,000, Enterprise 1,000, Essentials 10,000이 대표값이며, 상세의 reviews/photos/Atmosphere 필드는 더 높은 SKU다. 무료 구간을 넘으면 과금된다.
4. **반복 GetPlace**: 여행을 새로고침할 때마다 일정 장소 ID를 `ensure()`가 전부 GetPlace로 채웠다. 이름·평점을 DB에 저장할 수 없어서 생긴 구조적 반복이다.
5. **탭/인스턴스 분리 캐시**: 기존 검색 캐시는 모듈 메모리 60초라 다른 탭·브라우저·Vercel 인스턴스와 공유되지 않았다. `google_place_coords`만 DB 공유 대상이었다.
6. **상세 자동 조회**: `PlaceDetail`이 열리면 `useDetail`이 무조건 GetPlace를 호출했고, 일본 장소는 현지어 GetPlace를 한 번 더 호출했다.
7. **상세 필드 범위**: `reviews`, `photos`, `reviewSummary`, `regularOpeningHours`는 저렴한 ID-only SKU가 아니라 Pro/Enterprise/Atmosphere SKU다. 검색 목록에도 `reviewSummary`가 포함돼 있었다. 이제 `SEARCH_FIELDS`(목록)와 `DETAIL_FIELDS`(카드)를 분리해 Atmosphere 요약은 상세에서만 요청한다. `currentOpeningHours`는 기존 `현재 영업중` 필터를 유지하려고 목록에 남겼다.
8. **클라이언트 우회**: 사용량 카운터는 앱이 만든 호출만 센다. Google Cloud 할당량·API 키 제한이 최종 방어선이다.

## 3. 공식 저장 정책

공식 [Places API 정책](https://developers.google.com/maps/documentation/places/web-service/policies)은 `place_id`를 캐시 제한의 예외로 두고, 그 밖의 Places 콘텐츠는 명시적으로 허용된 경우 외에는 사전 검색·캐시·저장·재배포를 금지한다. [Maps Platform Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)는 Places API의 위도·경도만 최대 30일 연속 보관 후 삭제하도록 허용한다.

| 데이터 | 영구 저장 | 허용 기간 | PINLOG 처리 |
|---|---|---|---|
| Place ID | 가능 | 기간 제한 없음 | `places.provider_place_id`, `curated_place_ids`, `translation_cache` 키 등 |
| 위도·경도 | 임시만 | 최대 30일 | `google_place_coords`, CHECK·RLS·batch prune |
| 이름·주소 | 불가 | 표시 중에만 | 사용자 별칭(`alias`)과 자체 추천 이름만 DB |
| 평점·리뷰 수 | 불가 | 표시 중에만 | 런타임 `PlaceInfo`, DB 컬럼 없음 |
| 영업시간·현재 영업 여부 | 불가 | 표시 중에만 | 런타임 `PlaceDetail`/`openNow` |
| 사진 URL·사진 | 불가 | 표시 중에만 | 런타임 URL, `<img>` 캐시에 맡김 |
| 검색 결과 전체 | 불가 | 요청·표시 중에만 | 60초 메모리 캐시만 |
| 경로·거리 행렬 | 해당 API 미사용 | — | Haversine, Google Maps URL |
| OSM 이름·좌표 | 가능(ODbL) | 자체 정책 | `discovery_places`, `translation_cache`(이름만) |
| Hot Pepper | 복제 금지 | 24시간 이내 캐시 | 서버 5분 메모리 캐시, DB 저장 없음 |
| 사용자 입력 | 가능 | 사용자 삭제까지 | `alias`, `note`, custom place |

Google 데이터를 번역하거나 Provider를 바꿔 영구 저장하지 않는다. `translation_cache`는 OSM 이름만 `persist:true`이고 Google/Hot Pepper 번역은 메모리에만 둔다.

## 4. DB First 구조

```text
저장 여행/보관함/추천
  → PlaceSeed (사용자 alias, PINLOG/OSM 이름·좌표)
  → hydrateSeeds() — 저장 가능한 값만으로 minimal PlaceInfo
  → google_place_coords L2 (place_id, lat, lng, 30일)
  → 그래도 이름/좌표가 없을 때만 GetPlace 1회
  → 성공 좌표만 DB에 기록, 이름·평점·사진은 런타임에만
  → 상세 카드: minimal이면 Google 정보 버튼, 누르면 GetPlace 1회
```

- `src/lib/placeSnapshot.ts`·`placeSnapshotCache.ts`: 사용자 소유 `place_snapshots`의 이름·주소·좌표를 읽어 Google 없이 카드·핀을 만든다. 출처는 OSM·Geoapify·사용자·자체 추천·가져오기만 허용한다.
- `src/lib/placeHydration.ts`: `minimalPlaceInfo()`·`hydrateSeeds()` 순수 함수. 좌표가 없으면 `unresolved`로 남긴다.
- `src/places.ts` `seedPlaces()`: 이미 실제 Google 정보가 있으면 덮어쓰지 않는다. 일정·보관함 진입은 `ensure()` 대신 이 경로를 쓴다.
- `ensure(ids, seeds)`: seed → L2 좌표 → 미해결 ID만 GetPlace. 명시적 조회 경로에만 남아 있다. 사용자가 `다시 시도`를 누르면 `fresh=true`로 seed/L2를 건너뛰고 실제 GetPlace를 다시 호출한다.
- `PlaceInfo.minimal`: DB·자체 데이터로 만든 카드 표식. `PlaceDetail`은 이 표식이 있으면 자동 GetPlace를 하지 않는다.
- `PlaceDetail`의 `Google 정보 불러오기`: GetPlace 1회로 이름·주소·평점·사진·영업시간을 함께 가져와 런타임 카드를 교체한다. `DETAIL_FIELDS`에 기본 필드를 넣어 추가 호출 없이 갱신한다.
- `minimal` 카드도 Wikimedia Commons 사진은 무료로 시도한다. Google 평점·사진은 사용자가 요청할 때만 나온다.

이 구조는 “Google 데이터를 DB에 캐시”하는 것이 아니다. **우리가 저장할 수 있는 데이터만으로 먼저 화면을 만들고, Google 콘텐츠는 필요할 때 새로 받는** 구조다.

**스키마·인덱스 검토**: 장소 중복은 기존 `places(provider, provider_place_id)` UNIQUE로 막고, 좌표는 `google_place_coords(place_id)` PK·`expires_at` CHECK·prune으로 30일 TTL을 강제한다. 월간 예산은 `(user_id, month, api)`·`(month, api)` PK만 두고 별도 콘텐츠 테이블을 만들지 않았다. 현재 서버에서 반경/거리 공간 쿼리를 하지 않고(주변 검색은 Google Nearby, 저장 장소는 ID 목록과 클라이언트 Haversine), PostGIS 공간 인덱스가 필요한 경로가 없어 도입하지 않았다. 검색어·지역·카테고리 정규화 키는 `dedupeKey()`가 메모리 캐시에만 쓰고 DB에 저장하지 않는다.

## 5. 캐시·동시성

| 계층 | 범위 | TTL | 목적 |
|---|---|---|---|
| `detailsCache` | 브라우저 탭 | 탭 생애 | 같은 카드 재열기 0회 |
| 검색 캐시 | 브라우저 모듈 | 60초 | 같은 검색·카테고리 재사용 |
| `sharedRequest` | 브라우저 모듈 | 진행 중 + 60초 | 동시 요청 single-flight |
| `place_snapshots` | Supabase 사용자별 | 영구(사용자 삭제까지) | OSM·자체 추천·사용자 입력 이름·좌표, Google 없이 일정·마커 표시 |
| `discovery_places` | Supabase 전체 | 영구 | OSM 카탈로그 이름·좌표, 장소 후보·매칭 |
| `google_place_coords` | Supabase 전체 사용자 | 30일 | 새로고침·탭 전환 좌표 재사용(Google 허용 범위) |
| `curated_place_ids` | Supabase 전체 | 영구 | 추천 key→Place ID, Text Search 생략 |
| 사용량 RPC | Supabase 전체 | 일·월 | 여러 브라우저·Vercel 인스턴스 원자 예약 |

Vercel 여러 인스턴스에서도 사용량은 Supabase RPC의 `insert ... on conflict do update` 행 잠금으로 직렬화된다. 검색/상세의 single-flight는 브라우저 메모리라 인스턴스 간 공유가 아니지만, **여러 사용자가 같은 장소를 동시에 처음 열면 각 사용자의 화면 표시를 위해 GetPlace가 각각 필요**하다. Google 콘텐츠는 공유 캐시가 금지되므로 이 중복을 DB로 합칠 수 없다. 대신 두 번째 사용자부터는 각자의 L2 좌표/별칭으로 상세 자동 호출을 피한다.

Debounce/Throttle: 카테고리 칩은 400ms 디바운스, GetPlace는 300ms 직렬화, 텍스트 검색은 제출형(자동완성 없음), 스크롤 더 불러오기는 동시 1회 제한. 지도 이동·확대/축소는 Places 호출을 만들지 않는다.

## 6. 호출 예산·Circuit Breaker

- **원자 카운터**: `google_api_usage`(사용자·일·API), `google_api_usage_minute`(사용자·분·API), `google_api_usage_global`(전체·일·API), `google_api_usage_monthly`(사용자·월·API), `google_api_usage_global_monthly`(전체·월·API), `google_api_events`, `google_api_blocks`.
- **판정 순서**: API 일일 → 사용자 일일 → API 분당 → 사용자 분당 → 전체 일일 → API 월간 → 사용자 월간 → 전체 월간. 한도 0은 앱 제한 없음.
- **단계**: 70% 경고, 90% 비필수(홈 추천·더 보러오기·현지어) 중지, 100% 해당 API/전체 차단.
- **원자성**: 호출 전에 units를 더하고 그 값으로 판정한다. Nearby는 실제 HTTP 2회를 units=2로 예약한다. 정확히 한도만큼 허용하고 `limit+1`번째를 거부한다.
- **월간 리셋**: Pacific 기준 월 첫날. `monthResetAt`을 차단 만료로 쓴다.
- **무료 여유분**: Maps JS 10,000 / Search Pro 5,000 / GetPlace Enterprise 1,000의 80%를 기본 월간 상한으로 둔다. 실제 무료 구간·플랜은 키와 청구 계정에 따라 다르므로 env로 조정한다.
- **Circuit Breaker**: 429/QUOTA는 재시도하지 않고 `google_api_blocks`에 API별 만료를 저장한다. `reserve`가 다른 브라우저/사용자의 호출도 사전 거부한다. 네트워크/5xx만 600ms 후 1회 재시도.
- **FieldMask**: 검색은 `SEARCH_FIELDS`(이름·주소·좌표·평점·타입·현재 영업시간·영업상태)만, 상세는 `DETAIL_FIELDS`로 사진·후기·요약을 추가한다. 상세는 사용자가 명시적으로 열 때만 호출한다.
- **사진**: 최대 4장을 지연 로딩하고 `<img>` 실패 URL은 다시 요청하지 않는다. 사진 미디어 요청은 앱 사용량 집계 밖이라는 한계가 있다.

Google Cloud 예산 알림은 **과금을 자동으로 막지 않는다**. 공식 문서도 “budget does not automatically cap usage or spending”이라고 명시한다. 따라서 앱 RPC 상한과 Google Cloud Quota(API별 요청/분·일) 설정을 함께 써야 한다.

## 7. 한도 초과 시 대체 처리

- 검색 한도: 기존 저장 장소·PINLOG 추천·Hot Pepper는 그대로 보이고, Google 검색만 안내 문구로 대체한다.
- GetPlace 한도: 일정·보관함은 alias + 30일 좌표 + 자체 추천으로 이름/핀/지도/일정 추가/삭제 유지. 평점·사진·영업시간만 숨긴다.
- 지도: 기본 `FreeMap`은 OSM 타일만 쓰므로 Google Maps JS 장애와 무관하다. 타일 서버 장애는 지도 배경만 비우고 저장 핀은 유지한다. Google Places 한도와 타일 장애를 같은 오류로 표시하지 않는다.
- 동선 최적화: Haversine·직선 추정이라 Google과 무관하게 동작한다.
- 공유 링크: Place ID 확인이 막히면 이름/좌표 후보 폼으로 수동 추가할 수 있다.
- 상세 카드: `minimal` 카드와 `Google 정보 불러오기` 버튼을 유지해 전체 상세 화면이 사라지지 않는다.

> 2026-12-07 재정정: 아래 12-02 자동 이름 복원은 제거됐다(§0). 저장 일정은 다시 GetPlace 0회다.
>
> 2026-12-02 정정: 이 페이지의 저장 일정 0회 설명과 아래 Mock 수치는 당시 별칭·좌표가 있는 조건이다. 현재 이름 없는 일정은 표시명 복원을 위해 화면 요청당 최대 10개 GetPlace를 조회할 수 있다. [현재 수치와 한계](performance-and-cost-metrics.md#8-getplace-사용량-스냅샷과-포트폴리오-근거-2026-12-02).

## 8. 성과 측정

### Mock 반복 조회 (`npm run bench:google`)

실제 Google/Supabase 호출이 아니라 1ms GetPlace 지연을 모사한 구조 비교다. 개선 전은 매 요청 GetPlace, 개선 후는 DB 좌표·별칭 L1 재사용이다.

| 반복 | 개선 전 호출 | 개선 후 호출 | 감소율 | 개선 전 평균/P95 | 개선 후 평균/P95 | DB 적중률 |
|---:|---:|---:|---:|---:|---:|---:|
| 10 | 10 | 0 | 100% | 1.21 / 1.33ms | 0 / 0.01ms | 100% |
| 100 | 100 | 0 | 100% | 1.15 / 1.19ms | 0 / 0ms | 100% |
| 1,000 | 1,000 | 0 | 100% | 1.15 / 1.20ms | 0 / 0ms | 100% |
| 동시 20 | 20 | 1 | 95% | — | 0.34ms 총 | single-flight |

- 예상 비용(가정: Place Details Enterprise + Atmosphere $25/1,000, 무료 1,000/월): 1,000회 개선 전 $25, 개선 후 $0.
- 무료 1,000회/월 가정에서 개선 전 1,000요청 소진, 개선 후 Google 0회라 무제한(Google 기준).
- 이 수치는 구조 비교용이며 실제 Google 청구서·네트워크 지연이 아니다.

### 검증

- `npm test` **192/192 통과**(2026-11-29). `placeHydration.test.ts`가 1,000회 0호출, 동시 20요청 1호출, TTL 만료 후 1회 재조회, DB 좌표 미스 시 1회 폴백을 검증하고, `placeSnapshot.test.ts`가 이름만 있던 스냅샷의 좌표 보완과 기존 좌표 보존을 검증한다. 실제 Supabase 장애 주입은 하지 않았다.
- 새 월간 RPC를 로컬 Supabase에 적용하고 트랜잭션 롤백으로 `allowed=true` → `api-monthly` → `global-monthly`를 확인. 월간 사용자/전역 행도 1·3으로 증가.
- `npm run build` 성공(2026-11-29, Next.js 16.4.6).
- Playwright 전체 **28 passed, 4 skipped**: `google-offline.spec.ts`가 Google 전체 차단·429·403·새로고침·재로그인·다른 기기·폴더블 폭에서 저장 핀과 이름을 확인했고, 지도 기본 POI 클릭·상세·2일차 추가도 Google 0회로 통과했다. `flow.spec.ts`·`trip-discovery.spec.ts`도 통과했다.
- 실제 Google 429·Vercel 다중 인스턴스·Galaxy Z Fold는 미검증. 429/403은 브라우저 route로 모사했다.

## 9. 운영 방법

1. 마이그레이션 적용: `20261127130000_google_usage.sql`부터 `20261129170000_place_snapshots.sql`까지. 새 환경은 `npm run db:reset`. 운영에는 아직 적용하지 않았다.
2. `.env.local`에 API별 일일·월간, 사용자/전체 일일·월간, 분당 한도를 설정한다. 0은 앱 제한 없음. 월간 기본값은 무료 구간 가정의 80%인 Maps JS 8,000 / Search Text 4,000 / Search Nearby 4,000 / GetPlace 800이다.
3. Google Cloud Console → API 및 서비스 → 할당량에서 Text/Nearby/GetPlace/Maps JS의 프로젝트 쿼터를 실제 트래픽에 맞게 제한한다. 예산 알림만 믿지 않는다.
4. `#/usage`에서 앱 예약·차단·월간 잔여를 확인한다. Google Cloud 실제 사용량과 차이가 날 수 있다.
5. 장애 시 `google_api_blocks` 만료를 확인하고, 필요하면 해당 API 행만 정리한다. 429를 반복 생성하지 않는다.

## 한계

- Google 콘텐츠는 저장할 수 없으므로 **처음 보는 장소의 평점·사진은 Google 호출 없이 표시할 수 없다**. DB First가 줄일 수 있는 것은 반복 호출이다.
- 검색 목록에서는 Atmosphere SKU인 `reviewSummary`를 빼고 상세 카드에서만 보여준다. 목록의 Gemini 후기 요약이 필요하면 상세를 열어야 한다.
- 사진 `<img>` 미디어 요청은 앱 카운터 밖이다. Place Photos SKU 청구 여부·횟수는 별도 확인이 필요하다.
- 브라우저 개발자도구 직접 SDK 호출은 우회 가능하다. Google Cloud Quota·API 키 제한이 최종 방어선이다.
- 운영 Supabase에는 이 마이그레이션을 아직 적용하지 않았다(로컬만 적용). 원격 적용 전 `supabase db push` 대상 확인이 필요하다.
- Google 정책상 저장할 수 없는 사진·평점·리뷰는 오프라인에서 표시할 수 없다. 저장 일정·이름·좌표·마커만 독립적이다.
- `FreeMap`은 OSM 공개 타일에 의존한다. 대량 트래픽용 타일 서버·오프라인 타일 캐시는 아직 없다.
- 실제 Google 429/월간 무료 소진, Vercel 다중 인스턴스 경쟁, 물리 Fold 기기는 이 환경에서 재현하지 않았다.

## 링크

- [Google API 사용량 보호·모니터링](google-api-usage-guard.md)
- [Google 장소 데이터 규칙](google-places-policy.md)
- [Google 장소 좌표 DB 캐시](google-place-cache.md)
- [Google 장애와 무관한 일정·마커](google-independent-schedule.md)
- [지도 기본 POI 클릭과 장소 상세·일정 추가](map-poi-click.md)
- [데이터 모델과 RLS](data-model-and-rls.md)
- [성능·비용 성과 지표](performance-and-cost-metrics.md)
