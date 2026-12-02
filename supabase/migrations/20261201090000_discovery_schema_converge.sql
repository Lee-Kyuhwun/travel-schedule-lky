-- 20261201090000_discovery_schema_converge.sql
--
-- 목적: 원격 Supabase 가 2026-11-29~30 의 discovery 관련 Migration 을 적용하지 못해
--       discovery_sources.last_status 등 컬럼이 없고 /api/v1/discovery 가 503 을 반환하는
--       상태를, "이미 적용된 Migration 수정 없이" 수렴시키기 위한 후속 Migration.
--
-- 왜 기존 Migration 을 다시 넣는가:
--   원격의 supabase_migrations.schema_migrations 이력이 부분 적용으로 어긋난 경우
--   `supabase db push` 는 '적용됨' 으로 기록된 Migration 을 다시 실행하지 않는다.
--   그래서 아래 네 Migration 의 본문을 그대로(문구 변경 없이) idempotent 하게 재적용한다.
--   - 20261129210000_map_poi_lookup.sql            (discovery_places 상세 컬럼·geom·nearby RPC)
--   - 20261130120000_discovery_social_integrity.sql (evidence/sources 컬럼·제약·인덱스·RPC·권한)
--   - 20261130180000_explicit_table_privileges.sql  (authenticated 테이블 권한)
--   - 20261130190000_discovery_column_grants_restore.sql (discovery 컬럼 권한 고정)
--
-- 안전성: 모든 문장은 add column if not exists / create ... if not exists / create or replace /
--   pg_constraint 존재 검사로 idempotent 하다. Supabase CLI 는 Migration 을 트랜잭션으로 실행하므로
--   데이터 제약(중복 canonical URL 등)으로 실패하면 부분 적용 없이 전체 롤백된다.
--   데이터 중복으로 실패하면 원문을 확인해 수동 정리 후 다시 적용한다(조용히 삭제하지 않는다).
--
-- 이 파일은 저장소의 기존 Migration 을 수정하지 않는다. 원격 반영은 사용자 승인 후 진행한다.


-- ===== begin: 20261129210000_map_poi_lookup.sql =====
-- 지도 POI 확장: PostGIS 공간 인덱스 + OSM 상세 필드 + 확대 수준별 상한.
--
-- 왜 필요한가:
--   기존 nearby_discovery_places 는 lat/lng BETWEEN 으로 조회해 행이 늘수록
--   도시 전체 범위를 훑는다. 지도는 화면 Bounds 로 계속 움직이므로 GiST 인덱스가
--   필요하다. 또한 OSM에서 확인한 주소·영업시간·전화를 상세 카드까지 전달한다.
--
-- 호환성:
--   기존 함수 시그니처(5개 인자)와 반환 컬럼 앞부분은 유지하고 새 컬럼을 뒤에 붙인다.
--   앱은 반환 객체의 추가 키를 무시할 수 있으므로 이전 클라이언트와 호환된다.
--   RLS 는 discovery_places 의 기존 정책을 그대로 따르며(security invoker),
--   anon/public 실행 권한은 계속 회수한다.

create extension if not exists postgis with schema extensions;

alter table public.discovery_places
  add column if not exists address text,
  add column if not exists opening_hours text,
  add column if not exists phone text;

-- 생성 컬럼은 lng/lat 이 바뀔 때만 갱신된다. 기존 행은 마이그레이션 중 한 번 계산된다.
alter table public.discovery_places
  add column if not exists geom extensions.geometry(Point, 4326)
  generated always as (extensions.ST_SetSRID(extensions.ST_MakePoint(lng, lat), 4326)) stored;

create index if not exists discovery_places_geom_gix
  on public.discovery_places using gist (geom);

-- 반환 컬럼이 늘어나므로 CREATE OR REPLACE 로는 바꿀 수 없다(Out row type 변경).
-- 의존 객체는 없고 앱은 같은 시그니처를 계속 호출하므로 재생성한다.
drop function if exists public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer);

