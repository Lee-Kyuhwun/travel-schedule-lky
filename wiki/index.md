# PINLOG LLM Wiki — 인덱스

질문에 답할 때는 이 파일을 먼저 읽고 관련 페이지로 들어간다. 규칙은 [SCHEMA](SCHEMA.md), 시간순 기록은 [log](log.md).
새 페이지를 만들거나 요약이 바뀌면 이 파일을 갱신한다. (마지막 갱신: 2026-11-28, index/log 제외 페이지 35개)

## 개요
- [개요](overview.md) — 스택, 실행·검증 명령, 코드 지도, 기능 페이지 링크
- [issues](issues.md) — 낡은 문서, 스키마·코드 불일치, 위험, 확인하지 못한 것
- 포트폴리오 PPT v3(12장): `portfolio/PINLOG_portfolio.pptx`. 생성 `portfolio/build-deck.cjs`, 현실 조건 최적화 측정 `portfolio/bench-realistic.mjs`. 출처·버전별 차이·수치 구분·벤치마크 사용 판단은 `portfolio/REVISION_NOTES.md`. 심사 결과는 `.hiring-panel/` (2026-11-28)

## 기능 (features)
- [지도 장소 카드·검색](features/map-place-card-and-search.md) — 장소 상세 카드, 일차 선택해 바로 추가, 인기·거리순 검색, 타베로그 링크, 현재 영업중 배지·필터, 스크롤 더 불러오기·실패 자동 복구, 영업중 필터의 짧은 목록 자동 더 불러오기, 카테고리 전환 시 지도 카메라 유지, 사용자 입력 가게 이름 필수 저장, 음식 종류 한글 라벨 (1fed483, 6173ae3, 2026-11-28)
- [구글 지도 공유 링크로 장소 추가](features/maps-link-import.md) — 단축 링크 서버 해석·Place ID/이름+실제 좌표/지도 중심 구분, 모호하면 후보 선택, PWA Web Share Target·로그인 후 재개, SSRF·8KB·30회/분 제한, URL 해석 10/10·평균 392ms·P95 523ms, Places 확인 미검증 (2026-11-28)
- [일정 장소 일차 이동](features/itinerary-day-move.md) — 더보기·수정 시트·일괄 이동·`전체` 드래그로 모든 일차 간 이동, 대상 끝에 추가, 중복 차단, 실행 취소, 기존 Item 보존과 `save_trip` 순서 저장, 브라우저 1→2·3→1·빈 일차·일괄·새로고침 검증, 실제 중복/모바일 미검증 (2026-11-28)
- [Hot Pepper 실시간 맛집 탭](features/hotpepper-live.md) — 지도 중심·키워드 조회, 서버 프록시·5분 캐시, 저장·일정 추가 없음, 출처 표기 (2026-11-28)
- [꾹 눌러 선택 삭제](features/long-press-select-delete.md) — 450ms 길게 누르기, 드래그와 충돌 방지, 확인 단계 제거 (6139aba)
- [사올 것 리스트](features/shopping-list.md) — 사진·가격(JPY 정수)·수량·매장·면세·메모, 매장별 ¥5,000 판정, 예산 요약·JPY/KRW 수동 환율, 수정 폼, `shopping_items` 확장 (7e4b4d9, 20261128130000)
- [항공사 이름·비행 시간](features/flight-info.md) — 편명 접두어로 항공사, 공항 시간대(DST)로 비행 시간 (84db17d)
- [가게 설명 한국어화](features/korean-translation.md) — 번역 라우트(gtx → MyMemory), 실패 시 숨김 (6139aba)
- [숙소 여러 일차 표시](features/stay-multi-day.md) — `day_indexes` 다중 선택, 체크인~체크아웃 자동 선택, 일차별 숙소 줄 (20261127120000)
- [장소 상세 카드와 사진 갤러리](features/place-detail-and-gallery.md) — 스와이프 갤러리·출처 표기·사진 없거나 실패하면 갤러리 숨김·저장/일정/길찾기 (src/PlaceDetail.tsx)
- [음식 종류별 아이콘·한글 라벨·대체 사진](features/cuisine-icons-and-photos.md) — Google `types` 기반 한국어 세부 라벨(추가 API 0회)·12종 아이콘·이름 보조 규칙·필터 검토, Google 사진 없으면 Wikimedia Commons (2026-11-28)
- [보관함과 지도 연동](features/vault-map.md) — 카테고리 마커·필터·클러스터·선택 동기화, ≥840px 필터·목록/지도 2단 (#/vault) (2026-11-28)
- [여행 탐색 홈과 도시 상세](features/explore-home.md) — 실사진 도시 카드·계절 추천·홈 인기 명소/맛집(버튼·순차 조회)·도시별 탐색 (#/explore)
- [여행 홈](features/trip-home.md) — 여행 선택 시 지도 대신 첫 화면(`#/trip/<id>`, 지도는 `/plan`), 오사카·교토·나라 편집 추천 36곳·코스 7개·대표 음식, 빈 섹션 숨김, 카드 탭 시에만 Google 연결·place_id Supabase 캐시, 진입 Google 0건·LCP 2,604→572ms·등록 7→4단계 (2026-11-28) · 맛집 트리플식 행 UI + Google·Hot Pepper 조합(`mixShops`, 오병합 방지 규칙)

## 개념·설계 (concepts)
- [Ponytail 개발 규칙과 코드베이스 정리](concepts/ponytail-development-rules.md) — v5.3.3 Full 도입, 할당량·필터·상태 매핑 중복 제거, 12,658→12,599줄, 최적화 품질 유지, ESLint 한계 (2026-11-28)
- [개발 작업 절차와 검증 기준](concepts/development-workflow.md) — Phase 1~5, 충돌 우선순위, 도구·서브에이전트, 검증 명령, 최종 응답 6항목, Lint 한계 (2026-11-28)
- [데이터 모델과 RLS](concepts/data-model-and-rls.md) — 12개 테이블, UUID·position 규칙, RPC 2개, 소유자 기준 RLS, 쇼핑 정수 가격·파생 금액 미저장
- [일본 면세 계산 (2026-11-01 사후 환급)](concepts/japan-tax-free-calculation.md) — 세금 포함가 역산·1엔 절사, 동일 매장·동일 날짜 ¥5,000, 통합 카운터, 수수료·예상 표시, 공식 자료 3곳 (2026-11-28)
- [낙관적 동기화와 인증](concepts/optimistic-sync.md) — 0.4초 변경분 저장, 실패 시 롤백, proxy 인증 차단, 이메일 비밀번호 재설정(PKCE)
- [Google 장소 데이터 규칙](concepts/google-places-policy.md) — Place ID만 저장(사용자 입력 alias 예외), 정렬, 타베로그 점수 미표시, Demo Key 는 사진·후기 제외(Commons 폴백), GetPlace 100회/일·400/429 처리·초기 오류 UI 중립화
- [Google API 사용량 보호·모니터링](concepts/google-api-usage-guard.md) — Supabase 원자 카운터, 70/90/100% 차단, 요청 병합·60초 캐시, 보관함 지연 조회, `#/usage`, 검증 수치
- [Google 장소 좌표 DB 캐시](concepts/google-place-cache.md) — 전체 응답 캐시는 약관상 제외, 허용된 place_id/lat/lng만 30일 L2 캐시
- [성능·비용 성과 지표](concepts/performance-and-cost-metrics.md) — 측정/계산/추정 등급, 카메라 호출 0회·GetPlace 20→10·수용 세션 2배·번들 gzip +4.8%, `npm run bench:perf` (2026-11-28)
- [폴더블·대화면 적응형 레이아웃](concepts/adaptive-foldable-layout.md) — 600/840/1200, 레일·좌측 검색/결과·보관함 2단·지도 확장, 목록 35–40/지도 60–65%, 힌지 2종, 접기/펼치기 0 API·0 React 커밋·CLS 0·34.6–40.4ms, CDP 힌지 검증과 실기기 한계 (2026-11-28)
- [동선 최적화](concepts/itinerary-optimization.md) — 순수 재배치, 고정 없음 2~8곳 전수·9~14곳 Held-Karp, 고정 포함 2~10곳 전수, 그 외 NN+2-opt+relocate+swap+SA, 3모드(거리/시간/추천)·누락 0 대체 금지, 4~100곳 9시나리오 계산 벤치마크·정확해 Gap·P95·한계 (2026-11-28)
- [장소명 한국어 표시](concepts/place-names-ko.md) — 한국어 우선 + 현지 원문, 번역 캐시, 실패 시 원문
- [여행 지도 초기 위치](concepts/map-initial-view.md) — 내 위치(여행지 안)→첫 장소→숙소→도시 검색, 한 번만
- [무료 지도·장소 API 대안 검토](concepts/map-api-alternatives.md) — Google Places 는 Google 지도에서만 표시 가능, 사용 가능/보조/불가 판정표 (2026-11-28)
- [추천 장소 데이터 소스와 UI 레퍼런스](concepts/recommendation-data-sources.md) — 트리플 UI 분석(2026-11 서비스 종료·NOL 통합), Google/Hot Pepper/OSM/타베로그/관광청/SNS 약관 판정, 편집 큐레이션+실시간 연결 채택, SNS 인기 미표시 근거 (2026-11-28)
- [학습용 주석과 docs 7문서](concepts/learning-comments-and-docs.md) — `@file` 헤더 규칙, 문서 목록, 사실 관계 원칙

## 소스 요약 (sources)
- [git 이력 요약](sources/git-history.md) — 2026-11-16~25 커밋 7건과 관련 위키 페이지
- [적응형 레이아웃 갤러리 스냅샷](sources/adaptive-gallery-snapshot.md) — Wiki에 보관한 9개 viewport 전후 갤러리·560px 미리보기·metrics/check JSON, 전체 해상도 원본 링크 (2026-11-28)
- [적응형 갤러리 HTML](artifacts/adaptive/index.html) — Wiki에서 바로 여는 전후 비교·탐색·보관함·힌지 캡처

## Raw 소스 (위키가 수정하지 않음)
`docs/database.md`(ERD·RLS 원본), `docs/adr-0001-nextjs-supabase.md`(결정 배경), `README.md`, `supabase/migrations/`, git 이력.
