---
title: 지도 기본 POI 클릭과 장소 상세·일정 추가 (과거 실험)
type: concept
updated: 2026-12-01
sources: [src/VectorMap.tsx, src/FreeMap.tsx, src/MapView.tsx, src/Editor.tsx, src/PlaceDetail.tsx, src/poi.ts, src/poiDisplay.ts, src/poiLayout.ts, src/lib/mapPois.ts, src/lib/poiLookup.ts, src/lib/osmLookup.ts, src/app/api/v1/nearby-pois/route.ts, src/app/api/v1/poi-lookup/route.ts, supabase/migrations/20261129180000_nearby_discovery_places.sql, supabase/migrations/20261129210000_map_poi_lookup.sql, tests/e2e/google-offline.spec.ts, tests/e2e/map-poi.spec.ts, tests/e2e/map-browser.spec.ts, scripts/bench-map-poi.mjs, https://www.maplibre.org/maplibre-gl-js/docs/API/classes/Map, https://openfreemap.org/, https://openmaptiles.org/schema/, https://developers.google.com/maps/documentation/javascript/reference/map, https://developers.google.com/maps/documentation/javascript/examples/event-poi]
---

# 지도 기본 POI 클릭과 장소 상세·일정 추가 (과거 실험)

> **현재 상태(2026-12-01): 이 페이지의 MapLibre/OpenFreeMap 구현은 과거 이력이며 현재 코드에 없다.**
> 사용자 요청으로 Google Maps JavaScript API를 기본이자 유일한 대화형 Provider로 복구하면서
> `VectorMap`·`FreeMap`·자동 POI 레이어·벡터 POI 클릭 조회를 삭제했다. 현재 구조와 보호 정책은
> [Google Maps 복구와 지도 아키텍처 잠금](map-architecture-lock.md)을 따른다. 아래 비교·검증 수치는
> 2026-11-29 당시의 기록으로만 읽는다.

## 결론 (2026-11-29 당시)

기존 지도는 **OSM 래스터 타일 위에 앱이 만든 핀만** 그리는 `FreeMap`이었다. 타일 안의
난바 파크스·음식점·카페는 지도 제공자가 그린 픽셀이라 DOM 요소도, 클릭 이벤트도,
Place ID도 앱에 전달되지 않았다. 그래서 지도에 보이는 장소를 눌러도 앱의
`PlaceDetail`을 열 방법이 없었다.

이번 구현은 렌더러를 **MapLibre GL JS 6.20 + OpenFreeMap Liberty 벡터 지도**로 바꾸고,
지도에 이미 그려진 POI 심볼을 `queryRenderedFeatures`로 식별한다. 클릭한 OSM
`type + id`를 복원한 뒤 ①우리 DB ②무료 Overpass ③클릭 시 확보한 이름·좌표
순서로 상세를 만든다. Google API는 조회·저장·일정 추가 경로에서 **0회**다.

## 1. 래스터와 벡터 비교

| 기준 | 기존 OSM 래스터 `FreeMap` | MapLibre + OpenFreeMap | 판정 |
|---|---|---|---|
| 장소 클릭 정확도 | 타일 픽셀이라 타일 내 POI 식별 불가. 앱이 만든 DB 라벨만 클릭 가능 | `queryRenderedFeatures`가 feature id·이름·class 반환 | 벡터 우세 |
| 지도 품질 | 256px PNG, 저배율에서 라벨이 이미지에 고정 | OpenMapTiles 벡터, 선명한 확대·스타일·다국어 glyph | 벡터 우세 |
| 무료 사용 | OSM 공개 타일(사용 정책 있음) | OpenFreeMap 공개 인스턴스, 무키·무료, 상업 사용 가능(공식 안내) | 동급 이상 |
| API 비용 | 0 | 0 (타일·스타일 요청만) | 동급 |
| 렌더링 성능 | `<img>` 타일 수십 장 + DOM 마커 | WebGL 벡터 타일 + DOM 마커. 1000개 심볼 벤치마크에서 FPS 36 전후(헤드리스) | 벡터 우세, WebGL 필요 |
| 일본 POI 품질 | OSM 데이터가 이미지에 포함 | 같은 OSM 데이터. 실제 타일에서 `name:ja`·`name:ko`·`class` 확인 | 동급 |
| 유지보수 | 자체 투영·타일 계산·드래그 구현 | MapLibre가 카메라·제스처·worker 처리, 스타일 URL 교체 가능 | 벡터 우세 |

**선정 이유:** 장소를 "보이는 대로 클릭"하려면 타일 feature의 속성과 ID가 필요하다.
래스터를 유지하면 DB에 없는 지도 POI는 영원히 클릭할 수 없다. OpenFreeMap은 키·과금
없이 OpenMapTiles 스키마를 제공하고, 기존 `MapProps` 계약을 유지한 채 내부 렌더러만
교체할 수 있어 기존 일정·숙소·검색 마커와 E2E를 재사용할 수 있다.

### 무료 Provider 검토

| Provider | 키 | 얻는 값 | 이번 선택 |
|---|---|---|---|
| OSM / Overpass | 불필요 | 이름·원문·주소·영업시간·웹사이트·전화, 좌표 | **1순위**. 공개 endpoint rate limit은 30회/분·7초 timeout으로 제한 |
| Geoapify | 필요(무료 쿼터) | 카테고리·주소·연락처 등 | 키가 없어 이번 경로에서는 제외. 키 확보 시 `poi-lookup` 서버 fallback으로 추가 가능 |
| Google Places | 필요(유료 쿼터) | 평점·리뷰·사진·상세 | 기존 DB에 확인된 Place ID가 있을 때만 사용자가 명시적으로 조회 |

즉 무료 경로는 OSM 하나로 닫고, Geoapify는 키·약관 확인 전에는 코드에 넣지 않았다.
Google은 검색·POI 발견 경로에서 호출하지 않는다.

## 2. 실제 OpenFreeMap 타일 검증

- 스타일: `https://tiles.openfreemap.org/styles/liberty`
- TileJSON: `https://tiles.openfreemap.org/planet`
- 실제 타일 예: `.../planet/20261122_124456_pt/14/14358/6508.pbf` (maxzoom 14, MapLibre overzoom)
- `poi` 소스 레이어 필드: `name`, `name:ja`, `name:ko`, `class`, `subclass`, `rank`,
  `level`, `layer`, `indoor`, `agg_stop` 등. `osm_id` 속성은 없다.
- feature id는 `<OSM id> × 10 + type`으로 인코딩된다. 실제 예:
  `4515723452` → OSM way `451572345`(난바 파크스), `name:ko=난바 파크스`,
  `name:ja=なんばパークス`, `class=shop`, `subclass=mall`.
- type 매핑은 1=node, 2=way, 3=relation(문서에 따라 relation=4인 생성기도 있어 4도 허용).
  너무 작은 id(<1,000)는 POI feature로 보지 않는다.
- POI 레이어: `poi_r1`(z15+), `poi_r7`(z16+), `poi_r20`(z17+), `poi_transit`.
- 저작자 표시: `OpenFreeMap · OpenMapTiles · © OpenStreetMap`를 지도 하단에 표시한다.

MapLibre v6 worker는 Next/Turbopack이 sibling module을 찾지 못할 수 있어
`public/maplibre/maplibre-gl-worker.mjs`로 복사하고 `setWorkerUrl()`로 지정한다.
복사는 `scripts/copy-maplibre-worker.mjs`가 `predev`/`prebuild`에서 수행한다.

## 3. 구현 구조

```text
MapLibre moveend (150ms debounce)
  → Editor.loadPois(view: center/bounds/radius/zoom)
  → GET /api/v1/nearby-pois?bounds&limit=zoom정책
  → 인증 + bbox 검증 + nearby_discovery_places RPC
  → MapPoi[] (DB 카탈로그, 최대 300)
  → VectorMap DOM 라벨 레이어 (충돌 회피, zoom별 상한)
  → 클릭: Editor.selectPoi → 기존 PlaceDetail

지도 캔버스의 벡터 POI 클릭
  → queryRenderedFeatures(point, poi layers)
  → feature id decode → OSM type+id
  → GET /api/v1/poi-lookup?osmType&osmId&lat&lng&name
  → ① discovery_places(osm_type/osm_id) ② Overpass ③ manual
  → found/ambiguous/manual → PlaceDetail 또는 후보 선택
```

- `src/VectorMap.tsx`: 기존 `MapProps`·`.fm-pin`·`.fm-poi`·`onView` 계약 유지.
  WebGL을 못 쓰면 래스터 `FreeMap`으로 폴백한다.
- `src/poiDisplay.ts`: 확대 수준별 조회·라벨 상한.
- `src/poiLayout.ts`: 일정·숙소·검색 마커 자리를 먼저 예약하고 라벨 충돌을 회피한다.
  기본 상한 80은 호출자가 정하며, 지도는 `poiLabelLimitForZoom()`을 넘긴다.
- `src/lib/mapPois.ts`: 60초 bbox 캐시, 동시 요청 병합, 캐시 32개 상한, stale 응답 방지.
- `src/lib/poiLookup.ts` / `src/lib/osmLookup.ts`: 클릭 조회 계약과 Overpass 파싱.
- `src/app/api/v1/poi-lookup/route.ts`: DB First → Overpass → manual, Google 0회.
- `supabase/migrations/20261129210000_map_poi_lookup.sql`: PostGIS 생성 컬럼·GiST,
  OSM 상세 컬럼, 300 상한 RPC.

## 4. POI 표시 정책 (20개 고정 제한 제거)

| 지도 zoom | 조회 후보 상한 | DOM 라벨 상한 | 이유 |
|---:|---:|---:|---|
| < 13 | 0 | 0 | 타일 라벨과 구분되지 않고 도시 전체 라벨은 의미 없음 |
| 13~13.99 | 30 | 30 | 구 단위 개요 |
| 14~14.99 | 50 | 50 | 동네 단위 |
| 15~15.99 | 100 | 100 | 거리 단위, 기본 |
| 16~16.99 | 180 | 120 | 골목 단위 |
| 17+ | 300 | 120 | 개별 매장 탐색, 서버/RPC 300 상한 |

- **클러스터링:** 저배율은 조회 자체를 하지 않고, MapLibre 기본 스타일의 심볼 충돌
  처리를 그대로 쓴다. DB POI를 억지로 묶으면 같은 건물의 다른 매장이 사라질 수 있어
  별도 DB 클러스터는 도입하지 않았다. 보관함의 검색 결과 클러스터는 기존 규칙을 유지한다.
- **동일 건물:** OSM id가 다르면 별도 `MapPoi`·별도 상세다. 좌표 근접으로 합치지 않는다.
- **우선순위:** 일정 핀 > 숙소 > 선택 검색 결과 > POI 라벨. POI 라벨은 마커 boxes를
  장애물로 예약해 일정 마커 클릭을 가리지 않는다.

## 5. DB에 없는 장소 조회

1. **DB First:** `discovery_places.osm_type + osm_id`가 정확히 일치하는 행을 찾는다.
   `place_key`/`curated_place_ids.place_id`가 있으면 확인된 Google ID를 쓴다.
2. **Overpass(무료):** 정확한 OSM id를 `[out:json];way(id);out center tags;`로 조회한다.
   없으면 클릭 지점 60m 주변 이름 있는 `nwr`을 조회한다.
3. **후보 선택:** 같은 이름의 점포가 둘 이상이거나 거리만 가까운 후보가 여럿이면
   `ambiguous`로 돌려 사용자가 고르게 한다. 자동 등록하지 않는다.
4. **manual 폴백:** Overpass 장애·한도·무응답이어도 클릭 시 확보한 이름·좌표로
   `manual` 상세를 연다. 일정 추가는 계속 가능하다.
5. **저장:** 기존 `ensurePoiPlace()`가 `places` 행과 `place_snapshots(source='osm')`을
   보장한다. Google Places 호출은 없다.

`OVERPASS_ENDPOINT`는 선택 환경변수다. 기본 공개 endpoint는 rate limit이 있을 수 있어
7초 timeout, 2분 서버 캐시(최대 200), 사용자당 30회/분 제한을 둔다. 캐시는 인증 확인
뒤에만 읽어 비로그인 요청이 다른 사용자의 조회 결과를 재사용하지 못하게 한다.

## 6. 상세 정보

기존 `PlaceDetail`을 재사용한다.

- 한국어 이름 + 일본어 원문(`name:ja`/`nativeName`), 음식 종류·태그, 소개, 가격대.
- OSM `addr:*`가 있을 때만 주소, `opening_hours`가 있을 때만 영업시간 원문,
  `website`는 https일 때만, `phone`은 숫자 형식일 때만 표시한다.
- 평점·리뷰 수·사진은 OSM/Overpass에 없으므로 표시하지 않는다. Google Place ID가
  확인된 DB 행에서만 사용자가 `Google 정보 불러오기`를 명시적으로 누를 수 있다.
- 타베로그: 검증된 `tabelogUrl`이 있으면 그 URL, 없으면 일본어 이름·지역 검색 링크만
  제공한다. 실제 상세 URL을 확인하지 않은 매장을 상세 페이지로 표시하지 않는다.
- 저장·일정 추가(현재 일차 기본, 1~4일차 선택)·길찾기·공유는 기존 경로 그대로다.

## 7. API 호출 감소

- **Google Places 0회**: 지도 POI 표시·클릭·DB 조회·Overpass 조회·저장·일정 추가 전체에서
  Google 요청이 없다. 기존 Google 상세/검색 의존 경로 대비 이 기능의 Google 호출은
  **100% 제거**됐다(E2E `calls=[]`).
- **Viewport당 DB 1회**: 지도 이동이 멈출 때 `/api/v1/nearby-pois` 1회. 같은 bbox는 60초
  클라이언트 캐시, 동시 요청은 1개로 병합, 서버는 RPC 1회.
- **클릭당 1회(DB miss일 때만)**: `/api/v1/poi-lookup`. DB에 OSM id가 있으면 Overpass를
  부르지 않는다. miss면 exact 1회 + 주변 1회, 2분 서버 캐시·사용자당 30회/분.
- **절대 수치 비교**: 이 경로는 Google 유료 호출이 0이므로 비용 절감률은 100%지만,
  무료 OSM/Overpass 요청은 품질·rate limit을 위해 남는다. 네트워크 요청 수는 viewport당
  DB 1회 + 클릭당 최대 1회다.

## 8. 성능 측정

`npm run bench:map` — 로컬 Next 3010, Chromium headless, 2026-11-29.

| 후보 | layout ms(5회 평균) | 그린 라벨 | nearby API ms | 반환 행 | MapLibre add→idle ms | 1.5초 팬 FPS |
|---:|---:|---:|---:|---:|---:|---:|
| 20 | 0.09 | 20 | 49.1 | 20 | 327.2 | 26.0 |
| 50 | 0.15 | 50 | 27.2 | 50 | 126.1 | 23.3 |
| 100 | 0.50 | 100 | 38.8 | 100 | 152.3 | 24.7 |
| 300 | 0.58 | 120 | 39.4 | 300 | 106.0 | 36.7 |
| 1,000 | 0.52 | 120 | 27.9 | 300(상한) | 102.4 | 36.7 |

- API는 행당 네트워크 요청 1회이며, 1,000 요청도 서버가 300으로 제한한다.
- FPS는 headless SwiftShader 환경이라 절대값보다 후보 수 증가 시 급락이 없는지를 본다.
  유의미한 DOM 라벨은 최대 120개로 제한되고, 1,000개는 MapLibre 심볼 레이어 벤치마크다.
- JS heap은 측정 구간에서 약 104MB로 유지됐다(Chromium `performance.memory`).
- Google 요청은 벤치마크 전체에서 0회였다.
- 상세표·원본 JSON: `data/reports/map-poi-bench.json`(gitignore 실행 산출물).

## 9. 검증 결과

2026-11-29 로컬 Next 3010·로컬 Supabase.

| 항목 | 결과 |
|---|---|
| `npm run check` | design 9 passed/0 warnings, tsc 0, unit **201/201** |
| `npm run build` | 성공, Next.js 16.4.6, **17 routes** (`/api/v1/poi-lookup` 포함) |
| `npm run test:rls:local` | **13/13** (로컬 Supabase `API_URL`·`ANON_KEY` 사용) |
| 벡터 네이티브 POI E2E | 지도 캔버스 feature 클릭 → 상세 → 2일차 추가 통과, Google 0회 |
| 4일차 E2E | 1~4일차 각각 추가, 새로고침 후 마커 4개 복원 |
| 빠른 연속 이동 | 10회 jump 후 최신 POI 레이어 유지, 라벨 DOM 겹침 0 |
| 같은 건물 | 난바 파크스·`なんばパークスミュージアム` 별도 상세 |
| Fold viewport | 673×841·841×673에서 지도·핀 유지 |
| Firefox/WebKit | `map-browser.spec.ts` 각 1/1, MapLibre 인스턴스(`maplibregl-map`) 확인 |
| Google 차단 | route abort 상태에서 저장·추가·새로고침·재로그인 통과 |
| 전체 Playwright | **48 passed, 0 skipped, 0 failed** (desktop·mobile 전체 + firefox·webkit smoke) |
| 운영 Migration | 로컬 `supabase migration up` 적용·RLS 13/13. 원격 미적용 |

실제 Galaxy Z Fold·Safari 실기기, 운영 Vercel은 미검증이다. Firefox/WebKit 검증은
지도·POI·Fold 스모크이며 전체 회귀는 Chromium desktop/mobile에서 수행했다.

## 10. 남는 한계

- OpenFreeMap 공개 인스턴스의 가용성·정책 변경, Overpass rate limit은 외부 의존성이다.
- OSM 원본의 폐업·이름·좌표 오류는 후보 선택으로 완화하지만 없애지 못한다.
- 평점·리뷰·사진은 무료 OSM 경로에 없다. Google Place ID가 있는 행에서만 명시적 조회한다.
- WebGL2가 없는 구형 브라우저는 래스터 폴백이라 벡터 POI 클릭이 불가능하다.
- `20261129210000_map_poi_lookup.sql`의 운영 적용·Vercel Preview 실도메인 검증은
  배포 승인 후 수행해야 한다. 절차는 [운영 반영 문서](../../docs/map-poi-release.md).
- 실제 Google 네이티브 POI 클릭(`IconMouseEvent.placeId`)은 이 앱의 렌더러가 아니므로
  계속 미검증이다.

## 링크

- [Google 장애와 무관한 일정·마커](google-independent-schedule.md)
- [Google Maps DB First 조회와 호출 예산](google-db-first.md)
- [지도 장소 카드·검색](../features/map-place-card-and-search.md)
- [보관함과 지도 연동](../features/vault-map.md)
- [무료 지도·장소 API 대안 검토](map-api-alternatives.md)
- [운영 Migration·롤백](../../docs/map-poi-release.md)