create function public.nearby_discovery_places(
  p_north double precision,
  p_south double precision,
  p_east  double precision,
  p_west  double precision,
  p_limit integer default 80
) returns table (
  place_key text,
  city text,
  kind text,
  name_ko text,
  name_ja text,
  area text,
  tag text,
  intro text,
  lat double precision,
  lng double precision,
  cuisine text,
  price_range text,
  source_label text,
  source_url text,
  osm_type text,
  osm_id bigint,
  place_id text,
  address text,
  opening_hours text,
  website text,
  phone text
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  with box as (
    select
      p_north as north,
      p_south as south,
      p_east  as east,
      p_west  as west,
      (p_north + p_south) / 2.0 as center_lat,
      (p_east  + p_west)  / 2.0 as center_lng,
      extensions.ST_MakeEnvelope(p_west, p_south, p_east, p_north, 4326) as envelope
  )
  select
    dp.place_key,
    dp.city,
    dp.kind,
    dp.name_ko,
    dp.name_ja,
    dp.area,
    dp.tag,
    dp.intro,
    dp.lat,
    dp.lng,
    dp.cuisine,
    dp.price_range,
    dp.source_label,
    dp.source_url,
    dp.osm_type,
    dp.osm_id,
    cpi.place_id,
    dp.address,
    dp.opening_hours,
    dp.website,
    dp.phone
  from public.discovery_places dp
  cross join box b
  left join public.curated_place_ids cpi on cpi.spot_key = dp.place_key
  where dp.active
    -- GiST 인덱스로 후보를 먼저 줄인 뒤 정확한 lat/lng 범위를 확인한다.
    and dp.geom && b.envelope
    and dp.lat between b.south and b.north
    and dp.lng between b.west and b.east
    and b.north > b.south
    and b.east > b.west
  order by
    -- 위도 1도와 경도 1도의 실제 거리 차이를 보정해 화면 중심에서 가까운 순서로 정렬한다.
    power(dp.lat - b.center_lat, 2)
      + power((dp.lng - b.center_lng) * cos(radians(b.center_lat)), 2),
    dp.name_ko
  -- 지도 확대 정책과 같은 300개 상한. 서버가 임의로 더 큰 값을 받아도 제한한다.
  limit least(greatest(coalesce(p_limit, 80), 1), 300)
$$;

comment on function public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer) is
  '지도 POI 레이어: PostGIS Bounds 로 활성 discovery_places 를 중심 거리순 최대 300개 반환한다.';

revoke all on function public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer) from public, anon;
grant execute on function public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer) to authenticated;

-- ===== end: 20261129210000_map_poi_lookup.sql =====

-- ===== begin: 20261130120000_discovery_social_integrity.sql =====
-- SNS·현지 매체 수집 무결성 보강 (후속 Migration)
--
-- 적용된 20261129150000/discovery_social.sql 은 그대로 두고, 이미 존재하는 행을 보존한 채
-- 다음 빈틈을 닫는다.
--   1) URL 추적 파라미터가 다른 같은 게시물이 source_url 만 달라 중복 저장될 수 있었다.
--   2) platform/external_id 는 일반 인덱스뿐이라 같은 장소·카테고리 안의 재수집을 막지 못했다.
--   3) engagement 는 키 존재만 검사했고, 광고는 boolean 두 상태뿐이었다.
--   4) 출처별 갱신 주기·backoff·수집/신규/중복/검증 실패 통계·보존 기간을 저장할 곳이 없었다.
--   5) 인증 사용자에게 discovery_sources.last_error, discovery_runs.errors/stats 가 그대로 노출됐다.
--
-- 원칙:
--   - 전체 UNIQUE(platform, external_id) 로 만들지 않는다. 같은 게시물은 여러 장소·카테고리의
--     근거가 될 수 있으므로 장소·카테고리를 포함한 복합 UNIQUE 로 중복만 막는다.
--   - 기존 행을 지우지 않는다. canonical URL 충돌이 발견되면 조용히 삭제하지 않고 Migration 을
--     실패시켜 운영자가 원문을 확인하게 한다.
--   - 모든 제약 검사는 public 스키마의 대상 테이블을 명시한다.

-- ---------------------------------------------------------------------------
-- 1. URL 정규화·플랫폼 판별·날짜 검증 Helper
-- ---------------------------------------------------------------------------

-- 쿼리스트링에서 추적 파라미터만 제거한다. 경로와 남은 쿼리는 보존한다.
create or replace function public.discovery_canonical_url(p_url text)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_url text := p_url;
  v_base text;
  v_query text;
  v_part text;
  v_key text;
  v_keep text[] := '{}';
