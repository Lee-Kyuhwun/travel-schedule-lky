-- 추천 데이터 수집 파이프라인: 장소 카탈로그 · 근거 · 수집 실행 로그
--
-- 왜 새 테이블인가:
--   기존 추천은 src/curation.ts 의 정적 배열과 손으로 고른 섹션 key 목록이라 후보 수가 늘지 않는다.
--   이 테이블은 OpenStreetMap(ODbL)에서 수집한 장소 후보와, 사람이 확인한 출처 근거를 분리해 저장한다.
--   Google/Hot Pepper 데이터는 각각 place_id 외 저장 금지·DB 복제 금지 조건이 있어 여기에 넣지 않는다.
--
-- 쓰기 권한: 수집 스크립트(service role)만. 앱은 authenticated 읽기만 한다(RLS).
-- 장소 key: `도시:osm-node-123` 처럼 도시 접두어를 유지해 기존 curated_place_ids RPC 와 호환한다.

create table if not exists public.discovery_places (
  place_key        text primary key,
  city             text not null check (city in ('osaka', 'kyoto', 'nara')),
  kind             text not null check (kind in ('food', 'cafe', 'dessert', 'sight', 'shopping')),
  name_ko          text not null check (char_length(name_ko) between 1 and 120),
  name_ja          text,
  area             text not null check (char_length(area) between 1 and 60),
  tag              text not null check (char_length(tag) between 1 and 60),
  intro            text not null check (char_length(intro) between 1 and 400),
  lat              double precision not null check (lat between -90 and 90),
  lng              double precision not null check (lng between -180 and 180),
  cuisine          text,
  website          text check (website is null or website ~ '^https://'),
  source_label     text not null check (char_length(source_label) between 1 and 80),
  source_url       text not null check (source_url ~ '^https://'),
  source_license   text not null check (char_length(source_license) between 1 and 80),
  source_checked_at date not null,
  osm_type         text check (osm_type in ('node', 'way', 'relation')),
  osm_id           bigint,
  active           boolean not null default true,
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  constraint discovery_places_key_fmt check (place_key ~ '^[a-z]+:[a-z0-9-]{1,60}$'),
  constraint discovery_places_osm_shape check (
    (osm_type is null and osm_id is null) or (osm_type is not null and osm_id is not null)
  )
);

create index if not exists discovery_places_city_idx on public.discovery_places (city, kind) where active;
create unique index if not exists discovery_places_osm_uniq on public.discovery_places (osm_type, osm_id)
  where osm_type is not null and osm_id is not null;

create table if not exists public.discovery_evidence (
  id           uuid primary key default gen_random_uuid(),
  place_key    text not null references public.discovery_places(place_key) on delete cascade,
  category     text not null check (category in ('local', 'korean', 'queue', 'award', 'budget', 'table', 'sns', 'trending', 'new')),
  source_label text not null check (char_length(source_label) between 1 and 120),
  source_url   text not null check (source_url ~ '^https://'),
  publisher    text not null check (char_length(publisher) between 1 and 120),
  source_kind  text not null check (source_kind in ('official', 'editorial', 'social', 'award', 'open')),
  published_at date,
  checked_at   date not null,
  claim        text check (claim is null or char_length(claim) <= 300),
  created_at   timestamptz not null default now(),
  unique (place_key, category, source_url)
);

create index if not exists discovery_evidence_place_idx on public.discovery_evidence (place_key);
create index if not exists discovery_evidence_category_idx on public.discovery_evidence (category);

create table if not exists public.discovery_runs (
  id          uuid primary key default gen_random_uuid(),
  run_type    text not null check (run_type in ('osm', 'seed', 'curation', 'manual')),
  status      text not null check (status in ('running', 'ok', 'partial', 'failed')),
  started_at  timestamptz not null default now(),
  finished_at timestamptz,
  stats       jsonb not null default '{}'::jsonb,
  errors      jsonb not null default '[]'::jsonb
);

create index if not exists discovery_runs_recent_idx on public.discovery_runs (started_at desc);

alter table public.discovery_places enable row level security;
alter table public.discovery_evidence enable row level security;
alter table public.discovery_runs enable row level security;

-- 추천은 로그인한 사용자에게만 보인다. 쓰기 정책은 두지 않아 service role 만 쓸 수 있다.
create policy discovery_places_select on public.discovery_places
  for select to authenticated using (active);
create policy discovery_evidence_select on public.discovery_evidence
  for select to authenticated using (true);
create policy discovery_runs_select on public.discovery_runs
  for select to authenticated using (true);

revoke all on public.discovery_places from anon, authenticated, public;
revoke all on public.discovery_evidence from anon, authenticated, public;
revoke all on public.discovery_runs from anon, authenticated, public;
grant select on public.discovery_places to authenticated;
grant select on public.discovery_evidence to authenticated;
grant select on public.discovery_runs to authenticated;

-- 수집한 장소 key 도 기존 place_id 캐시 RPC 화이트리스트에 넣는다.
-- 이렇게 하면 카드 첫 클릭 때 찾은 Google place_id 를 다음 사용자도 재검색 없이 쓴다.
-- (curated_spot_keys 는 RLS 로 읽을 수 없고, service role 수집 스크립트만 채운다.)
comment on table public.discovery_places is
  '추천 후보 카탈로그. OSM(ODbL) 장소와 편집 장소의 이름·좌표·출처를 저장한다. Google/Hot Pepper 내용은 저장하지 않는다.';
comment on table public.discovery_evidence is
  '카테고리별 추천 근거. 같은 장소가 여러 카테고리에 속할 수 있으며, 화면은 근거가 있는 카테고리에만 노출한다.';
comment on table public.discovery_runs is
  '수집 실행 로그. 후보→식별→중복제거→근거검증→저장 단계별 수치와 실패를 남겨 마지막 정상 데이터를 유지한다.';
