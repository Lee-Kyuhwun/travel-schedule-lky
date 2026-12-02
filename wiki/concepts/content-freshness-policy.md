---
title: 여행 콘텐츠 최신성·만료 정책
type: concept
updated: 2026-12-01
sources: [src/freshness.ts, src/freshness.test.ts, src/discoveryBuild.ts, src/discoverySocial.ts, src/app/api/v1/discovery/route.ts, src/SeasonalEvents.tsx, src/ConviniScreen.tsx, src/TripHome.tsx, src/Sheet.tsx, src/PlaceDetail.tsx, src/JapanThemes.tsx, src/SnsTrend.tsx, src/discovery.test.ts, supabase/migrations/20261130120000_discovery_social_integrity.sql, supabase/migrations/20261201090000_discovery_schema_converge.sql, .github/workflows/discovery-collect.yml, scripts/derive-discovery.mjs, scripts/collect-discovery.mjs]
---

# 여행 콘텐츠 최신성·만료 정책

가이드·추천·행사·SNS 카드가 늘어나도 **오래된 정보와 잘못된 추천이 현재 정보처럼 보이지 않게** 하는 공통 규칙이다(2026-12-01). 새 테이블·Migration·관리 화면을 만들지 않고, 기존 `discovery_evidence`·`discovery_sources`·`discovery_runs`와 수집 스케줄러를 그대로 쓴다.

## 왜 URL 200 이 최신성 근거가 아닌가

출처 URL이 200을 반환해도 그 페이지의 **내용이 언제 확인된 값인지**는 알 수 없다. 리다이렉트된 안내 페이지, 시즌이 지난 이벤트 페이지, 재고가 빠진 상품 페이지도 200을 준다. 그래서 판정 기준은 응답 코드가 아니라 **사람이 마지막으로 내용을 확인한 날(`checked_at`)** 이다. 확인일이 없거나 미래 날짜면 `unverified` 로 두고 현재 정보로 쓰지 않는다.

## 날짜의 의미를 분리한다

| 값 | 컬럼·필드 | 의미 | 쓰는 곳 |
|---|---|---|---|
| 원본 출처 URL | `discovery_evidence.source_url` | 근거 원문 주소. 표시·검증 대상 | 카드 원본 링크, 큐레이션 검증 |
| 원본 게시일 | `published_at` | 글이·영상이 발행된 날 | SNS·매체 최근성, "최근 소개" 판단 |
| 마지막 확인일 | `checked_at` | 사람이 내용을 확인한 날 | 모든 만료 계산의 기준 |
| 정보 적용 기간 | `valid_from`·`valid_until` (행사·상품은 `validFrom`/`validUntil`) | 그 정보가 유효한 시작·종료일 | 행사·패스·판매 기간 |
| 다음 갱신 예정일 | `freshness` 계산값 또는 `discovery_sources.next_attempt_at` | 다음 검토·수집 예정 | `review_due` 판정 |
| 마지막 수집 성공일 | `discovery_sources.last_success_at` | 수집기가 마지막으로 성공한 시각 | 소스 상태·실패 표시 |
| 만료일 | `expires_at` 또는 정책 계산값 | 현재 정보로 쓰지 않는 날 | 피드 제외 |
| 만료·검증 상태 | `state`(`freshness.ts`) + `discovery_sources.last_status` | 현재/검토 필요/만료/예정/미확인, 수집 성공·실패 | API 필터·UI 문구 |

게시일을 확인일로, 확인일을 만료일로 재사용하지 않는다. `expires_at` 은 DB CHECK(`expires_at >= checked_at`)로 확인일보다 앞설 수 없다.

## 콘텐츠별 정책 (동일 TTL 금지)

`src/freshness.ts` 의 `FRESHNESS_POLICIES` 8종. 값은 법적 보증이 아니라 운영 검토 기준이다.

| 콘텐츠 | 검토 후 | 만료 후 | 자동 갱신 | 공식 출처만 | 근거 |
|---|---|---|---|---|---|
| 행사·축제 `event` | 14일 | 120일 | 수동 | 예 | 주최 측 일정·취소 공지. 날짜가 있으면 `validUntil` 이 우선 |
| 영업시간·폐업 `placeDetails` | 30일 | 90일 | 수동 | 예 | 공식 매장·시설 안내의 영업시간·휴무·폐업 표기 |
| 교통 운임·패스 `transport` | 30일 | 60일 | 수동 | 예 | 운임 개정·계절 운행. 패스 판매 기간 |
| SNS 트렌드 `snsTrend` | 7일 | 120일 | **자동** | 아니오 | 주간 RSS·YouTube 수집. 기존 120일 "최근 소개" 범위 |
| 미쉐린·타베로그 `award` | 30일 | 365일 | 수동 | 예 | 연 1회 발표. 연도 불일치는 `awards.ts` 가 별도 차단 |
| 쇼핑 상품·가격 `shopping` | 14일 | 45일 | 수동 | 예 | 공식 상품 페이지 가격·판매 상태. 재고는 별도 |
| 일반 가이드 `generalGuide` | 180일 | 365일 | 수동 | 아니오 | 관광지·지역 소개·편집 추천 |
| 입국·안전 `entrySafety` | 14일 | 30일 | 수동 | 예 | 외무성·JNTO·세관·영사콜센터. 제도·재난 정보 |

