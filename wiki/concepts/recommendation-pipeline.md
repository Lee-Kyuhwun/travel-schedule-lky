---
title: 지속 수집·검증 맛집 추천 파이프라인
type: concept
updated: 2026-12-05
sources: [supabase/migrations/20261205100000_kansai_spot_candidates.sql, scripts/import-kansai-spots.mjs, supabase/migrations/20261130120000_discovery_social_integrity.sql, supabase/migrations/20261129120000_discovery_pipeline.sql, supabase/migrations/20261129123000_discovery_rederive.sql, src/discoveryOsm.ts, src/discoveryOsm.test.ts, src/discoveryBuild.ts, src/discovery.test.ts, src/awards.ts, src/awards.test.ts, src/app/api/v1/discovery/route.ts, src/lib/discovery.ts, src/TripDiscovery.tsx, src/TripHome.tsx, src/jaKo.ts, src/recentFoods.ts, src/placeName.tsx, scripts/collect-discovery.mjs, scripts/audit-discovery-merges.mjs, scripts/derive-discovery.mjs, scripts/curate-discovery.mjs, scripts/curateVerify.mjs, scripts/eval-discovery.mjs, scripts/report-discovery.mjs, scripts/seed-discovery.mjs, data/curation/official-guides-2026-11.json, data/curation/official-lists-2026-11.json, data/curation/sources/michelin-2026-ja.json, data/curation/verified-award-2026-11.json, data/eval/gold-set.json, .github/workflows/discovery-collect.yml, tests/e2e/trip-discovery.spec.ts, tests/e2e/discovery-pagination.spec.ts, tests/e2e/award-filters.spec.ts]
---

# 지속 수집·검증 맛집 추천 파이프라인

여행 홈의 `믿고 가는 맛집`을 정적 편집 목록에서 **OSM 후보 카탈로그 + 카테고리별 근거**로 바꾼 작업이다(2026-11-29). 화면 구조는 [여행 홈](../features/trip-home.md), 출처별 약관 판정은 [추천 장소 데이터 소스](recommendation-data-sources.md)에 이어서 적는다.

## 문제와 원인

- 기존 화면은 `src/curation.ts` 의 `SPOTS` 60곳과 `src/discoveryEvidence.ts` 의 근거 29건을 정적 `keys` 배열로 잘라 보여줬다. 오사카 탭은 현지인 3 · 한국인 2 · 줄 서는 1 · 타베로그 1 · 가성비 2 · 오사카식 7곳이었다.
- 같은 가게가 여러 섹션의 `keys` 에 들어가 미리보기에서 반복됐고, 섹션마다 후보를 1~3곳만 넣어 새 장소가 늘지 않았다.
- 수집·검증·재분류를 실행하는 경로가 없었다. 정적 seed 를 고치지 않으면 데이터가 그대로였고, 마지막 수집 시각도 없었다.
- Google Places 는 이름·주소·평점을 영구 저장할 수 없고, Hot Pepper 는 API 결과의 DB 복제를 금지한다. Tabelog·Instagram·TikTok·Naver 는 공개 대량 수집용 API/자격이 없거나 약관 제한이 있다. 이 제약을 무시하고 크롤링하면 안 되므로 **영구 저장 가능한 OSM 카탈로그와 수동 검증 근거를 분리**했다.

## 구조

```
Overpass/OSM ──→ bbox 타일 분할·순차 요청 ──→ 파싱·정규화·강한 근거 병합 ──→ discovery_places
공식 가이드/수동 큐레이션 JSON ──→ URL 상태 + 본문 문자열 확인 ──→ discovery_evidence
                                      │
DB 근거 + 장소 ──→ buildDiscoveryFeed ──→ /api/v1/discovery(커서 페이지) ──→ 여행 홈 9탭 + NOW
                                      └──→ derive: table/budget 공개 근거
```

- `discovery_places`: `place_key`(도시:provider-id), 이름(한국어·일본어), 좌표, 지역, 음식 종류, 가격대, 출처·라이선스, 활성 여부.
- `discovery_evidence`: 장소·카테고리·출처 URL·발행처·출처 종류·발행일·확인일·짧은 claim. `2026-11-30` 후속 Migration부터 `(place_key, category, canonical_url)` UNIQUE와 `(place_key, category, platform, external_id)` partial UNIQUE를 쓴다. 같은 게시물이 여러 장소·카테고리를 소개하는 것은 허용한다. **근거 행이 없는 장소는 추천하지 않는다.**
- `discovery_runs`: 수집·재계산·큐레이션 실행 로그. 실패해도 기존 장소·근거는 남기므로 API 는 마지막 정상 데이터를 계속 읽는다.
- RLS: 로그인 사용자는 활성 장소·근거를 읽기만 한다. 쓰기는 `service_role` 을 쓰는 스크립트만 한다. `curated_spot_keys` 화이트리스트는 기존 저장 경로를 그대로 쓴다.

