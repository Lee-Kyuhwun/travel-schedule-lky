---
title: SNS 트렌드 장소 발견·갱신
type: concept
updated: 2026-11-30
sources: [src/discoverySocial.ts, src/discoverySocial.test.ts, src/discoveryOsm.ts, src/SnsTrend.tsx, src/TripHome.tsx, src/app/api/v1/discovery/route.ts, src/lib/discovery.ts, src/discoveryPhotos.ts, src/styles.css, scripts/collect-social.mjs, scripts/collect-spots.mjs, scripts/curate-discovery.mjs, data/curation/sns-2026-11.json, data/social/sources.json, supabase/migrations/20261129150000_discovery_social.sql, supabase/migrations/20261129160000_discovery_sns_wiki.sql, supabase/migrations/20261130120000_discovery_social_integrity.sql, tests/e2e/sns-trend.spec.ts, .github/workflows/discovery-collect.yml, package.json]
---

# SNS 트렌드 장소 발견·갱신

여행 홈 상단의 `지금 SNS에서 뜨는 곳`을 정적 목록이 아니라 **수집한 원본 링크·게시일·출처가 있는 장소**로 채우는 작업이다(2026-11-29). 평점 기반 `믿고 가는 맛집`과 분리하고, SNS 인기를 확인하지 못한 장소는 `최근 SNS에서 소개된 장소`로 표기한다. 화면 위치·구성은 [여행 홈](../features/trip-home.md), 기존 맛집 파이프라인은 [지속 수집·검증 파이프라인](recommendation-pipeline.md), 출처별 약관 조사는 [추천 장소 데이터 소스](recommendation-data-sources.md)에 이어진다.

## 데이터 흐름

```
RSS/Atom 수집(서버 스크립트)
  → 제목·링크·게시일 파싱
  → 카탈로그 장소명과 제목 매칭
  → 외부 ID·정규화 URL·재게시 제목 중복 제거
  → 원본 URL/플랫폼·게시일·광고 표시 검증
  → discovery_evidence 저장
  → API가 120일 창·점수·주제·MMR 계산
  → 여행 홈 4:5 카드 가로 스크롤
```

- 수집은 `scripts/collect-social.mjs`가 맡고, 사용자 요청 시점에는 외부 SNS API를 호출하지 않는다. 여행 홈은 `/api/v1/discovery`를 도시별로 5분 캐시한다(`src/lib/discovery.ts`).
- `discovery_places`(장소)와 `discovery_evidence`(근거)를 재사용한다. 새 SNS 전용 테이블을 만들지 않았다. `20261129150000_discovery_social.sql`이 `opened_at`·`wiki`·`platform`·`external_id`·`engagement`·`ad_disclosure`·`excerpt`와 `discovery_sources`를 추가했다.
- `discovery_sources`에는 소스별 마지막 성공·오류·읽은 항목 수를 남긴다. 수집 실패 시 기존 evidence를 지우지 않으므로 마지막 정상 목록이 유지된다.

## 출처와 이용 제한

| 출처 | 이번에 쓴 방식 | 저장·표시 | 제한 |
|---|---|---|---|
| YouTube | 공식 채널 RSS(Atom) + 개별 영상의 공개 watch 페이지 메타데이터 | 영상 URL·채널명·게시일·제목만. 조회수·좋아요는 저장하지 않음 | Data API 키 없음. RSS는 최근 15개 안팎만 준다. 전체 검색·통계 API는 사용하지 않음 |
| 일본 현지 매체 | Lmaga.jp RSS | 기사 URL·발행처·게시일·제목 | 피드에 관서 전역 기사가 섞여 도시 추론이 필요 |
| 지역 관광국 | OSAKA INFO·Kyoto DMO·We are OSAKA 공식 YouTube RSS | 위와 같음 | 관광국이 올린 영상만. SNS 전체 언급량이 아님 |
| Instagram / TikTok / 네이버 블로그 | 공식 자격이 없어 자동 수집하지 않음. 원본 링크 수동 등록 경로만 둠 | 원본 URL·발행처·확인일 | 무단 크롤링·복제 금지. 네이버 검색 API도 반응 수를 주지 않음 |
| Google 리뷰·평점 | SNS 점수에 넣지 않음 | 기존 평점 UI에만 사용 | 리뷰 수를 SNS 인기로 대체하지 않음 |

