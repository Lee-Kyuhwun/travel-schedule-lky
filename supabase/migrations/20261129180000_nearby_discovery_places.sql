-- 지도 기본 POI 클릭: 현재 보이는 영역에서 가까운 discovery_places 를 돌려준다.
--
-- 왜 필요한가:
--   OSM 래스터 타일의 POI 는 픽셀이라 클릭·식별이 불가능하다. 앱이 이미 수집한
--   discovery_places(ODbL)를 지도 위 클릭 레이어로 그리려면, 화면 영역 안의 장소를
--   지도 중심에서 가까운 순서로 제한 개수만 읽어야 한다. PostgREST 로 전체를 받아
--   앱에서 자르면 도심에서 수천 행을 내려받게 되므로 DB 에서 정렬·제한한다.
--
-- 식별자 우선:
--   place_key 는 `도시:osm-node-123` 처럼 OSM 원본 ID 를 담는다. curated_place_ids 에
--   이미 확인된 Google place_id 가 있으면 함께 돌려주고, 없으면 앱은 OSM key 기반
--   대체 ID 로 상세·저장을 처리한다(좌표 근접만으로 다른 가게를 합치지 않는다).

create or replace function public.nearby_discovery_places(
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
  place_id text
)
language sql
stable
security invoker
set search_path = public
as $$
  with box as (
    select
      p_north as north,
      p_south as south,
      p_east  as east,
      p_west  as west,
      (p_north + p_south) / 2.0 as center_lat,
      (p_east  + p_west)  / 2.0 as center_lng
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
    cpi.place_id
  from public.discovery_places dp
  cross join box b
  left join public.curated_place_ids cpi on cpi.spot_key = dp.place_key
  where dp.active
    and dp.lat between b.south and b.north
    and dp.lng between b.west and b.east
    and b.north > b.south
    and b.east > b.west
  order by
    -- 위도 1도와 경도 1도의 실제 거리 차이를 보정해 화면 중심에서 가까운 순서로 정렬한다.
    power(dp.lat - b.center_lat, 2)
      + power((dp.lng - b.center_lng) * cos(radians(b.center_lat)), 2),
    dp.name_ko
  limit least(greatest(coalesce(p_limit, 80), 1), 120)
$$;

comment on function public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer) is
  '지도 POI 레이어: 현재 영역의 활성 discovery_places 를 중심 거리순으로 최대 120개 반환한다.';

revoke all on function public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer) from public, anon;
grant execute on function public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer) to authenticated;