## 수집과 운영

| 스크립트 | 역할 | 실행 |
|---|---|---|
| `seed-discovery.mjs` | 정적 60곳·54근거를 DB seed 로 이관, 기존 key 화이트리스트 유지 | `npm run discovery:seed` |
| `collect-discovery.mjs` | 도시 bbox 를 0.04° 타일로 분할해 **순차** 요청, 지수 백오프+지터·`Retry-After`·공식 공개 대체 인스턴스, 체크포인트 재개, 성공 타일만 upsert(기존 데이터 보존), 부분 실패는 `partial` run | `DISCOVERY_CITY=osaka npm run discovery:collect`, 재개 `DISCOVERY_RESUME=1` |
| `derive-discovery.mjs` | DB 만 읽어 table/budget 공개 근거 재계산, `canonicalCuisine` 적용, RPC 로 원자 교체 | `npm run discovery:derive` |
| `curate-discovery.mjs` | 수동 JSON 검증, URL 상태 + **본문 문자열** 확인, `--apply`, `evidenceOnly` 로 기존 장소의 근거만 추가 | `npm run discovery:curate -- --file <json> --apply` |
| `audit-discovery-merges.mjs` | 저장된 Overpass payload/타일을 같은 병합 규칙으로 읽어 모든 병합·미병합 결정과 suspect 비율을 JSON 보고서로 저장(DB 쓰기 없음) | `node --experimental-strip-types scripts/audit-discovery-merges.mjs --city osaka --payload <file>` |
| `eval-discovery.mjs` | 골드셋(tune/holdout 분리) + DB 로 분류·랭킹·다양성·근거 확인률·어블레이션 측정 | `node --experimental-strip-types scripts/eval-discovery.mjs` |
| `report-discovery.mjs` | evidence-first 조회로 1,000행 상한을 피하고 도시·카테고리·중복·최신성·빌드 시간·payload 측정 | `npm run discovery:report` |

- Overpass 쿼리는 `amenity=restaurant|fast_food|cafe` 를 읽는다. 2026-11-29 1회 실행에서 후보 15,000 → 이름·좌표 14,532 → 80m 중복 99 병합 → 14,433 저장. 이후 seed·공식 목록 672곳·나라 OSM 79곳·GLT 한국어 22곳을 포함한 현재 활성 카탈로그는 **16,350곳**이다.
- **타일 분할**: `splitCityBbox`/`splitBbox` 가 bbox 를 기본 0.04° 로 남→북·서→동 결정적으로 자른다(경계만 맞닿고 겹침 없음). `overpassQuery` 는 호환 래퍼로 유지하고, 수집기는 타일을 **순차** 요청해 공개 서버에 동시 부하를 주지 않는다. 429/502/503/504·네트워크 오류만 `decideOverpassRetry` 로 재시도하고 400계열은 즉시 중단한다. `Retry-After`(초·HTTP-date)를 우선하고 인터벌에는 지터를 섞는다.
- **체크포인트·부분 실패**: `data/checkpoints/discovery-<city>.json` 에 타일별 상태·endpoint·HTTP 상태·시도 횟수·element 수를 기록한다. `DISCOVERY_RESUME=1` 이면 성공 타일 payload 를 재사용하고 실패/미완료 타일만 다시 요청한다. 성공 타일이 하나도 없으면 저장하지 않고 기존 장소·근거를 그대로 둔다. 일부 실패면 성공 타일만 upsert 하고 run 을 `partial` 로 기록한다(`.gitignore` 로 실행 산출물 제외).
- **병합 강화**: `normalizeOsmNameWithBranch` 는 지점 접미사를 유지해 비교한다. `decideOsmMerge` 는 같은 OSM 객체, 또는 **같은 이름(지점 포함) + 25m 이내 + 같은 주소/웹사이트/전화**일 때만 병합한다. 주소·연락처 신호가 아예 없고 10m 이내인 동일명은 node/way 중복 표현으로 본다. 지점명·주소·전화·웹사이트·브랜드가 충돌하면 25m 안이어도 병합하지 않는다. `stats.skippedMergeReasons` 에 미병합 사유를 남긴다. `openingHours` 는 OSM `opening_hours` 태그 원문만 보존하고, `closed` 는 `disused:*`·`was:*`·`end_date` 등 명시 폐업 태그만 인정한다. 평점·대기·영업시간을 추정해 만들지 않는다.
- 이름은 공백·전각·괄호·지점 표기를 정규화한다. 음식 종류는 OSM `cuisine` 을 한글 표준 라벨로 바꾸고, 도시별 향토 음식은 별도 규칙으로 table 후보에 넣는다.
- **큐레이션 본문 검증**: 근거 JSON 의 각 evidence 는 `placeName` 과 `mustContain`(2자 이상 문자열 1~3개)을 필수로 갖는다. `scripts/curateVerify.mjs` 가 HTML 스크립트·스타일을 제거한 본문에서 두 문자열을 모두 찾아야 통과한다. HTTP 200 또는 401/403 응답만으로는 근거를 인정하지 않는다. `pageText`/`matchesEvidenceContent` 는 `scripts/curateVerify.test.mjs` 로 테스트한다.
- `.github/workflows/discovery-collect.yml` 이 SNS·매체 근거는 주 1회, OSM 카탈로그는 월 1회(또는 수동)로 나눠 실행한다(운영 기록은 [수집 워크플로 운영](discovery-collect-operations.md)). 파생 근거는 `npm run discovery:derive` 로 따로 실행한다. Supabase secret 이 없으면 skip 하므로 fork/PR 에서 실패하지 않는다. 여행 홈 진입 시 Overpass·Google·Hot Pepper 를 호출하지 않는다.
- 공식 가이드에서 확인한 소수 근거는 `data/curation/official-guides-2026-11.json` 처럼 `evidenceOnly` 로 넣는다. 2026-11-29 에는 오사카 관광국 페이지의 `くれおーる`(local·queue)와 교토시 비건 가이드의 `Mumokuteki`·`Vegan Izakaya Masaka`(local)를 URL 확인 후 추가했다. 이 파일은 예시이자 수동 큐레이션 입력이며 런타임 데이터가 아니다.

