---
title: 수집 워크플로 운영 (discovery-collect) — 환경 secret·job 분리·Overpass 지연·키 점검
type: concept
updated: 2026-11-30
sources: [.github/workflows/discovery-collect.yml, scripts/collect-discovery.mjs, scripts/collect-spots.mjs, scripts/collect-social.mjs, scripts/curate-instagram.mjs, scripts/lib/supabaseKey.mjs, data/social/sources.json, data/social/instagram-queue.json, supabase/migrations/20261130120000_discovery_social_integrity.sql, .env.example]
---

# 수집 워크플로 운영 (discovery-collect)

추천 데이터(OSM 카탈로그, SNS·YouTube·매체 근거, 큐레이션한 Instagram 게시물)를 GitHub Actions 로 DB 에 쌓는 운영 기록이다. 데이터 설계는 [추천 파이프라인](recommendation-pipeline.md), SNS·Instagram 규칙은 [SNS 트렌드](sns-trend-discovery.md)에 있다. 이 문서는 **돌릴 때 실제로 막혔던 것과 판단**을 남긴다.

## 현재 구조 (2026-11-29, `b9d4aa7` 이후)

| job | 실행 시점 | 하는 일 | 상한 |
|---|---|---|---|
| `social` | 매주 월요일 03:00 JST, 수동 | `discovery:social`(YouTube RSS·Lmaga·YouTube API 검색) → `discovery:instagram`(큐 재검증) | 20분 |
| `osm` | 매월 2일 03:30 JST, 수동(입력 `osm` 켬) | `discovery:collect`(OSM 음식점·카페) → `discovery:spots`(관광·쇼핑, 실패 무시) | 45분 |

- 두 job 모두 `environment: prod` 를 선언한다. `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY`(선택 `YOUTUBE_API_KEY`)가 **저장소가 아니라 `prod` 환경 secret** 에 있어, 선언하지 않으면 secret 이 비어 보여 수집이 조용히 건너뛰어진다.
- OSM 은 변화가 느려 월간/수동으로 분리했다. SNS 수집이 OSM 지연에 막히지 않게 job 을 나눴다.
- OSM 진행 기록(`data/checkpoints`)은 `actions/cache` 로 이어받는다. 45분 상한에 끊겨도 성공 타일은 재요청하지 않는다. 타일은 0.02°, 시도 3회, `DISCOVERY_RESUME=1`.

## 첫 실행에서 겪은 문제와 판단

| 순서 | 증상 | 원인 | 조치 |
|---|---|---|---|
| 1 | secret 을 등록했는데 수집이 건너뜀(예상) | 환경 secret 은 job 이 환경을 선언해야 읽힘 | `environment: prod` 추가 |
| 2 | `permission denied for table discovery_runs`(첫 쓰기) | 쓰기 권한 없는 키가 `SUPABASE_SERVICE_ROLE_KEY` 에 들어간 것으로 판단(키 값은 보지 못함). 마이그레이션은 `service_role` 권한을 건드리지 않는다 | 수집 스크립트가 시작할 때 프로젝트 호스트·키 종류(JWT role / `sb_secret` / `sb_publishable`)만 출력하고 쓰기 권한 없는 키면 중단(`scripts/lib/supabaseKey.mjs`). 이후 사용자가 키를 바로잡아 통과 |
| 3 | OSM 단계가 Overpass 502/504·시간 초과로 20분 넘게 반복, 뒤 단계 미실행 | 공개 Overpass 서버가 느린 날. 직접 측정: UA 없으면 406, UA 가 있으면 도심(난바) 0.02° 타일 1개가 **44초**에 391KB → 0.04° 타일은 제한시간 초과 | job 분리 + 타일 0.02° + 45분 상한 + 체크포인트 캐시. (OSM 실행 49분 34초 만에 취소됨) |
| 4 | `social` 첫 성공(52초) | — | 기사 20건 중 장소 1곳·근거 1건. 관광국 YouTube 채널 영상 15+15건은 장소 매칭 0건(제목에 가게 이름이 없음) |