begin
  if v_url !~ '^https://' then
    return v_url;
  end if;
  v_url := split_part(v_url, '#', 1);
  if position('?' in v_url) = 0 then
    return v_url;
  end if;
  v_base := split_part(v_url, '?', 1);
  v_query := substr(v_url, length(v_base) + 2);
  if v_query = '' then
    return v_base;
  end if;
  foreach v_part in array string_to_array(v_query, '&') loop
    if v_part = '' then
      continue;
    end if;
    v_key := lower(split_part(v_part, '=', 1));
    if v_key ~ '^(utm_.+|si|feature|t|pp|igshid|fbclid|gclid|yclid|mc_cid|mc_eid|ref|ref_src)$' then
      continue;
    end if;
    v_keep := array_append(v_keep, v_part);
  end loop;
  if cardinality(v_keep) = 0 then
    return v_base;
  end if;
  return v_base || '?' || array_to_string(v_keep, '&');
end;
$$;

-- 실제 호스트만 보고 플랫폼을 정한다. source_url 의 임의 문자열 포함 여부를 쓰지 않는다.
create or replace function public.discovery_platform_from_url(p_url text)
returns text
language plpgsql
immutable
strict
set search_path = ''
as $$
declare
  v_host text;
begin
  if p_url !~* '^https://' then
    return 'web';
  end if;
  v_host := lower(split_part(split_part(p_url, '://', 2), '/', 1));
  v_host := split_part(v_host, ':', 1);
  if v_host = 'youtube.com' or v_host like '%.youtube.com' or v_host = 'youtu.be' then
    return 'youtube';
  elsif v_host = 'instagram.com' or v_host like '%.instagram.com' then
    return 'instagram';
  elsif v_host = 'tiktok.com' or v_host like '%.tiktok.com' then
    return 'tiktok';
  elsif v_host = 'blog.naver.com' or v_host = 'm.blog.naver.com' then
    return 'naver_blog';
  elsif v_host = 'reddit.com' or v_host like '%.reddit.com' then
    return 'reddit';
  elsif v_host = 'x.com' or v_host like '%.x.com' or v_host = 'twitter.com' or v_host like '%.twitter.com' then
    return 'x';
  elsif v_host = 'facebook.com' or v_host like '%.facebook.com' or v_host = 'fb.com' or v_host like '%.fb.com' then
    return 'facebook';
  end if;
  return 'web';
end;
$$;

-- YYYY-MM-DD 문자열이 실제 달력 날짜인지 확인한다. 잘못된 값은 예외를 잡아 false 로 끝낸다.
create or replace function public.discovery_is_valid_date(p_date text)
returns boolean
language plpgsql
immutable
strict
set search_path = ''
as $$
begin
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' then
    return false;
  end if;
  perform p_date::date;
  return true;
exception
  when others then
    return false;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. discovery_evidence: 정규화 URL·3상태 광고·보존 기간·검증된 반응
-- ---------------------------------------------------------------------------

alter table public.discovery_evidence
  add column if not exists canonical_url text,
  add column if not exists ad_status text not null default 'unknown',
  add column if not exists expires_at date,
  add column if not exists content_key text;

-- 기존 행은 source_url 을 보존한 채 정규화 URL 만 계산한다.
update public.discovery_evidence
set canonical_url = public.discovery_canonical_url(source_url)
where canonical_url is null;

-- 기존 boolean 은 '광고 확인'과 '광고 아님'을 구분하지 못하므로 false 는 unknown 으로 둔다.
update public.discovery_evidence
set ad_status = 'ad'
where ad_disclosure is true and ad_status is distinct from 'ad';

-- 같은 장소·카테고리에서 정규화 URL 이 겹치면 데이터 손실 없이 중단한다.
-- 운영에서 발견되면 원문 확인 후 수동으로 합치거나 URL 을 바로잡아 다시 적용한다.
do $$
declare
  v_duplicates integer;
begin
  select count(*) into v_duplicates
  from (
    select place_key, category, canonical_url
    from public.discovery_evidence
    where canonical_url is not null
    group by place_key, category, canonical_url
    having count(*) > 1
  ) d;
  if v_duplicates > 0 then
    raise exception 'discovery_evidence canonical URL duplicates: % group(s)', v_duplicates;
  end if;
end $$;

alter table public.discovery_evidence
  alter column canonical_url set not null;

-- 기존 행의 content_key 도 trigger 와 같은 규칙으로 채운다.
update public.discovery_evidence
set content_key = left(md5(
  lower(coalesce(platform, 'web') || '|' || publisher || '|' || coalesce(excerpt, claim, ''))
), 64)
where content_key is null;