- 수동 등록은 `data/curation/sns-2026-11.json` + `npm run discovery:curate -- --file ... --apply`다. `evidenceOnly`로 기존 장소의 이름·좌표를 덮어쓰지 않고 근거만 추가한다.
- `scripts/curate-discovery.mjs`는 URL을 HEAD/GET으로 확인하고, 플랫폼과 URL 호스트가 맞는지 검사한다. 2026-11-29 실행에서 고유 URL 24개가 모두 2xx였고 경고는 0이었다.
- 새 장소는 제목의 따옴표 후보를 Nominatim으로 좌표·존재 확인한 뒤에만 저장한다. 이번에 추가한 `osaka:rikuro-fika`는 SNS 영상이 아니라 공식 오픈 공지를 좌표·이름·오픈일의 1차 근거로 삼았다.

## 8개 주제 파생

`buildSnsTrendFeed()`는 장소 kind·플랫폼·발행처/제목 언어·오픈 근거로 주제를 파생한다. 화면 제목과 달리 DB에 8개 주제를 따로 저장하지 않는다.

| 주제 | 조건 |
|---|---|
| 지금 SNS에서 뜨는 곳 | 최근 120일 원본 SNS 링크가 있는 장소(`social`) |
| 일본 현지 매체가 최근 소개한 곳 | 관광국·현지 매체의 `official`/`editorial` 웹 근거(`media`) |
| 요즘 유행하는 맛집 | `food`이면서 독립 발행처 2곳 이상 |
| 최근 오픈한 카페 | `cafe`이면서 확인된 `opened_at` 또는 `new` 근거, 오픈 180일 이내 |
| 일본 현지에서 소개된 곳 | 발행처·제목·발췌에 일본어가 있거나 `media` |
| 한국어 매체에서 소개된 곳 | `korean` 근거 또는 발행처·제목·발췌에 한국어 |
| SNS에서 화제인 디저트 | `dessert` |
| 요즘 뜨는 쇼핑 명소 / 최근 주목받는 관광지·포토스팟 | `shopping` / `sight` |

- `한국어 매체`는 **한국인 방문 비율이나 인기**가 아니다. 화면 deck에도 방문객 비율은 추정하지 않는다고 적는다.
- `인기 근거 확인`은 `engagement`(플랫폼이 공개한 값+측정일)가 있을 때만 쓴다. 없으면 `최근 소개`다. 이번 데이터에는 조회수·좋아요가 없어 전부 `최근 소개`다.
- 같은 장소가 `social`과 `media` 양쪽에 있어도 주제 카드에는 한 번만 넣고, 원본 링크가 있는 `social`을 우선한다.

## 점수와 중복 제거

`snsTrendSignals()`는 값이 없는 지표를 0점으로 깎지 않고 분모에서도 뺀다.

| 지표 | 가중치 | 계산 |
|---|---:|---|
| 최근성 | 35 | 가장 최근 게시일의 30일 반감기 지수 감쇠 |
| 독립 발행처 | 20 | 서로 다른 publisher 수 / 3 |
| 언급 증가 | 15 | 최근 14일 언급 수 − 그 전 14일 언급 수 |
| 플랫폼 다양성 | 10 | 서로 다른 플랫폼 수 / 2 |
| 정보 정확성 | 10 | 좌표·이름 존재 + 플랫폼과 원본 URL 일치 |
| 확인된 반응 | 10 | `engagement.value/max`와 30일 이내 측정일이 있을 때만 |

