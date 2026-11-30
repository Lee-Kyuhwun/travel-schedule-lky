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
