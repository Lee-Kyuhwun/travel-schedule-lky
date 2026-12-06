---
title: Discovery 스키마 드리프트와 /api/v1/discovery 503 복구
type: concept
updated: 2026-12-06
sources: [src/app/api/v1/discovery/route.ts, supabase/migrations/20261129210000_map_poi_lookup.sql, supabase/migrations/20261130120000_discovery_social_integrity.sql, supabase/migrations/20261130180000_explicit_table_privileges.sql, supabase/migrations/20261130190000_discovery_column_grants_restore.sql, supabase/migrations/20261201090000_discovery_schema_converge.sql, src/lib/database.types.ts]
---

# Discovery 스키마 드리프트와 /api/v1/discovery 503 복구

> 2026-12-01 작업. 원격 Supabase 가 2026-11-29~30 discovery Migration 을 적용하지 못해
> `discovery_sources.last_status` 등이 없고 `/api/v1/discovery` 가 503 을 반환하던 문제.

## 1. 증상과 근본 원인

- 증상: `discovery query failed column discovery_sources.last_status does not exist` → `/api/v1/discovery` **503** → 여행 홈 추천이 정적 폴백으로 떨어짐.
- 원인: `src/app/api/v1/discovery/route.ts` 가 `discovery_sources` 에서 아래 컬럼을 **명시적으로** select 한다(별표 아님).
  `source_key,label,platform,city,last_success_at,last_status,next_attempt_at,items_seen,last_new_count,last_duplicate_count,last_invalid_count`
  이 중 `last_status`·`next_attempt_at`·`last_new_count`·`last_duplicate_count`·`last_invalid_count` 는 `20261130120000_discovery_social_integrity.sql` 이 추가하는 컬럼이다. 원격 DB 에 없어 PostgREST 가 `42703` 을 돌려주고, 라우트가 `503 discovery_unavailable` 로 변환한다.
- 코드는 정상이다. **격리된 로컬 DB(완전 적용)에서는 같은 코드가 200 을 반환**한다(§5). 즉 원인은 코드가 아니라 **원격 스키마 드리프트**다. 누락 컬럼 조회를 제거하는 방식으로 숨기지 않았다.

## 2. 원격 vs 로컬 스키마 전수 대조 (2026-12-01, 원격 `fpaipezxxykjxbzkptpb.supabase.co`)

로컬(서비스 롤, `select=*`)에서 실제 컬럼을 얻고, 원격(publishable)에서 컬럼별 `select` 의 오류 코드로 판정했다.
`42703` = 없음, `42501`/200 = 있음(권한만 없음).

| 테이블 | 로컬 컬럼수 | 원격 누락 컬럼 |
|---|---|---|
| `discovery_places` | 28 | `address`, `opening_hours`, `phone`, `geom` (4) |
| `discovery_evidence` | 20 | `canonical_url`, `ad_status`, `expires_at`, `content_key` (4) |
| `discovery_sources` | 23 | `last_status`, `refresh_minutes`, `retention_days`, `next_attempt_at`, `last_duration_ms`, `last_items_seen`, `last_new_count`, `last_duplicate_count`, `last_invalid_count`, `last_matched_count` (10) |
| `discovery_runs` | 7 | 없음 |

- 원격 RPC `discovery_sanitize_error`, `record_discovery_source_result` → `404 PGRST202` (없음). 로컬은 `discovery_sanitize_error` 200, `record_...` 시그니처 존재.
- 원격은 `20261129150000`(social, `engagement`/`excerpt` 존재)까지는 적용됐고, 다음이 **미적용**:
  `20261129210000_map_poi_lookup`, `20261130120000_discovery_social_integrity`, `20261130180000_explicit_table_privileges`, `20261130190000_discovery_column_grants_restore`.
- 503 을 직접 일으키는 것은 `discovery_sources` 의 5개 컬럼이다. 나머지(`places` 상세 4, `evidence` 4)는 `select('*')` 라 503 은 아니지만 지도 상세·SNS 중복판정·보존기간 기능이 조용히 비게 된다 → 함께 수렴시켜야 한다.

## 3. Migration 의존성 (신규 기능별)