- ~~120일을 넘긴 글은 후보에서 제외한다.~~ (2026-12-06 폐지, 아래 「날짜 조건 완화」 참고) 광고 표시(`ad_disclosure`)가 있는 글만 있으면 제외하고, 일부만 광고이면 점수에 10% 감점을 준다.
- 중복은 `external_id` → 추적 파라미터를 제거한 URL → `publisher + 정규화 제목` 순서로 센다. 같은 영상을 여러 장소에 붙이는 것은 장소별 근거이므로 허용하지만, 같은 장소 안에서는 한 번만 센다.
- 미리보기는 MMR(λ=0.6)로 지역·종류가 겹치지 않게 고른다. 전체보기는 점수 순서를 유지한다.
- 정렬은 점수 → 최신 게시일 → key 순이라 새로고침해도 무작위로 바뀌지 않는다. 시간이 지나면 30일 감쇠와 120일 창 때문에 목록이 달라진다.

## 실제 수집 결과 (2026-11-29, 로컬 Supabase)

- 활성 장소 **15,713곳**(OSM 15,652 + 편집/수동 61). 이번 작업에서 OSM 관광·쇼핑 **1,224곳**을 새로 저장하고, 공식 오픈 공지로 확인한 카페 1곳(`osaka:rikuro-fika`)을 추가했다.
- 최근 120일 SNS 근거: **13개 장소, 33건, 27개 발행처**. 도시별로 오사카 7곳/16건, 교토 2곳/5건, 나라 4곳/12건.
- 플랫폼: 오사카·교토는 YouTube, 나라는 YouTube + Reddit. Instagram·TikTok·네이버 블로그는 자동 수집 근거가 0건이다.
- 소스 상태: `youtube-osaka-info` 15, `youtube-kyoto-dmo` 15, `youtube-we-are-osaka` 15, `rss-lmaga` 20개를 읽었고 4개 모두 마지막 성공 상태다. `social` run은 3회 모두 ok다.
- 오사카 API 섹션: `social 7 · media 14 · viral 3 · newcafe 1 · japan 19 · korean 16 · dessert 1 · shopping 2 · sight 3`. 주제 카드 기준 중복 키 0.
- 수동 SNS 30건은 기존 장소 key에 직접 연결했고, 24개 고유 URL을 확인했다. 자동 제목 매칭은 일본어·한국어·영문 이름의 부정 케이스 테스트를 포함한다.
- 신규 카페는 `리쿠로 카페 피카`(陸カフェfika), 2026-09-24 오픈, 그랑프론트 오사카 남관 B1F. 공식 매장 페이지와 ABCテレビニュース·ずんだもんグルメびより 영상 2건을 근거로 썼다.

## UI/UX

- 트리플 도시 홈의 **4:5 세로 이미지 카드 + 가로 스크롤 + 주제/종류 필터 + 큰 질문형 제목**을 참고했다. 트리플 로고·문구·사진은 쓰지 않았다. 조사 배경은 [추천 장소 데이터 소스와 UI 레퍼런스](recommendation-data-sources.md)에 있다.
- `src/SnsTrend.tsx`는 커버 아래에만 삽입하고 기존 홈 섹션은 재배치하지 않았다. 카드에는 한국어 이름·일본어 원문·지역/종류·주목 이유·원본 링크·확인일·저장·일정 추가가 있다.
- 사진은 Wikimedia Commons WebP 7장(오사카성·구로몬·신사이바시·후시미 이나리·니시키·도다이지·가스가타이샤)을 추가하고 저작자·라이선스·원본을 카드에 표시했다. 사진이 없는 4곳은 글 카드로 남긴다.
- 2026-11-29 Chromium: 390×844, 673×841(Fold 내부 폭), 1280×900에서 페이지 가로 넘침 0, `.sns-rail` `overflow-x: auto`, 4:5 카드 확인. 실제 Galaxy Z Fold 기기는 미검증이다.
- 필터는 `전체 / 요즘 유행 맛집 / 신상 카페 / 일본 현지 / 한국어 매체 / SNS 디저트 / 쇼핑 명소 / 관광·포토스팟`, 종류는 `전체 / 맛집 / 카페 / 디저트 / 쇼핑 / 관광`이다. 항목이 없는 필터는 렌더하지 않는다.
- 카드 저장·일정 추가는 기존 `PlaceActions`를 쓴다. 서버가 SNS 카드에도 `curated_place_ids`를 붙여 첫 클릭의 Text Search를 줄이고, Google 한도가 막히면 `pinlog-...` 합성 ID + OSM 좌표로 저장·추가한다.

