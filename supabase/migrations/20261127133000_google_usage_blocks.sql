-- Google 429/OVER_QUERY_LIMIT 차단 상태를 프로젝트 전체에 공유한다.
-- 브라우저 localStorage 만 쓰면 다른 브라우저가 같은 429를 한 번 더 맞는다.
-- API별 차단 행을 두고, reserve가 Google 호출 전에 원자적으로 확인한다.
create table if not exists public.google_api_blocks (
  api           text primary key check (api in ('maps-js', 'places-search-text', 'places-search-nearby', 'places-get-place')),
  blocked_until timestamptz not null,
  reason        text not null default 'quota' check (char_length(reason) <= 40),
  updated_at    timestamptz not null default now()
);
alter table public.google_api_blocks enable row level security;
create policy google_api_blocks_select on public.google_api_blocks
  for select to authenticated using (true);
revoke all on public.google_api_blocks from anon, authenticated, public;
grant select on public.google_api_blocks to authenticated;

-- 8인자 예약 함수를 차단 확인 + 차단 결과 기록까지 포함해 교체한다.
drop function if exists public.reserve_google_api_call(text, text, int, int, int, int, int, int);

create or replace function public.reserve_google_api_call(
  p_api text,
  p_feature text default '',
  p_units int default 1,
  p_api_daily int default 0,
  p_user_daily int default 0,
  p_user_minute int default 0,
  p_global_daily int default 0,
  p_api_minute int default 0
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_day date := (now() at time zone 'America/Los_Angeles')::date;
  v_minute timestamptz := date_trunc('minute', now());
  v_reset timestamptz := ((now() at time zone 'America/Los_Angeles')::date + 1)::timestamp at time zone 'America/Los_Angeles';
  v_api_calls int;
  v_api_minute_calls int;
  v_user_calls int;
  v_minute_calls int;
  v_global_calls int;
  v_allowed boolean := true;
  v_reason text := null;
  v_event uuid;
  v_blocked_until timestamptz;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_units < 1 or p_units > 10 then raise exception 'invalid units' using errcode = '22023'; end if;
  if p_api not in ('maps-js', 'places-search-text', 'places-search-nearby', 'places-get-place') then
    raise exception 'invalid api' using errcode = '22023';
  end if;

  -- 다른 브라우저/사용자가 기록한 429 차단. Google 호출 전에 원자적으로 거부한다.
  select blocked_until into v_blocked_until
    from public.google_api_blocks
   where api = p_api and blocked_until > now();
  if found then
    insert into public.google_api_events (user_id, day, api, feature, outcome, units)
    values (v_uid, v_day, p_api, left(coalesce(p_feature, ''), 60), 'blocked', p_units)
    returning id into v_event;
    return jsonb_build_object(
      'allowed', false, 'reason', 'quota-block', 'eventId', v_event,
      'day', v_day, 'resetAt', v_blocked_until,
      'apiCalls', 0, 'apiLimit', p_api_daily,
      'apiMinuteCalls', 0, 'apiMinuteLimit', p_api_minute,
      'userCalls', 0, 'userLimit', p_user_daily,
      'minuteCalls', 0, 'minuteLimit', p_user_minute,
      'globalCalls', 0, 'globalLimit', p_global_daily
    );
  end if;

  insert into public.google_api_usage as u (user_id, day, api, calls)
  values (v_uid, v_day, p_api, p_units)
  on conflict (user_id, day, api) do update set calls = u.calls + excluded.calls
  returning calls into v_api_calls;

  select coalesce(sum(calls), 0)::int into v_user_calls
    from public.google_api_usage where user_id = v_uid and day = v_day;

  insert into public.google_api_usage_minute as m (user_id, minute, api, calls)
  values (v_uid, v_minute, p_api, p_units)
  on conflict (user_id, minute, api) do update set calls = m.calls + excluded.calls
  returning calls into v_api_minute_calls;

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
  elsif p_api_minute > 0 and v_api_minute_calls > p_api_minute then
    v_allowed := false; v_reason := 'api-minute';
  elsif p_user_minute > 0 and v_minute_calls > p_user_minute then
    v_allowed := false; v_reason := 'user-minute';
  elsif p_global_daily > 0 and v_global_calls > p_global_daily then
    v_allowed := false; v_reason := 'global-daily';
  end if;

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
    'apiMinuteCalls', v_api_minute_calls, 'apiMinuteLimit', p_api_minute,
    'userCalls', v_user_calls, 'userLimit', p_user_daily,
    'minuteCalls', v_minute_calls, 'minuteLimit', p_user_minute,
    'globalCalls', v_global_calls, 'globalLimit', p_global_daily
  );
end $$;

revoke execute on function public.reserve_google_api_call(text, text, int, int, int, int, int, int) from public, anon;
grant execute on function public.reserve_google_api_call(text, text, int, int, int, int, int, int) to authenticated;

-- 호출 결과가 quota 이면 API 차단 행을 남긴다. 분당 429는 1분, 그 외는 태평양 자정.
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
  v_until timestamptz;
  v_per_minute boolean;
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

  if found and p_outcome = 'quota' then
    v_per_minute := coalesce(p_error, '') ~* '(per minute|per second|rate limit)'
                    and coalesce(p_error, '') !~* '(per day|daily)';
    v_until := case
      when v_per_minute then now() + interval '1 minute'
      else ((now() at time zone 'America/Los_Angeles')::date + 1)::timestamp at time zone 'America/Los_Angeles'
    end;
    insert into public.google_api_blocks as b (api, blocked_until, reason, updated_at)
    values (v_api, v_until, 'quota', now())
    on conflict (api) do update
      set blocked_until = greatest(b.blocked_until, excluded.blocked_until),
          reason = excluded.reason,
          updated_at = now();
  end if;
end $$;

revoke execute on function public.finish_google_api_event(uuid, text, int, text) from public, anon;
grant execute on function public.finish_google_api_event(uuid, text, int, text) to authenticated;
