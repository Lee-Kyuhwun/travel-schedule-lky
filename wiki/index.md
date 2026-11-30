# PINLOG LLM Wiki — 인덱스

질문에 답할 때는 이 파일을 먼저 읽고 관련 페이지로 들어간다. 규칙은 [SCHEMA](SCHEMA.md), 시간순 기록은 [log](log.md).
새 페이지를 만들거나 요약이 바뀌면 이 파일을 갱신한다. (마지막 갱신: 2026-11-30, index/log 제외 페이지 47개)

## 개요
- [개요](overview.md) — 스택, 실행·검증 명령, 코드 지도, 기능 페이지 링크
- [issues](issues.md) — 낡은 문서, 스키마·코드 불일치, 위험, 확인하지 못한 것

## 기능 (features)
- [디자인 시스템 — 트리플 기반 UI/UX](features/design-system.md) — CSS Variables 40개 토큰, 공통 컴포넌트 13종·13개 화면 39 import, 320~2560·Fold 344/673/841, 38개 기존+5개 실제 데이터 Visual, axe WCAG 2.2 AA 위반 0, 디자인 검사 11/0/0, tsc 0·201/201·18 routes, CLS 0.219→0 ([전후](artifacts/design-v5/README.md), 2026-11-30)
- [지도 장소 카드·검색](features/map-place-card-and-search.md) — 장소 상세 카드, 일차 선택해 바로 추가, 인기·거리순 검색, 타베로그 링크, 현재 영업중 배지·필터, 스크롤 더 불러오기·실패 자동 복구, 영업중 필터의 짧은 목록 자동 더 불러오기, 카테고리 전환 시 지도 카메라 유지, 사용자 입력 가게 이름 필수 저장, 음식 종류 한글 라벨 (1fed483, 6173ae3, 2026-11-28)
- [추천 장소의 '지도에서 보기'와 좌표 폴백](features/map-focus-from-recommendation.md) — 상세 GetPlace 실패가 지도 이동을 막던 `homeShown` 조기 반환, `MapPlaceTarget`·`resolveMapFocus` 공통화, 추천/L2 좌표 우선, Place ID-only 1회 조회, 필터 무관 선택 핀, API 0회 경로·110/110·마커 렌더 한계 (2026-11-28)
- [구글 지도 공유 링크로 장소 추가](features/maps-link-import.md) — 단축 링크 서버 해석·Place ID/이름+실제 좌표/지도 중심 구분, 모호하면 후보 선택, PWA Web Share Target·로그인 후 재개, SSRF·8KB·30회/분 제한, URL 해석 10/10·평균 392ms·P95 523ms, Places 확인 미검증 (2026-11-28)
- [일정 장소 일차 이동](features/itinerary-day-move.md) — 더보기·수정 시트·일괄 이동·`전체` 드래그로 모든 일차 간 이동, 대상 끝에 추가, 중복 차단, 실행 취소, 기존 Item 보존과 `save_trip` 순서 저장, 브라우저 1→2·3→1·빈 일차·일괄·새로고침 검증, 실제 중복/모바일 미검증 (2026-11-28)
- [Hot Pepper 실시간 맛집 탭](features/hotpepper-live.md) — 지도 중심·키워드 조회, `mode=food` 9회 업스트림·5분 캐시, 한국어 이름/음식 종류/영업 안내, 세부 분류·복사, 실제 오사카 90·교토 93·나라 66곳 (2026-11-29)
- [꾹 눌러 선택 삭제](features/long-press-select-delete.md) — 450ms 길게 누르기, 드래그와 충돌 방지, 확인 단계 제거 (6139aba)
- [일본 편의점 도감·쇼핑 연동](features/convini-guide.md) — 33개 상품·5브랜드·11카테고리, 영맛살 API 권한 미확인으로 미연동·iframe 차단은 새 탭, 인기순 미표시, 사올 것 자동 입력(상품명·전체 가격·사진·원본·일본어 메모)·이름/원본 중복 방지, 344/390/673/1280px 검증 (2026-11-29)
- [사올 것 리스트](features/shopping-list.md) — 상품명·전체 가격(JPY)·메모·사진·구매 완료만, 전체 금액 합계와 기존 환율의 원화 보조, 기존 수량→총액 읽기 호환, E2E 390/673/1280px (2026-11-29)
- [항공사 이름·비행 시간](features/flight-info.md) — 편명 접두어로 항공사, 공항 시간대(DST)로 비행 시간 (84db17d)
- [가게 설명 한국어화](features/korean-translation.md) — 번역 라우트(gtx → MyMemory ja|ko), 정적 사전, OSM만 Supabase 캐시·Google/Hot Pepper는 메모리, 실패 시 숨김 (2026-11-29)
- [숙소 여러 일차 표시](features/stay-multi-day.md) — `day_indexes` 다중 선택, 체크인~체크아웃 자동 선택, 일차별 숙소 줄, 지도 침대 마커 상시 표시 (20261127120000, 2026-11-29)
- [장소 상세 카드와 사진 갤러리](features/place-detail-and-gallery.md) — 스와이프 갤러리·출처 표기·사진 없거나 실패하면 갤러리 숨김·저장/일정/길찾기·이름/현지 원문별 복사와 1.8초 Toast, 280/320px 검증 (src/PlaceDetail.tsx, src/copy.ts, 2026-11-28)
- [음식 종류별 아이콘·한글 라벨·대체 사진](features/cuisine-icons-and-photos.md) — Google `types` 기반 한국어 세부 라벨(추가 API 0회)·12종 아이콘·이름 보조 규칙·필터 검토, Google 사진 없으면 Wikimedia Commons (2026-11-28)
- [보관함과 지도 연동](features/vault-map.md) — 카테고리 마커·필터·클러스터·선택 동기화, L2 좌표 폴백·카테고리 변경 카메라 유지, ≥840px 필터·목록/지도 2단 (#/vault) (2026-11-28)
- [여행 탐색 홈과 도시 상세](features/explore-home.md) — 실사진 도시 카드·계절 추천·홈 인기 명소/맛집(버튼·순차 조회)·도시별 탐색 (#/explore)
- [여행 홈](features/trip-home.md) — 여행 선택 시 지도 대신 첫 화면(`#/trip/<id>`, 지도는 `/plan`), 트리플 도시 홈식 콘텐츠 IA(질문형 머리·주제 바로가기·챕터 5개·맛집 근거 탭), 실 DB 발견 피드 6탭(오사카 31/23/3/246/251/234), 미쉐린·타베로그 선정 탭 246곳·빕 59·스타 78·필터/공식 링크, `PINLOG 추천 맛집` 정적 11곳→DB 536곳·20개씩 더 보기·한국어 이름, `근거 확인`/`일반 추천` 표기, 챕터 지연 렌더, 600px+ 2열, 실제 Place ID로 quota 소진 시 저장·추가, 진입 Google 0회, SNS NOW 7/30/90일 필터·오사카 7/교토 2/나라 4 원본+매체 30장·4:5 레일, 저장·일정 추가·새로고침 유지, 390/673/1280px ([전후](artifacts/trip-home-v3/README.md), 2026-11-30)

## 개념·설계 (concepts)
- [트리플 UI/UX 레퍼런스 분석과 적용 범위](concepts/triple-ui-reference.md) — 2020 도시 홈 주 UX, 2025 공식 개편(스토리·국내외 통합·AI 도시 추천) 참고, 2026-11-03 서비스 종료·NOL 통합 공식 확인, 제3자 관측값 분리, 픽셀 값 미확정, 로고·콘텐츠 미복제 (2026-11-30)
- [Ponytail 개발 규칙과 코드베이스 정리](concepts/ponytail-development-rules.md) — v5.3.3 Full 도입, 할당량·필터·상태 매핑 중복 제거, 12,658→12,599줄, 최적화 품질 유지, ESLint 한계 (2026-11-28)
- [개발 작업 절차와 검증 기준](concepts/development-workflow.md) — Phase 1~5, 충돌 우선순위, 도구·서브에이전트, 검증 명령, 최종 응답 6항목, Lint 한계 (2026-11-28)
- [ECC × Freebuff Skill Router](concepts/ecc-skill-router.md) — ECC v2.2.3 고정(293 skills·68 agents·94 commands, native 256/partial 25/claude-only 12), `.agents/skills` 29개 네이티브 노출, 의도·파일·스택·위험도 Router, 7개 시나리오 검증, skill 도구 미노출 한계 (2026-11-30)
- [외부 Skill 카탈로그와 통합 Router](concepts/skill-catalog.md) — superpowers v7.0.2·Supabase v0.1.9·Next.js canary(MIT, 커밋 고정), Registry 304·네이티브 33, 소스별 역할·9개 시나리오, 라이선스 없는 소스 제외, MCP/CLI 대체 판단 (2026-11-30)
- [Git 저장소 위생과 .gitignore](concepts/repository-hygiene.md) — 로컬 도구 설정 1개 추적 해제, Wiki 1개 추가(최종 200), Next.js·Vercel·Supabase 제외 규칙, 보존 자산, 클린 체크아웃 97/97·13 routes (2026-11-28)
- [데이터 모델과 RLS](concepts/data-model-and-rls.md) — 12개 테이블, UUID·position 규칙, RPC 2개, 소유자 기준 RLS, 쇼핑 정수 가격·파생 금액 미저장
- [일본 면세 계산 (사올 것 화면에서 제거됨)](concepts/japan-tax-free-calculation.md) — 사올 것 면세·환급 계산을 제거한 이유, 기존 단가·수량→전체 금액 보존식, 공식 제도 배경 3곳 (2026-11-29)
- [낙관적 동기화와 인증](concepts/optimistic-sync.md) — 0.4초 변경분 저장, 실패 시 롤백, proxy 인증 차단, 이메일 비밀번호 재설정(PKCE)
- [Google 장소 데이터 규칙](concepts/google-places-policy.md) — Place ID만 저장(사용자 입력 alias 예외), 정렬, 타베로그 점수 미표시, Demo Key 는 사진·후기 제외(Commons 폴백), GetPlace 100회/일·400/429 처리·초기 오류 UI 중립화
- [Google API 사용량 보호·모니터링](concepts/google-api-usage-guard.md) — Supabase 원자 카운터, 70/90/100% 차단, 요청 병합·60초 캐시, 보관함 지연 조회, `#/usage`, 검증 수치
- [Google Maps DB First 조회와 호출 예산](concepts/google-db-first.md) — 호출 전수표, Place ID·30일 좌표만 저장, 별칭·자체 데이터 최소 카드, 명시적 상세 조회, 일·월 원자 예산, Mock 1,000회 Google 0회
- [Google 장애와 무관한 일정·마커](concepts/google-independent-schedule.md) — 저장 일정과 외부 장소 정보 분리, `place_snapshots` 사용자 소유 값, FreeMap OSM 렌더러, 기존 좌표 backfill, 429/403·재로그인·다른 기기 검증, 120 참조·Place ID-only 0·오프라인 핀 14/14·Google 0회 (2026-11-29)
- [지도 기본 POI 클릭과 장소 상세·일정 추가](concepts/map-poi-click.md) — MapLibre 6.20+OpenFreeMap 벡터 전환, `queryRenderedFeatures`의 OSM type+id(예: way 451572345→4515723452), DB→Overpass→manual 무료 조회, zoom별 0~300/라벨 120, 일정 마커 우선·충돌 회피, 상세 OSM 필드·타베로그 검색 링크, Google 0회, 1,000후보 벤치·48 E2E·201/201·17 routes, 실기기·운영 Migration 미검증 (2026-11-29)
- [Google 장소 좌표 DB 캐시](concepts/google-place-cache.md) — 전체 응답 캐시는 약관상 제외, 허용된 place_id/lat/lng만 30일 L2 캐시, DB First 최소 카드의 좌표 소스
- [성능·비용 성과 지표](concepts/performance-and-cost-metrics.md) — 측정/계산/추정 등급, 카메라 호출 0회·GetPlace 20→10·수용 세션 2배·번들 gzip +4.8%, `npm run bench:perf` (2026-11-28)
- [폴더블·대화면 적응형 레이아웃](concepts/adaptive-foldable-layout.md) — 600/840/1200, 레일·좌측 검색/결과·보관함 2단·지도 확장, 목록 35–40/지도 60–65%, 힌지 2종, 접기/펼치기 0 API·0 React 커밋·CLS 0·34.6–40.4ms, CDP 힌지 검증과 실기기 한계 (2026-11-28)
- [동선 최적화](concepts/itinerary-optimization.md) — 순수 재배치, 고정 없음 2~8곳 전수·9~14곳 Held-Karp, 고정 포함 2~10곳 전수, 그 외 NN+2-opt+relocate+swap+SA, 3모드(거리/시간/추천)·누락 0 대체 금지, 4~100곳 9시나리오 계산 벤치마크·정확해 Gap·P95·한계 (2026-11-28)
- [장소명 한국어 표시](concepts/place-names-ko.md) — 한국어 우선 + 현지 원문, OSM 이름만 Supabase 영구 캐시·Google/Hot Pepper는 메모리, 실패 시 원문, 상세 이름별 복사(추가 API 0회) (2026-11-29)
- [여행 지도 초기 위치](concepts/map-initial-view.md) — 내 위치(여행지 안)→첫 장소→숙소→도시 검색, 한 번만
- [무료 지도·장소 API 대안 검토](concepts/map-api-alternatives.md) — Google Places 는 Google 지도에서만 표시 가능, 사용 가능/보조/불가 판정표 (2026-11-28)
- [추천 장소 데이터 소스와 UI 레퍼런스](concepts/recommendation-data-sources.md) — 트리플 UI 분석(2026-11 서비스 종료·NOL 통합), Google/Hot Pepper/OSM/타베로그/관광청/SNS 약관 판정, 도시별 목업·인접 사례 비교, 날짜·독립 출처·가격 근거, 공개 영상 링크와 SNS 인기 구분, ID 전용 무료 요청, 2026-11 본문 문자열 실검증 14건·거부 사유 (2026-11-29)
- [지속 수집·검증 맛집 추천 파이프라인](concepts/recommendation-pipeline.md) — 로컬 16,350곳·근거 1,732행·추천 1,070곳, 공식 목록 4종+GLT 한국어, 미쉐린 536·타베로그 검증 3(약관상 대량 수집 금지), award facet·서버 필터·가격대 연결, 타일 분할·백오프·체크포인트(나라 2/6 partial), 본문 문자열 근거 검증, 9탭+NOW DB 피드, 커서 페이지네이션(오사카 payload 84.4% 감소), MMR λ=0.6, SNS 후속 무결성 Migration·RLS 14/14·unit 201/201·E2E 49/1, 골드 holdout F1 0.6571·저근거 카테고리 한계 (2026-11-30)
- [수집 워크플로 운영 (discovery-collect)](concepts/discovery-collect-operations.md) — `prod` 환경 secret 선언, social(주간)·osm(월간) job 분리, 키 종류 점검·키 없으면 skip, Overpass 지연 실측(0.02° 타일 44초), 2026-11-30 로컬 7소스/85글/신규 0/중복 2/검증 실패 49·출처 상태 RPC, Actions·원격 DB 미검증 (2026-11-30)
- [SNS 트렌드 장소 발견·갱신](concepts/sns-trend-discovery.md) — 공식 YouTube RSS·Lmaga·Kyoto Side·관광국 7소스, canonical/복합 UNIQUE·광고 3상태·engagement 검증·보존/backoff/RPC 후속 Migration, 1,732 근거 보존, 반복 수집 신규 0/중복 2/검증 실패 49, 7/30/90일 UI 필터, API 평균 30.5~56.1ms·P95 43.9~77.1ms, 외부 SNS 0회, engagement 0·인기 미표시 (2026-11-30)
- [맛집 추천순 알고리즘](concepts/restaurant-ranking.md) — 개선 전 문제(저리뷰 고평점·종류 무관·좌표 병합·부분 정렬), 경험적 베이즈 보정 평점, 종류 일치 그룹·폐업 제외·출처별 백분위, 가나 음역 병합, 시뮬레이션·민감도, 날짜 기반 `dailyDiverseOrder`(브랜드 1회·지역 3회·최근 노출 뒤로), 실데이터 15조회, 타베로그 불가 판단 (2026-11-29)
- [학습용 주석과 docs 7문서](concepts/learning-comments-and-docs.md) — `@file` 헤더 규칙, 문서 목록, 사실 관계 원칙

## 소스 요약 (sources)
- [git 이력 요약](sources/git-history.md) — 2026-11-16~25 커밋 7건과 관련 위키 페이지
- [2026-11 로컬 매체·수상 근거 실검증 기록](sources/verification-notes-2026-11.md) — Lmaga·오사카 관광국·OSM 좌표 근거 14건, `placeName`/`mustContain` 본문 검증, 미쉐린 536(오사카 245·빕 59·스타 78·셀렉티드 108)·타베로그 검증 3건·Tabelog Award 0, 타베로그 약관 제6·8·9조 대량 복제 금지, dry-run 후 로컬 DB `--apply` 반영(9곳/14행), 운영 DB 미적용 (2026-11-29)
- [적응형 레이아웃 갤러리 스냅샷](sources/adaptive-gallery-snapshot.md) — Wiki에 보관한 9개 viewport 전후 갤러리·560px 미리보기·metrics/check JSON, 전체 해상도 원본 링크 (2026-11-28)
- [적응형 갤러리 HTML](artifacts/adaptive/index.html) — Wiki에서 바로 여는 전후 비교·탐색·보관함·힌지 캡처
- [디자인 v5 전후 스크린샷](artifacts/design-v5/README.md) — 홈·여행 홈 8개 폭, 일정·탐색·보관함·편의점 4개 폭, 모달·시트, 5일·20곳·숙소 2·보관함 12·사올 것 8 실제 데이터 5장, 캡처 조건·한계 (2026-11-30)
- [추천 파이프라인 오프라인 평가](artifacts/recommendation-eval/README.md) — 골드 61행(tune/holdout 분리), 분류 P/R/F1·P@K/NDCG@K·다양성·어블레이션, 계산식·실패 사례·한계 (2026-11-29)

- **포트폴리오 덱 v5** (로컬, 커밋 제외): `.portfolio-local/portfolio/PINLOG_portfolio.pptx`·`.pdf` 18장(본문 15 + 부록 3). 추천 시스템 3장·적응형 레이아웃·회고 추가, 2026-11-29 UI·최적화 엔진 기준. 재생성 `.portfolio-local/portfolio/build-deck.cjs`, 변경 사유 `REVISION_NOTES.md`

## Raw 소스 (위키가 수정하지 않음)
`docs/database.md`(ERD·RLS 원본), `docs/adr-0001-nextjs-supabase.md`(결정 배경), `README.md`, `supabase/migrations/`, git 이력.