create or replace function public.discovery_evidence_normalize()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.source_url := btrim(new.source_url);
  new.canonical_url := public.discovery_canonical_url(new.source_url);
  new.platform := public.discovery_platform_from_url(new.source_url);
  if new.ad_disclosure is true then
    new.ad_status := 'ad';
  end if;
  if new.ad_status = 'ad' then
    new.ad_disclosure := true;
  end if;
  new.content_key := left(md5(
    lower(coalesce(new.platform, 'web') || '|' || new.publisher || '|' || coalesce(new.excerpt, new.claim, ''))
  ), 64);
  return new;
end;
$$;

drop trigger if exists discovery_evidence_normalize on public.discovery_evidence;
create trigger discovery_evidence_normalize
  before insert or update of source_url, platform, publisher, excerpt, claim, ad_disclosure, ad_status
  on public.discovery_evidence
  for each row execute function public.discovery_evidence_normalize();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_evidence'::regclass
      and conname = 'discovery_evidence_canonical_https'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_canonical_https
      check (canonical_url ~ '^https://');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_evidence'::regclass
      and conname = 'discovery_evidence_ad_status_check'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_ad_status_check
      check (ad_status in ('ad', 'organic', 'unknown'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_evidence'::regclass
      and conname = 'discovery_evidence_ad_consistency'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_ad_consistency
      check (not ad_disclosure or ad_status = 'ad');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_evidence'::regclass
      and conname = 'discovery_evidence_expires_check'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_expires_check
      check (expires_at is null or expires_at >= checked_at);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_evidence'::regclass
      and conname = 'discovery_evidence_platform_host_check'
  ) then
    alter table public.discovery_evidence
      add constraint discovery_evidence_platform_host_check
      check (platform is not null and platform = public.discovery_platform_from_url(source_url));
  end if;
end $$;

-- 기존 shape 제약은 키 존재만 봤다. 숫자 타입·범위·측정일·지표 이름까지 검사한다.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_evidence'::regclass
      and conname = 'discovery_evidence_engagement_shape'
  ) then
    alter table public.discovery_evidence drop constraint discovery_evidence_engagement_shape;
  end if;
  alter table public.discovery_evidence
    add constraint discovery_evidence_engagement_shape check (
      engagement is null or (
        jsonb_typeof(engagement) = 'object'
        and engagement ? 'value'
        and engagement ? 'max'
        and engagement ? 'capturedAt'
        and engagement ? 'metric'
        and jsonb_typeof(engagement -> 'value') = 'number'
        and jsonb_typeof(engagement -> 'max') = 'number'
        and jsonb_typeof(engagement -> 'capturedAt') = 'string'
        and jsonb_typeof(engagement -> 'metric') = 'string'
        and engagement ->> 'metric' in ('views', 'likes', 'comments', 'saves')
        and coalesce(public.discovery_is_valid_date(engagement ->> 'capturedAt'), false)
        and coalesce((engagement ->> 'value')::numeric >= 0, false)
        and coalesce((engagement ->> 'max')::numeric > 0, false)
        and coalesce((engagement ->> 'value')::numeric <= (engagement ->> 'max')::numeric, false)
      )
    );
end $$;

-- 장소·카테고리별 같은 정규화 URL 은 한 번만. 같은 게시물이 여러 장소·카테고리에 걸치는 것은 허용한다.
create unique index if not exists discovery_evidence_canonical_uniq
  on public.discovery_evidence (place_key, category, canonical_url);

-- 같은 장소·카테고리 안에서 같은 외부 게시물 ID 도 한 번만. 다른 장소·카테고리는 허용한다.
create unique index if not exists discovery_evidence_external_uniq
  on public.discovery_evidence (place_key, category, platform, external_id)
  where external_id is not null;

create index if not exists discovery_evidence_recent_idx
  on public.discovery_evidence (place_key, published_at desc nulls last, checked_at desc);

create index if not exists discovery_evidence_expiry_idx
  on public.discovery_evidence (expires_at)
  where expires_at is not null;

create index if not exists discovery_evidence_content_idx
  on public.discovery_evidence (place_key, content_key);

comment on column public.discovery_evidence.canonical_url is
  '추적 파라미터를 제거한 원본 URL. 같은 장소·카테고리 중복 판정에 쓴다.';
