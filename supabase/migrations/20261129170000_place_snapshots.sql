-- Google API 한도·장애·30일 좌표 캐시 만료 뒤에도 저장된 일정/보관함을 열 수 있게 한다.
--
-- 왜 새 테이블인가:
--   places 는 Google Place ID 식별자만 보관하고(정책상 무기한 저장 가능), 이름·주소·좌표는
--   Google 콘텐츠라 장기 저장하지 않는다. 그래서 한도가 소진되거나 google_place_coords 가
--   만료되면 일정 행은 남아도 지도 핀·상세 카드가 사라졌다.
--   place_snapshots 는 사용자가 소유하거나 OSM/직접 입력으로 정당하게 확보한 값만
--   사용자별로 저장한다. Google 이름·주소·평점·사진은 여기에 넣지 않는다.
--
-- 읽기/쓰기: 로그인 사용자는 자기 행만 읽고 쓴다. 다른 사용자의 스냅샷을 덮어쓰지 않는다.
-- 좌표 출처: osm, geoapify, user, curated, import 만 허용한다. 'google' 은 CHECK 로 막는다.
-- 위치 미확인: lat/lng 는 둘 다 NULL 이거나 둘 다 값이 있어야 한다. 좌표를 지어내지 않는다.

create table if not exists public.place_snapshots (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  place_id   uuid not null references public.places(id) on delete cascade,
  name       text check (name is null or char_length(name) between 1 and 120),
  address    text check (address is null or char_length(address) between 1 and 300),
  lat        double precision check (lat between -90 and 90),
  lng        double precision check (lng between -180 and 180),
  category   text check (category in ('restaurant','cafe','bar','bakery','shopping','sight','lodging','airport','supermarket')),
  source     text not null check (source in ('osm','geoapify','user','curated','import')),
  updated_at timestamptz not null default now(),
  primary key (user_id, place_id),
  constraint place_snapshots_coord_pair check ((lat is null) = (lng is null))
);

create index if not exists place_snapshots_place_idx on public.place_snapshots (place_id);

alter table public.place_snapshots enable row level security;

drop policy if exists place_snapshots_own on public.place_snapshots;
create policy place_snapshots_own on public.place_snapshots for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.place_snapshots from anon, public;
grant select, insert, update, delete on public.place_snapshots to authenticated;

comment on table public.place_snapshots is
  '사용자별 장소 스냅샷. OSM/직접 입력/편집 데이터만 저장하며 Google 이름·주소·좌표는 저장하지 않는다.';
comment on column public.place_snapshots.source is
  '스냅샷 값의 출처. google 은 CHECK 로 금지한다.';

-- custom 장소는 좌표가 없어도 저장할 수 있다(위치 미확인). Google 행은 계속 Place ID 만 가진다.
alter table public.places drop constraint if exists places_shape;
alter table public.places add constraint places_shape check (
  (provider = 'google' and provider_place_id is not null and owner_id is null
     and name is null and address is null and lat is null and lng is null and category is null)
  or
  (provider = 'custom' and provider_place_id is null and owner_id is not null
     and name is not null
     and ((lat is null and lng is null) or (lat is not null and lng is not null)))
);