- 검토 주기는 항상 만료보다 짧다. 그래야 `review_due`(아직 유효하지만 갱신 검토 필요) 상태가 의미를 갖는다. 테스트가 이 순서를 강제한다.
- 공식 출처만 인정하는 정책에서 `source_kind` 가 `editorial`·`social`·`open` 이면 `unverified` 다. `award` 는 수상 근거를 공식에 준해 인정한다.
- **discovery 근거 매핑**: `local`·`korean`·`queue`·`table`·`budget` → `generalGuide`, `award` → `award`, `sns`·`trending`·`new` → `snsTrend`. `table`·`budget` 은 OSM `source_kind='open'` 에서 파생되므로 `placeDetails`(공식만)에 넣으면 오사카 251곳 등 근거가 통째로 사라진다. 장소의 공개 가격대는 상품 가격(`shopping`)과 구분한다.

## 판정 상태

| 상태 | `isCurrent` | 화면 | 의미 |
|---|---|---|---|
| `current` | true | 확인일만 | 정상 |
| `review_due` | true | `· 갱신 검토 필요` | 아직 유효하지만 검토 주기 초과. 검증 실패면 `· 갱신 실패 · 확인일 경과` |
| `expired` | false | `· 유효기간 지남` | 적용 기간 종료 또는 확인 후 만료 기간 초과 |
| `upcoming` | false | `· 적용 전` | `validFrom` 이 미래. 아직 현재 정보가 아님 |
| `unverified` | false | `· 확인일 없음` / `· 공식 출처 확인 필요` | 확인일 없음·미래, 또는 공식 출처 미확보 |

검증에 실패해도 **DB 행과 마지막 확인일은 유지**한다. 수집기가 실패하면 `discovery_sources.last_status='failed'` 와 `last_success_at` 이 남고, 화면은 마지막 정상 확인일을 그대로 보여주되 유효 기간이 지났으면 피드에서 뺀다. 실패를 이유로 데이터를 삭제하지 않는다.

## 적용 지점

- `src/discoveryBuild.ts` — `buildDiscoveryFeed` 진입에서 `isCurrentEvidence` 로 근거를 거른다. 만료 행은 DB에 남고 현재 추천 후보에서만 빠진다.
- `src/discoverySocial.ts` — `buildSnsTrendFeed` 도 같은 필터를 쓴다.
- `src/app/api/v1/discovery/route.ts` — `currentEvidence` 를 feed·SNS·Instagram·`recommendedCount` 에 함께 적용해, 만료 근거가 추천 수만 부풀리지 않게 한다.
- UI 7곳은 기존 확인일 문장 끝에 `freshnessSuffix()` 를 붙인다. 정상이면 빈 문자열이라 문장이 늘어나지 않는다: `SeasonalEvents`(행사), `PlaceDetail`(영업시간), `TripHome`(교통·긴급번호), `Sheet`(입국·준비), `ConviniScreen`(쇼핑), `JapanThemes`(일반 가이드), `SnsTrend`(SNS).

## 기존 자동 갱신 구조 점검

`.github/workflows/discovery-collect.yml` 은 SNS·매체를 주 1회, OSM 을 월 1회 수집하고 `workflow_dispatch(osm)` 수동 실행을 지원한다. `prod` secret 이 없으면 skip 한다.

| 콘텐츠 | 자동화 | 이유 |
|---|---|---|
| SNS 트렌드 | 자동 (주간 RSS·YouTube) | 공개 피드·공식 채널만 사용, 실패 시 마지막 정상 유지 |
| 장소 후보(표·가격대) | 자동 (월간 OSM) | ODbL 공개 데이터, 후보 생성만 |
| 행사·축제 | 수동 | 주최 측 공지·취소를 사람이 확인해야 함 |
| 영업시간·폐업 | 수동 | 공식 페이지 크롤링·복제 권한 없음. 전화·공지 확인 |
| 교통 운임·패스 | 수동 | 개정 공지·판매 기간을 원문으로 확인 |
| 미쉐린·타베로그 선정 | 수동 | 연 1회 발표, 약관상 대량 수집 금지 |
| 쇼핑 상품·가격 | 수동 | 재고·판매 상태는 매장·공식 페이지 확인 |
| 입국·안전 | 수동 | 제도 변경·재난 정보는 공식 발표 시 즉시 확인 |
| 일반 가이드 | 수동 | 편집 추천. 폐업·운영 변경은 장소 상세 정책으로 재확인 |

## 검증과 한계

- `src/freshness.test.ts` 10개: 정책 비균일성·검토≤만료, 확인일 없음/미래/잘못된 날짜 → `unverified`, 만료일·적용 종료, 적용 전, 검증 실패 3단계(정상/검토/만료), 공식 출처 강제, OSM `open` 근거 보존, 만료 근거의 원본 보존.
- `src/discovery.test.ts` 계약 테스트: 120일 지난 SNS 근거는 피드에서 빠지고 입력 배열(DB 행)은 그대로다.
- `npm run check` design 11/0/0·ECC 9/0/0·tsc 0·unit 266/266, `npm run build` 18 routes.
- 한계: 실제 행사·영업시간·운임 데이터를 새로 검증하지 않았다. 정책은 기존 확인일 위에서 동작하며, 확인일 자체가 오래된 콘텐츠는 이번 작업으로 갱신되지 않는다. 수동 검증 대상의 정기 점검표·알림은 만들지 않았다(관리 화면 최소화 요구). 브라우저에서 갱신 문구의 실제 노출은 확인하지 않았다.
