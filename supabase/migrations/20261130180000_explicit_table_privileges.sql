-- 20261130180000_explicit_table_privileges.sql
--
-- 목적: RLS 는 "행"을 제한하지만, 테이블 권한(GRANT)이 없으면 PostgREST 가
--       401 42501(insufficient_privilege, "Grant the required privileges ...")을 돌려준다.
--       로컬 `supabase db reset` 은 플랫폼 기본 권한이 있어 통과하지만, 다른 방식으로
--       만들어진 원격 프로젝트에서는 authenticated 에게 테이블 권한이 없을 수 있다.
--       (2026-11-30 원격 probe: publishable key 로 /rest/v1/trips → 401 42501)
--
-- 원칙:
--   1) 28개 테이블 모두 RLS 가 켜져 있다. 권한을 넓혀도 행 노출은 RLS 가 막는다.
--   2) 비로그인(anon)에게 테이블 권한을 주지 않는다. discovery 정책도 authenticated 전용이다.
--   3) discovery_sources / discovery_runs 는 **컬럼 단위 권한**을 쓴다.
--      내부 오류(last_error)와 실행 통계(errors, stats)를 authenticated 에게도 숨기는
--      보장(20261130120000)이므로 테이블 전체 GRANT 대상에서 제외한다.

grant usage on schema public to anon, authenticated;

-- 컬럼 단위 권한 테이블을 제외한 나머지에만 테이블 권한을 준다.
do $$
declare
  t text;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
      and tablename not in ('discovery_sources', 'discovery_runs')
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end
$$;

-- RPC(save_trip, save_library 등)는 로그인 사용자만 실행한다. anon 에게는 주지 않는다.
grant execute on all functions in schema public to authenticated;

-- 앞으로 추가되는 테이블도 같은 규칙을 따르게 한다.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
