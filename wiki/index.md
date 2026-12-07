# PINLOG LLM Wiki — 인덱스

질문에 답할 때는 이 파일을 먼저 읽고 관련 페이지로 들어간다. 규칙은 [SCHEMA](SCHEMA.md), 시간순 기록은 [log](log.md).

> 2026-12-05 간사이 핫플레이스: [여행 홈](features/trip-home.md)에 후보 570건의 DB 보관·도시별 검색, 검증된 추천 2곳의 DB 피드 연결, `canonical_url` 컬럼 부재 시 수정 SQL 재실행 방법을 기록했다. 수정본의 운영 적용은 미확인이다.
새 페이지를 만들거나 요약이 바뀌면 이 파일을 갱신한다. (마지막 갱신: 2026-12-03, index/log 제외 페이지 70개)

> 2026-12-03 Manus UI/UX 감사 후속: [감사 후속](features/ui-ux-audit-2026-12.md)에 P0/P1 대조, PLAN-003 더보기 `메모`·`지도 보기`·`삭제`·`약 N분`, 마커 예외 격리, RESP-005 11개 폭 게이트, 미제공 원본·실기기 한계를 기록했다. `npm run check` 301/301·build·focused E2E 7/7·Firefox/WebKit 레이아웃 2/2·axe 0.
> 2026-12-03 트리플 수준 UX 리팩토링: [여행 홈](features/trip-home.md) 내비 6개·발견 피드 중복 0·카드 3줄·정보 출처, [상태별 홈](features/trip-status-home.md) 여행 중 패널 상단 배치, [일본 쇼핑 목록](features/japan-shopping-list.md) 13개 대분류·sticky 2줄·담은 상품만 보기, [도시 탐색](features/explore-home.md) 평점 3.8·리뷰 50 필터와 큐레이션 우선을 반영했다. `npm run check` 294/294·build 통과.
>
> 2026-12-03 지도 실패 복구: [지도 아키텍처](concepts/map-architecture-lock.md)에 로딩/오류/빈 상태 분리, 재시도·일정 목록 계속·외부 지도 링크를 추가했다. 390×844에서 403 재시도와 양방향 선택을 확인했고 `npm run check` 301/301·build 통과. 기준선은 [PROJECT_ARCHITECTURE](../docs/PROJECT_ARCHITECTURE.md) §14.
>
> 2026-12-03 공통 디자인 시스템: [디자인 시스템](features/design-system.md)에 secondary/ghost 버튼, Badge·ErrorState, BottomSheet 포커스/Esc 복귀, 44px 터치 계약, 보관함·일정 단일 CTA를 반영했다. axe WCAG 2.2 AA 390/1280 위반 0, design 11·map 10·tsc 0·301/301, build·wiki check 통과.
>
> 2026-12-03 Phase 3 빠른 탐색: [여행 홈](features/trip-home.md)에 상단 `일정 n곳`·`장소 추가`, 6개 sticky 앵커(즉시 이동·지연 챕터 선펼침), `내 사올 것` 요약, 검색 빈 상태·이미지 자리표시자·저장/일정 추가 토스트를 반영했다. focused E2E 4/4·쇼핑 미리보기 1/1·`npm run check` 301/301, 초기 390px 6.3화면.

## 개요
- [개요](overview.md) — 스택, 실행·검증 명령, 코드 지도, 기능 페이지 링크
- [issues](issues.md) — 낡은 문서, 스키마·코드 불일치, 위험, 확인하지 못한 것