comment on column public.discovery_evidence.ad_status is
  '광고 상태: ad(광고 확인) / organic(광고 아님 확인) / unknown(미확인).';
comment on column public.discovery_evidence.expires_at is
  '출처별 보존 기간이 끝나는 날. NULL 은 수동·공식 근거로 자동 삭제하지 않는다.';
comment on column public.discovery_evidence.engagement is
  '플랫폼이 공개한 실제 반응(value/max/capturedAt/metric). max 는 값 범위 검증에만 쓰고 플랫폼 간 순위 정규화에 쓰지 않는다.';

-- ---------------------------------------------------------------------------
-- 3. discovery_sources: 갱신 주기·backoff·수집/신규/중복/검증 실패 통계
-- ---------------------------------------------------------------------------

alter table public.discovery_sources
  add column if not exists last_status text,
  add column if not exists refresh_minutes integer not null default 10080,
  add column if not exists retention_days integer not null default 365,
  add column if not exists next_attempt_at timestamptz,
  add column if not exists last_duration_ms integer,
  add column if not exists last_items_seen integer not null default 0,
  add column if not exists last_new_count integer not null default 0,
  add column if not exists last_duplicate_count integer not null default 0,
  add column if not exists last_invalid_count integer not null default 0,
  add column if not exists last_matched_count integer not null default 0;

update public.discovery_sources
set last_status = case
    when last_error is not null then 'failed'
    when last_attempt_at is not null then 'ok'
    else null
  end,
  next_attempt_at = coalesce(next_attempt_at, case
    when last_success_at is not null then last_success_at + make_interval(mins => refresh_minutes)
    when last_attempt_at is not null then now()
    else null
  end),
  last_items_seen = greatest(last_items_seen, items_seen)
where last_status is null or next_attempt_at is null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_sources'::regclass
      and conname = 'discovery_sources_last_status_check'
  ) then
    alter table public.discovery_sources
      add constraint discovery_sources_last_status_check
      check (last_status is null or last_status in ('ok', 'partial', 'failed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_sources'::regclass
      and conname = 'discovery_sources_refresh_check'
  ) then
    alter table public.discovery_sources
      add constraint discovery_sources_refresh_check
      check (refresh_minutes between 60 and 525600);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_sources'::regclass
      and conname = 'discovery_sources_retention_check'
  ) then
    alter table public.discovery_sources
      add constraint discovery_sources_retention_check
      check (retention_days between 30 and 3650);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_sources'::regclass
      and conname = 'discovery_sources_last_counts_check'
  ) then
    alter table public.discovery_sources
      add constraint discovery_sources_last_counts_check check (
        last_duration_ms is null or last_duration_ms >= 0
      );
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.discovery_sources'::regclass
      and conname = 'discovery_sources_last_counts_nonnegative'
  ) then
    alter table public.discovery_sources
      add constraint discovery_sources_last_counts_nonnegative check (
        last_items_seen >= 0 and last_new_count >= 0 and last_duplicate_count >= 0
        and last_invalid_count >= 0 and last_matched_count >= 0
      );
  end if;
end $$;

create index if not exists discovery_sources_due_idx
  on public.discovery_sources (next_attempt_at)
  where enabled;

comment on column public.discovery_sources.next_attempt_at is
  '다음 수집 시도 허용 시각. 실패하면 지수 backoff(15분→최대 24시간), 성공하면 refresh_minutes 뒤.';
comment on column public.discovery_sources.retention_days is
  '이 출처에서 저장한 근거의 보존 일수. YouTube Data API 는 30일을 쓴다.';
comment on column public.discovery_sources.last_error is
  '서버/CI 전용 내부 오류. authenticated 에게 컬럼 SELECT 권한을 주지 않는다.';

-- 내부 오류와 실행 통계는 사용자에게 내려보내지 않는다. 안전한 컬럼만 SELECT 허용.
revoke all on public.discovery_sources from anon, authenticated, public;
grant select (
  source_key, label, platform, url, city, enabled,
  last_attempt_at, last_success_at, success_count, failure_count, items_seen, updated_at,
  last_status, refresh_minutes, retention_days, next_attempt_at, last_duration_ms,
  last_items_seen, last_new_count, last_duplicate_count, last_invalid_count, last_matched_count
) on public.discovery_sources to authenticated;

revoke all on public.discovery_runs from anon, authenticated, public;
grant select (id, run_type, status, started_at, finished_at)
  on public.discovery_runs to authenticated;

