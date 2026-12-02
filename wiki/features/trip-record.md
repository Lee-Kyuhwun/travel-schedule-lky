---
title: 여행 기록 요약 (여행 종료 후)
type: feature
updated: 2026-12-01
sources: [src/tripRecord.ts, src/tripRecord.test.ts, src/TripRecordSection.tsx, src/lib/money.ts, src/TripHome.tsx, src/styles.css, tests/e2e/trip-status.spec.ts]
---

# 여행 기록 요약 (여행 종료 후)

> 2026-12-01 작업. 여행이 끝난 뒤 여행 홈에서 기존 데이터(일차별 일정·가계부·사올 것·보관함)를 카드 하나로 다시 본다.
> 새 페이지·새 테이블·새 저장 상태를 만들지 않고, 순수 요약 함수가 계산한 값만 보여준다.

## 1. 문제와 판단

- 기존 `TripStatusPanel` 의 여행 후 화면은 "여행을 마쳤어요 / 일정 n곳 · 사올 것 n개"와 바로가기만 보여줬다.
  일차별 일정·경비·구매 내역·메모는 `일정`·`여행 도구`로 들어가야 보였다.
- 그래서 `after` 단계에서만, 같은 여행 홈 위에 읽기 전용 카드 하나(`TripRecordSection`)를 **추가**한다.
  기존 상태 패널·카테고리 내비·전체보기·하단 내비·정렬/필터는 그대로 둔다.
- 실제 개선 가치가 있는 범위만 구현했다: 기간·일차별 등록 일정·통화별 경비·구매 완료 상품·메모·다음 여행 후보.
  SNS 공유·커뮤니티·새 가계부·자동 AI 여행 평가는 넣지 않았다.

## 2. 데이터 원칙

- **등록한 일정과 실제 방문을 구분한다.** `itinerary_items` 에 방문 완료 컬럼이 없으므로 요약의 `visited` 는 항상
  `null` 이고 화면에는 `실제 방문 · 기록 없음`으로 적는다. 방문했다고 추정하지 않는다.
- **여행 사진도 저장하지 않는다.** 여행 사진 필드가 없으므로 `photos` 는 항상 `null`, 화면에는
  `여행 사진 · 기록 없음`으로 적는다. 장소 카탈로그 사진(Commons/OSM)을 여행 사진으로 쓰지 않는다.
- **여행 기록을 새 테이블·새 상태로 복제하지 않는다.** `trip.days`·`trip.expenses`·`trip.shopping`·`state.vault`
  를 매번 읽어 계산만 한다(`src/tripRecord.ts`). DB Migration 없음.
- 같은 장소를 서로 다른 일차에 넣으면 `scheduled` 는 항목 수(2)로, `distinct` 는 Place ID(1)로 센다.
- 가격을 입력하지 않은 사올 것은 구매 완료 수에는 넣지만 구매 금액에는 0을 더한다(추정 금액을 만들지 않음).
- 일정이 하나도 없는 일차는 목록에서 숨긴다(빈 일차를 '다녀온 날'로 오해하지 않게).

## 3. 계산 요약 (`src/tripRecord.ts`)

| 필드 | 정의 |
| --- | --- |
| `period` / `totalDays` | `fmtPeriod`·`dayCount` 재사용, 양 끝 포함 |
| `days[]` | 일차 인덱스·날짜(`addDays`)·장소 수·메모 수·등록한 별칭(이름) |
| `scheduled` / `distinct` | 장소 항목 수 / 서로 다른 Place ID 수 |
| `expenses[]` / `expenseCount` | 통화별 합계(통화 코드순) / 경비 항목 수 |
| `shoppingDone` / `shoppingTotal` / `purchased` | 구매 완료 수 / 전체 수 / 완료 상품 가격 합계(JPY) |
| `memos` | 일정 메모 + 장소 메모(빈 문자열 제외) |
| `savedOnly` | 보관함에만 있고 일정에 없는 장소 수(다음 여행 후보) |
| `shoppingLeft` | 사지 않은 사올 것 수 |
| `visited` / `photos` | 항상 `null` (저장된 값 없음 — 추정 금지) |

## 4. 화면·접근

- `TripHome` 이 `status.phase === 'after'` 일 때 `tripRecord(trip, status, state.vault)` 를 계산해
  `TripRecordSection` 을 `TripStatusPanel` 아래에 렌더한다. `before`·`during`·`unknown` 에서는 `null` 이라
  아무것도 그리지 않는다.
- 접근: 여행 홈(`#/trip/<id>`)의 여행 후 화면. 새 라우트 없음(기존 여행 홈·여행 상세에서 접근).
- 금액은 `src/lib/money.ts` 의 `money`(통화)·`yen`(JPY)을 가계부·사올 것과 함께 쓴다. `Sheet.tsx` 의 지역
  함수를 옮겨 형식을 하나로 맞췄다(화면마다 새 형식을 만들지 않음).
- 표시: 여행 기간 / 등록한 일정 / 일차별 일정(이름 3곳 + `외 n곳`) / 여행 경비 / 사올 것 / 여행 메모 /
  실제 방문(기록 없음) / 여행 사진(기록 없음) / 다음 여행 참고(보관함·사지 않은 사올 것).
- 스타일: `.th-record`·`.th-record-rows` 만 추가하고 카드(`.th-status-card`)·토큰(`--line`·`--muted`·
  `--fs-sm`·`--font-head`·`--radius-md` 등)·`SectionTitle` 을 재사용한다. 새 색·그림자·그라데이션 없음
  (`npm run design:check` 11/0/0).

## 5. 검증

- 단위 `src/tripRecord.test.ts` 10/10: after 게이팅, 기간·일수, 일차별 장소/메모/이름, 중복·`distinct`,
  통화별 합계·정렬, 구매 수·금액, 메모, 보관함 후보, 빈 데이터, 원본 불변, `visited`/`photos` null.
- `npm run check`: design 11/0/0 · ECC pass · tsc 0 · unit 281/281. `npm run build` 성공.
- E2E `tests/e2e/trip-status.spec.ts` desktop 3/3 · mobile(Pixel 7, 390px) 3/3 — 여행 전·중에는
  `여행 기록 요약` 0, 여행 후에는 기간·`실제 방문`·`여행 사진`·`기록 없음`이 보이고 기존 카테고리 내비·
  여행 메뉴가 유지되며 가로 넘침 0(desktop·390px).
- 미검증: 실제 방문 완료·사진 데이터(기능 없음), 원격 운영 DB, 실제 Galaxy Z Fold·Safari, 스크린리더,
  320/841/1280/2560px 넘침, 스크린샷 artifact.

## 6. 한계

- 방문 완료 표시 기능은 만들지 않았다. 따라서 "실제 방문한 장소"는 값이 아니라 `기록 없음`으로만 보인다.
  필요하면 별도 작업으로 `itinerary_items` 에 방문 필드(컬럼·RLS·동기화)를 추가하고 이 페이지를 갱신해야 한다.
- 여행 사진은 저장 기능이 없다. 사진을 붙이려면 저장소·용량·RLS·동의 절차가 필요하다.
- 장소 이름은 사용자가 입력한 별칭만 쓴다. 별칭이 없으면 이름 없이 `n곳`으로만 센다(Google 호출 0회).