## 출처별 제약과 선택

| 출처 | 확인한 조건 | 이 시스템의 사용 |
|---|---|---|
| OpenStreetMap / Overpass | 공개 인스턴스, ODbL 1.0, SLA 없음. 2026-11-29 오사카 10k bbox 는 HTTP 502 반복 | **채택** — 영구 카탈로그·좌표·음식 종류. 화면에 `© OpenStreetMap contributors · ODbL 1.0` 표시 |
| 일본 지역 공식 관광국 | 페이지마다 이용 조건이 다르고 API 가 없음 | **수동 근거** — 가게 이름·URL·확인일만 기록, 원문 복제 없음 |
| Google Places | 이름·주소·평점·사진의 영구 저장 제한, Place ID 만 저장 허용 | 기존 `curated_place_ids` 의 place_id 캐시만 사용. 수집 단계에서 호출하지 않음 |
| Hot Pepper Gourmet | 무료 키, 쿼터 비공개, 캐시 24시간 이내, DB 복제 금지, 화면 크레딧 | 기존 실시간 탭의 5분 메모리 캐시만 유지. 카탈로그에 저장하지 않음 |
| Tabelog / Award | 공개 맛집 API 없음, 대량 수집 약관 제한 | **수동 선정 명단만** 근거로 기록. 점수·순위를 추정하지 않음 |
| Instagram / TikTok / YouTube / Naver | oEmbed 는 표시용, TikTok Display 는 계정 권한, Research 는 자격, YouTube 통계는 30일 갱신, Naver 는 제목·링크·게시일만 | **대량 자동 수집하지 않음.** 공개 원본 링크와 확인 가능한 메타데이터만 수동 근거로 사용 |
| 트리플 | 2026-11 서비스 종료·NOL 통합 | UI 정보 구조 참고만. 데이터·문구·사진을 복제하지 않음 |

- Google 리뷰 수가 많다는 이유로 `SNS 인기` 로 분류하지 않는다. 관광국 페이지에 소개됐다는 이유만으로 `현지인 추천` 으로 올리지 않는다. 각 카테고리는 그 카테고리의 근거 종류를 따로 요구한다.
- 2026-11-29 후속 작업에서 `sns`·`trending`·`new` 를 **메인 DB 피드로 이동**했다. NOW 챕터도 정적 큐레이션 대신 DB 근거를 우선 쓰고, DB 가 없을 때만 이전 정적 목록으로 폴백한다. `buildSnsTrendFeed` 의 요구 콘텐츠 파생은 별도 경로로 유지한다.
- `sns`: 최근 120일 원본 링크·플랫폼이 확인된 행만. 관광지·쇼핑도 포함한다(음식만이 아니다).
- `trending`: SNS 근거에서 **파생**한다. 최근 120일 **서로 다른 발행처 2곳 이상**이거나 30일 이내 확인된 반응(좋아요·조회수 등 실측값)이 있을 때만 포함하고, `basis` 를 `인기 근거 확인` 으로 표시한다. 단순 소개 1건은 인기 근거가 아니다.
- `new`: `opened_at` 이 DB에 확인돼 있고 평가일 기준 개장 후 180일 이내인 장소만. 미래 날짜와 개장일이 없는 `category=new` 근거는 표시하지 않는다. 2026-12-05 간사이 핫플레이스 DB 전환에서 정적 화면의 180일 기준에 맞추고, 이전 날짜 차이 계산이 미래 날짜를 0으로 다루던 오류를 막았다. `sns`도 게시 후 120일 이내의 날짜가 있는 행만 후보에 넣는다.
- 수집·점수·한계는 [SNS 트렌드 장소 발견·갱신](sns-trend-discovery.md).

