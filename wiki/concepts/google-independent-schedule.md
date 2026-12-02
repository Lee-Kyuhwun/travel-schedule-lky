---
title: Google 장애와 무관한 일정·마커
type: concept
updated: 2026-12-01
sources: [src/Editor.tsx, src/Vault.tsx, src/Sheet.tsx, src/GoogleMap.tsx, src/places.ts, src/lib/placeSnapshot.ts, src/lib/placeSnapshotCache.ts, src/lib/db.ts, src/styles.css, supabase/migrations/20261129170000_place_snapshots.sql, tests/e2e/google-offline.spec.ts, tests/e2e/flow.spec.ts]
---

# Google 장애와 무관한 일정·마커

> **현재 상태(2026-12-01): 지도는 Google Maps JavaScript API로 복구됐다.** 이 페이지의 `FreeMap`
> 검증은 2026-11-29 과거 이력이다. 현재 Google 지도를 불러오지 못하면 지도 마커는 표시되지 않고
> 오류 안내와 함께 **일정 목록·저장 좌표·보관함**을 유지하며, 다른 지도 Provider로 자동 전환하지 않는다.
> 현재 구조는 [Google Maps 복구와 지도 아키텍처 잠금](map-architecture-lock.md)을 따른다.

## 결론

여행 일정의 **사용자 데이터**(여행·일차·장소 참조·별칭·순서·메모)와 **외부 장소 정보**(평점·사진·리뷰·영업시간)를 분리했다. 저장 일정은 Supabase만 읽어 화면·마커를 만들고, Google Places는 사용자가 명시적으로 상세를 요청할 때만 호출한다. 기본 지도는 2026-11-29 당시 Google Maps JavaScript가 아니라 OSM 래스터 타일을 그리는 자체 `FreeMap`이었다. 2026-12-01 Google Maps로 복구했으며, 아래 FreeMap 수치는 과거 검증 기록이다.

2026-11-29 로컬 검증에서 Google 요청을 전부 abort한 상태로:

- 저장 일정의 마커·이름·메모·지도가 표시됐고,
- 새로고침·로그아웃·재로그인·새 브라우저 컨텍스트에서도 같은 마커가 남았고,
- 일정 조회·마커 표시 중 Google 요청은 **0회**였다.
- Google 스크립트를 429·403으로 응답하게 바꿔도 저장 좌표 마커는 유지됐다.

## 1. 반복된 장애의 원인

기존 구조는 Google 장애가 곧 일정 장애가 되도록 여러 지점이 연결돼 있었다.

| 지점 | 기존 동작 | 결과 |
|---|---|---|
| 저장 데이터 | `places(provider_place_id)`와 `itinerary_items.place_id`만 저장 | 새로고침 뒤 이름·좌표를 Google에서 다시 받아야 했다 |
| 좌표 캐시 | `google_place_coords` 30일 TTL | 만료·삭제 뒤 좌표가 사라져 핀을 그릴 수 없었다 |
| 이름·주소 | Google 정책상 영구 저장 불가 | GetPlace 실패 시 `저장된 장소` 중립 라벨만 남았다 |
| 일정 진입 | `ensure(ids)`가 일정 장소 전체를 GetPlace로 조회 | 새로고침·재로그인마다 호출이 발생했다 |
| 지도 | 렌더러가 Google Maps JavaScript에 의존 | 지도 스크립트 로드 실패 시 마커·지도 전체가 중단됐다 |
| 편집기 초기 위치 | 도시명 Text Search 자동 호출 | 지도 진입만으로 Google 호출 1회가 발생했다 |
| 직접 등록 장소 | `custom:` 장소를 DB 매핑에서 제외 | 좌표 없는 사용자 장소가 일정에서 사라질 수 있었다 |

핵심은 캐시 TTL이 아니라 **저장 일정이 표시에 필요한 값을 소유하지 않았던 것**이다. Google 호출 횟수를 줄이는 것만으로는 새 기기·만료·전체 장애를 막을 수 없다.

## 2. Google 정책과 저장 경계