| 기능 | 필요 스키마 | Migration |
|---|---|---|
| 여행 홈 추천(맛집·미쉐린·타베로그) | discovery_places/evidence/sources 기본 | 20261129120000, 20261129150000 |
| SNS 트렌드·NOW·중복판정 | evidence.canonical_url/ad_status/expires_at/content_key, sources.last_status 등, normalize trigger, unique index | 20261130120000 |
| 지도 POI·상세(주소·전화·영업시간) | discovery_places.address/opening_hours/phone/geom + nearby RPC | 20261129210000 |
| 로그인 사용자의 테이블 읽기 | authenticated 테이블 GRANT | 20261130180000 |
| discovery 컬럼 단위 권한 | sources/runs 컬럼 GRANT | 20261130120000, 20261130190000 |
| 좌표 캐시·수집 상태 RPC | record_discovery_source_result | 20261130120000 |

## 4. 해결: 후속 Migration (기존 Migration 수정 없음)

- 파일: `supabase/migrations/20261201090000_discovery_schema_converge.sql` (768줄).
- 방식: 위 네 미적용 Migration 의 **본문을 문구 변경 없이 그대로 포함**해 idempotent 하게 재적용한다. 원격의 `schema_migrations` 이력이 부분 적용으로 어긋나 `db push` 가 재실행하지 않는 경우에도 수렴시키기 위함이다.
- 안전성: 전부 `add column if not exists` / `create ... if not exists` / `create or replace` / `pg_constraint` 존재 검사. Supabase CLI 는 Migration 을 트랜잭션으로 실행하므로 데이터 제약(중복 canonical URL 등)으로 실패하면 **부분 적용 없이 롤백**된다. 중복이면 원문을 확인해 정리 후 재적용한다.
- 기존 Migration 파일은 한 줄도 수정하지 않았다.

## 5. 검증 (격리된 로컬 DB, 127.0.0.1:54321)

- `npx supabase migration up` → `Applying migration 20261201090000_discovery_schema_converge.sql... Local database is up to date.` (성공, idempotent).
- `/api/v1/discovery` 응답(실제 DB):

| 도시 | 상태 | catalogCount(활성 장소) | recommendedCount(근거 있는 추천) | 섹션 합계 |
|---|---|---|---|---|
| 오사카 | 200 | 10,896 | 541 | local 31 · korean 23 · queue 3 · award 246 · budget 251 · table 234 · sns 7 · trending 6 · new 2 |
| 교토 | 200 | 4,594 | 405 | local 42 · korean 10 · queue 1 · award 255 · budget 256 · table 99 · sns 3 · trending 1 · new 1 |
| 나라 | 200 | 860 | 139 | local 87 · korean 1 · queue 3 · award 38 · budget 88 · table 9 · sns 4 · trending 2 |

- 근거 행: osaka 812 · kyoto 675 · nara 245 (합 1,732). award 246/255/38 = 미쉐린·타베로그 선정. SNS/trending 섹션이 DB 근거로 채워짐 → 화면의 "SNS NOW"·"새로 문을 연 장소"·"요즘 뜨는 장소"가 실데이터로 렌더됨을 확인.
- 전후: 503 → 200, 정적 폴백 → 위 실데이터.

## 6. 운영 Supabase 연결 상태 (중요)

- `.env.local` 의 **활성** 값은 `NEXT_PUBLIC_SUPABASE_URL = 127.0.0.1:54321` (로컬)이고, 원격(`fpaipezxxykjxbzkptpb.supabase.co`) 값은 **주석 처리**되어 있다.
- 즉 **현재 로컬 개발 서버는 로컬 DB 를 본다**(그래서 200). 보고된 503 은 원격을 바라보는 환경(Vercel Preview/Production, 또는 .env 가 원격이던 시점)에서 발생한 것이다.
- 원격 REST 는 publishable key 로 접근 가능(스키마 probe 성공). 원격 DB 가 discovery Migration 에서 뒤처져 있다.

## 7. 운영 DB 반영 절차 (승인 대기)

원격 스키마 변경은 승인 없이 실행하지 않았다. 승인 시 아래 순서로 진행한다.

