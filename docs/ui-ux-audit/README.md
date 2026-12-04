# PINLOG UI/UX 감사 후속 작업 (2026-12-03)

Manus의 UI/UX 감사 결과를 현재 PINLOG 소스와 대조하고, P0/P1 및 단계별 개선을 실제 코드·테스트·문서에 반영한 기록이다. 운영 배포, 운영 DB Migration, 결제 API 대량 호출은 하지 않았다.

## 1. 제공된 원본과 누락

원본 저장소의 `docs/ui-ux-audit/` 전체가 첨부되지 않아 **제공된 5개 파일만** 이 디렉터리에 원래 형식으로 복사했다. 나머지는 추측해 만들지 않았다.

| 파일 | 상태 | 내용 |
|---|---|---|
| `01_UI_UX_AUDIT_REPORT.html` | 제공 | 감사 요약, MAP-001·UX-002·PLAN-003·RESP-005, 화면 증거 링크, 실행 순서 |
| `02_GAP_ANALYSIS.md` | 제공 | 트리플 비교표, 점수표, 확인 범위 |
| `04_DESIGN_SYSTEM_PROPOSAL.md` | 제공 | 토큰·컴포넌트·레이아웃·상태 제안 |
| `06_QA_TEST_CASES.md` | 제공 | 기능 F-001~F-010, 사용자 시나리오 A~F, 반응형 매트릭스 |
| `08_IMPLEMENTATION_ROADMAP.md` | 제공 | Phase 0~9와 완료 게이트 |
| `03_*`, `05_*`, `07_*`, `09_*` | **미제공** | 01이 `05_FREEBUFF_PROMPTS/`, `07_SCREENSHOTS/`를 참조하지만 파일이 없다. 03·09의 원본 파일명과 내용도 확인할 수 없다. |

`01_UI_UX_AUDIT_REPORT.html`은 원문을 그대로 보존했다. 따라서 `07_SCREENSHOTS/...` 이미지 링크는 원본 미제공으로 깨져 있다. 이 저장소에서 새로 만든 화면은 [`screenshots/`](screenshots/)에 있으며 원문 증거와 섞지 않는다.

## 2. 실제 코드 대조 결론

| 문제 ID | 감사 주장 | 코드 대조 결과 | 이번 처리 |
|---|---|---|---|
| MAP-001 | 일정 지도가 빈 회색이고 복구 경로가 없음 | Phase 1에서 로딩/ready/error·재시도·목록 계속·외부 지도 링크를 이미 구현했다. 추가로 Google 쿼터 소진 시 **마커 생성 중 예외가 페이지 전체를 언마운트**시키는 경로를 재현했다. | 지도 마커 effect를 격리하고, 오류 카드가 장소 상세 카드를 가리지 않도록 z-index를 고쳤다. |
| UX-002 | 발견 화면이 길고 섹션이 중복됨 | Phase 3에서 상단 요약·sticky 6앵커·쇼핑 요약·검색 빈 상태 등을 이미 구현했다. | 재구현하지 않고 회귀 테스트로 확인했다. |
| PLAN-003 | 날짜 이동·거리·시간의 주 경로가 약함 | 날짜 이동은 있었지만 더보기에 메모·지도 보기·삭제가 없었고, 다음 장소 시간도 없었다. | 더보기 3액션, 다음 구간 `약 N분`(직선 추정), 모바일 카드 가독 레이아웃을 구현했다. |
| RESP-005 | 모바일/Fold를 실측하지 않음 | 기존 `design-browser.spec.ts`는 320/344/673/841/1280만 확인했다. | 360/390/430/344/673/720/768/840/1024/1280/1440 Chromium 게이트를 추가했다. |

## 3. 단계별 이행 상태

| Phase | 상태 | 근거 |
|---|---|---|
| 0 기준선 | 완료 | `docs/PROJECT_ARCHITECTURE.md` §14, `docs/baseline/2026-12-03-*.png` |
| 1 지도 실패 복구 | 완료 | `src/GoogleMap.tsx`, `src/lib/mapFallback.ts`, `tests/e2e/google-offline.spec.ts` |
| 2 공통 기반 | 완료 | `Button` secondary/ghost, `Badge`, `ErrorState`, BottomSheet 포커스/Esc, 44px 계약 |
| 3 발견 구조 | 완료 | `wiki/features/trip-home.md`, `tests/e2e/trip-discovery-phase3.spec.ts` |
| 4 일정 편집 | 완료 | `src/Editor.tsx`, `tests/e2e/plan-actions.spec.ts` |
| 5 지도/목록 동기화 | 기존 기능 유지 | 기존 선택 동기화·일차 핀·동선을 변경하지 않았다. |
| 6 보관함·쇼핑 | 부분 | Phase 3의 쇼핑 요약·도구 분리는 완료. 감사의 보관함 CTA P2는 이번 범위에서 새로 만들지 않았다. |
| 7 반응형 | 완료(자동) | `tests/e2e/audit-responsive.spec.ts` 11개 폭, Firefox/WebKit 레이아웃 2/2, 실기기는 미검증 |
| 8 품질 | 부분 | axe 메뉴 열림 390/1280 위반 0, `npm run check`·build 통과. Lighthouse/LCP/CLS/INP는 측정하지 않았다. |
| 9 회귀 | 완료 | 아래 명령과 결과 참조 |

## 4. 실행·검증 명령

```bash
npm run check
npm run build
npx playwright test tests/e2e/plan-actions.spec.ts tests/e2e/audit-responsive.spec.ts --project=desktop
npx playwright test tests/e2e/google-offline.spec.ts --project=desktop --grep "Google Maps 403"
npx playwright test tests/e2e/trip-discovery-phase3.spec.ts --project=desktop
npx playwright test tests/e2e/design-browser.spec.ts --project=firefox --project=webkit
npm run wiki:check
git diff --check
```

실행 결과와 한계는 [`STATUS.md`](STATUS.md)에 기록한다.

## 5. 유지한 제약

- Google Maps JavaScript API 고정. 다른 Provider·자동 POI 조회를 추가하지 않았다.
- 기존 `DESIGN.md` 토큰·`Button`·`EmptyState`·바텀시트를 재사용했다. 새 색·폰트·컴포넌트 체계는 만들지 않았다.
- 일정·메모·보관함 데이터 스키마와 저장 경로를 바꾸지 않았다.
- fixture와 게스트 저장소를 우선 사용했고, 운영 배포·운영 DB Migration은 하지 않았다.