-- ───────────────────────── RPC: 사용자 스냅샷 저장 ─────────────────────────
-- Google Place ID 또는 custom:uuid 를 받아 places.id 로 해석한다. custom 은 소유자만 인정한다.
-- 이미 있는 값은 NULL 이 아닌 새 값으로만 갱신해, 부분 업데이트가 기존 이름/좌표를 지우지 않게 한다.
create or replace function public.save_place_snapshots(p_items jsonb)
returns int
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_item  jsonb;
  v_key   text;
  v_place uuid;
  v_name  text;
  v_addr  text;
  v_lat   double precision;
  v_lng   double precision;
  v_cat   text;
  v_src   text;
  v_count int := 0;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(p_items) <> 'array' then raise exception 'items must be an array' using errcode = '22023'; end if;
  if jsonb_array_length(p_items) > 100 then raise exception 'too many items' using errcode = '22023'; end if;

  for v_item in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(v_item) <> 'object' then continue; end if;
    v_key := v_item->>'placeId';
    v_src := v_item->>'source';
    if v_key is null or v_key = '' or v_src is null then continue; end if;
    -- Google 좌표/이름은 장기 저장 금지. 허용된 출처만 받는다.
    if v_src not in ('osm', 'geoapify', 'user', 'curated', 'import') then continue; end if;

    if v_key like 'custom:%' then
      select p.id into v_place from public.places p
       where p.provider = 'custom' and p.owner_id = v_uid
         and ('custom:' || p.id::text) = v_key;
    else
      select p.id into v_place from public.places p
       where p.provider = 'google' and p.provider_place_id = v_key;
    end if;
    if v_place is null then continue; end if;

    v_name := nullif(btrim(coalesce(v_item->>'name', '')), '');
    v_addr := nullif(btrim(coalesce(v_item->>'address', '')), '');
    v_cat  := nullif(v_item->>'category', '');
    if v_name is not null and char_length(v_name) > 120 then continue; end if;
    if v_addr is not null and char_length(v_addr) > 300 then continue; end if;
    if v_cat is not null and v_cat not in ('restaurant','cafe','bar','bakery','shopping','sight','lodging','airport','supermarket') then continue; end if;

    v_lat := null; v_lng := null;
    if coalesce(jsonb_typeof(v_item->'lat'), 'null') = 'number'
       and coalesce(jsonb_typeof(v_item->'lng'), 'null') = 'number' then
      v_lat := (v_item->>'lat')::double precision;
      v_lng := (v_item->>'lng')::double precision;
      if v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180 then continue; end if;
    elsif coalesce(jsonb_typeof(v_item->'lat'), 'null') <> 'null'
       or coalesce(jsonb_typeof(v_item->'lng'), 'null') <> 'null' then
      continue; -- 한쪽 좌표만 온 항목은 버린다
    end if;

    insert into public.place_snapshots as s (user_id, place_id, name, address, lat, lng, category, source, updated_at)
    values (v_uid, v_place, v_name, v_addr, v_lat, v_lng, v_cat, v_src, now())
    on conflict (user_id, place_id) do update
      set name       = coalesce(excluded.name, s.name),
          address    = coalesce(excluded.address, s.address),
          lat        = coalesce(excluded.lat, s.lat),
          lng        = coalesce(excluded.lng, s.lng),
          category   = coalesce(excluded.category, s.category),
          source     = excluded.source,
          updated_at = now();
    v_count := v_count + 1;
  end loop;

  return v_count;
end $$;

revoke execute on function public.save_place_snapshots(jsonb) from public, anon;
grant execute on function public.save_place_snapshots(jsonb) to authenticated;

