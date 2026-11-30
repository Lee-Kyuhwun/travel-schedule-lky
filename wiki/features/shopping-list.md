---
title: 사올 것 리스트
type: feature
updated: 2026-11-29
sources: [src/Sheet.tsx, src/logic.ts, src/lib/db.ts, src/convini.ts, src/ConviniScreen.tsx, src/styles.css, src/ui-system.css, src/logic.test.ts, src/lib/db.test.ts, src/convini.test.ts, tests/e2e/shopping-list.spec.ts, supabase/migrations/20261128130000_shopping_taxfree.sql, DESIGN.md, docs/database.md]
---

# 사올 것 리스트

여행별 쇼핑 품목을 **상품명·전체 가격·메모·사진·구매 완료**만으로 관리하는 간단한 체크리스트다. 2026-11-29에 수량·세금 포함/제외·소비세율·면세 가능 여부·환급 수수료·매장·구매일·사용 목적·통합 면세 카운터·환율 입력을 화면과 앱 모델에서 제거했다. 준비물(`checklist_items`)과 의미가 달라 별도 테이블 `shopping_items`를 쓴다.

## 현재 모델

```ts
export type ShopItem = {
  id: string
  text: string
  done: boolean
  price?: number   // 상품 전체 구매 금액(JPY). 수량을 곱하지 않는다.
  image?: string
  memo?: string
  sourceUrl?: string
  sourceLabel?: string
}
```

- 가격은 **선택**이다. 비어 있으면 목록에는 남지만 합계에서 빠진다. 합계는 `list.reduce((sum, x) => sum + (x.price ?? 0), 0)`로 매 렌더 계산하므로 수정·삭제 직후 다시 계산된다.
- 사진은 브라우저에서 긴 변 640px JPEG로 줄인 data URL을 `shopping_items.image`에 넣는다. 사진이 없으면 썸네일 열 자체를 만들지 않는다.
- 메모·가격·사진·원본 링크가 없으면 해당 DOM 요소도 만들지 않아 빈 줄이 생기지 않는다.
- `sourceUrl`·`sourceLabel`은 편의점 도감에서 자동 입력한 원본 링크다. 새 입력 필드는 아니며 수정 저장 때 기존 값을 보존한다.

## 기존 수량 데이터 호환

DB 컬럼 `qty`·`price_mode`·`tax_rate`는 **삭제하지 않았다.** 기존 행을 읽을 때 `src/logic.ts`의 `legacyShopTotal()`이 전체 구매 금액으로 변환한다.

| 이전 행 | 새 `price` |
|---|---|
| `price_yen=11000`, `qty=2`, `price_mode=included` | `22000` |
| `price_yen=10000`, `qty=2`, `price_mode=excluded`, `tax_rate=10` | `22000` (세액 1,000을 더한 단가 11,000 × 2) |
| `price_yen=NULL` | 가격 없음 |
| `qty=NULL` | 1개로 본다 |

- `src/lib/db.ts`의 `toTrip()`과 `src/logic.ts`의 `validateState()`가 같은 변환을 쓴다. DB 백업 가져오기와 기존 행 읽기가 같은 결과를 낸다.
- 새 저장은 `price`(전체 금액)을 `price_yen`에 쓰고 `qty`·`price_mode`·`tax_rate`를 보내지 않는다. `save_trip()`은 빠진 필드를 NULL로 저장한다.
- 기존 행을 완료 체크만 해도 앱 상태는 이미 전체 금액으로 정규화되어 있으므로, 다음 저장에서 총액이 보존된다.
- 기존 컬럼 삭제·데이터 변환 마이그레이션은 만들지 않았다. 데이터 손실 없이 읽기 호환을 유지하는 쪽을 택했다.

## 화면

`src/Sheet.tsx`의 `Shopping`이 추가·수정 폼과 목록을 함께 담당한다.

### 상단 요약

- 전체 상품 가격 합계 `¥N` 하나만 표시한다.
- `localStorage`의 기존 키 `pinlog.fx.jpy100krw`가 양수이면 `약 ₩N`을 보조로 표시한다. **환율 입력 UI는 없다.** 값이 없거나 0이면 원화 줄을 숨긴다.
- 전체 수량·예상 결제·예상 면세 환급·환급 후 지출·완료/예정 금액은 표시하지 않는다.

### 추가·수정 폼

| 입력 | 필수 | 비고 |
|---|---|---|
| 상품명 | 예 | 1~200자 |
| 가격 (JPY) | 아니오 | 상품 전체 금액, 0~1억 엔 |
| 메모 | 아니오 | 1~1000자 |
| 구매 완료 | 아니오 | 체크박스 |
| 사진 | 아니오 | 이미지 파일, 썸네일 미리보기 |

