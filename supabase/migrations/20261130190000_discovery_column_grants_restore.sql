-- 20261130190000_discovery_column_grants_restore.sql
--
-- 20261130180000 적용 직후 로컬 RLS 테스트에서 발견된 회귀를 복구한다.
-- 당시 180000 이 `grant ... on all tables`로 discovery_sources/discovery_runs 까지
-- 테이블 전체 SELECT 를 주면서, 내부 오류·통계 컬럼 차단(20261130120000)이 풀렸다.
-- 180000 은 이후 수정되어 두 테이블을 제외하지만, 이미 적용된 DB 를 위해 이 migration 이
-- 컬럼 단위 권한을 다시 고정한다. idempotent 하다.

revoke all on public.discovery_sources from anon, authenticated, public;
grant select (
  source_key, label, platform, url, city, enabled,
  last_attempt_at, last_success_at, success_count, failure_count, items_seen, updated_at,
  last_status, refresh_minutes, retention_days, next_attempt_at, last_duration_ms,
  last_items_seen, last_new_count, last_duplicate_count, last_invalid_count, last_matched_count
) on public.discovery_sources to authenticated;

revoke all on public.discovery_runs from anon, authenticated, public;
grant select (id, run_type, status, started_at, finished_at)
  on public.discovery_runs to authenticated;