1. **백업**: Supabase Dashboard → Database → Backups(가능하면 PITR 시점 확인). 또는 `pg_dump`:
   `pg_dump "$REMOTE_DB_URL" -t public.discovery_places -t public.discovery_evidence -t public.discovery_sources -t public.discovery_runs --data-only > discovery_backup_$(date +%F).sql`
   (스키마 포함이 필요하면 `--data-only` 제거)
2. **연결/드라이런**: `npx supabase link --project-ref fpaipezxxykjxbzkptpb` → `npx supabase db push --dry-run` (적용될 Migration 목록 확인).
3. **적용**: `npx supabase db push` (20261129210000 → 20261130120000 → 20261130180000 → 20261130190000 → 20261201090000). 각 Migration 은 트랜잭션이라 실패 시 롤백된다.
4. **검증**: §8 probe 스크립트로 원격 컬럼 존재 확인 + 로그인 세션으로 `/api/v1/discovery?city=osaka` 가 200 인지 확인.
5. **롤백**: 실패는 자동 롤백. 수동 롤백이 필요하면 백업 복원을 우선하고, 최소 롤백 SQL 은 추가 객체만 제거한다(단 `last_status` 를 지우면 503 이 재발하므로 백업 복원 권장):
   `alter table public.discovery_evidence drop constraint if exists discovery_evidence_canonical_uniq; drop index if exists discovery_evidence_canonical_uniq; alter table public.discovery_sources drop column if exists last_status, drop column if exists refresh_minutes, ...;`

## 8. 원격 검증 probe (읽기 전용, 비밀 미출력)

```bash
# 원격 컬럼 존재 확인 (42703=없음, 42501/200=있음)
curl -s -H "apikey: $PUB" -H "Authorization: Bearer $PUB" \
  "https://fpaipezxxykjxbzkptpb.supabase.co/rest/v1/discovery_sources?select=last_status&limit=1"
```

## 9. 남은 스키마 차이 / 한계

- **원격 미적용(승인 대기)**: 위 후속 Migration 은 로컬(격리)에만 적용·검증했다. 원격은 여전히 드리프트 상태다.
- **원격 migration 이력 미확인**: 원격 `supabase_migrations.schema_migrations` 를 읽으려면 서비스 롤/CLI 링크가 필요해, 원격에 이 4개가 '적용됨으로 기록됐는지'는 확인하지 못했다. 그래서 이력 비의존 후속 Migration 을 준비했다.
- **데이터 의존 단계**: `20261130120000` 의 canonical URL 중복 검사·`set not null`·`platform_host_check` 는 기존 행 데이터에 의존한다. 원격 적용 시 실패하면 트랜잭션 롤백 후 중복 원문을 정리해야 한다(로컬은 통과).
- `src/lib/database.types.ts` 는 로컬(완전 적용) 스키마와 일치한다(생성 타입에 `last_status` 등 존재). 원격 미적용 상태에서는 타입과 실제가 어긋나지만, 타입은 DB 마이그레이션 후 재생성하면 유지된다.

## 10. 2026-12-06 재발 확인과 코드 쪽 완화
- 운영(`travel-schedule-lky.vercel.app`)에서 `/api/v1/discovery?city=osaka` 503 이 계속됨(사용자 콘솔). 원격 probe 결과 `discovery_sources.last_status` 가 여전히 `42703` → §7 원격 Migration 이 아직 적용되지 않았다.
- 완화(코드): `route.ts` 에서 `discovery_sources` 조회는 SNS 수집 현황(`sources`)용 부가 정보라, 실패해도 503 으로 막지 않고 `console.warn` 후 빈 배열로 응답한다. evidence·runs·places 조회 실패는 여전히 503.
- 검증: 로컬 DB 에서 `last_status` 이름을 잠시 바꿔 운영 드리프트를 재현 → 이전 코드 503, 수정 코드 200(섹션 9개). 컬럼 이름은 원래대로 되돌림.
- 남은 것: 원격에 `20261201090000_discovery_schema_converge.sql` 적용(§7, 사용자 작업·승인 필요). 적용 전까지 SNS 수집 현황은 비고, evidence 의 canonical_url·ad_status·expires_at 등은 null 로 온다. 원격 로그인 세션으로 200 이 되는지는 배포 후 미검증.
