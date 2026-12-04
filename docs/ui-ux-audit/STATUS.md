# 문제 ID별 해결 상태 (2026-12-03)

## 1. 요약

| ID | 우선순위 | 상태 | 핵심 증거 |
|---|---|---|---|
| MAP-001 | P0 | **해결(복구 경로)** | SDK 로딩 실패·마커 예외 모두에서 목록 유지, `google-offline` 1/1 |
| UX-002 | P1 | **해결(선행 Phase 3)** | `trip-discovery-phase3` 4/4 |
| PLAN-003 | P1 | **해결** | `plan-actions` 1/1, 다음 구간 시간 표시 |
| RESP-005 | P1 | **자동 게이트 통과 / 실기기 미검증** | `audit-responsive` 1/1, 11개 폭 |

## 2. MAP-001 — 지도 실패 복구

- **원인:** 감사 시점에는 지도 로딩 실패 시 빈 회색 영역만 있었다. Phase 1에서 상태를 분리했지만, Google Maps Demo Key 일일 쿼터가 소진된 환경에서는 `AdvancedMarkerElement` 생성 중 SDK 내부 예외가 React 루트까지 전파될 수 있었고, 개발 환경에서는 SDK의 console error가 Next 개발 오버레이를 띄워 **일정 화면을 가리는 경로**가 남아 있었다.
- **수정:**
  - `src/GoogleMap.tsx` 마커 다시 그리기를 `try/catch`로 격리하고, 실패 시 기존 마커를 정리한 뒤 지도만 `error` 상태로 전환한다.
  - 오류 카드(`z-index: 1003`)가 열린 장소 상세 카드(`z-index: 1004`)를 가리지 않도록 수정했다. 지도 장애 중에도 상세를 닫고 일정을 편집할 수 있다.
  - `src/lib/mapFallback.ts`의 원인·재시도·목록 계속·외부 지도 링크는 그대로 유지했다.
- **검증:** Google 요청을 403으로 막은 E2E에서 오류 원인·복구 3버튼·일정 2곳·순서 변경·저장·재로드 429/network 모드를 모두 확인했다. `google-offline.spec.ts` **1/1 통과**. 별도로 `design-browser.spec.ts` Firefox/WebKit **2/2**가 지도 요청을 abort한 상태에서 320/344/673/841/1280px 홈·일정·보관함을 확인했다.
- **한계:** 실제 Google 타일 정상 렌더링은 현재 Demo Key 쿼터 소진으로 재확인하지 못했다. 쿼터 소진 상태에서 SDK가 로드되면 지도 영역에 Google 자체 한도 문구가 남고 `data-map-status=ready`가 된다. 이 문구를 우리 오류 카드로 바꾸려면 Google의 비공개 DOM 클래스에 의존해야 해서 넣지 않았다. 개발 환경의 Next 오버레이를 피하려고 레이아웃 스모크는 지도 요청을 route로 막는다. 운영 빌드의 동일 쿼터 화면은 미확인이다.

## 3. UX-002 — 발견 화면 구조

- 선행 Phase 3에서 상단 `일정 n곳`·`장소 추가`, 6개 sticky 앵커, 쇼핑 요약, 편의점 4개 미리보기, 검색 빈 상태, 이미지 실패 자리표시자, 저장/일정 추가 토스트를 구현했다.
- 이번 작업에서는 재구현하지 않고 `trip-discovery-phase3.spec.ts` **4/4**로 회귀를 확인했다.
- **한계:** 감사 원문의 `07_SCREENSHOTS`가 없어 동일 화면의 전후 픽셀 비교는 할 수 없다.

## 4. PLAN-003 — 일정 항목 더보기·동선 가시성

- **구현:**
  - 더보기 메뉴에 `메모`(기존 수정 시트), `지도 보기`(좌표가 있으면 해당 좌표로 포커스, 없으면 안내), `삭제`(해당 항목만 삭제 후 안내)를 추가했다.
  - 기존 `다른 일차로 이동`과 중복 일차 비활성 규칙은 유지했다.
  - 각 구간의 `직선 140m` 옆에 `약 2분` 형태의 **직선 거리 기반 추정 시간**을 표시한다. 경로 API를 새로 호출하지 않는다.
  - 휴대폰(≤599px)과 480px 이하 목록 열에서는 44px 액션 4개를 카드 아래로 내리고, 카드 내용을 한 열로 복원해 제목이 한 글자씩 끊기지 않게 했다.
- **검증:** `plan-actions.spec.ts` **1/1**. 메뉴 3액션·시간 표시·390px 제목 폭 296px·메모 시트·삭제 후 20→19·페이지 예외 0을 확인했다.
- **한계:** 실제 Google 경로 API 기반 시간이 아니라 직선 거리 추정임을 UI에 `약`으로 표시한다. 실제 이동 시간·교통 상황은 반영하지 않는다.

## 5. RESP-005 — 반응형·Fold

