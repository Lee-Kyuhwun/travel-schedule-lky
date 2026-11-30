# 지도 POI·벡터 지도 운영 반영 절차

이 문서는 `20261129180000_nearby_discovery_places.sql`과 후속
`20261129210000_map_poi_lookup.sql`을 운영 Supabase에 적용할 때의 순서·검증·롤백을
정리한다. **원격 DB 변경·배포는 이 문서를 검토하고 승인한 뒤에만 실행한다.**

## 1. 적용 순서

1. `20261129180000_nearby_discovery_places.sql`이 운영에 적용됐는지 확인한다.
   - 함수 `public.nearby_discovery_places(double precision, double precision, double precision, double precision, integer)`
   - `discovery_places` RLS(authenticated SELECT active)와 `curated_place_ids`
2. `20261129210000_map_poi_lookup.sql`을 적용한다.
   - PostGIS(`extensions` 스키마) 활성화
   - `discovery_places.address`, `opening_hours`, `phone` 추가
   - 생성 컬럼 `geom geometry(Point,4326)` + GiST 인덱스
   - 반환 컬럼이 늘어난 RPC를 `DROP FUNCTION` 후 재생성(같은 시그니처)
   - `authenticated` 실행 권한만 부여, `public/anon` 회수
3. 새 앱 코드(`/api/v1/poi-lookup`, `VectorMap`, `PlaceDetail`)를 배포한다.
   - 마이그레이션이 먼저다. 새 코드가 먼저 뜨면 이전 RPC가 `address` 등을 반환하지 않아도
     앱은 생존하지만, PostGIS 조회·300 상한·상세 필드는 동작하지 않는다.
4. Vercel Preview에서 아래 2번 환경변수를 확인하고, Preview URL에서 지도·POI를 검증한다.
5. Production 배포 후 같은 검증을 반복한다.

### 로컬 검증(이미 수행)

```bash
npx supabase migration up --local
npm run check
npm run build
E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test
npm run bench:map
```

### 운영 적용(승인 후에만)

```bash
npx supabase link --project-ref <project-ref>
npx supabase migration list
npx supabase db push --dry-run   # CLI가 지원하는 경우 변경 대상을 먼저 확인
npx supabase db push
```

`db push`는 여러 마이그레이션을 순서대로 적용한다. 적용 중에는 함수 재생성과
생성 컬럼 계산 때문에 `discovery_places` 쓰기가 잠시 대기할 수 있다. 대량 테이블이면
유지보수 시간대에 실행한다. `CREATE INDEX`는 마이그레이션 안에서 일반 인덱스로 만들므로
`CONCURRENTLY`가 아니다(트랜잭션 마이그레이션과 호환).

## 2. 환경변수·Vercel Preview

| 변수 | 용도 | Preview |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | 브라우저/서버 Supabase | Preview용 프로젝트 또는 운영 URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | RLS가 적용되는 공개 키 | 필수. secret/service key 금지 |
| `OVERPASS_ENDPOINT` | 선택. 기본 `https://overpass-api.de/api/interpreter` | 테스트용 endpoint를 쓸 때만 |

- Vercel Preview가 운영 Supabase를 바라보게 할 경우, **마이그레이션이 Preview 배포보다 먼저**
  적용돼야 한다. 그렇지 않으면 이전 RPC가 새 컬럼을 반환하지 않는다(앱은 생존).
- Preview에서 `NEXT_PUBLIC_*`를 바꾸면 재빌드가 필요하다(빌드 시 인라인).
- Google 키는 이번 기능에 필요하지 않다. POI 조회·상세·저장·일정 추가는 Google 호출 0회다.
- Overpass는 공개 무료 endpoint라 rate limit·장애가 있을 수 있다. 라우트는 실패 시
  클릭한 이름·좌표로 manual 폴백을 반환하므로 일정 추가 자체는 막히지 않는다.

## 3. 적용 후 검증 SQL