## 카테고리 기준

| 카테고리 | 통과 근거 | 하지 않는 것 |
|---|---|---|
| 현지인 추천 `local` | 일본 현지 매체·지역 관광 가이드의 소개 | 관광객용 목록에 있다는 사실만으로 판정 |
| 한국인 여행객 `korean` | 한국어 여행 매체·블로그의 소개 | 방문객 비율·인기 순위 추정 |
| 줄 서는 맛집 `queue` | 관광 가이드·매장이 대기를 명시 | 리뷰 수·평점만으로 대기 추정 |
| 타베로그 선정 `award` | 공개 선정 명단의 연도·부문 | 점수·순위를 원문 없이 계산 |
| 가성비 `budget` | 공식 메뉴 가격·공개 가격대 | 지역 평균을 임의 추정 |
| 오사카식 한 끼 `table` | OSM 음식 종류·도시 향토 음식 | “현지인 추천”과 같은 근거로 취급 |
| SNS 인기·요즘 뜨는·신상 | 최근 독립 게시물·공개 반응·오픈일 | Google 리뷰 수를 SNS 반응으로 대체 |

- `table` 의 `basis` 는 `공개 데이터` 이고, 다른 탭은 `근거 확인` 이다. OSM 태그는 “그 도시에서 그 음식을 먹을 수 있다”는 뜻이지 “맛있다”는 검증이 아니다.
- 카테고리 문구와 기준은 `DISCOVERY_CATEGORIES` 한 곳에 모아 API·화면·리포트가 같은 문장을 쓴다.

## 정렬과 다양성

- 카테고리 후보는 **사전식 비교**로 정렬한다: 독립 발행처 수 내림차순 → 출처 종류(`official` > `award` > `editorial` > `social` > `open`) → 최신 발행·확인일 → 근거 행 수 → `place_key`. 임의 가중치 합산이나 리뷰 수 기반 인기도를 쓰지 않는다.
- 메인 미리보기는 MMR(Maximal Marginal Relevance) λ=0.6. 관련도는 정렬 순위, 유사도는 같은 `area` 0.6 + 같은 `tag` 0.4. 카테고리마다 3개를 고르고, 앞 카테고리에서 쓴 key 는 `used` 로 피한다.
- 한 장소가 여러 카테고리에 맞으면 대표 카테고리를 하나 정한다: `award` 6 > `local` 5 > `korean` 4 > `queue` 3 > `budget` 2 > `table` 1. 대표가 없는 카테고리는 자기 후보에서 다시 고른다.
- **커서 페이지네이션**(300 상한 대체): 정렬 튜플 `[발행처 수, 출처 종류, 최신성 일수, 근거 수, place_key]` 를 base64 로 담은 커서를 쓴다. 오프셋은 데이터가 추가·삭제되면 중복·누락이 생겨 쓰지 않는다. `/api/v1/discovery?city=osaka` 는 섹션마다 기본 12곳(table 40곳)만 담고 `nextCursor` 를 돌려준다. `?category=table&cursor=...&limit=20` 은 해당 섹션만 응답한다. 커서의 정렬 튜플보다 뒤에 있는 첫 후보부터 시작하므로, 커서 행이 삭제되거나 앞쪽에 새 후보가 추가되어도 중복 없이 이어진다.
- `loadDiscoveryPage`/`appendDiscoveryPage` 가 다음 페이지를 기존 피드에 붙이고, `CurationTabs` 의 “검증된 다음 20곳 불러오기”가 이어서 요청한다. 마지막 페이지에서는 버튼이 사라진다.
- 전체보기는 MMR 로 섞지 않고 정렬 순서를 그대로 보여준다. 미리보기는 **다른 카테고리에서 이미 쓴 key 를 제외**해 중복 노출을 줄였다(기존에는 후보가 부족하면 자기 카테고리 항목을 다시 썼다).
- 기존 `trendSignals`·베이지안 평점은 별도 경로다. 이 큐레이션 점수는 평점·리뷰 수를 더하지 않는다.

## 현재 데이터와 성과

2026-11-29 13:47 UTC 로컬 Supabase, `npm run discovery:report` 기준. `추천 장소` 는 food/cafe/dessert 이면서 근거가 있는 고유 장소, `근거 행` 은 evidence 행 수다.

| 도시 | 활성 카탈로그 | 근거 행 | 추천 장소 | local | korean | queue | award | budget | table | sns | trending | new |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 오사카 | 10,896 | 812 | 536 | 31 | 23 | 3 | 246 | 251 | 234 | 7 | 6 | 2 |
| 교토 | 4,594 | 674 | 401 | 41 | 10 | 1 | 255 | 256 | 99 | 3 | 1 | 1 |
| 나라 | 860 | 245 | 133 | 87 | 1 | 3 | 38 | 88 | 9 | 4 | 2 | 0 |
| **합계** | **16,350** | **1,731** | **1,070** | 159 | 34 | 7 | 539 | 595 | 342 | 14 | 9 | 3 |