## 비용·실패 대응

- 수집과 사용자 조회를 분리했다. 여행 홈 진입에서 SNS API·Google Places 호출은 0회이고, `/api/v1/discovery`는 Supabase만 읽는다.
- `discovery_sources`에 소스별 마지막 성공·오류·읽은 항목 수를 남긴다. RSS가 실패해도 마지막 evidence를 지우지 않는다. 장기 성공률(%) 집계는 아직 없고 마지막 상태만 보인다.
- `.github/workflows/discovery-collect.yml`이 월요일 03:00 JST에 OSM·관광/쇼핑·SNS RSS 수집을 주 1회 실행한다. 저장소 secrets가 없으면 단계별로 건너뛰고 성공으로 끝나므로, 원격 자동 갱신은 secrets 설정 전까지 실제로 돌지 않는다.
- Google 한도 소진 상태를 localStorage로 주입한 E2E에서 SNS 카드 `일정 추가`가 성공했고 Google 요청은 0건이었다.
- 새 카페처럼 `curated_place_ids`가 없는 장소는 첫 상세/저장 때 Text Search 1회가 필요할 수 있다. 한도가 막히면 폴백 ID로 동작한다.

## 검증

- `npx tsc --noEmit` 0, `npm test` **164/164**, `npm run build` 성공(동적 `/api/v1/discovery` 포함).
- `discoverySocial.test.ts` 10건: 파싱·플랫폼 판별·장소 매칭·오픈일·중복·120일 창·광고·주제 중복/원본 우선.
- SNS E2E(임시, 실행 후 삭제): 9개 섹션 존재, `viral`의 후쿠타로 1건, `newcafe`의 리쿠로 카페 피카, 390/673 가로 넘침 0, 카드 일정 추가, Google 요청 0.
- `trip-discovery.spec.ts --project=desktop` 1/1 통과. 전체 `flow.spec.ts`는 기존 TripHome 진입 기대값 불일치가 남아 있어 통과로 세지 않았다(이번 변경과 별개).

## 한계·후속

- Instagram·TikTok·네이버 블로그는 공식 자격이 없어 자동 수집하지 않는다. 수동 원본 링크 등록으로만 보완한다.
- YouTube 조회수·좋아요가 없어 `인기 근거 확인`은 0건이다. Google 리뷰 수로 대체하지 않는다.
- 수동 30건의 장소 식별은 기존 key에 직접 연결한 것이라 대규모 자동 매칭 precision을 측정한 값이 아니다. 자동 매칭은 제목 기반 규칙과 단위 테스트 범위다.
- SNS 근거는 13곳으로 아직 적다. 교토·나라 화면 전체, 실제 Fold, 원격 Supabase 마이그레이션·배포는 미검증이다.
- `discovery_places` 전체 15,713곳 중 SNS 근거가 있는 곳은 13곳이다. 나머지는 기존 맛집·관광 후보이며 SNS 카드로 노출되지 않는다.

## 2026-11-30 무결성 보강·실수집·화면 검증

이번 후속 작업은 이미 적용된 `20261129150000`/`20261129160000`을 고치지 않고 `20261130120000_discovery_social_integrity.sql`을 추가했다. 로컬 DB에 두 번 적용해 반복 실행 안전성을 확인했고, 기존 evidence 1,732행은 보존됐다.

