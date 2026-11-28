-- API별 분당 한도를 추가한다. 기존 7인자 함수는 8인자 함수로 교체한다.
-- p_api_minute = 0 이면 해당 API의 분당 앱 제한 없음. 사용자 전체 분당(p_user_minute)과 별개다.
drop function if exists public.reserve_google_api_call(text, text, int, int, int, int, int);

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
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_units < 1 or p_units > 10 then raise exception 'invalid units' using errcode = '22023'; end if;
  if p_api not in ('maps-js', 'places-search-text', 'places-search-nearby', 'places-get-place') then
    raise exception 'invalid api' using errcode = '22023';
  end if;

  insert into public.google_api_usage as u (user_id, day, api, calls)
  values (v_uid, v_day, p_api, p_units)
  on conflict (user_id, day, api) do update set calls = u.calls + excluded.calls
  returning calls into v_api_calls;

  select coalesce(sum(calls), 0)::int into v_user_calls
    from public.google_api_usage where user_id = v_uid and day = v_day;

  -- 같은 API의 이번 분 카운터 (API별 분당 제한)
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
