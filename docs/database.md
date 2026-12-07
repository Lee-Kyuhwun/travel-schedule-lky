# 데이터베이스 설계 (Supabase PostgreSQL)

마이그레이션: `supabase/migrations/20261116000000_init.sql` 부터 `20261130120000_discovery_social_integrity.sql` 까지 · 타입: `src/lib/database.types.ts` (`npm run db:types` 로 재생성)

2026-11-30 로컬 확인: `npx supabase migration list`에서 위 최신 migration까지 로컬 DB 적용을 확인했고, `npm run test:rls:local` **14/14**를 통과했다. 원격 DB에는 적용하지 않았다. 배포 전 절차는 [지도·POI 운영 반영](map-poi-release.md)을 따른다.

## ERD

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "1:1 (가입 트리거)"
  AUTH_USERS ||--o{ TRIPS : owns
  AUTH_USERS ||--o{ SAVED_PLACES : owns
  AUTH_USERS ||--o{ COLLECTIONS : owns
  PROFILES }o--o| TRIPS : "last_trip_id (set null)"
  TRIPS ||--o{ ITINERARY_ITEMS : "cascade"
  TRIPS ||--o{ FLIGHTS : "cascade"
  TRIPS ||--o{ STAYS : "cascade"
  TRIPS ||--o{ CHECKLIST_ITEMS : "cascade"
  TRIPS ||--o{ SHOPPING_ITEMS : "cascade"
  TRIPS ||--o{ EXPENSES : "cascade"
  PLACES ||--o{ ITINERARY_ITEMS : "restrict"
  PLACES ||--o{ STAYS : "restrict"
  PLACES ||--o{ SAVED_PLACES : "restrict"
  SAVED_PLACES ||--o{ COLLECTION_PLACES : "cascade"
  COLLECTIONS ||--o{ COLLECTION_PLACES : "cascade"

  PROFILES { uuid id PK "= auth.users.id" text display_name uuid last_trip_id FK }
  TRIPS { uuid id PK uuid user_id FK text name text city text country date start_date date end_date }
  PLACES { uuid id PK text provider "google | custom" text provider_place_id "UNIQUE(provider, id)" uuid owner_id "custom 만" text name "custom 만" float lat float lng text category }
  ITINERARY_ITEMS { uuid id PK uuid trip_id FK int day_index "0 = 1일차" int position text kind "place | memo" uuid place_id FK text alias time visit_time int stay_minutes text memo }
  FLIGHTS { uuid id PK uuid trip_id FK int position text flight_no text from_code date dep_date time dep_time text to_code date arr_date time arr_time }
  STAYS { uuid id PK uuid trip_id FK int position uuid place_id FK text alias date check_in date check_out int[] day_indexes "비면 날짜로 계산" }
  CHECKLIST_ITEMS { uuid id PK uuid trip_id FK int position text text boolean done }
  SHOPPING_ITEMS { uuid id PK uuid trip_id FK int position text text boolean done text image int price_yen "새 행: 전체 금액 | 이전 행: 단가" int qty "이전 행 호환" text price_mode "이전 행 호환" numeric tax_rate "이전 행 호환" boolean tax_free "이전 행 호환" text tax_free_counter "이전 행 호환" text store "이전 행 호환" date purchased_on "이전 행 호환" text memo numeric refund_fee_pct "이전 행 호환" }
  EXPENSES { uuid id PK uuid trip_id FK int position date spent_on text title numeric amount text currency }
  SAVED_PLACES { uuid id PK uuid user_id FK uuid place_id FK "UNIQUE(user_id, place_id)" text alias text note int position }
  COLLECTIONS { uuid id PK uuid user_id FK text name "UNIQUE(user_id, name)" int position }
  COLLECTION_PLACES { uuid collection_id PK uuid saved_place_id PK }
```

모든 테이블에 `created_at` / `updated_at`(트리거로 자동 갱신)이 있습니다(`collection_places` 는 `created_at` 만).

## 설계 규칙

| 주제 | 결정 |
|---|---|
| 기본키 | 전부 UUID. 앱이 `crypto.randomUUID()` 로 미리 만들어 낙관적 업데이트와 맞춘다 |
| 날짜·시간 | 여행 날짜는 `date`, 방문·항공 시각은 **현지 벽시계 시각** `time`(타임존 없음). 일정의 실제 날짜 = `start_date + day_index` |
| 순서 | `position`(0부터) + `UNIQUE(trip_id, day_index, position)` |
| 중복 방지 | `places UNIQUE(provider, provider_place_id)`, `saved_places UNIQUE(user_id, place_id)`, `collections UNIQUE(user_id, name)` |
| 같은 장소 여러 날 | `itinerary_items` 는 장소를 FK 로 참조할 뿐이라 여러 날·여러 번 추가 가능 |
| 삭제 | 여행 삭제 → 자식 `cascade`. 일정·보관함이 참조 중인 장소는 `restrict`. 계정 삭제 → 전부 `cascade` |
| Google 데이터 | **Place ID 만 영구 저장**. 이름·주소·평점·리뷰는 저장하지 않는다 (약관 준수). 좌표는 `google_place_coords` 에 최대 30일. `places_shape` CHECK 가 google 행에 다른 값이 들어가는 것을 막는다. 화면 표시는 별칭·`place_snapshots`(OSM·자체 추천·직접 입력) 우선이며 Google 조회는 사용자가 버튼을 누를 때만 한다 |
| 장소 스냅샷 이전 | `fill_place_snapshots_from_catalog()` 가 일정·숙소·보관함이 참조하는 Google 장소에 `curated_place_ids`×`discovery_places` 이름·좌표를 빈 칸만 채운다. 마이그레이션 때 전체 1회, 앱 세션 시작 때 본인 것만(RLS). 재실행 안전 |
| 직접 등록 장소 | `provider = 'custom'` + `owner_id` 로 구분 (스키마·RLS 준비됨, 화면은 아직 없음) |
| 쇼핑 금액 | 새 화면은 상품의 **전체 구매 금액**을 1엔 단위 정수 `price_yen`에 저장한다. `qty`·`price_mode`·`tax_rate`는 이전 행을 읽어 전체 금액으로 변환하기 위한 호환 컬럼이며 새 저장에서는 쓰지 않는다. 세전가·세액·환급액은 더 이상 계산·저장하지 않는다 |

## 쓰기 경로 (트랜잭션)

화면은 테이블에 직접 쓰지 않고 두 RPC 를 부릅니다. 둘 다 `security invoker` 라 호출자의 RLS 가 그대로 적용됩니다.

- `save_trip(p jsonb)` — 여행 한 건과 일정·항공·숙소·준비물·쇼핑·가계부를 **한 트랜잭션**으로 저장. 일정 이동·순서 변경이 중간 상태로 남지 않는다. 기간과 일차 수가 다르면 거부. 새 쇼핑 앱은 `price`(전체 금액)·`memo`·`image`·`sourceUrl`만 보내고, RPC는 빠진 이전 필드를 NULL로 저장한다.
- `save_library(p_vault jsonb, p_collections jsonb)` — 보관함과 컬렉션을 한 번에 맞춘다(추가·수정·삭제).

## RLS 요약

| 테이블 | 정책 |
|---|---|
| `profiles` | 본인 행만 조회·수정 (생성은 가입 트리거, 삭제는 계정과 함께) |
| `trips`, `saved_places`, `collections` | `user_id = auth.uid()` 인 행만 (USING + WITH CHECK → 소유자 바꿔치기 불가) |
| `itinerary_items`, `flights`, `stays`, `checklist_items`, `expenses`, `shopping_items` | 부모 `trips` 의 소유자만 |
| `collection_places` | 컬렉션과 저장 장소가 **둘 다** 본인 것일 때만 |
| `places` | google 행: 로그인 사용자 조회·등록 가능, 수정·삭제 불가 / custom 행: 소유자만 |
| 비로그인(`anon`) | 모든 테이블 권한 회수. `ping()` 만 실행 가능 |

검증: `npm run test:rls` (사용자 A·B 분리 테스트 12건).

## 운영 DB 에 적용하기

```bash
npx supabase login
npx supabase link --project-ref <프로젝트 ref>
npx supabase db push          # 마이그레이션 적용 (새 테이블 생성뿐이라 기존 데이터를 지우지 않음)
npx supabase gen types typescript --linked > src/lib/database.types.ts
```
