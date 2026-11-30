# 운영 Supabase 적용 절차 (2026-11-30 검증 기준)

> 이 문서는 **승인 후 실행할 명령과 순서**만 준비한다. 원격 DB 변경·배포는 실행하지 않았다.
> 로컬 검증(`npm run test:rls:local` 14/14)은 운영 검증이 아니다.

## 1. 현재 진단 (실측)

`.env.local` 은 운영 프로젝트 `fpaipezxxykjxbzkptpb.supabase.co` 를 가리키고, 키는 `sb_publishable_…`(46자)다.
값은 출력하지 않았다. 같은 키로 다음을 관측했다.

| 요청 | 결과 | 해석 |
| --- | --- | --- |
| `GET /auth/v1/health` | 200 | 키 자체는 유효. 프로젝트·키 불일치 아님 |
| `GET /rest/v1/trips` | 401 `42501` | `insufficient_privilege` — 테이블 GRANT 없음(RLS 이전 단계에서 차단) |
| `GET /rest/v1/discovery_places?select=city` | 401 `42501` | 같은 원인 |
| `GET /rest/v1/awards` | 404 `PGRST205` | **테이블 없음** — 운영 스키마가 마이그레이션보다 뒤처짐 |
| `GET /rest/v1/discovery_social_items` | 404 `PGRST205` | 같은 원인 |

오류 원문의 hint 도 `Grant the required privileges to the current role with: GRANT ...` 였다.
즉 401 은 ①누락된 마이그레이션(스키마 차이)과 ②테이블·RPC 권한 부재가 겹친 결과다.
`anon` 으로 `trips` 를 읽는 것은 정상적으로도 거부되어야 하므로, **로그인 사용자(authenticated)로 재검증**해야 최종 판정이 된다.

## 2. 사전 준비 (읽기 전용)

```bash
npx supabase link --project-ref fpaipezxxykjxbzkptpb   # 프로젝트 비밀번호/토큰 필요
npx supabase migration list --linked                    # 로컬 ↔ 원격 적용 차이 확인
npx supabase db dump --linked -f /tmp/remote-before.sql # 백업(스키마)
```

`migration list --linked` 에서 로컬에만 있는 항목이 곧 누락 마이그레이션이다(현재 로컬 30+개, 원격은 `awards`·`discovery_social_items` 부재로 미적용 확인).

## 3. 적용 (승인 필요)

```bash
npx supabase db push --linked --dry-run   # 어떤 SQL 이 실행될지 먼저 출력
npx supabase db push --linked             # 실제 적용
```

이번에 추가된 마이그레이션:

- `20261130180000_explicit_table_privileges.sql`
  `usage on schema public`, 컬럼 단위 테이블 제외 후 나머지 테이블 authenticated CRUD,
  함수 EXECUTE(authenticated 전용), default privileges. **anon 에게 테이블 권한을 주지 않는다.**
- `20261130190000_discovery_column_grants_restore.sql`
  `discovery_sources.last_error` / `discovery_runs.errors,stats` 컬럼 차단을 다시 고정.
  (180000 초안이 테이블 전체 GRANT 로 이 차단을 풀어 로컬 RLS 11번 테스트가 실패했고, 이 마이그레이션으로 복구했다.)

파괴적 변경(DROP/TRUNCATE/컬럼 삭제)은 포함하지 않는다.

## 4. 적용 후 검증 (필수)

```sql
-- 1) 모든 public 테이블 RLS 활성
select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;
-- 기대: 0행

-- 2) authenticated 테이블 권한
select table_name, string_agg(privilege_type, ',') from information_schema.role_table_grants
where grantee='authenticated' and table_schema='public' group by 1 order by 1;

-- 3) 컬럼 차단 유지
select column_name from information_schema.column_privileges
where grantee='authenticated' and table_name='discovery_sources' and column_name='last_error';
-- 기대: 0행
```

```bash
# 4) 실제 로그인 세션으로 API 확인 (운영 키를 로컬 테스트에 쓰지 않는다)
NEXT_PUBLIC_SUPABASE_URL=... NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=... npm run test:rls
# 브라우저: 로그인 → 여행 홈 → 일정 추가 → 새로고침 복원 → 사올 것 저장
```

체크리스트:

- [ ] `migration list --linked` 에서 로컬=원격
- [ ] RLS 미적용 테이블 0
- [ ] 위 SQL 2·3 결과가 기대와 일치
- [ ] authenticated 로 `/rest/v1/trips` 200
- [ ] `discovery_sources.last_error` SELECT 가 42501
- [ ] 로그인 후 여행 생성·저장·재접속 복원

## 5. 롤백

| 대상 | 방법 |
| --- | --- |
| 권한만 되돌리기 | `revoke all on all tables in schema public from authenticated;` 후 이전 GRANT 재적용 (데이터 영향 없음) |
| 스키마 되돌리기 | `supabase db push` 는 down 마이그레이션이 없다. `/tmp/remote-before.sql` 백업으로 복원하거나, 문제 마이그레이션을 되돌리는 새 마이그레이션을 작성해 재적용 |
| 데이터 | 이번 변경은 데이터를 삭제·변형하지 않는다 |

## 6. Vercel Preview 환경변수

Preview 환경에 아래가 있어야 API 가 동작한다(값은 Vercel 대시보드에서만 입력).

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (서버 전용, Preview 에도 필요 시)
- 선택: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`, `HOTPEPPER_API_KEY`, `YOUTUBE_API_KEY`, `OVERPASS_URL`

확인 순서:

```bash
# Preview 배포 후 (승인 필요)
curl -s -o /dev/null -w "%{http_code}\n" https://<preview>/api/v1/health   # 200
curl -s https://<preview>/api/v1/discovery?city=osaka                      # 로그인 전 307 → 정상
```

- [ ] `/api/v1/health` 200
- [ ] 로그인 후 `/api/v1/discovery?city=osaka` 200 + 항목 1개 이상
- [ ] `/design-fixture` 404 (production 과 동일)
- [ ] Google 키 미설정 시 수동 입력 폴백 동작

## 7. 승인·자격증명이 필요한 항목

| 항목 | 필요한 것 |
| --- | --- |
| 원격 migration 적용 | Supabase 액세스 토큰 + DB 비밀번호, 사용자 승인 |
| Vercel Preview | Vercel 프로젝트 권한, 환경변수 입력 |
| 로그인 세션 RLS 재검증 | 운영 테스트 계정 2개(교차 접근 확인) |
| 실제 API 응답 | Google / Hot Pepper / YouTube 키 |
| 실기기 | Galaxy Z Fold, iPhone/Safari, Android Chrome |
