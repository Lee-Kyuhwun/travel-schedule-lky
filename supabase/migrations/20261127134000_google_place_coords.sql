-- Google Places API에서 허용되는 좌표 캐시.
-- 공식 Service Specific Terms 15.3: Places API의 latitude/longitude는 최대 30일까지 캐시할 수 있다.
-- 이름·주소·평점·리뷰·사진 URL·검색 결과는 저장하지 않는다(장소 ID는 별도로 기간 제한 없이 저장 가능).
create table if not exists public.google_place_coords (
  place_id   text primary key,
  lat        double precision not null,
  lng        double precision not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint google_place_coords_id_len check (char_length(place_id) between 1 and 300),
  constraint google_place_coords_lat check (lat between -90 and 90),
  constraint google_place_coords_lng check (lng between -180 and 180),
  constraint google_place_coords_ttl check (expires_at > fetched_at),
  constraint google_place_coords_max_ttl check (expires_at <= fetched_at + interval '30 days')
);
create index if not exists google_place_coords_expires_idx on public.google_place_coords (expires_at);

alter table public.google_place_coords enable row level security;
-- 좌표는 Google 콘텐츠 중 캐시가 허용된 필드다. 만료된 행은 읽기 정책에서도 숨긴다.
create policy google_place_coords_select on public.google_place_coords
  for select to authenticated using (expires_at > now());

revoke all on public.google_place_coords from anon, authenticated, public;
grant select on public.google_place_coords to authenticated;

-- 앱은 좌표만 batch upsert한다. 임의의 이름/평점을 캐시에 넣지 못하도록 컬럼 자체를 두지 않는다.
-- 30일 상한은 테이블 CHECK와 이 함수의 expires_at 계산 양쪽에서 강제한다.
create or replace function public.upsert_google_place_coords(p_items jsonb)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item jsonb;
  v_id text;
  v_lat double precision;
  v_lng double precision;
  v_count int := 0;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'items must be an array' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'too many items' using errcode = '22023'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    -- 타입이 잘못된 항목은 전체 batch를 실패시키지 않고 건너뛴다.
    if jsonb_typeof(v_item) <> 'object' then continue; end if;
    if coalesce(jsonb_typeof(v_item->'place_id'), 'null') <> 'string'
       or coalesce(jsonb_typeof(v_item->'lat'), 'null') <> 'number'
       or coalesce(jsonb_typeof(v_item->'lng'), 'null') <> 'number' then continue; end if;

    v_id := v_item->>'place_id';
    v_lat := (v_item->>'lat')::double precision;
    v_lng := (v_item->>'lng')::double precision;
    if char_length(v_id) < 1 or char_length(v_id) > 300
       or v_lat < -90 or v_lat > 90
       or v_lng < -180 or v_lng > 180 then continue; end if;

    insert into public.google_place_coords as c (place_id, lat, lng, fetched_at, expires_at)
    values (v_id, v_lat, v_lng, now(), now() + interval '30 days')
    on conflict (place_id) do update
      set lat = excluded.lat,
          lng = excluded.lng,
          fetched_at = excluded.fetched_at,
          expires_at = excluded.expires_at;
    v_count := v_count + 1;
  end loop;

  -- 오래된 행은 한 번에 최대 500개만 지워 write latency를 제한한다.
  delete from public.google_place_coords
   where ctid in (
     select ctid from public.google_place_coords
      where expires_at < now() - interval '1 day'
      limit 500
   );

  return v_count;
end $$;

revoke execute on function public.upsert_google_place_coords(jsonb) from public, anon;
grant execute on function public.upsert_google_place_coords(jsonb) to authenticated;

-- 테스트/운영 점검용. 만료된 좌표를 명시적으로 정리한다.
create or replace function public.prune_google_place_coords(p_limit int default 500)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit int := greatest(1, least(coalesce(p_limit, 500), 2000));
  v_count int;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  delete from public.google_place_coords
   where ctid in (
     select ctid from public.google_place_coords
      where expires_at < now() - interval '1 day'
      limit v_limit
   );
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.prune_google_place_coords(int) from public, anon;
grant execute on function public.prune_google_place_coords(int) to authenticated;
