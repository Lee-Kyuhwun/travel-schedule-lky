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