-- ───────────────────────── RPC: 직접 등록 장소 ─────────────────────────
-- Google에 없는 장소를 사용자가 직접 등록한다. 좌표가 없으면 '위치 미확인'으로 저장하고,
-- 지도 핀은 그리지 않는다(좌표를 추측하지 않는다). 앱은 custom:<uuid> 를 placeId 로 쓴다.
create or replace function public.create_custom_place(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_id    uuid;
  v_name  text;
  v_addr  text;
  v_lat   double precision;
  v_lng   double precision;
  v_cat   text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  v_name := nullif(btrim(coalesce(p->>'name', '')), '');
  if v_name is null or char_length(v_name) > 120 then
    raise exception 'name is required' using errcode = '22023';
  end if;
  v_addr := nullif(btrim(coalesce(p->>'address', '')), '');
  if v_addr is not null and char_length(v_addr) > 300 then
    raise exception 'address too long' using errcode = '22023';
  end if;
  v_cat := nullif(p->>'category', '');
  if v_cat is not null and v_cat not in ('restaurant','cafe','bar','bakery','shopping','sight','lodging','airport','supermarket') then
    raise exception 'bad category' using errcode = '22023';
  end if;

  if coalesce(jsonb_typeof(p->'lat'), 'null') = 'number'
     and coalesce(jsonb_typeof(p->'lng'), 'null') = 'number' then
    v_lat := (p->>'lat')::double precision;
    v_lng := (p->>'lng')::double precision;
    if v_lat < -90 or v_lat > 90 or v_lng < -180 or v_lng > 180 then
      raise exception 'bad coordinate' using errcode = '22023';
    end if;
  elsif coalesce(jsonb_typeof(p->'lat'), 'null') <> 'null'
     or coalesce(jsonb_typeof(p->'lng'), 'null') <> 'null' then
    raise exception 'lat and lng must be provided together' using errcode = '22023';
  end if;

  insert into public.places (provider, owner_id, name, address, lat, lng, category)
  values ('custom', v_uid, v_name, v_addr, v_lat, v_lng, v_cat)
  returning id into v_id;

  -- custom 장소는 사용자가 직접 입력한 값이므로 곧바로 사용자 스냅샷으로 남긴다.
  -- 이후 Google 이 완전히 중단돼도 이름·좌표(입력한 경우)를 DB 에서 읽어 마커를 그릴 수 있다.
  insert into public.place_snapshots (user_id, place_id, name, address, lat, lng, category, source)
  values (v_uid, v_id, v_name, v_addr, v_lat, v_lng, v_cat, 'user')
  on conflict (user_id, place_id) do update
    set name = excluded.name, address = excluded.address, lat = excluded.lat,
        lng = excluded.lng, category = excluded.category, source = 'user', updated_at = now();

  return jsonb_build_object('placeId', 'custom:' || v_id::text, 'id', v_id);
end $$;

revoke execute on function public.create_custom_place(jsonb) from public, anon;
grant execute on function public.create_custom_place(jsonb) to authenticated;

-- ───────────────────────── save_trip: custom 장소 지원 ─────────────────────────
-- 직전 정의(20261128200000_shopping_source.sql)와 같고, placeId 가 custom:<uuid> 인 행을
-- 소유자 확인 후 연결한다. 알 수 없는 placeId 는 조용히 버리지 않고 트랜잭션을 실패시킨다.
create or replace function public.save_trip(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid   uuid := auth.uid();
  v_trip  uuid := (p->>'id')::uuid;
  v_start date := (p->>'start')::date;
  v_end   date := (p->>'end')::date;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if jsonb_typeof(p->'days') <> 'array' or jsonb_array_length(p->'days') <> (v_end - v_start + 1) then
    raise exception 'days does not match trip period' using errcode = '22023';
  end if;

  insert into public.trips (id, user_id, name, city, country, start_date, end_date)
  values (v_trip, v_uid, p->>'name', coalesce(p->>'city', ''), nullif(p->>'country', ''), v_start, v_end)
  on conflict (id) do update
    set name = excluded.name, city = excluded.city, country = excluded.country,
        start_date = excluded.start_date, end_date = excluded.end_date
    where public.trips.user_id = v_uid;
  if not found then raise exception 'trip not owned by caller' using errcode = '42501'; end if;

  -- 참조할 Google 장소 식별자 행을 보장한다. custom: 행은 이미 places 에 있으므로 제외.
  insert into public.places (provider, provider_place_id)
  select distinct 'google', x.pid from (
    select it->>'placeId' as pid
      from jsonb_array_elements(p->'days') d, jsonb_array_elements(d) it
    union all
    select s->>'placeId' from jsonb_array_elements(coalesce(p->'stays', '[]'::jsonb)) s
  ) x
  where x.pid is not null and x.pid <> '' and x.pid not like 'custom:%'
  on conflict (provider, provider_place_id) do nothing;

  -- 일정/숙소의 placeId 가 전부 해석되는지 먼저 확인한다. 하나라도 없으면 전체 롤백.
  if exists (
    select 1 from jsonb_array_elements(p->'days') d, jsonb_array_elements(d) it
    where it->>'kind' = 'place' and not exists (
      select 1 from public.places pl
      where (pl.provider = 'google' and pl.provider_place_id = it->>'placeId')
         or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = it->>'placeId')
    )
  ) then
    raise exception 'unknown place in itinerary' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p->'stays', '[]'::jsonb)) s
    where not exists (
      select 1 from public.places pl
      where (pl.provider = 'google' and pl.provider_place_id = s->>'placeId')
         or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = s->>'placeId')
    )
  ) then
    raise exception 'unknown place in stays' using errcode = '22023';
  end if;

  -- ponytail: 자식 행은 지우고 다시 넣는다(행의 created_at 이 갱신됨). 행 단위 이력이 필요해지면 upsert+차집합 삭제로 바꿀 것.
  delete from public.itinerary_items where trip_id = v_trip;
  insert into public.itinerary_items (id, trip_id, day_index, position, kind, place_id, alias, visit_time, stay_minutes, memo)
  select (i.it->>'id')::uuid, v_trip, (d.ord - 1)::int, (i.ord - 1)::int, i.it->>'kind', pl.id,
         case when i.it->>'kind' = 'place' then nullif(i.it->>'alias', '') end,
         case when i.it->>'kind' = 'place' then nullif(i.it->>'time', '')::time end,
         case when i.it->>'kind' = 'place' then (i.it->>'stay')::int end,
         case when i.it->>'kind' = 'memo' then i.it->>'text' else nullif(i.it->>'memo', '') end
  from jsonb_array_elements(p->'days') with ordinality d(val, ord)
  cross join lateral jsonb_array_elements(d.val) with ordinality i(it, ord)
  left join public.places pl
    on i.it->>'kind' = 'place' and (
      (pl.provider = 'google' and pl.provider_place_id = i.it->>'placeId')
      or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = i.it->>'placeId')
    );

  delete from public.flights where trip_id = v_trip;
  insert into public.flights (id, trip_id, position, flight_no, from_code, dep_date, dep_time, to_code, arr_date, arr_time)
  select (f.val->>'id')::uuid, v_trip, (f.ord - 1)::int, f.val->>'no', f.val->>'from',
         (f.val->>'depDate')::date, (f.val->>'depTime')::time, f.val->>'to', (f.val->>'arrDate')::date, (f.val->>'arrTime')::time
  from jsonb_array_elements(coalesce(p->'flights', '[]'::jsonb)) with ordinality f(val, ord);

  delete from public.stays where trip_id = v_trip;
  insert into public.stays (id, trip_id, position, place_id, alias, check_in, check_out, day_indexes)
  select (s.val->>'id')::uuid, v_trip, (s.ord - 1)::int, pl.id, nullif(s.val->>'alias', ''),
         (s.val->>'checkIn')::date, (s.val->>'checkOut')::date,
         coalesce(array(select (x)::int from jsonb_array_elements_text(coalesce(s.val->'days', '[]'::jsonb)) x), '{}')
  from jsonb_array_elements(coalesce(p->'stays', '[]'::jsonb)) with ordinality s(val, ord)
  join public.places pl on
    (pl.provider = 'google' and pl.provider_place_id = s.val->>'placeId')
    or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = s.val->>'placeId');

  delete from public.checklist_items where trip_id = v_trip;
  insert into public.checklist_items (id, trip_id, position, text, done)
  select (c.val->>'id')::uuid, v_trip, (c.ord - 1)::int, c.val->>'text', coalesce((c.val->>'done')::boolean, false)
  from jsonb_array_elements(coalesce(p->'checklist', '[]'::jsonb)) with ordinality c(val, ord);

  delete from public.shopping_items where trip_id = v_trip;
  insert into public.shopping_items (id, trip_id, position, text, done, qty, image,
    price_yen, price_mode, tax_rate, tax_free, tax_free_counter, store, purchased_on, memo, refund_fee_pct,
    source_url, source_label, use_for)
  select (sh.val->>'id')::uuid, v_trip, (sh.ord - 1)::int, sh.val->>'text',
         coalesce((sh.val->>'done')::boolean, false),
         (sh.val->>'qty')::int,
         nullif(sh.val->>'image', ''),
         (sh.val->>'price')::int,
         nullif(sh.val->>'priceMode', ''),
         (sh.val->>'taxRate')::numeric,
         (sh.val->>'taxFree')::boolean,
         nullif(sh.val->>'taxFreeCounter', ''),
         nullif(sh.val->>'store', ''),
         (sh.val->>'purchasedOn')::date,
         nullif(sh.val->>'memo', ''),
         (sh.val->>'refundFeePct')::numeric,
         nullif(sh.val->>'sourceUrl', ''),
         nullif(sh.val->>'sourceLabel', ''),
         nullif(sh.val->>'useFor', '')
  from jsonb_array_elements(coalesce(p->'shopping', '[]'::jsonb)) with ordinality sh(val, ord);

  delete from public.expenses where trip_id = v_trip;
  insert into public.expenses (id, trip_id, position, spent_on, title, amount, currency)
  select (e.val->>'id')::uuid, v_trip, (e.ord - 1)::int, (e.val->>'date')::date, e.val->>'title',
         (e.val->>'amount')::numeric, e.val->>'currency'
  from jsonb_array_elements(coalesce(p->'expenses', '[]'::jsonb)) with ordinality e(val, ord);