- 한 화면 폼 하나로 추가와 수정을 같이 쓴다. 수정 시 기존 상품명·가격·메모·완료·사진이 채워진다.
- 수량·가격 기준·세율·면세·환급 수수료·매장·구매일·사용 목적·카운터·환율 입력은 없다.
- 수정 시 원본 링크·출처 라벨은 폼에 노출하지 않고 저장 때 보존한다.

### 목록

- 왼쪽에 구매 완료 체크박스.
- 상품명과 가격을 같은 줄에 두고, 가격이 있으면 오른쪽에 `¥N`.
- 메모가 있으면 상품명 아래에 표시.
- 사진이 있으면 48px 썸네일, 누르면 기존 라이트박스로 크게 본다.
- 완료 상품은 이름·가격에 취소선과 muted 색을 적용한다.
- 수정·삭제 버튼 유지. 삭제는 확인 단계 없이 즉시 반영한다.
- 항목이 4개 이상이면 공통 `SearchInput`으로 상품명을 찾을 수 있다.
- 목록이 비면 `EmptyState`로 안내하고, 검색 결과가 없으면 별도 빈 상태를 보여준다.

## 편의점 도감 연동

`src/convini.ts`의 `shopItemOf()`가 상품명·공식 표시가(세금 포함 1개 가격)·원본 링크·일본어명 메모·사진을 채운다. `appendProduct()`는 원본 링크가 같거나 상품명이 같으면 중복을 막는다. `store`·`useFor`가 없어져 브랜드별 묶음·현지에서 먹기/가져오기 구분은 더 이상 사올 것 모델에 없다.

## 반응형

`src/styles.css`의 `.shop-*` 규칙.

- 사진이 없으면 `grid-template-columns: 28px minmax(0, 1fr)`, 있으면 `28px 48px minmax(0, 1fr)`라 빈 썸네일 열이 생기지 않는다.
- 상품명·가격은 `flex-wrap`으로 줄바꿈하고, 메모는 `overflow-wrap: anywhere`로 긴 문자열도 넘치지 않는다.
- 600px 이상에서는 기존 편집 화면의 목록 열(시트) 폭을 그대로 쓰고, 840px 이상 지도 2열 레이아웃도 바꾸지 않았다.
- `tests/e2e/shopping-list.spec.ts`가 390·673·1280px에서 시트와 페이지의 `scrollWidth - clientWidth <= 1`을 확인한다.

## 검증

- `npx tsc --noEmit` 통과.
- `npm test` **193/193** 통과. `logic.test.ts`는 기존 수량→총액 변환·새 필드만 보존·잘못된 사진 제거를, `db.test.ts`는 `11000×2=22000` 매핑을, `convini.test.ts`는 가격·원본·중복을 검사한다.
- `npm run design:check` 통과(8 passed, 1 warning).
- `E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test tests/e2e/shopping-list.spec.ts` desktop/mobile **2/2** 통과. 상품 추가(사진·메모·가격)·가격 없는 상품의 빈 영역 없음·수정·삭제·완료 체크·취소선·새로고침 유지·원화 보조·390/673/1280px 가로 넘침·편의점 도감 `담기` 후 같은 목록 저장을 확인했다.
- RLS 통합 테스트(`npm run test:rls`)는 실행을 시도했지만 `.env.local`이 가리키는 원격 Supabase 프로젝트의 publishable key가 `401 Invalid API key`로 거부되어 13건 모두 실행 전에 실패했다. `tests/rls.test.ts`는 새 `price`·`memo`·`source_url` 저장 기대값으로 갱신했지만 실제 RPC 저장은 미검증이다.

## 한계

- 실제 Galaxy Z Fold·Safari 실기기는 확인하지 못했다. 390/673/1280px Chromium 뷰포트로 대체했다.
- `shopping_items.price_yen`의 DB CHECK 상한은 1억 엔이다. 새 입력 상한도 1억 엔이라 새 데이터는 맞지만, 이전 단가×수량 총액이 1억 엔을 넘는 예외 행은 표시는 되더라도 다음 저장에서 제약에 걸릴 수 있다. 이번 작업에서는 파괴적 마이그레이션을 만들지 않았다.
- 기존 `qty`·`price_mode`·`tax_rate` 컬럼은 호환을 위해 DB에 남아 있다. 새 앱은 쓰지 않는다.
- 환율은 기존 브라우저 값만 읽는다. 다른 기기·계정과 동기화되지 않고, 환율 API도 호출하지 않는다.
- 세금·면세 환급 계산 기능은 사올 것 화면에서 완전히 제거됐다. 편의점 상품 상세의 세전 참고가(`netProductPrice`)는 상품 카탈로그 표시용으로만 남아 있다.