```sql
-- 함수 존재·권한 (security invoker, authenticated만)
select p.proname, p.prosecdef, p.proacl
from pg_proc p
where p.proname = 'nearby_discovery_places';

-- PostGIS·인덱스
select extname, extnamespace::regnamespace from pg_extension where extname = 'postgis';
select indexname from pg_indexes
where tablename = 'discovery_places' and indexname = 'discovery_places_geom_gix';

-- 새 컬럼
select column_name, data_type, is_generated
from information_schema.columns
where table_name = 'discovery_places'
  and column_name in ('address','opening_hours','phone','geom');

-- authenticated만 실행 가능한지 (anon은 false)
select has_function_privilege('anon',
  'public.nearby_discovery_places(double precision,double precision,double precision,double precision,integer)',
  'execute') as anon_exec,
  has_function_privilege('authenticated',
  'public.nearby_discovery_places(double precision,double precision,double precision,double precision,integer)',
  'execute') as auth_exec;
```

브라우저 검증:

- 로그인 후 지도에서 `.map-canvas.freemap`·`.fm-poi`가 보이고, DB POI 상세가 열린다.
- 지도 기본 POI(캔버스 라벨)를 클릭하면 `/api/v1/poi-lookup`이 200으로 응답하고
  DB→Overpass→manual 순서의 결과가 상세 카드로 이어진다.
- Google 요청을 차단해도 상세·저장·일정 추가·새로고침이 된다.
- 673×841·841×673 Fold viewport에서 마커가 유지된다.
- 비로그인으로 `/api/v1/poi-lookup`·`/api/v1/nearby-pois`를 호출하면 proxy가 `/login`으로 307 리다이렉트한다(로컬 확인). 라우트 내부에서도 `getUser()`가 없으면 401을 반환한다.
- 다른 사용자의 여행 데이터는 RLS로 보이지 않는다. 로컬은 `npm run test:rls:local`(13/13), 또는 운영 계정 2개로 확인한다.

## 4. 롤백

마이그레이션은 컬럼·인덱스를 추가하고 RPC를 재생성한다. 앱을 이전 버전으로 되돌릴 때는
먼저 앱을 롤백한 뒤 아래 SQL을 검토·실행한다. `discovery_places`의 기존 데이터는
삭제하지 않는다.

```sql
begin;

-- 1) 이전 17컬럼(place_key…place_id) 반환 RPC로 복구 (20261129180000 본문)
drop function if exists public.nearby_discovery_places(double precision,double precision,double precision,double precision,integer);
-- 20261129180000_nearby_discovery_places.sql 의 create function 본문을 그대로 실행한다.
-- 이전 함수는 address/opening_hours/website/phone 을 반환하지 않는다.

-- 2) 새 인덱스·생성 컬럼 제거
drop index if exists public.discovery_places_geom_gix;
alter table public.discovery_places drop column if exists geom;

-- 3) 새 상세 컬럼 제거(값을 보존하려면 이 단계는 생략)
alter table public.discovery_places
  drop column if exists address,
  drop column if exists opening_hours,
  drop column if exists phone;

-- 4) PostGIS는 다른 기능이 쓸 수 있으므로 제거하지 않는다.
commit;
```

- `geom` 삭제는 저장 데이터가 아니라 파생 컬럼이므로 손실이 없다.
- `address/opening_hours/phone`은 이번 릴리스에서 새로 채운 값이므로, 보존이 필요하면
  `drop` 전에 별도 백업한다.
- 이전 함수 본문을 실행하기 전에 `supabase/migrations/20261129180000_nearby_discovery_places.sql`의
  `create or replace function` 부분을 그대로 사용한다. 함수 반환 타입이 달라
  `create or replace`만으로는 되돌릴 수 없고 `drop function`이 필요하다.

## 5. 남는 위험

- 실제 운영 Supabase·Vercel·실기기 Fold/Safari는 이 저장소에서 검증하지 못했다.
- Overpass 공개 endpoint의 rate limit·장애·데이터 지연은 운영에서 계속 관찰해야 한다.
- OSM 원본의 폐업·이름·좌표 오류는 자동 등록하지 않는 후보 선택으로 완화하지만 없애지 못한다.
- Google 평점·사진·리뷰는 이번 무료 경로에서 제공하지 않는다. 실제 Google Place ID가 있는
  DB 행에서만 사용자가 명시적으로 상세를 요청할 수 있다.