- **도시 총량 목표는 달성했다.** 오사카 536≥300, 교토 401≥200, 나라 133≥100. 2026-11-29 공식 목록 4종(미쉐린·나라현·교토시·오사카시)에서 672장소·1,264근거를, GOOD LUCK TRIP 한국어 32선에서 31근거를 로컬 DB에 반영한 결과다.
- **주요 카테고리 20+는 부분 달성**이다. 오사카는 local 31·korean 23·award 246·budget 251·table 234가 20곳을 넘었고 queue는 3곳이다. 교토는 local 41·award 255·budget 256이 20곳을 넘고 table 99, korean 10, queue 1이다. 나라는 local 87·award 38·budget 88이 20곳을 넘고 table 9, korean 1, queue 3이다. `sns`·`trending`·`new`는 도시별 0~7곳으로 목표에 못 미친다.
- 미리보기 중복률은 세 도시 모두 **0**이다(메인 `previewDuplicateRate` 0). SNS 전용 미리보기는 오사카 0.5455·교토 0.6364·나라 0.5484로 중복이 남아 있다(같은 장소가 여러 SNS 주제에 속함).
- 근거 고유 key는 오사카 541·교토 404·나라 139지만, 음식점이 아닌 관광지(호젠지 등)를 제외한 탭 대상은 536/401/133이다. 표의 `추천 장소`는 후자이고, 화면 attribution의 `근거 확인 N곳`은 전자다.
- 같은 조건의 순수 빌드 시간은 오사카 11.92ms, 교토 2.31ms, 나라 1.00ms(limit 300). 초기 커서 페이지(기본 12·table 40) payload는 **99,729 / 77,641 / 55,066 bytes**이고, 같은 도시 limit 300 전체는 **639,995 / 533,026 / 201,498 bytes**다. 오사카 **84.4%**, 교토 85.4%, 나라 72.7% 감소했다. 로컬 Node 측정이며 프로덕션 절대값이 아니다.
- 수집 후보 10,896곳 중 근거가 있는 541곳(오사카 기준)만 탭에 넣는다. OSM 일반 음식점을 검증된 맛집으로 세지 않았다.

## API·화면 연결

- `/api/v1/discovery?city=osaka` 는 로그인 확인 → 도시별 근거 inner join → 근거 key 의 장소 조회 → `buildDiscoveryFeed`(커서 페이지) → place_id 보강 순서다. 외부 API 0회, DB 조회 4~6회, `Cache-Control: private, max-age=60`. `?category=` 가 있으면 place_id 보강 후 해당 섹션만 `{ category, total, items, nextCursor }` 로 응답한다.
- `recommendedCount` 는 페이지 크기와 무관하게 근거가 있는 활성 장소 전체 수로 계산한다(페이지네이션 후에도 화면의 “근거 확인 N곳”이 유지된다).
- `src/lib/discovery.ts` 의 `loadDiscovery` 는 도시별 5분 메모리 캐시를 쓰고, 실패하면 `null` 을 돌려준다. `TripHome` 은 `null` 이면 기존 정적 `SPOTS`/`DISCOVERY_EVIDENCE` 로 폴백하므로 API 장애가 빈 화면이 되지 않는다.
- `toSpot` 은 API 항목을 기존 카드·상세·저장·일정 추가가 쓰는 `Spot` 으로 바꾸고, `evidence.sources` 에 출처·확인일·claim 을 붙인다. 검색도 `discoverySpots` 를 합쳐 수집 장소를 포함한다.
- `CurationTabs` 는 9탭의 live 항목이 있으면 DB 항목, 없으면 정적 항목을 쓴다. `전체보기 n` → 10개씩 `더 보기`, 커서가 남으면 “검증된 다음 20곳 불러오기”, 마지막 페이지면 “검증 N곳 중 M곳 표시”. attribution 은 OSM 라이선스와 카탈로그·근거 수를 표시한다.
- `PINLOG 추천 맛집` 은 2026-11-29 이전에는 정적 `spotsOf` 11곳이었다. 지금은 `recommendedFood` 가 `discoverySpots` 의 food 후보를 정적 후보와 합치고 `isFoodVenue` 로 파티·대관을 뺀 뒤 `dailyDiverseOrder` 로 날짜 기반 다양성 정렬한다. 오사카 근거 보유 추천은 536곳, 첫 페이지 20곳이다. 6탭 live 와 같은 API 결과를 쓰지만 별도 목록이다.
- 수집 이름이 일본어인 경우 `SpotRow`/`DiscoveryCard`/`SpotEvidence` 가 `useKoName(..., { persist: true })` 로 OSM 이름만 `translation_cache` 에 저장한다. Google/Hot Pepper 원문은 DB 에 쓰지 않는다. 원문은 `pd-native` 로 남고 `일본어 복사` 버튼을 제공한다.

