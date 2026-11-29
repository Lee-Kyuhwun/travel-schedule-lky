-- SNS·현지 매체 수집 확장: 원본 링크 메타데이터 · 출처 상태 · 관광/쇼핑 카탈로그 필드
--
-- 왜 필요한가:
--   기존 discovery_evidence 는 출처 URL·발행처·게시일만 있어 플랫폼별 중복 게시물,
--   광고 표시, 확인된 반응 지표를 구분하지 못했다. 또 수집 피드별 성공·실패를 남길 곳이 없었다.
--   SNS 전체 검색 API 가 없는 플랫폼은 공식 RSS·공개 페이지·수동 원본 링크만 쓰므로
--   "어떤 출처가 언제 성공했는지"를 DB 에 남겨 마지막 정상 데이터를 유지한다.
--
-- 원칙:
--   - Google/Hot Pepper 콘텐츠는 여기에 저장하지 않는다. platform 은 원본 게시물 위치만 뜻한다.
--   - engagement 는 플랫폼이 공개 API/RSS 로 실제 수치를 준 경우에만 넣는다.
--     값이 없으면 NULL 이며, 앱은 인기 지표로 계산하지 않는다.
--   - OSM(Nominatim 포함) 좌표·이름은 ODbL 1.0 이다. wikipedia 태그는 사진 출처 확인용이다.

alter table public.discovery_places
  add column if not exists opened_at date,
  add column if not exists wiki text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'discovery_places_wiki_len'
  ) then
    alter table public.discovery_places
      add constraint discovery_places_wiki_len check (wiki is null or char_length(wiki) <= 200);
  end if;
end $$;

alter table public.discovery_evidence
  add column if not exists platform text,
  add column if not exists external_id text,
  add column if not exists engagement jsonb,
  add column if not exists ad_disclosure boolean not null default false,
  add column if not exists excerpt text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'discovery_evidence_platform_check'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_platform_check check (
        platform is null or platform in
          ('youtube', 'instagram', 'tiktok', 'naver_blog', 'reddit', 'x', 'facebook', 'web')
      );
  end if;
  if not exists (
    select 1 from pg_constraint where conname = 'discovery_evidence_excerpt_len'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_excerpt_len check (excerpt is null or char_length(excerpt) <= 500);
  end if;
  -- 확인된 반응 지표는 값·상한·측정일이 모두 있어야 한다. 하나라도 없으면 앱이 계산하지 않는다.
  if not exists (
    select 1 from pg_constraint where conname = 'discovery_evidence_engagement_shape'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_engagement_shape check (
        engagement is null or (
          jsonb_typeof(engagement) = 'object'
          and engagement ? 'value'
          and engagement ? 'max'
          and engagement ? 'capturedAt'
        )
      );
  end if;
end $$;

create index if not exists discovery_evidence_platform_idx
  on public.discovery_evidence (platform, external_id)
  where external_id is not null;

-- 이미 수집한 SNS 근거의 플랫폼을 URL 로 채운다. 값은 호스트만 보고 정한다.
update public.discovery_evidence
set platform = case
  when source_url like '%youtube.com%' or source_url like '%youtu.be%' then 'youtube'
  when source_url like '%instagram.com%' then 'instagram'
  when source_url like '%tiktok.com%' then 'tiktok'
  when source_url like '%blog.naver.com%' then 'naver_blog'
  when source_url like '%reddit.com%' then 'reddit'
  when source_url like '%x.com%' or source_url like '%twitter.com%' then 'x'
  when source_url like '%facebook.com%' or source_url like '%fb.com%' then 'facebook'
  else 'web'
end
where platform is null;

-- 수집 출처별 상태. RSS·공개 페이지·수동 등록 모두 같은 표에 남긴다.
create table if not exists public.discovery_sources (
  source_key      text primary key check (source_key ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  label           text not null check (char_length(label) between 1 and 120),
  platform        text not null check (platform in
                    ('youtube', 'instagram', 'tiktok', 'naver_blog', 'reddit', 'x', 'facebook', 'web')),
  url             text not null check (url ~ '^https://'),
  city            text check (city in ('osaka', 'kyoto', 'nara')),
  enabled         boolean not null default true,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_error      text,
  success_count   integer not null default 0 check (success_count >= 0),
  failure_count   integer not null default 0 check (failure_count >= 0),
  items_seen      integer not null default 0 check (items_seen >= 0),
  updated_at      timestamptz not null default now()
);

create index if not exists discovery_sources_city_idx
  on public.discovery_sources (city, enabled);

alter table public.discovery_sources enable row level security;

drop policy if exists discovery_sources_select on public.discovery_sources;
create policy discovery_sources_select on public.discovery_sources
  for select to authenticated using (true);

revoke all on public.discovery_sources from anon, authenticated, public;
grant select on public.discovery_sources to authenticated;

-- 수집 실행 로그에 SNS 수집 유형을 추가한다.
do $$
begin
  alter table public.discovery_runs drop constraint if exists discovery_runs_run_type_check;
  alter table public.discovery_runs
    add constraint discovery_runs_run_type_check
    check (run_type in ('osm', 'seed', 'curation', 'manual', 'social'));
end $$;

comment on column public.discovery_places.opened_at is
  '공식 발표·현지 보도로 확인한 오픈 날짜. 확인하지 못하면 NULL.';
comment on column public.discovery_places.wiki is
  '사진 출처 확인용 위키백과 문서명. OSM wikipedia 태그에서 가져오며 없으면 NULL.';
comment on column public.discovery_evidence.platform is
  '원본 게시물 플랫폼. web 은 공개 기사·공식 페이지다.';
comment on column public.discovery_evidence.engagement is
  '플랫폼이 공개한 반응 수치(value/max/capturedAt). 없으면 NULL 이며 인기로 계산하지 않는다.';
comment on table public.discovery_sources is
  'SNS·현지 매체 수집 출처의 마지막 성공·실패와 성공 횟수. 실패해도 기존 discovery_evidence 는 유지한다.';