end $$;

-- ───────────────────────── save_library: custom 장소 지원 ─────────────────────────
create or replace function public.save_library(p_vault jsonb, p_collections jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '28000'; end if;

  -- 같은 장소가 두 번 들어와도 첫 항목만 남긴다.
  p_vault := coalesce((
    select jsonb_agg(q.val order by q.ord)
    from (select distinct on (t.val->>'placeId') t.val, t.ord
          from jsonb_array_elements(p_vault) with ordinality t(val, ord)
          order by t.val->>'placeId', t.ord) q), '[]'::jsonb);

  insert into public.places (provider, provider_place_id)
  select distinct 'google', v->>'placeId' from jsonb_array_elements(p_vault) v
  where coalesce(v->>'placeId', '') <> '' and v->>'placeId' not like 'custom:%'
  on conflict (provider, provider_place_id) do nothing;

  -- 보관함 placeId 가 전부 해석되는지 확인한다. 모르는 ID 는 조용히 사라지지 않게 실패.
  if exists (
    select 1 from jsonb_array_elements(p_vault) v
    where not exists (
      select 1 from public.places pl
      where (pl.provider = 'google' and pl.provider_place_id = v->>'placeId')
         or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = v->>'placeId')
    )
  ) then
    raise exception 'unknown place in vault' using errcode = '22023';
  end if;

  insert into public.saved_places (user_id, place_id, alias, note, position)
  select v_uid, pl.id, nullif(v.val->>'alias', ''), nullif(v.val->>'note', ''), (v.ord - 1)::int
  from jsonb_array_elements(p_vault) with ordinality v(val, ord)
  join public.places pl on
    (pl.provider = 'google' and pl.provider_place_id = v.val->>'placeId')
    or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = v.val->>'placeId')
  on conflict (user_id, place_id) do update
    set alias = excluded.alias, note = excluded.note, position = excluded.position;

  delete from public.saved_places sp
  where sp.user_id = v_uid
    and not exists (
      select 1 from jsonb_array_elements(p_vault) v
      join public.places pl on
        (pl.provider = 'google' and pl.provider_place_id = v->>'placeId')
        or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = v->>'placeId')
      where pl.id = sp.place_id);

  delete from public.collections c
  where c.user_id = v_uid
    and c.id not in (select (x->>'id')::uuid from jsonb_array_elements(p_collections) x);

  insert into public.collections (id, user_id, name, position)
  select (c.val->>'id')::uuid, v_uid, c.val->>'name', (c.ord - 1)::int
  from jsonb_array_elements(p_collections) with ordinality c(val, ord)
  on conflict (id) do update set name = excluded.name, position = excluded.position
    where public.collections.user_id = v_uid;

  delete from public.collection_places cp using public.collections c
  where cp.collection_id = c.id and c.user_id = v_uid;

  insert into public.collection_places (collection_id, saved_place_id)
  select distinct (c.val->>'id')::uuid, sp.id
  from jsonb_array_elements(p_collections) c(val)
  cross join lateral jsonb_array_elements_text(coalesce(c.val->'placeIds', '[]'::jsonb)) pid
  join public.places pl on
    (pl.provider = 'google' and pl.provider_place_id = pid)
    or (pl.provider = 'custom' and pl.owner_id = v_uid and ('custom:' || pl.id::text) = pid)
  join public.saved_places sp on sp.place_id = pl.id and sp.user_id = v_uid;