## 선정 탭과 이용 제한 (2026-11-29)

- **1곳만 보이던 원인**: 운영 DB에 공식 목록 데이터가 없고, API 실패 시 `TripHome`이 정적 `SPOTS`로 폴백해 `osaka:fukutaro`만 남았다. 로컬 DB의 미쉐린 536건은 정상이었고, award 후보 계산도 246곳을 만들 수 있었다. 즉 화면 필터의 문제가 아니라 **데이터 적재 위치와 폴백**의 문제였다.
- **해석을 한 곳에**: `src/awards.ts`가 `discovery_evidence`의 `claim`·`source_label`·URL에서 미쉐린 빕/스타/셀렉티드와 타베로그 백명점/Tabelog Award를 구분한다. `kind === 'award'`인 근거만 읽고, 등급 표기가 없는 미쉐린 언급은 셀렉티드로 추정하지 않는다. 화면 필터·카드 문구·정렬이 같은 파서를 쓴다.
- **전체 개수 먼저**: `buildDiscoveryFeed`가 award 후보 전체를 만든 뒤 `awardFacets.counts`(전체·빕·스타·백명점·Tabelog Award)와 가격대·음식 종류·지역 목록을 계산한다. 그다음 `award`, `price`, `tag`, `area` 쿼리를 적용해 페이지를 자른다. 첫 응답이 3장이어도 화면은 59·78 같은 전체 수를 보여 줄 수 있다.
- **가격 연결**: 선정 근거(`category=award`)와 가격대 근거(`category=budget`)가 별도 행이므로, 같은 장소의 `budget` claim에서 `¥`~`¥¥¥¥`를 읽어 `AwardInfo.price`에 붙인다. 카드 표시와 가격대 필터가 같은 값을 쓴다. 오사카 전체 246곳은 `¥` 21·`¥¥` 51·`¥¥¥` 142·`¥¥¥¥` 32다.
- **미쉐린**: `data/curation/official-lists-2026-11.json` 536건(오사카 245·교토 253·나라 38). 오사카 빕 59·스타 78·셀렉티드 108, 교토 46·94·113, 나라 1·12·25. 2026 가이드의 공식 선정 문장과 원문 URL만 쓴다.
- **타베로그**: 공식 약관 제6·8·9조가 정보의 복제·저장·전송을 제한하므로 100곳을 새로 수집하지 않는다. 기존 검증 3건(2025 라멘 WEST 교토 第一旭, 2026 찻집 교토 フランソア, 2025 오코노미야키 오사카 福太郎)만 유지한다. Tabelog Award는 저장 행이 없고 공식 목록 링크로 보완한다. 평점이 높다는 이유로 백명점으로 분류하지 않는다.
- **최신 연도**: 확인된 값만 `AWARD_CURRENT_YEARS`에 둔다. 미쉐린 2026, Tabelog Award 2026, 백명점 라멘 2025·오코노미야키 2025·찻집 2026이다. 목록에 없는 음식 종류는 `unconfirmed`로 두어 현재 선정으로 표시하지 않는다.
- **API·UI**: `/api/v1/discovery?city=osaka&category=award&award=michelin_bib&price=¥&tag=스시&area=키타&limit=20` 처럼 조합한다. 응답의 `awardFacets`는 첫 페이지에도 전체 facet을 담는다. `TripDiscovery`는 칩·select 변경 시 서버를 다시 읽고, `전체보기`는 10개씩, `검증된 다음 20곳 불러오기`는 커서로 이어 받는다.
- **Google 0회**: 선정 카드는 DB 좌표를 쓰고, Place ID가 없어도 `openSpot`이 `pinlog-...` 폴백 ID를 만들어 상세·저장·일정 추가를 연다. 새 Google 호출은 사용자가 상세에서 명시적으로 요청할 때만 발생한다.
- **검증**: `npm test` 198/198(awards 5·discovery 12 포함), E2E `award-filters.spec.ts` desktop/mobile 2/2, 전체 E2E 2차 30 passed/4 skipped. 전체 `¥¥¥¥` 32, 59 전체보기 10→20→다음 20곳 40, `¥` 20, `스시` 3, `키타` 31, Tabelog Award 빈 상태와 공식 링크, quota 상태 상세·저장·일정 추가·지도 이동을 확인했다. 1차 전체 실행의 기존 `google-offline` 모바일 1건은 단독·재실행에서 통과한 일시 실패였다.
- **한계**: 운영 Supabase·원격 마이그레이션·배포는 하지 않았다. Tabelog 100곳 목표는 권한 부족으로 미달이다. Tabelog Award·로고·선정 이미지·사진은 권한 확인 전 쓰지 않는다. 실제 Fold·Safari는 미검증이다.