공식 [Places API 정책](https://developers.google.com/maps/documentation/places/web-service/policies)과 [Maps Platform Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)에 따라 Google Place 콘텐츠는 `place_id`와 최대 30일 좌표 외에는 영구 저장하지 않는다. PINLOG가 영구 저장하는 장소 값은 다음 출처로 제한한다.

| 출처 | 예 | 저장 위치 |
|---|---|---|
| 사용자 입력 | 직접 등록 이름·주소·좌표, 일정 별칭·메모 | `places(provider='custom')`, `place_snapshots(source='user')` |
| OSM | `discovery_places` 이름·좌표 | `discovery_places`, `place_snapshots(source='osm')` |
| 자체 큐레이션 | `curation.ts`·`discoveryEvidence.ts` 검증 좌표 | 코드 카탈로그, `place_snapshots(source='curated')` |
| Geoapify·가져오기 | 향후 허용 출처 | `place_snapshots(source='geoapify'|'import')` |

DB CHECK는 `source`를 `osm|geoapify|user|curated|import`로 제한해 `google` 행을 원천 차단한다. Google 좌표는 계속 `google_place_coords`의 30일 캐시에만 둔다.

## 3. 분리된 데이터 구조

```text
[사용자 소유·영구]
trips / itinerary_items / stays
  └ place_id ── places(provider, provider_place_id)
                 └ place_snapshots(user_id, place_id, name, address, lat, lng, category, source)
                    ↑ OSM / 자체 추천 / 사용자 입력 / Geoapify / 가져오기

[공용 카탈로그]
discovery_places (OSM 장소·좌표·이름)
curated_place_ids (추천 key → Place ID)
google_place_coords (Google 허용 좌표, 30일)

[런타임 전용]
PlaceInfo / PlaceDetail (평점·사진·리뷰·영업시간)
```

- `place_snapshots`는 사용자별 RLS를 적용해 다른 사용자의 별칭·좌표를 읽을 수 없다.
- 같은 장소라도 사용자마다 이름·좌표를 따로 가질 수 있다.
- 좌표가 없는 사용자 장소도 행을 만들 수 있다. `lat`/`lng`는 함께 있거나 함께 없어야 하며, 없으면 지도 핀을 그리지 않고 `지도 위치 미확인`으로 표시한다.
- `custom:<uuid>`는 `save_trip`·`save_library`에서 소유자를 확인해 보존한다.

## 4. 조회 순서와 Google 호출

```text
화면 진입
  1. Supabase 일정·숙소·보관함 조회
  2. place_snapshots / discovery_places / 정적 큐레이션 / 30일 좌표 조회
  3. 저장 이름·좌표로 카드·마커 즉시 렌더
  4. 부족한 부가 정보는 사용자가 상세의 'Google 정보 불러오기'를 누를 때만 GetPlace
  5. 한도 초과면 4만 생략하고 1~3은 유지
```

- `seedPlaces()`는 저장 값만으로 `PlaceInfo.minimal`을 만든다. 이 카드는 자동 GetPlace를 하지 않는다.
- `ensure()`는 더 이상 일정 진입에서 호출하지 않는다. 명시적 탐색·상세만 Google을 쓴다.
- 편집기 첫 지도 위치는 `citiesOfTrip()`의 정적 도시 좌표를 쓴다. 도시명 Text Search 자동 호출을 제거했다.
- 보관함·직접 등록 화면도 `seedPlaces()`를 써서 자동 상세 조회를 만들지 않는다.
- 거리·동선 최적화는 저장 좌표의 Haversine 추정으로 계산하며 Google Routes/Distance Matrix를 쓰지 않는다.

## 5. 과거 독립 지도 `FreeMap` (현재 삭제)

> 2026-12-01 Google Maps 복구로 `FreeMap`·`VectorMap`은 삭제됐다. 이 절은 당시 구조의 기록이다.

`src/FreeMap.tsx`는 Web Mercator 투영으로 `https://tile.openstreetmap.org/{z}/{x}/{y}.png` 타일을 그렸다. Google Maps JavaScript·Places 응답과 무관했다.

- 일차별 핀 색·방문 번호·선택 핀·숙소 핀·검색 결과 핀·클러스터·내 위치를 유지한다.
- 일차별 동선은 점선으로 그린다.
- 드래그·줌·focus/fit API를 기존 `MapView` props와 맞춰 당시 `MapImpl = FreeMap`으로 교체했다.
- 타일 실패는 지도 영역 안내로 처리하고 저장 핀은 유지한다. Google Places 한도와 타일 서버 장애를 같은 오류로 취급하지 않는다.
- 기존 `GoogleMap` 컴포넌트는 삭제하지 않고 남겨 두었다. 당시 기본 경로는 FreeMap이었다.
- OSM 타일은 공개 서비스다. 대량 트래픽·상업 배포에는 타일 사용 정책과 대체 타일 서버를 별도로 검토해야 한다(미적용).

## 6. 기존 데이터 복구

### Migration `20261129170000_place_snapshots.sql`

Google 호출 없이 한 번 실행한다.

1. `provider='custom'` 장소를 소유자 스냅샷으로 복사한다.
2. 아직 유효한 30일 Google 좌표가 있고 100m 안에 OSM `discovery_places`가 있으면 OSM 이름·좌표를 스냅샷으로 만든다. Google 좌표 자체는 복사하지 않는다.
3. 좌표가 없어도 사용자가 입력한 별칭이 있으면 이름만 스냅샷으로 남긴다. 기존 OSM 이름은 덮어쓰지 않는다.

### 앱 런타임 backfill

정적 큐레이션 장소는 마이그레이션의 100m OSM 매칭에 걸리지 않을 수 있다. 일정·보관함을 열 때 `curatedSpotForId()`로 자체 추천 좌표를 찾고, **기존 스냅샷에 좌표가 없을 때만** `capturePlaceSeeds()`로 보완한다. 스냅샷 로딩이 끝난 뒤(`snapshotsReady()`)와 변경 알림(`snapshotTick`)마다 다시 확인해, 첫 렌더에서 로딩이 끝나지 않아도 backfill을 건너뛰지 않는다.

`mergeSnapshotSeed()`는 다음을 보장한다.

- 기존 이름·주소·카테고리를 덮어쓰지 않는다.
- 이미 좌표가 있으면 새 seed 좌표로 바꾸지 않는다.
- 이름만 있던 행에 빠진 좌표만 채운다.
- `custom:` 사용자 장소는 추천 seed가 없으므로 건드리지 않는다.

실제 로컬 확인(2026-11-29, `portfolio-demo@example.com`의 `오사카 3박 4일`):

| 장소 | 이전 | 이후 |
|---|---|---|
| 츠텐카쿠 | 이름만, 좌표 없음 | 34.6525, 135.5063, `curated` |
| 카이유칸 | 이름만, 좌표 없음 | 34.6545, 135.429, `curated` |
| 하루카스 300 | 이름만, 좌표 없음 | 34.6458, 135.5139, `curated` |
| 간사이 국제공항 | 이름만, 좌표 없음 | **좌표 없음 유지** — 확인된 자체 추천 좌표가 없어 임의 값을 넣지 않았다 |

같은 여행을 Google 차단 상태로 열었을 때 **당시 FreeMap 기준으로** 핀 14개가 표시됐고, 위 4곳을 포함한 일정 이름이 보였으며 Google 요청은 0회였다. 현재 Google 복구 후에는 같은 조건에서 지도 마커 대신 오류 안내와 일정 목록이 남는다.

### 로컬 DB audit

2026-11-29 E2E 실행 후 로컬 Supabase에서 일정 장소 참조를 조사했다.

| 항목 | 값 |
|---|---:|
| 일정 장소 참조 | 142 |
| 이름(별칭 또는 스냅샷) 있음 | 142 |
| 유효 좌표 있음 | 107 |
| Place ID만 있고 이름·좌표 없음 | 0 |
| 이름 자체가 없음 | 0 |

좌표가 없는 35건은 사용자가 좌표 없이 만든 `custom:` 장소와 확인된 좌표 출처가 없는 장소다. 임의 좌표를 만들지 않았다. 이 수치는 로컬 테스트 데이터 기준이며 운영 DB 수치가 아니다.

## 7. 장애 UI/UX

- 전체 화면 오류로 바꾸지 않는다. 저장 일정·마커·메모·순서·삭제·외부 길찾기 링크는 그대로 동작한다.
- Google 사용량 한도가 감지되면 일정 화면에만 `일부 최신 장소 정보를 불러올 수 없어요. 저장된 일정은 정상적으로 이용할 수 있어요.`를 표시한다.
- 상세 카드에서는 사진·평점·리뷰·영업시간만 숨기고, 저장된 이름·주소·좌표·일정 동작은 유지한다.
- `PlaceDetail`의 `Google 정보 불러오기`는 명시적 버튼이다. 자동 호출하지 않는다.
- Google Maps 스크립트 로딩에는 10초 타임아웃을 두었다. 응답이 없으면 Promise를 실패로 끝내고 다음 시도에서 다시 로드할 수 있게 `loading` 캐시를 비운다. 무한 로딩이 일정 화면을 막지 않는다.

## 8. 강제 장애 검증

`tests/e2e/google-offline.spec.ts`가 Playwright route로 Google 도메인을 차단한다.

| 시나리오 | 방법 | 결과 |
|---|---|---|
| 외부 API 전체 장애 | `route.abort()` | 데스크톱·모바일 통과, `calls=[]`, `errors=[]` |
| 429 | 빈 JS를 HTTP 429로 응답 | 저장 좌표 핀 1개 유지 |
| 403 | 빈 JS를 HTTP 403으로 응답 | 새로고침 뒤에도 핀 1개 유지 |
| 페이지 새로고침 | `page.reload()` | 이름·좌표·위치 미확인 문구 유지 |
| 로그아웃·재로그인 | 로그인 폼 재사용 | 같은 여행 ID·핀 유지 |
| 다른 기기 | 새 browser context + 재로그인 | DB 스냅샷으로 핀 1개 복원, Google 0회 |
| 신규 장소 수동 등록 | 좌표 없음·좌표 있음 2건 | 둘 다 DB 저장, 좌표 있는 1건만 핀 |
| 폴더블 접기·펼치기 | 673×841, 841×673 | 핀 유지 |
| 동선 최적화 | 좌표 2곳으로 모달 열기 | 직선거리 추정, `외부 API 호출 0회` 표시, 적용 버튼 활성 |
| 일차 이동 | 더보기 → 2일차 | 이동 안내·저장 후 새로고침에도 핀 2개 유지 |
| 일정 조회·상세 | 저장 이름·주소 카드 | 표시됨 |
| 지도 기본 POI | 난바 파크스 라벨 클릭 | 상세·저장·2일차 추가·새로고침 복원, Google 0회 |

검증하지 못한 것:

- 실제 Google 일일 쿼터 소진과 실제 429 응답. 429/403은 브라우저 route로 모사했다.
- API 키 미설정 서버를 별도로 띄우지 않았다.
- 10초 타임아웃을 실제로 기다리는 테스트는 만들지 않았다. 코드 경로만 확인했다.
- 운영 Supabase·Vercel·실제 Galaxy Z Fold.
- 캐시 행을 직접 삭제한 뒤의 복구. 스냅샷이 DB에 남는 경로와 새 컨텍스트 재로그인으로 간접 확인했다.
- 동선 최적화는 좌표 2곳의 계산·모달·적용 버튼까지만 확인했다. 순서가 실제로 뒤바뀌는 3곳 이상 최적화 적용은 이 스펙에서 만들지 않았다. 기존 최적화 단위 테스트가 별도로 통과한다.

## 9. 검증 결과

| 명령 | 결과 |
|---|---|
| `npm run check` | design 8 passed/1 warning, tsc 0, **192/192** |
| `npm run build` | 성공, Next.js 16.4.6, 15 routes |
| `npx playwright test` (로컬 3010) | **28 passed, 4 skipped, 0 failed** |
| `google-offline.spec.ts` desktop/mobile | 3/3 each (POI 클릭 1개 추가) |
| Playwright Chromium, Google 차단, 데모 여행 | 핀 **14/14**, Google **0회** |
| DB audit | 142 참조, 이름 142, 좌표 107, Place ID-only **0** |

목표치와 실제 측정을 구분한다.

- 저장 일정 조회 성공률 100%: 오프라인 E2E에서 확인한 범위(2개 여행 흐름, 데모 여행)에서 100%. 운영 전체 사용자 표본은 아니다.
- 유효 좌표 저장 장소 마커 100%: 데모 여행 14/14 브라우저 확인. 로컬 DB의 좌표 보유 107건 전체를 한 화면에서 렌더한 것은 아니다.
- 기존 일정 조회·마커 표시 Google 호출 0회: 오프라인 E2E에서 요청 배열 0, 데모 여행에서 0.
- Google 장애로 인한 일정 데이터 손실 0건: 테스트 중 관찰 0. 운영 사고 이력 전체를 검증한 것은 아니다.

## 한계

- 운영 DB에는 `20261129170000_place_snapshots.sql`을 아직 적용하지 않았다(로컬만 적용).
- 자체 추천 좌표가 없는 장소(예: 간사이 국제공항)는 자동 복구하지 못한다. OSM/Geoapify에서 검증된 좌표를 확보한 뒤 보완해야 한다.
- 30일 만료 전에 Google 좌표를 OSM과 매칭하지 못한 장소는 마이그레이션만으로 좌표를 복구할 수 없다.
- 현재 Google Maps 장애 시 지도 마커는 표시되지 않는다. 일정 목록·저장 좌표·보관함은 유지되지만, 지도 위 핀은 Google SDK가 준비돼야 그려진다. 다른 Provider로 자동 전환하지 않는 것은 의도된 정책이다.
- Google 상세의 사진·평점·리뷰는 정책상 저장하지 않으므로, 한도 소진 중에는 새 장소의 부가 정보를 표시할 수 없다.
- 실제 429·403·쿼터·키 미설정·타임아웃·운영 다중 기기·실기기 Fold는 미검증이다.

## 링크

- [Google Maps DB First 조회와 호출 예산](google-db-first.md)
- [Google 장소 좌표 DB 캐시](google-place-cache.md)
- [Google 장소 데이터 규칙](google-places-policy.md)
- [Google API 사용량 보호·모니터링](google-api-usage-guard.md)
- [무료 지도·장소 API 대안 검토](map-api-alternatives.md)
- [지도 기본 POI 클릭과 장소 상세·일정 추가](map-poi-click.md)
- [일정 장소 일차 이동](../features/itinerary-day-move.md)
- [보관함과 지도 연동](../features/vault-map.md)