end $$;

-- ───────────────────────── 기존 데이터 백필 (Google 호출 없음) ─────────────────────────
-- 1) custom 장소는 사용자가 소유한 값이므로 그대로 스냅샷에 복사한다.
insert into public.place_snapshots (user_id, place_id, name, address, lat, lng, category, source)
select owner_id, id, name, address, lat, lng, category, 'user'
from public.places
where provider = 'custom' and owner_id is not null
on conflict (user_id, place_id) do nothing;

-- 2) 아직 유효한 30일 Google 좌표가 있고, 100m 안에 OSM 카탈로그 장소가 있으면
--    OSM 이름·좌표를 스냅샷으로 남긴다. Google 좌표 자체는 복사하지 않는다.
insert into public.place_snapshots (user_id, place_id, name, lat, lng, category, source)
select distinct on (ref.user_id, ref.place_id)
  ref.user_id, ref.place_id, d.name_ko, d.lat, d.lng,
  case d.kind
    when 'food' then 'restaurant'
    when 'cafe' then 'cafe'
    when 'dessert' then 'cafe'
    when 'sight' then 'sight'
    when 'shopping' then 'shopping'
    else null
  end,
  'osm'
from (
  select tr.user_id, ii.place_id
  from public.itinerary_items ii
  join public.trips tr on tr.id = ii.trip_id
  where ii.place_id is not null
  union
  select sp.user_id, sp.place_id from public.saved_places sp
) ref
join public.places p on p.id = ref.place_id and p.provider = 'google'
join public.google_place_coords c
  on c.place_id = p.provider_place_id and c.expires_at > now()