## 검증

- **추천 파이프라인 단위 테스트**: `node --test --experimental-strip-types src/discovery.test.ts src/discoveryOsm.test.ts scripts/curateVerify.test.mjs` → **22/22 통과**(타일 경계·결정성, Retry-After·지터·400 비재시도, 지점명 병합 거부, 주소/연락처 충돌, 폐업·영업시간 태그, 커서 중복·누락 없음, SNS/신상/인기 엄격 판정, 본문 문자열 검증).
- **E2E**: `E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test tests/e2e/trip-discovery.spec.ts` desktop/mobile 2/2, `tests/e2e/discovery-pagination.spec.ts` desktop/mobile 2/2 통과(로그인 세션에서 커서를 끝까지 따라가 중복 0·전체 수 일치 확인). 데이터 반영 후에도 4/4 재확인.
- **뷰포트 실측**(Chromium 헤드리스, 로그인 세션): 320/390/673/841/1024/1280/1440/2560 × 오사카·교토·나라 **24조합 전부** `documentElement.scrollWidth == clientWidth`(가로 넘침 0), 카드 5~16개 렌더. 673px 는 폴더블 내부 화면 폭에 해당하지만 **에뮬레이션**이며 실제 Galaxy Z Fold 기기는 미검증.
- **오프라인 평가**: `node --experimental-strip-types scripts/eval-discovery.mjs` → 골드 61행(tune 30/holdout 31, place_key 분리), evidence 1,731행·active 16,350행. tune micro P=0.6136 R=0.9000 F1=0.7297, holdout micro P=0.5897 R=0.7419 F1=0.6571, 장소 매칭 61/61. macro NDCG@10은 tune 0.3501·holdout 0.1474, 어블레이션은 lexical 0.3539 vs source_weighted 0.3234(tune). 오병합 unverified estimate 0/20, 메인 미리보기 중복 0. 전문은 [평가 리포트](../artifacts/recommendation-eval/report.md).
- **Overpass 실제 수집**: 나라 6타일 중 2타일 성공(성공 타일 element 84개, 저장 79곳)·4타일 실패(504/502), run `partial`, 기존 데이터 보존. `HTTP 504 -> retry in 2438ms`와 체크포인트 `data/checkpoints/discovery-nara.json`을 확인했다. 실패 타일은 `DISCOVERY_RESUME=1`로 성공 타일을 재요청하지 않고 다시 시도하는 경로를 실제 실행했지만, 공개 인스턴스가 같은 날 모두 성공한 전체 수집률은 확인하지 못했다.
- `npm run check`: **통과**(design:check 8 passed/1 warning, `tsc --noEmit` 0, `npm test` **175/175**). `npm run build` 도 **통과**(Next.js 16.4.6, 14 routes, `/api/v1/discovery` 동적 라우트 포함). `npm run wiki:check`도 통과했다. 최종 재실행에서 실패한 검사는 없다.
- 실제 로컬 Supabase·Next dev(`127.0.0.1:3010`)에서 테스트 계정으로 여행을 만들고 Chromium 390×844를 확인했다.
  - 6탭 `31 / 23 / 3 / 246 / 251 / 234`, attribution `수집 후보 10,896곳 · 근거 확인 541곳`.
  - `한국인 여행객` 탭: `전체보기 23`, 카드 3장(GOOD LUCK TRIP 소개), 콘솔 오류 0. 2026-11-29 재검증.
  - table 전체보기 첫 페이지 10개 → `더 보기` 반복 → **234개 전부**, “상위 120곳” 잔여 문구 0(같은 날 이전 실행).
  - 가로 넘침 0, 페이지 오류·콘솔 오류 0, `/api/v1/discovery` 200, API `tableItems: 234`.
  - 비로그인 API 요청은 proxy 가 `/login` 으로 307 redirect.
  - `E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test tests/e2e/trip-discovery.spec.ts tests/e2e/discovery-pagination.spec.ts` desktop/mobile **4/4** 통과.
- 수집·큐레이션은 실제 DB 에 적용했다. `discovery:curate` dry-run 에서 URL 2개 확인 → `--apply` 로 근거 4건 저장 → 리포트에 local/queue 증가 반영. 테스트 계정·여행은 삭제했다.
- 미검증: 교토·나라 화면 전체, Hot Pepper 탭 자체, 원격 Supabase 마이그레이션·배포, 실제 Galaxy Z Fold(에뮬레이션 아님), 536곳 전체 이름 번역 완료율, 나라 6타일 전체 성공률(4타일 504/502).

## 한계와 후속

