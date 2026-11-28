-- Google Maps API 사용량 중앙 집계 · 원자적 예약 카운터
-- 목적: 새로고침·서버 재시작·여러 브라우저에서도 사용자/전체 사용량이 초기화되지 않게 Supabase(Postgres)에 저장한다.
-- 설계: 앱은 실제 Google 호출 직전 reserve_google_api_call()을 호출해 1~N회를 원자적으로 예약한다.
--       Postgres UPSERT 의 행 잠금으로 동시 요청에서도 카운터가 유실되지 않는다.
--       호출 결과는 finish_google_api_event()로 갱신한다.
-- 주의: 브라우저가 Google Maps JS SDK를 직접 호출하는 구조라, 개발자도구로 SDK를 직접 호출하면 이 카운터를 우회할 수 있다.
--       이 함수는 "앱이 만드는 호출"을 제어하는 애플리케이션 수준의 안전장치이며 Google Cloud 의 실제 할당량을 대체하지 않는다.
-- 일일 기준: Google Maps Platform 과 동일하게 America/Los_Angeles 자정에 날짜가 바뀐다.

-- ───────────────────────── 사용자·API별 일일 사용량 ─────────────────────────
create table public.google_api_usage (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day     date not null,
  api     text not null check (api in ('maps-js', 'places-search-text', 'places-search-nearby', 'places-get-place')),
  calls   int  not null default 0 check (calls >= 0),
  blocked int  not null default 0 check (blocked >= 0),
  errors  int  not null default 0 check (errors >= 0),
  primary key (user_id, day, api)
);
create index google_api_usage_day_idx on public.google_api_usage (day, api);

-- ───────────────────────── 사용자·API별 분당 사용량 ─────────────────────────
create table public.google_api_usage_minute (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  minute  timestamptz not null,
  api     text not null,
  calls   int  not null default 0 check (calls >= 0),
  primary key (user_id, minute, api)
);
create index google_api_usage_minute_idx on public.google_api_usage_minute (minute);

-- ───────────────────────── 전체(모든 사용자) 일일 사용량 ─────────────────────────
-- Google Cloud 프로젝트 할당량과 비슷하게 전체 사용량을 한 곳에서 센다. 사용자 식별 정보는 없다.
create table public.google_api_usage_global (
  day     date not null,
  api     text not null check (api in ('maps-js', 'places-search-text', 'places-search-nearby', 'places-get-place')),
  calls   int  not null default 0 check (calls >= 0),
  blocked int  not null default 0 check (blocked >= 0),
  errors  int  not null default 0 check (errors >= 0),
  primary key (day, api)
);

-- ───────────────────────── 최근 호출 이벤트 ─────────────────────────
-- 모니터링 페이지의 최근 호출 내역. Google 콘텐츠(장소명·좌표·리뷰)는 저장하지 않고 API 종류·기능·결과만 남긴다.
create table public.google_api_events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  day         date not null,
  api         text not null,
  feature     text not null default '' check (char_length(feature) <= 60),
  outcome     text not null default 'reserved' check (outcome in ('reserved', 'ok', 'error', 'quota', 'blocked')),
  units       int  not null default 1 check (units between 1 and 10),
  duration_ms int check (duration_ms >= 0),
  error       text check (char_length(error) <= 300),
  created_at  timestamptz not null default now()
);
create index google_api_events_user_idx on public.google_api_events (user_id, created_at desc);
create index google_api_events_day_idx on public.google_api_events (day, api);