### DB 무결성
- URL 정규화 `discovery_canonical_url()`은 `utm_*`, `si`, `feature`, `t`, `pp`, `igshid`, `fbclid`, `gclid`, `yclid`, `mc_cid`, `mc_eid`, `ref`, `ref_src`를 제거하고 경로·나머지 쿼리는 보존한다. 플랫폼은 문자열 포함이 아니라 `discovery_platform_from_url()`의 실제 호스트로 판별한다. `content_key`는 platform·publisher·excerpt/claim의 md5다.
- 중복은 `(place_key, category, canonical_url)` UNIQUE와 `external_id`가 있을 때만 `(place_key, category, platform, external_id)` partial UNIQUE로 막는다. 같은 게시물이 **다른 장소**를 소개하는 것은 허용하고, 같은 장소·카테고리 안에서만 중복을 막는다. 로컬 트랜잭션 테스트에서 추적 파라미터만 다른 같은 URL은 차단되고 다른 장소의 같은 URL은 저장됐으며, 테스트 행은 삭제했다.
- engagement는 `value`·`max` 숫자, `value <= max`, 0 이상의 value, 양수 max, `capturedAt` 실제 달력 날짜, `metric`의 `views|likes|comments|saves`만 허용한다. 잘못된 값(10/5), 존재하지 않는 날짜(2026-02-30)는 CHECK가 거부했다. 값이 없으면 여전히 `engagement = NULL`이며 점수를 만들지 않는다.
- 광고는 `ad_status`의 `ad|organic|unknown` 3상태다. 기존 `ad_disclosure=true`는 trigger가 `ad`로 정규화하고, `ad_status='ad'`는 boolean도 true로 맞춘다. 잘못된 상태 문자열은 CHECK가 거부한다. 기존 행은 광고 true만 `ad`, false는 `unknown`으로 두었다(광고 아님을 확인한 것이 아님).
- `expires_at`은 `checked_at`보다 빠를 수 없고, 출처별 `retention_days`(30~3650)로 관리한다. 수집기는 정상 수집 뒤 보존 기간이 지난 행만 삭제하며, 실패 시 기존 행을 지우지 않는다.
- `discovery_sources`에 `last_status`, `refresh_minutes`, `retention_days`, `next_attempt_at`, `last_duration_ms`, `last_items_seen`, `last_new_count`, `last_duplicate_count`, `last_invalid_count`, `last_matched_count`를 추가했다. authenticated에는 안전한 컬럼만 GRANT하고 `last_error`는 제외했으며, `discovery_runs.errors/stats`도 컬럼 권한에서 제외했다. 출처 상태 갱신은 service_role 전용 `record_discovery_source_result` RPC로 원자 처리한다. 실패 시 15분→24시간 지수 backoff, 성공 시 refresh 뒤 다음 시도다.
- RLS 통합 테스트에 비로그인 discovery 차단, 안전 컬럼 SELECT, `last_error`/`errors`/`stats` 거부, RPC 실행 거부를 추가해 **14/14** 통과했다.

### 실제 수집 결과
- `data/social/sources.json`에 Kyoto Side RSS, Visit Nara YouTube RSS, OSAKA INFO 공식 채널 RSS를 추가해 공개 RSS/Atom 소스를 7개로 늘렸다. YouTube 검색 3개는 `YOUTUBE_API_KEY`가 없어 건너뛰었다.
- 2026-11-30 로컬 Supabase에서 `DISCOVERY_FORCE=1`로 실행: **7개 출처, 85개 글, 장소 매칭 2, 신규 근거 0, 중복 2, 검증 실패 49, 오류 0, 삭제 0**. 첫 실행에서 Kyoto Side의 `kyoto:osm-node-14066040086`(local, web, 2026-11-10) 1건이 새로 저장됐고, 같은 수집을 다시 실행하자 신규 0·중복 2가 되어 반복 저장이 없었다.
- 출처별 마지막 결과는 모두 `last_status=ok`다. `rss-kyotoside` 10건(신규 0·중복 1·매칭 1·8.8초), `rss-lmaga` 20건(중복 1·검증 실패 13·도시 불명 13·매칭 1·11.7초), `youtube-osaka-info` 15건(검증 실패 13), `youtube-kyoto-dmo` 15건(매칭 0), `youtube-we-are-osaka` 15건(검증 실패 13), `youtube-visit-nara` 0건, `youtube-osaka-info-official` 10건(검증 실패 10)이었다. `discovery_sources`의 `success_count`·`next_attempt_at`·`last_*`가 실제로 갱신됐고 `last_error`는 비어 있다.
- `discovery_runs`에는 `run_type='social'`, `status='ok'`, `finished_at=2026-11-30T00:16:57Z`가 남았다. 3개 YouTube 검색 소스는 키가 없어 실행 대상에서 빠졌고, 이 실패를 수집 실패로 가장하지 않는다.