-- ---------------------------------------------------------------------------
-- 4. 출처 상태 원자적 기록 RPC (service role 전용)
-- ---------------------------------------------------------------------------

create or replace function public.discovery_sanitize_error(p_error text)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(
    regexp_replace(
      regexp_replace(coalesce(p_error, ''), 'https?://[^[:space:]]+', '[url]', 'gi'),
      '(key|token|secret|authorization|apikey)=[^&[:space:]]+', '\1=[redacted]', 'gi'
    ),
    240
  );
$$;

create or replace function public.record_discovery_source_result(
  p_source_key text,
  p_label text,
  p_platform text,
  p_url text,
  p_city text,
  p_ok boolean,
  p_items_seen integer,
  p_new_count integer,
  p_duplicate_count integer,
  p_invalid_count integer,
  p_matched_count integer,
  p_duration_ms integer,
  p_error text,
  p_refresh_minutes integer,
  p_retention_days integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_failures integer;
  v_next_minutes integer;
begin
  if p_source_key is null or p_source_key !~ '^[a-z0-9][a-z0-9-]{2,79}$' then
    raise exception 'bad source key' using errcode = '22023';
  end if;
  if p_platform not in ('youtube', 'instagram', 'tiktok', 'naver_blog', 'reddit', 'x', 'facebook', 'web') then
    raise exception 'bad platform' using errcode = '22023';
  end if;
  if p_city is not null and p_city not in ('osaka', 'kyoto', 'nara') then
    raise exception 'bad city' using errcode = '22023';
  end if;

  select failure_count into v_failures
  from public.discovery_sources
  where source_key = p_source_key;

  v_next_minutes := case
    when coalesce(p_ok, false) then greatest(60, p_refresh_minutes)
    else least(greatest(60, p_refresh_minutes), 15 * (2 ^ least(coalesce(v_failures, 0), 6))::integer)
  end;

  insert into public.discovery_sources (
    source_key, label, platform, url, city, enabled,
    last_attempt_at, last_success_at, last_error,
    success_count, failure_count, items_seen, updated_at,
    last_status, refresh_minutes, retention_days, next_attempt_at,
    last_duration_ms, last_items_seen, last_new_count, last_duplicate_count,
    last_invalid_count, last_matched_count
  ) values (
    p_source_key, p_label, p_platform, p_url, p_city, true,
    now(), case when p_ok then now() else null end,
    case when p_ok then null else public.discovery_sanitize_error(p_error) end,
    case when p_ok then 1 else 0 end,
    case when p_ok then 0 else 1 end,
    greatest(0, coalesce(p_items_seen, 0)), now(),
    case when p_ok then 'ok' else 'failed' end,
    greatest(60, p_refresh_minutes), greatest(30, p_retention_days), now() + make_interval(mins => v_next_minutes),
    greatest(0, coalesce(p_duration_ms, 0)), greatest(0, coalesce(p_items_seen, 0)),
    greatest(0, coalesce(p_new_count, 0)), greatest(0, coalesce(p_duplicate_count, 0)),
    greatest(0, coalesce(p_invalid_count, 0)), greatest(0, coalesce(p_matched_count, 0))
  )
  on conflict (source_key) do update set
    label = excluded.label,
    platform = excluded.platform,
    url = excluded.url,
    city = excluded.city,
    enabled = true,
    last_attempt_at = excluded.last_attempt_at,
    last_success_at = case
      when p_ok then excluded.last_success_at
      else public.discovery_sources.last_success_at
    end,
    last_error = excluded.last_error,
    success_count = public.discovery_sources.success_count + case when p_ok then 1 else 0 end,
    failure_count = public.discovery_sources.failure_count + case when p_ok then 0 else 1 end,
    items_seen = excluded.items_seen,
    updated_at = excluded.updated_at,
    last_status = excluded.last_status,
    refresh_minutes = excluded.refresh_minutes,
    retention_days = excluded.retention_days,
    next_attempt_at = excluded.next_attempt_at,
    last_duration_ms = excluded.last_duration_ms,
    last_items_seen = excluded.last_items_seen,
    last_new_count = excluded.last_new_count,
    last_duplicate_count = excluded.last_duplicate_count,
    last_invalid_count = excluded.last_invalid_count,
    last_matched_count = excluded.last_matched_count;
end;
$$;

revoke execute on function public.record_discovery_source_result(
  text, text, text, text, text, boolean, integer, integer, integer, integer, integer, integer, text, integer, integer
) from public, anon, authenticated;
grant execute on function public.record_discovery_source_result(
  text, text, text, text, text, boolean, integer, integer, integer, integer, integer, integer, text, integer, integer
) to service_role;

-- 이미 social 이 들어가 있지만, 이전 Migration 이 일부만 적용된 DB 에서도 안전하게 재확인한다.
do $$
begin
  alter table public.discovery_runs drop constraint if exists discovery_runs_run_type_check;
  alter table public.discovery_runs
    add constraint discovery_runs_run_type_check
    check (run_type in ('osm', 'seed', 'curation', 'manual', 'social'));
end $$;

comment on table public.discovery_sources is
  'SNS·현지 매체 수집 출처의 마지막 시도/성공, 성공·실패 횟수, 수집·신규·중복·검증 실패, 갱신 주기와 backoff. 실패해도 기존 discovery_evidence 는 유지한다.';

-- ===== end: 20261130120000_discovery_social_integrity.sql =====

-- ===== begin: 20261130180000_explicit_table_privileges.sql =====
-- 20261130180000_explicit_table_privileges.sql
--
-- 목적: RLS 는 "행"을 제한하지만, 테이블 권한(GRANT)이 없으면 PostgREST 가
--       401 42501(insufficient_privilege, "Grant the required privileges ...")을 돌려준다.
--       로컬 `supabase db reset` 은 플랫폼 기본 권한이 있어 통과하지만, 다른 방식으로
--       만들어진 원격 프로젝트에서는 authenticated 에게 테이블 권한이 없을 수 있다.
--       (2026-11-30 원격 probe: publishable key 로 /rest/v1/trips → 401 42501)
--
-- 원칙:
--   1) 28개 테이블 모두 RLS 가 켜져 있다. 권한을 넓혀도 행 노출은 RLS 가 막는다.
--   2) 비로그인(anon)에게 테이블 권한을 주지 않는다. discovery 정책도 authenticated 전용이다.
--   3) discovery_sources / discovery_runs 는 **컬럼 단위 권한**을 쓴다.
--      내부 오류(last_error)와 실행 통계(errors, stats)를 authenticated 에게도 숨기는
--      보장(20261130120000)이므로 테이블 전체 GRANT 대상에서 제외한다.

