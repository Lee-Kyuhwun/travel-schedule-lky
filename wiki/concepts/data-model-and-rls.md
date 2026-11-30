---
title: 데이터 모델과 RLS
type: concept
updated: 2026-11-28
sources: [docs/database.md, docs/adr-0001-nextjs-supabase.md, supabase/migrations/20261116000000_init.sql, supabase/migrations/20261125120000_shopping.sql, supabase/migrations/20261128130000_shopping_taxfree.sql, src/logic.ts, 9512b63, 7e4b4d9]
---

# 데이터 모델과 RLS

상세 ERD 와 정책 표는 raw 문서 `docs/database.md` 가 원본이다. 여기에는 판단에 필요한 규칙만 요약한다.

## 테이블
init 마이그레이션 11개: `profiles`, `trips`, `places`, `itinerary_items`, `flights`, `stays`, `checklist_items`, `expenses`, `saved_places`, `collections`, `collection_places`.
**12번째 `shopping_items`**(`20261125120000_shopping.sql`)는 사진·수량·검색에서 시작해, `20261128130000_shopping_taxfree.sql`에서 가격·세율·면세·매장·구매일·메모·수수료 컬럼을 얻었다. 2026-11-29 사올 것 화면을 상품명·전체 가격·메모·사진·완료로 단순화하면서 새 저장은 `price_yen`(전체 금액)·`memo`·`image`·`source_url`·`source_label`만 쓴다. 나머지 쇼핑 컬럼은 이전 행 호환용으로 남긴다. ERD 는 `docs/database.md`에 반영했다.

## 핵심 규칙
- 기본키는 전부 UUID. 앱이 `crypto.randomUUID()` 로 미리 만들어 낙관적 업데이트와 맞춘다.
- 여행 날짜는 `date`, 방문·항공 시각은 타임존 없는 **현지 벽시계 시각**. 일정의 실제 날짜 = `start_date + day_index`.
- 순서는 `position`(0부터) + `UNIQUE(trip_id, day_index, position)`. `shopping_items` 도 `UNIQUE(trip_id, position)`.
- 쇼핑 가격은 **1엔 단위 정수 `price_yen`** 이고, 새 행에서는 상품 전체 구매 금액을 뜻한다. 세전가·세액·환급액은 더 이상 계산·저장하지 않는다. 이전 행의 `qty`·`price_mode`·`tax_rate`는 `src/logic.ts`의 `legacyShopTotal()`로 전체 금액을 보존하는 데만 읽는다 → [일본 면세 계산](japan-tax-free-calculation.md).
- 여행 삭제 → 자식 cascade. 일정·보관함이 참조 중인 장소는 restrict.
- Google 장소는 **Place ID 만 저장** → [Google 장소 데이터 규칙](google-places-policy.md). `places_shape` CHECK 가 막는다.
- `provider = 'custom'` 직접 등록 장소는 스키마·RLS 만 있고 화면이 없다.

## 쓰기 경로
화면은 테이블에 직접 쓰지 않고 RPC 두 개를 부른다. 둘 다 `security invoker` 라 호출자 RLS 가 그대로 적용된다.
- `save_trip(p jsonb)`: 여행 한 건 + 일정·항공·숙소·준비물·**쇼핑**·가계부를 한 트랜잭션으로. 기간과 일차 수가 다르면 거부. `20261128130000`에서 쇼핑 확장 컬럼과 `stays.day_indexes`를 저장하도록 재정의했다.
- `save_library(p_vault, p_collections)`: 보관함·컬렉션을 한 번에.
동기화 동작은 [낙관적 동기화](optimistic-sync.md).

## RLS
- `trips`, `saved_places`, `collections`: `user_id = auth.uid()` (USING + WITH CHECK 라 소유자 바꿔치기 불가).
- 자식 테이블(`itinerary_items`, `flights`, `stays`, `checklist_items`, `expenses`, `shopping_items`): 부모 여행 소유자만. 쇼핑 확장·간소화는 RLS 정책을 바꾸지 않았다.
- `anon` 은 모든 테이블 권한 회수, `ping()` 만 실행 가능.
- 검증: `npm run test:rls` (사용자 A·B 분리 테스트). service role / secret 키는 이 앱에서 쓰지 않는다.

## 사진 저장 방식
`shopping_items.image` 는 브라우저에서 줄인 data URL 을 그대로 text 컬럼에 넣고 400000자 이하로 제한한다. 로컬 Supabase 를 `storage-api` 없이 띄우기 때문에 파일 저장소를 쓰지 않았다. 나중에 Storage URL 로 바꿔도 같은 컬럼을 쓸 수 있다(마이그레이션 주석). → [사올 것 리스트](../features/shopping-list.md)

## 여행 홈 place_id 캐시 (2026-11-28, `20261128120000_curated_place_ids.sql`)
- `curated_place_ids(spot_key PK, place_id, resolved_at)`: 편집 추천 key → Google place_id. 인증 사용자 SELECT 만, 쓰기는 `remember_curated_place` RPC(security definer, first-writer-wins).
- `curated_spot_keys(spot_key PK)`: RPC 가 받는 key 화이트리스트(= `src/curation.ts` SPOTS, `curation.test.ts` 가 일치 검사). 클라이언트 권한 없음.
- place_id 형식 `^[A-Za-z0-9_-]{10,}$` + 300자 이하. Postgres 정규식 반복 상한이 255라 `{10,300}` 은 쓸 수 없다. → [여행 홈](../features/trip-home.md)
