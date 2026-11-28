-- 사올 것 리스트 확장: 가격·면세·매장·구매일·메모.
-- 기존 행은 새 컬럼이 모두 NULL 이라 그대로 호환된다. 파생 금액(세전가·세액·환급액)은 저장하지 않고 앱에서 계산한다.
-- price_yen 은 1엔 단위 정수라 부동소수점 오차가 없다.

alter table public.shopping_items
  add column if not exists price_yen integer,
  add column if not exists price_mode text,
  add column if not exists tax_rate numeric(5, 2),
  add column if not exists tax_free boolean,
  add column if not exists tax_free_counter text,
  add column if not exists store text,
  add column if not exists purchased_on date,
  add column if not exists memo text,
  add column if not exists refund_fee_pct numeric(5, 2);

alter table public.shopping_items
  add constraint shopping_items_price_yen_check check (price_yen is null or (price_yen >= 0 and price_yen <= 100000000)),
  add constraint shopping_items_price_mode_check check (price_mode is null or price_mode in ('included', 'excluded')),
  add constraint shopping_items_tax_rate_check check (tax_rate is null or (tax_rate >= 0 and tax_rate <= 100)),
  add constraint shopping_items_refund_fee_pct_check check (refund_fee_pct is null or (refund_fee_pct >= 0 and refund_fee_pct <= 100)),
  add constraint shopping_items_counter_check check (tax_free_counter is null or char_length(tax_free_counter) between 1 and 100),
  add constraint shopping_items_store_check check (store is null or char_length(store) between 1 and 100),
  add constraint shopping_items_memo_check check (memo is null or char_length(memo) between 1 and 1000);

comment on column public.shopping_items.price_yen is '1엔 단위 가격. price_mode included=세금 포함, excluded=세금 제외';
comment on column public.shopping_items.tax_free is 'true=면세 가능, false=면세 제외, null=미확인';
comment on column public.shopping_items.tax_free_counter is '통합 면세 카운터 이름. 같은 카운터·같은 날짜면 매장이 달라도 합산';
comment on column public.shopping_items.purchased_on is '구매 날짜. 동일 매장·동일 날짜 ¥5,000 판정에 사용';

-- save_trip 재정의: 기존 본문 그대로 + 쇼핑 확장 컬럼 저장.
-- create or replace 라 기존 실행 권한은 유지된다.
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
         -- days 가 없으면 빈 배열 → 앱이 체크인~체크아웃으로 계산한다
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
    price_yen, price_mode, tax_rate, tax_free, tax_free_counter, store, purchased_on, memo, refund_fee_pct)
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
         (sh.val->>'refundFeePct')::numeric
  from jsonb_array_elements(coalesce(p->'shopping', '[]'::jsonb)) with ordinality sh(val, ord);

  delete from public.expenses where trip_id = v_trip;
  insert into public.expenses (id, trip_id, position, spent_on, title, amount, currency)
  select (e.val->>'id')::uuid, v_trip, (e.ord - 1)::int, (e.val->>'date')::date, e.val->>'title',
         (e.val->>'amount')::numeric, e.val->>'currency'
  from jsonb_array_elements(coalesce(p->'expenses', '[]'::jsonb)) with ordinality e(val, ord);
end $$;