-- 사올 것 리스트에 편의점 도감의 원본 링크·출처·현지/한국 구분을 추가한다.
-- 모두 NULL 허용이라 기존 행과 이전 앱 버전은 그대로 호환된다.
-- source_url 은 https만 허용해 javascript: 같은 스킴이 목록 링크로 들어오지 않게 한다.

alter table public.shopping_items
  add column if not exists source_url text,
  add column if not exists source_label text,
  add column if not exists use_for text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shopping_items_source_url_check') then
    alter table public.shopping_items
      add constraint shopping_items_source_url_check check (source_url is null or (char_length(source_url) between 1 and 1000 and source_url ~ '^https://'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shopping_items_source_label_check') then
    alter table public.shopping_items
      add constraint shopping_items_source_label_check check (source_label is null or char_length(source_label) between 1 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shopping_items_use_for_check') then
    alter table public.shopping_items
      add constraint shopping_items_use_for_check check (use_for is null or use_for in ('eat', 'bring'));
  end if;
end $$;

comment on column public.shopping_items.source_url is '상품 정보를 확인한 공식 원본 페이지(https)';
comment on column public.shopping_items.source_label is '원본 페이지 표시 이름';
comment on column public.shopping_items.use_for is 'eat=현지에서 먹기, bring=한국에 가져오기, null=미지정';

-- save_trip 재정의: 직전 정의 + 쇼핑 원본 링크/구분 저장. create or replace 라 실행 권한은 유지된다.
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

  -- 참조할 Google 장소 식별자 행을 보장 (이미 있으면 그대로)
  insert into public.places (provider, provider_place_id)
  select distinct 'google', x.pid from (
    select it->>'placeId' as pid
      from jsonb_array_elements(p->'days') d, jsonb_array_elements(d) it
    union all
    select s->>'placeId' from jsonb_array_elements(coalesce(p->'stays', '[]'::jsonb)) s
  ) x
  where x.pid is not null and x.pid <> ''
  on conflict (provider, provider_place_id) do nothing;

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
    on i.it->>'kind' = 'place' and pl.provider = 'google' and pl.provider_place_id = i.it->>'placeId';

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
  join public.places pl on pl.provider = 'google' and pl.provider_place_id = s.val->>'placeId';

  delete from public.checklist_items where trip_id = v_trip;
  insert into public.checklist_items (id, trip_id, position, text, done)
  select (c.val->>'id')::uuid, v_trip, (c.ord - 1)::int, c.val->>'text', coalesce((c.val->>'done')::boolean, false)
  from jsonb_array_elements(coalesce(p->'checklist', '[]'::jsonb)) with ordinality c(val, ord);

  -- 사올 것: 선택 필드는 없으면 NULL. 파생 금액은 저장하지 않는다.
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
