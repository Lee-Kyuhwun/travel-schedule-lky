---
title: 알려진 문제·낡은 문서·빈 곳
type: issue
updated: 2026-11-28
sources: [README.md, docs/database.md, src/]
---

# 알려진 문제·낡은 문서·빈 곳

해결하면 항목을 지우지 말고 `해결(날짜, 커밋)` 으로 표시한다.

## 낡은 문서
- [ ] **README.md**: 구조 섹션이 `src/demo.ts`(현재 없음)와 Leaflet 데모 지도를 설명하고, `구조` 제목이 두 번 나온다. ADR 은 데모 모드를 제거했다고 적었다. (2026-11-27 확인)
- [ ] **docs/database.md**: ERD·"11개 테이블"에 `shopping_items` 가 없다 (마이그레이션 `20261125120000_shopping.sql`).
- [ ] 항공사·사올 것 등 최근 기능이 README `주요 기능` 에 없다.

## 최근 확인 (2026-11-27)
- 장소 3곳이 첫 진입에서 실패하던 것은 GetPlace 일일 100회 소진 때문이다. 빨간 오류 배너/‘정보를 불러오지 못한 장소’ 문구는 중립 라벨과 회색 안내로 바꿨다(`src/places.ts`, `src/Editor.tsx`, `src/Sheet.tsx`). 할당량이 회복되기 전에는 이름 자체를 가져올 수 없다. **해결(2026-11-27)**: 저장된 일정 행은 alias → 실시간 이름 → `장소`/`숙소`로 항상 표시하고, 사용자 alias 입력란과 L2 좌표 핀을 추가했다. Google 콘텐츠를 캐시하지 않으므로 이름은 사용자가 별칭을 넣기 전까지 중립 라벨이다.
**추가 수정(2026-11-27)**: 실패한 GetPlace ID를 `failedIds`로 추적해 한도가 풀리면 자동 재조회하고(탭 복귀·온라인 복구 포함), "2곳 이상 동시 실패 = 일일 소진" 휴리스틱을 제거했다. 검색하지 않아도 이름이 복구된다. 실제 소진 중에는 정책상 여전히 중립 라벨이며, 이 한계는 남는다.

## 최근 확인 (2026-11-28)
- [ ] **Hot Pepper API 키 미설정**: `HOTPEPPER_API_KEY`가 없어 실제 응답·사진·키워드 결과를 확인하지 못했다. 탭은 설정 안내를 보여준다. 키를 넣어도 서버 재시작이 필요하고, 로그인 세션으로 브라우저 클릭 검증은 하지 않았다 → [Hot Pepper 탭](features/hotpepper-live.md).
- [ ] **기존 이름 없는 행**: 2026-11-28부터 새 일정 추가·보관함 저장·장소 수정은 사용자 입력 가게 이름을 필수로 받지만, 기존에 `alias`가 null인 행은 사용자가 수정하기 전까지 `장소`/`숙소` 중립 라벨로 보인다. Google 이름 자동 저장은 약관상 하지 않는다.
- [ ] **브라우저 확인**: 가게 이름 필수화는 `npx tsc --noEmit`, `npm test` 40/40, `npm run build`를 통과했지만, 목록 보관함 저장·상세 카드·일정 수정 폼을 브라우저에서 클릭해 확인하지 않았다.

## 코드와 스키마 불일치 가능성
- [ ] `itinerary_items.visit_time`, `stay_minutes` 컬럼은 남아 있으나 화면 입력·표시는 6173ae3 에서 제거됨. 컬럼 정리 여부 미결정.
- [ ] 꾹 눌러 선택 삭제가 사올 것 항목에도 적용되는지 미확인.

## 환경 설정
- [ ] **Google Maps Demo Key**: 지도·검색은 되지만 사용자 사진·후기는 API 응답에서 제외된다(2026-11-27 확인: 에펠탑 `photos:0`, `reviews:0`). 사진·후기까지 보려면 결제 계정을 연결한 표준 키가 필요하다. 상세 카드는 사진 대신 "Google 지도에서 사진 보기" 링크를 보여준다 → [Google 장소 데이터 규칙](concepts/google-places-policy.md).
- [x] **GetPlace 100회/일 (부분 해결, 2026-11-27)**: Demo Key 프로젝트의 `GetPlaceRequestPerDayPerProject` 한도가 100회다. Supabase 원자 예약 + GetPlace 전용 차단 + 300ms 직렬화 + 보관함 지연 조회/상세 캐시로 호출을 줄였다 → [사용량 보호](concepts/google-api-usage-guard.md). 표준(결제) 키 없이 100회를 늘릴 수는 없고, 실제 Google 성공/429는 당일 소진으로 재검증하지 못했다.
- [ ] **운영 Supabase 마이그레이션 미적용**: 로컬에는 `..._google_usage.sql`/`..._google_usage_grants.sql` 을 적용하고 RPC·권한을 검증했지만, 호스팅 DB에는 적용하지 않았다. 미적용 프로젝트는 모니터가 `로컬 폴백`으로 표시되고 전체/다중 기기 보호가 꺼진다.
- [ ] **브라우저 SDK 우회**: 개발자도구로 Maps JS/Places를 직접 호출하면 앱 카운터를 건너뛴다. Cloud Console 할당량·키 제한이 최종 방어선이다.