## 알아 둘 한계

- **매칭률**: 제목에서 카탈로그 장소 이름을 찾는 방식이라, 관광 소개 영상은 거의 매칭되지 않는다. YouTube 검색 소스(`youtube-search-*`)의 매칭률은 `YOUTUBE_API_KEY` 를 넣고 돌려 봐야 알 수 있다(**미측정**).
- **CI `design-check`**: `macos-14` 러너가 이 저장소에서 "지원되지 않는 구성"이라 1초 만에 취소된다. 로컬 `npm run check` 가 유일한 검증이다(미해결).
- **운영 카탈로그 규모 미확인**: `social` 로그에서 장소 매칭이 1건 나왔으므로 카탈로그가 있다는 것만 안다. `select city, count(*) from discovery_places group by 1` 로 확인해야 한다.
- 로컬에는 service role 키가 없어 수집 스크립트의 `--dry-run` 을 돌리지 못했다.

## 2026-11-30 로컬 실제 수집·상태 갱신

- 로컬 Supabase에 `20261130120000_discovery_social_integrity.sql`을 두 번 적용해도 안전한 것을 확인한 뒤, `scripts/test-rls-local.sh`와 같은 방식으로 `API_URL`·`SERVICE_ROLE_KEY`를 주입해 수집기를 실제 실행했다. `.env.local`의 원격 URL·publishable key는 사용하지 않았다(원격 쓰기 0회).
- `data/social/sources.json`에 `rss-kyotoside`, `youtube-visit-nara`, `youtube-osaka-info-official`을 추가했다. 공개 RSS/Atom 7개가 실행됐고 YouTube 검색 3개는 키가 없어 건너뛰었다.
- 최종 반복 실행: 출처 7 · 글 85 · 장소 매칭 2 · 신규 0 · 중복 2 · 검증 실패 49 · 오류 0 · 보존 삭제 0. 첫 실행의 신규 1건(`kyoto:osm-node-14066040086`, Kyoto Side, 2026-11-10)이 두 번째 실행에서 중복으로 잡혀 **동일 수집 반복 시 신규 0**을 확인했다.
- 출처별 결과는 `discovery_sources`에 저장됐다. 모두 `last_status=ok`이고 `last_attempt_at`·`last_success_at`·`success_count`·`next_attempt_at`·`last_items_seen`·`last_new_count`·`last_duplicate_count`·`last_invalid_count`·`last_matched_count`·`last_duration_ms`가 갱신됐다. `last_error`는 비어 있고, authenticated 컬럼 권한에는 이 컬럼이 없다.
- 실행 명령(로컬 전용, service role 키를 셸에만 주입):
  ```sh
  eval "$(npx supabase status -o env | grep -E '^(API_URL|SERVICE_ROLE_KEY)=')"
  SUPABASE_URL="$API_URL" SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" \
    DISCOVERY_FORCE=1 node --experimental-strip-types scripts/collect-social.mjs
  ```
- `youtube-visit-nara`는 0건, `youtube-osaka-info-official`은 10건 모두 180일 초과로 실패했다. 이는 수집기 장애가 아니라 공개 피드의 최신성·제목 매칭 한계다. 실패 출처가 있어도 나머지 6개 출처는 계속 실행되고 기존 evidence는 유지됐다.
- GitHub Actions는 이번 세션에서 실행하지 않았다. 원격 `prod` secret(`YOUTUBE_API_KEY` 포함)과 호스팅 DB에는 변화가 없고, 자동 갱신의 실제 성공은 여전히 미검증이다.

## 사용자가 해야 하는 일

1. `prod` 환경 secret 에 `YOUTUBE_API_KEY` 추가(없으면 YouTube 검색 소스만 건너뜀).
2. `data/social/instagram-queue.json` 에 고른 게시물 추가([SNS 트렌드](sns-trend-discovery.md)의 Instagram 프로세스).
3. Actions 에서 `discovery-collect` 수동 실행(`osm` 은 끈 채) 후 로그의 `youtube-search-*` 와 Instagram 판정(`ok/gone/retry`) 확인.
