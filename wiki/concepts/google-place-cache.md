---
title: Google 장소 좌표 DB 캐시
type: concept
updated: 2026-11-29
sources: [src/lib/placeCoord.ts, src/lib/placeCoordCache.ts, src/lib/placeSnapshot.ts, src/lib/placeSnapshotCache.ts, src/lib/placeHydration.ts, src/lib/placeCoordCache.test.ts, src/Editor.tsx, src/Vault.tsx, src/FreeMap.tsx, src/places.ts, src/mapsLinkClient.ts, supabase/migrations/20261127134000_google_place_coords.sql, supabase/migrations/20261129170000_place_snapshots.sql, docs/GOOGLE_MAPS_API_OPTIMIZATION.md]
---

# Google 장소 좌표 DB 캐시

Google Places 응답 전체를 DB에 저장하면 반복 호출은 줄지만 **Google Maps Platform 약관 위반**이다. 공식 Service Specific Terms 15.3은 Places API에서 **latitude/longitude만 최대 30일** 캐시하도록 허용하고, `place_id`는 별도로 기간 제한 없이 저장할 수 있다. 이름·주소·평점·리뷰·사진 URL·검색 결과는 이 예외가 아니다. ([Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms), [Places 정책](https://developers.google.com/places/web-service/policies))

그래서 **전체 Google 응답 캐시는 의도적으로 만들지 않았고**, 허용된 좌표만 저장하는 L2 캐시를 구현했다. 2026-11-29부터는 이 좌표를 **사용자 별칭·PINLOG 추천 이름과 결합한 최소 카드**로 먼저 사용해, 새로고침 후 반복 GetPlace를 피한다 → [DB First](google-db-first.md). 이어서 사용자 소유 `place_snapshots`(OSM·자체 추천·사용자 입력)가 이름·좌표를 영구 보관하고, 이 30일 좌표 캐시는 **Google이 허용한 보조 좌표**로만 남았다 → [Google 장애와 무관한 일정·마커](google-independent-schedule.md). 이름·평점·사진 자체를 이 캐시가 대체하지는 않는다.

## 구조

```text
검색·상세 성공 (PlaceInfo.id/lat/lng)
  → rememberPlaceCoords()
    → L1 메모리 Map (페이지 생애)
    → 80ms write coalescing, 최대 100개 batch
    → RPC upsert_google_place_coords(jsonb)
      → google_place_coords (place_id, lat, lng, fetched_at, expires_at ≤ +30일)

여행 편집 진입
  → place_snapshots (사용자 소유, 만료 없음)
  → 없으면 loadPlaceCoords(ids)
    → L1 hit
    → L2 miss만 50개씩 Supabase SELECT (expires_at > now())
    → 상세 실패 시 지도 초기 위치 폴백
```

## 저장 범위와 안전장치

| 항목 | 값 |
|---|---|
| 저장 필드 | `place_id`, `lat`, `lng`, `fetched_at`, `expires_at`만 |
| TTL | 30일. 테이블 CHECK `expires_at <= fetched_at + interval '30 days'` |
| 읽기 | RLS SELECT는 `expires_at > now()`만. 만료 행은 앱에 보이지 않음 |
| 쓰기 | `security definer` RPC만. authenticated의 직접 INSERT/UPDATE는 `permission denied` |
| Batch | 읽기 50개, 쓰기 100개. 80ms 동안 모아서 한 번 쓴다 |
| 정리 | upsert RPC가 오래된 행을 최대 500개 삭제. 수동 `prune_google_place_coords()`도 있음 |
| 저장하지 않는 것 | Google 이름·주소·평점·리뷰·사진/URL·검색 결과·생성 요약. OSM/자체 추천/사용자 이름·주소는 `place_snapshots`에 별도 저장 |

- **N+1 방지**: 장소가 10개든 50개든 `.in('place_id', chunk)` 한 번으로 읽는다.
- **Cache-aside**: DB 장애/마이그레이션 전에는 빈 결과로 기존 Google 경로를 계속 쓴다. 캐시 장애가 지도 진입을 막지 않는다.
- **메모리 L1 + DB L2**: 같은 페이지에서는 메모리 hit, 새 기기/새로고침에서는 L2 hit.
- **Stampede lock은 두지 않았다**: 좌표 upsert는 같은 key의 `on conflict do update`라 중복 쓰기가 서로 덮어써도 결과가 같다. 반면 이름/평점 전체 응답은 애초에 저장하지 않으므로 값비싼 응답 stampede를 DB로 막을 대상이 아니다.
- **작은 TTL**: 30일은 정책 상한이지 목표가 아니다. 좌표가 바뀌면 Google이 새 응답을 주므로, 상세 조회 때마다 새 좌표로 upsert한다.

## 실제로 줄이는 것 / 줄이지 못하는 것

**줄이는 것**
- 여행 편집 진입 시 `place_snapshots`의 이름·좌표를 먼저 쓰고, 없을 때만 L2 좌표를 batch로 읽는다. 상세 조회가 실패했을 때 발생하던 **도시 이름 Text Search 폴백**도 정적 도시 좌표로 대체했다(`src/Editor.tsx`).
- 상세가 없어도 좌표가 있으면 저장된 일정의 지도 핀·직선거리·길찾기 링크를 그린다. 일정 행 자체는 alias/메모/체크인 날짜만으로 항상 표시한다.
- 같은 기기/페이지에서 이미 받은 좌표를 재사용해 지도 초기 위치를 위해 좌표를 다시 해석하지 않는다.
- 이름만 있던 기존 스냅샷은 `mergeSnapshotSeed()`가 자체 추천 좌표만 보완하고 기존 이름·주소는 유지한다. 2026-11-29 로컬에서 츠텐카쿠·카이유칸·하루카스 300의 빈 좌표가 채워졌고, 확인된 출처가 없는 간사이 국제공항은 좌표 없이 남겼다.
- 공유 링크의 Place ID가 이미 런타임 장소 캐시에 있으면 `hasCachedPlace()`가 API 호출을 0으로 계산하고, `fetchPlaceById()`는 캐시된 `PlaceInfo`를 재사용한다. 링크 확인용으로 별도 DB 캐시를 만들지 않았다 → [구글 지도 공유 링크로 장소 추가](../features/maps-link-import.md).

## 한도 소진 시 저장 일정

- `placeName()`은 alias → 실시간 이름 → `장소`/`숙소` 중립 라벨 순으로만 표시하고, 저장된 행을 `불러오는 중…`이나 오류 문구로 대체하지 않는다.
- 실패한 place ID 는 `failedIds` 에 남기고, GetPlace 차단이 풀리면 `retryFailed()` 가 자동 재조회한다(탭 복귀·온라인 복구 포함). 실제 소진 중에는 이름을 가져올 수 없어 중립 라벨이 유지되지만, 복구에 수동 검색이 필요하지 않다.
- 상세 이름이 없으면 `저장된 장소`로 표시하고, 사용자가 일정/숙소/보관함에서 직접 별칭을 붙일 수 있다. Google 이름을 자동으로 별칭에 복사하지 않는다.
- 상세가 없어도 L2 좌표로 핀을 만들 수 있다. 이는 콘텐츠 캐시가 아니라 허용된 좌표 재사용이다.
- 사용자가 입력한 alias/note는 Google 콘텐츠가 아닌 사용자 데이터이므로 DB에 남길 수 있다.

**줄이지 못하는 것**
- GetPlace의 이름·평점·사진·리뷰는 저장할 수 없으므로, **실제 Google 평점·사진을 처음 표시할 때**는 호출이 필요하다. 2026-11-29부터 저장 장소·보관함·추천 카드는 alias/자체 이름+좌표만으로 먼저 표시하고, 상세 카드의 `Google 정보 불러오기`를 눌렀을 때만 GetPlace를 호출한다.
- 검색 결과 자체를 저장할 수 없으므로 같은 검색어라도 60초 메모리 TTL 이후에는 Google 검색이 필요하다.
- **따라서 이 캐시를 "전체 Google 응답 캐시"나 "GetPlace 호출 0회"로 표현하지 않는다.**

## 검증

- `src/lib/placeCoordCache.test.ts` 4개: 30일 TTL 상수, 유효 범위, 만료 행 무시, 깨진 행 무시. **2026-11-29 전체 `npm test` 182/182**.
- `src/lib/placeSnapshot.test.ts` 7개: Google 출처 거부, custom 키, 이름만 있는 행의 좌표 보완, 기존 좌표 보존.
- 로컬 Supabase 트랜잭션 롤백:
  - RPC에 유효 1건·잘못된 2건 → **1건만 저장**, `expires_at - fetched_at <= 30 days`.
  - 31일 TTL 직접 INSERT → CHECK 위반.
  - 만료 행 authenticated SELECT → **0건**.
  - authenticated 직접 INSERT → `permission denied`.
- 미확인: 실제 캐시 hit/miss 비율, 운영 다중 기기에서의 좌표 재사용률. 실제 Google 호출을 추가로 만들지 않았다.

## 한계

- 운영 Supabase에는 이 마이그레이션을 아직 적용하지 않았다. 미적용 시 `loadPlaceCoords`는 조용히 빈 결과를 돌려주고 기존 경로로 동작한다.
- `place_snapshots` 마이그레이션도 운영에는 아직 적용하지 않았다. 로컬에서만 backfill과 RPC를 검증했다.
- 좌표 캐시는 Google 콘텐츠 캐시가 아니므로 상세 호출 한도를 직접 낮추지 않는다. 호출 한도 보호의 본체는 [Google API 사용량 보호](google-api-usage-guard.md)의 원자 카운터·차단이다.
- `prune_google_place_coords`는 운영 점검용이며, 자동 스케줄러는 아직 없다.

## 링크

- [Google Maps DB First 조회](google-db-first.md)
- [Google 장애와 무관한 일정·마커](google-independent-schedule.md)
- [Google 장소 데이터 규칙](google-places-policy.md)
- [Google API 사용량 보호·모니터링](google-api-usage-guard.md)
- [사용량 최적화 기술 문서](../../docs/GOOGLE_MAPS_API_OPTIMIZATION.md)
