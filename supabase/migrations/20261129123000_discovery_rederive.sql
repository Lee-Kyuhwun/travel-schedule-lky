-- 수집 후보의 공개 가격대 태그와, 카테고리 규칙 변경 시 근거를 통째로 다시 계산하는 함수.
-- 왜 필요한가: OSM cuisine/price_range 규칙은 데이터를 다시 받지 않고도 바뀔 수 있다.
--   기존 open 근거를 지우고 새 근거를 한 트랜잭션으로 넣어, 중간에 실패해도 이전 근거가 남게 한다.

alter table public.discovery_places
  add column if not exists price_range text
  check (price_range is null or price_range in ('cheap', 'normal', 'expensive', 'very_expensive'));

create or replace function public.replace_discovery_open_evidence(p_city text, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_count integer;
begin
  -- service role JWT 로만 실행한다. 앱(authenticated)은 근거를 바꿀 수 없다.
  if auth.role() <> 'service_role' then
    raise exception 'service role only' using errcode = '28000';
  end if;
  if p_city is null or p_city not in ('osaka', 'kyoto', 'nara') then
    raise exception 'bad city' using errcode = '22023';
  end if;

  delete from public.discovery_evidence e
  using public.discovery_places p
  where e.place_key = p.place_key
    and p.city = p_city
    and e.source_kind = 'open';

  insert into public.discovery_evidence
    (place_key, category, source_label, source_url, publisher, source_kind, published_at, checked_at, claim)
  select x.place_key, x.category, x.source_label, x.source_url, x.publisher, x.source_kind,
         x.published_at, x.checked_at, x.claim
  from jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as x(
    place_key text, category text, source_label text, source_url text,
    publisher text, source_kind text, published_at date, checked_at date, claim text
  )
  where x.source_kind = 'open'
  on conflict (place_key, category, source_url) do update
    set claim = excluded.claim, checked_at = excluded.checked_at;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.replace_discovery_open_evidence(text, jsonb) from public, anon, authenticated;
grant execute on function public.replace_discovery_open_evidence(text, jsonb) to service_role;
