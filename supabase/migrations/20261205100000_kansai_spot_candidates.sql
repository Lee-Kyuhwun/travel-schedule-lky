-- 첨부 후보와 확인된 추천은 분리한다. 후보의 Google ID는 재검증 전 식별자다.
create table if not exists public.kansai_spot_candidates (
  id text primary key,
  city text not null check (city in ('osaka', 'kyoto', 'nara')),
  name_ko text not null check (char_length(name_ko) between 1 and 120),
  name_ja text not null check (char_length(name_ja) between 1 and 120),
  area text not null check (char_length(area) between 1 and 100),
  category text not null check (char_length(category) between 1 and 100),
  google_place_id text not null check (google_place_id ~ '^[A-Za-z0-9_-]{10,}$' and char_length(google_place_id) <= 300),
  review_status text not null default 'pending' check (review_status in ('pending', 'verified', 'rejected'))
);
create index if not exists kansai_spot_candidates_city_idx on public.kansai_spot_candidates (city, id);
alter table public.kansai_spot_candidates enable row level security;
revoke all on public.kansai_spot_candidates from public, anon, authenticated;
grant select on public.kansai_spot_candidates to authenticated;
grant select, insert, update on public.kansai_spot_candidates to service_role;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'kansai_spot_candidates' and policyname = 'kansai_spot_candidates_read') then
    create policy kansai_spot_candidates_read on public.kansai_spot_candidates for select to authenticated using (review_status <> 'rejected');
  end if;
end $$;

-- 기존 추천 테이블만 앱이 읽는다. 기존 행은 덮어쓰지 않는다.
do $$
begin
  if exists (select 1 from public.discovery_places where
    (place_key = 'osaka:yodoyabashi-gate-tower' and (city <> 'osaka' or name_ja is distinct from '淀屋橋ゲートタワー')) or
    (place_key = 'osaka:umekita-forest' and (city <> 'osaka' or name_ja is distinct from 'うめきたの森')) or
    (osm_type = 'way' and osm_id = 1176908916 and place_key <> 'osaka:yodoyabashi-gate-tower') or
    (osm_type = 'way' and osm_id = 385292810 and place_key <> 'osaka:umekita-forest')) then
    raise exception 'Existing discovery place must be reconciled before importing Kansai spots';
  end if;
end $$;
insert into public.discovery_places (place_key, city, kind, name_ko, name_ja, area, tag, intro, lat, lng, source_label, source_url, source_license, source_checked_at, opened_at)
values
  ('osaka:yodoyabashi-gate-tower', 'osaka', 'shopping', '요도야바시 게이트타워', '淀屋橋ゲートタワー', '키타', '복합시설·쇼핑', '요도야바시역과 연결된 복합시설. 상점과 식당을 둘러볼 수 있다.', 34.6919965, 135.5003145, '요도야바시 게이트타워 공식', 'https://www.yodoyabashi-gt.jp/', 'ODbL 1.0', '2026-12-04', '2026-07-09'),
  ('osaka:umekita-forest', 'osaka', 'sight', '우메키타의 숲', 'うめきたの森', '키타', '도심 공원·산책', '그랑그린 오사카 북쪽에 조성된 숲과 물가를 따라 산책할 수 있다.', 34.7051137, 135.4924644, '미쓰비시지쇼 개원 발표', 'https://www.mec.co.jp/news/detail/2026/11/20_mec261120_ggo', 'ODbL 1.0', '2026-12-04', '2026-11-20')
on conflict (place_key) do nothing;

insert into public.discovery_evidence (place_key, category, source_label, source_url, canonical_url, publisher, source_kind, published_at, checked_at, platform, external_id, claim)
values
  ('osaka:yodoyabashi-gate-tower', 'new', '시설 공식 개장 안내', 'https://www.yodoyabashi-gt.jp/', 'https://www.yodoyabashi-gt.jp/', '요도야바시 게이트타워', 'official', null, '2026-12-04', 'web', null, '2026년 7월 9일 개장'),
  ('osaka:umekita-forest', 'sns', '개원일 방문 영상', 'https://www.youtube.com/watch?v=VhSKsOq0Fws', 'https://www.youtube.com/watch?v=VhSKsOq0Fws', 'Kaedeのくらし', 'social', '2026-11-21', '2026-12-04', 'youtube', 'VhSKsOq0Fws', '2026년 11월 20일 개원일 방문 기록')
on conflict (place_key, category, canonical_url) do nothing;

insert into public.curated_spot_keys (spot_key) values ('osaka:yodoyabashi-gate-tower'), ('osaka:umekita-forest') on conflict do nothing;
insert into public.curated_place_ids (spot_key, place_id) values
  ('osaka:yodoyabashi-gate-tower', 'ChIJNcTpNQDnAGARsqIpLgupINA'),
  ('osaka:umekita-forest', 'ChIJd_okOADnAGAR9AFhlEOCNZI')
on conflict (spot_key) do nothing;