- **추가한 게이트:** `tests/e2e/audit-responsive.spec.ts`가 360, 390, 430, 344(Fold 접힘), 673(Fold 펼침), 720, 768, 840, 1024, 1280, 1440px에서 여행 홈·일정·보관함을 확인한다.
- **검사 항목:** 페이지 가로 넘침 ≤0, 일정 20곳, `더보기` 44px 이상, 장소 추가 버튼 노출, 보관함 12곳.
- **결과:** **1/1 통과** (33회 화면 전환). 기존 `design-browser.spec.ts`의 Firefox/WebKit 320/344/673/841/1280 스모크도 **2/2 통과**했다(지도 요청 abort, 레이아웃만).
- **한계:** Chromium 자동 검증이다. 실제 Galaxy Z Fold·iPhone·iPad, 실제 Safari/iOS, 200% 브라우저 확대, 화면 회전 애니메이션은 확인하지 못했다. 720/768/840에서 지도와 목록이 동시에 보이는 실제 조작도 이번 게이트의 범위가 아니다.

## 6. 미해결·범위 밖

| 항목 | 상태 | 이유 |
|---|---|---|
| 보관함 카드의 일정 추가·지도 보기 CTA (감사 P2) | 미착수 | 이번 P0/P1 범위 밖. 기존 보관함 동작은 유지. |
| 공유 권한·만료 안내 (감사 P1 관찰) | 미착수 | 문제 ID가 부여되지 않았고, 공유 링크 동작을 변경하지 않았다. |
| 출처 배지 최신성 규칙 (감사 P2) | 미착수 | 콘텐츠 정책 변경은 별도 작업. |
| Lighthouse LCP/CLS/INP | 미측정 | 감사도 N/A로 기록했다. 이번 작업에서 수치를 만들지 않았다. |
| 실제 Google 지도 정상 타일 | 미확인 | Demo Key 일일 쿼터 소진. 쿼터 오류 시 지도 영역에 Google 자체 문구가 남고, 403/429/abort fallback만 검증했다. |
| 실기기·실제 Safari·스크린리더·200% 확대 | 미확인 | Chromium 11개 폭과 Firefox/WebKit 레이아웃 스모크만 확인했다. |
| `03/05/07/09` 원본 | 미제공 | 첨부되지 않아 추측하지 않았다. |

## 7. UI 변경 전후 자료

원본 감사 스크린샷이 없으므로 **동일 데이터·동일 시점의 픽셀 전후 비교는 불가**하다. 저장소에 남아 있는 Phase 0 기준선과 이번 구현 화면을 구조 비교용으로만 제공한다.

| 영역 | 이전(저장소 기준선) | 이후(이번 구현) |
|---|---|---|
| 지도 실패 | [`docs/baseline/2026-12-03-map-error.png`](../baseline/2026-12-03-map-error.png) | [`screenshots/after-plan-map-error-390.png`](screenshots/after-plan-map-error-390.png) — 오류 원인·재시도·목록 계속·외부 지도, 일정 유지 |
| 일정 목록 | [`docs/baseline/2026-12-03-plan-empty.png`](../baseline/2026-12-03-plan-empty.png) — 빈 일정 기준선 | [`screenshots/after-plan-390.png`](screenshots/after-plan-390.png), [`after-plan-1280.png`](screenshots/after-plan-1280.png) — 20곳·구간 시간·카드 가독 |
| 더보기 메뉴 | 감사 문서에 메뉴 없음(구현 전) | [`screenshots/after-plan-menu-390.png`](screenshots/after-plan-menu-390.png) — 메모·지도 보기·삭제·일차 이동 |
| 여행 홈 | [`docs/baseline/2026-12-03-home-1280.png`](../baseline/2026-12-03-home-1280.png) | [`screenshots/after-home-390.png`](screenshots/after-home-390.png) — 390px 상단 요약·앵커 |

기준선과 이후 화면은 데이터·뷰포트가 달라 직접적인 픽셀 비교 자료가 아니다. 비교는 구조·상태·컨트롤 유무에 한정한다.

## 8. 검증 결과

| 명령 | 결과 |
|---|---|
| `npm run check` | **301/301**, design 11, map 10, ECC 9, tsc 0 |
| `npm run build` | 성공, Next.js 16.4.6, 17 routes |
| `npx playwright test tests/e2e/plan-actions.spec.ts tests/e2e/audit-responsive.spec.ts --project=desktop` | **2/2** |
| `npx playwright test tests/e2e/google-offline.spec.ts --project=desktop --grep "Google Maps 403"` | **1/1** |
| `npx playwright test tests/e2e/trip-discovery-phase3.spec.ts --project=desktop` | **4/4** |
| axe WCAG 2.2 AA, 메뉴 열림 390/1280 | **0 violations** |
| `npm run wiki:check` | 통과 |
| `git diff --check` | 통과 |

`npm run check`는 최종 CSS·접근성 수정 뒤 다시 실행한 결과다. `google-offline`은 기존 테스트 계정 생성 흐름을 사용하므로 공유 DB에 테스트 계정이 생성된다. 운영 데이터에는 접근하지 않았다.