### 피드·API·화면
- API 초기 응답은 social 30장·media 30장·topic 6장으로 제한하되 `total`은 전체 후보 수를 유지한다. SNS 카드의 `lastError`·`runs.errors/stats`는 내려가지 않는다.
- 로컬 15회 반복 측정(개발 서버, 인증 후 `cache: no-store`): 오사카 평균 **56.1ms**·P95 **77.1ms**·평균 **166,626B**, 교토 **45.9/50.2ms**·**119,049B**, 나라 **30.5/43.9ms**·**136,089B**. 모두 200이고 외부 SNS 요청은 **0회**였다. 이 수치는 로컬 개발 서버·단일 기기 측정이며 운영 P95가 아니다.
- 공급 카드(초기 반환): 오사카 `SNS 7 + 현지 매체·공식 가이드 30`, 교토 `2 + 30`, 나라 `4 + 30`. 섹션별 중복 키 0, 전체 고유 키 39/35/40. `media`의 전체 후보에는 미쉐린·타베로그 같은 `award` 가이드도 포함되므로 숫자를 SNS 반응으로 해석하면 안 된다.
- 순수 SNS + 비선정 official/editorial의 최근 120일 고유 장소는 오사카 **22**, 교토 **10**, 나라 **5**다. 도시별 30곳 목표는 선정 가이드를 포함하지 않는 이 기준에서는 **미달**이며, 수치를 채우기 위해 가상 장소나 반응을 만들지 않았다.
- 화면에 `전체 기간 / 7일 / 30일 / 90일` 기간 필터를 추가했다. 게시일(`published_at`)을 우선하고 없으면 확인일(`checked_at`)을 쓰며, 장소의 `opened_at`과 섞지 않는다. 기간 칩은 현재 주제의 실제 건수를 보여 주고, 결과가 없으면 빈 상태를 표시한다.
- 새 SNS E2E `tests/e2e/sns-trend.spec.ts`는 7일 필터 → 전체 기간, 원본 링크·확인일, 전체보기 6장 초과, 저장 `aria-pressed`, 일정 추가 토스트, DB 저장 완료, **새로고침 뒤 일정 유지**, 390/673/1280px 가로 넘침 0, 외부 SNS 요청 0을 확인했다. 전체 E2E는 **49 passed / 1 skipped**(중복 실행을 막은 모바일 SNS 1건)다.
- 인기 근거(`engagement`)가 있는 행은 1,732건 중 **0건**, `popularityVerified` 카드도 **0건**이다. 따라서 화면은 계속 `최근 SNS에서 소개된 장소`로 표시하며, 임의 점수·인기 순위를 만들지 않는다.

### 검증과 한계
- `npx tsc --noEmit` 0, `npm test` **201/201**, `npm run test:rls:local` **14/14**, `npm run design:check` **9 passed/0 warnings**, `npm run build` 성공(16 route entries), 전체 E2E **49 passed/1 skipped**.
- 로컬 DB에만 적용했고 운영 Supabase migration·배포·커밋·푸시는 하지 않았다. 실제 Galaxy Z Fold 기기는 없어 673px 뷰포트로만 확인했다. YouTube Data API·Instagram·TikTok·Naver API 키는 없어 해당 자동 수집은 미검증이다.
- `youtube-visit-nara`는 현재 0건, `youtube-osaka-info-official`은 10건 모두 180일 초과로 검증 실패다. 공개 RSS의 최근 글만으로 장소명이 제목에 있는 비율이 낮아 매칭률 자체가 낮다. 장소 매칭 정확도는 자동 매칭 2건을 확인한 수준이며 대규모 precision/recall을 측정하지 않았다.

