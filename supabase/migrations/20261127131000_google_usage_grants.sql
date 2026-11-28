-- Google 사용량 테이블의 쓰기 권한을 RPC로만 제한한다.
-- Supabase는 public 스키마의 새 테이블에 authenticated 기본 권한을 줄 수 있으므로,
-- select 만 남기고 insert/update/delete 권한을 명시적으로 회수한다(RLS와 이중 방어).
revoke all on public.google_api_usage, public.google_api_usage_minute,
  public.google_api_usage_global, public.google_api_events from anon, authenticated, public;
grant select on public.google_api_usage, public.google_api_usage_minute,
  public.google_api_usage_global, public.google_api_events to authenticated;

revoke execute on function public.reserve_google_api_call(text, text, int, int, int, int, int) from public, anon;
revoke execute on function public.finish_google_api_event(uuid, text, int, text) from public, anon;
grant execute on function public.reserve_google_api_call(text, text, int, int, int, int, int) to authenticated;
grant execute on function public.finish_google_api_event(uuid, text, int, text) to authenticated;
