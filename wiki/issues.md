---
title: 알려진 문제·낡은 문서·빈 곳
type: issue
updated: 2026-11-27
sources: [README.md, docs/database.md, src/]
---

# 알려진 문제·낡은 문서·빈 곳

해결하면 항목을 지우지 말고 `해결(날짜, 커밋)` 으로 표시한다.

## 낡은 문서
- [ ] **README.md**: 구조 섹션이 `src/demo.ts`(현재 없음)와 Leaflet 데모 지도를 설명하고, `구조` 제목이 두 번 나온다. ADR 은 데모 모드를 제거했다고 적었다. (2026-11-27 확인)
- [ ] **docs/database.md**: ERD·"11개 테이블"에 `shopping_items` 가 없다 (마이그레이션 `20261125120000_shopping.sql`).
- [ ] 항공사·사올 것 등 최근 기능이 README `주요 기능` 에 없다.

## 최근 확인 (2026-11-27)
- 장소 3곳이 첫 진입에서 실패하던 것은 GetPlace 일일 100회 소진 때문이다. 빨간 오류 배너/‘정보를 불러오지 못한 장소’ 문구는 중립 라벨과 회색 안내로 바꿨다(`src/places.ts`, `src/Editor.tsx`, `src/Sheet.tsx`). 할당량이 회복되기 전에는 이름 자체를 가져올 수 없다.

## 코드와 스키마 불일치 가능성
- [ ] `itinerary_items.visit_time`, `stay_minutes` 컬럼은 남아 있으나 화면 입력·표시는 6173ae3 에서 제거됨. 컬럼 정리 여부 미결정.
- [ ] 꾹 눌러 선택 삭제가 사올 것 항목에도 적용되는지 미확인.

## 환경 설정
- [ ] **Google Maps Demo Key**: 지도·검색은 되지만 사용자 사진·후기는 API 응답에서 제외된다(2026-11-27 확인: 에펠탑 `photos:0`, `reviews:0`). 사진·후기까지 보려면 결제 계정을 연결한 표준 키가 필요하다. 상세 카드는 사진 대신 "Google 지도에서 사진 보기" 링크를 보여준다 → [Google 장소 데이터 규칙](concepts/google-places-policy.md).
- [ ] **GetPlace 100회/일**: Demo Key 프로젝트의 `GetPlaceRequestPerDayPerProject` 한도가 100회라, 저장 장소 조회·상세 열기·새로고침이 반복되면 하루 안에 소진된다(2026-11-27 확인). 429 회로 차단으로 반복 오류는 막았고, 첫 진입 오류 UI는 중립 라벨/힌트로 완화했지만, 근본적으로는 표준(결제) 키나 서버 측 캐시가 필요하다. 상세 조회를 줄이는 구조는 미구현.

## 위험
- [ ] 번역 라우트가 비공식 gtx 엔드포인트에 의존한다. 막히면 MyMemory 로 폴백하고, 둘 다 실패하면 설명이 숨겨진다 → [한국어화](features/korean-translation.md).
- [ ] 삭제 확인·undo 가 없다(6139aba 결정). 실수 삭제를 되돌릴 수 없다.
- [ ] 같은 계정을 여러 탭에서 동시에 편집하면 마지막 저장이 이긴다 → [동기화](concepts/optimistic-sync.md).

## 확인하지 못한 것
- 이 위키를 만들 때 테스트·빌드를 다시 돌리지 않았다. 테스트 통과 여부는 문서 기준이 아니라 `npm run check` 로 확인해야 한다.