## YouTube Data API 수집과 Instagram 게시물 임베드 (2026-11-29 추가)

조사 결과(2026-11-29, 공식 문서 + 직접 헤더 확인)에 따라 두 경로를 추가했다. 장소·근거 저장 구조는 그대로다.

### Instagram: 목록 수집은 불가, 고른 게시물 1건 임베드만
- `instagram.com` 해시태그·검색 페이지는 `X-Frame-Options: DENY` 라 iframe 불가(직접 측정, 단일 출처). 공식 해시태그 검색은 Business/Creator 계정·앱 심사·사업자 인증이 필요하고 7일 30개 해시태그 제한이 있어 개인 프로젝트로는 채택하지 않았다. 스크래핑은 Meta 약관이 서면 허가 없이 금지한다.
- 공식 oEmbed 는 게시물 URL 하나만 받는다. 2026-06-15 Meta 블로그 기준 토큰 없이 호출 가능. 내용은 화면 표시용으로만 쓸 수 있어 **저장하지 않는다**.
- **프로세스(팀 4역할 검토 반영)**: Instagram 은 *발견* 도구가 아니라 *사람이 고른 근거를 쌓는* 도구다. 인기 순위·트렌드로 말하지 않는다(화면 문구도 "직접 고른 게시물").
  1. 사람이 공개 게시물 URL·게시일·한 줄 메모·광고 여부를 `data/social/instagram-queue.json` 에 적는다(큐가 기준).
  2. `npm run discovery:instagram`(주간 워크플로 `social` job 에 포함)이 항목을 검증하고(주소·도시·장소 존재·날짜·광고 표시), 공식 oEmbed 로 **임베드 가능 여부만** 확인한다. 응답 본문은 읽지 않고 버린다(오류 코드 숫자만 봄).
  3. 가능하면 `discovery_evidence` 에 저장(platform=instagram): URL·메모·게시일·shortcode·확인일뿐이다. 불가(삭제·비공개·임베드 끔, 오류 코드 2207047)면 근거 삭제, 한도·장애면 판단 보류(연속 3번이면 중단). 큐에서 지운 URL 의 근거도 삭제한다 → 게시물 삭제 요청 처리 경로.
  4. 여행 홈은 최근 3주 안에 재확인된 근거만 "직접 고른 {도시} Instagram 게시물" 섹션으로 보여 주고, 팝업(Modal)에서 `/api/v1/instagram-embed` 가 DB 근거에 있는 URL 만 oEmbed 로 가져온다(임의 URL 프록시 아님).
- 코드: `src/instagram.ts`(순수 함수·저장 필드 화이트리스트·`checkEmbeddable`), `scripts/curate-instagram.mjs`, `src/app/api/v1/instagram-embed/route.ts`, `src/InstagramEmbed.tsx`, `/api/v1/discovery` 의 `instagram` 필드. 테스트 `src/instagram.test.ts`(저장 필드 고정, oEmbed 본문 비저장, 한도·장애 보류, 광고·잘못된 주소 거부).
- **하지 않은 것**: OSM `contact:instagram`·Wikidata P2003 의 *가게 공식 계정* 링크(컬럼 마이그레이션 필요, 보유율을 먼저 재야 함 — 미측정), 해시태그·검색 링크 작업 시트(URL 고르기가 병목일 때만).
- **한계**: 사람이 URL 을 고르므로 규모는 수십 건 수준이다. 큐가 비어 있으면 섹션이 나타나지 않는다. **미검증**: 실제 게시물로 oEmbed 응답(200 / 오류 코드 2207047)·embed.js 렌더, 토큰 없는 호출 한도, 스크립트의 실제 DB 실행(로컬에 service role 키 없음).

