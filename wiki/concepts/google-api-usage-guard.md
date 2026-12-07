---
title: Google API 사용량 보호·모니터링
type: concept
updated: 2026-11-29
sources: [src/usageLimits.ts, src/googleUsage.ts, src/lib/requestCache.ts, src/lib/placeCoordCache.ts, src/lib/placeHydration.ts, src/Usage.tsx, src/places.ts, supabase/migrations/20261127130000_google_usage.sql, supabase/migrations/20261127131000_google_usage_grants.sql, supabase/migrations/20261127132000_google_usage_api_minute.sql, supabase/migrations/20261127133000_google_usage_blocks.sql, supabase/migrations/20261127134000_google_place_coords.sql, supabase/migrations/20261129140000_google_usage_monthly.sql, docs/GOOGLE_MAPS_API_OPTIMIZATION.md]
---

# Google API 사용량 보호·모니터링

Google Maps/Places 호출을 **한 계층**에서 예약·집계하고, 한도 초과 전에 앱이 먼저 멈추는 구조. 실제 Google 청구·할당량을 대체하지 않으며, 브라우저 SDK 직접 호출은 우회할 수 있다는 전제를 둔다.

> 2026-11-29 추가: 반복 GetPlace를 줄이는 **DB First 최소 카드**(저장 별칭 + 30일 좌표 + 자체 추천)와 **월간 API/사용자/전체 예산**을 넣었다. 상세한 구조·호출 전수표·성과는 [Google Maps DB First 조회와 호출 예산](google-db-first.md)에 있다.

## 호출 표면 (4종)

| API | 위치 | 예약 단위 |
|---|---|---|
| Maps JavaScript API | `loadGoogle()` | 스크립트 로드 1회 |
| Places Text Search (New) | `searchText()` | 요청 1회 |
| Places Nearby Search (New) | `searchNearby()` | 인기순+거리순 **2회** |
| Places Nearby Search(인기) | `searchPopular()` | 요청 1회 |
| 검색 더 불러오기 | `searchMore()` | 칸당 1회 (최대 8칸) |
| Places GetPlace (New) | `details()`, `ensureDetail()` | 기본/상세/현지어 각 1회 |

Geocoding·Directions·Routes·Distance Matrix·Autocomplete·Place Photos API 호출은 없다. 길찾기는 Google Maps URL, 직선거리는 Haversine, 사진은 GetPlace `photos` 필드의 lazy `<img>`만 쓴다.

## 구성

```text
화면 → places.ts (최소 2자·60초 캐시·동일 요청 병합·300ms GetPlace 직렬화)
     → withGoogleUsage()
       → reserve_google_api_call()  (Supabase 원자 RPC)
       → 실제 Google SDK 호출
       → finish_google_api_event()  (결과 기록, 429면 API별 차단 저장)
     → 실패/미적용 시 localStorage 폴백
     → 좌표만 L2 DB 캐시(최대 30일, 이름·평점은 저장 안 함)
```

- **원자 카운터**: `google_api_usage`(사용자·일·API), `google_api_usage_minute`(사용자·분·API), `google_api_usage_global`(전체·일), `google_api_usage_monthly`(사용자·월·API), `google_api_usage_global_monthly`(전체·월), `google_api_events`(최근 30건), `google_api_blocks`(API별 429 차단). RPC의 `insert ... on conflict do update` 행 잠금이 동시 요청을 직렬화한다.
- **RLS·권한**: 사용자는 자기 사용량/이벤트만 select. 테이블 직접 insert/update/delete 권한은 회수하고 `security definer` RPC로만 쓴다. 전체 사용량 테이블은 로그인 사용자에게 합계만 공개.
- **날짜**: 서버에서 `(now() at time zone 'America/Los_Angeles')::date`로 계산. Google 일일 할당량 초기화와 같은 태평양시 자정.
- **단계**: 70% 콘솔 경고 / 90% 비필수(홈 추천·더 불러오기·현지어 이름) 중지 / 100% 해당 API 또는 전체 차단. 일일 한도 뒤에 월간 API→사용자→전체 예산을 차단한다. 429는 재시도하지 않고 태평양시 자정(분당이면 1분, 월간이면 다음 달 1일)까지 차단하며, `google_api_blocks`에 저장해 다른 브라우저/사용자도 reserve 단계에서 거부한다. 일시적 네트워크/5xx만 600ms 후 1회 재시도.
- **분당**: API별(`p_api_minute`)과 사용자 전체 합계(`p_user_minute`)를 별도로 센다. 환경변수 `NEXT_PUBLIC_GOOGLE_API_MINUTE_LIMIT` / `NEXT_PUBLIC_GOOGLE_USER_MINUTE_LIMIT`.
- **API별 차단**: GetPlace 한도가 차도 검색까지 막지 않도록 `usageQuotaDead('places-get-place')`처럼 API 범위로 차단한다. 사용자/전체 한도는 모든 API를 막는다.
- **월간 예산**: `p_api_monthly`/`p_user_monthly`/`p_global_monthly`. Pacific 월 첫날 리셋되며 `monthResetAt`으로 차단 만료를 계산한다. `NEXT_PUBLIC_GOOGLE_*_MONTHLY_LIMIT`(0=앱 제한 없음). 기본값은 무료 구간 가정의 80%인 Maps JS 8,000 / Search Text 4,000 / Search Nearby 4,000 / GetPlace 800이며, 사용자·전체 월간은 0이다.
- **환경변수**: `NEXT_PUBLIC_GOOGLE_*_LIMIT`(0=앱 제한 없음). GetPlace 기본 100은 실제 429에서 확인한 Demo Key 값. Search/Nearby/Maps JS는 확인된 공식 한도가 없어 기본 0.