-- ───────────────────────── RPC: 호출 예약(원자적 카운터) ─────────────────────────
-- p_*_limit = 0 이면 해당 앱 제한을 적용하지 않는다(공식 Google 한도를 임의로 만들지 않는다).
-- 반환값: allowed, reason, eventId, 일일/분당/전체 카운트와 한도, resetAt.
create or replace function public.reserve_google_api_call(
  p_api text,
  p_feature text default '',
  p_units int default 1,
  p_api_daily int default 0,
  p_user_daily int default 0,
  p_user_minute int default 0,
  p_global_daily int default 0
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'America/Los_Angeles')::date;
  v_minute timestamptz := date_trunc('minute', now());
  v_reset timestamptz := ((now() at time zone 'America/Los_Angeles')::date + 1)::timestamp at time zone 'America/Los_Angeles';
  v_api_calls int;
  v_user_calls int;
  v_minute_calls int;
  v_global_calls int;
  v_allowed boolean := true;
  v_reason text := null;
  v_event uuid;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_units < 1 or p_units > 10 then raise exception 'invalid units' using errcode = '22023'; end if;
  if p_api not in ('maps-js', 'places-search-text', 'places-search-nearby', 'places-get-place') then
    raise exception 'invalid api' using errcode = '22023';
  end if;

  -- UPSERT 의 행 잠금이 동시 예약을 직렬화한다. 같은 사용자·API 요청이 겹쳐도 카운트가 유실되지 않는다.
  insert into public.google_api_usage as u (user_id, day, api, calls)
  values (v_uid, v_day, p_api, p_units)
  on conflict (user_id, day, api) do update set calls = u.calls + excluded.calls
  returning calls into v_api_calls;

  select coalesce(sum(calls), 0)::int into v_user_calls
    from public.google_api_usage where user_id = v_uid and day = v_day;

  insert into public.google_api_usage_minute as m (user_id, minute, api, calls)
  values (v_uid, v_minute, p_api, p_units)
  on conflict (user_id, minute, api) do update set calls = m.calls + excluded.calls;

  select coalesce(sum(calls), 0)::int into v_minute_calls
    from public.google_api_usage_minute where user_id = v_uid and minute = v_minute;

  insert into public.google_api_usage_global as g (day, api, calls)
  values (v_day, p_api, p_units)
  on conflict (day, api) do update set calls = g.calls + excluded.calls;

  select coalesce(sum(calls), 0)::int into v_global_calls
    from public.google_api_usage_global where day = v_day;

  if p_api_daily > 0 and v_api_calls > p_api_daily then
    v_allowed := false; v_reason := 'api-daily';
  elsif p_user_daily > 0 and v_user_calls > p_user_daily then
    v_allowed := false; v_reason := 'user-daily';
  elsif p_user_minute > 0 and v_minute_calls > p_user_minute then
    v_allowed := false; v_reason := 'user-minute';
  elsif p_global_daily > 0 and v_global_calls > p_global_daily then
    v_allowed := false; v_reason := 'global-daily';
  end if;

  -- 차단된 시도는 calls(시도)와 blocked(차단)에 모두 남긴다. 잔여량은 0으로 clamp 해 표시한다.
  if not v_allowed then
    update public.google_api_usage set blocked = blocked + 1
      where user_id = v_uid and day = v_day and api = p_api;
    update public.google_api_usage_global set blocked = blocked + 1
      where day = v_day and api = p_api;
  end if;

  insert into public.google_api_events (user_id, day, api, feature, outcome, units)
  values (v_uid, v_day, p_api, left(coalesce(p_feature, ''), 60),
          case when v_allowed then 'reserved' else 'blocked' end, p_units)
  returning id into v_event;

  return jsonb_build_object(
    'allowed', v_allowed,
    'reason', v_reason,
    'eventId', v_event,
    'day', v_day,
    'resetAt', v_reset,
    'apiCalls', v_api_calls, 'apiLimit', p_api_daily,
    'userCalls', v_user_calls, 'userLimit', p_user_daily,
    'minuteCalls', v_minute_calls, 'minuteLimit', p_user_minute,
    'globalCalls', v_global_calls, 'globalLimit', p_global_daily
  );
end $$;

-- ───────────────────────── RPC: 호출 결과 기록 ─────────────────────────
-- 예약만 하고 끝나면 최근 내역이 reserved 로 남으므로, 성공/오류/할당량 초과를 비동기로 갱신한다.
create or replace function public.finish_google_api_event(
  p_event uuid,
  p_outcome text,
  p_ms int default 0,
  p_error text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_api text;
  v_day date;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_outcome not in ('ok', 'error', 'quota') then raise exception 'invalid outcome' using errcode = '22023'; end if;

  update public.google_api_events
     set outcome = p_outcome, duration_ms = greatest(coalesce(p_ms, 0), 0), error = left(p_error, 300)
   where id = p_event and user_id = v_uid
   returning api, day into v_api, v_day;

  if found and p_outcome in ('error', 'quota') then
    update public.google_api_usage set errors = errors + 1
      where user_id = v_uid and day = v_day and api = v_api;
    update public.google_api_usage_global set errors = errors + 1
      where day = v_day and api = v_api;
  end if;
end $$;

-- ───────────────────────── RLS · 권한 ─────────────────────────
alter table public.google_api_usage        enable row level security;
alter table public.google_api_usage_minute enable row level security;
alter table public.google_api_usage_global enable row level security;
alter table public.google_api_events       enable row level security;

create policy google_api_usage_select on public.google_api_usage
  for select to authenticated using (user_id = (select auth.uid()));
create policy google_api_usage_minute_select on public.google_api_usage_minute
  for select to authenticated using (user_id = (select auth.uid()));
create policy google_api_usage_global_select on public.google_api_usage_global
  for select to authenticated using (true);
create policy google_api_events_select on public.google_api_events
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.google_api_usage, public.google_api_usage_minute,
  public.google_api_usage_global, public.google_api_events from anon, authenticated, public;
grant select on public.google_api_usage, public.google_api_usage_minute,
  public.google_api_usage_global, public.google_api_events to authenticated;

revoke execute on function public.reserve_google_api_call(text, text, int, int, int, int, int) from public, anon;
revoke execute on function public.finish_google_api_event(uuid, text, int, text) from public, anon;
grant execute on function public.reserve_google_api_call(text, text, int, int, int, int, int) to authenticated;
grant execute on function public.finish_google_api_event(uuid, text, int, text) to authenticated;