### YouTube Data API 검색 수집
- `data/social/sources.json` 의 `type: "youtube-search"` 소스(도시별 질의 3~4개) → `scripts/collect-social.mjs` 의 `fetchYoutubeSearch` → `youtubeVideosToEntries`(순수 함수, `src/discoverySocial.ts`)로 제목·링크·게시일·채널·조회수만 변환한다.
- `YOUTUBE_API_KEY` 가 없으면 그 소스만 건너뛴다(RSS 수집은 계속). 키는 쿼리에만 쓰고 로그·DB·에러에 남기지 않는다. 워크플로의 `collect` job 은 `environment: prod` 를 선언한다(secret 이 환경 secret 에 있어 선언해야 읽힌다).
- 조회수는 `engagement {value,max,capturedAt}` 로 저장한다. max 는 같은 묶음의 최댓값. 숨겨졌거나 0이면 만들지 않는다. 기존 30일 이내 측정일 규칙이 그대로 적용돼 `인기 근거 확인` 문구가 처음으로 켜질 수 있다.
- 개발자 정책상 API 데이터는 30일 안에 갱신하거나 지워야 한다. 근거 행의 `source_label` 이 `YouTube API · ` 로 시작하고, 실행할 때마다 `checked_at` 이 30일 지난 행을 삭제한다(이번 실행에서 다시 본 행은 upsert 로 갱신). 쿼터: 도시 3개 × 질의 3~4개 = 검색 10회 + videos.list 3회 안팎(하루 한도 100회 대비 여유).
- **미검증**: 실제 API 호출(키가 없어 실행하지 못함), 제목 매칭률(영상 제목이 장소명을 담는 비율), 공식 쿼터 단위(서드파티 글만 있고 공식 페이지는 검색 호출당 1·하루 100회로 적혀 있다는 보고가 있으나 직접 확인하지 못함), 로컬 `--dry-run`(로컬 `.env.local` 에 service role 키가 없음).

## 날짜 조건 완화 (2026-12-06)
- 사용자 보고: 운영 화면 'SNS NOW'가 전체 1곳만 표시. 요청: "확인 날짜 없어도 보여지게".
- 서버 피드의 날짜 관문 3개를 없앴다(`src/discoverySocial.ts`): ① `isCurrentEvidence`(snsTrend 만료 120일) ② `valid` 의 0~120일 조건 ③ `snsTrendSignals.eligible` 의 '120일 이내 날짜 필수'. 이제 노출 조건은 **광고가 아닌 원본 링크**뿐이고, 날짜는 최근성 점수(35%)와 7/30/90일 칩에만 쓴다. 날짜 없거나 오래된 글은 점수가 낮아 뒤로 간다. 미래 날짜(잘못 읽은 날짜)는 계속 뺀다.
- 남긴 제한: YouTube Data API 로 받은 행(`external_id` 있음)은 개발자 정책(30일 안에 갱신·삭제) 때문에 `checked_at` 30일이 지나면 뺀다.
- `src/app/api/v1/discovery/route.ts` 는 SNS 피드에 만료 필터 전 `evidence` 를 넘긴다. 다른 추천 섹션은 기존 `currentEvidence` 그대로.
- 카드 이유 문구: 날짜가 없으면 '최근 999일 전' 대신 '원본 N건'만. 안내 문구에서 "확인 날짜가 있는 곳만"을 뺐다(`src/SnsTrend.tsx`).
- 로컬 DB 측정: 날짜 관문으로 빠지던 장소는 SNS 8→8, 현지 매체 312→300(12곳 복구). **운영에서 1곳만 보이는 원인은 미확인**: 운영 DB 근거 데이터를 조회하지 못했다. 운영 DB 에 discovery Migration·수집 데이터가 없으면 이 변경으로도 늘지 않는다.
- 테스트: `discoverySocial.test.ts` — 오래된 글은 eligible·점수 낮음, 오래된 원본 노출·30일 지난 YouTube API 행 제외.