grant usage on schema public to anon, authenticated;

-- 컬럼 단위 권한 테이블을 제외한 나머지에만 테이블 권한을 준다.
do $$
declare
  t text;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
      and tablename not in ('discovery_sources', 'discovery_runs')
  loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end
$$;

-- RPC(save_trip, save_library 등)는 로그인 사용자만 실행한다. anon 에게는 주지 않는다.
grant execute on all functions in schema public to authenticated;

-- 앞으로 추가되는 테이블도 같은 규칙을 따르게 한다.
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;

-- ===== end: 20261130180000_explicit_table_privileges.sql =====

-- ===== begin: 20261130190000_discovery_column_grants_restore.sql =====
-- 20261130190000_discovery_column_grants_restore.sql
--
-- 20261130180000 적용 직후 로컬 RLS 테스트에서 발견된 회귀를 복구한다.
-- 당시 180000 이 `grant ... on all tables`로 discovery_sources/discovery_runs 까지
-- 테이블 전체 SELECT 를 주면서, 내부 오류·통계 컬럼 차단(20261130120000)이 풀렸다.
-- 180000 은 이후 수정되어 두 테이블을 제외하지만, 이미 적용된 DB 를 위해 이 migration 이
-- 컬럼 단위 권한을 다시 고정한다. idempotent 하다.

revoke all on public.discovery_sources from anon, authenticated, public;
grant select (
  source_key, label, platform, url, city, enabled,
  last_attempt_at, last_success_at, success_count, failure_count, items_seen, updated_at,
  last_status, refresh_minutes, retention_days, next_attempt_at, last_duration_ms,
  last_items_seen, last_new_count, last_duplicate_count, last_invalid_count, last_matched_count
) on public.discovery_sources to authenticated;

revoke all on public.discovery_runs from anon, authenticated, public;
grant select (id, run_type, status, started_at, finished_at)
  on public.discovery_runs to authenticated;

-- ===== end: 20261130190000_discovery_column_grants_restore.sql =====