- **낮은 카테고리**: queue는 3/1/3, korean은 23/10/1, sns 7/3/4, trending 6/1/2, new 2/1/0이다. local·award·budget·table은 공식 목록으로 20곳을 넘겼지만, queue·SNS·신상은 공개·허용 출처가 적다. 공식 관광청·현지 매체의 수동 큐레이션을 늘리는 것이 다음 단계다. SNS 대량 수집으로 숫자를 채우지 않는다.
- **OSM 품질**: 체인점·`cuisine` 누락이 섞일 수 있다. 폐업·영업시간은 OSM 명시 태그만 보존하고, 대기·맛 평가는 만들지 않는다. `table` 은 후보 목록이지 품질 순위가 아니다.
- **가격**: `budget`은 공개 가격대·공식 메뉴 가격 근거가 있는 오사카 251·교토 256·나라 88곳이지만, 원문 메뉴 가격을 전수 확인한 것은 아니다. 크롤링으로 가격을 긁지 않는다.
- **신상 데이터**: DB 에 `opened_at` 이 확인된 곳만 `new`에 넣어 오사카 2·교토 1·나라 0곳이다. claim만 있고 오픈일이 없는 7곳은 날짜를 추정해 올리지 않는다.
- **평가 한계**: 골드 라벨은 DB 근거 행 전사이지 원문 라이브 재확인이 아니다. 오병합 0건은 병합 이력이 없어 `unverified estimate` 다. 검증률은 메타데이터 검사이며 링크 생존·claim 사실 여부는 재확인하지 않았다. `trending` 은 골드 support 0이라 P/R/F1 `unavailable`.
- **수집 안정성**: 타일 분할·백오프·`Retry-After`·대체 인스턴스·체크포인트를 구현했고, 나라 6타일 중 2타일 성공·4타일 504/502로 `partial`을 실제 기록했다. 성공 타일을 재사용하는 재개 경로도 실행했지만, 하루 안에 6타일 전부 성공한 비율은 확인하지 못했다. 유료/전용 인스턴스는 승인 전에 도입하지 않는다.
- **로컬만 적용**: 새 마이그레이션은 로컬 DB 에만 적용됐다. 원격 Supabase migration·배포·커밋은 하지 않았다.

## SNS 트렌드 단계 (2026-11-29)

- 같은 `discovery_places`·`discovery_evidence`를 쓰되 `buildDiscoveryFeed` 6탭과 분리한 `buildSnsTrendFeed`를 둔다. `src/discoverySocial.ts`가 RSS/Atom 파싱, 플랫폼·원본 URL 검증, 제목 기반 장소 매칭, 120일 창, 가중 점수, MMR, 8개 요구 콘텐츠 파생을 맡는다.
- 수집은 `scripts/collect-social.mjs`가 공식 YouTube RSS 3개와 Lmaga.jp RSS에서 65건을 읽고, 수동 원본은 `scripts/curate-discovery.mjs`가 URL을 확인한다. 사용자 조회 시 외부 SNS 호출은 0회다.
- 2026-11-29 로컬 결과: SNS 13곳/33행/27발행처, 오사카 7·교토 2·나라 4곳. 신규 카페 `osaka:rikuro-fika` 1곳. 전체 활성 카탈로그는 공식 목록·나라 OSM·GLT를 더해 16,350곳.
- API는 `/api/v1/discovery`의 `sns`·`snsSources`로 내려가고, SNS 카드에도 `placeId`가 붙는다. 저장·일정 추가는 기존 경로와 `pinlog-...` 폴백을 쓴다.
- 상세 설계·출처별 제한·검증은 [SNS 트렌드 장소 발견·갱신](sns-trend-discovery.md), 화면 위치는 [여행 홈](../features/trip-home.md)에 있다.

## SNS 무결성 후속 (2026-11-30)

- `20261130120000_discovery_social_integrity.sql`이 URL 추적 파라미터 제거·호스트 기반 플랫폼 판별·`content_key`·광고 3상태·engagement 타입/날짜 검증·`expires_at`·출처 통계/backoff/RPC·컬럼 권한을 추가했다. 기존 1,732 evidence는 보존했고 반복 적용도 확인했다.
- 같은 게시물이 여러 장소를 소개할 수 있으므로 전체 `(platform, external_id)` UNIQUE는 쓰지 않는다. 장소·카테고리를 포함한 복합 UNIQUE만 적용해 다른 장소의 같은 원본 링크는 허용하고, 동일 장소·카테고리의 추적 파라미터 변형만 차단한다.
- `discovery_sources`는 authenticated에게 안전한 상태 컬럼만 주고 `last_error`를 숨긴다. `discovery_runs`의 `errors`·`stats`도 숨기고, 출처 갱신 RPC는 service_role만 실행한다. RLS 14/14로 확인했다.
- 실제 수집 결과·API 지연·커버리지·7/30/90일 UI 필터·미달 목표는 [SNS 트렌드 장소 발견·갱신](sns-trend-discovery.md#2026-11-30-무결성-보강실수집화면-검증)에 기록했다. 현재 추천은 근거가 있는 장소만 내려가며, engagement 0건인 상태에서 인기 점수를 만들지 않는다.
