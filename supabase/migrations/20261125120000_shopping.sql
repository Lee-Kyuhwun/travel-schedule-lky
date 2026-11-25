-- 사올 것(쇼핑) 목록: 준비물(checklist)과 의미가 달라 별도 자식 테이블로 둔다.
-- image 는 브라우저에서 줄인 data URL(또는 나중에 Storage URL)을 그대로 보관한다.
-- 이 프로젝트의 로컬 스택은 storage-api 를 끄고 돌리므로 파일 저장소 없이도 동작해야 한다.

create table public.shopping_items (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips(id) on delete cascade,
  position   int  not null check (position >= 0),
  text       text not null check (char_length(text) between 1 and 200),
  done       boolean not null default false,
  qty        int check (qty between 1 and 999),
  image      text check (char_length(image) <= 400000),                      -- 압축된 썸네일(data URL)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_items_order unique (trip_id, position)
);

-- updated_at 자동 갱신 (기존 다른 테이블과 같은 규칙)
create trigger shopping_items_updated_at before update on public.shopping_items
  for each row execute function public.set_updated_at();

alter table public.shopping_items enable row level security;

-- 자식 테이블 공통 규칙: 부모 여행 소유자만 접근
create policy shopping_items_own on public.shopping_items for all to authenticated
  using (exists (select 1 from public.trips tr where tr.id = trip_id and tr.user_id = (select auth.uid())))
  with check (exists (select 1 from public.trips tr where tr.id = trip_id and tr.user_id = (select auth.uid())));

-- 새 테이블은 Supabase 기본 권한이 붙으므로 anon 은 막고 로그인 사용자만 허용한다
revoke all on public.shopping_items from anon, public;
grant select, insert, update, delete on public.shopping_items to authenticated;

-- save_trip 재정의: 기존 본문 그대로 + 쇼핑 블록 추가 (create or replace 라 기존 실행 권한은 유지된다)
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
  insert into public.stays (id, trip_id, position, place_id, alias, check_in, check_out)
  select (s.val->>'id')::uuid, v_trip, (s.ord - 1)::int, pl.id, nullif(s.val->>'alias', ''),
         (s.val->>'checkIn')::date, (s.val->>'checkOut')::date
  from jsonb_array_elements(coalesce(p->'stays', '[]'::jsonb)) with ordinality s(val, ord)
  join public.places pl on pl.provider = 'google' and pl.provider_place_id = s.val->>'placeId';

  delete from public.checklist_items where trip_id = v_trip;
  insert into public.checklist_items (id, trip_id, position, text, done)
  select (c.val->>'id')::uuid, v_trip, (c.ord - 1)::int, c.val->>'text', coalesce((c.val->>'done')::boolean, false)
  from jsonb_array_elements(coalesce(p->'checklist', '[]'::jsonb)) with ordinality c(val, ord);

  -- 사올 것: qty 는 없으면 null, image 는 없으면 null
  delete from public.shopping_items where trip_id = v_trip;
  insert into public.shopping_items (id, trip_id, position, text, done, qty, image)
  select (sh.val->>'id')::uuid, v_trip, (sh.ord - 1)::int, sh.val->>'text',
         coalesce((sh.val->>'done')::boolean, false),
         (sh.val->>'qty')::int,
         nullif(sh.val->>'image', '')
  from jsonb_array_elements(coalesce(p->'shopping', '[]'::jsonb)) with ordinality sh(val, ord);

  delete from public.expenses where trip_id = v_trip;
  insert into public.expenses (id, trip_id, position, spent_on, title, amount, currency)
  select (e.val->>'id')::uuid, v_trip, (e.ord - 1)::int, (e.val->>'date')::date, e.val->>'title',
         (e.val->>'amount')::numeric, e.val->>'currency'
  from jsonb_array_elements(coalesce(p->'expenses', '[]'::jsonb)) with ordinality e(val, ord);
end $$;