## 2026-12-02 정정: 이름 없는 일정 장소 조회

2026-12-07부터 `ensurePlaceNames()`는 일정 화면의 `Google에서 이름 불러오기` 버튼을 눌렀을 때만 최대 10곳을 호출한다(자동 0회, [DB First §0](google-db-first.md#0-2026-12-07-자동-getplace-0회-전환)). `#/usage`에 `DB 조회 성공`·`GetPlace 월 잔여`가 추가됐다. 이전(2026-12-02~12-06)에는 화면 요청당 최대 10곳을 자동 호출했다. 아래의 과거 DB First 0회 설명은 이름·좌표가 있는 조건의 이력이며, 현재 모든 일정에 적용되지 않는다. 사용자 제공 모니터 스냅샷 18/100의 해석과 과거 수치와의 비교 한계는 [성과 지표](performance-and-cost-metrics.md#8-getplace-사용량-스냅샷과-포트폴리오-근거-2026-12-02)에 기록했다.

## 기능 최적화

- **홈 인기 장소**: 진입 시 자동 2회 → 사용자가 `인기 장소 불러오기`를 누를 때 명소→맛집 **순차** 1회씩. 60초 캐시가 있으면 0회. `#/explore` 진입만으로는 Google 요청이 없다(브라우저 네트워크로 확인).
- **검색**: 최소 2자, 동일 검색어·영역 동시 요청 병합, 60초 메모리 TTL, 20결과 제한. 현재 검색은 제출형이라 키 입력 디바운스가 필요한 자동완성 경로가 없다. 미사용 디바운스 상수는 두지 않는다.
- **더 불러오기**: JS SDK가 `pageToken`을 주지 않아 검색 영역을 3×3 칸으로 나눈다. 칸당 1회, 최대 8칸, 60초 캐시. `essential: false`라 사용량 90%에서 추가 조회를 멈추고, 한 스크롤에 최대 2칸만 시도한다.
- **상세**: 검색 결과 카드는 열릴 때 상세 필드 1회, 저장 장소의 DB 최소 카드는 `Google 정보 불러오기`를 눌렀을 때만 1회. 같은 장소 `detailsCache`, GetPlace 300ms 직렬화, 한국어 우선 + 지원 국가만 현지어 1회.
- **DB First**: 저장 여행·보관함·PINLOG 추천은 alias/자체 이름 + 30일 좌표로 먼저 표시한다. 좌표도 이름도 없을 때만 GetPlace 1회. 새로고침·탭 전환에서 반복 GetPlace를 제거했다 → [DB First](google-db-first.md).
- **실패 자동 복구**: 한도로 이름을 못 받은 ID는 `failedIds`에 남기고 차단 만료를 1분마다 확인한다. 차단 중에는 Google 요청이 0회이고, 풀린 뒤 한 번만 재조회한다.
- **보관함**: 여행 편집 진입 시 `state.vault` 전체를 `ensure()`하지 않는다. 보관함 화면/시트의 보관함 탭을 열 때만 조회한다.
- **지도**: 스크립트 1회, 지도 인스턴스 1회, 마커만 갱신. 이동·확대/축소로 Places 호출 없음. 허용된 좌표는 L2 캐시 → [좌표 DB 캐시](google-place-cache.md).
- **캐시 정책**: 전체 Google 응답 캐시는 약관 위반이라 만들지 않았다. 이름·평점을 저장하지 않으므로 처음 평점·사진을 표시할 때는 GetPlace가 필요하지만, 저장 장소·보관함·추천 카드는 DB 최소 카드로 반복 호출을 0회로 만든다.

## 검증된 수치 (2026-11-27)

- 단위 테스트 **40개 통과** (`npm test`): 70/90/100 경계, API/사용자/분당/전체 우선순위, 0=무제한, 태평양 자정, 검색 키 정규화, 동시 요청 1회 실행, TTL, 실패 시 캐시 제거, 좌표 캐시 30일/만료/범위 검증, 현재 영업 여부(일반/자정 넘김/미확인) 검증.
- 로컬 Supabase 마이그레이션 적용 후 RPC를 **트랜잭션 롤백**으로 검증:
  - `authenticated` 역할 + JWT sub로 1번째 `allowed=true`, 2번째 `reason=api-daily` (한도 1). API별 분당 한도 1에서는 2번째가 `reason=api-minute`.
  - `resetAt=2026-11-28T08:00:00+00:00` (태평양 자정).
  - 같은 역할의 테이블 직접 insert는 `permission denied` — 쓰기는 RPC로만 가능.
  - 두 사용자 행을 넣고 한 사용자로 RLS select: 자기 1행/2 calls만 보이고 다른 사용자의 7 calls는 보이지 않음(롤백).
  - 공유 차단 행을 넣은 뒤 reserve가 `quota-block`/`allowed=false`로 호출 전에 거부했고, finish에 `quota`를 넘기면 차단 행이 저장됨(롤백).
- 모니터 `#/usage`가 `Supabase 원자 카운터`로 렌더되고, API별 한도(GetPlace 100)·잔여·분당·전체 합계·최근 내역을 표시.
- `#/explore` 진입 후 네트워크 로그에 `maps.googleapis.com`/Places 요청 없음(도시 사진은 Wikimedia).
- 검증 중 앱 활동으로 실제 호출이 기록됐다: Nearby Search 성공 12 units, GetPlace 1건 `RESOURCE_EXHAUSTED`(일일 한도), Maps JS 1건. **앱 카운터의 GetPlace 1회는 새 계층 도입 후 집계분이고, Google 실제 일일 100회는 그 전 사용으로 이미 소진됐다.** GetPlace 차단 해제가 태평양 자정으로 표시됐다. 통제된 429 재현은 하지 않았다.
- 실제 Google 호출을 추가로 만들지 않았고, 다중 사용자/다중 기기 경쟁은 로컬 RPC 롤백 검증으로 대체했다.
- 좌표 L2 캐시: 로컬 RPC 롤백으로 유효 1건만 저장·30일 이내·31일 CHECK 위반·만료 RLS 숨김·직접 INSERT 거부를 확인. 실제 hit/miss 비율은 미계측.

## 검증 가능한 수치

| 항목 | 값 | 근거 |
|---|---:|---|
| 중앙화한 Google 호출 표면 | 4종 | Maps JS, Text, Nearby, GetPlace |
| 사용량 저장 계층 | 2 | Supabase RPC + localStorage 폴백 |
| 사용량/차단 테이블 | 7 | user/day/api, user/minute/api, global/day/api, user/month/api, global/month/api, events, api blocks |
| RPC | 2 | reserve(11인자, 월간 포함), finish |
| 보호 단계 | 3 | 70/90/100% |
| 단위 테스트 | 153 | `npm test` (2026-11-29) |
| 홈 인기 자동 호출(코드 경로) | 2 → 0 | 버튼 전에는 Nearby 0 |
| 보관함 10곳 여행 편집 진입 | GetPlace 10 → 0 | 보관함 화면 열 때만 |
| 동일 검색 2회 | Text 2 → 1 | 병합/TTL |
| 상세 카드 3회 | 상세 3(+현지어 3) → 1(+1) | `detailsCache` |
| 허용 좌표 DB 캐시 | place_id/lat/lng, 최대 30일 | `google_place_coords`, DB CHECK |

> 위 숫자는 코드 경로에서 계산·검증한 값이다. 실제 Google 청구서 기준 절감률은 측정하지 않았으므로 주장하지 않는다.

## 한계

- 브라우저 개발자도구로 Maps SDK를 직접 호출하면 앱 카운터를 우회한다. Cloud Console 할당량·키 제한이 최종 방어선이다.
- 운영 Supabase에는 다섯 마이그레이션을 아직 적용하지 않았다(로컬만 적용). 미적용 시 모니터가 `로컬 폴백`으로 표시되고 좌표 L2 캐시는 조용히 비활성화된다.
- 90% 판정은 예약 시점 기준이라 이미 시작한 요청은 취소하지 않는다. 자동완성은 미도입.
- 앱 집계와 Google 실제 사용량은 집계 시점·중복 제거가 달라 다를 수 있다.

## 링크

- [Google 장소 데이터 규칙](google-places-policy.md)
- [여행 탐색 홈](../features/explore-home.md)
- [보관함](../features/vault-map.md)
- 기술 문서: `docs/GOOGLE_MAPS_API_OPTIMIZATION.md`
