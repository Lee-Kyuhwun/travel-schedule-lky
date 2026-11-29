-- 여행 홈 편집 추천(src/curation.ts) 항목 → Google place_id 연결 캐시.
-- Google Places 정책상 place_id 는 기간 제한 없이 저장할 수 있다. 이름·주소·평점·사진은 저장하지 않는다.
-- 목적: 한 번 찾은 추천 장소는 다음 사용자/다음 접속부터 Text Search 없이 바로 일정에 넣는다.
create table if not exists public.curated_place_ids (
  spot_key    text primary key,
  place_id    text not null,
  resolved_at timestamptz not null default now(),
  constraint curated_place_ids_key_fmt check (spot_key ~ '^[a-z]+:[a-z0-9-]{1,40}$'),
  constraint curated_place_ids_id_fmt check (place_id ~ '^[A-Za-z0-9_-]{10,}$' and char_length(place_id) <= 300)
);

-- 쓸 수 있는 key 목록 = src/curation.ts 의 SPOTS key (curation.test.ts 가 두 목록이 같은지 검사한다).
-- 목록에 없는 key 로 테이블을 채우는 것을 막는다.
create table if not exists public.curated_spot_keys (spot_key text primary key);
insert into public.curated_spot_keys (spot_key) values
  ('osaka:kukuru'),
  ('osaka:mizuno'),
  ('osaka:ichiran'),
  ('osaka:motomura'),
  ('osaka:551'),
  ('osaka:daruma'),
  ('osaka:rikuro'),
  ('osaka:castle'),
  ('osaka:dotonbori'),
  ('osaka:shinsekai'),
  ('osaka:harukas'),
  ('osaka:sky'),
  ('osaka:kaiyukan'),
  ('osaka:usj'),
  ('osaka:kuromon'),
  ('osaka:shinsaibashi'),
  ('osaka:denden'),
  ('osaka:nonji-tenma'),
  ('osaka:aoi-napoli-ombra'),
  ('osaka:celebrite-kitashinchi'),
  ('osaka:kitagawa-dojima'),
  ('kyoto:inari'),
  ('kyoto:kiyomizu'),
  ('kyoto:sannenzaka'),
  ('kyoto:gion'),
  ('kyoto:kinkakuji'),
  ('kyoto:ginkakuji'),
  ('kyoto:nijo'),
  ('kyoto:heian'),
  ('kyoto:nishiki'),
  ('kyoto:owariya'),
  ('kyoto:ippodo'),
  ('kyoto:tsujiri'),
  ('kyoto:arabica'),
  ('kyoto:arashiyama'),
  ('kyoto:ichinoden-gion'),
  ('kyoto:samjo'),
  ('kyoto:kojima-kawaramachi'),
  ('nara:park'),
  ('nara:todaiji'),
  ('nara:kasuga'),
  ('nara:kofukuji'),
  ('nara:nakatanidou')
on conflict do nothing;
alter table public.curated_spot_keys enable row level security;
revoke all on public.curated_spot_keys from anon, authenticated, public;

alter table public.curated_place_ids enable row level security;
create policy curated_place_ids_select on public.curated_place_ids for select to authenticated using (true);

revoke all on public.curated_place_ids from anon, authenticated, public;
grant select on public.curated_place_ids to authenticated;

-- 쓰기는 이 함수로만. 먼저 기록된 값을 덮어쓰지 않는다(first writer wins) — 다른 사용자가 바꿔치기하지 못하게.
-- 한계: key 는 화이트리스트로 막지만, 허용된 key 에 틀린 place_id 를 먼저 넣는 것은 서버가 검증하지 못한다
--       (Places API 서버 검증이 필요). 앱은 추천 좌표 1.5km 이내 결과만 기록하고, 틀린 행은 운영자가 지운다.
create or replace function public.remember_curated_place(p_key text, p_place_id text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare v_count int;
begin
  if auth.uid() is null then raise exception 'not authenticated' using errcode = '28000'; end if;
  if p_key is null or p_key !~ '^[a-z]+:[a-z0-9-]{1,40}$' then raise exception 'bad key' using errcode = '22023'; end if;
  if p_place_id is null or p_place_id !~ '^[A-Za-z0-9_-]{10,}$' or char_length(p_place_id) > 300 then raise exception 'bad place id' using errcode = '22023'; end if;
  if not exists (select 1 from public.curated_spot_keys k where k.spot_key = p_key) then raise exception 'unknown key' using errcode = '22023'; end if;
  insert into public.curated_place_ids (spot_key, place_id) values (p_key, p_place_id)
  on conflict (spot_key) do nothing;
  get diagnostics v_count = row_count;
  return v_count > 0;
end $$;

revoke execute on function public.remember_curated_place(text, text) from public, anon;
grant execute on function public.remember_curated_place(text, text) to authenticated;
