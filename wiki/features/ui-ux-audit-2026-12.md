---
title: Manus UI/UX 감사 후속 (2026-12-03)
type: feature
updated: 2026-12-03
sources: [docs/ui-ux-audit/README.md, docs/ui-ux-audit/STATUS.md, src/Editor.tsx, src/optimizer.ts, src/GoogleMap.tsx, src/styles.css, src/ui-system.css, tests/e2e/plan-actions.spec.ts, tests/e2e/audit-responsive.spec.ts, tests/e2e/google-offline.spec.ts, tests/e2e/design-browser.spec.ts]
---

# Manus UI/UX 감사 후속 (2026-12-03)

## 1. 확인한 범위

`docs/ui-ux-audit/` 원본 전체가 첨부되지 않아 제공된 5개 파일(01·02·04·06·08)만 복사했다. 03·05·07·09는 미제공이며, 01이 참조하는 `07_SCREENSHOTS/`도 없어 원본 화면과 동일 조건의 픽셀 전후 비교는 할 수 없다. 추측해 파일을 만들지 않았다. 상태표는 [`docs/ui-ux-audit/STATUS.md`](../../docs/ui-ux-audit/STATUS.md)에 있다.

## 2. 문제 판정과 처리

| ID | 판정 | 처리 |
|---|---|---|
| MAP-001 | 이미 복구됨 + 잔여 P0 | SDK 로딩 실패 UI는 Phase 1에 있었다. 추가로 Demo Key 쿼터 소진 시 마커·선 생성 예외를 지도 안에서 격리하고, 오류 카드가 장소 상세를 가리지 않게 z-index를 고쳤다. |
| UX-002 | 이미 해결됨 | Phase 3의 6개 앵커·상단 요약·쇼핑 요약을 재구현하지 않고 회귀만 확인했다. |
| PLAN-003 | 부분 → 해결 | 더보기 `메모`·`지도 보기`·`삭제`, 다음 구간 `약 N분`, 모바일 카드 가독 레이아웃을 추가했다. |
| RESP-005 | 미검증 → 자동 게이트 | 11개 폭(모바일·Fold·태블릿·데스크톱)과 3개 화면을 한 E2E에서 확인한다. 실기기는 여전히 미검증이다. |

## 3. 구현 결정

- **이동 시간:** `src/optimizer.ts`의 `estimateLeg(a, b, 'mixed')`를 재사용했다. 새 경로 API·캐시를 만들지 않았고, 화면에는 직선 추정임을 `약`으로 표시한다. 경로 API 비용과 오프라인 동작을 악화시키지 않는다.
- **더보기 액션:** 기존 `ItemEdit` 시트(메모), `coord`/`setFocus`(지도 보기), `up()`(삭제)을 재사용했다. 새 데이터 모델·새 삭제 RPC는 없다. 메뉴는 `li` 안의 `div[role=menu]`로 두어 `<ol>`의 직계 자식 규칙을 지킨다.
- **지도 예외:** `AdvancedMarkerElement`/`Polyline` 생성 루프를 `try/catch`로 감싸고 부분 마커를 정리한 뒤 `error` 상태로 바꾼다. Google Maps Provider·마커 정책·카메라 동작은 바꾸지 않았다. 보호 파일 지문은 `npm run map:lock`으로 갱신했다. SDK는 로드됐지만 Demo Key 쿼터가 소진된 경우 Google이 지도 안에 자체 한도 문구를 남기고 `ready` 상태가 될 수 있다. 비공개 DOM 클래스 감지로 우리 오류 카드를 덮어쓰는 방식은 넣지 않았다.
- **레이아웃:** 599px 이하와 480px 이하 목록 열에서 44px 액션을 카드 아래로 내린다. `.tl .card`를 한 열로 복원해 390px 제목 폭이 296px가 되게 했다. 새 토큰·색은 추가하지 않았다.
- **접근성:** 메뉴 열림 상태에서 axe WCAG 2.2 AA를 390/1280에 실행해 위반 0을 확인했다. 지도 오류 원인 문구는 `--color-body`로 대비를 올렸다.

## 4. 검증 (실행 결과)

| 명령 | 결과 |
|---|---|
| `npm run check` | 301/301, design 11, map 10, ECC 9, tsc 0 |
| `npm run build` | 성공, Next.js 16.4.6, 17 routes |
| `plan-actions.spec.ts` + `audit-responsive.spec.ts` (desktop) | 2/2 |
| `google-offline.spec.ts --grep "Google Maps 403"` (desktop) | 1/1 (403·429·network abort) |
| `trip-discovery-phase3.spec.ts` (desktop) | 4/4 |
| `design-browser.spec.ts` (firefox + webkit) | 2/2 (지도 요청 abort, 320/344/673/841/1280 레이아웃) |
| axe WCAG 2.2 AA, 메뉴 열림 390/1280 | 0 violations |
| `npm run wiki:check`, `git diff --check` | 통과 |

## 5. 한계·후속

- 실제 Google 지도 정상 타일은 현재 Demo Key 일일 쿼터 소진으로 확인하지 못했다. 자동 검증은 요청을 route로 막은 403/429/abort다.
- 쿼터 소진 상태에서 Firefox는 SDK의 console error가 Next 개발 오버레이를 띄워 레이아웃을 가렸고, 앱 자체의 일정 20곳·메모 2곳은 DOM에 남아 있었다. `design-browser`는 지도 요청을 abort해 레이아웃만 결정적으로 검증하며, 운영 빌드의 동일 쿼터 화면은 미확인이다.
- 실제 Galaxy Z Fold·스마트폰·실제 Safari/iOS·스크린리더·200% 확대는 미확인이다. Chromium 뷰포트 게이트와 Firefox/WebKit 엔진 레이아웃 스모크만 통과했다.
- Lighthouse/LCP/CLS/INP는 측정하지 않았다. 감사도 N/A로 기록했다.
- 감사 P2인 보관함 CTA, 공유 권한 안내, 출처 배지 최신성 규칙은 이번 P0/P1 범위 밖으로 남겼다.
- `google-offline.spec.ts`는 기존 테스트 계정 생성 흐름을 써서 공유 DB에 테스트 계정을 만든다. 운영 데이터는 건드리지 않았다.

## 6. 링크

- [원본 인덱스](../../docs/ui-ux-audit/README.md)
- [문제별 상태·전후](../../docs/ui-ux-audit/STATUS.md)
- [일정 장소 일차 이동](itinerary-day-move.md)
- [지도 아키텍처 잠금](../concepts/map-architecture-lock.md)
- [오프라인·장애 대응 UX](../concepts/offline-and-failure-ux.md)