## 위험
- [ ] 번역 라우트가 비공식 gtx 엔드포인트에 의존한다. 막히면 MyMemory 로 폴백하고, 둘 다 실패하면 설명이 숨겨진다 → [한국어화](features/korean-translation.md).
- [ ] 삭제 확인·undo 가 없다(6139aba 결정). 실수 삭제를 되돌릴 수 없다.
- [ ] 같은 계정을 여러 탭에서 동시에 편집하면 마지막 저장이 이긴다 → [동기화](concepts/optimistic-sync.md).

## 확인하지 못한 것
- 2026-11-28 **성능 수치 중 미측정**: API 응답 시간, Lighthouse/LCP, DB 실행 시간·실행 계획, 캐시 적중률, 동시 사용자 처리량, 금액 기준 비용은 측정하지 않았다. 이유와 가정은 [성능·비용 성과 지표](concepts/performance-and-cost-metrics.md) §6 에 있다. 번들은 gzip +4.8% 늘었고 이는 개선이 아니라 트레이드오프다.
- 2026-11-28 **지도 카메라·장소 이미지 검증 범위**: 카테고리 변경 시 중심·줌 유지, `fitKey` 불변, 지도 재생성 0회, 사진 없음/실패 시 갤러리 숨김은 확인했다. 다만 ①좌표 핀이 있는 여행에서 지도가 핀 전체로 튀는 증상의 직접 재현 ②Google 검색 일일 한도 소진으로 카테고리 검색 결과·핀 갱신 ③데스크톱·모바일 실제 앱 화면의 시각 확인은 하지 못했다. 한도는 태평양시 자정에 풀린다.
- 2026-11-28 **영업중 필터 자동 더 불러오기**: 실브라우저에서 확인했다(영업 중 2곳 필터 → 스크롤 없이 자동 조회 → `더 찾기`로 이어서 조회). 다만 `peek`(접힌 시트) 중 자동 조회 중지와 영업 중 0곳인 지역의 빈 결과 문구는 클릭으로 확인하지 않았다 → [지도 장소 카드·검색](features/map-place-card-and-search.md).
- 2026-11-27 Google API 최적화 변경은 `tsc --noEmit`, `npm test` 33/33, `npm run build` 를 통과했다. RPC는 authenticated 역할·트랜잭션 롤백으로 일일/API별 분당 차단을 확인했다.
- 검증 중 앱 활동으로 실제 호출이 기록됐다: Nearby Search 성공 12 units, GetPlace 1건 `RESOURCE_EXHAUSTED`, Maps JS 1건. GetPlace 차단이 태평양 자정까지 표시됐다. 통제된 429 재현은 하지 않았다.
- 인기 장소 버튼은 추가 Google 호출을 만들지 않도록 누르지 않았다. 홈(`#/explore`) 진입 시 Google 네트워크 요청 0회는 브라우저 로그로 확인했다.
- 2026-11-28 **포트폴리오 캡처 미완**: Google 일일 한도 때문에 장소 상세(사진 갤러리), 지도 검색 결과, 데스크톱 도시 상세는 정상 화면을 캡처하지 못했다. 일정 카드 캡처에는 "Google 한도" 안내문이 보인다. 한도가 풀린 뒤 `BASE=<개발 서버> node portfolio/capture.mjs trip search detail city` 로 다시 찍고 `build-deck.cjs` 를 다시 실행한다.
- 2026-11-28 **폴더블/대화면 검증 한계**: 실제 Galaxy Z Fold 기기가 없어 힌지를 Chrome CDP `Emulation.setDisplayFeaturesOverride` 로만 주입했다. 물리 힌지 두께·접는 각도·자세 전환 애니메이션, 실제 Chrome Android 의 `env(viewport-segment-*)` 값, 세로 폴드의 실기기 렌더는 확인하지 못했다. Playwright 기본 스크린샷은 오버레이를 반영하지 않아 힌지 이미지는 `Page.captureScreenshot` 으로 따로 찍었다. 레이아웃 전환 시간(ms)과 React 커밋 횟수는 재지 않았고, 카테고리 칩 38px·카드 보조 버튼 40px은 48px 터치 목표에 못 미친다 → [적응형 레이아웃](concepts/adaptive-foldable-layout.md).
- 2026-11-28 **Triple 대화면 사례 미확보**: Google Maps·Airbnb 는 공개 화면과 사례 글로 패턴을 확인했지만, Triple 의 넓은 화면 UI 를 설명하는 공식 문서는 찾지 못해 디자인 근거에서 제외했다.
