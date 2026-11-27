# LLM Wiki 로그

append-only. 항상 맨 아래에 추가한다. 형식은 [SCHEMA](SCHEMA.md#logmd-형식) 참고.
최근 5건: `grep "^## \[" wiki/log.md | tail -5`

## [2026-11-27] setup | LLM Wiki 도입
- `wiki/SCHEMA.md`, `index.md`, `log.md` 생성. 3층(raw / wiki / schema) 구조와 ingest·query·lint 절차 정의
- `AGENTS.md`, `CLAUDE.md`, `FREEBUFF.md` 에 "작업 후 위키 기록 필수" 규칙 추가
- `.githooks/pre-commit` + `npm run wiki:check`: 코드 변경 커밋에 로그 항목이 없으면 차단 (Freebuff 자동 갱신 강제용)
- 근거: 사용자 요청 (2026-11-27)

## [2026-11-27] ingest | 지금까지의 작업 백필 (git 이력 12건, docs/, 소스)
- 새 페이지: overview, issues, features/{map-place-card-and-search, long-press-select-delete, shopping-list, flight-info, korean-translation}, concepts/{data-model-and-rls, optimistic-sync, google-places-policy}, sources/git-history
- 발견한 문제 → issues.md: README 낡음(`src/demo.ts` 없음), `docs/database.md` 에 `shopping_items` 누락, `visit_time`·`stay_minutes` 컬럼 미사용 가능성, gtx 비공식 엔드포인트 의존
- 근거: `5b7bbe3`..`84db17d`, `docs/database.md`, `docs/adr-0001-nextjs-supabase.md`, `src/flight.ts`, `src/translate.ts`, `src/Hold.tsx`, `src/image.ts`, `supabase/migrations/*`
- 테스트·빌드는 다시 돌리지 않음

## [2026-11-27] ingest | 숙소 다중 일차·장소 상세·보관함 지도·여행 탐색
- 바꾼 것: ① 숙소를 여러 일차(연속/비연속)에 표시하고 체크인~체크아웃으로 자동 선택(`stays.day_indexes`, save_trip 갱신) ② 장소명 한국어 우선 + 현지 원문 병기 ③ 장소 상세 카드에 사진 스와이프 갤러리·출처 표기·기본 이미지·길찾기 ④ 보관함 지도를 카테고리 필터·클러스터·선택 동기화로 구현 ⑤ 여행 지도 첫 진입 위치 규칙 ⑥ 여행 탐색 홈·도시 상세(`#/explore`, `#/city/<id>`)
- 건드린 페이지: features/stay-multi-day, features/place-detail-and-gallery, features/vault-map, features/explore-home, concepts/place-names-ko, concepts/map-initial-view, index, overview
- 근거: supabase/migrations/20261127120000_stay_days.sql, src/logic.ts, src/Sheet.tsx, src/Editor.tsx, src/PlaceDetail.tsx, src/Vault.tsx, src/Explore.tsx, src/cities.ts, src/placeName.tsx

## [2026-11-27] ingest | 학습용 주석·docs 7문서
- 바꾼 것: ① 직접 작성 소스 31개 파일 상단에 `@file` 헤더(역할/의존성/데이터 흐름/Java 대응/학습 문법) 추가 ② `docs/` 에 PROJECT_ARCHITECTURE, TYPESCRIPT_GUIDE, JAVA_COMPARISON, FEATURE_GUIDE, PORTFOLIO_GUIDE, INTERVIEW_QA, LEARNING_ROADMAP 작성 ③ 새 페이지 concepts/learning-comments-and-docs
- 동작 변경 없음: 로직·스타일·스키마 수정 없이 주석과 문서만 추가. `src/lib/database.types.ts`(자동 생성)는 제외
- 검증: `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run wiki:check`
- 근거: 사용자 요청 (Java/Spring 개발자용 학습 주석·문서), src/ 전체, docs/ 7문서

## [2026-11-27] fix | "사진이 없는 장소" — Maps Demo Key 제한 확인
- 원인: `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` 가 Maps Demo Key. Google 이 사용자 사진·후기를 응답에서 제외해 `photos`/`reviews` 가 빈 배열로 온다. Place Details 직접 호출로 확인(에펠탑 평점 4.7·리뷰 501,749 → `photos: 0`, `reviews: 0`; 오사카 식당도 동일). 코드 버그가 아니다.
- 바꾼 것: `PlaceDetail` 문구를 "사진을 불러올 수 없어요" 로 바꾸고 `photosUrl`(없으면 `placeUrl`) 링크 추가, `places.ts` 주석, `.env.example`·README 키 주의, `.pd-fallback .link` 스타일
- 해결 방법: 결제 계정을 연결한 표준 키로 교체(또는 같은 데모 키에 결제 연결). 같은 키가 그대로 동작하고 코드 변경은 필요 없다.
- 근거: developers.google.com/maps/documentation/javascript/demo-key ("User-generated content ... not available through the Maps Demo Key"), 실제 API 응답

## [2026-11-27] feat | 음식 종류별 아이콘 + Wikimedia Commons 사진 폴백
- 아이콘: `cuisineOf()` 가 Google 세부 타입(`ramen_restaurant`, `sushi_restaurant`, `barbecue_restaurant` …)을 12종(`Cuisine`)으로 판정하고 `iconOf()` 가 지도 핀·목록 타일·상세 폴백에 적용한다. 카테고리 칩은 대분류 `CAT_ICON` 유지.
- 사진: Google 사진이 없으면(데모 키) `/api/v1/place-image` 가 Commons geosearch(250m) + 이름/현지어 제목 매칭으로 최대 3장을 돌려주고, `PlaceDetail` 이 작성자·라이선스·파일 링크와 함께 표시한다. 없으면 음식 아이콘 + Google 지도 링크.
- 새 파일: `src/photos.ts`, `src/app/api/v1/place-image/route.ts`. 바뀐 파일: `logic.ts`, `places.ts`, `Cover.tsx`, `MapView.tsx`, `PlaceDetail.tsx`, `Sheet.tsx`, `Editor.tsx`, `Vault.tsx`, `Explore.tsx`, `logic.test.ts`, `styles.css`.
- 검증: `npx tsc --noEmit`, `npm test` 22/22, `npm run build`(`/api/v1/place-image` 생성), Commons 매칭 수동 확인(카니도라쿠 1장 CC BY 3.0 / 없는 이름 0장). 브라우저 화면 확인은 하지 않음.
- 새 페이지: features/cuisine-icons-and-photos. 갱신: features/place-detail-and-gallery, concepts/google-places-policy, index.

## [2026-11-27] feat | 여행 탐색 홈 — 실사진 도시 카드·인기 명소/맛집
- 홈: "인기 관광 명소·맛집" 섹션 추가. 선택한 도시의 실제 Google Places 인기순 결과를 `searchPopular`(카테고리당 1회)로 받아 관광지·맛집 2줄로 보여주고, 카드에서 보관함 저장·일정 추가(공유 `toggleSave`/`addPlace`), "도시 전체 보기"로 CityPage 이동.
- 도시 카드·히어로: `Cover` SVG → Wikipedia 대표 이미지(Commons 작가·라이선스 표기). 국기·로고·SVG는 좌표 주변 Commons 사진으로 대체, 없으면 SVG 폴백. `/api/v1/city-image` 7일 캐시, `useCityPhoto` 동시 2개 제한·중복 요청 공유.
- 새 파일: `src/app/api/v1/city-image/route.ts`. 바뀐 파일: `Explore.tsx`, `App.tsx`, `places.ts`(`searchPopular`), `photos.ts`(`useCityPhoto`), `styles.css`, docs(FEATURE_GUIDE/PROJECT_ARCHITECTURE/PORTFOLIO_GUIDE).
- 검증: `npx tsc --noEmit`, `npm test` 22/22, `npm run build`(`/api/v1/city-image`), `npm run wiki:check`. 도시 사진 수동 확인(오사카·홍콩→주변·다낭·서울). 브라우저 로그인 후 렌더는 미확인.
- DB 변경 없음, 추가 환경변수 없음(Google 키는 기존 값, Wikipedia/Commons 키 불필요).

## [2026-11-27] fix | Google Places 400(SearchText)·429(GetPlace) 오류 처리
- `SearchText` 400: 도시 첫 위치 탐색이 전 세계 범위(east 180/west -180, 폭 360°)를 `locationBias` 로 보내 `Invalid rectangle viewport` 가 났다. `searchText()` 가 폭 180° 초과 bias 를 생략하고 빈 검색어를 요청하지 않게 수정.
- `GetPlace` 429: Demo Key 프로젝트의 `GetPlaceRequestPerDayPerProject` **하루 100회** 소진을 실제 응답으로 확인. `enqueuePlace()` 300ms 직렬화, 429 시 다음 태평양 자정까지 `pinlog.placeQuotaUntil` 로 차단, `PLACE_QUOTA_MESSAGE` UI, 현지어 조회 skip.
- 바뀐 파일: `src/places.ts`, `src/PlaceDetail.tsx`, `src/Editor.tsx`, `src/Explore.tsx`, `src/Vault.tsx`, `src/Sheet.tsx`, `docs/FEATURE_GUIDE.md`. 갱신: concepts/google-places-policy, features/map-place-card-and-search, issues, index.
- 검증: `npx tsc --noEmit` 0, `npm test` 22/22, `npm run build` 성공, `npm run wiki:check`. REST 재현: world-rect 400 / valid-city-rect 200 / empty-query 400 / GetPlace 429(`quota_limit_value: 100`). 브라우저 로그인 후 화면은 미확인.
- 한계: 회로 차단은 반복 429만 막는다. 표준 키 또는 서버 캐시 없이는 내일 다시 100회를 소진할 수 있다.

## [2026-11-27] fix | 장소 초기 로드 오류 UI 중립화 (GetPlace 할당량)
- 일정 첫 진입에서 장소 3곳이 실패하며 "장소 3곳의 정보를 불러오지 못했어요" 배너와 "정보를 불러오지 못한 장소" 문구가 보이던 문제. 원인은 GetPlace 일일 100회 소진.
- `src/Editor.tsx`: 빨간 `load-fail`/`role=alert` 배너 제거. 할당량 소진 시에만 회색 `hint` 표시, 항목 부제는 실패 시 `장소`.
- `src/Sheet.tsx`: `placeName()` 에 중립 fallback 인자 추가. 실패 시 `장소`, 숙소는 `숙소`; 할당량 안내는 `hint` 로. `src/Vault.tsx`, `src/Explore.tsx`, `src/PlaceDetail.tsx` 도 같은 원칙.
- `src/places.ts`: `isQuotaError` 가 문자열/중첩 error/code 429 를 모두 인식. `ensure()` 에서 2곳 이상이 동시에 실패하면 SDK 오류 형태와 무관하게 일일 소진으로 간주하는 안전장치 추가.
- 검증: `npx tsc --noEmit` 0, `npm test` 22/22, `npm run build` 성공, `npm run wiki:check`. 브라우저 로그인 후 첫 진입 화면은 미확인(할당량이 이미 소진되어 이름은 내일까지 복구 불가).