## 기능 (features)
- [메인 홈 (여행 목록)](features/main-home.md) — 트리플식 상태별 히어로(여행 중>가까운 예정>최근 연 여행)·문구·CTA, `다가오는/지난 여행` 분리, 목적지 시간대 `tripStatus` 재사용(옛 `dday()` 삭제), 푸터 관리 버튼 `데이터 관리` details로 접기, unit 303/303·375/1280px 넘침 0 (2026-12-05)
- [Manus UI/UX 감사 후속 (2026-12-03)](features/ui-ux-audit-2026-12.md) — P0/P1 대조, MAP-001 마커 예외·상세 z-index, PLAN-003 더보기 3액션·직선 `약 N분`·390px 제목 폭 296px, RESP-005 11개 폭·3화면, `npm run check` 301/301·build·focused 7/7·axe 0, 원본 03/05/07/09·실기기·Lighthouse 미검증
- [첨부 간사이 맛집 목록](features/kansai-gourmet-package.md) — 맛집 탭을 패키지 분류(현지인 추천·장단점의 대기·가격 등급, 한국인=탐닉)로 채움, 오사카 310·교토 171·나라 62곳, DB 행에 없는 분류는 앱 JSON으로 보충, 패키지-3 로컬 사진 우선·탐닉 6곳 추가·DB 실패는 조용한 상태 줄 (2026-12-06)
- [첨부 일본 쇼핑 목록](features/japan-shopping-list.md) — 769개 중 기존 필터에 맞는 편의점 상품 139개를 홈에서도 제공, 공식 도감과 출처 구분·사올 것 연결, 901~915 추가 SQL·헤더 `전체 N · 편의점 M` 같은 모집단 표기 (2026-12-06)
- [일본 긴급·안전 정보와 상황별 일본어 (여행 도구)](features/jp-emergency-and-phrases.md) — 공식 확인(2026-12-01) 긴급 전화 7개·총영사관(관할·운영시간·오시는 길)·여권 분실 5단계·지진·재난·외국인 의료기관·관광 지원·공식 링크, 8상황 41표현(한국어·일본어·발음), 기존 공통 `copyText`·`Toast`·`Modal` 복사·큰 글자, 새 API·AI 번역 없이 정적·unit 10·E2E desktop/mobile 2/2
- [여행 기록 요약 (여행 종료 후)](features/trip-record.md) — 여행 후에만 여행 홈 아래에 읽기 전용 카드, 기간·일차별 등록 일정(이름·장소/메모 수)·통화별 경비·구매 n/m·메모·다음 여행 후보(보관함·사지 않은 사올 것), 방문 완료·사진은 저장된 값이 없어 `기록 없음`(추정 금지), 새 테이블 없이 기존 `trip.days`·`expenses`·`shopping`·`vault` 재사용, unit 10·E2E desktop/mobile 3/3 (2026-12-01)
- [디자인 시스템 — 트리플 기반 UI/UX](features/design-system.md) — CSS Variables 40개 토큰, 공통 프리미티브 15종(secondary/ghost·Badge·ErrorState 포함), 13개 화면, 320~2560·Fold 344/673/841, axe WCAG 2.2 AA 390/1280 위반 0, BottomSheet Esc/포커스 복귀·44px 터치·200% 상당(640px) 검증, 디자인 검사 11/0/0, tsc 0·301/301, CLS 0.219→0 ([전후](artifacts/design-v5/README.md), 2026-12-03)
- [지도 장소 카드·검색](features/map-place-card-and-search.md) — 장소 상세 카드, 일차 선택해 바로 추가, 인기·거리순 검색, 타베로그 링크, 현재 영업중 배지·필터, 스크롤 더 불러오기·실패 자동 복구, 영업중 필터의 짧은 목록 자동 더 불러오기, 카테고리 전환 시 지도 카메라 유지, 일정 추가 시 별칭 선택·장소명 조회 표시, 역 접미어·이름 없는 일정 10곳 복원, 음식 종류 한글 라벨 (1fed483, 6173ae3, 2026-11-28)
- [추천 장소의 '지도에서 보기'와 좌표 폴백](features/map-focus-from-recommendation.md) — 상세 GetPlace 실패가 지도 이동을 막던 `homeShown` 조기 반환, `MapPlaceTarget`·`resolveMapFocus` 공통화, 추천/L2 좌표 우선, Place ID-only 1회 조회, 필터 무관 선택 핀, API 0회 경로·110/110·마커 렌더 한계 (2026-11-28)
- [구글 지도 공유 링크로 장소 추가](features/maps-link-import.md) — 단축 링크 서버 해석·Place ID/이름+실제 좌표/지도 중심 구분, 모호하면 후보 선택, PWA Web Share Target·로그인 후 재개, SSRF·8KB·30회/분 제한, URL 해석 10/10·평균 392ms·P95 523ms, Places 확인 미검증 (2026-11-28)
- [일정 장소 일차 이동](features/itinerary-day-move.md) — 더보기·수정 시트·일괄 이동·`전체` 드래그로 모든 일차 간 이동, 대상 끝에 추가, 중복 차단, 실행 취소, 기존 Item 보존과 `save_trip` 순서 저장, 브라우저 1→2·3→1·빈 일차·일괄·새로고침 검증, 실제 중복/모바일 미검증 (2026-11-28)
- [Hot Pepper 실시간 맛집 탭](features/hotpepper-live.md) — 지도 중심·키워드 조회, `mode=food` 9회 업스트림·5분 캐시, 한국어 이름/음식 종류/영업 안내, 세부 분류·복사, 실제 오사카 90·교토 93·나라 66곳 (2026-11-29)
- [꾹 눌러 선택 삭제](features/long-press-select-delete.md) — 450ms 길게 누르기, 드래그와 충돌 방지, 확인 단계 제거 (6139aba)
- [일본 편의점 도감·쇼핑 연동](features/convini-guide.md) — 공식 도감 32개와 첨부 편의점 상품 연결·5브랜드·11카테고리, 영맛살 API 권한 미확인으로 미연동·iframe 차단은 새 탭, 홈·도감 헤더의 영맛살 새 탭 버튼, 인기순 미표시, 사올 것 자동 입력(상품명·전체 가격·사진·원본·일본어 메모)·이름/원본 중복 방지, 344/390/673/1280px 검증 (2026-12-01)
- [사올 것 리스트](features/shopping-list.md) — 상품명·전체 가격(JPY)·메모·사진·구매 완료만, 전체 금액 합계와 기존 환율의 원화 보조, 기존 수량→총액 읽기 호환, E2E 390/673/1280px (2026-11-29)
- [항공사 이름·비행 시간](features/flight-info.md) — 편명 접두어로 항공사, 공항 시간대(DST)로 비행 시간 (84db17d)
- [가게 설명 한국어화](features/korean-translation.md) — 번역 라우트(gtx → MyMemory ja|ko), 정적 사전, OSM만 Supabase 캐시·Google/Hot Pepper는 메모리, 실패 시 숨김 (2026-11-29)
- [숙소 여러 일차 표시](features/stay-multi-day.md) — `day_indexes` 다중 선택, 체크인~체크아웃 자동 선택, 일차별 숙소 줄, 지도 침대 마커 상시 표시 (20261127120000, 2026-11-29)
- [장소 상세 카드와 사진 갤러리](features/place-detail-and-gallery.md) — 2026-12-05 첨부 간사이 사진 1,087장 표시(사용자 결정: 개인 저장용 가능), 2026-12-05 NOL 상세 순서(평점|지역·사진 1/N·`이 근처 맛집·명소` DB 가까운 순 6곳·기본정보·리뷰 펼침) 적용, 스와이프 갤러리·출처 표기·저장/일정/길찾기·이름/현지 원문 복사, 9곳 공식 실용 정보(영업시간·휴무·예약·결제·혼밥·메뉴·입장료·역)와 버튼을 눌렀을 때만 DB에서 찾는 주변 대체 장소, Google 0회 검증 (src/PlaceDetail.tsx, src/placePractical.ts, src/lib/nearbyAlternatives.ts, 2026-12-01)
- [음식 종류별 아이콘·한글 라벨·대체 사진](features/cuisine-icons-and-photos.md) — Google `types` 기반 한국어 세부 라벨(추가 API 0회)·12종 아이콘·이름 보조 규칙·필터 검토, Google 사진 없으면 Wikimedia Commons (2026-11-28), DB 장소 `poiCuisineOf`(OSM cuisine·상호명) (2026-12-06), 음식 종류 대표 사진 44장(Commons, '대표 사진' 표기·CC 출처) (2026-12-06)
- [보관함과 지도 연동](features/vault-map.md) — 카테고리 마커·필터·클러스터·선택 동기화, L2 좌표 폴백·카테고리 변경 카메라 유지, ≥840px 필터·목록/지도 2단 (#/vault) (2026-11-28)
- [여행 탐색 홈과 도시 상세](features/explore-home.md) — 실사진 도시 카드·계절 추천·홈 인기 명소/맛집, 도시 검색 평점·평가 수 필터와 오사카 3권역 조회 (#/explore)
- [지역별 여행 가이드와 테마 추천 코스](features/area-guides-and-courses.md) — 여행 홈 `지역·코스` 카테고리, 오사카 6·교토 6·나라 5개 지역의 성격·목적·관광지·먹거리·쇼핑·주요 역·연계 지역, 기존 `SPOTS` key 8개 테마 코스(대표 관광·쇼핑·먹거리·전통 거리·말차·나라 당일치기·빈티지), 장소별 체크 선택→일차 지정→기존 일정 뒤에 추가, 이미 있는 장소 제외·덮어쓰기 없음, 이동 시간 추정 표기·체류시간 조건 없음, 우지 카탈로그 공백 유지, unit 5·281/281·18 routes·1280/390px 넘침 0 (2026-12-01)
- [일본 음식·쇼핑 테마 가이드](features/japan-food-shopping-themes.md) — 여행 홈 `음식·쇼핑` 카테고리, 음식 19테마(무엇·세부 종류·주문·공식 가격 4예시·기존 추천 장소), 쇼핑 8상품군·난바/신사이바시/우메다/덴노지/교토/나라 6상권, 공식 매장 링크, 같은 가게 80m·이름 포함 중복 제거, 장소 상세 저장·일정·지도·사올 것·편의점 연결, 진입 API 0회, unit 9·255/255·390/841/1280px (2026-12-01)
- [방송·유튜브에서 만난 맛집](features/broadcast-food-guide.md) — 여행 홈 음식·쇼핑의 `방송 맛집` 탭, 오사카 41·교토 4·나라 5 = 50곳(오쌍뽀 31·오토나타비 8·고독한 미식가 3·오사사 3·성시경 2·백종원 3), 실제 시식 42·방문만 8, 방송사/원본 URL 50·블로그 0·광고 표기 미확인, GSI 좌표 exact 46·block 2·secondary 2, `pinlog-*` ID로 Google 0회 저장·일정·지도, 기존 `DiscoveryCard`·`PlaceDetail` 재사용, DB Migration 없이 정적 evidence, unit 6·E2E desktop/mobile 1/1·390/673/1280px (2026-12-01)
- [여행 홈](features/trip-home.md) — 2026-12-05 NOW `SNS에서 화제인 장소`(첨부 자료 화제도 상위·SNS 인기 맛집, 사진) 추가, 여행 선택 시 지도 대신 첫 화면(`#/trip/<id>`, 지도는 `/plan`), 트리플 도시 홈식 콘텐츠 IA(질문형 머리·주제 바로가기·챕터 5개·맛집 근거 탭), 실 DB 발견 피드 6탭(오사카 31/23/3/246/251/234), 미쉐린·타베로그 선정 탭 246곳·빕 59·스타 78·필터/공식 링크, `PINLOG 추천 맛집` 정적 11곳→DB 536곳·20개씩 더 보기·한국어 이름, `근거 확인`/`일반 추천` 표기, 챕터 지연 렌더, 600px+ 2열, 실제 Place ID로 quota 소진 시 저장·추가, 진입 Google 0회, SNS NOW 7/30/90일 필터·오사카 7/교토 2/나라 4 원본+매체 30장·4:5 레일, 저장·일정 추가·새로고침 유지, 390/673/1280px, 콘텐츠 유형별 밀도 점검(SNS 중복 선반 제거·긴급 전화 44px, 390 9,229→8,581), Phase 3 상단 6앵커·`내 사올 것` 요약·검색 빈 상태·이미지 자리표시자·토스트, 초기 390 6.3화면 (2026-12-03)

- [일본 여행 준비 가이드 (필수·선택 준비물)](features/japan-prep-guide.md) — 기존 준비물 시트 안에 접히는 가이드 추가, 여권·비자·세관(공식 출처+확인일 2026-12-01), 항공·숙소, Visit Japan Web(의무 아님), eSIM·유심·로밍, 결제 카드·현금, 교통 IC, 충전기·100V A형 어댑터, 계절 옷차림 4종, 보험·비상 연락처, 지도·일정 10그룹·36항목(필수 16/선택 20), 텍스트 정규화+키워드로 이미 담은 항목은 건드리지 않고 없는 것만 추가, 완료 상태·사용자 항목 보존, 홈은 기존 n/m 요약·바로가기만, unit 9·220/220·390/841/1280px 넘침 0 (2026-12-01)
- [여행 날짜 기반 축제·행사·시즌 콘텐츠](features/seasonal-events.md) — 여행 홈 '행사' 카테고리, 공식 확인 행사 15건(오사카 6·교토 6·나라 2·2027 미정 1), 여행 기간 겹침 우선·끝난 행사 제외·다음 해 일정 미발표/일정 미정 분리, 일회성 팝업은 다음 해에서 숨김, 지도·일정 추가는 행사 좌표+`pinlog-event-*`로 Google 0회, 확인일 2026-12-01, unit 13·234/234·390/841/1280px 넘침 0 (2026-12-01)
- [공항 이동·대중교통·교통패스 가이드](features/transport-guide.md) — 간사이공항→난바·우메다·덴노지·교토·나라 12루트(난카이 라피트·공항급행, JR 하루카·간쿠쾌속, KATE 리무진)의 도착역·환승·소요 시간·확인 운임·장단점·공식 링크, 시내 교통 8개(ICOCA·메트로·JR·난카이·긴테쓰·한큐/게이한·교토 버스·나라 관광지), 판매 중 패스 6개 가격·기간·이용/제외 노선·구매 조건·적합 유형, 종이 JR 패스 2026-09-30 종료 분리 표기, 확인일 2026-12-01, Google 추가 호출 0·계산기 없음, 390/841/1280px 넘침 0·build 18 routes (2026-12-01)
- [여행 상태별 맞춤 여행 홈 (전·중·후)](features/trip-status-home.md) — 목적지 국가 시간대(JP=Asia/Tokyo …) 기반 오늘로 before/during/after 판정(출발일=0일차·종료일 포함·미설정/역전=unknown), 커버 아래 추가형 패널이 D-n·준비물 n/m·오늘 일정 수·다음 장소·사올 것 요약과 기존 화면 바로가기(준비물/일정/지도/사올 것/가이드/목록) 제공, 새 페이지·자동호출 없음(geolocation·Google 0회), 카테고리 내비·전체보기·하단 내비 유지, unit 10개·E2E 3상태·회귀 11·390px 넘침 0 (2026-12-01)

## 개념·설계 (concepts)
- [Discovery 스키마 드리프트와 /api/v1/discovery 503 복구](concepts/discovery-schema-and-503-recovery.md) — 원격이 20261129210000/20261130120000/180000/190000 미적용으로 `discovery_sources.last_status` 등 누락 → 503, 로컬 전수 대조표, 후속 Migration `20261201090000_discovery_schema_converge`(기존 미수정·idempotent), 로컬 200 검증(오사카 541·교토 405·나라 139 추천, award 246/255/38), 운영 반영 절차·백업·롤백·남은 차이 (2026-12-01)
- [자율 서비스 개선 — 트리플 대비 비교·UX·콘텐츠·Backlog](concepts/autonomous-service-improvement.md) — 2026-11-30 자율 개선 작업 베이스: 트리플 vs PINLOG 비교표, UX 문제 10건, 콘텐츠 부족 12영역, P0~P3 Backlog, 구현 완료/미완료, 측정 결과, 다음 후보 6건 (2026-11-30)
- [트리플 UI/UX 레퍼런스 분석과 적용 범위](concepts/triple-ui-reference.md) — 2020 도시 홈 주 UX, 2025 공식 개편(스토리·국내외 통합·AI 도시 추천) 참고, 2026-11-03 서비스 종료·NOL 통합 공식 확인, 제3자 관측값 분리, 픽셀 값 미확정, 로고·콘텐츠 미복제 (2026-11-30)
- [Ponytail 개발 규칙과 코드베이스 정리](concepts/ponytail-development-rules.md) — v5.3.3 Full 도입, 할당량·필터·상태 매핑 중복 제거, 12,658→12,599줄, 최적화 품질 유지, ESLint 한계 (2026-11-28)
- [개발 작업 절차와 검증 기준](concepts/development-workflow.md) — Phase 1~5, 충돌 우선순위, 도구·서브에이전트, 검증 명령, 최종 응답 6항목, Lint 한계 (2026-11-28)
- [ECC × Freebuff Skill Router](concepts/ecc-skill-router.md) — ECC v2.2.3 고정(293 skills·68 agents·94 commands, native 256/partial 25/claude-only 12), `.agents/skills` 29개 네이티브 노출, 의도·파일·스택·위험도 Router, 7개 시나리오 검증, skill 도구 미노출 한계 (2026-11-30)
- [개발 환경·HMR·운영 DB 단일화와 테스트 격리](concepts/dev-environment-and-test-isolation.md) — HMR 오류 원인은 Next 16 dev 오리진 차단(`allowedDevOrigins`), 403→101·자동 갱신 확인, 로컬·Preview·Production 동일 운영 DB, 테스트는 로컬 DB 강제(`assert-test-db`), 포트 3010 고정, 비밀번호 GET 제출 차단 (2026-11-30)
- [외부 Skill 카탈로그와 통합 Router](concepts/skill-catalog.md) — superpowers v7.0.2·Supabase v0.1.9·Next.js canary(MIT, 커밋 고정), Registry 304·네이티브 33, 소스별 역할·9개 시나리오, 라이선스 없는 소스 제외, MCP/CLI 대체 판단 (2026-11-30)
- [Git 저장소 위생과 .gitignore](concepts/repository-hygiene.md) — 로컬 도구 설정 1개 추적 해제, Wiki 1개 추가(최종 200), Next.js·Vercel·Supabase 제외 규칙, 보존 자산, 클린 체크아웃 97/97·13 routes (2026-11-28)
- [데이터 모델과 RLS](concepts/data-model-and-rls.md) — 12개 테이블, UUID·position 규칙, RPC 2개, 소유자 기준 RLS, 쇼핑 정수 가격·파생 금액 미저장
- [일본 면세 계산 (사올 것 화면에서 제거됨)](concepts/japan-tax-free-calculation.md) — 사올 것 면세·환급 계산을 제거한 이유, 기존 단가·수량→전체 금액 보존식, 공식 제도 배경 3곳 (2026-11-29)
- [오프라인·장애 대응 UX](concepts/offline-and-failure-ux.md) — 기존 IndexedDB 없음·SW 통과·메모리 스냅샷 확인, 사용자별 IDB 읽기 캐시(states/snapshots, 마지막 사용자 key), Supabase 실패 시 status=offline 읽기 전용(쓰기 차단·저장됨 오표시 없음), SW가 오프라인 내비게이션을 /offline.html(IndexedDB 텍스트 렌더)로 대체, proxy 공개 경로, 로그아웃·앱 셸 캐시 삭제, Google 지도 장애 시 오류 안내·일정 유지·Provider 미전환, 느린 망·다중 기기 병합 미검증 (2026-12-01)
- [낙관적 동기화와 인증](concepts/optimistic-sync.md) — 0.4초 변경분 저장, 실패 시 롤백, proxy 인증 차단, 이메일 비밀번호 재설정(PKCE)
- [Google 장소 데이터 규칙](concepts/google-places-policy.md) — Place ID만 저장(사용자 입력 alias 예외), 정렬, 타베로그 점수 미표시, Demo Key 는 사진·후기 제외(Commons 폴백), GetPlace 100회/일·400/429 처리·초기 오류 UI 중립화
- [Google API 사용량 보호·모니터링](concepts/google-api-usage-guard.md) — Supabase 원자 카운터, 70/90/100% 차단, 요청 병합·60초 캐시, 보관함 지연 조회, `#/usage`, 검증 수치
- [Google Maps 복구와 지도 아키텍처 잠금](concepts/map-architecture-lock.md) — 7fa9678의 VectorMap 전환 원인, Editor/Vault GoogleMap 복구, 자동 POI·벡터 클릭·MapLibre/FreeMap 삭제, DB First·Quota·스냅샷·좌표 일정 유지, MAP LOCK 8규칙·map:check·보호 파일 지문·의도적 위반 실패, Google 타일·20+2 핀·경로·카메라·Fold E2E 2/2, Google 실패+좌표 있을 때만 Leaflet·OSM 대체 지도 예외(2026-12-06 승인), 지도 로딩/오류/빈 상태·재시도·외부 지도·양방향 선택 301/301 (2026-12-03)
- [Google Maps DB First 조회와 호출 예산](concepts/google-db-first.md) — 2026-12-07 자동 GetPlace 4경로 제거(버튼 요청만·single-flight·카탈로그 스냅샷 이전·전후 22→0회), 호출 전수표, Place ID·30일 좌표만 저장, 별칭·자체 데이터 최소 카드, 명시적 상세 조회, 일·월 원자 예산, Mock 1,000회 Google 0회
- [Google 장애와 무관한 일정·마커](concepts/google-independent-schedule.md) — 저장 일정과 외부 장소 정보 분리, `place_snapshots` 사용자 소유 값, 기존 좌표 backfill, 429/403·재로그인·다른 기기 검증. FreeMap 핀 14/14는 2026-11-29 과거 이력이고 현재는 Google 장애 시 지도 마커 없이 일정 목록 유지 (2026-12-01 갱신)
- [지도 기본 POI 클릭과 장소 상세·일정 추가 (과거 실험)](concepts/map-poi-click.md) — **2026-12-01 현재 미사용·코드 삭제.** 2026-11-29 MapLibre 6.20+OpenFreeMap 벡터 전환, `queryRenderedFeatures`의 OSM type+id, DB→Overpass→manual 무료 조회, zoom별 0~300/라벨 120, 1,000후보 벤치 기록. 현재 구조는 map-architecture-lock 참고
- [Google 장소 좌표 DB 캐시](concepts/google-place-cache.md) — 전체 응답 캐시는 약관상 제외, 허용된 place_id/lat/lng만 30일 L2 캐시, DB First 최소 카드의 좌표 소스
- [첫 로그인 초기 로딩 분석](concepts/initial-load-performance.md) — 운영 빌드 측정 첫 로그인 1,528→1,045ms·재방문 995→494ms(`npm run bench:load`), getSession·화면 dynamic·App 안 Suspense 함정, 프록시·클라이언트 getUser 직렬 왕복, 호스팅 Supabase 대칭 키(getClaims 무효), 인증 없는 4개 API 라우트, 첫 화면 정적 import, 중복 요청, 오프라인 캐시 미활용; 운영 빌드 미측정 (2026-12-06)
- [성능·비용 성과 지표](concepts/performance-and-cost-metrics.md) — 측정/계산/추정 구분, GetPlace 18/100 스냅샷·비교 한계와 조건부 20→10 계산·포트폴리오 문장, `npm run bench:perf` (2026-11-28)
- [폴더블·대화면 적응형 레이아웃](concepts/adaptive-foldable-layout.md) — 600/840/1200, 레일·좌측 검색/결과·보관함 2단·지도 확장, 목록 35–40/지도 60–65%, 힌지 2종, 접기/펼치기 0 API·0 React 커밋·CLS 0·34.6–40.4ms, CDP 힌지 검증과 실기기 한계 (2026-11-28)
- [동선 최적화](concepts/itinerary-optimization.md) — 순수 재배치, 고정 없음 2~8곳 전수·9~14곳 Held-Karp, 고정 포함 2~10곳 전수, 그 외 NN+2-opt+relocate+swap+SA, 3모드(거리/시간/추천)·누락 0 대체 금지, 4~100곳 9시나리오 계산 벤치마크·정확해 Gap·P95·한계 (2026-11-28)
- [장소명 한국어 표시](concepts/place-names-ko.md) — 한국어 우선 + 현지 원문, OSM 이름만 Supabase 영구 캐시·Google/Hot Pepper는 메모리, 실패 시 원문, 상세 이름별 복사(추가 API 0회) (2026-11-29)
- [여행 콘텐츠 최신성·만료 정책](concepts/content-freshness-policy.md) — URL 200 ≠ 최신, 원본 게시일·확인일·적용 기간·다음 갱신일·수집 성공일·만료 상태 분리, 콘텐츠 8종 정책(행사 14/120·영업 30/90·교통 30/60·SNS 7/120·선정 30/365·쇼핑 14/45·일반 180/365·입국·안전 14/30), `current`/`review_due`/`expired`/`upcoming`/`unverified`, 만료 근거는 DB 유지·피드 제외, GitHub Actions 자동(SNS·OSM) vs 수동 검증 분류, unit 10·계약 1·266/266 (2026-12-01)
- [여행 지도 초기 위치](concepts/map-initial-view.md) — 내 위치(여행지 안)→첫 장소→숙소→도시 검색, 한 번만
- [무료 지도·장소 API 대안 검토](concepts/map-api-alternatives.md) — Google Places 는 Google 지도에서만 표시 가능, 사용 가능/보조/불가 판정표 (2026-11-28)
- [추천 장소 데이터 소스와 UI 레퍼런스](concepts/recommendation-data-sources.md) — 트리플 UI 분석(2026-11 서비스 종료·NOL 통합), Google/Hot Pepper/OSM/타베로그/관광청/SNS 약관 판정, 도시별 목업·인접 사례 비교, 날짜·독립 출처·가격 근거, 공개 영상 링크와 SNS 인기 구분, ID 전용 무료 요청, 2026-11 본문 문자열 실검증 14건·거부 사유 (2026-11-29)
- [지속 수집·검증 맛집 추천 파이프라인](concepts/recommendation-pipeline.md) — 로컬 16,350곳·근거 1,732행·추천 1,070곳, 공식 목록 4종+GLT 한국어, 미쉐린 536·타베로그 검증 3(약관상 대량 수집 금지), award facet·서버 필터·가격대 연결, 타일 분할·백오프·체크포인트(나라 2/6 partial), 본문 문자열 근거 검증, 9탭+NOW DB 피드, 커서 페이지네이션(오사카 payload 84.4% 감소), MMR λ=0.6, SNS 후속 무결성 Migration·RLS 14/14·unit 201/201·E2E 49/1, 골드 holdout F1 0.6571·저근거 카테고리 한계 (2026-11-30)
- [수집 워크플로 운영 (discovery-collect)](concepts/discovery-collect-operations.md) — `prod` 환경 secret 선언, social(주간)·osm(월간) job 분리, 키 종류 점검·키 없으면 skip, Overpass 지연 실측(0.02° 타일 44초), 2026-11-30 로컬 7소스/85글/신규 0/중복 2/검증 실패 49·출처 상태 RPC, Actions·원격 DB 미검증 (2026-11-30)
- [더 보기 자동 불러오기](concepts/auto-load-more.md) — 공통 `MoreButton`(IntersectionObserver, 버튼은 접근성용으로 유지), 페이지 '더 보기' 전부 적용, '전체보기' 토글은 수동 (2026-12-06)
- [SNS 트렌드 장소 발견·갱신](concepts/sns-trend-discovery.md) — 2026-12-06 날짜 관문 폐지(원본 링크만 있으면 노출, YouTube API 30일 규칙 유지), 공식 YouTube RSS·Lmaga·Kyoto Side·관광국 7소스, canonical/복합 UNIQUE·광고 3상태·engagement 검증·보존/backoff/RPC 후속 Migration, 1,732 근거 보존, 반복 수집 신규 0/중복 2/검증 실패 49, 7/30/90일 UI 필터, API 평균 30.5~56.1ms·P95 43.9~77.1ms, 외부 SNS 0회, engagement 0·인기 미표시 (2026-11-30)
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

- 포트폴리오용 UX 개선 사례: `docs/PORTFOLIO_UX_DOGFOODING.md` (raw 문서, 2026-12-05)
- 포트폴리오용 의사결정 기록(문제→원인→선택지→결정→검증→한계, 2026-12 작업 4건): `docs/PORTFOLIO_DECISIONS.md`