join lateral (
  select dp.*
  from public.discovery_places dp
  where dp.active
    and abs(dp.lat - c.lat) < 0.0009
    and abs(dp.lng - c.lng) < 0.0009
  order by (dp.lat - c.lat) * (dp.lat - c.lat) + (dp.lng - c.lng) * (dp.lng - c.lng)
  limit 1
) d on true
on conflict (user_id, place_id) do nothing;

-- 3) 좌표는 없어도 사용자가 입력한 별칭이 있으면 이름만 스냅샷에 남긴다.
--    이미 OSM 이름이 있으면 덮어쓰지 않는다. 좌표가 없으므로 지도 핀은 그리지 않는다.
insert into public.place_snapshots (user_id, place_id, name, source)
select distinct on (ref.user_id, ref.place_id) ref.user_id, ref.place_id, ref.alias, 'user'
from (
  select tr.user_id, ii.place_id, ii.alias
  from public.itinerary_items ii
  join public.trips tr on tr.id = ii.trip_id
  where ii.place_id is not null and nullif(btrim(ii.alias), '') is not null
  union
  select sp.user_id, sp.place_id, sp.alias
  from public.saved_places sp
  where nullif(btrim(sp.alias), '') is not null
) ref
on conflict (user_id, place_id) do update
  set name = coalesce(public.place_snapshots.name, excluded.name),
      updated_at = now();
