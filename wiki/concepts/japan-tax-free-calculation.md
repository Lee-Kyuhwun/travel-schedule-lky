---
title: 일본 면세 계산 (사올 것 화면에서 제거됨)
type: concept
updated: 2026-11-29
sources: [src/logic.ts, src/lib/db.ts, src/Sheet.tsx, src/logic.test.ts, supabase/migrations/20261128130000_shopping_taxfree.sql, "https://www.mlit.go.jp/kankocho/tax-free/page01_000001_00021.html", "https://www.customs.go.jp/kaigairyoko/taxrefund/jpn.htm", "https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6371.htm"]
---

# 일본 면세 계산 (사올 것 화면에서 제거됨)

2026-11-29에 사올 것 리스트의 **면세 계산·환급 기능을 화면과 앱 모델에서 제거**했다. 이 페이지는 왜 제거했는지, 기존 데이터의 전체 구매 금액을 어떻게 보존했는지, 그리고 공식 제도는 무엇이었는지 기록한다. 현재 앱은 소비세율·면세 가능 여부·환급 수수료를 입력받지 않고, 세전가·세액·환급액을 계산하거나 표시하지 않는다.

## 현재 앱에서 남은 것

- `ShopItem.price`는 **상품 전체 구매 금액(JPY)** 하나다. 수량을 곱하거나 세금을 더하지 않는다.
- 상단 요약은 전체 상품 가격 합계와, 기존 `pinlog.fx.jpy100krw` 환율이 있을 때의 원화 보조뿐이다.
- `shopAmount()`·`shopGroups()`·`shopSummary()`·`ShopGroup`·`ShopAmount`·`TAX_FREE_MIN`은 삭제했다.
- DB의 `qty`·`price_mode`·`tax_rate`·`tax_free`·`tax_free_counter`·`store`·`purchased_on`·`refund_fee_pct`·`use_for` 컬럼은 삭제하지 않았다. 이전 행을 읽기 위한 호환 컬럼이다. 새 저장은 이 필드를 보내지 않아 NULL이 된다.
- 편의점 상품 상세의 `netProductPrice()`(공식 표시가에서 세전 참고가 역산)는 **상품 카탈로그 표시용**으로 남아 있다. 사올 것 합계·환급 계산과는 무관하다.

## 기존 데이터의 전체 금액 보존

`src/logic.ts`의 `legacyShopTotal(price, qty, priceMode, taxRate)`가 이전 행을 새 전체 금액으로 바꾼다.

| 이전 입력 | 변환 |
|---|---|
| 세금 포함가 `unit`, 수량 `qty` | `unit × qty` |
| 세금 제외가 `unit`, 세율 `rate`, 수량 `qty` | `(unit + floor(unit × rate / 100)) × qty` |
| `qty` 없음 | 1개 |
| `price` 없음·음수·비유한값 | 가격 없음 |

예: `¥11,000`(10% 포함) × 2 = `¥22,000`. `¥10,000`(10% 제외) × 2 = `¥11,000 × 2 = ¥22,000`. 이 값이 새 `price`가 되어 상단 합계에 들어간다. DB 매핑(`src/lib/db.ts`)과 백업 검증(`validateState`)이 같은 함수를 쓴다.

## 공식 제도 (역사적 배경)

확인한 1차 자료:

- 일본 관광청: <https://www.mlit.go.jp/kankocho/tax-free/page01_000001_00021.html>
- 일본 세관: <https://www.customs.go.jp/kaigairyoko/taxrefund/jpn.htm>
- 국세청 No.6371(세금 포함가에서 세액 역산): <https://www.nta.go.jp/taxes/shiraberu/taxanswer/shohi/6371.htm>

2026-11-01 구매분부터 매장에서 세금 포함가로 결제하고, 출국 시 세관 확인을 거쳐 소비세 상당액을 돌려받는 방식이다. 구매일로부터 90일 이내 출국·세관 확인 조건이 안내되어 있다.

- 면세 기준: 동일 매장·동일 날짜의 세금 제외 합계 **¥5,000 이상**.
- 금·백금 지금, 금화·백금화, 비과세 물품은 대상에서 제외.
- 소모품 특수 포장은 폐지됐지만 일본 안에서 소비·사용한 소모품은 환급 대상이 아니다.
- 일반 상품/소모품 구분과 50만 엔 상한의 2026-11-01 이후 처리는 공식 문구를 끝까지 확인하지 못했다. **미확인.**

## 제거 이유

- 상품 하나를 등록하는 데 수량·가격 기준·세율·면세 여부·수수료·매장·날짜·사용 목적·카운터·환율 입력이 필요해 여행 중 빠른 체크에 맞지 않았다.
- 면세 환급은 매장·세관·환급 대행사 처리 결과에 따라 달라져 앱의 예상치를 확정값처럼 오해할 여지가 있었다.
- 사용자 요구는 상품명·전체 가격·메모 중심의 단순 체크리스트였다.

## 한계

- 기존 행의 면세·매장·사용 목적 정보는 새 모델로 가져오지 않는다. 전체 구매 금액·메모·사진·원본 링크만 보존한다.
- 기존 단가×수량 총액이 DB CHECK 상한(1억 엔)을 넘는 예외 행은 표시는 되지만 다음 저장에서 제약에 걸릴 수 있다. 이번 작업에서는 스키마를 바꾸지 않았다.
- 공식 제도 설명은 기록용이며, 현재 앱은 면세 적격 여부를 판정하지 않는다.
