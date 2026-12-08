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
- 바꾼 것: ① 직접 작성 소스 31개 파일 상단에 `@file` 헤더(역할/의존성/데이터 흐름/Java 대응/학습 문법) 추가 ② `docs/` 에 PROJECT_ARCHITECTURE, TYPESCRIPT_GUIDE, JAVA_COMPARISON, FEATURE_GUIDE, INTERVIEW_QA, LEARNING_ROADMAP 작성 ③ 새 페이지 concepts/learning-comments-and-docs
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
- 새 파일: `src/app/api/v1/city-image/route.ts`. 바뀐 파일: `Explore.tsx`, `App.tsx`, `places.ts`(`searchPopular`), `photos.ts`(`useCityPhoto`), `styles.css`, docs(FEATURE_GUIDE/PROJECT_ARCHITECTURE).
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

## [2026-11-27] feat | Google API 호출 최적화·원자 사용량 보호
- 중앙 계층: `src/usageLimits.ts`(70/90/100 판정·태평양 날짜), `src/googleUsage.ts`(예약/차단/로컬 폴백/스냅샷), `src/lib/requestCache.ts`(동시 요청 병합·60초 TTL), `src/places.ts`(모든 Google 호출을 `withGoogleUsage`로 감쌈, 검색 2자·캐시, GetPlace 직렬화·캐시).
- Supabase: `20261127130000_google_usage.sql`(4개 테이블 + `reserve_google_api_call`/`finish_google_api_event`, RLS), `20261127131000_google_usage_grants.sql`(authenticated 쓰기 권한 회수), `20261127132000_google_usage_api_minute.sql`(API별 분당 8인자 RPC), `20261127133000_google_usage_blocks.sql`(429 API 차단 공유 테이블·reserve 차단 검사). 로컬 DB 적용·타입 재생성.
- 화면: 홈 인기 장소를 자동 2회→사용자 버튼·명소→맛집 순차로 변경, 보관함은 화면/탭을 열 때만 조회, `#/usage` 개발자 모니터(API별/잔여/차단/오류/병합/최근).
- 문서: `docs/GOOGLE_MAPS_API_OPTIMIZATION.md`, README/.env.example. 새 위키 페이지 concepts/google-api-usage-guard.
- 검증: `npx tsc --noEmit` 0, `npm test` 33/33, `npm run build` 성공, `#/usage`가 `Supabase 원자 카운터`로 렌더, `#/explore` 진입 네트워크에 Google Maps/Places 요청 0. 로컬 RPC를 authenticated 역할·트랜잭션 롤백으로 호출해 일일 1번째 allowed·2번째 `api-daily`, API별 분당 1번째 allowed·2번째 `api-minute`, 직접 insert `permission denied`, 두 사용자 RLS select가 자기 행만 반환함을 확인. 공유 차단 행이 reserve를 `quota-block`으로 거부하고 finish quota가 차단을 저장하는 것도 롤백으로 확인.
- 실제 호출 관측: 검증 중 앱 활동으로 Nearby Search 성공 12 units, GetPlace `RESOURCE_EXHAUSTED` 1건, Maps JS 1건이 `google_api_events`/모니터에 기록되고 GetPlace 차단이 태평양 자정으로 표시됐다. 통제된 429 재현은 하지 않았다.
- 한계: 운영 Supabase에는 마이그레이션 미적용. 브라우저 개발자도구 직접 호출은 앱 카운터를 우회한다. 실제 청구서 기준 절감률은 주장하지 않는다.

## [2026-11-27] ingest | Google 장소 좌표 DB 캐시 (정책 준수 L2)
- Google Service Specific Terms 15.3 확인: Places API는 `lat/lng`만 최대 30일 캐시 가능, `place_id`는 기간 제한 없음. 이름·주소·평점·리뷰·검색 결과 전체 응답 DB 캐시는 구현하지 않았다.
- 추가: `google_place_coords` 테이블, `upsert_google_place_coords(jsonb)`/`prune_google_place_coords(int)` RPC, 30일 CHECK·만료 RLS·직접 쓰기 거부. `src/lib/placeCoord.ts`(순수 검증), `src/lib/placeCoordCache.ts`(L1 메모리 + 50개 batch read + 80ms write coalescing), `src/places.ts`·`src/Editor.tsx` 연동.
- 검증: `npx tsc --noEmit` 0, `npm test` 37/37, `npm run build` 성공, `npm run wiki:check`. 로컬 RPC 롤백으로 유효 1건만 저장·30일 이내·31일 CHECK 위반·만료 행 0건·직접 INSERT `permission denied` 확인. 실제 Google 호출은 추가하지 않았다.
- 추가 수정: 이전 버전이 GetPlace 429를 `pinlog.googleUsage.blockedUntil` 전역 키에 남겨 지도까지 막던 상태를, 같은 시각의 `pinlog.placeQuotaUntil`과 일치할 때 GetPlace 전용 키로 옮기는 `migrateLegacyGetPlaceBlock()` 추가. 여행 화면에서 지도가 정상 로드되고 GetPlace 상세만 차단되는 것을 확인.
- 한계: 좌표 캐시는 이름/평점을 대체하지 않아 GetPlace 호출을 직접 줄이지 않는다. 실제 캐시 hit/miss 비율과 운영 다중 기기 검증은 미확인.

## [2026-11-27] feat | 한도 소진 시 저장된 일정 표시
- GetPlace 한도 소진 뒤 저장된 일정 행이 `정보를 불러오지 못한 장소`/로딩 문구로 보이던 문제를 수정. `placeName()`은 alias → 실시간 이름 → `장소`/`숙소` 중립 라벨 순으로 항상 표시한다.
- `src/Editor.tsx`: 상세가 없어도 `google_place_coords` L2 좌표로 핀·직선거리·길찾기 링크를 만들고, 일정 행의 부제를 `저장된 장소`로 표시. 상단에는 저장 일정 유지 안내만 표시.
- `src/Sheet.tsx`, `src/Explore.tsx`, `src/Vault.tsx`: 장소·숙소·보관함 추가/수정 폼에 사용자 별칭 입력 추가. Google 이름을 자동 저장하지 않고 사용자가 입력한 alias만 DB에 남긴다.
- 검증: `npx tsc --noEmit` 0, `npm test` 37/37, 실제 여행 화면에서 저장 행이 `장소 / 저장된 장소`로 표시되고 지도가 로드되는 것을 확인. Google 호출은 추가하지 않았다.
- 한계: 기존 저장 항목에 alias가 없으면 중립 라벨로 보인다. Google 이름을 DB에 저장하는 방식은 약관상 사용하지 않았다.

## [2026-11-27] feat | 지도 검색 현재 영업중 배지·필터
- `src/places.ts`: 검색/상세 field mask에 `currentOpeningHours`와 `utcOffsetMinutes` 추가. JS Places SDK `OpeningHours`에 `openNow` getter가 없어 `src/logic.ts`의 `isOpenNow()`가 `periods`·UTC 오프셋으로 현지 시각 영업 여부를 계산. `PlaceInfo.openNow`는 런타임 캐시에만 둔다(DB/localStorage 저장 금지).
- `src/Sheet.tsx`, `src/Editor.tsx`: 주변 검색 결과에 `영업 중`/`영업 종료` 배지, `현재 영업중` 버튼, 목록·지도 결과 핀 동시 필터. 확인 불가 항목은 필터에서 제외하고 빈 결과에 수를 안내.
- `src/PlaceDetail.tsx`, `src/Explore.tsx`: 상세 카드·도시 결과에도 현재 영업 상태 표시.
- `src/logic.test.ts`: 같은 날/자정 넘김/영업시간 없음 3개 테스트 추가.
- 검증: `npx tsc --noEmit` 0, `npm test` **40/40**, `npm run build` 성공, `npm run wiki:check`. 실제 오사카 주변 음식점 26곳 조회에서 `영업 중` 1곳·`영업 종료` 다수·미확인 일부를 확인했고, `현재 영업중` 클릭 후 목록과 지도 핀이 1곳으로 줄었다.
- 정책/비용: `currentOpeningHours`는 Google Place Data Fields 기준 Nearby Search·Place Details Enterprise SKU 트리거이며 Text Search도 Enterprise/Pro 범주다. 기존 검색이 이미 `rating` 등을 요청해 HTTP 호출은 늘지 않았다. 영업 상태는 Google 콘텐츠라 DB 캐시하지 않는다.

## [2026-11-27] feat | 이메일 비밀번호 찾기
- `src/app/login/page.tsx`: `비밀번호를 잊으셨나요?` → 이메일만 입력하는 `비밀번호 찾기` 모드. `auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/auth/reset-password' })` 로 메일을 보내고, 성공·속도 제한·이메일 오류를 한글 안내한다.
- `src/app/auth/reset-password/page.tsx`: 메일 링크의 PKCE `code`(또는 implicit hash)를 `@supabase/ssr` 브라우저 클라이언트가 교환하게 두고 `getUser()` 로 복구 세션을 확인한다. 새 비밀번호·확인 입력을 검증한 뒤 `updateUser({ password })`, `signOut()`, `/login?reset=1` 순서로 처리한다. 잘못·만료된 링크는 새 비밀번호 폼 대신 안내와 로그인 링크를 보여준다.
- `src/styles.css`: `.auth-forgot`, `.auth-links`. `README.md`, `docs/PROJECT_ARCHITECTURE.md`, `wiki/concepts/optimistic-sync.md`, `wiki/index.md` 갱신.
- 검증: `npx tsc --noEmit` 0, `npm run build` 성공(`/auth/reset-password` 정적 페이지), `npm run wiki:check`. 로컬 Supabase·Mailpit에서 테스트 계정으로 재설정 메일 요청 → 메일 링크 클릭 → 새 비밀번호 저장 → `/login?reset=1` 안내 → 새 비밀번호 로그인까지 실제 브라우저로 확인했다. Google API 호출·DB 스키마 변경은 없다.
- 배포 주의: Supabase Authentication > URL Configuration 의 Redirect URLs 에 `https://<도메인>/auth/reset-password` 를 추가해야 한다. PKCE verifier 쿠키 때문에 재설정 링크는 요청한 브라우저에서 열어야 한다.

## [2026-11-27] feat | 장소 스크롤 더 불러오기·한도 소진 후 이름 자동 복구
- `src/places.ts`: JS Places SDK 3.66 에는 검색 `pageToken` 이 없어 `searchMore()` 가 검색 영역을 3×3 칸으로 나누고 가운데를 뺀 8칸을 칸당 1회씩 조회한다. 텍스트는 결과 중심(`viewAround`)의 칸 사각형 `locationRestriction`, 주변은 칸 중심·반경 인기순 1회. 이미 본 place ID 제외, 60초 캐시, `essential: false`(90% 중지).
- `src/places.ts`: 실패한 place ID 를 `failedIds` 로 추적하고 `retryFailed()` 가 한도 차단 해제·탭 복귀·온라인 복구에 자동 재조회한다. "2곳 이상 동시 실패 = 일일 소진" 휴리스틱을 제거해 400·네트워크 오류 한 번으로 GetPlace 가 하루 종일 막히던 문제를 없앴다.
- `src/Editor.tsx`, `src/Sheet.tsx`, `src/styles.css`: 시트 스크롤이 바닥 240px 안이면 다음 칸을 요청한다(한 제스처 최대 2칸, 800ms 잠금). 목록과 지도 핀에 중복 없이 이어 붙이고 `더 불러오는 중/없음/실패` 안내를 표시. 일정 상단 안내에 `지금 다시 시도` 추가.
- 문서: `wiki/features/map-place-card-and-search.md`, `wiki/concepts/{google-places-policy,google-api-usage-guard,google-place-cache}.md`, `wiki/issues.md`, `wiki/index.md`, `docs/GOOGLE_MAPS_API_OPTIMIZATION.md`.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check`, `git diff --check`.
- 미확인: 실제 Google 응답으로 스크롤 추가 조회와 한도 만료 후 자동 복구를 재현하지 못했다(할당량 소진·통제된 429 재현 불가). 실제 소진 중에는 정책상 이름 대신 alias/중립 라벨이 유지된다.

## [2026-11-28] query | 무료 지도·장소 API 대안 검토
- 새 페이지: concepts/map-api-alternatives.md, index.md 갱신
- 결론: Google Places 데이터는 비 Google 지도에 표시 불가 → 지도만 교체 불가. 즉시 쓸 수 있는 건 이미 쓰는 Google Maps URLs·Haversine·DB 캐시, 보조 후보는 Hot Pepper, 전면 전환 후보는 MapLibre+OpenFreeMap+Geoapify
- 근거: 웹 검색(Google Places 정책, Geoapify pricing, MapTiler terms, Nominatim policy, OpenFreeMap, YOLP 공지). Hot Pepper 할당량·Geoapify 저장 조건은 공식 문서 미확인

## [2026-11-28] query | API 대안 재판정 (개인·비상업 용도)
- concepts/map-api-alternatives.md 에 "개인·비상업 용도일 때" 절 추가: MapTiler 무료 ✅, Nominatim ⚠️(제출형 검색이면 가능), Google 비 Google 지도 금지는 그대로
- 근거: 사용자 확인(본인 여행용 비영리 앱), MapTiler Cloud terms, Nominatim usage policy

## [2026-11-28] feat | 가게 이름(사용자 입력) 필수 저장
- Google Places 이름 자동 저장은 약관상 불가. 사용자가 직접 입력한 가게 이름만 `itinerary_items.alias`/`saved_places.alias`로 저장하도록 일정 추가·보관함 저장·일정 수정 폼을 필수화했다. 입력 필드에 Google 이름을 자동으로 채우지 않는다.
- `src/Sheet.tsx`: 장소 카드 일정 추가 폼, 보관함 이름 입력 폼, 일정 항목 수정 이름 필수, 보관함 저장에 alias 전달. `src/Explore.tsx`: 도시 결과 일정 추가·보관함 저장 이름 폼. `src/PlaceDetail.tsx`: 보관함 저장·일정 추가 공통 이름 입력. `src/Editor.tsx`: `addFromMap(id, alias)`, 보관함 저장에 alias. `src/styles.css`: `.pd-name`.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check`, `git diff --check`.
- 한계: 기존 alias 없는 행은 수정 전까지 중립 라벨. 브라우저에서 각 저장 경로 클릭은 미확인. DB 스키마 변경 없음.
- 갱신: features/map-place-card-and-search, features/place-detail-and-gallery, concepts/google-places-policy, issues, index

## [2026-11-28] query | 비공개 개인 앱에서 Google 장소명 저장 가능 여부
- concepts/google-places-policy.md 에 "개인·비공개·비상업 앱도 같은 약관" 절 추가
- 결론: 개인용 예외 없음. 자동 저장은 위반, 사용자 입력 alias 또는 결제 계정 연결 후 실시간 조회가 대안
- 근거: Google Places 정책(캐싱 제한, place_id 예외), Maps Service Terms 검색. 약관 조항 번호는 확인 못 함

## [2026-11-28] feat | Hot Pepper 실시간 맛집 탭
- 장소 탐색 시트에 `Hot Pepper` 탭을 추가했다. 지도 중심 주변을 키워드 없이 한 번 조회하고, 일본어 키워드로 다시 찾을 수 있다. 결과는 최대 20곳이며 이름·장르·예산·주소·소개·영업시간·사진·외부 링크만 보여준다.
- `src/app/api/v1/hotpepper/route.ts`: Supabase 로그인 확인, `HOTPEPPER_API_KEY` 서버 전용 사용, 좌표·범위 검증, 응답 정규화, 5분·최대 100개 메모리 캐시. Hot Pepper의 HTTP 200 오류 본문(`results.error`)을 502로 변환한다. DB 저장 없음.
- `src/hotpepper.ts`: 클라이언트 타입·조회, 일본 경계, 지도 반경→`range` 매핑. `src/HotPepperTab.tsx`: 탭 UI, 설정·오류·빈 결과 상태, 출처 표기. `src/Sheet.tsx`·`src/Editor.tsx` 연결, `src/styles.css`, `.env.example` 갱신.
- 정책: Hot Pepper 데이터는 라이브 조회 전용으로 일정·보관함·localStorage에 저장하지 않는다. 캐시는 5분(24시간 이내), `Powered by ホットペッパーグルメ Webサービス`와 사진 사용 시 `画像提供：ホットペッパー グルメ`를 표시한다. 평점·리뷰는 표시하지 않는다.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공(`/api/v1/hotpepper` 생성), `npm run wiki:check`, `git diff --check`.
- 한계: 실제 `HOTPEPPER_API_KEY`가 없어 실데이터 응답·사진·키워드 결과를 확인하지 못했다. 로그인 세션으로 브라우저 탭을 클릭해 확인하지 않았고, 미로그인 API 요청이 proxy에서 `/login`으로 307 리다이렉트되는 것만 확인했다.
- 갱신: features/hotpepper-live, index, issues, README, .env.example

## [2026-11-28] fix | 영업중 필터의 짧은 목록 자동 더 불러오기
- 증상: `현재 영업중` 필터로 2곳만 남으면 시트 목록이 화면보다 짧아 `.sheet-body`의 scroll 이벤트가 발생하지 않았다. `more`가 `idle`에 머물러 "스크롤하면 장소를 더 불러와요" 안내만 보이고 다음 칸을 요청하지 않았다.
- 수정: `src/Sheet.tsx` `PlaceTab`이 목록 끝 sentinel을 결과 0개일 때도 렌더링하고, sentinel이 `.sheet-body` 안(아래 40px 포함)에 있거나 영업중 필터 결과가 4곳 미만이면 `loadMoreRef.current()`로 다음 칸을 자동 요청한다. `peek` 상태에서는 쉬고, 최신 `onLoadMore`는 ref로 유지한다. `more=error`에는 `다시 시도` 버튼을 추가했다.
- 기존 스크롤 경로(바닥 240px 전)와 `src/Editor.tsx`의 `moreBusy`·`MORE_PAGES`(최대 8칸) 제한은 유지한다. Google API 추가 호출은 자동 요청한 칸만큼이며, 기존 `withGoogleUsage` 보호를 그대로 탄다.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check`, `git diff --check`.
- 한계: 로그인 세션으로 브라우저에서 `현재 영업중` 필터 후 스크롤 없이 결과가 자동으로 늘어나는지 확인하지 못했다.
- 갱신: features/map-place-card-and-search, index, issues

## [2026-11-28] fix | 영업중 자동 더 불러오기 실브라우저 검증·과호출 제한
- 실브라우저(로그인 세션, 실제 Google 응답)에서 `현재 영업중` 자동 더 불러오기를 확인했다. 우메다 음식점 26곳 중 필터 후 15곳으로 목록이 길어 자동 조회는 0회였고, 목록 끝 스크롤은 1칸 조회로 36곳·24곳까지 늘었다.
- `十皿 西天満` 검색 3곳(영업 중 2곳)에서 필터를 켜자 스크롤 없이 2칸을 자동 조회했고, 표시가 2곳 그대로라 멈춰 `더 찾기` 버튼을 보였다. 버튼으로 2칸을 더 조회한 뒤 "더 불러올 장소가 없어요."로 끝났다.
- `src/Sheet.tsx`: "영업중 결과 4곳 미만이면 무조건 조회" 규칙을 제거하고 sentinel 가시성만 쓴다. 자동 조회는 직전 자동 조회보다 표시 목록이 늘었을 때만 이어가고(`autoFrom`·`stalled`), 아니면 목록 끝 `더 찾기` 버튼으로 사용자가 요청한다. 새 검색·필터 변경 때 자동 조회를 다시 시도한다. `idle` 안내에 `더 찾기` 버튼을 넣고, 빈 결과 문구는 실제로 조회 중일 때만 "더 찾는 중…"을 보인다.
- 계기: 목록 끝을 화면 안에 고정한 실험에서 자동 조회가 `MORE_PAGES` 8칸까지 연달아 나가 사용자 조작 없이 검색 8회가 발생했다.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check`, `git diff --check`.
- 갱신: features/map-place-card-and-search, issues

## [2026-11-28] fix | 지도 카메라 상태 유지·장소 이미지 영역 숨김
- 증상: 카테고리 칩(음식점·카페…)을 누르면 지도가 도시 전체로 초기화됐다.
- 원인: `src/Editor.tsx` `fitKey` 에 시트 열림 여부(`:sheet`)가 들어 있었다. 카테고리 선택이 결과 시트를 열면서 `fitKey` 가 바뀌고, `GoogleMap` 의 `useEffect(fit(pins), [ready, fitKey, pins.length])` 가 일정 핀 전체에 `fitBounds`/`setCenter`/`setZoom` 을 걸어 도시 전체로 축소됐다. 핀이 없으면 `fit` 이 일찍 반환해 증상이 드러나지 않는다.
- 수정: `fitKey={trip.id + ':' + tab}`. 카메라는 일정 탭/핀 변경(`fit`)과 명시적 이동(`focus`: 텍스트 검색 결과·내 위치·보관함 선택)에서만 움직인다. 카테고리 검색은 현재 지도 영역(`view.current`)을 쓰고, 결과가 없어도 `focus` 를 설정하지 않는다.
- 최적화: `GoogleMap` 에 `memo`, 부모 콜백에 `useCallback` 을 적용해 검색어 입력·시트 토글로 지도 컴포넌트가 다시 렌더되지 않게 했다. 같은 카테고리 재탭은 시트만 열고 재조회하지 않고, 연속 변경은 250ms 디바운스로 마지막 것만 조회한다. 이전 응답은 기존 `req.current` 가 버린다. 지도 이동·확대 자체는 API 호출이 없어 이동 디바운스는 두지 않았다.
- 이미지: `src/PlaceDetail.tsx` 는 사진이 없거나 모두 로딩 실패하면 갤러리 영역을 렌더하지 않는다. `<img onError>` 는 실패 URL 을 모듈 Set(`brokenPhotos`)에 기록해 재요청하지 않는다. 기본 이미지(`.pd-fallback`)와 CSS 를 삭제했다. `src/HotPepperTab.tsx` 도 사진 없음/실패 시 이미지 영역을 렌더하지 않는다.
- 검증: `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check`, `git diff --check`. 브라우저 모바일 390×844 에서 중심 34.7031/135.4952·줌 17 을 유지한 채 카테고리 변경, 카메라 호출(`fitBounds`/`setCenter`/`setZoom`/`panTo`) 0회, 새 `google.maps.Map` 0회, `fitKey` 가 시트 열림/닫힘 모두 `...:all` 임을 React fiber 로 확인. 임시 하네스로 사진 3장 → 1장 실패 시 2장 유지, 모두 실패 시 갤러리·출처 제거와 카드 상단 정렬을 확인한 뒤 하네스(`src/app/dev-photo`)는 삭제.
- 한계: 검증 중 Google 검색 일일 한도를 소진해(태평양시 자정 해제) 카테고리 검색 결과·핀 갱신은 당일 확인하지 못했다. 좌표 핀이 있는 여행에서의 튐 재현도 이 여행에 핀이 없어 직접 하지 못했고, 키 문자열로 원인을 확인했다.
- 갱신: features/map-place-card-and-search, features/place-detail-and-gallery, index, issues, docs/GOOGLE_MAPS_API_OPTIMIZATION, docs/PROJECT_ARCHITECTURE

## [2026-11-28] ingest | 성능·비용 성과 지표 측정·문서화
- 새 페이지 concepts/performance-and-cost-metrics: 13개 지표 비교 표 + 개선 사례 10건(문제/원인/해결/전후 수치/개선율/측정 근거/성과/한계) + 무료 할당량 수용 세션 계산 + 미측정 목록 + 핵심 성과·설명 요약 + 재측정 절차.
- 측정(오프라인, 새 Google 호출 0): 기준 `c731aa9` vs 작업 트리를 각각 프로덕션 빌드(같은 node_modules, Next 16.4.6 Turbopack). 번들 gzip 291,945 B → 306,076 B(+4.8%), 원본 1,010,848 → 1,060,498 B(+4.9%, 14→15개 파일). 시트 토글 6회에서 `MapCanvas` 렌더 12 → 0(개발 모드 StrictMode, 임시 카운터 후 제거). 브라우저에서 카메라 호출 0회·`fitKey` 불변. 단위 테스트 40/40(duration 117.5ms).
- 계산(코드 경로): GetPlace 20 → 10(일정 10+보관함 10), 같은 카테고리 재탭 2 → 0, 5연타 10 → 2, 홈 진입 2 → 0, 동일 검색 5 → 1, 깨진 사진 15 → 3. 가정(콜드 캐시·장소 수)은 페이지에 명시.
- 새 스크립트 `scripts/bench.mjs` + `npm run bench:perf`: 번들 크기와 성능 불변식 8개 검사(실패 시 exit 1), 네트워크/Google 호출 없음.
- 갱신: concepts/performance-and-cost-metrics, index, issues, package.json
- 한계: API 응답 시간·Lighthouse/LCP·DB 실행 시간·캐시 적중률·동시성·금액 기준 비용은 미측정(이유는 페이지 §6). 운영 Supabase 마이그레이션은 여전히 미적용.

## [2026-11-28] ingest | 폴더블·대화면 적응형 레이아웃
- 편집 화면을 600/840/1200 기준으로 다시 짰다. <600 은 기존 모바일(하단 내비·바텀시트·지도 위 목록) 그대로, 600+ 는 56/68/72px 레일 + 목록 32–34% + 지도, 1440 은 레일을 포함한 2단으로 유지.
- 장소 탐색 시트를 넓은 화면에서 목록 자리의 사이드 패널로 바꿨다. 모바일 `.sheet` DOM 을 재사용하고 `with-sheet` 에서 목록 열을 0px 로 만든다. 1440 은 시트+지도 2열(지도 936px).
- `mapOnly` 상태와 `.map-expand` 로 목록을 접고 지도를 492→772px(840)로 확장한다. 내비게이션은 기존 `.bnav` DOM 을 레일로 재사용하고, 840+ 에서 여행 도구 진입을 열었다(이전에는 경로 없음).
- 힌지는 `horizontal-viewport-segments: 2` / `vertical-viewport-segments: 2` 에서만 배치를 바꾼다. 세로 폴드 800×800: rail 0–56, 목록 56–400, 지도 400–800. 가로 폴드: 헤더·탭·목록 215–400, 지도 400–800. 미지원 브라우저는 일반 미디어 쿼리로 폴백.
- 지도 컨테이너 크기는 `ResizeObserver` + rAF 로 합쳐 `resize` 만 호출한다. 지도 객체·중심·줌·핀을 유지하고 API 를 다시 부르지 않는다. 목록 카드가 좁은 열에서 세로로 쪼개지던 문제는 `.e-list` container query(≤360px)로 동작 버튼을 아래 줄로 내렸다.
- 검증(측정): 700×850→840×720 전환에서 시트 280·지도 492, 입력 `라멘`, 스크롤 240→240, 지도 객체 동일, 카메라 34.66842/135.50322 zoom 15, Google 호출 0, React 영역 DOM 변경 0, CLS 0. 지도 확장 시 492→772, 스크롤 240 복원, 카메라 동일. 9개 뷰포트 전후 스크린샷·치수는 `wiki/artifacts/adaptive/metrics.json` 에 있다.
- 산출물: `wiki/artifacts/adaptive/`의 측정 JSON·미리보기·갤러리. Google Places 일일 한도 소진으로 검색 결과·핀 갱신은 빈 상태로만 확인했다.
- 한계: 실제 Galaxy Z Fold 기기 없음. 힌지는 CDP `Emulation.setDisplayFeaturesOverride` 로 주입했고 Playwright 기본 스크린샷이 오버레이를 반영하지 않아 `Page.captureScreenshot` 으로 다시 찍었다. 물리 힌지 두께·자세 전환·실제 Chrome Android env, 레이아웃 전환 ms, React 커밋 횟수, 칩 38px의 48px 터치 목표는 미검증/미달이다.
- 갱신: index, issues, performance-and-cost-metrics(4.11), docs/PROJECT_ARCHITECTURE §11, docs/FEATURE_GUIDE §11. 새 페이지: concepts/adaptive-foldable-layout.

## [2026-11-28] test | 최종 CSS 기준 힌지·상태 보존 재측정
- 일차 탭 줄바꿈·간격을 최종 반영한 뒤 측정 스크립트 를 다시 실행했다. 세로 폴드 800×800 는 rail 0–56, 목록 56–400, 지도 400–800 그대로였고, 가로 폴드의 목록 상단이 215 → **211px**, 목록 높이가 189px 로 바뀌었다(탭이 한 줄 줄어 4px 감소). 지도는 400–800 로 힌지에 걸치지 않는다.
- 700×850 → 840×720 전환은 시트 280·지도 492, 입력 `라멘`, 스크롤 240→240, 지도 객체·카메라 동일, Google 호출 0, React 영역 DOM 변경 0, CLS 0 으로 이전 측정과 같았다.
- `wiki/artifacts/adaptive/check.json`과 state 미리보기을 최종 CSS 기준으로 갱신하고, 위키의 215 표기를 211 로 고쳤다.

## [2026-11-28] feat | 스마트 일정 최적화(동선 최적화)
- `src/optimizer.ts`에 UI·DB·API와 분리된 순수 최적화 엔진을 추가했다. 좌표가 있는 자유 장소 8곳 이하는 모든 순열(exact), 9곳 이상은 원래 순서·Nearest Neighbor·권장 시간 정렬의 초기해 + 2-opt·relocate·swap + 결정론적 SA(seed 20261128)로 계산한다. 평가 예산은 80,000/15,000/6,000회.
- 비용은 Hard(예약 지연·확인된 정규 영업시간 위반·종료 초과, 각 10,000 패널티)와 Soft(거리·이동시간·권장 시간대/대기·식사 흐름·지역/왕복·휴식)의 가중합이다. 모드 프리셋 4개와 6개 가중치 세부 조절 UI를 제공한다.
- 카테고리 프로필(아침/점심·저녁/카페/관광/야경/쇼핑/술집/숙소), 음식 연속·식사 간격·지역 전환·300분 휴식 규칙을 넣었다. 일반 음식점은 점심/저녁만, 아침 키워드가 있을 때만 오전 창을 준다.
- 거리는 Haversine 직선거리 × 이동수단 우회계수·속도·대기로 추정한다. 도보/지하철/버스/혼합, 15km 이상 광역 보정, 1.2km 혼합 임계값. 실제 경로 API 호출은 0회이고 `estimated: true`로 표시한다.
- UI: 일차 헤더 `동선 최적화` → `src/OptimizeDialog.tsx`. 시작/종료·이동수단·숙소 출발·복귀·장소별 고정/방문/체류·전후 메트릭·예상 시간표·경고·적용/취소. 순서가 그대로여도 시간표를 표시하고, 적용 후 한 번 되돌리기. 다른 수동 편집은 되돌리기 스냅샷을 폐기한다.
- `src/Sheet.tsx`에 방문 시간·체류 시간 입력을 복원했고, `src/places.ts`에 `regularOpeningHours` → `openingPeriods`와 새 호출 없는 `detailOf`를 추가했다. `src/Editor.tsx`는 상세 캐시·L2 좌표·숙소 좌표를 전달한다.
- 벤치마크 `scripts/bench-optimizer.mjs` / `npm run bench:optimizer`: 5곳 141→96km(32.3%), 10곳 283→101km(64.4%), 20곳 565→107km(81.1%), 50곳 1,404→117km(91.7%), 100곳 2,821→147km(94.8%). 단순 거리순 대비 추가 22~33%, 실행 2/9/12/61/72ms, 행렬 캐시 95.9~99.7%, API 0회. 10곳 이상은 09:00~21:00 용량 초과로 종료 초과 Hard=1을 경고한다.
- 실제 브라우저(로그인 세션, `http://127.0.0.1:3010`): 오사카성 추가 후 4곳 계산, 적용·되돌리기, 12:00 고정, 최단 거리 모드, 390px 모달을 확인했다. 좌표 없는 `저장된 장소`는 원래 슬롯에 남았다.
- 검증: `npx tsc --noEmit` 0, `npm test` 50/50, `npm run bench:optimizer` 성공, `npm run build` 성공(11개 정적 페이지), `git diff --check`.
- 한계: 실제 경로 provider 없음, 영업시간은 상세 캐시가 있는 장소만, 라스트오더/대기 시간 없음, 숙소 체크인·아웃 시각 없음, Hard는 큰 패널티이지 엄밀한 feasibility solver가 아님, 실제 폴더블 힌지 미검증.
- 갱신: concepts/itinerary-optimization(새 페이지), index, overview, issues, docs/PROJECT_ARCHITECTURE §12, docs/FEATURE_GUIDE §12.

## [2026-11-28] benchmark | 일정 최적화 현실 조건 재측정
- `benchmarks/bench-realistic.mjs`로 하루 4·6·8곳, 오사카 시내 3개 상권, 시드 100개를 측정했다. 기존 단순 거리순 대비 거리 절감 중앙값은 1.6%·3.7%·5.1%(최단 거리), 0.0%·0.8%·0.8%(추천)였다.
- 권장 시간대 이탈 중앙값은 8곳 389→85분, 6곳 329→123분으로 줄었고, 8곳 종료 초과는 100개 중 17→4건이었다.
- 입력 순서 대비 32~95% 절감, 단순 거리순 대비 22~33% 추가 절감, 캐시 적중률은 기준 입력이 비현실적이거나 구현 세부라 성과로 쓰지 않는다. 권장 시간대는 코드 기본값이므로 실제 만족도 향상으로 주장하지 않는다.
- 재측정: `npm test` 50/50, `npm run test:rls` 13/13, `npx tsc --noEmit` 0.

## [2026-11-28] ingest | 폴더블·대화면 적응형 레이아웃 (600/840/1200)
- **조사**: Android Adaptive Apps·Foldables, Material 3, MDN Viewport Segments, Chrome Viewport Segments 글을 우선 읽고, Google Maps·Triple·Airbnb의 공개 대화면 사례를 비교했다. 공통 패턴은 “목록/검색 = 왼쪽, 지도 = 오른쪽, 좁은 화면에서는 같은 콘텐츠를 시트로”였다. Triple의 공식 대화면 스펙은 찾지 못해 공개 화면 기반으로만 참고했다. 조사·결정·제약은 `wiki/concepts/adaptive-foldable-layout.md` 에 정리했다.
- **브레이크포인트**: 기존 600/840/1200을 유지하되 콘텐츠 높이와 실제 폭으로 보정했다. 600–839는 56px 레일 + 목록 220–276px(레일 제외 36.7–40.4%) / 지도 324–451px(59.6–63.3%), 840–1199는 목록 33.5%(281–343px) / 지도 491–613px, ≥1200은 목록 최대 480px를 둔다. 600에서 하단 내비를 유지하면 지도 하단의 Google attribution을 가리므로 레일로 바꿨고, 600–1199에서 잘리던 바로가기는 레일의 여행 도구로 합쳤다.
- **구현**: `src/SearchControls.tsx`(공용 검색 폼·카테고리 칩/셀렉트), `src/Editor.tsx`(`show-pane-search`, Sheet에 `q`/`cat` 전달), `src/Sheet.tsx`(왼쪽 검색·카테고리·결과, 600–999용 select·2×2 탭·3등분 결과 탭), `src/Vault.tsx`(≥840 필터·목록/지도 2단), `src/styles.css`(그리드·레일·48px 주요 터치·칩 줄바꿈·보관함 2단·`dvh`/safe-area). 지도는 기존 `GoogleMap` 의 `ResizeObserver`·`fitKey`·memo를 그대로 재사용했고 새 라이브러리는 추가하지 않았다.
- **상태 보존**: 390→700 재펼침에서 시트 열림·검색어 `라멘`·카테고리 `restaurant`·목록 스크롤 240·지도 중심 34.66865/135.50310 zoom 15가 유지됐다. 700→840 전환과 지도 확장(492→772)도 지도 객체·카메라 동일, Google API 호출 0, React 커밋 0, DOM 변경 0, CLS 0. 레이아웃 전환은 2회 측정 34.6–40.4ms(Playwright 왕복 포함 상한)였다.
- **검증**: 9개 viewport(320×720, 360×800, 390×844, 600×800, 700×850, 768×1024, 840×720, 1024×768, 1440×900)에서 문서 overflow 0, 전후 캡처·metrics 저장. 600/700/768/840/1024/1440 탐색, 보관함 840/390, 390→700 재펼침, 힌지 가로/세로를 Playwright로 확인했다. 힌지는 실제 기기가 아니라 CDP `Emulation.setDisplayFeaturesOverride` 주입이다.
- **한계**: 실제 Galaxy Z Fold 없음. 마지막 재검증 중 Google Maps JavaScript 2D Demo Key 일일 할당량이 소진되어 지도가 부분 타일 후 오류 상태가 됐다(600×800 정상 지도 캡처는 소진 전). Google Places 한도도 소진 상태라 실제 검색·장소 추가 흐름은 빈 결과/오류 상태로만 확인했다.
- **갱신 문서**: `wiki/artifacts/adaptive/index.html`(새 after·explore·vault·재펼침·힌지 갤러리와 실제 491/613/888 지도 폭), `wiki/concepts/adaptive-foldable-layout.md`, `wiki/features/vault-map.md`, `wiki/features/map-place-card-and-search.md`, `wiki/overview.md`, `wiki/index.md`, `docs/PROJECT_ARCHITECTURE.md`, `docs/FEATURE_GUIDE.md`.

## [2026-11-28] ingest | 적응형 레이아웃 산출물 Wiki 보관
- 적응형 갤러리를 Wiki에서 열 수 있는 사본 `wiki/artifacts/adaptive/index.html`으로 저장했다. 전후 9개 viewport 전체(원본 갤러리는 6쌍)를 표시하도록 확장했고, 탐색·보관함·상태 전환·힌지 캡처도 포함한다.
- 560px 미리보기 32장을 `wiki/artifacts/adaptive/thumbs/`에 저장했다. 전체 해상도 PNG 약 31MB는 저장소에 넣지 않고 로컬에서 관리한다. 측정 원본 `metrics.json`·`check.json`도 함께 보관했다.
- 새 페이지 `wiki/sources/adaptive-gallery-snapshot.md`에 보관 위치·구성·핵심 수치·보존 범위·한계를 정리했다. `wiki/index.md` 소스 목록과 `wiki/concepts/adaptive-foldable-layout.md` 관련 페이지에서 링크한다.
- 검증: file:// 로 Wiki 갤러리를 열어 미리보기 32장 로드·페이지 오류 0, 갤러리 이미지 링크 대상 존재, `npm run wiki:check`, `git diff --check`.
- 근거: `wiki/artifacts/adaptive/index.html`, `wiki/artifacts/adaptive/metrics.json`, `wiki/artifacts/adaptive/check.json`.

## [2026-11-28] refactor | 동선 최적화 전면 재작성 — 순수 재배치·정확/휴리스틱 검증
- 기존 엔진은 거리·시간·권장 시간대·식사·지역·휴식·Hard(예약/영업시간/종료 초과)·체류를 한 점수에 섞어, 4곳 샘플에서 `recommended/distance/time`이 같은 순서를 냈다. 이번에는 체류·대기·식사·휴식·하루 시작/종료·영업시간·체크인/아웃을 비용에서 제거하고, 사용자가 넣은 장소의 **순서만** 바꾸는 엔진으로 교체했다.
- `src/optimizer.ts`: 3모드(`distance`=총 거리, `time`=총 시간, `recommended`=0.7×시간+0.3×(거리/250)), 고정 슬롯, 시작/도착 경계(open/roundTrip), 방향성 `TravelLeg`, 누락(null) 미대체. 고정 없음 2~8곳 전수·9~14곳 Held-Karp, 고정 포함 2~10곳 전수, 그 외 NN+2-opt/relocate/swap+SA. 카테고리는 음식점/술집 연속의 동점 패널티로만 사용.
- `src/optimizerFixtures.ts`: 오사카·교토·나라 실제 장소 44개, 4/5/10/20/30/50/100곳, 9개 시나리오(무작위·이미 최적·왕복·다지역·밀집·혼합·출발/도착 고정·비대칭/시간 긴 경로·누락), seed 20261128(+무작위 0/1/2), 고정 행렬.
- `src/optimizer.test.ts`: 18개 테스트. 독립 9! 전수 탐색과 Held-Karp 일치, 거리/시간 비악화, 모드별 다른 목적, 카테고리 동점, 고정, 순환/비순환, 누락, 비대칭, 메모/좌표 없음, 50·100곳, seed 재현.
- UI `OptimizeDialog.tsx`는 3모드·이동수단·숙소 출발/복귀·고정만 남기고, 체류/방문 시간/가중치/시작·종료 입력을 제거했다. `Editor.tsx`의 영업시간 `opening` prop도 제거. 결과에는 알고리즘·평가 수·추정/제공 구간·누락 경고를 표시한다.
- 벤치마크 `scripts/bench-optimizer.mjs` / `npm run bench:optimizer`: 163케이스(정상 입력 요약은 누락 제외), 신규 5회·기존 3회. 정확 엔진 54행 도달률 100%·평균 Gap 0%, n=10 휴리스틱 강제 9행 도달률 88.9%·평균 Gap 0.03%. 거리 모드 입력 대비 17.3/33.7/57.1/72.1/76.6/79.8/83.9%, 시간 모드 18.0/30.6/49.5/61.7/65.9/70.5/76.5%(4/5/10/20/30/50/100곳). 100곳 P95 약 41ms. 누락 케이스는 변경 없음·0 대체 금지, 중복 0.
- 산출물: `benchmarks/optimizer/bench.json`, `bench.csv`, `bench.html`(표+SVG). 비교 참고: 기존 4곳 엔진은 recommended/distance/time 모두 81,858m·182.7분, 신규는 81,846m·182.7분. 4곳은 순열 24개라 입력이 이미 최적에 가까우면 개선 폭이 작을 수 있음을 명시했다.
- 검증: `npx tsc --noEmit` 0, `npm test` 58/58, `npm run build`, `npm run bench:optimizer`, `npm run wiki:check`, `git diff --check`.
- 한계: 실제 Google Routes/Distance Matrix 호출 없음(고정 행렬로 인덱스·방향·누락 검증), n>10은 정확해 보장 없음, 실제 브라우저 3모드 클릭·적용은 이번 러너 재시작 이후 미확인, UI는 숙소 경계만 제공.
- 갱신: `wiki/concepts/itinerary-optimization.md`, `wiki/index.md`, `wiki/overview.md`, `wiki/issues.md`, `docs/PROJECT_ARCHITECTURE.md` §12, `docs/FEATURE_GUIDE.md` §12.

## [2026-11-28] ingest | Ponytail 공식 규칙 v5.3.3 vendoring
- `docs/ponytail/upstream/`에 공식 `AGENTS.md`, `LICENSE`, `README.md`, `INSTALL.md`, 6개 스킬 원문을 보관했다.
- 기존 프로젝트 규칙 파일은 덮어쓰지 않고 참조 섹션 통합 방향을 유지했다.

## [2026-11-28] ingest | 프로젝트 문서·최적화 벤치마크·위키 갱신
- 프로젝트 아키텍처/기능 가이드, 최적화 벤치마크, 위키 artifact/source 페이지를 갱신·보관했다.
- 커밋 시점 기준 `npm run check` 58/58 통과.

## [2026-11-28] refactor | Ponytail Full 적용 — 할당량·필터·상태 매핑 중복 제거
- Ponytail v5.3.3(`96608e07`, MIT) 원문을 유지한 채 `AGENTS.md`·`CLAUDE.md`·`FREEBUFF.md`에 Full 모드 참조를 통합하고 `docs/ponytail/UPSTREAM.md`에 버전·설치·업데이트 절차를 기록했다. 새 페이지 `wiki/concepts/ponytail-development-rules.md`에 진단·Before/After·측정·한계를 정리했다.
- `usageLimits.ts`에 `isQuotaLike`·`quotaBlockUntil`을 추가해 `places.ts`·`googleUsage.ts`의 429/할당량 판정과 태평양 자정 계산 중복을 제거했다. `places.ts`의 음식 카테고리 필터 3벌을 `fitsFoodCat` 하나로, `HotPepperTab`의 성공/오류 상태 매핑 2벌을 `toState`/`toError`로 합쳤다. `Editor.Query`는 `MoreQuery` 별칭으로 바꿨다.
- 참조 0인 `vaultPlace`, `detailOf`, `clearRequestCache`, `SEARCH_DEBOUNCE_MS`, `optimizerMeta`, `PlaceName`, `koNameOf`, `EXPLORE_CATS`를 제거하고 내부 전용 4개 심볼의 export를 정리했다. `MapView.tsx`, `optimizer.legacy.ts`, `database.types.ts`는 의도적으로 유지했다.
- 측정: 전체 12,658→12,599줄, 실행 코드 11,303→11,230줄, 함수 493→486, 평균 CCN 3.0 유지, 테스트 58→60, `.next` 288,112→281,652KB(캐시 영향), 빌드 1.67→2.10초(단일 실행). 최적화 163케이스 품질은 정확 54행 100%·Gap 0%, n=10 휴리스틱 88.9%·0.03%로 동일하며 성능·번들 개선은 주장하지 않는다.
- 검증: `npm run check`(tsc+60/60), `npm run build`, `npm run bench:optimizer`, `npm run wiki:check`. ESLint는 TS 7.0에 컴파일러 API가 없어 `eslint-config-next`가 시작 실패해 도입하지 않았다(의존성·설정 제거). 실제 Google/Hot Pepper 호출과 브라우저 수동 클릭은 미검증.
- 근거: `src/usageLimits.ts`, `src/places.ts`, `src/googleUsage.ts`, `src/HotPepperTab.tsx`, `src/Editor.tsx`, `src/usage.test.ts`, `docs/ponytail/UPSTREAM.md`.

## [2026-11-28] ingest | 개발 에이전트 작업 절차 통합
- `AGENTS.md`에 적용 범위·충돌 우선순위, Phase 1~5, 도구·서브에이전트 원칙, 코드 품질, 성능·비용, 완료 기준과 최종 응답 6항목을 추가했다. Ponytail v5.3.3 Full과 Wiki 규칙은 유지했다.
- `CLAUDE.md`·`FREEBUFF.md`는 같은 절차를 요약 참조하고, `README.md` 개발 규칙에 Phase 1~5와 최종 응답 원칙을 안내한다. 절차의 canonical은 `AGENTS.md`다.
- Lint는 2026-11-28 기준 `package.json`에 script가 없고 ESLint는 TypeScript 7.0 호환 문제로 실행할 수 없음을 `AGENTS.md`와 위키에 명시했다. 실행하지 않은 검사를 통과로 보고하지 않는 규칙을 추가했다.
- 갱신: `wiki/concepts/development-workflow.md`(신규), `wiki/index.md`, `wiki/overview.md`, `wiki/concepts/ponytail-development-rules.md`, `wiki/issues.md`.
- 검증: `npm run check`(tsc + 60/60), `npm run build`, `npm run wiki:check`, `git diff --check`. E2E는 실행하지 않았다.
- 근거: `AGENTS.md`, `CLAUDE.md`, `FREEBUFF.md`, `README.md`, `package.json`.

## [2026-11-28] feat | 음식점 세부 종류 한국어 라벨
- **변경**: 검색 카드·도시 탐색 카드·지도 상세·보관함·일정 항목에 `cuisineLabel` 을 표시한다. `logic.ts` 의 정적 매핑이 Google `primaryType`/`types` 를 우선 해석하고, 공식 목록에 없는 세부 타입 패턴(`okonomiyaki_restaurant` 등)과 상호명의 명시적 음식 단어만 보조로 쓴다. `japanese_restaurant`/`restaurant` 같은 포괄 타입은 숨긴다. `places.ts` `toInfo()` 가 검색 응답에서 라벨을 계산하고, `Sheet.tsx`·`Explore.tsx`·`Vault.tsx`·`PlaceDetail.tsx`·`styles.css` 가 같은 필드를 쓴다.
- **API 비용**: `FIELDS` 에 이미 있는 `primaryType`·`types` 만 사용해 HTTP 호출 0회. 추가 필드·번역 API·DB 저장 없음. `cuisineLabel` 은 런타임 `PlaceInfo` 에만 두고 localStorage/Supabase 에 저장하지 않는다. 기존 저장 장소는 열 때 `ensure()`/`useDetail()` 로 점진 보완하며 일괄 조회하지 않는다. 20만 회 분류 139.9ms(0.70µs/회, 단일 측정).
- **데이터 조사**: Google 공식 일본 음식 타입은 `japanese_restaurant`, `japanese_izakaya_restaurant`, `japanese_curry_restaurant`, `ramen_restaurant`, `sushi_restaurant`, `tonkatsu_restaurant`, `yakiniku_restaurant`, `yakitori_restaurant`, `noodle_shop`, `hot_pot_restaurant` 등으로 제한적이다. OSM `cuisine` 은 커버리지·ODbL·공용 Overpass 약관 문제, Hot Pepper 는 키·24시간 캐시·재배포 제한, Tabelog 는 API/약관상 부적합해 이번에 도입하지 않았다. 이름 기반은 보조 수단으로만 썼다.
- **검증**: `npm run check`(tsc 0, 61/61), `npm run build`, `git diff --check`. 대표 fixture: 一蘭→라멘, 焼肉ライク→야키니쿠, 鳥貴族→야키토리·이자카야, 牛カツ京都勝牛→규카츠, 美津の/志津香/中谷堂→표시 안 함, 麺闘庵(noodle_shop)→국수. 실제 Google 응답·브라우저 클릭은 미확인.
- **갱신**: `wiki/features/cuisine-icons-and-photos.md`, `wiki/features/map-place-card-and-search.md`, `wiki/features/place-detail-and-gallery.md`, `wiki/features/hotpepper-live.md`, `wiki/concepts/google-places-policy.md`, `wiki/index.md`, `wiki/issues.md`, `docs/FEATURE_GUIDE.md`, `docs/GOOGLE_MAPS_API_OPTIMIZATION.md`.
- **한계**: 메뉴 수준(돈코츠·오코노미야키)은 API 타입에 없으면 숨긴다. 음식 종류 필터·Hot Pepper 장르 한국어화·영구 분류 캐시는 구현하지 않았다.
- 근거: `src/logic.ts`, `src/places.ts`, `src/Sheet.tsx`, `src/Explore.tsx`, `src/Vault.tsx`, `src/PlaceDetail.tsx`, `src/styles.css`, `src/logic.test.ts`.

## [2026-11-28] feat | 사올 것 가격·면세·매장별 쇼핑 예산
- **변경**: `ShopItem` 에 가격(1엔 정수)·세금 포함/제외·세율(10/8/직접)·면세 가능/제외/미확인·통합 면세 카운터·매장·구매일·메모·환급 수수료를 추가했다. `shopAmount`·`shopGroups`·`shopSummary` 가 세전가·세액·실수령 환급·부족액·완료/예정 금액을 원본에서 계산한다. 같은 매장·같은 날짜의 세전 ¥5,000 이상만 `met`, 다른 매장·날짜는 합산하지 않으며 매장/날짜가 없으면 `unknown` 으로 둔다.
- **공식 기준**: 2026-11-01 구매분부터 세금 포함 결제 → 출국 시 세관 확인 → 소비세 환급. 동일 매장·동일 날짜 세전 ¥5,000, 금·백금 지금/화폐·비과세 물품 제외, 소모품 특수 포장 폐지(일본 내 사용분 환급 불가). 세금 포함가 역산은 `100/(100+세율)`, 1엔 미만 절사. 일반/소모품 구분·50만 엔 상한의 폐지 여부는 **미확인**. 출처: 관광청·일본 세관·국세청 No.6371.
- **DB**: `20261128130000_shopping_taxfree.sql` 로 `price_yen`(integer), `price_mode`, `tax_rate`, `tax_free`, `tax_free_counter`, `store`, `purchased_on`, `memo`, `refund_fee_pct` 와 CHECK 를 추가하고 `save_trip` 을 `create or replace` 로 재정의했다. 기존 행은 NULL 로 호환되며 파생 금액은 저장하지 않는다. `stays.day_indexes` 저장도 유지한다. RLS 변경 없음.
- **UI**: `Sheet.tsx` Shopping 에 예산 요약 6종, 추가/수정 공용 폼, 수량 −/+, 매장·카운터/날짜 그룹 소계·부족액·배지, 완료/미구매 분리, 메모, 100엔당 원화 수동 환율(`localStorage`), 통합 카운터 접이식 입력을 넣었다. `styles.css` 는 auto-fit 요약 카드와 30×32px 수량·32px 수정 버튼으로 작은 화면 터치를 보완했다. 환율 API·추가 DB 조회는 없다.
- **수정 리뷰**: 수수료가 있을 때 상단·그룹이 세액을 환급액처럼 보여 주던 문제를 실수령액(`tax - fee`) 기준으로 고쳤다. 미확인 잠재 환급도 `pendingRefund` 로 수수료를 반영하고, 면세 미확인 묶음은 `예상 환급`/`환급 예상`으로 표시한다.
- **검증**: `npm run check`(tsc 0, 74/74), `npm run build`(Next.js 16.4.6, 11 pages), `npm run wiki:check`, `git diff --check`. `npm run test:rls` 는 로컬 Supabase/.env.local 준비가 없어 미실행. 브라우저 일정 편집 화면의 미리보기 탭이 응답하지 않아 실제 시트 렌더링·320px/폴더블 배치는 미확인. 추가 API 호출 0회, 추가 DB 조회 0회, 저장 RPC 1회.
- **갱신**: `wiki/features/shopping-list.md`, `wiki/concepts/japan-tax-free-calculation.md`(신규), `wiki/concepts/data-model-and-rls.md`, `wiki/index.md`, `wiki/issues.md`, `docs/database.md`.
- 근거: `src/logic.ts`, `src/Sheet.tsx`, `src/styles.css`, `src/logic.test.ts`, `src/lib/db.ts`, `src/lib/db.test.ts`, `tests/rls.test.ts`, `supabase/migrations/20261128130000_shopping_taxfree.sql`.

## [2026-11-28] ingest | 여행 홈과 편집 추천 콘텐츠(오사카·교토·나라)
- **변경**: 여행을 고르면 지도 대신 `TripHome` 이 열린다(`#/trip/<id>`, 지도는 `#/trip/<id>/plan|explore|tools`). 히어로·D-Day·도시 탭·카테고리·대표 음식·편집 추천·테마 코스·지역별 추천·Google 실시간 목록. 카드 탭 시에만 `resolveSpot()` 이 Text Search 1회로 place_id 를 연결해 Supabase `curated_place_ids` 에 캐시. 코스 일괄 추가 → 동선 최적화 연동. 하단 내비 5칸(저장 추가). 카탈로그에 나라 추가.
- **방식**: dev-team 4관점(PM·Arch·Dev·QA) 병렬 검토 → deep-research 하위 에이전트로 트리플 UI·데이터 약관 조사 → 구현 → 코드 리뷰 하위 에이전트(HIGH 1·MEDIUM 4 반영: key 화이트리스트·place_id 형식, 늦은 응답 무시, 네이티브 dialog, 캐시 후 재렌더, 오류 시 재시도).
- **측정**(로컬 dev, 1024px): 진입 Google 요청 48–63건 → 0건, LCP 중앙값 2,604ms → 572ms, Supabase 15/41 → 11건, 장소 등록 7단계(입력 2) → 4단계(입력 0), 코스 5곳 3단계.
- **검증**: `npm run check`(tsc + 74/74), `npm run build`, 브라우저(여행 선택·도시 전환·카테고리·저장 상태·일정 추가·지도에서 보기·코스 추가·동선 최적화·Esc 닫기·375/690/1024px), DB RPC 거부 케이스(unknown key, bad place id, 중복 기록 false). E2E·실기기 폴더블은 미실행. 검증으로 추가한 일정 5곳과 테스트 여행은 삭제해 원복.
- **갱신**: `wiki/features/trip-home.md`(신규), `wiki/concepts/recommendation-data-sources.md`(신규), `wiki/concepts/data-model-and-rls.md`, `wiki/features/explore-home.md`, `wiki/issues.md`, `wiki/index.md`.
- 근거: `src/TripHome.tsx`, `src/curation.ts`, `src/curation.test.ts`, `src/lib/curatedPlace.ts`, `supabase/migrations/20261128120000_curated_place_ids.sql`, `src/App.tsx`, `src/Editor.tsx`, `src/cities.ts`, `src/Explore.tsx`, `src/styles.css`, `src/lib/database.types.ts`, `package.json`.

## [2026-11-28] ingest | 여행 홈 맛집: 트리플식 행 UI와 Hot Pepper 조합
- **변경**: 맛집·카페 목록을 썸네일 행(`SpotRow`/`MixedRow`)으로 바꿨다. Google 실시간 결과에 Hot Pepper 현지 정보(사진·장르·예산·소개)를 `mixShops` 로 덧입히고, 짝 없는 Hot Pepper 가게는 탭할 때 `findNear`(150m)로 Google 에 연결한다. 출처 표기 2종을 넣었다. 맛집 Nearby 받는 수 10→20.
- **방식**: dev-team 4관점(Google=기준·Hot Pepper=보강, 오병합 회피, allSettled 실패 격리, 순수 함수 테스트 우선에 합의) + deep-research(일본 맛집 API: Hot Pepper 채택, YOLP·Foursquare·ぐるなび 제외). java-coding-standards 는 TS 프로젝트라 공통 원칙(이름 있는 상수·이른 반환·이유 있는 catch)만 반영.
- **검증**: `npm test` 80/80(새 `hotpepper.test.ts` 6건). 내 변경 파일 tsc 오류 0. 브라우저: Hot Pepper 응답 mock 2건 + Google 실데이터로 병합·단독 연결·사진 실패를 확인하고, 키 없는 실제 상태(503)에서는 Google 만 나오는 것을 확인했다. **실제 Hot Pepper 응답은 키가 없어 미검증.** `npm run build` 는 다른 작업(공유 링크, `Editor.tsx` `initialLink`·`places.ts`)의 타입 오류로 실패했다(이번 변경과 무관).
- **갱신**: `wiki/features/trip-home.md`, `wiki/concepts/recommendation-data-sources.md`, `wiki/index.md`.
- 근거: `src/TripHome.tsx`, `src/hotpepper.ts`, `src/hotpepper.test.ts`, `src/lib/curatedPlace.ts`, `src/styles.css`, `package.json`.

## [2026-11-28] feat | 구글 지도 공유 링크로 장소 자동 추가
- **변경**: 장소 시트 상단에 `LinkImport` 를 넣어 Google Maps 공유 링크를 붙여넣으면 장소 미리보기 → 일차 선택 → 일정 추가로 이어진다. `maps.app.goo.gl`·`goo.gl/maps` 단축 링크는 서버가 수동 30x 추적(최대 4홉·3.5초/홉)으로 원본을 풀고, `query_place_id`/`place_id:`·`!3d/!4d` 실제 좌표·`@` 지도 중심·이름을 구분한다. Place ID는 GetPlace 1회, 이름+실제 좌표는 500m Text Search 후 150m 단일 후보만 자동 확정, **지도 중심만 있는 링크는 자동 확정하지 않고 후보 선택**, 이름만 있는 링크는 전역 후보를 보여 준다.
- **PWA 공유**: `manifest.webmanifest` 의 GET `share_target`(`action:/share`)과 pass-through `sw.js` 를 추가했다. `/share` 는 공개 경로로 `url|text|title` 에서 URL만 추출해 `sessionStorage` 에 저장하고 `/` 로 이동한다. 비로그인은 `/login` 후 같은 탭에서 여행·일차 선택 다이얼로그로 재개한다. Safari·Firefox·Android WebView는 미지원이며 붙여넣기로 폴백한다.
- **중복·기존 기능**: 같은 일차의 같은 `placeId`는 추가를 막고 안내하며, 다른 일차는 허용한다. 검색 결과를 기존 런타임 캐시에 넣어 추가 시 재조회를 피한다. 일정에 들어간 뒤에는 기존 지도 마커·메모·수정/삭제·보관함·동선 최적화·음식 종류·길찾기를 그대로 쓴다. 사진이 없으면 기존처럼 갤러리를 숨긴다.
- **보안·비용**: 서버 라우트는 공식 Google API 키를 쓰지 않고 URL 힌트만 반환한다. 허용 Google 도메인·HTTPS·기본 포트·DNS 공인 IP만 통과하고, 본문 8KB·IP당 30회/분·`no-store` 로 제한한다. URL 해석은 무료이며 공식 URL 해석 API는 없다. Places 호출은 기존 GetPlace/Text Search·60초 캐시·`withGoogleUsage` 를 재사용하므로 새 키·새 결제 경로가 없다.
- **실측**: 실제 오사카·교토·나라·쇼핑 단축 링크 **10개 전부 1홉 해석 성공**, 이름·좌표(또는 주소만) 파싱 성공. 평균 **약 392ms**, P95 **523ms**(URL 리다이렉트만, 단일 로컬 실행). 같은 단축 링크 재요청은 서버 캐시 0ms. Place ID 직접 URL 2형식 2/2, Android 주소가 섞인 이름 2/2 분리. **Places 장소 식별·카테고리·영업시간·사진은 로그인 세션이 없어 미검증**이므로 URL 파싱 성공률과 식별 정확도를 합쳐 말하지 않는다.
- **검증**: `rm -f tsconfig.tsbuildinfo && npm run check` → tsc 0, **92/92**(`mapsLink.test.ts` 12개 포함). `npm run build` → Next.js 16.4.6, 13 pages, `/share` static·`/api/v1/place-link` dynamic. dev `/share` 200, manifest 200 `application/manifest+json`, `sw.js` 200, icon 200; 비로그인 POST는 307 `/login`. PWA 실기기 공유·Android 설치 후 재개·브라우저 E2E 클릭은 미확인. `npm run test:rls` 는 로컬 Supabase/.env.local 준비가 없어 미실행.
- **갱신**: `wiki/features/maps-link-import.md`(신규), `wiki/index.md`, `wiki/overview.md`, `wiki/concepts/google-places-policy.md`, `wiki/concepts/google-place-cache.md`, `wiki/features/map-place-card-and-search.md`, `wiki/issues.md`.
- 근거: `src/lib/mapsLink.ts`, `src/lib/mapsLinkFetch.ts`, `src/app/api/v1/place-link/route.ts`, `src/mapsLinkClient.ts`, `src/LinkImport.tsx`, `src/lib/share.ts`, `src/app/share/page.tsx`, `src/app/PwaRegister.tsx`, `public/manifest.webmanifest`, `public/sw.js`, `src/App.tsx`, `src/Editor.tsx`, `src/Sheet.tsx`, `src/places.ts`, `src/lib/mapsLink.test.ts`.

## [2026-11-28] ingest | Hot Pepper 실데이터 조합 확인
- `HOTPEPPER_API_KEY` 설정 후 실제 응답으로 확인했다. 오코노미야키 38행(합침 2건 모두 정확, 같은 체인의 다른 지점은 분리 유지), 단독 가게 2곳은 Google 장소에 정확히 연결, 맛집 칩 4→24행, 카페 칩 28행. 가게명 기계 번역은 틀릴 수 있어 원문을 함께 표시한다.
- 갱신: `wiki/features/trip-home.md`. 근거: 브라우저 실측(127.0.0.1:3010), `src/TripHome.tsx`, `src/hotpepper.ts`.

## [2026-11-28] query | 트리플 맛집 목록 UI 1차 자료 조사와 행 배치 보정
- deep-research 에이전트가 트리플 공식 사용법 글(2023.01, Wayback)의 앱 목업을 찾았다. 맛집 리스트와 지도 카드 이미지는 직접 열어 확인했다.
  - 목록 행: 텍스트 왼쪽, 썸네일 오른쪽, 저장 하트가 썸네일에 겹침. 순서는 이름 → 설명 → 거리|카테고리. 목록 행에는 별점이 없다.
  - 필터: 주변 1km / 추천순 / 영업중 / 예약가능. 별점·저장 수는 지도 카드에 있다.
  - 평점은 트리플 자체 리뷰였다.
- 반영: 행을 텍스트 왼쪽·썸네일 오른쪽·저장 겹침으로 바꾸고 텍스트 순서를 맞췄다. 평점 줄은 사용자 요구라 유지했다. 필터 칩은 미구현.
- 검증: `npm test` 96/96. 브라우저 1024px 에서 Hot Pepper 실데이터 행 확인.
- 갱신: `wiki/concepts/recommendation-data-sources.md`, `wiki/features/trip-home.md`. 근거: `src/TripHome.tsx`, `src/styles.css`.

## [2026-11-28] ingest | 여행 홈 맛집 목록 정렬·영업중 필터
- 트리플 목업의 필터 칩에 맞춰 정렬 3종(추천순·평점순·리뷰 많은순)과 `영업중` 토글을 넣었다(`arrangeMixed`, 순수 함수와 테스트). 영업 여부를 모르는 곳은 숨긴다. 예약가능·거리 칩은 데이터가 없어 만들지 않았다. 섹션 제목의 `· 평점·인기순` 은 정렬 칩과 겹쳐서 뺐다.
- 검증: `npm test` 통과(hotpepper 7건). 브라우저: 24곳 → 영업중 4곳, 각 정렬 순서가 값과 일치.
- 갱신: `wiki/features/trip-home.md`. 근거: `src/hotpepper.ts`, `src/hotpepper.test.ts`, `src/TripHome.tsx`, `src/styles.css`.

## [2026-11-28] feat | 일정 장소 일차 간 이동
- **변경**: 모든 장소·메모 카드의 더보기(`⋯`)에 `다른 일차로 이동` 메뉴를 넣고 날짜·요일, 현재 일차, 이미 있는 일차를 표시했다. 장소 수정 시트의 일차 선택도 저장 시 이동으로 동작한다. `선택` 모드에는 대상 일차만 고를 수 있는 일괄 이동 바를, `전체` 보기에는 일차 카드 간 HTML5 드래그를 추가했다. 이동 완료 배너와 실행 취소를 제공하고, 특정 일차에서 옮기면 대상 탭으로 전환한다.
- **데이터**: `logic.ts`의 `moveItemsToDay`가 기존 `Item` 객체를 원래 일차에서 제거해 대상 일차 끝에 붙인다. 새 장소 조회·새 항목 생성 없이 `save_trip`이 `day_index`·`position`을 다시 쓰므로 별칭·메모·방문/체류 시간·Place ID가 유지된다. 같은 `placeId`가 대상 일차에 있으면 전체 이동을 막고 안내하며, 수정 시트도 같은 검사를 한다. 기존 `up()` 낙관적 갱신과 `store.ts` 실패 롤백을 재사용하고, 이동 시 이전 최적화·추천 상태를 무효화하되 자동 전체 재정렬은 하지 않는다. 외부 지도 API 호출은 없다.
- **검증**: `npm run check`(tsc 0, **97/97**), `npm run build`(Next.js 16.4.6, 13 routes), `git diff --check`. 로컬 브라우저에서 1→2일차, 2→1일차, 빈 3일차→1일차, 2개 일괄 이동, 실행 취소, 새로고침 유지, 원래 순서 복원을 확인했다. 데이터는 원래 1일차 순서로 되돌렸다. `save_trip` RPC만 HTTP 500으로 강제한 실패 테스트에서도 1일차 4곳이 원래 순서로 롤백되고 오류가 표시됐다. 이때 남던 성공·실행 취소 배너를 대상 일차의 id 검사로 지우도록 보완했다.
- **한계**: 실제 중복 Place ID가 없어 중복 안내 UI는 단위 테스트로만 확인했고, 실제 포인터 드래그·모바일/폴더블 실기기는 재현하지 않았다. 실제 네트워크 단절·RLS 거부는 별도로 만들지 않았다. 검증 중 GetPlace 일일 한도 소진으로 새로고침 후 장소명이 `저장된 장소`로 표시됐으나 순서·Place ID는 유지됐다.
- **갱신**: `wiki/features/itinerary-day-move.md`(신규), `wiki/index.md`, `wiki/overview.md`, `wiki/features/map-place-card-and-search.md`, `wiki/issues.md`.
- 근거: `src/logic.ts`, `src/logic.test.ts`, `src/Editor.tsx`, `src/Sheet.tsx`, `src/Cover.tsx`, `src/styles.css`, `src/store.ts`, `src/lib/db.ts`.

## [2026-11-28] ingest | 트리플 UI 패턴 이식: 장소 상세 재구성·도시 드롭다운·남은 날 안내
- dev-team 4관점 합의: 공용 `PlaceDetail` 재구성을 최우선으로 했다(props 유지). 데이터 없는 필드(리뷰·저장 수·대표메뉴)는 만들지 않았다. 다른 세션이 수정 중이던 `Editor.tsx`·`places.ts` 는 건드리지 않았다. 지도 하단 카드 캐러셀은 보류했다.
- 이식: 상세(머리 → 사진 → 입력 → 저장·일정 추가·공유 줄 → 소개 → 회색 기본정보 → 현지에서 길묻기·길찾기 → 이용 시간 → 후기), 여행 홈 목록 머리 도시 드롭다운, `n일 뒤 여행이 시작돼요`.
- 코드 변경분은 다른 세션의 커밋 `bc9f693` 에 함께 들어갔고, 이 항목과 위키는 별도 커밋으로 남긴다.
- 검증: tsc 0, `npm test` 97/97, `npm run build` 컴파일 성공. 브라우저: 여행 홈 모달·Editor 지도 카드 구조, 길묻기 패널, 이름 입력 전 버튼 비활성. GetPlace 일일 한도 소진(429) 상태라 상세 필드 일부는 미확인이다.
- 갱신: `wiki/features/place-detail-and-gallery.md`, `wiki/features/trip-home.md`, `wiki/concepts/recommendation-data-sources.md`.

## [2026-11-28] chore | 로컬 산출물 제거와 기술 자산 정리
- 저장소 이력에서 프레젠테이션·캡처·생성 스크립트와 전용 가이드를 제거하고, 최적화 벤치마크를 `benchmarks/`로 옮겼다.
- Wiki의 적응형 측정 스냅샷은 유지하고, 삭제된 원본 경로 링크를 저장소 내 미리보기로 바꿨다.
- 검증: `npm run check` 97/97, `npm run build`, `npm run wiki:check`, `node benchmarks/bench-realistic.mjs`.

## [2026-11-28] ingest | Git 저장소 위생과 .gitignore 정리
- **변경**: `.claude/launch.json`을 Git 추적에서 제거하고 로컬 파일은 유지했다. `.gitignore`를 Next.js·TypeScript·Supabase·Vercel 기준으로 재분류해 빌드·캐시·테스트·환경변수·로그·백업·Vercel·AI 도구 설정을 파일 유형별로 나눴다. 포트폴리오·HiringPanel·`.portfolio-local`·`.freebuff`는 루트 ignore로 재등록을 막았다.
- **판단**: `.claude/launch.json`은 `npm run dev`와 중복되는 로컬 실행 설정이고 코드·문서 참조가 없어 추적 대상에서 뺐다. `.portfolio-local/`·`.hiring-panel/`은 이미 비추적이며 서비스 코드가 아니므로 삭제하지 않고 로컬 보존한다. `.env.example`은 추적하고 실제 `.env` 계열은 제외한다. `.git` 이력 재작성은 하지 않았다.
- **검증**: `git ls-files` 초기 200 → `.claude` 제거 199 → 신규 Wiki 1개 포함 최종 200. 제거 150B. `git ls-files -ci --exclude-standard` 없음. `git check-ignore`로 `.claude/launch.json`·`.freebuff/`·`.env.local`·`.next/`·`tsconfig.tsbuildinfo`·`supabase/.temp/`·`.hiring-panel/`·`.portfolio-local/`·`.vercel/`·테스트 산출물 제외 확인. 인덱스 기반 임시 체크아웃에서 `npm ci`(53 packages), `npm run check` 97/97, `npm run build` 13 routes 통과. 실제 키 패턴은 없고 과거 `AIza` 검색은 `src/googleUsage.ts`의 마스킹 정규식이다.
- **갱신**: `wiki/concepts/repository-hygiene.md`(신규), `wiki/index.md`, `wiki/log.md`.
- 근거: `.gitignore`, `.claude/launch.json`, `AGENTS.md`, `package.json`.
- **한계**: 커밋·Push하지 않았다. 작업 중 다른 세션의 `src/hotpepper.ts`·`src/hotpepper.test.ts`·`src/logic.ts`·`src/places.ts`·`src/app/api/v1/hotpepper/route.ts`·`src/ranking.ts` 변경은 건드리지 않았고 클린 체크아웃에도 포함하지 않았다. `npm run test:rls`·E2E는 미실행.

## [2026-11-28] feat | 장소 상세 이름·현지 원문 복사
- **변경**: 상세 머리의 제목과 현지 원문 행에 작은 복사 아이콘을 넣었다. `placeNameCopies()` 가 화면 제목(`alias ?? 한국어 이름`)과 상세 캐시의 `nativeName` 만 각각 담고, 비었거나 같은 값은 버튼을 만들지 않는다. `copyText()` 는 Clipboard API 우선, 실패·미지원 시 textarea + `execCommand` 폴백을 쓰며 포커스를 복원한다. 기존 공유 링크 복사도 이 함수를 재사용한다.
- **UI**: 이름 바로 뒤에 36×36 아이콘(`pointer: coarse` 40×40)을 두고, 긴 이름은 `overflow-wrap:anywhere` 로 줄바꿈하되 버튼은 `flex:none` 으로 고정했다. 토스트는 정확히 `가게 이름이 복사되었어요`(1.8초, `role=status`, 모바일 하단 내비 위), 실패 시 `복사하지 못했어요...` 안내다. 공용 `fade` 키프레임의 `translateY` 가 토스트의 `translateX(-50%)` 를 덮어써 280px 에서 오른쪽으로 넘치던 문제를 전용 `pd-toast-in` 으로 고쳤다.
- **비용**: 이름은 이미 렌더된 값과 상세 캐시만 쓰므로 추가 Google Places 호출·저장 데이터 변경이 없다. GetPlace 일일 한도 소진 상태에서도 저장된 제목은 복사되고, 현지 원문은 캐시가 있을 때만 표시된다.
- **검증**: `npm run check` → tsc 0, **107/108**(`logic.test.ts` 34/34 통과, `src/hotpepper.test.ts:34` 의 동시 작업 병합 테스트 1건 실패). `npm run build` → Next.js 16.4.6, 13 routes. 브라우저 fixture 280/320px 에서 짧은 이름은 아이콘이 바로 뒤, 긴 한국어·일본어·현지 원문은 겹침·잘림·가로 스크롤 없음(카드 248/288px). 실제 Clipboard 성공, Clipboard 거부 + `execCommand` 성공, 둘 다 실패 세 경로의 토스트를 확인했고, Toast 첫 프레임 rect 가 `x=55.6, right=224.4`(뷰포트 280)로 중앙 정렬됨을 확인했다. 임시 `pd-preview` 라우트는 삭제했다.
- **한계**: 실제 앱의 일본어 원문 상세 카드는 GetPlace 일일 한도 소진으로 열지 못했다. 실제 모바일·폴더블 터치 기기와 `pointer: coarse` 40px 규칙은 코드로만 확인했고, 실제 터치로 누르지 않았다. 전체 테스트의 Hot Pepper 실패는 이번 변경과 무관한 동시 작업 파일이다.
- **갱신**: `wiki/features/place-detail-and-gallery.md`, `wiki/concepts/place-names-ko.md`, `wiki/index.md`, `wiki/issues.md`, `wiki/log.md`.
- 근거: `src/copy.ts`, `src/PlaceDetail.tsx`, `src/Cover.tsx`, `src/styles.css`, `src/logic.test.ts`.

## [2026-11-28] fix | 추천 장소 '지도에서 보기' 좌표 폴백
- **원인**: `Editor`의 `homeShown` effect가 `infoOf(showPlaceId)`가 있을 때만 focus/선택을 설정했다. GetPlace 일일 한도 소진으로 상세가 `error`이면 `null`이라 조기 반환했고, 추천 `Spot`의 좌표도 화면까지 전달되지 않았다. 상세(사진·평점)와 지도 이동이 같은 `PlaceInfo`에 묶여 있었다.
- **수정**: `src/lib/mapFocus.ts`에 `MapPlaceTarget`·`coordOfTarget`·`resolveMapFocus`·`placeInfoOfFocus`를 추가하고 여행 홈·`Editor`·`Vault`가 공통으로 사용한다. 좌표 우선순위는 런타임 상세 → L2 `google_place_coords` → 추천 좌표이며, 모두 없으면 이동하지 않고 안내한다. Place ID만 있으면 L2 조회 후 `ensure([id])` 1회만 시도한다. 일정에 없는 대상은 최소 탐색 결과 카드로 표시하고, `openOnly` 필터에서도 선택 대상을 강제로 남긴다. `showPlace`는 소비 후 부모 ref를 비우며, 지도 초기화 전 요청은 기존 `GoogleMap`의 `ready` effect가 보존한다.
- **API**: 좌표가 있으면 지도 이동 시 Google Places 0회·Supabase L2 SELECT 1 batch. Place ID-only·L2 miss·한도 여유일 때만 GetPlace 1회. 한도 소진 시 Google 0회·안내. 수정 전에는 상세 실패 시 이동 자체가 없었다.
- **검증**: `npm run check` → tsc 0, **110/110**. 실제 브라우저(320×950, 한도 소진, 오사카 2026 여행)에서 `미즈노`·`리쿠로오지상 난바 본점`·일정 내 `이치란 도톤보리점`의 지도 탭·상세 카드·줌 15 요청 확인, 두 추천 이동에서 Places 호출 없음. `#/vault`는 보관함 0곳이라 미검증.
- **한계**: 로컬 Map ID가 없어 `DEMO_MAP_ID` 고급 마커 오류가 있었고 재진입 후 `.gm-pin` 0개로 AdvancedMarker 시각 렌더를 일관되게 확인하지 못했다. 정상 Google 응답·Place ID-only UI·좌표 없음 안내 UI·폴더블/데스크톱·Vault 카테고리 카메라는 브라우저에서 재현하지 못했고 단위 테스트·코드 경로로만 확인했다. E2E는 추가하지 않았다.
- **갱신**: `wiki/features/map-focus-from-recommendation.md`(신규), `wiki/features/map-place-card-and-search.md`, `wiki/features/trip-home.md`, `wiki/features/vault-map.md`, `wiki/index.md`, `wiki/log.md`.
- 근거: `src/lib/mapFocus.ts`, `src/App.tsx`, `src/TripHome.tsx`, `src/Editor.tsx`, `src/Vault.tsx`, `src/logic.test.ts`, `src/GoogleMap.tsx`, `src/lib/placeCoordCache.ts`.

## [2026-11-28] revert | 여행 홈 매거진 UI를 기존 트리플 스타일로 복구
- 사용자 요청으로 최근 매거진형 여행 홈 개편을 되돌렸다. `src/TripHome.tsx` 는 HEAD 의 히어로·카테고리 칩·가로 스크롤 카드·테마 코스·지역 추천 구조로 복구했고, `src/styles.css` 에서 `.thm-*` 매거진 블록과 새 음식 종류 필터 스타일을 제거했다.
- 유지한 것: 지도 좌표 폴백(`MapPlaceTarget`·`resolveMapFocus`), 장소 이름 복사, 추천 장소 데이터·랭킹 로직, Hot Pepper 조합. `App.tsx` 는 기존 `TripHome` 의 place_id 콜백을 `MapPlaceTarget` 으로 변환해 지도 이동 수정과 호환되게 했다.
- 검증: `npm run check` 통과(113/113). 브라우저에서 390×844 여행 홈이 기존 히어로·칩·가로 카드·하단 5칸 내비로 렌더되고, 1280×800 에서 76px 레일·1180px 본문·가로 넘침 0임을 확인했다. 매거진 마스트(`.thm-mast`)는 더 이상 렌더되지 않는다.
- 한계: 실제 Galaxy Z Fold 기기와 전체 화면 회귀는 이번 롤백에서 다시 검증하지 않았다. 폴더블·대화면 적응형 개선은 별도 작업으로 남는다.


## [2026-11-28] ingest | 오사카·교토·나라 여행 홈을 도시별 발견 화면으로 재설계

- 여행 홈의 도시 검색·일정 진입·편집 섹션을 재배치하고 60곳과 9개 코스를 발행했다. 신규 오픈·최근 소개·방문 영상·현지 가이드·가격·대기·타베로그를 근거별로 분리했다.
- 스키마 변경 없이 실제 Google Place ID를 재사용해 한도 소진 중에도 장소를 저장하고 일차에 넣는다. Chrome 전후 세 폭, 로컬 Supabase 복원, 진입 Google 0회 및 사진 조회 감소를 기록했다.
- 갱신 페이지: [여행 홈](features/trip-home.md), [추천 장소 데이터 소스와 UI 레퍼런스](concepts/recommendation-data-sources.md), [전후 화면](artifacts/trip-discovery/README.md).

## [2026-11-28] ingest | 맛집 추천순 알고리즘 고도화(경험적 베이즈)·타베로그 연동 조사
- 개선 전 문제를 확인했다: 평점→리뷰수 단순 정렬로 저리뷰 고평점이 1위, 종류 무관·타 도시 가게 혼입, Hot Pepper 응답 순서 의존, 좌표만으로 병합, 20+20 부분 정렬, 폐업 미확인.
- 구현: `src/ranking.ts` 를 새로 만들었다(종류 일치 그룹 → 경험적 베이즈 사후 평균 → 출처별 백분위, 결정적 동점 처리). 병합은 이름·가나 음역 근거가 있을 때만(80m) 한다. Google `businessStatus`·`types` 를 받는다. Hot Pepper 는 100건·`name_kana` 를 받는다. 음식 종류 칩, 15km 후보 반경, 20개씩 더 보기, 추천 기준 `i` 안내를 넣고 안내 문구를 삭제했다.
- 조사: deep-research 로 베이지안·EB·Wilson·log 가산·백분위·다중 출처 비교, σ 근거(Yelp 별점 분포 SD≈1.40), 타베로그 약관(제8·9·6조) → 합법 데이터 경로 없음.
- 검증: `npm run check` 108/108, `npm run build` 컴파일 성공, `npm run bench:ranking`(10~1000곳·40회, NDCG@10 개선 전 0.47~0.84 → 최종 0.85~0.96, 체인 비율 상승은 한계로 기록), 실데이터 15조회(호출 1+1, GetPlace 0, 병합 4건 오병합 0). 독립 리뷰 APPROVE, MEDIUM 2건(짧은 읽기 오병합, そば 오탐)은 반영했다. 임시 검증 여행은 삭제했다.
- 갱신: `wiki/concepts/restaurant-ranking.md`(신규), `wiki/features/trip-home.md`, `wiki/index.md`.

## [2026-11-28] feat | 일본 편의점 도감·쇼핑 연동

- 여행 홈에 편의점 콘텐츠 6묶음(필수·SNS 픽·신상·한정·한국행 선반 5개 + 브랜드 5개)을 넣고, 전체 도감 `#/trip/<id>/convini`·테마/브랜드 딥링크·상세를 추가했다. 33개 상품, 5브랜드, 11카테고리, 실제 사진 5장(Commons CC0/CC BY-SA).
- 데이터 권한: 영맛살의 `?api=public-data`는 이용약관·라이선스·재사용 허가가 없고 All rights reserved라 연동·복제하지 않았다. 공식 세븐일레븐·로손·패밀리마트 페이지의 상품명·가격·지역·출시일만 수동 정리하고 설명은 새로 썼다. 세븐일레븐은 `X-Frame-Options: SAMEORIGIN`/CSP `frame-ancestors 'self'`, 영맛살도 임베드 제한이라 iframe을 우회하지 않고 새 탭 링크로 연결했다. 트리플 가이드는 403으로 실제 UI 미열람.
- 인기 순위 근거가 없어 인기순을 숨기고 `SNS 픽`을 편집 선택으로 표시했다. 판매 상태와 매장 재고를 분리했고, 가격은 세금 포함 표시가·세전 참고가, 원화는 수동 환율일 때만 계산한다.
- 사올 것: `shopItemOf`/`appendProduct`가 이름·사진·가격·판매처·원본·사용 목적·일본어 메모를 입력하고 원본 링크/이름+매장으로 중복을 막는다. `20261128200000_shopping_source.sql`로 nullable `source_url`/`source_label`/`use_for`를 추가하고 `save_trip`을 재정의했다. 로컬·원격 Supabase(`fpaipezxxykjxbzkptpb`) 적용 확인.
- 검증: `npm run check` 129/129, `git diff --check` 0. Playwright Chromium으로 검색·브랜드/카테고리/한정 필터·가격 정렬·상세·일본어 복사·외부 링크·사올 것 추가(수량/메모/한국행)·가격 260/수량 3/메모 수정·구매 완료·새로고침 유지·홈 6묶음·테마/브랜드 딥링크·344/390/673/1280px(1/2/3/5열, 넘침 0, 673px 상세 649 이하)를 확인했다. 페이지 오류·콘솔 오류·앱 origin 4xx/5xx 0. 임시 계정/여행 삭제.
- 한계: 공식 페이지 변경을 자동 추적하지 않는 수동 큐레이션, 매장 재고 API 없음, 사진 5장(일부 대표 사진), SNS 인기 근거 없음, 실제 Fold 힌지 미검증, 운영 배포는 하지 않음.
- 갱신: `wiki/features/convini-guide.md`(신규), `wiki/features/shopping-list.md`, `wiki/features/trip-home.md`, `wiki/index.md`, `wiki/overview.md`.

## [2026-11-29] fix | Hot Pepper 단독 가게의 SearchText 한도 원문 노출

- 원인: Hot Pepper 단독 가게를 열면 `findNear()`가 Google `SearchText`를 호출한다. 일일 한도가 소진되면 Google이 `RESOURCE_EXHAUSTED ... SearchTextRequest per day`를 반환하고, `TripHome.openMixed()`가 `(e as Error).message`를 그대로 `Pick.message`에 넣어 모달에 원문이 보였다. `withGoogleUsage()`는 429를 `places-search-text` 차단으로 기록하고 있었지만 화면 매핑이 없었다.
- 수정: `places.ts`에 `SEARCH_QUOTA_MESSAGE`, `searchQuotaDead()`, `searchErrorMessage()`를 추가했다. `searchErrorMessage()`는 `searchQuotaDead()`/`isQuotaLike()`면 “오늘 Google 장소 검색 한도를 모두 사용했어요. 내일 다시 시도해 주세요.”를, 그 외에는 일반 안내를 반환한다. `TripHome`의 Hot Pepper 모달은 여기에 “Hot Pepper 정보는 그대로 확인할 수 있어요.”를 덧붙이고 red `error` 대신 `hint`로 표시한다. 같은 원문 노출을 `Editor` 탐색, `Explore` 검색, `Sheet` 숙소 검색에서도 제거했다. 차단 중에는 실시간 목록의 `다시 시도`를 숨긴다.
- 동작: 차단 상태에서는 `withGoogleUsage()`가 Places 검색 요청 전에 거부하므로 같은 오류를 반복 호출하지 않는다. Hot Pepper 소개·사진·원본 링크는 모달에 남고, Google Place ID가 없으므로 일정 추가만 막힌다.
- 검증: `npm run check` 130/130, `git diff --check` 0. Playwright Chromium에서 `places-search-text`·`places-search-nearby`를 localStorage로 차단하고 Hot Pepper 응답을 mock해 카페 목록 → 단독 가게 모달을 열었다. 안내 문구 표시, `RESOURCE_EXHAUSTED`/`PLACES_SEARCH_TEXT`/`project_number` 원문 없음, 빨간 오류 0, Hot Pepper 원본 링크 유지, Places 검색 요청 0을 확인했다. 임시 계정/여행은 삭제했다.
- 한계: 실제 Google 429를 새로 발생시키지 않고 차단 상태를 주입해 UI를 재현했다. Google 할당량은 태평양 자정까지 풀리지 않으므로 그동안 Hot Pepper 단독 가게의 일정 추가는 불가능하다. 앱이 Google Cloud 실제 한도를 늘리지는 않는다.
- 갱신: `wiki/features/trip-home.md`, `wiki/concepts/google-places-policy.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] ingest | 여행 홈을 트리플 도시 홈식 콘텐츠 IA로 재설계
- **변경**: `src/TripDiscovery.tsx` 재작성. 섹션 19개 나열 → 질문형 머리·주제 바로가기·챕터 5개(지금 뜨는 / 믿고 가는 맛집 탭 + 필수 음식 / 카페·디저트 / 숨은 명소·쇼핑·계절 / 내 일정 주변·코스·지역). 매거진·랭킹·세로 4:5 SNS 카드·이미지 그리드·가로 스크롤을 콘텐츠 성격별로 쓴다. 섹션마다 `근거 확인`/`일반 추천` + 선정 기준, 번호는 계산한 순서에만.
- **트렌드 점수**: `src/trend.ts` `trendSignals()` 추가(최근 언급·독립 출처·공개 인기도·최신성·지역/종류 일치·평점 신뢰도, 없는 지표는 분모에서 제외). `요즘 뜨는 맛집` 정렬에 사용. 테스트 1건 추가.
- **사진·성능**: `SpotPhoto`(배포 WebP → 위키 대표 이미지 지연 요청 → 없으면 숨김), 첫 챕터 외 IntersectionObserver 지연 렌더, 10개씩 더 보기. `TripHome.tsx` 는 피드 호출부·사진·지역 섹션만 바꿨다(편의점 도감 `ConviniHome` 위치 유지).
- **검증**: `npm run check` 130/130, `npm run build` 통과. 브라우저(375/690/1440) 가로 넘침 0, 진입 Google·city-image 0건, 한도 소진 상태 상세 → 2일차 추가 DB 확인 후 테스트 항목 삭제, 탭·전체보기·저장 토글 확인. 교토·나라 화면·실기기 폴더블은 미검증.
- **갱신**: `wiki/features/trip-home.md`, `wiki/index.md`, `wiki/artifacts/trip-home-v3/README.md`(신규, 전후 캡처 11장), `wiki/log.md`.
- **코드 리뷰(react-reviewer) 반영**: 버튼 안 출처 링크 제거, 바로가기 시 챕터 강제 렌더, 평점을 점수에서 빼고 동점 정렬로만, NaN 방어, 사진 슬롯 레이아웃 흔들림, 출처 잘림, 제목 위계 h2/h3/h4, 순위 숨김 텍스트, 빈 챕터 숨김, 저장 라벨, 탭 Home/End. 보류: 탭 목록 페이지네이션(탭당 최대 7곳), 렌더마다 rankDiscovery 재계산(측정 전 메모이제이션 안 함).

## [2026-11-29] feat | 저장 숙소를 지도에 전용 마커로 상시 표시

- 변경: `trip.stays`를 `StayPin`으로 변환해 `MapProps.stays`로 전달하고, `GoogleMap`이 일정 번호 핀·검색 결과와 별도 레이어로 침대 아이콘 마커를 그리게 했다. 일차 탭과 검색 필터에 관계없이 모든 숙소가 지도에 남는다.
- 구현: `MapView`의 `StayPin`/`stayHtml`/`.lpin`, `GoogleMap`의 숙소 마커·`fit([...pins, ...stays])`, `Editor`의 `stayPins`·`selectedStayId`·`onStay`. 별칭 → Google 상세 → 보관함 별칭 순서로 이름을 정하고, 좌표는 기존 상세/L2 캐시를 재사용한다.
- 상호작용: 마커를 누르면 해당 숙소 수정 시트가 열리고 `.lpin.sel`로 강조된다. 숙소 수정 시 `sheet.editId`와 선택 상태를 맞췄다.
- 검증: `npm run check` 130/130, `git diff --check` 0. Playwright Chromium 390px에서 테스트 계정·여행·숙소를 만들고 L2 좌표를 넣어 1/2/3일차 탭 모두 `.lpin` 1개, 침대 SVG 1개, 클릭 후 `.lpin.sel` 1개, 페이지 오류 0을 확인했다. 임시 계정·여행·장소·좌표는 삭제했다.
- 한계: 실제 Google 장소 상세를 새로 조회하는 경로와 물리 Fold 기기는 확인하지 않았다. 숙소 좌표가 어디에도 없으면 마커를 그릴 수 없다.
- 갱신: `wiki/features/stay-multi-day.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] ingest | 지속 수집·검증 맛집 추천 파이프라인

- **문제**: 정적 `SPOTS` 60곳·근거 29건·섹션별 `keys` 배열 때문에 오사카 6탭이 3/2/1/1/2/7곳이었고, 같은 장소가 여러 탭에 반복됐다. 수집·검증·갱신 실행 경로와 마지막 수집 시각이 없었다.
- **구현**: `discovery_places`/`discovery_evidence`/`discovery_runs` 마이그레이션 2개, Overpass 수집·이름/좌표 정규화·80m 중복 병합, `price_range`·원자적 open 근거 교체 RPC, URL 확인 수동 큐레이션(`evidenceOnly`), evidence-first 리포트, 주 1회 GitHub Actions, 인증 API·5분 클라이언트 캐시·정적 폴백, 6탭 전체보기 10개씩.
- **데이터**: 활성 14,493곳(오사카 10,059·교토 3,820·나라 614), 근거 255/116/22행, 추천 241/107/15곳. 오사카 6탭 `4/2/2/1/5/234`, table 234곳 전부, 미리보기 중복률 0.083/0/0.111. local·korean·queue·award·budget 은 1~5곳으로 목표 미달.
- **출처 판단**: OSM ODbL 채택. Google 은 place_id 만, Hot Pepper 는 DB 복제 금지·24시간 캐시, Tabelog/SNS 는 대량 자동 수집 금지. 오사카 관광국·교토시 공식 가이드의 3곳에 local/queue 근거 4건을 URL 확인 후 추가.
- **검증**: `npm run check` 135/135, `npm run build` 통과. Chromium 390×844/1280×900에서 6탭 카운트, table 10→234 전부, 가로 넘침 0, 콘솔 오류 0, `/api/v1/discovery` 200·`recommendedCount: 241`·`tableItems: 234`, 비로그인 307 확인. 테스트 계정·여행 삭제.
- **한계**: 교토·나라 화면, 원격 Supabase migration·배포, 실제 Galaxy Z Fold, 오사카 10k bbox Overpass 재수집(502)은 미검증. API 카테고리 상한 300.
- **갱신**: `wiki/concepts/recommendation-pipeline.md`(신규), `wiki/features/trip-home.md`, `wiki/concepts/recommendation-data-sources.md`, `wiki/overview.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] test | 여행 홈 E2E 선택자 현행화

- `tests/e2e/trip-discovery.spec.ts` 가 2026-11-28 이전 h1(`오사카, 한 입 더`)과 `새로 문을 연 맛집` 전체보기 버튼, 저장 후 nearby 문구를 가정해 실패하던 것을 현재 홈(질문형 h1, 3장 섹션, 보관함 확인)에 맞게 고쳤다.
- `E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test tests/e2e/trip-discovery.spec.ts --project=desktop` 1/1, `--project=mobile` 1/1 통과. 두 실행 모두 실제 로컬 Supabase·Next dev, Google/Hot Pepper 요청 0건, 페이지 오류 0건.
- 테스트 계정은 삭제했다. 전체 E2E 스위트는 실행하지 않았다.
- 갱신: `tests/e2e/trip-discovery.spec.ts`, `wiki/concepts/recommendation-pipeline.md`, `wiki/log.md`.

## [2026-11-29] feat | PINLOG 추천 11곳 교체와 Hot Pepper 한국어 표시

- **문제**: `PINLOG 추천 맛집`이 정적 `spotsOf` 11곳을 써서 같은 음식점이 반복됐고, 라이브 Hot Pepper는 `居酒屋`/프랜차이즈에 치우쳤으며 이름·소개·영업 안내가 일본어 원문이었다. 상세 소개도 길고 번역체가 남았다.
- **추천**: `recommendedFood`를 DB `discoverySpots` food 후보 238곳(오사카, `isFoodVenue` 필터)과 정적 후보로 합쳤다. `dailyDiverseOrder`가 음식 종류 버킷 라운드로빈 + 날짜 결정적 해시 + 브랜드 1회/지역 3회 + 최근 노출 뒤로 미루기를 적용한다. `Section`은 20개씩 더 보기. 새로고침 무작위 없음.
- **Hot Pepper**: 단일 `order=4` 100건 대신 기본 20 + 8개 음식 키워드×12건을 서버에서 조회·중복 제거(9회 업스트림, 5분 캐시). 실제 오사카 90·교토 93·나라 66곳, 오사카 이자카야 14/90(기존 단일 100건 55). `genre/sub_genre/catch/name/intro` 근거로 라멘·우동·스시·규카츠·돈카츠·야키니쿠·해산물·오코노미야키·쿠시카츠·돼지고기 꼬치 등을 분류하고 무한리필/개별룸/할인은 제공 조건으로 분리했다.
- **번역**: 정적 사전 + `name_kana` 한글 음역 + 가나 직접 음역 + gtx → MyMemory(`ja|ko`) + OSM 이름만 Supabase `translation_cache`(SHA-256, `persist:true`). Google/Hot Pepper 원문은 DB에 저장하지 않고 클라이언트 메모리 캐시만 쓴다. 실제 Hot Pepper 이름 90/90·93/93·66/66 한국어, 라이브 20행/상세 일본어 잔여 0, 상세 원문 복사 확인.
- **검증**: `npm run check` 145/145, `npm run build` 성공, `git diff --check` 통과. Chromium 390×844·1280×900에서 `검증된 후보 238곳`, 첫 20행, `더 보기 (20/238)`, 일본어 이름 0·복사 20, 가로 넘침 0·콘솔 오류 0, 라이브 20행(HP 17+Google 3)·응답 1.34초, 상세 `코나레 난바점`/`숙성육·해산물 요리`/한국어 영업 안내/클립보드 원문. `trip-discovery.spec.ts` desktop 1/1, mobile 1/1.
- **한계**: 238곳 전체 이름 번역 완료율, 교토·나라 여행 홈 전체, Hot Pepper 탭 자체, 실제 Galaxy Z Fold, 원격 Supabase migration·배포, Hot Pepper 9회 조회 쿼터 공식 보장은 미검증. 20개 단위 런타임 번역이라 전체 목록을 끝까지 넘기면 추가 요청이 있다.
- **갱신**: `src/jaKo.ts`, `src/jaKo.test.ts`, `src/hotpepper.ts`, `src/app/api/v1/hotpepper/route.ts`, `src/app/api/v1/translate/route.ts`, `src/translate.ts`, `src/placeName.tsx`, `src/TripHome.tsx`, `src/TripDiscovery.tsx`, `src/HotPepperTab.tsx`, `src/styles.css`, `supabase/migrations/20261129130000_translation_cache.sql`, `wiki/features/hotpepper-live.md`, `wiki/features/trip-home.md`, `wiki/concepts/restaurant-ranking.md`, `wiki/concepts/place-names-ko.md`, `wiki/concepts/recommendation-pipeline.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] ingest | Google Maps DB First 조회·월간 예산·반복 GetPlace 제거

- **원인**: Google Places 정책상 Place ID와 최대 30일 좌표만 저장 가능한데, 저장 여행/보관함을 열 때마다 `ensure()`가 모든 장소를 GetPlace로 채웠다. 60초 검색 캐시·`detailsCache`는 탭/브라우저/서버 인스턴스마다 분리돼 새로고침·탭 전환에서 반복 호출이 발생했다. Demo Key GetPlace 100회/일과 앱 일일 한도 100이 겹쳤고, 상세 카드는 열 때마다 GetPlace(+일본어 현지어 1회)를 호출했다.
- **DB First**: `src/lib/placeHydration.ts`의 `minimalPlaceInfo()`/`hydrateSeeds()`가 사용자 alias·PINLOG/OSM 이름·좌표로 최소 `PlaceInfo`를 만든다. `seedPlaces()`와 `ensure(ids, seeds)`는 저장값 → 30일 좌표 L2 → 그래도 없을 때만 GetPlace 순서다. `PlaceInfo.minimal` 카드는 `PlaceDetail`에서 자동 상세 조회를 하지 않고 `Google 정보 불러오기` 버튼으로만 GetPlace 1회를 호출한다. 상세 응답의 기본 필드를 함께 받아 런타임 카드를 추가 호출 없이 갱신한다.
- **월간 예산**: `20261129140000_google_usage_monthly.sql`로 사용자·월·API, 전체·월·API 카운터와 11인자 `reserve_google_api_call`을 추가했다. 판정 순서는 API 일일 → 사용자 일일 → 분당 → 전체 일일 → API 월간 → 사용자 월간 → 전체 월간. `monthResetAt`으로 월간 차단을 다음 달 1일까지 유지한다. `#/usage`에 월간 호출/한도를 표시하고 `.env.example`에 월간 환경변수를 추가했다. API별 월간 기본값은 무료 구간 가정의 80%(Maps JS 8,000 / Text 4,000 / Nearby 4,000 / GetPlace 800)로 두고, 실제 플랜에 맞게 조정한다.
- **검증**: `npm test` 153/153(신규 `placeHydration.test.ts` 7건 포함), `npm run build` 성공, `npx tsc --noEmit` 0. Mock 벤치 `npm run bench:google`: 10/100/1,000회 모두 Google 0회, DB 적중률 100%, 동시 20요청 1회. 로컬 Supabase 트랜잭션 롤백에서 `allowed=true` → `api-monthly` → `global-monthly`, 월간 사용자/전역 행 1/3을 확인했고, `finish(..., 'quota')`가 `google_api_blocks`와 월간 errors를 함께 갱신하는 것도 확인했다.
- **E2E**: Playwright `trip-discovery.spec.ts` desktop/mobile 2/2 통과. 한도 소진 상태에서 추천 최소 카드가 Google 0회로 열리고, quota 안내·저장·일정 추가가 동작한다. 새 최소 카드 경로에 맞춰 일차 select와 일정 버튼의 접근성 이름을 테스트에 반영했다.
- **한계**: 원격 Supabase 미적용, 실제 429·월간 소진·Vercel 다중 인스턴스·실기기 미검증. 사진 `<img>` 미디어 요청은 앱 카운터 밖이다. 저장된 별칭/좌표가 없는 장소는 처음 한 번 GetPlace가 필요하다. 기존 `flow.spec.ts`는 TripHome 진입 화면 기대값이 맞지 않아 4건 실패(이번 변경과 별개).
- **갱신**: `src/places.ts`, `src/lib/placeHydration.ts`, `src/lib/placeHydration.test.ts`, `src/PlaceDetail.tsx`, `src/Editor.tsx`, `src/Vault.tsx`, `src/Sheet.tsx`, `src/TripHome.tsx`, `src/usageLimits.ts`, `src/googleUsage.ts`, `src/Usage.tsx`, `src/usage.test.ts`, `scripts/bench-google-db-first.mjs`, `package.json`, `.env.example`, `supabase/migrations/20261129140000_google_usage_monthly.sql`, `src/lib/database.types.ts`(재생성), `docs/GOOGLE_MAPS_API_OPTIMIZATION.md`(갱신), `tests/e2e/trip-discovery.spec.ts`, `wiki/concepts/google-db-first.md`(신규), `wiki/concepts/google-api-usage-guard.md`, `wiki/concepts/google-place-cache.md`, `wiki/concepts/google-places-policy.md`, `wiki/issues.md`, `wiki/index.md`.

## [2026-11-29] ingest | SNS 트렌드 장소 발견·갱신

- **문제**: 여행 홈 NOW의 SNS 카드가 정적 큐레이션이었고 실제 SNS 원본·게시일·발행처가 없었다. Instagram·TikTok·네이버는 공식 자격이 없어 크롤링하지 않았고, YouTube Data API 키도 없어 조회수·좋아요를 만들지 않았다.
- **수집**: `scripts/collect-social.mjs`가 공식 YouTube RSS 3개(OSAKA INFO·Kyoto DMO·We are OSAKA)와 Lmaga.jp RSS를 읽어 65건(15/15/15/20)을 저장했다. `scripts/curate-discovery.mjs`가 수동 원본 30건의 고유 URL 24개를 확인했고 경고는 0이었다. 4개 소스 모두 마지막 성공 상태다.
- **데이터**: 최근 120일 SNS 근거 13곳/33행/27발행처(오사카 7/16, 교토 2/5, 나라 4/12). 신규 카페 `osaka:rikuro-fika`(리쿠로 카페 피카, 2026-09-24 오픈)를 공식 공지로 추가했다. OSM 관광·쇼핑 1,224곳을 더해 활성 15,713곳이 됐다.
- **알고리즘**: `src/discoverySocial.ts`가 120일 창, 최근성 35·독립 발행처 20·언급 증가 15·플랫폼 다양성 10·정확성 10·확인된 반응 10, 값 없는 지표 분모 제외, 광고 감점, URL/외부 ID/제목 중복 제거, MMR λ=0.6을 적용한다. 반응 값이 없어 전부 `최근 소개`이고 Google 리뷰 수는 쓰지 않는다.
- **UI**: `src/SnsTrend.tsx`가 8개 요구 콘텐츠를 9개 섹션(현지 매체 별도)으로 보여 준다. 4:5 카드 가로 레일, 주제/종류 필터, 원본 링크·확인일·저장·일정 추가, 전체보기, Commons WebP 7장. `TripHome` 커버 아래에 배치했고 quota 차단 시 합성 ID+좌표로 일정 추가한다.
- **검증**: `npx tsc --noEmit` 0, `npm test` 164/164, `npm run build` 성공, `trip-discovery.spec.ts --project=desktop` 1/1. 임시 SNS E2E에서 9개 섹션, 후쿠타로 1건, 신상 카페, 390/673 가로 넘침 0, quota 일정 추가, Google 요청 0. 전체 `flow.spec.ts`는 기존 TripHome 기대값 불일치로 통과로 세지 않았다.
- **한계**: Instagram·TikTok·네이버 자동 수집 불가, YouTube 조회수·좋아요 없음, SNS 13곳뿐, 원격 Supabase·배포·실제 Fold 미검증.
- **갱신**: `wiki/concepts/sns-trend-discovery.md`(신규), `wiki/features/trip-home.md`, `wiki/concepts/recommendation-pipeline.md`, `wiki/concepts/recommendation-data-sources.md`, `wiki/overview.md`, `wiki/index.md`, `wiki/issues.md`, `wiki/log.md`.

## [2026-11-29] ingest | 트리플 기반 디자인 시스템 v5와 전체 UI 재설계

- **문제**: 기능 추가 과정에서 `styles.css`가 1,700줄 이상으로 커지고 화면마다 임의 hex, 다른 버튼 높이·카드 반경·모달, 중복 내비게이션 마크업이 생겼다. 트리플 도시 홈의 콘텐츠 우선 구조와 흰 배경·파란 액션의 인상은 유지되지 않았다.
- **레퍼런스 분리**: 2020년 도시 홈 분석 4편을 주 UX 기준으로, 2025 공식 개편(triple.guide/intro·야놀자 보도자료)은 콘텐츠 탐색 참고로만, 2026 `oh-my-design` 관측값은 방향 참고(공식 토큰 아님)로 분리했다. 앱스토어·YouTube·SNS·블로그 스크린샷은 구조·비율 보조 근거로만 썼고, 픽셀 측정·로고·콘텐츠 복제는 하지 않았다 → [트리플 레퍼런스](concepts/triple-ui-reference.md).
- **토큰**: `src/design-tokens.css`에 색·타이포·4px 간격·반경 4/8/12/16/20/pill·컨트롤 36/44/52/56·레이아웃·그림자·모션을 정의하고 `styles.css` 상단에서 import했다. `#368FFF`(흰 글자 3.22:1)는 브랜드 면적 전용, 액션 `#1F6FE5`(4.70:1), 파란 글자 `#0B57C2`(6.65:1), muted `#686E75`(5.15:1), 컨트롤 경계 `#8A929B`(3.15:1)로 보정했다. `#7E848A`는 작은 글자에 쓰지 않는다.
- **공통 컴포넌트**: `src/ui/index.tsx`에 Button·IconButton·BottomNavigation·Header·SectionTitle·PlaceCard·PlaceList·FilterChip·SearchInput·EmptyState·Toast·Modal·BottomSheet를 만들고 `src/ui-system.css`로 화면 레이어를 통일했다. App·TripHome·Editor·SnsTrend·Vault·Explore·TripDiscovery·Sheet에 적용했다.
- **화면 수정**: 320px 홈 헤더 잘림, 390px 편의점 좌우 거터·헤더 잘림, 1280px 빈 보관함 버튼 세로 늘어남, 상단 `저장됨` 배지가 화면을 가리던 문제, SNS `전체`+`모든 종류` 중복 active를 고쳤다. 1024px+ 홈은 하단 내비 대신 헤더 `보관함` 링크를 써서 2560px에서 내비가 화면 전체를 가로지르지 않게 했다. 599px 이하 편의점 헤더는 1열, 320~359px 상품과 필터 라벨·컨트롤은 1열이다.
- **거버넌스**: 루트 `DESIGN.md`를 단일 기준으로 작성하고 `AGENTS.md`에 7개 강제 규칙, `CLAUDE.md`·`FREEBUFF.md`에 요약을 추가했다. 특정 AI 모델·도구·프레임워크에 종속되지 않는다. Tailwind는 프로젝트에 없어 새 의존성을 추가하지 않고 CSS Variables를 썼다.
- **자동 검증**: `scripts/check-design.mjs` + `npm run design:check`가 필수 토큰 40개, Canvas 팔레트 미러, 대비 9쌍, raw 색상 0, 공통 UI import, 중복 컴포넌트 0, 문서 거버넌스, 브레이크포인트를 검사한다. `tests/e2e/design.spec.ts`는 로그인 8개 폭 + 인증 홈/여행 홈 8개 폭 + 일정/탐색/보관함 390/1280으로 **30개 baseline**을 관리하고, `.github/workflows/design-check.yml`이 design:check·tsc·unit·build·로그인 visual을 실행한다.
- **검증**: 디자인 변경 시점에 `npx tsc --noEmit` 0, `npm test` 164/164, `npm run build` 성공(14 routes), `npm run design:check` PASS(8 passed, 1 warning: brand 3.22:1 의도), 로그인 visual 8/8, 인증 visual 2/2. 320/390/673/841/1024/1280/1440/2560의 홈·여행 홈과 320/390/673/1280/2560의 일정·탐색·보관함·편의점 실제 캡처 36장에서 `scrollWidth == viewport`였다. 전후 캡처와 조건·한계는 [디자인 v5](artifacts/design-v5/README.md).
- **동시 편집 주의**: 디자인 검증 뒤 같은 작업 트리에서 다른 세션이 `src/logic.ts`·`src/Sheet.tsx`·`src/convini.ts`의 쇼핑 타입·함수를 수정해 최종 `tsc`가 `shopAmount`·`shopGroups`·`ShopItem` 불일치로 실패했다. 이번 디자인 변경이 만든 오류가 아니며 해당 파일을 되돌리지 않았다. 15:33 재확인에서 디자인 계층 `design:check`·`wiki:check`는 PASS였고 전체 `tsc`는 실패, `npm test`는 119/122였다. 최종 상태는 [디자인 시스템](features/design-system.md) §9와 [이슈](issues.md)에 기록했다.
- **한계**: 실제 Galaxy Z Fold·태블릿·다른 브라우저 미검증, GitHub Actions 미실행, 2020 트리플 공식 픽셀 토큰 미확정, 원격 Supabase/Vercel 미검증. Visual Regression은 사진·지도를 마스킹해 레이아웃만 비교한다. 일정 캡처의 지도 타일은 할당량 회복 뒤 320/390/673/1280/2560을 다시 캡처해 실제 타일이 보인다.
- **갱신**: `DESIGN.md`(신규), `AGENTS.md`, `CLAUDE.md`, `FREEBUFF.md`, `README.md`, `package.json`(design:check·design:visual script), `src/app/layout.tsx`(ui-system.css·themeColor), `src/design-tokens.css`(신규), `src/ui-system.css`(신규), `src/ui/index.tsx`(신규), `src/designPalette.ts`(신규), `src/styles.css`, `src/App.tsx`, `src/Cover.tsx`, `src/TripHome.tsx`, `src/Editor.tsx`, `src/SnsTrend.tsx`, `src/Vault.tsx`, `src/Explore.tsx`, `src/TripDiscovery.tsx`, `src/Sheet.tsx`, `src/PlaceDetail.tsx`, `src/exportImage.ts`, `src/image.ts`, `src/logic.ts`(DAY_COLORS), `scripts/check-design.mjs`(신규), `tests/e2e/design.spec.ts`(신규), `tests/e2e/design-mask.css`(신규), `tests/e2e/design.spec.ts-snapshots/`(30개), `.github/workflows/design-check.yml`(신규), `wiki/features/design-system.md`(신규), `wiki/concepts/triple-ui-reference.md`(신규), `wiki/artifacts/design-v5/README.md`(신규), `wiki/index.md`, `wiki/overview.md`, `wiki/issues.md`, `wiki/features/{trip-home,explore-home,vault-map,convini-guide}.md`, `wiki/log.md`.

## [2026-11-29] ingest | 추천 파이프라인 미해결 항목 후속 (타일 수집·본문 검증·커서 페이지·평가)

- **문제**: 이전 파이프라인은 Overpass 대형 bbox 502, 80m 병합 99건의 오병합 미감사, HTTP 200 만으로 근거 통과, API 300 상한, SNS/신상/인기 근거의 화면 미연결, 품질 지표 부재가 남아 있었다.
- **수집**: `src/discoveryOsm.ts`에 `splitCityBbox`/`splitBbox`(0.04° 타일), `splitOverpassQuery`, `decideOverpassRetry`(Retry-After·지터·400 비재시도), `parseOverpassEndpoints`(공식 공개 allowlist), `decideOsmMerge`(지점명·주소·연락처 충돌 시 미병합), `classifyMergeAudit`, OSM 태그 기반 `address`/`openingHours`/`phone`/`brand`/`closed` 추가. `scripts/collect-discovery.mjs`는 순차 타일 요청·체크포인트 재개·성공 타일만 upsert·부분 실패 `partial` run. `scripts/audit-discovery-merges.mjs`는 DB 쓰기 없는 병합 감사 보고서.
- **근거 검증**: `scripts/curate-discovery.mjs`가 근거마다 `placeName`+`mustContain`(1~3개)을 요구하고 `scripts/curateVerify.mjs`의 `pageText`/`matchesEvidenceContent`로 HTML 본문 문자열을 확인한다. 401/403·HTTP 200만으로 통과하지 않는다.
- **API·화면**: `buildDiscoveryFeed`에 커서 페이지네이션(`encodeDiscoveryCursor`/`decodeDiscoveryCursor`)과 sns/trending/new 3섹션 추가. `trending`은 최근 120일 독립 발행처 2곳+ 또는 30일 이내 실측 반응이 있을 때만, `new`는 DB `opened_at` 확인 장소만. `/api/v1/discovery?category=&cursor=` 부분 응답, `loadDiscoveryPage`/`appendDiscoveryPage`, `CurationTabs`의 다음 페이지 버튼, NOW 챕터의 DB 우선·정적 폴백.
- **평가**: `data/eval/gold-set.json` 61행(tune 30/holdout 31, place_key 분리), `scripts/eval-discovery.mjs`가 분류·매칭·오병합 추정·P@K/NDCG@K·중복노출·다양성·검증률·lexical 대비 가중·MMR λ 0.4/0.6/0.8 비교. 보고서 `wiki/artifacts/recommendation-eval/`.
- **검증**: 추천 단위 22/22, E2E desktop/mobile 4/4(여행 홈 + 커서 페이지네이션), `design:check` PASS(8/1 warning), `git diff --check` PASS. 오사카 초기 payload 167,477→61,173 bytes(63.5% 감소, 로컬 실측). Overpass 공개 인스턴스 2곳 1타일 실요청은 모두 20초 타임아웃으로 전체 수집 성공률 미확인. 당시 전체 `npm run check`/`build` 는 다른 세션의 쇼핑 리팩터 잔여 오류로 실패했으나 최종 재확인에서는 통과(아래 항목).
- **갱신**: `src/discoveryOsm.ts`, `src/discoveryOsm.test.ts`, `src/discoveryBuild.ts`, `src/discovery.test.ts`, `src/app/api/v1/discovery/route.ts`, `src/lib/discovery.ts`, `src/TripDiscovery.tsx`, `src/TripHome.tsx`, `scripts/collect-discovery.mjs`, `scripts/audit-discovery-merges.mjs`, `scripts/curate-discovery.mjs`, `scripts/curateVerify.mjs`, `scripts/curateVerify.test.mjs`, `scripts/eval-discovery.mjs`, `data/eval/gold-set.json`, `tests/e2e/discovery-pagination.spec.ts`, `tests/e2e/trip-discovery.spec.ts`, `.gitignore`, `wiki/concepts/recommendation-pipeline.md`, `wiki/index.md`, `wiki/artifacts/recommendation-eval/{README,report.md,report.json}`.
- **근거**: 파일 경로 위, `wiki/artifacts/recommendation-eval/report.md`, E2E 실행 로그. 커밋·푸시·배포·원격 DB 변경 없음.

## [2026-11-29] ingest | 현지 매체·수상 근거 실검증 입력 추가

- **원인**: 기존 큐레이션은 HTTP 상태만으로 근거를 넘길 수 있어, 추천 근거가 실제 장소·주장을 뒷받침하는지 재확인할 필요가 있었다. 타베로그 수상 페이지와 SNS API는 접근·자격 문제로 근거를 만들 수 없었다.
- **수집**: Lmaga.jp 기사 12건과 오사카 관광국 공식 가이드 1 URL을 실제 GET해 제목·발행일·본문을 확인했다. 발췌는 최대 89자로 출처명·URL과 함께 기록했다. 신규 9곳은 OSM/Nominatim에서 좌표를 받았고 Overpass 타임아웃 대신 초당 1건 페이스로 조회했다.
- **결과**: `data/curation/verified-media-2026-11.json` 12 place 항목(evidenceOnly 3 + full 9)/근거 13건, `data/curation/verified-award-2026-11.json` evidenceOnly 1/근거 1건. 오사카 7·교토 3·나라 4, local 6·new 4·queue 2·budget 1·award 1. 타베로그 403·404, SNS 키 없음, 웹 검색 취소, 범위 밖·좌표 미확인 후보는 제외 사유를 기록했다.
- **검증**: `scripts/curateVerify.mjs`로 `placeName`+`mustContain` 14건 전부 본문 일치를 확인하고, `npm run discovery:curate -- --file <각 파일>` dry-run에서 오류·경고 0(9 places/13 evidence, 0 places/1 evidence)을 받았다. `--apply`·커밋·푸시·배포 없음.
- **한계**: publishable key의 `42501` 오류와 service role 키 부재로 DB place_key 직접 열거는 실패해 evidenceOnly는 기존 소스 기반으로 판단했다. 수상 근거에 연도·부문 없음, 시설 수준 좌표 6곳, 원격 DB 미반영.
- **갱신**: `data/curation/verified-media-2026-11.json`, `data/curation/verified-award-2026-11.json`, `wiki/sources/verification-notes-2026-11.md`(신규), `wiki/concepts/recommendation-data-sources.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] ingest | 검증 근거 로컬 DB 반영과 최종 확인

- **원인**: 직전 항목은 dry-run까지만 기록했지만, 목표인 “신규 추천 데이터가 추천 화면에 표시되는 것까지 확인”을 위해 로컬 Supabase 반영이 필요했다. 직전 항목의 “`--apply` 없음”은 dry-run 시점 기준이며 이 항목으로 갱신한다.
- **반영**: `.env.local` 에 service role 키가 없어 `npx supabase status -o env` 의 로컬 키를 조달했다. `scripts/curate-discovery.mjs`에서 apply 검증을 DB 연결 확인보다 먼저 하도록 순서를 고쳐(실제 저장 후 잘못된 성공 메시지가 나오던 문제 제거) 두 파일을 `--apply` 했다. `discovery_runs` 에 `curation` 2건 `status=ok`. 카탈로그 15,713→15,722곳, 근거 424→437행.
- **화면 확인**: `buildDiscoveryFeed` 로 신규 3곳(`osaka:hanaza`, `kyoto:kameya-yoshinaga`, `nara:hanana-kumagashi`)이각각 `local` 섹션에 들어가고 순위 6/6/5로 전체보기에서 근거 문구와 함께 노출됨을 확인했다. 첫 페이지 미리보기(12곳)보다 낮은 순위라 기본 화면이 아니라 전체보기에서 보인다.
- **지표 갱신**: `npm run discovery:report` 재실행 — 오사카 10,627/276/246, 교토 4,337/124/110, 나라 758/37/18(카탈로그/근거/추천). 미리보기 중복률 세 도시 모두 0. `scripts/eval-discovery.mjs` 재실행 — 골드셋이 고정라 분류 지표는 이전과 동일(holdout micro P=0.5750 R=0.7419 F1=0.6479, 장소 매칭 1.0).
- **검증**: 추천 단위 23/23(커서 테스트의 key 기대값 오타 `osaka:p10`→`p10` 수정), E2E 재실행, `design:check` PASS(8/1 warning), `wiki:check` PASS, `git diff --check` PASS.
- **최종 검증 재확인**: `npm run check` 통과(design:check 8/1 warning, `tsc --noEmit` 0, `npm test` **168/168**), `npm run build` 통과(14 routes), E2E 4/4, `wiki:check`/`git diff --check` PASS. 작업 중반에 보이던 쇼핑 리팩터 잔여 오류는 최종 시점에 해소돼 있었다.
- **뷰포트 실측**: Chromium 헤드리스 로그인 세션에서 320/390/673/841/1024/1280/1440/2560 × 오사카·교토·나라 24조합의 `scrollWidth == clientWidth` 확인(가로 넘침 0), 카드 5~16개. 673px 는 폴더블 내부 폭 에뮬레이션이며 실기기는 미검증.
- **한계**: 원격 DB·마이그레이션·커밋·푸시·배포 없음. 실제 브라우저 뷰포트 재캡처·Galaxy Z Fold 실기·Overpass 전체 수집 성공률은 미확인.
- **갱신**: `scripts/curate-discovery.mjs`, `src/discovery.test.ts`, `tests/e2e/trip-discovery.spec.ts`, `wiki/concepts/recommendation-pipeline.md`, `wiki/sources/verification-notes-2026-11.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] ingest | 포트폴리오 덱 v4 — 현재 UI·최적화 엔진 기준 재제작
- **무엇을**: `.portfolio-local/portfolio/` (gitignore)의 덱을 13장으로 재제작. 여행 홈 IA 재설계(51ab77b)로 화면이 바뀌어 데모 계정으로 다시 캡처(`capture.mjs`, 새 `capture2.mjs`: 일정·도구·맛집·가이드). 여행 홈 소개 1장 추가.
- **엔진 재작성 반영**: 2026-11-28 `optimizer.ts` 가 순서 재배치 전용으로 바뀌어 시간창·종료 초과 지표가 사라짐 → v3 의 시간대 295→237, 17→4 수치 폐기. `bench-realistic.mjs` 로 재측정: 하루 4/6/8곳 거리 절감 중앙값 2.4/7.7/10.4%, 늘어난 경우 0/100(시뮬레이션, 직선거리). 근사해 평균 Gap 0.03%(`bench:optimizer`).
- **검증 수치(2026-11-29)**: `npm test` 169/169(최적화 18), `test:rls` 13/13, `tsc` 오류 2건(`src/discovery.test.ts` 타입 추론, 이 작업 범위 밖), PPTX validate 통과, Keynote 렌더로 겹침 확인.
- **미확인**: 장소 상세·지도 검색 캡처(검색 버튼 이름이 바뀌어 `capture.mjs` 해당 단계 실패), Playwright e2e 미실행.

## [2026-11-29] ingest | 포트폴리오 덱 v5 — 추천·적응형·회고 추가, 포맷 조사 반영
- **조사**: 위키·코드 전수 분석으로 덱에 없던 항목을 선별(추천 파이프라인, 적응형 레이아웃, 번역·Hot Pepper·편의점·디자인 시스템·성능 지표). 유행 포맷은 웹 조사(한국 커뮤니티·Wishket·Brunch 등 일부만 본문 확인, 인스타·Threads는 미확인)에서 근거가 있는 규칙만 적용: 결론형 제목, 슬라이드당 스크린샷 1~2장, 문제→원인→판단→결과, 전후 수치+등급, 부록 분리, PDF 동시 제출. 색·폰트 수 규칙은 근거를 못 찾아 기존 디자인 토큰 유지.
- **덱 변경**: 18장. 신규 — 추천 3장(데이터 원천 분리, 근거·정렬, 평가·한계), 적응형 레이아웃(840px 지도 420→491px), 회고(구현 도구·되돌린 결정·재확인). 저장·검증·한계는 부록으로 이동. 요약에 역할·스택 추가.
- **수치 기준**: 추천 평가는 `wiki/artifacts/recommendation-eval/report.md`(holdout F1 0.66), 카탈로그·근거 행 수는 문서마다 DB 시점이 달라(437행 vs 1,731행) 덱에는 행 수를 쓰지 않았다. 운영 DB 미적용이라 '운영 반영'이라 쓰지 않음.
- **미확인**: 장소 상세·지도 검색 캡처, Playwright 전체 흐름, 실제 폴더블 기기. 회고 장의 'AI 도구 사용' 문장은 커밋 공동 작성자 표기에 근거했으며 사용자 확인이 필요하다.

## [2026-11-29] ingest | SNS 수집 보강 — YouTube Data API 검색 + Instagram 게시물 임베드 + 워크플로 prod 환경
- **발견**: GitHub 에 `discovery-collect` 워크플로가 있었지만 secret 이 없고 실행된 적이 없었다. 사용자가 `prod` **환경** secret 에 SUPABASE_URL/SERVICE_ROLE_KEY 를 등록했으나 job 에 `environment: prod` 가 없어 읽히지 않을 상태였다 → 선언 추가.
- **조사 결론**: Instagram 검색·해시태그는 iframe 불가·공식 목록 API 는 개인에게 비현실적·스크래핑 금지. 공식 oEmbed 는 고른 게시물 1건 표시만, 저장 금지. 대체 수집원은 YouTube Data API(조회수 포함, 30일 TTL), 네이버는 저장 약관 불확실로 보류.
- **구현**: `youtubeVideosToEntries`(+테스트), `collect-social.mjs` 의 `youtube-search` 소스와 30일 TTL 삭제, `sources.json` 질의 10개, `src/instagram.ts`·oEmbed 라우트·`InstagramEmbed.tsx`(+테스트 3건, 총 단위 173/173), `YOUTUBE_API_KEY` 환경변수.
- **검증**: `npm run check` 통과(tsc 0, 173/173), `npm run build` 통과(`/api/v1/instagram-embed` 포함), 수집 스크립트 문법 검사. **미검증**: 실제 YouTube API 호출, 실제 Instagram 게시물 oEmbed, 워크플로 수동 실행.
- **남은 일(사용자)**: `prod` 환경에 `YOUTUBE_API_KEY` secret 등록, `INSTAGRAM_POSTS` 에 고른 공개 게시물 URL 추가, 워크플로 main 반영 후 수동 실행.

## [2026-11-29] ingest | 수집 스크립트 키 점검 추가 — Actions 첫 실행 'permission denied for table discovery_runs'
- **증상**: `discovery-collect` 첫 실행이 OSM 수집 첫 쓰기(`discovery_runs` insert)에서 `permission denied for table discovery_runs` 로 실패(2회 재실행 동일).
- **원인 판단(미확정)**: 마이그레이션은 `anon`·`authenticated` 쓰기만 회수하고 `service_role` 은 건드리지 않아, 키가 service_role 이 아닌 경우(anon/publishable 키를 `SUPABASE_SERVICE_ROLE_KEY` 에 넣음)가 가장 유력하다. 사용자의 실제 키 값은 확인하지 못했다. 다른 가능성: 운영 DB 에서 service_role 테이블 권한 누락(`grant all … to service_role` 로 해결).
- **변경**: `scripts/lib/supabaseKey.mjs` 추가, `collect-discovery/spots/social` 시작 시 프로젝트 호스트와 키 종류(JWT role·sb_secret·sb_publishable)만 출력하고, 쓰기 권한이 없는 키가 확실하면 즉시 중단한다. 키 값은 출력하지 않는다. 가짜 키 2종으로 중단 동작 확인.
- **미검증**: 실제 운영 키로 실행, 권한 누락 가설.

## [2026-11-29] ingest | discovery-collect 분리 — Overpass 502/504·시간 초과로 20분 넘게 걸리던 문제
- **증상**: 키 문제 해결 후 첫 실행이 OSM 단계에서 Overpass 공개 서버 3곳의 502/504·시간 초과를 반복하며 20분 넘게 진행, 뒤 단계(SNS·YouTube)는 시작도 못 함(OSM 단계가 실패하면 이후 단계가 건너뛰어지는 구조).
- **직접 측정(로컬, 2026-11-29)**: User-Agent 없이 호출하면 overpass-api.de 가 406. UA 를 붙이면 도심(난바) 0.02° 타일 1개가 44초에 391KB 로 성공 → 서버가 느린 날이라 0.04° 타일(면적 4배)은 요청 제한시간 안에 끝나지 못한다. 스크립트는 UA 를 이미 보낸다.
- **변경**: 워크플로를 `social`(매주, 20분 상한)과 `osm`(매월 또는 수동 입력 `osm`, 45분 상한)으로 분리. OSM 은 타일 0.02°·시도 3회·`DISCOVERY_RESUME=1`, `data/checkpoints` 를 actions/cache 로 이어받아 상한에 끊겨도 성공 타일은 재요청하지 않는다.
- **미검증**: 변경한 워크플로의 실제 실행, 0.02° 타일 전체(도시 합계 약 150타일 추정, 시간 미측정), 운영 DB 에 카탈로그가 이미 있는지.

## [2026-11-29] ingest | Instagram 근거 프로세스 구축 — 사람이 고른 게시물 큐 → oEmbed 임베드 확인 → DB 근거 → 팝업
- **방법**: `/ecc:dev-team` 4역할(PM·Architect·Dev·QA) 검토. 합의: Instagram 은 발견이 아니라 큐레이션 근거 도구, (b) 큐 기반만 구축, (a) 공식 계정 링크는 보유율 측정 전 보류, (c) 작업 시트는 병목일 때만. 표현은 '트렌드'가 아니라 '직접 고른'.
- **구현**: `src/instagram.ts` 재작성(허용 목록 제거 → DB 근거 기준), `scripts/curate-instagram.mjs`(+`npm run discovery:instagram`, 워크플로 social job 단계), `data/social/instagram-queue.json`(빈 큐), 임베드 라우트가 DB 근거 조회, `/api/v1/discovery` 에 `instagram`, 섹션 문구 변경. 단위 175/175(Instagram 5건), tsc 0, 빌드 통과.
- **약관 경계를 코드로 고정**: 저장 필드 화이트리스트 테스트, oEmbed 응답 본문 비저장, 광고 표시는 사람이 적고 true 면 저장 안 함, 근거 삭제 경로(큐에서 제거).
- **미검증**: 실제 oEmbed 응답·embed.js, 스크립트의 운영 DB 실행, 근거가 실제로 쌓였을 때의 화면.

## [2026-11-29] ingest | LLM 위키 정리 — 수집 워크플로 운영 페이지·색인·이슈 갱신
- **추가**: `concepts/discovery-collect-operations.md`(환경 secret, job 분리, 키 점검, Overpass 실측, 첫 실행 결과, 한계, 사용자 할 일).
- **갱신**: `index.md`(새 페이지, SNS 요약에 YouTube API·Instagram 큐 반영), `concepts/recommendation-pipeline.md`(워크플로 주기 문구), `issues.md`(해결 2건·미해결 5건 추가, YouTube 반응 지표 항목에 구현 상태 표기). 앞선 작업 기록(YouTube API·Instagram 프로세스·키 점검·워크플로 분리)은 각 작업 때 `log.md` 와 `sns-trend-discovery.md` 에 남겨 두었다.
- **미확인**: 운영 DB 카탈로그 규모, 변경한 워크플로의 OSM 실행, 실제 YouTube·Instagram 호출.

## [2026-11-29] ingest | 추천 데이터 목표 달성 — 공식 4종·GLT 한국어·나라 OSM 부분 수집·최종 검증

- **문제**: 도시 추천 300/200/100과 주요 카테고리 20곳 목표, 근거 없는 SNS/트렌드/신상, Overpass 실패, 300곳 상한·초기 payload, Gold 평가, 운영 화면 검증이 남아 있었다. 기존 디자인·구현은 다시 만들지 않았다.
- **공식 출처**: 미쉐린 일본어 가이드 536곳(오사카 245·교토 253·나라 38), 나라현 공식 여행 가이드 API 84곳, 교토시 공식 PDF 57곳(시 외 23곳 제외, 34곳 반영), 오사카 관광국 공식 가이드 27곳(시 외 2곳 제외, 25곳 반영). 합계 **672개 장소 행·1,264개 근거 행**(신규 605, 기존 보강 67)을 `data/curation/official-lists-2026-11.json`에 만들고 로컬 Supabase에 `--apply`했다.
- **한국어 보조 출처**: GOOD LUCK TRIP 한국어 오사카 맛집 32선 15 pins·21 rows와 디렉터리 21 rows에서 **31개 근거 행(22곳 신규)**을 저장했다. `korean` 카테고리는 오사카 23·교토 10·나라 1 = 34곳이 됐다. 원문 HTML·JSON은 `data/curation/sources/originals/`에 보관하고 `SHA256SUMS`에 해시를 추가했다.
- **Overpass**: 나라 6타일을 실제 수집해 2타일 성공(84 elements, 79곳 저장)·4타일 504/502 실패, run `partial`, 체크포인트 `data/checkpoints/discovery-nara.json`, 기존 데이터 보존을 확인했다. 성공 타일을 재요청하지 않는 `DISCOVERY_RESUME=1` 경로도 실제 실행했다.
- **DB 최종값**: 활성 카탈로그 **16,350곳**(오사카 10,896·교토 4,594·나라 860), 근거 **1,731행**, 화면 추천 **1,070곳**(536/401/133). 카테고리(오사카/교토/나라): local 31/41/87, korean 23/10/1, queue 3/1/3, award 246/255/38, budget 251/256/88, table 234/99/9, sns 7/3/4, trending 6/1/2, new 2/1/0.
- **API·성능**: PostgREST 1,000행 상한을 API·report·eval의 evidence Range 조회로 수정하고, 커서 비교를 `compareTuple(...) > 0`으로 고쳤다. 초기 커서 페이지 payload는 오사카 99,729·교토 77,641·나라 55,066 bytes로 같은 도시 300-limit 전체(639,995/533,026/201,498) 대비 **84.4%·85.4%·72.7% 감소**했다. 로컬 Node 측정이다.
- **평가**: `scripts/eval-discovery.mjs` 최신 실행은 골드 61행, evidence 1,731·active 16,350 기준. tune micro P=0.6136 R=0.9000 F1=0.7297, holdout micro P=0.5897 R=0.7419 F1=0.6571, 장소 매칭 61/61, 메인 미리보기 중복 0, 오병합 추정 0/20. macro NDCG@10은 tune 0.3501·holdout 0.1474, 어블레이션 lexical 0.3539 vs source_weighted 0.3234(tune). SNS 전용 미리보기 중복은 0.5455/0.6364/0.5484로 남았다.
- **화면 검증**: 로컬 Supabase·Next dev 3010의 테스트 계정에서 Chromium 390×844로 오사카 6탭 `31/23/3/246/251/234`, attribution `수집 후보 10,896곳 · 근거 확인 541곳`, `한국인 여행객` `전체보기 23`·카드 3장, 콘솔 오류 0을 확인했다. 비로그인 API는 `/login` 307이다.
- **검증**: `npm run check` 통과(design 8 passed/1 warning, `tsc --noEmit` 0, `npm test` **175/175**), `npm run build` 통과(Next.js 16.4.6, 14 routes), `npm run wiki:check` 통과, `E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test tests/e2e/trip-discovery.spec.ts tests/e2e/discovery-pagination.spec.ts` desktop/mobile **4/4**.
- **문서 갱신**: `data/curation/sources/README.md`(GLT·최종 수치·원문 한계), `wiki/concepts/recommendation-pipeline.md`(데이터 표·payload·평가·검증·한계), `wiki/index.md`, `wiki/features/trip-home.md`, `wiki/log.md`.
- **미해결·한계**: YouTube Data API·네이버 블로그 검색·Instagram/TikTok 자동 수집 자격이 없어 `sns`·`trending`·`new`는 20곳 목표 미달이다. queue는 3/1/3, korean 교토·나라는 10/1이다. 운영 Supabase·Vercel·실제 Galaxy Z Fold는 미검증이고, 99건 병합 원본 스냅샷도 없다. Overpass는 6타일 중 4타일이 실패해 전체 성공률을 확정하지 못했고, 미쉐린 원문 HTML은 CloudFront WAF 403/202로 재다운로드할 수 없어 파싱 JSON만 남겼다. 커밋·푸시·배포·원격 DB 변경은 하지 않았다.
- **근거**: `data/curation/official-lists-2026-11.json`, `data/curation/korean-glt-2026-11.json`, `data/curation/korean-glt-catalog-2026-11.json`, `data/curation/sources/{README.md,SHA256SUMS,originals/}`, `data/checkpoints/discovery-nara.json`, `wiki/artifacts/discovery-merge-audit-nara.json`, `wiki/artifacts/recommendation-eval/{report.md,report.json}`, 실행 로그.

## [2026-11-29] ingest | Google API 장애와 무관한 일정·마커 — 스냅샷 계층·FreeMap·backfill
- **문제**: Google Maps API 일일 한도를 넘기면 저장 일정의 이름·마커·상세가 사라졌다. 원인은 ①`itinerary_items`에 Place ID만 저장하고 이름·좌표를 Google에서 다시 받던 구조 ②`google_place_coords`의 30일 TTL ③지도 렌더러의 Maps JavaScript 의존 ④일정 진입 `ensure()` 자동 GetPlace ⑤편집기 도시명 Text Search 자동 폴백 ⑥`custom:` 장소 매핑 제외였다.
- **데이터 분리**: `place_snapshots`(사용자별 이름·주소·좌표·카테고리, source는 OSM·Geoapify·user·curated·import만)를 추가했다. Google source는 DB CHECK·앱 검증 모두 거부한다. Google 좌표는 기존 30일 `google_place_coords`에만 남긴다. `places`·`itinerary_items`·`stays`는 사용자 일정의 영구 데이터로 유지했다.
- **조회**: 일정·보관함 진입은 `seedPlaces()`로 저장 값만 사용하고, `snapshotOf()`가 이름·좌표를 동기 제공한다. 부가 정보는 상세 카드의 명시적 `Google 정보 불러오기`만 GetPlace를 호출한다. `ensure()` 자동 호출과 도시명 Text Search 폴백을 제거했다.
- **지도·장애 UI**: `FreeMap.tsx`가 OSM 래스터 타일로 일차 핀·숙소·클러스터·내 위치·동선을 그린다. Google SDK가 없어도 마커를 만들고, 10초 로딩 타임아웃으로 무한 대기를 막는다. 한도 소진 시 사진·평점·리뷰만 숨기고 `일부 최신 장소 정보를 불러올 수 없어요. 저장된 일정은 정상적으로 이용할 수 있어요.`만 표시한다.
- **복구**: `20261129170000_place_snapshots.sql`이 custom 복사, 유효 Google 좌표 100m 내 OSM 매칭, 별칭 이름만 저장을 한다. 앱은 자체 추천 장소의 빈 좌표를 `mergeSnapshotSeed()`로 보완하되 기존 이름·주소·좌표는 덮어쓰지 않는다. 로컬에서 츠텐카쿠·카이유칸·하루카스 300의 빈 좌표가 채워졌고, 확인된 출처가 없는 간사이 국제공항은 `지도 위치 미확인`으로 남겼다.
- **검증**: `npm run check` design 8 passed/1 warning, tsc 0, **182/182**. `npm run build` 성공(15 routes). 전체 Playwright **26 passed, 4 skipped**. `google-offline.spec.ts` desktop/mobile이 Google 전체 차단(429/403 포함)·새로고침·로그아웃·재로그인·새 browser context·673/841 폴더블 폭에서 저장 핀 2개·이름을 확인했고 `calls=[]`였다. 같은 스펙에서 좌표 2곳 동선 최적화가 `외부 API 호출 0회`로 계산되고, 장소를 2일차로 옮긴 뒤 새로고침에도 핀이 유지됐다. 데모 여행을 Google 차단 상태로 열어 FreeMap 핀 14/14, Google 0회를 확인했다. 로컬 DB audit: 일정 장소 142 참조, 이름 142, 좌표 107, Place ID-only 0, 이름 없음 0.
- **미검증**: 실제 Google 쿼터 소진·키 미설정·10초 타임아웃 실대기, 운영 Supabase/Vercel, 실제 Galaxy Z Fold, 좌표 보유 107건 전체의 한 화면 렌더. 동선 최적화는 2곳의 계산·모달까지만 확인했고 3곳 이상의 실제 순서 반전 적용은 별도다. OSM 공개 타일 의존과 운영 마이그레이션 미적용도 남았다. 429/403은 Playwright route로 모사한 값이다. 커밋·푸시·배포·원격 DB 변경은 하지 않았다.
- **근거**: `src/lib/placeSnapshot.ts`, `src/lib/placeSnapshotCache.ts`, `src/FreeMap.tsx`, `src/Editor.tsx`, `src/Vault.tsx`, `src/Sheet.tsx`, `src/places.ts`, `supabase/migrations/20261129170000_place_snapshots.sql`, `tests/e2e/google-offline.spec.ts`, `tests/e2e/flow.spec.ts`, `wiki/concepts/google-independent-schedule.md`.

## [2026-11-29] ingest | 지도 기본 POI 클릭 — OSM 래스터의 한계와 discovery_places 클릭 레이어

- **원인**: 기본 지도 `FreeMap`은 OSM **래스터 타일**을 `<img>`로 깐다. 타일 안의 난바파크스·음식점은 픽셀이며 DOM·클릭 이벤트·Place ID가 없다. 앱은 일정 핀·검색 결과·숙소 핀만 DOM 버튼으로 그렸고, 지도 장소를 상세로 바꾸는 `onPoi` 경로도 없었다. 상세 컴포넌트 부재가 아니라 **지도 장소 식별 데이터 부재**가 원인이었다.
- **SDK 조사**: Google Maps JavaScript는 `IconMouseEvent.placeId`와 `clickableIcons`(기본 true)로 POI 클릭을 지원하지만 현재 렌더러가 아니다. MapLibre는 `queryRenderedFeatures(point, {layers:['poi_label']})`로 벡터 feature를 읽는다. OSM 래스터·Leaflet 타일은 지도 클릭 좌표만 준다. 공식 문서 근거를 위키에 기록했다.
- **대안 구현**: `nearby_discovery_places` RPC(활성 `discovery_places`, 중심 거리순, bbox, 최대 120, `curated_place_ids` join)와 인증 API `/api/v1/nearby-pois`를 추가했다. `FreeMap`은 타일 위·일정 핀 아래에 `.fm-poi` 버튼을 그리고, `poiLayout`이 일정·검색·숙소 마커 상자를 피해 겹치지 않는 라벨을 최대 20개 배치한다.
- **식별·조회**: OSM `place_key`를 1순위, 확인된 `place_id`를 2순위, 없으면 `pinlog-poi:<place_key>` 대체 ID를 쓴다. 좌표는 표시·링크에만 쓰고 같은 건물의 다른 매장을 병합하지 않는다. 클릭 시 기존 `PlaceDetail`이 `minimal` 카드로 열리고, 저장 전 `places` 행·`place_snapshots(source='osm')`을 보장한다. 현재 일차 기본, 1~4일차 선택, 즉시 마커·새로고침 복원은 기존 `addFromMap` 경로를 재사용한다.
- **Google 절감**: POI 레이어·상세·저장·일정 추가 모두 Google 0회. 평점·사진·영업시간은 OSM 카탈로그에 없어 표시하지 않으며, 실제 Google ID가 없으면 `Google 정보 불러오기`도 숨긴다. 429/403에서도 지도·핀·POI는 유지된다.
- **검증**: `npm run check` design 8/1 warning, tsc 0, **192/192**. `npm run build` 성공(16 routes). 전체 Playwright **28 passed, 4 skipped**. POI E2E desktop/mobile 각 1/1: 난바 파크스·같은 복합시설 미술관 별도 상세, 반복 클릭 카메라 유지, 저장, 2일차 추가, 새로고침 복원, 673/841 Fold, Google 요청 0회. DB에 `pinlog-poi:osaka:osm-way-451572345` places 행과 `source=osm` 스냅샷 확인.
- **한계**: Google 지도 네이티브 POI 클릭은 기본 렌더러가 아니라 브라우저 검증하지 못했다. OSM 타일 자체는 여전히 클릭 불가. 라벨은 겹치지 않는 최대 20개만 그려 도심에서 일부 장소가 빠질 수 있고, OSM에 없는 장소·평점·사진·영업시간은 제공하지 않는다. `20261129180000_nearby_discovery_places.sql`은 로컬에만 적용. 실기기 Fold·운영 Vercel 미검증. 커밋·푸시·배포·원격 DB 변경은 하지 않았다.
- **근거**: `src/FreeMap.tsx`, `src/MapView.tsx`, `src/Editor.tsx`, `src/PlaceDetail.tsx`, `src/poi.ts`, `src/poiLayout.ts`, `src/lib/mapPois.ts`, `src/app/api/v1/nearby-pois/route.ts`, `supabase/migrations/20261129180000_nearby_discovery_places.sql`, `tests/e2e/google-offline.spec.ts`, `src/poi.test.ts`, `src/poiLayout.test.ts`, `wiki/concepts/map-poi-click.md`.

## [2026-11-29] ingest | 미쉐린·타베로그 선정 탭 — 1곳 폴백 원인·공식 목록 536건·필터

- **원인**: 운영 DB에 공식 목록 데이터가 없고 API 실패 시 정적 `SPOTS`로 폴백해 `osaka:fukutaro` 1곳만 보였다. 로컬 DB에는 미쉐린 536건·타베로그 검증 3건이 있었고 award 후보 계산도 정상이었다. 화면 코드가 아니라 데이터 적재 위치와 폴백의 문제였다.
- **데이터**: `data/curation/official-lists-2026-11.json` 미쉐린 536건(오사카 245·교토 253·나라 38). 오사카 빕 59·스타 78·셀렉티드 108, 교토 46·94·113, 나라 1·12·25. 타베로그는 약관 제6·8·9조의 복제·저장 제한 때문에 100곳을 크롤링하지 않고 기존 검증 3건(2025 라멘 WEST 교토 第一旭, 2026 찻집 교토 フランソア, 2025 오코노미야키 오사카 福太郎)만 유지했다. Tabelog Award 저장 행은 0.
- **구현**: `src/awards.ts`가 `claim`·`source_label`·URL에서 등급을 해석하고, `src/discoveryBuild.ts`가 award 후보 전체의 `awardFacets`를 먼저 계산한 뒤 `award`·`price`·`tag`·`area`를 서버 필터링한다. `budget` 근거의 `¥`~`¥¥¥¥`를 선정 카드 가격에 연결했다. `TripDiscovery`에 5개 칩·가격/음식/지역 select·공식 링크·빈 상태·서버 페이지네이션을 넣었다. Google Place ID가 없어도 `openSpot`이 `pinlog-...` 폴백으로 상세·저장·일정 추가를 연다.
- **정직성**: 미쉐린 2026, Tabelog Award 2026, 백명점 라멘 2025·오코노미야키 2025·찻집 2026만 최신 연도로 확인했다. 다른 음식 종류는 `최신 선정 미확인`, 과거는 `지난 선정`으로 표시한다. 셀렉티드는 별도 필터 없이 `전체`에만 포함한다.
- **검증**: `npm test` 198/198, `awards.test.ts`/`discovery.test.ts` 17/17. E2E `award-filters.spec.ts` desktop/mobile 2/2: 오사카 award 246, 빕 59, 스타 78, 백명점 1, Tabelog Award 0, 전체 `¥¥¥¥` 32, 빕 `¥` 20, `스시` 3, `키타` 31, 전체보기 10→20→다음 20곳 40, quota 상태 상세·저장·일정 추가·지도 이동. 전체 E2E는 2차 실행 30 passed/4 skipped(1차에서 기존 `google-offline` 모바일 1건이 로그인 직후 일시 실패, 단독·재실행 통과). 390/344px에서 가로 페이지 넘침 0, 필터 select 라벨 한 줄.
- **한계**: 운영 Supabase·원격 마이그레이션·배포는 하지 않았다. 타베로그 100곳 목표는 이용 권한 부족으로 미달이고 Tabelog Award·로고·선정 이미지·사진은 권한 확인 전 사용하지 않는다. 실제 Galaxy Z Fold·Safari는 미검증.
- **갱신**: `src/awards.ts`, `src/awards.test.ts`, `src/discoveryBuild.ts`, `src/discovery.test.ts`, `src/app/api/v1/discovery/route.ts`, `src/lib/discovery.ts`, `src/TripDiscovery.tsx`, `src/TripHome.tsx`, `src/curation.ts`, `src/ui-system.css`, `src/styles.css`, `tests/e2e/award-filters.spec.ts`, `package.json`, `wiki/features/trip-home.md`, `wiki/concepts/recommendation-pipeline.md`, `wiki/sources/verification-notes-2026-11.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-29] ingest | 사올 것 리스트 간소화 — 전체 가격 체크리스트·기존 수량 호환

- **변경**: 사올 것 화면에서 수량·가격 기준·소비세율·면세 가능 여부·환급 수수료·매장·구매일·사용 목적·통합 면세 카운터·환율 입력을 제거했다. `ShopItem`은 `text`·`done`·`price`(전체 구매 금액)·`memo`·`image`·`sourceUrl`·`sourceLabel`만 가진다. 상단은 전체 상품 가격 합계와 기존 `pinlog.fx.jpy100krw` 환율이 있을 때의 원화 보조만 표시한다.
- **데이터 호환**: `qty`·`price_mode`·`tax_rate`가 있는 기존 행은 `legacyShopTotal()`로 `(세금 포함 단가 또는 세액을 더한 제외가) × 수량`을 계산해 `price`로 읽는다. 예: 11,000×2 → 22,000. `db.ts` 매핑과 `validateState` 백업 검증이 같은 함수를 쓴다. 새 저장은 `price_yen`에 총액을 쓰고 나머지 이전 필드는 NULL로 둔다. DB 컬럼 삭제·데이터 변환 마이그레이션은 만들지 않았다.
- **정리**: `shopAmount`·`shopGroups`·`shopSummary`·`ShopGroup`·`ShopAmount`·`ShopSummary`·`TAX_FREE_MIN`·`ShopPriceMode`·`ShopUse`·`defaultUseFor`를 제거했다. `src/convini.ts`는 `shopItemOf(product)`·`appendProduct(trip, product)`로 단순해졌고 중복은 원본 링크 또는 상품명으로 판단한다. 편의점 상세의 `netProductPrice`는 카탈로그 표시용으로만 유지한다.
- **UI**: 폼은 상품명·가격(전체 금액, 선택)·메모·구매 완료·사진만. 목록은 왼쪽 체크박스, 이름·가격, 조건부 메모·썸네일, 취소선, 수정·삭제. 가격/메모/사진이 없으면 DOM 영역을 만들지 않는다. 사진이 없을 때 썸네일 grid 열도 만들지 않는다. 기존 `EmptyState`·`SearchInput`·`Del`·`Field`와 DESIGN 토큰만 썼다.
- **검증**: `npm run design:check` 8 passed/1 warning, `npx tsc --noEmit` 0, `npm test` **193/193**, `npm run build` 16 routes. `E2E_BASE_URL=http://127.0.0.1:3010 npx playwright test tests/e2e/shopping-list.spec.ts` desktop/mobile **2/2** — 사진·메모·가격 추가, 빈 영역 없음, 수정, 삭제, 완료 체크·취소선, 새로고침 유지, 원화 보조, 390/673/1280px 가로 넘침 0, 편의점 `담기` 저장. `npm run test:rls`는 시도했지만 `.env.local`이 가리키는 원격 Supabase의 publishable key가 `401 Invalid API key`로 거부되어 13건 모두 실행 전 실패했다(운영 데이터 변경 없음).
- **갱신 문서**: `DESIGN.md`, `docs/database.md`, `wiki/features/shopping-list.md`, `wiki/features/convini-guide.md`, `wiki/concepts/data-model-and-rls.md`, `wiki/concepts/japan-tax-free-calculation.md`, `wiki/index.md`, `wiki/issues.md`.
- **한계**: 실제 Galaxy Z Fold·Safari 실기기 미확인. 1억 엔 CHECK 상한과 이전 단가×수량 총액의 예외는 그대로다. 세금·면세 계산은 사올 것에서 제거됐고, 공식 제도는 개념 페이지에 기록만 남겼다.

## [2026-11-29] ingest | 지도 POI 벡터 전환·무료 조회·동적 표시·전체 검증

- **렌더러 전환**: 기본 지도를 OSM 래스터 `FreeMap`에서 **MapLibre GL JS 6.20 + OpenFreeMap Liberty**로 바꿨다. 기존 `MapProps`·`.fm-pin`·`.fm-poi`·`onView` 계약은 유지하고 `VectorMap` 내부만 교체했다. worker는 `public/maplibre/maplibre-gl-worker.mjs`로 복사하며 `predev`/`prebuild`가 수행한다. WebGL2 실패 시 래스터 폴백.
- **타일 실검증**: Liberty `poi` 레이어는 `name`·`name:ja`·`name:ko`·`class`·`subclass`를 주지만 `osm_id` 속성은 없다. feature id가 `OSM id × 10 + type`이라 실제 way `451572345`가 `4515723452`로 온다. type 1=node, 2=way, 3/4=relation. 이 디코더로 지도 캔버스의 POI를 DB 키로 복원한다.
- **동적 표시**: zoom 13 미만 0, 13대 30, 14대 50, 15대 100, 16대 180, 17+ 300후보/라벨 최대 120. 20개 고정을 제거했고, 일정·숙소·검색 마커 자리를 먼저 예약한다. `labelWidth`를 실제 DOM보다 보수적으로 키워(`mine` 60px) 라벨 겹침 0을 맞췄다.
- **DB에 없는 장소**: `/api/v1/poi-lookup`이 DB exact OSM id → Overpass 단일 요소 → 60m 주변 후보 → manual 순서. 후보가 여럿이면 `ambiguous`로 사용자 선택, 자동 등록 없음. 인증 확인 뒤에만 캐시를 읽고 사용자당 30회/분 제한, 7초 timeout, 2분 캐시 200. Google 호출 0회.
- **상세**: 기존 `PlaceDetail` 재사용. OSM `addr:*`·`opening_hours`·`website`(https)·`phone`만 조건부 표시하고, 평점·리뷰·사진은 무료 경로에서 숨긴다. 타베로그는 검증 URL이 없으면 검색 링크만. PostGIS `geom`+GiST, 상세 컬럼, 300 상한 RPC 마이그레이션을 로컬 적용.
- **검증 버그 수정**: ①모바일 지도 높이 285px에서 상단 100px 여백이 모든 벡터 후보를 걸러 테스트가 null이 됨 → 가장자리 16px만 피하고 스타일/feature 로딩을 대기. ②상세 시트가 페이지를 스크롤해 `boundingBox().y`가 70px 달라짐 → 카메라 중심·줌을 직접 비교. ③영문 라벨 폭 과소 추정으로 2px 겹침 → 폭 추정 보수화. ④`poi-lookup` 캐시를 인증 전에 읽던 경로를 인증 후로 옮기고 rate limit 추가.
- **검증**: `npm run design:check` **9 passed, 0 warnings**; `npx tsc --noEmit` 0; `npm test` **201/201**; `npm run build` **17 routes**; 로컬 anon key 주입 `tests/rls.test.ts` **13/13**; 전체 Playwright **48 passed, 0 skipped, 0 failed**(desktop/mobile 전체 + Firefox/WebKit smoke).
- **벤치**: 20/50/100/300/1,000후보에서 layout 0.09/0.15/0.50/0.58/0.52ms, 그린 라벨 20/50/100/120/120, nearby API 49.1/27.2/38.8/39.4/27.9ms·반환 20/50/100/300/300, MapLibre add→idle 327/126/152/106/102ms, 팬 FPS 26/23.3/24.7/36.7/36.7, heap 104MB, Google 0회.
- **미검증**: 운영 Supabase·Vercel, 실제 Galaxy Z Fold/Safari, 실제 Overpass rate limit·Google 네이티브 POI 클릭. `.env.local` 기본 `test:rls`는 원격 URL·키라 401이며 로컬 키 주입으로만 통과했다. 원격 DB 변경·커밋·푸시·배포는 하지 않았다.
- **근거**: `src/VectorMap.tsx`, `src/poi.ts`, `src/poiDisplay.ts`, `src/poiLayout.ts`, `src/lib/mapPois.ts`, `src/lib/poiLookup.ts`, `src/lib/osmLookup.ts`, `src/app/api/v1/poi-lookup/route.ts`, `src/app/api/v1/nearby-pois/route.ts`, `supabase/migrations/20261129210000_map_poi_lookup.sql`, `tests/e2e/map-poi.spec.ts`, `tests/e2e/google-offline.spec.ts`, `tests/e2e/map-browser.spec.ts`, `scripts/bench-map-poi.mjs`, `docs/map-poi-release.md`, `wiki/concepts/map-poi-click.md`.

## [2026-11-29] fix | 지도 POI 최종 검증 보강 — 로컬 RLS 실행·24px 터치·재로그인 대기

- **로컬 RLS 재현성**: `scripts/test-rls-local.sh`와 `npm run test:rls:local`을 추가했다. `.env.local`의 원격 URL·publishable key 대신 `npx supabase status -o env`의 로컬 `API_URL`·`ANON_KEY`를 주입해 `tests/rls.test.ts` **13/13**을 통과했다. 기본 `npm run test:rls`는 원격 설정을 그대로 쓰므로 별도 테스트 프로젝트가 필요하다.
- **접근성**: `.fm-poi`의 최소 터치 높이를 24px로 맞춰 `poiLayout`의 24px 예약 상자와 일치시켰다. 디자인 검사 **9 passed/0 warnings**.
- **E2E 안정화**: 로그아웃의 `location.assign('/login')` 직후 hydration 전에 입력하면 이메일 state가 초기화되는 flake를 재현했다. `waitForLoadState('networkidle')` 후 입력하고 `toHaveValue(email)`로 확인하도록 고쳤다. 최종 전체 Playwright **48 passed, 0 skipped, 0 failed**.
- **manual key 일관성**: 네트워크 실패 manual fallback도 성공 경로와 같은 OSM type/id key·원본 링크를 쓰게 해 중복 장소 ID를 줄였다.
- **최종 확인**: `npx tsc --noEmit` 0, `npm test` **201/201**, `npm run build` 17 routes, `npm run wiki:check` 0.

## [2026-11-30] ingest | SNS·현지 매체 수집 무결성·실수집·NOW UI 연결

- **변경**: 후속 Migration `20261130120000_discovery_social_integrity.sql`을 추가했다. 기존 Migration은 수정하지 않았다. canonical URL(추적 파라미터 제거), 호스트 기반 platform 판별, `content_key`, `(place_key, category, canonical_url)` UNIQUE + `(place_key, category, platform, external_id)` partial UNIQUE, 광고 3상태, engagement 숫자·날짜·지표 CHECK, `expires_at`·retention, 출처별 통계/backoff 컬럼, service_role 전용 `record_discovery_source_result` RPC, authenticated 컬럼 권한 제한을 적용했다. 로컬 DB에 두 번 적용했고 기존 evidence 1,732행·canonical/platform/광고 정합성을 보존했다.
- **수집**: `data/social/sources.json`에 Kyoto Side·Visit Nara·OSAKA INFO 공식 채널을 추가해 공개 RSS/Atom 7개를 사용했다. 로컬 `DISCOVERY_FORCE=1` 실행에서 85글·매칭 2·신규 0·중복 2·검증 실패 49·오류 0, 첫 실행 신규 1건(Kyoto Side, 2026-11-10)이 반복 실행에서 중복으로 확인됐다. `discovery_sources`의 마지막 시도/성공·성공/실패 횟수·수집/신규/중복/검증 실패·다음 시도·소요 시간이 실제 갱신됐고 모두 `last_status=ok`였다.
- **API·UI**: `/api/v1/discovery`는 social 30·media 30·topic 6장으로 제한하고 `total`은 전체 후보를 유지한다. SNS UI에 `전체 기간/7일/30일/90일` 기간 필터를 추가했고 게시일 우선·확인일 fallback, 개업일과 분리했다. 390/673/1280px에서 가로 넘침 0, 원본 링크·확인일·저장·일정 추가·새로고침 뒤 일정 유지, 외부 SNS 요청 0을 확인했다.
- **실측**: 오사카 API 15회 평균 56.1ms/P95 77.1ms/166,626B, 교토 45.9/50.2ms/119,049B, 나라 30.5/43.9ms/136,089B. 초기 카드 공급은 오사카 SNS 7+매체·가이드 30, 교토 2+30, 나라 4+30, 섹션별 중복 키 0, engagement·popularityVerified 0이다. 순수 SNS+비선정 official/editorial 최근 120일 고유 장소는 22/10/5로 도시별 30곳 목표에 미달해 수치를 만들지 않았다.
- **검증**: `npx tsc --noEmit` 0, `npm test` **201/201**, `npm run test:rls:local` **14/14**, `npm run design:check` **9 passed/0 warnings**, `npm run build` 성공(16 route entries), 전체 E2E **49 passed/1 skipped**. 로컬 DB 무결성 트랜잭션에서 추적 URL 중복 차단·다른 장소 같은 URL 허용·잘못된 engagement/날짜/광고 상태 거부·광고 bool 정규화를 확인했다.
- **한계**: YouTube 검색 3소스는 키 없음, `youtube-visit-nara` 0건, `youtube-osaka-info-official` 10건은 180일 초과다. Instagram/TikTok/Naver 자동 수집은 공식 자격 전까지 하지 않는다. 운영 Supabase migration·GitHub Actions·배포·커밋·푸시는 하지 않았고 실제 Fold 기기·Safari는 미검증이다. 장소 매칭 precision/recall은 자동 매칭 2건 수준으로 통계적 측정이 없다.
- **갱신 문서**: `wiki/concepts/sns-trend-discovery.md`, `wiki/concepts/discovery-collect-operations.md`, `wiki/concepts/recommendation-pipeline.md`, `wiki/features/trip-home.md`, `wiki/issues.md`, `wiki/index.md`, `wiki/log.md`.

## [2026-11-30] verify | 디자인 시스템 미해결 항목 통합 검증 — 공통 UI·실데이터·axe·Fold·CLS

- **공통 UI 이관**: `ConviniScreen`·`Usage`·`HotPepperTab`·로그인 화면이 `src/ui`의 Button/Header/SearchInput/FilterChip/Modal/Toast/EmptyState 등을 쓰도록 바꿨다. 주요 13개 화면이 13개 프리미티브를 모두 사용하고 import 39회다. `src/ui/index.tsx`의 Modal은 Tab/Shift+Tab 가두기와 트리거 포커스 복원을 추가했다. 화면 전용 중복 구현은 `scripts/check-design.mjs`가 0건으로 검사한다.
- **실제 데이터 fixture**: `tests/e2e/fixtures/design-state.ts`(5일·20곳·숙소 2·보관함 12·사올 것 8·컬렉션 2), `discovery-osaka.json`(245K, 9 sections, award 246, budget 251, table 234, SNS 7/media 30), `nearby-pois.json`(100 POI)을 추가했다. `/design-fixture`는 개발 전용이며 production build에서 **404**다.
- **검증 확장**: `design-rich.spec.ts`가 1·5·10·20곳, 긴 한·일 상호, 사진·가격 없음, SNS 6카드, 미쉐린·타베로그, API 503 폴백, 429/quota, discovery 로딩 `role=status`, 사진 naturalWidth, 지도 22핀/`.fm-poi`, Fold 344·673·841 연속 Resize, axe WCAG 2.2 AA(로그인+5화면×390/1280), Convini 모달 포커스 가두기·복원을 확인한다. 기존 38개 Visual은 유지하고 실제 데이터 5개를 추가했다. Firefox/WebKit 스모크는 2/2다.
- **CLS 수정**: 여행 홈에서 discovery 도착 전 정적 feed가 먼저 그려지고 SNS 섹션(~868px)이 위에 삽입되어 **CLS 0.219**였다. discovery 성공·실패 확정 전에는 SNS·Instagram·DiscoveryFeed·추천 기준을 함께 렌더하지 않도록 gated해 **CLS 0**(1280/390)으로 만들었다. `loadDiscovery`에는 8초 `AbortSignal.timeout`을 추가했다.
- **최종 검사**: `npx tsc --noEmit` 0, `npm test` **201/201**, `npm run check`(design **11 passed/0 warnings/0 errors** 포함) 통과, `npm run build` **18 routes**, 로컬 RLS **14/14**. 기존 38 Visual desktop **10/10**, 실제 데이터 Visual **5/5**, CI `E2E_SKIP_AUTH=1` 경로 **8 passed/2 skipped**. 전체 E2E 84개 최종 실행은 **76 passed/8 skipped/0 failed(exit 0)**였다. 앞선 실행의 WebKit trace cleanup `ENOENT` 1건은 앱 assertion이 아니었고 단독 1/1과 최종 전체 재실행에서 통과했다.
- **production 성능**: `/login` 390/1280 각 3회, LCP **28–44ms**, CLS **0**, long task **0**, JS **209,151B**, CSS **35,952B**, 총 **237,776B**, DOM 47. `#368FFF`는 텍스트 사용 0건이며 3.22:1은 비텍스트 3:1 예외로만 유지한다.
- **한계**: 실제 Galaxy Z Fold·iPhone·Android·Safari 실기기, 원격 GitHub Actions, 원격 Supabase migration, Vercel Preview·운영 배포는 실행하지 않았다. Firefox/WebKit은 에뮬레이션 엔진 스모크다. 이전 디자인 버전의 동일 성능 수치가 없어 전후 성능 비교는 부분 해결이다.
- **갱신 문서**: `DESIGN.md`, `AGENTS.md`, `CLAUDE.md`, `FREEBUFF.md`, `wiki/features/design-system.md`, `wiki/concepts/triple-ui-reference.md`, `wiki/artifacts/design-v5/README.md`, `wiki/features/trip-home.md`, `wiki/issues.md`, `docs/database.md`, `wiki/log.md`.

## [2026-11-30] ingest | ECC × Freebuff Skill Router 구축
- ECC v2.2.3(`c05b2d66`)을 `vendor/ecc/`에 고정(8.8MB). hooks/workflows는 Claude 전용이라 제외
- Freebuff 실제 스킬 경로를 설치 바이너리(`app.asar`)에서 확인: `{cwd}/.agents/skills/<name>/SKILL.md`
- `scripts/ecc/{build-registry,router,install,check,log-usage}.mjs` + `docs/ecc/*` + `npm run ecc:*`
- Registry 293 skills·68 agents·94 commands·15 rules (native 256 / partial 25 / claude-only 12), 네이티브 설치 29개
- `AGENTS.md`「ECC Skill Router」를 필수 절차로 등록, `CLAUDE.md`·`FREEBUFF.md`는 포인터만 추가
- 7개 실제 요청으로 Router 선정 검증, `.ecc/skill-usage.jsonl` 7건 기록
- 새 페이지: [concepts/ecc-skill-router](concepts/ecc-skill-router.md). 한계(세션에 `skill` 도구 미노출)를 issues.md에 기록
- 근거: `vendor/ecc/VERSION`, `docs/ecc/README.md`, `docs/ecc/compatibility.md`, `scripts/ecc/router.mjs`

## [2026-11-30] verify | 전체 통합 검증 — 원격 401 규명·GRANT 마이그레이션·사올 것 상한·최종 회귀

- 원격 probe(실측): `/auth/v1/health` 200 vs `/rest/v1/trips` 401 `42501`, `awards`·`discovery_social_items` 404 `PGRST205` → 키 문제 아님, 스키마 차이 + GRANT 부재
- `supabase/migrations/20261130180000_explicit_table_privileges.sql`, `20261130190000_discovery_column_grants_restore.sql` 추가. 로컬 적용 후 RLS 14/14(초안의 컬럼 권한 회귀를 190000 으로 복구)
- `src/logic.ts` 사올 것 가격 상한: 초과 금액을 메모에 보존, `src/logic.test.ts` 경계값 테스트 추가 → unit 202
- `docs/ecc/skill-routing.json` 에 `data` 유형·검증 키워드 추가 → "분류 없음" 2건 해소
- `docs/supabase-remote-apply.md` 신규: 진단 근거·dry-run·검증 SQL·롤백·Vercel env 체크리스트
- 최종 회귀: `npm run check` (design 11, ecc 7, tsc 0, unit 202), build 성공(16 app paths), `test:rls:local` 14/14, E2E 76 pass / 8 skip / 0 fail, `bench:perf` 8/8, `wiki:check`·`git diff --check` 통과
- 성능(로컬 production, 동일 조건 3회): 로그인 LCP 28~60ms(390px)·28~32ms(1280px), CLS 0, 정적 자산 22개 gzip 735,946B. `/api/v1/health` p50 115ms·p95 292ms, PostgREST discovery(오사카 24행) p50 3ms·p95 14ms. 이전 기록과 조건이 같지 않아 "전후 비교"가 아니라 현재값 실측이다
- 미실행: 원격 migration·Vercel Preview·운영 계정 RLS·실기기·실제 외부 API 키

## [2026-11-30] ingest | 외부 Skill 소스 도입과 통합 Router 확장

- 조사: superpowers v7.0.2(MIT)·Supabase agent-skills v0.1.9(MIT)·Next.js canary skills(MIT) 설치, vercel-labs/agent-skills·anthropics/skills는 저장소 라이선스 없음으로 제외, playwright-cli/MCP·context7·skills.sh CLI는 기존 E2E·문서 조회로 대체
- 설치: `vendor/skills/{superpowers,supabase,nextjs}` + `.pin.json`(tag/commit/tarballSha256), `docs/skills/sources.json` 신규. Registry 304(ECC 293+11), 네이티브 33
- 코드: `scripts/ecc/lib.mjs`에 `skillSources()`, build-registry/install/check/router 다중 소스 대응, check에 "Registry.installed 일치" 검사 추가, `sourcePreference` 정책
- 검증: `ecc:check` 9/9, 9개 시나리오 라우팅(Supabase→supabase-postgres-best-practices, 버그→tdd-workflow+systematic-debugging), `next analyze` 16.4.6 동작 확인
- 문서: `docs/skills/README.md`, `docs/ecc/{README,compatibility}.md`, AGENTS.md 라우터 절 확장, `wiki/concepts/skill-catalog.md`
- 한계: 스킬 자동 실행 미검증(skill 도구 없음), 번들 감소 수치 미측정, MCP·Subagent 기본 비활성

## [2026-11-30] fix | HMR WebSocket 오류 해결과 로컬·운영 Supabase 단일화

- 원인: Next.js 16 dev의 오리진 차단. dev stderr의 `allowedDevOrigins` 안내를 근거로 `next.config.ts`에 127.0.0.1·localhost·LAN IP 허용 추가 → WS Upgrade 403→**101**, 콘솔 `[HMR] connected`, 제목 임시 변경 후 `✓ Compiled in 9ms`·새로고침 없이 DOM 갱신 확인
- 파생 보안 수정: 하이드레이션 실패 시 로그인 폼이 GET으로 제출돼 `?password=`가 URL·dev 로그에 남던 문제 → `<form method="post" action="/login">`
- 포트 일원화: `dev` = `next dev -p 3010`, Playwright 기본 baseURL도 127.0.0.1:3010
- DB: 로컬·Preview·Production 모두 운영 프로젝트 사용(키-프로젝트 일치 `/auth/v1/health` 200 확인). 테스트는 `scripts/assert-test-db.mjs`가 운영 host에서 차단(exit 1)하고 로컬에서만 통과
- 검증: RLS 로컬 14/14, design E2E 8 passed/2 skipped(로컬 DB·E2E_SKIP_AUTH), `npm run check` 통과, `npm run build` 성공
- 미해결: 운영 DB GRANT/스키마 미적용(원격 42501·PGRST205), Auth Redirect URL·Vercel env는 대시보드 접근 필요

## [2026-11-30] feat | 여행 가이드에 긴급 연락처·공항 이동 섹션 (자율 개선)
- 트리플 여행 도구의 "긴급 정보"에 대응하는 P1 콘텐츠를 기존 가이드 탭(GuidePanel)에 통합했다. 새 메뉴를 만들지 않고 `#/trip/<id>`의 가이드 카테고리에 섹션만 추가했다.
- `src/curation.ts`: `CityGuide`에 선택 필드 `airport(from/ways)` 추가, 오사카·교토·나라에 KIX 기준 노선·소요 시간을 넣었다. `JP_EMERGENCY` 상수(110 경찰, 119 화재·구급, 118 해상, JNTO 050-3816-2787, 주오사카 총영사관 +81-6-4256-2345, 영사안전콜센터 +82-2-3210-0404, 영사 긴급 +81-90-3050-0746)를 추가했다.
- `src/TripHome.tsx`: GuidePanel에 "공항에서 시내로"·"긴급 연락처" 섹션을 추가하고, 번호는 `tel:` 링크로 걸었다. 출처(총영사관·JNTO)·확인일(2026-11-30)을 표시했다.
- 출처: 주오사카 대한민국 총영사관 연락처 페이지(2026-11-30 확인), JNTO, NAVITIME JR 하루카 시각표. 번호·소요 시간은 공식 공개 값이며 가상 데이터를 만들지 않았다.
- 검증: `npm run check`(design 11/0/0·ecc 9/0/0·tsc 0·unit 202/202), `npm run wiki:check`, `npm run build`(18 routes) 모두 통과.
- 한계: 긴급/공항 섹션의 실제 브라우저 렌더(390·673·1280px)는 이번에 확인하지 않았다. 교통패스·경비 팁은 미구현.
- 갱신: concepts/autonomous-service-improvement, curation.ts, TripHome.tsx, index

## [2026-11-30] test | 가이드 긴급/공항 섹션 실브라우저 확인
- dev 서버(`npm run dev`, 3010)를 재기동하고 로그인된 세션에서 `#/trip/<id>` 가이드 탭을 열었다.
- `preview_evaluate`로 `.th-guide`를 검사: h3 순서 = 이동 팁·지역 한눈에 보기·공항에서 시내로·긴급 연락처, `tel:` 링크 7개(110/119/118/050-3816-2787/+81-6-4256-2345/+82-2-3210-0404/+81-90-3050-0746) 정상. 공항 섹션에 난카이·JR 하루카 문구 렌더.
- 콘솔: `[HMR] connected`만, 오류 0. 673·1280px 폭 렌더는 미확인(390px 뷰포트로만 확인).

## [2026-12-01] fix | Discovery 스키마 드리프트 규명·후속 Migration·503 복구 검증
- 증상: `/api/v1/discovery` 503 (`discovery_sources.last_status does not exist`). 원인은 코드가 아니라 원격 Supabase 스키마 드리프트. 라우트가 `discovery_sources`의 last_status·next_attempt_at·last_* 를 명시 select 한다.
- 원격/로컬 전수 대조(읽기 전용 probe): discovery_places 누락 4(address·opening_hours·phone·geom), discovery_evidence 누락 4(canonical_url·ad_status·expires_at·content_key), discovery_sources 누락 10, discovery_runs 0. RPC sanitize/record 원격 미존재. 원격은 20261129150000 까지 적용, 20261129210000·20261130120000·20261130180000·20261130190000 미적용.
- 조치: 기존 Migration 을 수정하지 않고, 위 4개 본문을 문구 변경 없이 idempotent 재적용하는 후속 `supabase/migrations/20261201090000_discovery_schema_converge.sql`(768줄) 준비. 운영 반영은 승인 대기.
- 격리 검증(로컬 127.0.0.1:54321): `npx supabase migration up` 성공. `/api/v1/discovery` 200 → 오사카 catalog 10896·rec 541, 교토 4594·405, 나라 860·139. award 246/255/38(미쉐린·타베로그), SNS/trending 섹션 실데이터. 전후: 503→200.
- 연결 상태: `.env.local` 활성 URL 은 로컬(127.0.0.1:54321), 원격은 주석 처리. 현재 dev 는 로컬을 봄(따라서 200). 보고된 503 은 원격을 보는 환경의 것.
- 검증: `npx supabase migration up`(성공), 실브라우저 세션 `fetch('/api/v1/discovery')` 3도시 200.
- 한계: 원격 미적용(승인 대기), 원격 migration 이력 미확인, 데이터 의존 제약은 원격 데이터에 따라 실패 가능(트랜잭션 롤백).
- 갱신: concepts/discovery-schema-and-503-recovery(신설), issues, index

## [2026-12-01] feat | 여행 상태별 맞춤 여행 홈 (전·중·후)
- 문제: 여행 홈이 상태와 무관하게 같은 IA를 보여줘 여행 중 오늘 일정·지도·사올 것이 아래에 묻혔고, 여행 전 준비물은 ‘여행 도구’로 들어가야 했다.
- 바꾼 것: 목적지 국가 코드→IANA 시간대(`src/tripPhase.ts`), `todayInZone`·`tripStatus` 순수 함수(출발 전=D-n, 출발일=0일차, 종료일 포함 여행 중, 다음 날 after, 미설정/형식 오류/역전=unknown). 여행 홈 커버 아래 `TripStatusPanel`을 추가해 상태 요약(준비물 진행·항공/숙소·오늘 일정 수·다음 장소·사올 것 수)과 기존 화면 바로가기만 제공.
- 재사용/유지: 새 페이지 없음, `onOpenMap('plan'|'explore'|'tools')`·`onOpenShopping`·`onBack`·`pickCat` 재사용, 카테고리 내비·전체보기·하단 내비 그대로. 지오로케이션 요청·Google 자동 호출 없음.
- 검증: `npm run check` design 11/0/0·ecc 9/0/0·tsc 0·unit 212/212(신규 10), `npm run build` 성공(15 routes), `tests/e2e/trip-status.spec.ts` 3/3(여행 전 D-5·중 1일차·후 기록), 회귀 design.spec+trip-discovery 11/11, 390px scrollWidth 375(넘침 0), 실브라우저 D-8 패널 렌더 확인.
- 조작: 준비물 2→1단계, 여행 중 오늘 일정/다음 장소 0단계 노출(이동 1단계), 여행 후 목록·구매 1단계.
- 한계: 실제 Z Fold 힌지·iOS Safari 실기기 미검증(E2E foldable은 Chromium 뷰포트), 자정 경계는 고정 시각 단위 테스트만.
- 새 페이지: features/trip-status-home. 갱신: index, log.
- 근거: 사용자 요청 (2026-12-01), src/tripPhase.ts, src/TripStatusPanel.tsx, src/TripHome.tsx, src/styles.css, tests/e2e/trip-status.spec.ts

## [2026-12-01] feat | 오프라인·장애 대응 UX (여행 중 네트워크 단절)
- 분석: IndexedDB 없음, localStorage는 세션·환율·최근 맛집·차단 시각만, Service Worker는 캐시 없이 통과, 장소 스냅샷은 메모리 Map(새로고침 소멸), 동기화는 낙관적 업데이트+실패 롤백(버전·병합 없음). 지도는 MapLibre/OpenFreeMap, 수집 피드는 실패 시 정적 폴백.
- 구현: `src/lib/offlineCache.ts`(사용자별 IndexedDB `pinlog-offline`: states/snapshots, `pinlog.offline.user`), store가 조회·저장 성공 상태만 캐시하고 실패 시 `status='offline'` 읽기 전용으로 표시(`update`/`replace` 차단, online 시 재조회), `public/sw.js`가 same-origin 내비게이션 실패를 `/offline.html`로 대체, `public/offline.html`이 IDB를 텍스트로 렌더, `src/proxy.ts` PUBLIC에 `/offline.html` 추가, 로그아웃 시 사용자 키·앱 셸 캐시 삭제, App에 `.sync.offline`·`.offline-note` 추가.
- 정책: Google/Hot Pepper/타일은 캐시하지 않음. 오프라인 쓰기는 충돌 해결이 없어 도입하지 않음(저장 안 된 변경을 저장됨으로 표시하지 않음).
- 검증: `npm run check` design 11/0/0·ecc 9/0/0·tsc 0·unit 212/212, `npm run build` 성공(15 routes), 신규 `tests/e2e/offline-cache.spec.ts` **5/5**(오프라인 reload·로그아웃 삭제·Supabase 실패·수집 실패·OpenFreeMap 호스트 장애), `google-offline.spec.ts`+`design.spec.ts` 회귀 **15/15**.
- 한계: 매우 느린 네트워크 스로틀링 미측정, 다중 기기 병합 없음(마지막 저장 승리), 두 계정 교대 격리 E2E 없음, 실기기·운영 장애 미검증, 오프라인 화면은 읽기 전용 안전망.
- 새 페이지: concepts/offline-and-failure-ux. 갱신: index, log, issues.
- 근거: 사용자 요청 (2026-12-01), src/lib/offlineCache.ts, src/store.ts, public/sw.js, public/offline.html, src/proxy.ts, tests/e2e/offline-cache.spec.ts

## [2026-12-01] ux | 콘텐츠 유형별 카드 밀도·중복 점검 (SNS 선반·긴급 전화 버튼)
- 실제 오사카 2026(D-8, discovery 36건)에서 390×844·771×900 홈과 가이드 탭을 측정했다. 콘텐츠 유형별 표현은 장소=4:3/1:1 카드·행, SNS=4:5(사진 없으면 글 타일), 매거진=리드 16:9+글 행, 공항=`dl`, 준비물=체크리스트로 이미 분리되어 있었다. 행사 데이터·화면은 없어 새로 만들지 않았다.
- 확인된 문제 ①: 상단 SNS NOW 6장과 NOW 챕터 `SNS에서 소개된 장소` 6장이 같은 6곳을 연속 반복(홈 카드 제목 39개/고유 30곳). ②: 긴급 연락처 `tel:` 링크가 21×32px·13px로 44px 터치 목표 미달.
- 조치: `DiscoveryFeed`에 `hideSocial` prop, `TripHome`이 `discovery.sns`가 있을 때 social 선반을 건너뜀(정적 폴백에서는 유지). GuidePanel 긴급 번호를 `<a class="btn">` 44px `전화 {번호}` 버튼으로 바꾸고 `aria-label`에 기관·번호를 넣음, 통역·유료 문구 유지. 새 토큰·컴포넌트 없음.
- 측정: 390px scrollHeight 9,229→8,581(−7.0%), 771px 7,606→6,975(−8.3%), 가로 넘침 0(375/390, 756/771), 홈 카드 39→33. 가이드 1,818→1,902px(버튼 높이), 넘침 0. 첫 화면 상태 패널 top 701px(390×844 안).
- 검증: `npm run check` design 11/0/0·ecc 9/0/0·tsc 0·unit 212/212, `npm run build` 성공(15 routes), `npm run wiki:check`.
- 한계: 673·1280px 재측정과 실제 기기·스크린리더 미검증, 새 UI 동작 E2E 미추가.
- 갱신: features/trip-home, index, log. 근거: 사용자 요청(트리플 기반 콘텐츠 유형별 UI/UX 최적화), src/TripDiscovery.tsx, src/TripHome.tsx, src/SnsTrend.tsx, src/styles.css.

## [2026-12-01] feat | 오사카·교토·나라 공항 이동·대중교통·교통패스 가이드
- 여행 가이드 탭(`GuidePanel`)의 기존 공항 안내를 `KansaiTransportGuide`로 교체하고, 공항 루트 12개·시내 교통 8개·판매 중 패스 6개를 정적 데이터(`src/transport.ts`)로 넣었다.
- 새 파일 `src/transport.ts`. 바뀐 파일 `src/TripHome.tsx`, `src/styles.css`.
- 판매가 끝난 종이 JR 간사이 에어리어 패스는 목록에서 빼고 `ENDED_PASS_NOTE` 문단으로만 안내했다. 운임·운행 확인일 `2026-12-01`을 화면 하단에 표시한다.
- 계산기·실시간 경로 엔진을 추가하지 않았고 Google API 호출도 늘리지 않았다. 링크는 JR 서일본·난카이·KATE·각 시 교통국·오사카 주유패스 공식 페이지만 쓴다.
- 검증: `npm run check`(design 11/0/0, ECC 9/0/0, tsc 0, unit 212/212), `npm run build` 18 routes, Playwright 390/841/1280px 가로 넘침 0·루트 12·패스 6·콘솔 오류 0.
- 새 페이지: features/transport-guide. 갱신: features/trip-home, index.

## [2026-12-01] feat | 일본 여행 준비 가이드 (필수·선택 준비물)
- 기존 `checklist_items`와 준비물 시트는 그대로 두고, 시트 안에 접히는 `PrepGuide`를 추가했다. `src/japanPrep.ts`에 10개 그룹·준비물 36개(필수 16·선택 20)·계절 4개·공식 출처·확인일(2026-12-01)을 두고, `Sheet.tsx`는 렌더와 추가만 맡는다.
- 이미 담은 항목은 텍스트 정규화+키워드로 판정해 다시 추가하지 않고, 사용자가 쓴 문장·완료 상태는 건드리지 않는다. 필수 진행 수는 분모를 필수 항목으로 센다.
- 여행 홈은 기존 `TripStatusPanel`의 `준비물 n/m` 요약과 바로가기만 유지하고 안내 본문은 넣지 않았다.
- 공식 출처: JNTO·일본 외무성(비자 면제), 디지털청 Visit Japan Web(의무 아님), 일본 세관(20만 엔 면세), JR 서일본 ICOCA, 외교부 영사콜센터. 전압·보험은 요건이 아님을 명시했다.
- 검증: `node --test src/japanPrep.test.ts` 9/9, `npm run check`(design 11/0/0, ECC 9/0/0, tsc 0, unit 220/220), `npm run build` 성공, Playwright 390/841/1280px 넘침 0·필수 16/16·완료 상태 유지·중복 0·콘솔 오류 0.
- 새 페이지: features/japan-prep-guide. 갱신: index.

## [2026-12-01] feat | 여행 날짜 기반 축제·행사·시즌 콘텐츠
- 바꾼 것: 여행 홈 카테고리에 **행사**를 추가하고, `src/events.ts` 정적 데이터(오사카 6·교토 6·나라 2·2027 미정 1)를 여행 기간·오늘·여행 연도로 판정해 `src/SeasonalEvents.tsx` 에서 보여준다. 겹치는 행사 우선, 끝난 행사 제외, 일정 미정(tba)·취소·다음 해 일정 미발표를 구분하고 일회성 팝업은 다음 해 여행에서 숨긴다. 카드에서 지도 확인·겹치는 첫날 일정 추가·공식 링크를 제공하며, 행사 좌표와 `pinlog-event-*` ID로 Google 호출 0회.
- 새 파일: `src/events.ts`, `src/events.test.ts`, `src/SeasonalEvents.tsx`, `wiki/features/seasonal-events.md`. 바뀐 파일: `src/TripHome.tsx`, `src/curation.ts`, `src/styles.css`, `package.json`, `wiki/index.md`.
- 검증: unit 13/13, `npm run check` design 11/0/0·unit 234/234, `npm run build` 성공, Playwright 2026 오사카 4건 겹침·종료 제외·추가/지도 동작, 2027 교토 확정 0·미발표 5·미정 1·추가 버튼 0, 390/841/1280px 넘침 0·console error 0.
- 근거: 사용자 요청, 오사카·교토·나라 공식 관광/주최 페이지(확인일 2026-12-01), `AGENTS.md`·`DESIGN.md`.

## [2026-12-01] feat | 장소 상세 실용 정보·주변 대체 장소
- 문제: 상세에 예약·결제·혼밥·대표 메뉴·입장료·가까운 역·공식 메뉴 링크가 없었고, Google 상세 한도 초과 시 주변 대안을 찾을 수 없었다.
- 데이터: `src/placePractical.ts` 에 2026-12-01 공식 확인 9곳(551·이치란·다루마·쿠쿠루·리쿠로·오사카성·구로몬·기요미즈데라·도다이지)만 정적 보강. 확인되지 않은 필드는 만들지 않고, Google Place ID 역조회·`pinlog-` key·공식 URL로 연결.
- UI: `pd-practical` 블록(영업/관람시간·휴무·예약·결제·혼밥·메뉴·입장료·역·접근·출처·확인일), 영업 배지는 hours 가 있을 때만, 후기 `<details>` 접기. 공식 정보가 없는 장소는 기존 OSM/Google 영업시간 유지.
- 주변: 기존 `/api/v1/nearby-pois`(DB RPC, Google 0회)를 사용자가 버튼을 눌렀을 때만 호출. 약 2km bbox, 40m 이내·동명 중복 제외, 같은 cuisine 우선→같은 대분류, Haversine 거리순 6곳. 인기·평점 생성 없음.
- 검증: `npm run check`(디자인 11, ECC 9, tsc 0, 단위 246/246), `npm run build` 성공. 새 계정·Google route abort·한도 초과 상태에서 551 상세 실용 정보, 390/841/1280px 넘침 없음, 저장·2일차 추가·지도 핀 1·보관함, 주변 API 200/6곳, Google 요청 0회, 브라우저 오류 0건.
- 미검증: 9곳 외 실용 정보, 실제 429 서버 응답, 비로그인 주변 API(401), 실기기·스크린리더·운영 DB.
- 갱신: features/place-detail-and-gallery, index.

## [2026-12-01] feat | 일본 음식·쇼핑 테마 가이드
- 여행 홈에 `음식·쇼핑` 카테고리를 추가하고, 음식 19테마·쇼핑 상품군 8개·상권 6개(난바·신사이바시·우메다·덴노지·교토·나라)를 정적 데이터로 구성했다. 음식마다 무엇·세부 종류·주문 방법·공식 확인 가격 예시(4개)·추천 장소·출처를 보여주고, 나머지 가격은 `공개 가격 미확인`으로 남겼다.
- 새 API·DB Migration·SPOTS를 만들지 않았다. 기존 `SPOTS`와 현재 도시 discovery를 재사용하고, 상권은 구로몬·덴덴타운·신사이바시·스카이빌딩·하루카스·니시키·산넨자카·모치이도노·하루시카 같은 검증 장소를 앵커로 쓴다. 장소 카드는 기존 상세의 저장·일정 추가·지도 보기로 이어지고, 사올 것·편의점 도감 버튼도 기존 화면을 연다.
- 같은 가게 중복 제거를 강화했다. key·정규화 이름이 같은 경우에 더해, 수집 피드의 긴 이름과 큐레이션 이름이 서로 포함하면서 80m 안이면 같은 가게로 본다. 실제 오사카 쿠시카츠 다루마가 두 카드로 보이던 문제를 없앴고, 같은 이름의 다른 지점은 거리로 남긴다.
- 테마 가이드에는 현재 도시 밖 정적 `SPOTS`도 넘겨 오사카 여행 중 교토·나라 상권을 열어도 앵커 장소가 보이게 했다. 검색은 사용자가 `찾기`를 눌렀을 때만 기존 Google·Hot Pepper로 연결하며, 가이드 진입 API 호출은 0회다.
- 새 파일: `src/themeGuide.ts`, `src/JapanThemes.tsx`, `src/themeGuide.test.ts`, `wiki/features/japan-food-shopping-themes.md`. 바뀐 파일: `src/TripHome.tsx`, `src/curation.ts`, `src/styles.css`, `package.json`, `wiki/index.md`, `wiki/issues.md`.
- 검증: `npm run check` design 11/0/0·ECC 9/0/0·tsc 0·unit 255/255, `npm run build` 18 routes. 실제 오사카 2026에서 390/841/1280px 가로 넘침 0, 19테마 전환·6상권·8상품군·교토 정적 장소·상세 저장→1일차 추가→지도 핀·사올 것·편의점 33개를 확인했다. 테스트로 저장·추가한 항목은 삭제해 원래 5곳·보관함 0으로 되돌렸다.
- 한계: 다른 도시 discovery는 미리 읽지 않아 정적 앵커만 보이고, 야키토리·츠케멘·우동·돈카츠·덴푸라·카레는 연결 장소가 없어 검색 안내만 나온다. 가격·재고는 실시간 조회하지 않으며 실제 기기·스크린리더·운영 DB는 미검증이다.

## [2026-12-01] feat | 여행 콘텐츠 신뢰성·최신성 관리 체계
- `src/freshness.ts` 를 추가해 원본 게시일·마지막 확인일·적용 기간·다음 갱신일·마지막 수집 성공일·만료 상태를 서로 다른 값으로 다룬다. URL 200 응답은 최신성 근거로 쓰지 않고, `checkedAt` 이 없거나 미래면 `unverified` 로 현재 정보에서 제외한다.
- 콘텐츠 8종에 다른 정책을 둔다: 행사 14/120, 영업시간·폐업 30/90, 교통 30/60, SNS 7/120, 미쉐린·타베로그 30/365, 쇼핑 14/45, 일반 가이드 180/365, 입국·안전 14/30(검토/만료 일수). 검토 주기는 항상 만료보다 짧고, 공식 출처가 필수인 정책은 editorial·social·open 근거만으로 현재 정보가 되지 않는다.
- 새 테이블·Migration·관리 화면을 만들지 않았다. 기존 `discovery_evidence.expires_at`·`checked_at`·`published_at`, `discovery_sources.last_success_at`·`last_status`·`next_attempt_at`·`refresh_minutes`, `discovery_runs` 를 재사용한다. `buildDiscoveryFeed`·`buildSnsTrendFeed`·`/api/v1/discovery` 에 같은 필터를 걸어 만료 근거는 DB에 남기고 현재 피드·추천 수에서만 뺀다.
- discovery 근거 매핑에서 `table`·`budget` 은 OSM `source_kind='open'` 파생이라 일반 가이드 정책을 쓴다. `placeDetails`(공식만)로 두면 오사카 251곳 등 가격대 근거가 전부 사라지기 때문이다. 상품 가격은 별도 쇼핑 정책이 맡는다.
- UI 7곳(`SeasonalEvents`·`PlaceDetail`·`TripHome`·`Sheet`·`ConviniScreen`·`JapanThemes`·`SnsTrend`)은 기존 확인일 문장 끝에 `갱신 검토 필요`·`유효기간 지남`·`갱신 실패`·`적용 전` 같은 짧은 문구만 조건부로 붙인다. 정상이면 빈 문자열이다.
- 자동 갱신 점검: GitHub Actions 는 SNS·매체 주 1회, OSM 월 1회만 자동화한다. 행사·영업시간·교통·선정·쇼핑·입국·안전·일반 가이드는 공식 원문 확인이 필요해 수동 검증 대상으로 분류했다.
- 새 파일: `src/freshness.ts`, `src/freshness.test.ts`, `wiki/concepts/content-freshness-policy.md`. 바뀐 파일: `src/discoveryBuild.ts`, `src/discoverySocial.ts`, `src/app/api/v1/discovery/route.ts`, UI 7개, `src/discovery.test.ts`, `package.json`, `wiki/index.md`, `wiki/issues.md`.
- 검증: `npm run check` design 11/0/0·ECC 9/0/0·tsc 0·unit 266/266, `npm run build` 18 routes.
- 한계: 실제 행사·영업시간·운임을 새로 확인하지 않았고, 수동 검증 정기 점검표·알림과 관리 화면은 만들지 않았다. 갱신 문구의 브라우저 노출과 운영 DB 적용은 미검증이다.

## [2026-12-01] feat | 지역별 여행 가이드와 테마 추천 코스
- 여행 홈에 `지역·코스` 카테고리를 추가했다. 오사카 6·교토 6·나라 5개 지역마다 성격, 여행 목적, 대표 관광지·먹거리·쇼핑, 주요 역, 주변 연계 지역, 기존 PINLOG 장소를 보여준다. 새 라우트·페이지는 만들지 않았다.
- 8개 테마 코스(오사카 대표 관광, 난바·신사이바시 쇼핑, 우메다 쇼핑·카페, 오사카 먹거리, 교토 전통 거리, 교토 말차·디저트, 나라 당일치기, 일본 빈티지 쇼핑)를 기존 `SPOTS` key 로 구성했다. 코스에서 장소별 체크박스를 골라 일차를 지정하고 `선택한 n곳 일정에 추가` 로 기존 일정 뒤에 붙인다.
- 이미 일정에 있는 장소는 선택 기본값에서 빼고 추가 단계에서도 여행 전체의 placeId 와 다시 비교해 건너뛴다. 기존 일정을 덮어쓰지 않으며, 가이드를 열거나 코스를 고르는 것만으로는 일정이 바뀌지 않는다.
- 이동 시간은 분 단위로 만들지 않고 `반나절~하루 · 추정` 처럼 범위만 표시하며 `이동 시간은 추정치` 안내를 고정했다. 체류시간을 넘기지 않아 기존 동선 최적화 알고리즘과 조건은 그대로다.
- 지역 설명은 기존 `GUIDES`·`SPOTS` 소개와 오사카 관광국·교토시 공식 여행 가이드·Visit Nara·나라시 관광협회 페이지에서 확인한 범위로 썼다. 카탈로그에 현지 장소가 없는 우지는 빈 목록을 유지하고 다른 지역 장소로 채우지 않았다.
- 새 파일: `src/areaGuide.ts`, `src/AreaCourseGuide.tsx`, `src/areaGuide.test.ts`, `wiki/features/area-guides-and-courses.md`. 바뀐 파일: `src/curation.ts`, `src/TripHome.tsx`, `src/styles.css`, `package.json`, `wiki/index.md`, `wiki/issues.md`, `wiki/features/trip-home.md`.
- 검증: `npm run check` design 11/0/0·ECC 9/0/0·tsc 0·unit 281/281, `npm run build` 18 routes. 오사카 2026 여행에서 1280×900·390×844로 지역/코스 전환, 나라 지역 5개, 코스 5→4→0곳 선택과 0곳 추가 버튼 비활성화, 가로 넘침 0을 확인했고 일정 데이터는 변경하지 않았다.
- 한계: 실제 이동 경로·소요 시간, 시설 영업시간·요금은 확인하지 않았고, discovery 수집 장소는 지역 가이드에 자동 연결되지 않는다. 실기기·스크린리더·운영 DB 미검증이다.

## [2026-12-01] ingest | 여행 기록 요약 (여행 종료 후)
- 바꾼 것: 여행 후(`after`)에만 `TripHome` 의 `TripStatusPanel` 아래에 읽기 전용 `TripRecordSection` 을 더했다. 기간·일차별 등록 일정(장소/메모 수·별칭)·통화별 경비·구매 완료 사올 것(n/m·JPY 합계)·메모·다음 여행 후보(보관함·사지 않은 사올 것)를 보여주고, 방문 완료·여행 사진은 저장된 값이 없어 `기록 없음`으로 밝힌다(방문 추정 금지). 새 페이지·새 테이블·새 저장 상태 없음.
- 새 파일: `src/tripRecord.ts`, `src/tripRecord.test.ts`, `src/TripRecordSection.tsx`, `src/lib/money.ts`, `wiki/features/trip-record.md`. 바뀐 파일: `src/TripHome.tsx`, `src/Sheet.tsx`(금액 형식 공유), `src/styles.css`, `tests/e2e/trip-status.spec.ts`, `package.json`, `DESIGN.md`, `wiki/index.md`, `wiki/features/trip-status-home.md`.
- 근거: `itinerary_items` 에 방문 완료 컬럼이 없고 여행 사진 저장 기능이 없으므로 추정하지 않았다(`src/logic.ts` Item, `src/lib/db.ts`). 계산 입력은 `trip.days`·`trip.expenses`·`trip.shopping`·`AppState.vault` 뿐이다.
- 검증: `node --experimental-strip-types --test src/tripRecord.test.ts` 10/10, `npm run check`(design 11/0/0·ECC pass·tsc 0·unit 281/281), `npm run build` 성공. Playwright `tests/e2e/trip-status.spec.ts` desktop 3/3·mobile 3/3 — 여행 전·중에는 `여행 기록 요약` 0, 여행 후에는 기간·실제 방문·여행 사진·`기록 없음` 표시, 기존 카테고리 내비·여행 메뉴 유지·가로 넘침 0(desktop·390px).
- 한계: 방문 완료·사진 기능 자체가 없어 값은 `기록 없음`으로만 나온다. 원격 운영 DB·실기기·스크린리더·320/841/2560 넘침·스크린샷 artifact 미검증.

## [2026-12-01] feat | 일본 긴급·안전 정보와 상황별 일본어 (여행 도구)
- 바꾼 것: 여행 도구(`src/Editor.tsx` `.tools`)의 7개 행 아래에 접히는 정적 블록 `긴급·안전 정보`(`src/JpSafetyGuide.tsx`)와 `상황별 일본어`(`src/JpPhraseBook.tsx`)를 더했다. 전화번호 7개(경찰 110·소방 119·해상 118·JNTO·총영사관·영사안전콜센터·영사 긴급)는 `tel:` 링크로 접지 않고 보이고, 총영사관 관할·주소·오시는 길·운영시간·이메일, 여권 분실 5단계(6,240엔+사진 500엔), 지진·재난·외국인 의료기관·관광객 지원·공식 링크를 확인일 2026-12-01과 함께 보인다. 8가지 상황 41표현은 한국어 의미·일본어 원문·발음과 `복사`(기존 `copyText`)·`큰 글자`(공통 `Modal`)를 제공한다.
- 기술 판단: 새 라우트·새 시트 타입·새 번역 API 없이 기존 도구 화면 안에만 넣었다. 전화번호는 `JP_EMERGENCY`(`src/curation.ts`)를 단일 소스로 쓰고 `src/jpSafety.ts` 는 `tel:` 만 파생한다. 정적 데이터는 번들에 있어 이 화면은 네트워크 요청을 하지 않지만, 기존 SW 는 한 번도 연 화면을 프리캐시하지 않으므로 첫 방문 오프라인 보장은 아니다. 일본어 원문에 한글을 섞지 않았고 발음은 가나·라틴만 썼다. 확인 날짜 2026-12-01로 `JP_EMERGENCY.checkedAt` 과 JNTO/총영사관 note 를 갱신했다.
- 새 파일: `src/jpSafety.ts`, `src/jpPhrases.ts`, `src/JpSafetyGuide.tsx`, `src/JpPhraseBook.tsx`, `src/jpSafety.test.ts`, `src/jpPhrases.test.ts`, `tests/e2e/jp-tools.spec.ts`, `wiki/features/jp-emergency-and-phrases.md`. 바뀐 파일: `src/Editor.tsx`, `src/styles.css`, `src/curation.ts`, `package.json`, `DESIGN.md`, `wiki/index.md`.
- 확인한 공식 값: 총영사관 대표 +81-6-4256-2345(민원 평일 09:00~16:00, 여권·재외국민 09:00~16:00, 공증 09:00~11:00/13:00~15:00, 비자 09:00~11:30·교부 14:00~16:00, 〒542-0086 大阪府大阪市中央区西心斎橋2丁目3-4, 난바역 25번 출구 도보 10분), 영사안전콜센터 +82-2-3210-0404(24시간·유료), 근무시간 외 +81-90-3050-0746, JNTO 050-3816-2787(24시간·365일, 해외 +81-50-3816-2787, 한국어), 간사이 2부 3현 관할, 여권 분실 6,240엔+사진 500엔·업무일 1~2일.
- 검증: `node --experimental-strip-types --test src/jpSafety.test.ts src/jpPhrases.test.ts` 10/10, `npm run check`(design 11/0/0·ECC pass·tsc 0·unit 273/273), `npm run build` 성공. Playwright `tests/e2e/jp-tools.spec.ts` desktop 1/1·mobile 1/1 — 도구 화면에서 `110`/`119` `tel:` 링크, 여권·지진·의료 접기 열기, JNTO Safety tips `https` 링크, `긴급 상황` 표현 `助けてください` 복사 후 클립보드 값 일치, 큰 글자 모달 열기·닫기, 가로 넘침 0.
- 한계: 일본어 표현은 작성자가 정중 표현으로 골랐고 원어민 검증을 하지 않았다(테스트는 한글 혼입·중복·필수 표현만 확인). 운영 DB·실기기·스크린리더·320/673/841/2560px 넘침·실제 전화 발신·비행기 모드 오프라인은 미검증이고, 전화번호·운영시간·수수료는 확인일 이후 바뀔 수 있다.

## [2026-12-01] fix | Google Maps 복구와 지도 아키텍처 잠금
- 원인: `7fa9678`이 `Editor`의 `MapImpl`을 `GoogleMap`→`VectorMap`으로, `Vault`도 `VectorMap`으로 바꾸고 지도 `idle`마다 `loadNearbyPois`→`/api/v1/nearby-pois` 자동 조회·`.fm-poi` 레이어를 추가했다. OpenFreeMap 스타일·OSM 래스터 폴백까지 붙어 사용자가 요청한 Google UI/UX가 사라졌다.
- 복구: `Editor`/`Vault`를 `GoogleMap`으로 되돌리고 `MapImpl = GoogleMap`, `clickableIcons: true`. `MapProps`의 `pois`·`onPoi`·`onVectorPoi`·`PoiPin` 계약과 POI 상세·저장·추가 경로를 제거했다. `VectorMap`·`FreeMap`·`poi*`·`mapPois`·`poiLookup`·`osmLookup`·`/api/v1/poi-lookup`·`maplibre-gl`·worker 복사·벤치·전용 E2E/CSS를 삭제했다. `/api/v1/nearby-pois`는 사용자 요청 기반 주변 대안용으로 유지했다.
- 유지: DB First, Quota Manager, 60초 캐시·요청 병합, `place_snapshots`, 30일 좌표, 좌표 기반 일정, 403/429/네트워크 오류 안내. Google 불가 시 다른 Provider로 자동 전환하지 않고 일정 목록·좌표·보관함을 유지한다.
- 보호: `AGENTS.md`·`DESIGN.md`·`CLAUDE.md`·`FREEBUFF.md`에 `[MAP ARCHITECTURE LOCK]`. `scripts/check-map.mjs` + `npm run map:check`(=`npm run check` 포함)가 GoogleMap 고정, 금지 Provider/자동 POI 흔적, `clickableIcons`, 보호 파일 SHA-256, 문서 원문을 검사한다. `MapImpl = FreeMap` 변조와 `loadPois(v)` 주입에서 실제 실패, 원복 후 통과했다.
- 검증: `npm run check` design 11/0/0·map 10/0·ECC 9/0/0·tsc 0·unit 273/273, `npm run build` 18 routes. `map-google.spec.ts` desktop/mobile 2/2(Google 타일, 일정 20·숙소 2 핀, Polyline, 카메라 유지, 최적화, Fold 344/673/841, 금지 요청 0), `google-offline.spec.ts` 2/2(403/429/네트워크), `offline-cache` 지도 장애 1/1, `flow` 1/1, `award-filters`의 `지도에서 보기` 1/1, `design-rich` 지도 fixture 1/1.
- 미검증: 네이티브 Google POI 정보창은 자동 좌표 클릭으로 재현하지 못했다. 모바일 동선 최적화 적용은 하단 내비가 버튼을 가려 desktop만 확인했다. 실제 쿼터 소진은 모사만 했다.
- 근거: `src/Editor.tsx`, `src/Vault.tsx`, `src/GoogleMap.tsx`, `src/MapView.tsx`, `scripts/check-map.mjs`, `scripts/map-lock.json`, `tests/e2e/map-google.spec.ts`, `tests/e2e/google-offline.spec.ts`, [개념 페이지](concepts/map-architecture-lock.md)

## [2026-12-01] feat | 방송·유튜브에서 만난 맛집 50곳
- 트리플 원문 4개를 분석해 프로그램/지역별 카드→장소 상세 구조만 참고했다. Street Food Fighter는 도쿄·후쿠오카만 확인되어 오사카 편을 만들지 않았고, 《배틀트립》·《짠내투어》·《원나잇 푸드트립》과 블로그만 언급된 가게는 제외했다.
- TV Osaka 《오사카 오쌍뽀》 31·《오토나타비》 8, TV Tokyo 《고독한 미식가》 3, YouTube 《오사카에사는사람들TV》 3·《성시경의 먹을텐데》 2·《백종원 출장 중 배고파》 3 = 50곳(오사카 41·교토 4·나라 5). 실제 시식 42·방문만 확인 8, GSI 좌표 exact 46·block 2·secondary 2, 블로그 출처 0, 광고·협찬은 전부 `unknown`.
- `src/broadcastGuide.ts` 정적 `Spot`+`BroadcastInfo`, `src/BroadcastFoodGuide.tsx`의 기존 `FilterChip`·`DiscoveryShelf`·`DiscoveryCard`, `JapanThemes` 3번째 탭, `TripDiscovery`의 방송 원본/출처 상세, `TripHome`의 `pinlog-*` 합성 ID로 Google 0회 저장·일정·지도 흐름을 구현했다. `discovery_*` DB Migration·대량 적재는 승인 전이라 하지 않았다.
- 검증: `npx tsc --noEmit` 0, 방송 데이터 unit 6/6, `npm test` 279/279, `npm run build` 18 routes, `design:check` 11/0/0, `map:check` 10개, E2E desktop/mobile 1/1, 390/673/1280px 가로 넘침 0·Google 요청 0. 운영 DB·실제 쿼터 소진·전 매장 현재 영업/가격·TV Osaka 타임스탬프는 미검증.
- 새 페이지: features/broadcast-food-guide. 갱신: features/japan-food-shopping-themes, index, issues.

## [2026-12-01] feat | 편의점 도감 외부 링크 버튼
- 여행 홈 `전체 상품 보기` 옆과 전체 도감 헤더에 `영맛살 편의점 도감` 새 탭 버튼을 추가했다. 기존 하단 출처의 같은 URL은 `CONVINI_DOGAM_URL` 상수로 공유한다.
- `iframe` 대신 네이티브 앵커(`target="_blank" rel="noopener noreferrer"`)를 써서 새 탭·키보드·새 창 열기 동작을 보존했고, 기존 `.btn` 스타일만 사용했다. 599px 이하에서는 `.cv-guide-actions`를 한 열로 왼쪽 정렬한다.
- 검증: `npm run check` — design 11/0/0, map 10, ECC 9/0/0, tsc 0, unit 279/279. `npx playwright test tests/e2e/shopping-list.spec.ts --project=desktop --project=mobile` 2/2 — 버튼 표시, URL, `target`, `rel`, 390/673/1280px 가로 넘침 0.
- 한계: 실제 새 탭에서 외부 사이트를 열어 조작하는 검증은 하지 않았고, 운영 배포도 하지 않았다. 갱신: `wiki/features/convini-guide.md`, `wiki/index.md`.

## [2026-12-02] ingest | 첨부 일본 쇼핑 목록 이식
- HTML 상품 703개를 별도 목록으로 이식하고 검색·필터·상세·사올 것 연결. 가격·출처는 미검증, 이미지 재사용 권리 미확인.
- 근거: src/japanShopping.json, src/JapanShopping.tsx, wiki/features/japan-shopping-list.md

## [2026-12-02] ingest | 첨부 쇼핑 사진 이식
- 사용자 요청으로 상품 사진 703개를 추출해 목록·상세·사올 것에 연결. 원본 바이트 대조 및 이미지 경로 검증 추가. 권리·운영 DB는 미확인.
- 근거: public/convini/trend-*.jpg, src/JapanShopping.tsx, wiki/features/japan-shopping-list.md

## [2026-12-02] ingest | 쇼핑 상품 DB SQL과 비로그인 모드
- 703개 상품을 수동 실행 SQL로 정리하고 DB 읽기·오류 안내 연결, 비로그인 기기 저장과 복원 설정 추가. 기존 계정 RLS 유지. 운영 DB 미적용.
- 근거: supabase/manual/japan_shopping_catalog.sql, src/JapanShopping.tsx, src/store.ts, src/proxy.ts, wiki/features/japan-shopping-list.md

## [2026-12-02] ingest | 쇼핑 카탈로그 운영 DB 확인
- 운영 Supabase에서 기존 상품 703개·ID 불일치 0·RLS 및 공개 읽기 정책을 조회했다. 기존 데이터가 있어 SQL을 중복 실행하지 않았다. 앱 배포 후 조회는 미확인.
- 근거: Supabase SQL Editor, wiki/features/japan-shopping-list.md

## [2026-12-02] fix | 기존 로그인 주소의 비로그인 홈 이동
- 운영 `/`는 비로그인 진입이 가능하나 `/login`은 로그인 화면이던 원인을 확인. 기존 URL을 홈으로 보내고 선택적 계정 진입과 기기 저장 안내를 추가했다.
- 근거: src/proxy.ts, src/store.ts, src/App.tsx, tests/e2e/japan-shopping.spec.ts, wiki/features/japan-shopping-list.md

## [2026-12-02] ingest | 769개 쇼핑과 맛집 후보·도시 검색 개선
- 769개 원본(기존 703개 불변·66개 추가), 13개 분류·편의점 보기·마스코트 제외, 후보 36곳과 명시적 실시간 검색, 오사카 3권역·평점/평가 필터 반영.
- 읽기 전용 공유는 사용자 선호만 확인했고 미구현, 운영 DB 신규 66건 미적용.
- 근거: src/JapanShopping.tsx, src/Explore.tsx, src/TripHome.tsx, src/restaurantCandidates.json, supabase/manual/japan_shopping_catalog_704_769.sql

## [2026-12-02] ingest | 쇼핑 769개 운영 DB 확인
- 사용자 승인 후 운영 DB를 조회해 769개 중 704~769번 66개와 번호 불일치 0건을 확인했다. 데이터가 이미 반영되어 SQL을 중복 실행하지 않았다.
- 근거: Supabase SQL Editor, supabase/manual/japan_shopping_catalog_704_769.sql, wiki/features/japan-shopping-list.md

## [2026-12-02] ingest | 여행 앱 UI/UX 7개 문제점 리팩토링
- 내비게이션 단순화: `HOME_CATS` 6개, 하단 여행 메뉴 `여행 홈 / 일정 / 탐색 / 저장 / 여행 도구`, 중복 CTA를 `일정`으로 통일.
- 발견 홈 피드: 가로 스크롤 카로셀 + `SpotDeduper` 1회 노출, 맛집·장소 카드 3줄 실용 정보, `CRITERIA.social` 내부 문구 정리.
- 액션 라벨: 장소 `저장` + `+ 일정 추가`, 편의점·쇼핑 `사올 것 담기`, 일정 추가 모달 `내가 저장한 장소` 탭 우선.
- 일본 쇼핑: 13개 대분류 유지, sticky 필터, `savedOnly` 토글.
- City Google Places: `rating >= 3.8` AND `userRatingCount >= 50`, 음식 카드 큐레이션 우선 + 실시간 더 찾기.
- 여행 중 1일차 타임라인 요약 카드와 `#/trip/:id?s=...` URL 공유 복원 연동.
- 검증: `npm run check` (design 11/0/0, map 10/0/0, ECC 9/0/0, tsc 0, tests 291/291), `npm run build` 통과. 브라우저 실기기 확인은 미실시.
- 근거: src/TripDiscovery.tsx, src/discoveryDedup.ts, src/JapanShopping.tsx, src/ConviniScreen.tsx, src/Explore.tsx, src/placePractical.ts, src/TripStatusPanel.tsx, src/TripHome.tsx, src/App.tsx, src/lib/tripShare.ts, src/Sheet.tsx, src/PlaceDetail.tsx, src/curation.ts, src/styles.css

## [2026-12-02] ingest | 일정 추가 이름 입력 선택화
- 장소 추가·수정에서 별칭 없이 진행하고 조회한 장소 이름을 표시한다. Google 이름 영구 저장은 하지 않는다.
- 근거: `src/Sheet.tsx`, `src/PlaceDetail.tsx`, `src/Explore.tsx`, `src/Editor.tsx`, `tests/e2e/design-rich.spec.ts`.

## [2026-12-02] ingest | 일정 장소명 복원과 역 표시
- 브라우저에서 나라역의 Google 이름 축약과 GU 지점 새로고침 시 이름 소실을 재현하고 수정했다. 기존 별칭과 Google 저장 제한을 유지하며 요청당 10곳으로 제한했다.
- 검증: 로컬 브라우저에서 두 장소를 일정에 추가하고 새로고침 후 이름을 확인했다. `npm run check` 292개, `npm run build`, `npm run wiki:check` 통과. 운영·실기기 확인과 성능 측정은 미실시.
- 근거: `src/logic.ts`, `src/places.ts`, `src/Editor.tsx`, `src/logic.test.ts`, `wiki/features/map-place-card-and-search.md`.

## [2026-12-02] ingest | GetPlace 사용량과 포트폴리오 근거
- 사용자가 제공한 일일 18/100·월간 18/800 스냅샷을 기록하고 한도 잔여를 계산했다. 이전 Google 프로젝트의 100회 소진과 앱 한 시점 값은 집계 범위·활동 조건이 달라 실제 감소율을 산출하지 않았다.
- DB First·지연 조회·중복 요청 제어·한도 보호의 역할, 과거 20→10 조건부 계산, 현재 별칭 없는 장소 최대 10회 조회와 실측 한계를 정리했다.
- 근거: `wiki/concepts/performance-and-cost-metrics.md`, `wiki/concepts/google-api-usage-guard.md`, `wiki/concepts/google-db-first.md`, `src/places.ts`, `src/Editor.tsx`, 사용자 제공 수치.

## [2026-12-03] ingest | 첨부 간사이 맛집 목록 이식
- 첨부 543곳을 기존 맛집 목록에 연결하고 도시·음식·상호 검색, 상세 정보, 원본과 장소 검색을 제공했다. 타베로그 자료는 사용자 확인 이용 허락에 근거하고 Google 평점·좌표와 검증되지 않은 자체 점수는 제외했다.
- 근거: src/kansaiGourmet.json, src/KansaiGourmetGuide.tsx, src/kansaiGourmet.test.ts, wiki/features/kansai-gourmet-package.md

## [2026-12-03] ingest | 트리플 수준 UX 리팩토링 (7개 문제)
- 내비게이션을 하단 여행 메뉴 5개 + 상단 6개 카테고리로 줄이고, 커버의 중복 `일정` CTA를 제거했다. 여행 중에는 상태 패널을 커버 위로 올려 오늘 타임라인·다음 장소·지도 바로가기를 먼저 보여 준다.
- 발견 피드의 NOW/EAT/CAFE/WALK를 가로 레일로 유지하면서 렌더마다 새 `SpotDeduper`를 쓰고 EAT 탭 미리보기를 아래 섹션보다 먼저 선점해 동일 `placeId` 중복을 0으로 만들었다. 카드는 썸네일·한글/일본어명·복사·평점·리뷰·기준일·메뉴·영업·예약 3줄 정보와 접힌 `정보 출처`로 정리했다.
- 일본 쇼핑은 원시 매장명 대신 13개 대분류, 390px sticky 2줄 필터, `담은 상품만 보기` 토글을 적용했다. City Places는 평점 3.8·리뷰 50 필터를 인기/카테고리 조회에 적용하고, 음식 카드는 사전 큐레이션을 먼저 연 뒤 `주변 실시간 더 찾기`에서만 실시간 호출한다.
- 없는 여행 주소에는 `?s=` 공유 토큰·계정 DB·JSON 내보내기 복원 안내를 보여 준다. 로컬 Supabase 상품 테이블 조회 실패로 실제 768개 상품 필터와 실제 Google 결과 분포는 미검증이며 게스트 세션으로 확인했다.
- 검증: `npm run check` 294/294(design 11·map 10·tsc 0), `npm run build` 18 routes 성공, 390/1280px 가로 넘침 0, 오사카 발견 피드 15장 중복 0.
- 근거: src/TripHome.tsx, src/TripDiscovery.tsx, src/SnsTrend.tsx, src/TripStatusPanel.tsx, src/JapanShopping.tsx, src/App.tsx, src/logic.ts, src/Explore.tsx, src/styles.css, src/ui-system.css, tests/e2e/*, wiki/features/{trip-home,trip-status-home,japan-shopping-list,explore-home}.md

## [2026-12-03] ingest | 간사이 맛집 DB 읽기 연결
- 승인된 독립 카탈로그 SQL을 로컬 Supabase에 적용하고 543건 데이터·접근 권한과 앱의 도시별 DB 읽기·오류 재시도를 검증했다. 운영은 인증 정보 부재로 미적용 상태다.
- 근거: supabase/manual/kansai_gourmet_catalog.sql, src/KansaiGourmetGuide.tsx, tests/kansai-gourmet-rls.test.ts, wiki/features/kansai-gourmet-package.md

## [2026-12-03] ingest | 간사이 맛집 DB 장애 대체 목록
- 운영 DB가 아직 준비되지 않았거나 비로그인·장애로 조회가 실패해도 첨부 목록을 표시하고 DB 재시도를 제공한다. 로그인 사용자의 DB 우선 조회와 RLS는 유지한다.
- 근거: src/KansaiGourmetGuide.tsx, tests/e2e/kansai-gourmet.spec.ts, wiki/features/kansai-gourmet-package.md

## [2026-12-03] ingest | 맛집과 편의점 첨부 데이터 노출
- 별도 버튼·별도 화면에 숨어 있던 맛집 543곳을 믿고 가는 맛집의 기본 추가 맛집 탭으로, 편의점 상품 139개를 편의점 홈의 별도 선반과 기존 전체 목록으로 연결했다. 공식 확인 정보와 첨부 정보는 구분한다.
- 근거: src/TripDiscovery.tsx, src/TripHome.tsx, src/KansaiGourmetGuide.tsx, src/ConviniScreen.tsx, src/JapanShopping.tsx, tests/e2e/kansai-gourmet.spec.ts, tests/e2e/japan-shopping.spec.ts

## [2026-12-03] ingest | 지도 실패 복구와 Phase 0 기준선
- `GoogleMap`을 `loading | ready | error`로 분리하고, 오류 카드에 원인·`다시 시도`·`일정 목록 계속`·`외부 지도 열기`를 추가했다. 오류는 지도 영역에만 있어 일정 목록 편집·순서 이동·저장을 막지 않는다.
- `src/lib/mapFallback.ts`에 외부 지도 URL(0곳 홈, 1곳 검색, 2곳 이상 길찾기·경유지 9개)과 오류 문구 정리를 분리하고 unit 6개를 추가했다. `MapProps.onContinue`로 목록 포커스·스크롤을 연결했다.
- 구현 중 루트 클래스 `map-error`가 오류 카드 선택자와 충돌하는 버그를 발견해 `is-error`로 분리했다.
- 검증: 게스트 390×844에서 정상 0·1·2핀·목록↔지도 실제 마우스 선택, 2.5초 지연 로딩 높이 차이 0, 403 오류·재시도 Google 요청 1→2회·목록 포커스/scrollY 405, 지도 실패 중 순서·2일차 이동 저장, 1차 로드 abort→재시도 성공(error 0·ready·핀 1·`.gm-style` 1), 빈 상태 안내. `npm run check` 301/301(design 11, map 10, ECC 9, tsc 0), `npm run build` 성공. E2E·673/841/1024/1440/2560·실기기는 미실행.
- 기준선: `docs/PROJECT_ARCHITECTURE.md` §14, `docs/baseline/2026-12-03-*.png`.
- 근거: src/GoogleMap.tsx, src/MapView.tsx, src/Editor.tsx, src/styles.css, src/lib/mapFallback.ts, src/lib/mapFallback.test.ts, tests/e2e/google-offline.spec.ts, scripts/map-lock.json, docs/PROJECT_ARCHITECTURE.md, wiki/concepts/map-architecture-lock.md, wiki/concepts/offline-and-failure-ux.md

## [2026-12-03] ingest | Phase 2 공통 디자인 시스템
- `Button`에 secondary/ghost 스타일을 실제로 연결하고, `Badge`·`ErrorState`를 공통 프리미티브로 추가했다. 홈·탐색·보관함·일정의 빈/오류 상태를 단일 primary CTA와 보조 설명으로 정리하되 기존 문구·데이터 모델은 유지했다.
- `BottomSheet`가 열릴 때 첫 가시 컨트롤로 포커스를 옮기고 Esc 닫기·트리거 복귀를 담당하도록 해 `Sheet.tsx`의 전역 Esc 리스너를 제거했다. FilterChip·탭·일정 카드 액션은 `--control-md` 44px로 올리고, 인라인 링크는 의사요소로 히트 영역만 넓혔다.
- axe가 저장된 장소 버튼의 `저장됨`/`저장 해제` 접근 이름 불일치, 지도 캔버스의 `aria-label` role 누락, 클러스터 마커 텍스트 불일치를 찾아 수정했다. 지도 protected 파일은 `role=region`·클러스터 문구만 바꾸고 `npm run map:lock`으로 지문을 갱신했다.
- 검증: `npm run check` 301/301(design 11, map 10, ECC 9, tsc 0), `npm run build` 성공, `npm run wiki:check` 통과. axe WCAG 2.2 AA 로그인+5개 화면 × 390/1280 위반 0, BottomSheet Esc/포커스 복귀, 390px 44px 이상, 200% 상당(640 CSS px·DPR 2) 넘침 0. 실제 브라우저 200%·실기기·스크린리더는 미확인.
- visual baseline 2개(여행 홈 1280·편의점 390)는 44px 변화를 반영해 갱신했고 관련 visual 2/2가 통과했다. 전체 `design-rich`는 반복 실행에서 14~16/20으로 흔들렸다: 현재 IA에 없는 ‘믿고 가는 맛집’ 링크·503 문구를 기대하는 오래된 테스트 3건과 `next build` 뒤 공유 dev 서버가 일부 라우트를 mount하지 못한 flake다. 신규 3개+axe 1개(desktop), axe 1개(mobile)는 별도 실행에서 통과했다.
- 근거: src/ui/index.tsx, src/ui-system.css, src/Sheet.tsx, src/App.tsx, src/Explore.tsx, src/Vault.tsx, src/Editor.tsx, src/GoogleMap.tsx, src/MapView.tsx, src/TripHome.tsx, src/SnsTrend.tsx, src/TripDiscovery.tsx, src/AreaCourseGuide.tsx, src/JapanThemes.tsx, src/ConviniScreen.tsx, scripts/check-design.mjs, tests/e2e/design-rich.spec.ts, DESIGN.md, wiki/features/design-system.md, wiki/index.md

## [2026-12-03] ingest | Phase 3 메인·추천 콘텐츠 빠른 탐색
- 여행 홈 상단에 `일정 n곳`·`장소 추가`를 두고, 발견·맛집·카페·관광·쇼핑·내 일정 주변 6개 앵커를 검색 헤더 아래 sticky로 붙였다. SPA 해시 라우터를 유지하려고 `href` 이동은 막고 `scrollIntoView`를 쓰며, 클릭 시 지연 챕터를 모두 펼친 뒤 즉시 이동하고 240/600ms에 위치를 보정한다.
- `WALK` 뒤에 `내 사올 것` 요약(구매 n/전체 n·남은 금액·4개 미리보기)을 두고 전체 상품은 일본 쇼핑 도구로 보냈다. `전체` 홈의 편의점은 4개 미리보기만 남기고 `편의점` 카테고리의 전체 화면은 유지했다.
- 카드 사진 실패 시 카테고리 아이콘 자리표시자, 검색 결과 없음 `EmptyState`+`지도 탐색 열기`, 저장/해제·일정 추가 `Toast`를 연결했다. 전체보기로 카드가 늘어나도 현재 앵커 `aria-current`가 유지된다.
- 검증: `tests/e2e/trip-discovery-phase3.spec.ts` desktop 4/4, `japan-shopping.spec.ts` 홈 편의점 미리보기 1/1, `npm run check` 301/301(design 11·map 10·ECC 9·tsc 0). fixture 초기 높이 390px 5,321px(6.3화면)·1280px 5,196px(5.77화면). `next build`는 공유 dev 서버 보호를 위해 실행하지 않았고 전체 E2E는 공유 DB 때문에 미실행.
- 근거: src/TripHome.tsx, src/TripDiscovery.tsx, src/TripStatusPanel.tsx, src/ui-system.css, tests/e2e/trip-discovery-phase3.spec.ts, tests/e2e/japan-shopping.spec.ts, wiki/features/trip-home.md, wiki/index.md

## [2026-12-03] ingest | Manus UI/UX 감사 후속과 반응형 게이트
- 첨부된 감사 원본 5개(01·02·04·06·08)를 `docs/ui-ux-audit/`에 보존하고, 03·05·07·09와 `07_SCREENSHOTS`는 미제공으로 명시했다. 원본 저장소 전체가 없어 동일 조건의 픽셀 전후 비교는 하지 않았다.
- PLAN-003: 일정 더보기에 `메모`·`지도 보기`·`삭제`를 추가하고, 기존 `estimateLeg(..., 'mixed')`로 다음 구간 `약 N분`을 표시했다. 599px 이하·480px 이하 목록 열에서는 44px 액션을 카드 아래로 내려 390px 제목 폭을 296px로 확보했다.
- MAP-001 잔여 경로: Google Demo Key 쿼터 소진 시 마커 생성 예외가 앱 전체를 언마운트하던 문제를 `try/catch`로 격리하고, 지도 오류 카드보다 장소 상세 카드를 위에 두어 닫기·편집이 가능하게 했다. Provider·마커 정책은 바꾸지 않았고 `map:lock` 지문을 갱신했다.
- RESP-005: `audit-responsive.spec.ts`로 360/390/430/344/673/720/768/840/1024/1280/1440px의 홈·일정·보관함 넘침 0, 일정 20곳, 44px 액션을 확인했다. axe 메뉴 열림 390/1280 위반 0.
- 검증: `npm run check` 301/301(design 11·map 10·ECC 9·tsc 0), `npm run build` 성공(17 routes), `plan-actions`+`audit-responsive` 2/2, `google-offline` 1/1(403·429·network abort), `trip-discovery-phase3` 4/4, `wiki:check`·`git diff --check` 통과.
- 한계: 실제 Google 정상 타일은 Demo Key 쿼터 소진으로 미확인, 실기기·Safari/WebKit·스크린리더·200% 확대·Lighthouse는 미검증. 감사 P2 보관함 CTA·공유 권한·출처 배지 규칙은 범위 밖.
- 근거: docs/ui-ux-audit/README.md, docs/ui-ux-audit/STATUS.md, docs/ui-ux-audit/screenshots/, src/Editor.tsx, src/optimizer.ts, src/GoogleMap.tsx, src/styles.css, src/ui-system.css, tests/e2e/plan-actions.spec.ts, tests/e2e/audit-responsive.spec.ts, tests/e2e/google-offline.spec.ts, wiki/features/ui-ux-audit-2026-12.md, wiki/features/itinerary-day-move.md, wiki/concepts/map-architecture-lock.md, wiki/concepts/offline-and-failure-ux.md

## [2026-12-03] ingest | Firefox/WebKit 지도 오류 격리와 레이아웃 스모크
- `design-browser.spec.ts`가 실제 Google SDK에 의존해 Demo Key 쿼터 console error → Next 개발 오버레이에 가려지던 문제를 분리했다. 지도 요청을 abort하고 오류 카드 상태에서 320/344/673/841/1280px 홈·일정·보관함을 확인해 Firefox/WebKit **2/2** 통과.
- 쿼터 소진 시 SDK가 로드되면 지도 안에 Google 자체 한도 문구가 남고 `data-map-status=ready`가 될 수 있음을 확인했다. 비공개 Google DOM 클래스 감지로 우리 오류 카드에 덮어쓰지 않았고, 운영 빌드의 동일 쿼터 화면은 미확인으로 남겼다.
- 근거: tests/e2e/design-browser.spec.ts, src/GoogleMap.tsx, docs/ui-ux-audit/STATUS.md, docs/PROJECT_ARCHITECTURE.md, wiki/features/ui-ux-audit-2026-12.md

## [2026-12-05] ingest | 간사이 핫플레이스 정제와 NOW 연결
- 첨부 570곳을 검토 대기 후보로 정리했다. 사진·Google 좌표·평점·가격·추정 점수는 제외했고 이름·ID 매칭은 전체 개별 확인 전이다.
- 공식 개장 발표와 OSM 좌표를 확인한 요도야바시 게이트타워, 개원 발표·공개 방문 영상·OSM 좌표를 확인한 우메키타의 숲을 각각 NOW 신상과 SNS에 추가했다. 우메키타 개장월의 원본 오류를 바로잡고 DB 피드가 있어도 편집 후보가 보이게 했다.
- 검증: `npm run check` 302/302, Playwright DB 피드·폴백 데스크톱/모바일 4/4, 8개 뷰포트 가로 넘침 0, NOW 영역 axe 390/1280 위반 0. 운영 DB·실기기·Google ID의 개별 대조는 미검증이다.
- 근거: data/curation/kansai-spots-candidates-2026-12.json, src/discoveryEvidence.ts, src/discoveryPlaceIds.ts, src/curation.ts, src/trend.ts, src/TripDiscovery.tsx, src/trend.test.ts, tests/e2e/kansai-spots.spec.ts, wiki/features/trip-home.md

## [2026-12-05] ingest | 간사이 핫플레이스 DB 전환
- 정적 추천으로 넣었던 두 장소를 기존 discovery DB·근거·Place ID 경로로 옮기고, SNS 상단 피드의 중복 선점 때문에 NOW에서 빠지던 문제를 고쳤다. 신상은 오픈 후 180일·SNS는 게시 후 120일만 허용하며 미래 날짜는 제외한다.
- 별도 검토 후보 테이블에 570건을 보관하고 로그인 사용자는 도시·이름 등으로 검색할 수 있다. 후보와 검증된 추천을 구분하며 로그인 사용자는 후보를 직접 쓸 수 없다. 로컬 DB에서 마이그레이션·후보 입력을 각각 두 번 실행해 기존 데이터 보존과 후보 570건·추천 2곳을 확인했다.
- 검증: `npm run check` 302/302, `npm run test:rls` 15/15, 로컬 DB 로그인 E2E 데스크톱·모바일 2/2, 8개 폭 가로 넘침 0·NOW axe 390/1280 위반 0. 운영 Supabase CLI에 접근 토큰이 없어 운영 적용·데이터 적재는 미실행, Google ID 개별 검증과 실기기 검사는 미확인이다.
- 근거: supabase/migrations/20261205100000_kansai_spot_candidates.sql, scripts/import-kansai-spots.mjs, src/KansaiSpotGuide.tsx, src/TripDiscovery.tsx, src/TripHome.tsx, src/discoveryBuild.ts, src/discovery.test.ts, tests/rls.test.ts, tests/e2e/kansai-spots.spec.ts, wiki/features/trip-home.md, wiki/concepts/recommendation-pipeline.md

## [2026-12-05] ingest | 메인 홈 트리플식 상태별 개편
- 트리플 사례(상태별 문구·행동, 여행 중 가이드)와 dev-team 4관점 리뷰를 바탕으로 `#/` 홈을 고쳤다. 히어로를 여행 중>가까운 예정>최근 연 여행 순으로 고르고, 상태별 h1·배지·CTA를 바꾸며, 목록을 `다가오는/지난 여행`으로 나누고, 푸터 관리 버튼을 `데이터 관리` details로 접었다.
- 여행 홈과 같은 `tripStatus`+목적지 시간대를 재사용하고 기기 로컬 기준 `dday()`를 삭제했다. 새 색·컴포넌트 없음.
- 검증: `npm run check` 303/303, `design:check` 통과, 게스트 브라우저 375/1280px 넘침 0·CTA 이동 확인. E2E 전체·axe·Visual 스냅샷은 미검증.
- 근거: src/App.tsx, src/tripPhase.ts, src/tripPhase.test.ts, src/ui-system.css, DESIGN.md, wiki/features/main-home.md

## [2026-12-05] fix | 간사이 등록 SQL의 canonical_url 호환성
- 운영 SQL Editor의 42703 원인은 SNS 근거 정규화 스키마에만 있는 canonical_url 컬럼을 INSERT와 충돌 대상으로 직접 지정한 것이었다. 공통 source_url과 기존 유일 제약을 사용하고 최신 스키마의 URL 정규화 트리거를 유지했다.
- 로컬 PostgreSQL 임시 스키마에서 정규화 적용 전후 각각 두 번 실행해 추천 근거 2건과 장소 ID 2건을 확인했다. 최신 트리거의 canonical_url 생성도 확인했다. 수정본의 운영 실행은 미확인이다.
- 근거: supabase/migrations/20261205100000_kansai_spot_candidates.sql, supabase/migrations/20261130120000_discovery_social_integrity.sql, wiki/features/trip-home.md

## [2026-12-05] ingest | 장소 상세 NOL 구조와 근처 맛집·명소
- 사용자가 준 NOL 도톤보리 상세를 기준으로 공통 `PlaceDetail` 순서를 바꿨다. 상품 목록(특색 체험) 자리에 DB `nearby_discovery_places`의 음식점·명소를 직선거리 순으로 넣고(`pickNearbyPicks`), 갤러리 1/N·기본정보 제목·가는 방법·리뷰 펼침을 더했다. 게스트는 로그인 안내.
- 검증: `npm run check` 305/305, E2E `place-detail-nearby` desktop/mobile 2/2. `trip-discovery.spec.ts` 실패는 변경 전에도 재현(기존). axe·Visual 미검증.
- 근거: src/PlaceDetail.tsx, src/lib/nearbyAlternatives.ts, src/lib/nearbyAlternatives.test.ts, src/ui-system.css, tests/e2e/place-detail-nearby.spec.ts, wiki/features/place-detail-and-gallery.md

## [2026-12-05] ingest | 첨부 간사이 사진 표시 (사용자 결정: 가능)
- 사용자가 개인 저장용이므로 첨부 사진을 모두 넣어도 된다고 결정했다. 명소 546(Google 지도 사용자 사진)·맛집 543(타베로그) URL을 `src/kansaiPhotos.json`으로 만들고 상세 갤러리·근처 추천·간사이 목록 썸네일에 표시한다. 실패 시 아이콘으로 대체.
- 검증: unit 306/306(사진 매칭 포함), E2E `place-detail-nearby` desktop/mobile 2/2(갤러리 사진 실제 로드), `kansai-spots` mobile 1/1. 링크 만료·공개 배포 약관은 issues 기록.
- 근거: src/kansaiPhotos.ts, src/kansaiPhotos.json, src/kansaiPhotos.test.ts, src/PlaceDetail.tsx, src/KansaiSpotGuide.tsx, src/KansaiGourmetGuide.tsx, src/ui-system.css, tests/e2e/place-detail-nearby.spec.ts, wiki/issues.md

## [2026-12-05] ingest | NOW에 첨부 간사이 데이터 표시
- NOW가 DB 근거 확인 장소만 그려 첨부 570·543곳이 안 보이던 원인을 확인하고, 첨부 화제도 상위 명소와 SNS 인기 맛집을 `SNS에서 화제인 장소`(첨부 자료) 선반으로 사진과 함께 추가했다.
- 검증: `npm test` 306/306, E2E `kansai-spots` desktop/mobile 2/2(axe·넘침 포함).
- 근거: src/kansaiNow.json, src/KansaiSpotGuide.tsx, src/TripHome.tsx, src/ui-system.css, tests/e2e/kansai-spots.spec.ts, wiki/features/trip-home.md

## [2026-12-05] ingest | 맛집 탭 첨부 자료 캐러셀과 근처 추천 상세 이동
- `src/kansaiGourmet.ts` `GOURMET_TABS`·`gourmetForTab`: 패키지에 탭 분류가 없어 필드로 근사(현지인=리뷰<1000·3.6↑, 한국인=번화가 지역, 줄=예약 불가·리뷰순, 선정=awards, 가성비=최저가 ≤¥1,000, 한 끼=도시별 대표 종류). 탭마다 "첨부 맛집에서 더 보기" 캐러셀(최대 20).
- `KansaiGourmetGuide`: 목록(`li` 펼침)을 `discover-rail` 카드로 교체, 영업 정보는 카드 안 `details`. `restaurantGuide` 는 `(tab) => ReactNode`.
- `PlaceDetail` 근처 추천: 120px 썸네일 가로 캐러셀, 누르면 Google 지도 대신 그 장소 상세(`pinlog-` 최소 카드)로 전환, "← 원래 장소" 버튼으로 복귀.
- 검증: `npm run check` 307/307, `place-detail-nearby`·`kansai-spots` E2E 통과. `kansai-gourmet` E2E는 변경 전에도 `추가 맛집` 탭을 못 찾아 실패(기존 문제, 미해결).

## [2026-12-05] ingest | 첨부 자료 카드 사진 정사각형
- `img.discover-card-photo`(NOW "SNS에서 화제인 장소"·첨부 맛집 카드)에 `aspect-ratio: 1/1; object-fit: cover`. 기존 규칙은 래퍼(`.discover-card-photo > img`)만 잡아 `<img>` 직접 사용 시 원본 비율로 늘어났다(`src/ui-system.css`). `kansai-spots` E2E에 정사각형 검사 추가.

## [2026-12-05] ingest | 믿고 가는 맛집 첨부 카드 정사각형·링크 정렬
- 믿고 가는 맛집의 첨부 맛집 카드도 `img.discover-card-photo` 규칙으로 정사각형임을 화면 캡처로 확인. 첨부 카드는 flex column 으로 바꿔 마지막 링크(지도·타베로그 원본)를 카드 하단에 맞춤(`src/ui-system.css`).

## [2026-12-05] ingest | NOW에 신규·급상승 첨부 선반 추가
- 같은 검증 장소만 반복되던 NOW에 패키지 태그 기반 선반 2개 추가: "새로 생긴 명소"(🆕 신규 명소, 오사카 6·교토 3·나라 2), "SNS에서 뜨는 중"(🔥 SNS 급상승, 화제도 순 최대 20, 나라는 0이라 숨김).
- `src/kansaiNow.json` 구조를 `{city:{buzz,fresh,rising}}` 로 변경, `KansaiNowShelf` 에 `kind` prop. 검증 선반("새로 문을 연 장소" 등)은 근거 확인 데이터만 그대로 유지.

## [2026-12-05] ingest | NOW 근거 확인 제한 해제 (사용자 결정)
- 사용자 결정: "근거가 확인된 곳만" 규칙을 없애고 우선 보여 준다. `새로 문을 연 장소`·`요즘 뜨는 장소`·`SNS에서 소개된 장소`는 DB 근거 목록 + 정적 큐레이션을 합치고(이전: DB 있으면 DB만), 뒤에 첨부 패키지 카드를 붙인다(신규 명소 → 새로 문을 연 장소, SNS 급상승·화제 → SNS에서 소개된 장소). 기준 표기는 `근거 확인·첨부 자료`.
- 별도 첨부 선반 3개와 `KansaiNowShelf` 제거, 카드·로더는 `src/kansaiNowCards.tsx`(`useKansaiNow`, `NowCard`, 카드 메타에 "첨부 자료" 표기).

## [2026-12-05] ingest | NOW 다른 테마 선반과 CAFE 첨부 데이터
- `src/kansaiNow.json` 에 도시별 `night`(🌙 야경 명소)·`korean`(🇰🇷 한국인 인기, 둘 다 buzz·fresh·rising·서로와 겹치지 않게 제외)·`cafe`(명소 카페 + 첨부 맛집 `카페`)·`dessert`(첨부 맛집 디저트·스위츠·베이커리, 타베로그 점수 순) 추가.
- NOW에 `야경이 예쁜 곳`·`한국인 여행객이 많이 가는 곳` 선반, CAFE 두 선반 뒤에 첨부 카드. 맛집 카드는 `타베로그 원본 ↗` 링크(`NowItem.l`). E2E에서 야경 선반과 SNS 선반 키가 겹치지 않음을 검사.

## [2026-12-05] ingest | 첨부 장소 바로 상세 열기와 포트폴리오 UX 사례 문서
- NOW·CAFE 첨부 카드: 좌표가 있으면(`kansaiNow.json` 명소 190/298건에 lat·lng 추가) 이름을 눌러 검색 목록 없이 바로 상세 모달(`openNowItem`, 폴백 ID, Google 호출 0회). 좌표 없는 첨부 맛집은 기존 장소 검색 유지.
- `docs/PORTFOLIO_UX_DOGFOODING.md`: 직접 사용하며 고친 UX 8건(불편→원인→해결→결과, 커밋 근거) 정리. `docs/INTERVIEW_QA.md` 에서 링크.

## [2026-12-05] ingest | 장소 상세를 전체 화면 페이지로, 카드 전체 클릭
- `TripHome` 장소 상세: 바텀시트 모달 → `th-place-page`(화면 전체, 상단 고정 바 "← 뒤로" + 장소명, 본문 최대 760px). 열 때 `history.pushState` 로 `#/trip/<id>/place` 를 쌓아 브라우저·기기 뒤로가기로 닫힘, 새로고침 시 `/place` 는 정리. 네이티브 dialog 는 유지해 포커스 트랩·`dialog "장소 상세"` 테스트 호환.
- 카드 전체 클릭: `.discover-card`·`.discover-dish` 의 h4 버튼 `::after` 를 카드 전체로 늘리고 다른 버튼·링크는 `z-index:1` 로 위에 둔다(사진을 눌러도 상세).
- 검증: `npm run check` 307, `kansai-spots`(사진 클릭·전체 화면 크기·URL·뒤로가기)·`place-detail-nearby` E2E 통과. `award-filters` E2E 는 변경 전에도 실패(기존 문제).

## [2026-12-06] ingest | 통합 패키지 신규분(쇼핑 770~900·탐닉 맛집)과 일차 색 구분
- `kansai_all_data_package.zip` 비교: 명소 570·맛집 543 JSON은 기존과 동일(cmp). 신규는 쇼핑 131개(770~900, 기존 1~769 내용 변경 0)와 @space_tamnik 맛집 145곳.
- 쇼핑: `supabase/manual/japan_shopping_catalog_770_900.sql`(기존 ID 충돌 시 중단, 덮어쓰기 없음). 이미지는 첨부 HTML `ITEMS[].img` 내장 JPEG를 `public/convini/trend-770~900.jpg` 로 추출(JPEG 시그니처 확인). **운영 DB 적용은 수동 실행 필요(미적용).**
- 탐닉: `kansaiNow.json` 에 도시별 `tamnik`(극찬→추천(good)→보통, 아쉬움(negative 6곳) 제외; 오사카 85·교토 52·나라 2). NOW `유튜버가 먹어 보고 평가한 맛집` 선반, 카드 링크는 원본 영상. 좌표가 있어 바로 상세. 사진 없는 첨부 카드는 아이콘 자리표시(`.kn-photo-empty`).
- 일차 색: 사용자 결정으로 `DAY_COLORS` 를 파랑·틸·슬레이트 계열에서 hue가 다른 7색(파랑·주황·초록·보라·장미·틸·황토)으로 교체, `--color-day-1~7` 토큰과 DESIGN.md 금지/예외 문구 갱신. 단위 테스트(중복 0·흰 글자 대비 4.5:1↑), E2E(일차 점 색 모두 다름).
- `japan-shopping` E2E "비로그인 여행…새로고침 후 유지"는 변경 전에도 실패(기존 문제).

## [2026-12-06] ingest | 쇼핑 770~900 SQL을 SQL Editor 호환으로 수정
- 증상: Supabase SQL Editor 실행 시 `relation "pinlog_new_products" does not exist`. 원인: `on commit drop` 임시 테이블이 문장 단위 커밋으로 다음 문장 전에 사라짐.
- 조치: `supabase/manual/japan_shopping_catalog_770_900.sql` 을 임시 테이블 없는 단일 `DO` 블록(충돌 검사 → `on conflict do nothing` → 추가 수 notice)과 확인 쿼리로 교체. 로컬 Postgres 에서 begin/rollback 으로 실행해 131행·max 900 확인. 같은 패턴의 `japan_shopping_catalog_704_769.sql` 도 같은 문제가 있을 수 있음(미확인).
- 같은 날: 사용자가 여전히 같은 오류를 받음(수정 전 사본 실행으로 판단, 수정본엔 해당 이름 0건). `japan_shopping_catalog_704_769.sql` 도 같은 DO 블록 방식으로 교체, 로컬에서 두 파일 연속 실행(704~769 66개 + 770~900 131개) 확인.

## [2026-12-06] ingest | 가로 스크롤 칩 아래 테두리 잘림 수정
- 증상: 맛집 탭·음식 종류 칩(선택된 "고기요리" 등) 아래 테두리 1px이 잘림. 원인: `styles.css` 의 예전 밑줄 탭 규칙 `.discover-tabs button { margin-bottom: -1px }` 이 남아, 공통 칩 컨테이너의 `overflow-y: hidden` 이 아래 1px을 잘랐다.
- 조치(`src/ui-system.css` 공통 칩 계약): 버튼 `margin: 0`, 컨테이너 `padding: 3px 0`(테두리·포커스 링 여유).
- 전수 검토: `tests/e2e/scroll-clip.spec.ts` 가 여행 홈·일정·탐색·도구·쇼핑·보관함·도시 탐색·홈에서 overflow 컨테이너 안 테두리 있는 컨트롤의 세로 잘림을 검사. 수정 전 커밋에서는 여행 홈 맛집 칩 15건 이상 검출, 수정 후 0건(데스크톱·모바일).

## [2026-12-06] ingest | 탐닉 맛집 카드에 YouTube 썸네일
- 원인: @space_tamnik 패키지(JSON·GeoJSON·지도 HTML)에 사진 필드가 없고, 기존 첨부 사진(`kansaiPhotos.json`)과 Place ID 일치도 0/145건.
- 조치: 원본 영상 ID로 `https://i.ytimg.com/vi/<id>/hqdefault.jpg`(API 키·호출 없음, 약 14KB, 쇼츠도 양옆이 흐린 배경이라 정사각 크롭 가능)를 `kansaiNow.json` tamnik 139건 `photo` 에 채움. `oardefault`(세로 1080×1920, 약 260KB)는 용량 때문에 제외.
- 같은 날 갱신: 사용자가 사진이 들어간 새 패키지(`space_tamnik_kansai_package.zip`)를 줌. 식당 145곳·필드는 이전과 동일, `photo`/`thumb`(base64)·`imageFile` 만 추가(143/145). 매장 실사(240px, 약 17KB, 총 2.3MB)를 `public/tamnik/<placeId 앞 12자>.jpg` 로 복사하고 tamnik 137건 `photo` 를 로컬 경로로 교체, 사진 없는 2건만 YouTube 썸네일 유지. 사진 출처는 패키지에 명시 없음(미확인) — 링크가 Google Places 라 Google 사진일 가능성이 있어 사용자에게 알리고 승인받아 적용.

## [2026-12-06] ingest | 맛집 탭을 트리플식 한 줄 목록으로
- `PINLOG 추천 맛집` 대신 첨부 맛집 카탈로그를 도시·지역·정렬 필터가 있는 한 줄 목록(`GourmetList`)으로 표시. DB 조회는 `useGourmetCatalog` 훅으로 묶어 기존 `KansaiGourmetGuide` 와 공유. 자세한 결정은 [trip-home](features/trip-home.md).
- E2E `design-rich.spec.ts` 의 3건(100·282·381행)은 변경 전 커밋에서도 실패함을 확인.

## [2026-12-06] query | 첫 로그인 후 메인 화면 3초 로딩 원인 조사
- 코드 수정 없음. 로컬 측정·코드 추적·dev-team 4역할·ECC performance-optimizer 리뷰 결과를 [초기 로딩 분석](concepts/initial-load-performance.md)에 정리.
- 핵심: 프록시와 클라이언트가 각각 `getUser()` 로 Auth 서버를 왕복한 뒤에야 `loadState` 실행. 호스팅 프로젝트는 대칭 키라 `getClaims()` 전환만으로는 효과 없음. `city-image`·`place-image`·`place-link`·`translate` 는 프록시만이 인증 보호.
- 운영 빌드 기준선은 미측정.

## [2026-12-06] ingest | 맛집 탭을 보내 준 패키지 분류로 필터링
- 탭 숫자가 검증 후보 DB에서 오던 것을 원본 패키지의 `localRecommended`·`priceTier`·`prosCons`(단점의 대기·줄) 분류로 바꿈. 한국인 여행객은 탐닉 자료. 자세한 결정·숫자는 [첨부 간사이 맛집 목록](features/kansai-gourmet-package.md).
- 오사카 미쉐린 필터(검증 DB)는 간사이 탭에서 빠짐 → [issues](issues.md).

## [2026-12-06] ingest | 첫 로그인·재방문 로딩 개선 적용과 운영 빌드 측정
- 운영 빌드(CPU 4배·왕복 150ms·10Mbps, 7회 중앙값): 첫 로그인 1,528→1,045ms, 재방문 995→494ms. 측정 스크립트 `npm run bench:load`. 자세한 내용·함정(App 안 Suspense)은 [초기 로딩 분석](concepts/initial-load-performance.md).
- E2E: 변경 후 남은 실패 6건(`flow` 모바일, `offline-cache:60`, `shopping-list:29` 데스크톱·모바일 등)은 변경을 뺀 코드에서도 같은 6건 실패 → 기존 실패.

## [2026-12-06] query | 모바일 일정 화면 Google 지도 미표시 원인
- 원인: Maps JavaScript Demo Key 일일 할당량 소진(콘솔 메시지로 확인). 화면 크기와 무관(데스크톱도 동일). 앱이 오류를 감지하지 못하는 문제와 E2E 의 실제 키 사용은 [issues](issues.md)에 기록. 코드 변경 없음.

## [2026-12-06] ingest | Google 지도 인증·할당량 실패 감지
- `gm_authFailure` 가 로드 뒤에 와도 지도 오류 카드로 바뀌게 수정(`src/places.ts`, `src/GoogleMap.tsx`, 사용자 승인 후 `map:lock` 갱신). E2E `map-auth-failure.spec.ts` 추가. [오프라인·장애 UX](concepts/offline-and-failure-ux.md), [issues](issues.md) 갱신.

## [2026-12-06] ingest | Google 실패 시 대체 지도(Leaflet + OSM)
- 사용자 승인으로 MAP LOCK 예외 추가(`AGENTS.md`·`DESIGN.md`·`CLAUDE.md`·`FREEBUFF.md`, `scripts/check-map.mjs`). `src/FallbackMap.tsx`·`src/FallbackMap.css` 신규, `GoogleMap.tsx` 오류 분기에서 dynamic import, `leaflet` 의존성 추가. 장애 E2E 3개 갱신. [지도 잠금](concepts/map-architecture-lock.md), [대안 검토](concepts/map-api-alternatives.md), [오프라인·장애 UX](concepts/offline-and-failure-ux.md) 갱신.

## [2026-12-06] ingest | discovery 503 완화(수집 상태 조회 선택화)
- 운영 DB 스키마 드리프트(`discovery_sources.last_status` 없음) 재확인. `src/app/api/v1/discovery/route.ts` 가 sources 조회 실패를 503 대신 빈 상태로 처리. 운영 배포에 대체 지도 코드(45e9475) 포함 확인. [discovery 503](concepts/discovery-schema-and-503-recovery.md).

## [2026-12-06] ingest | 모바일 일정 순서 터치 드래그
- HTML5 draggable 이 터치에서 동작하지 않아 레일 포인터 드래그 추가(`src/Editor.tsx`, `src/styles.css`). E2E `reorder.spec.ts`. [일차 이동](features/itinerary-day-move.md).

## [2026-12-06] ingest | 지도 '이 지역 찾기'를 저장 장소(DB)로
- 카테고리·'이 지역 찾기'가 Google Places 대신 `/api/v1/nearby-pois?cat=`(discovery_places)만 조회. `src/Editor.tsx`, `src/Sheet.tsx`, `src/lib/nearbyAlternatives.ts`, `src/app/api/v1/nearby-pois/route.ts`. E2E `map-saved-nearby.spec.ts`, `map-google.spec.ts` 조정. [지도 장소 카드·검색](features/map-place-card-and-search.md).

## [2026-12-06] ingest | DB 장소 음식 종류 아이콘·라벨
- 사진 없는 근처 맛집·저장 장소 결과에 OSM cuisine·상호명 기반 아이콘·한국어 라벨(`poiCuisineOf`). `src/logic.ts`, `src/PlaceDetail.tsx`, `src/Editor.tsx`, `src/logic.test.ts`. [음식 종류 아이콘](features/cuisine-icons-and-photos.md).

## [2026-12-06] ingest | SNS NOW 날짜 조건 완화
- 원본 링크만 있으면 날짜 없음·120일 경과도 노출, YouTube API 행은 확인 30일 규칙 유지. `src/discoverySocial.ts`, `src/app/api/v1/discovery/route.ts`, `src/SnsTrend.tsx`, `src/discoverySocial.test.ts`. 운영 1곳 원인은 미확인. [SNS 트렌드](concepts/sns-trend-discovery.md).

## [2026-12-06] ingest | 더 보기 자동 불러오기
- 공통 `MoreButton`(`src/ui/index.tsx`)으로 페이지 '더 보기'를 스크롤 시 자동 실행. [더 보기 자동 불러오기](concepts/auto-load-more.md).

## [2026-12-06] ingest | 음식 종류 대표 사진
- 사진 없는 근처 맛집·상세에 음식 종류별 Commons 대표 사진(330px 핫링크), '대표 사진'·실제 가게 아님 표기와 저작자·라이선스. `src/cuisinePhotos.ts`, `src/PlaceDetail.tsx`, `src/logic.test.ts`, `tests/e2e/place-detail-nearby.spec.ts`. [음식 종류 아이콘·사진](features/cuisine-icons-and-photos.md).

## [2026-12-06] ingest | 대체 지도 검색 결과 핀 표시
- `src/FallbackMap.tsx` 가 이동마다 `onView`, `focus` 이동 처리. dev-team(PM·Architect·Developer·QA) 검토 반영. E2E `map-auth-failure.spec.ts` 추가. [오프라인·장애 UX](concepts/offline-and-failure-ux.md).

## [2026-12-06] ingest | 첨부 패키지-3 로컬 사진·탐닉·트렌드 915
- `kansai_all_data_package-3.zip`·`PINLOG_DATA_MAP.md`·`PINLOG_UIUX_TRIPLE_AUDIT.md` 의 P0 3건 반영: 로컬 이미지 번들(`public/kansai/{gourmet,spots}`, 탐닉 +8장, 트렌드 901~915), `kansaiPhotos.json` 1,087건·`kansaiNow.json` 300카드 로컬 경로, 탐닉 6곳 추가, `japan_shopping_catalog_901_915.sql`, 쇼핑 헤더 같은 모집단 숫자, 맛집 DB 실패 문구 완화. [첨부 간사이 맛집](features/kansai-gourmet-package.md), [일본 쇼핑 목록](features/japan-shopping-list.md), [장소 상세](features/place-detail-and-gallery.md), [issues](issues.md).

## [2026-12-07] ingest | Google GetPlace 자동 호출 0회 (DB First 완성)
- 자동 GetPlace 4경로 제거: 일정 이름 자동 복원(`ensurePlaceNames` → 버튼), 좌표 없는 `ensure()` 자동 조회(+`'loading'` 때문에 L2 좌표를 못 쓰던 버그), 탭 복귀·1분 자동 재조회, 상세 카드 자동 조회. `details()` single-flight. `src/places.ts`, `src/Editor.tsx`, `src/PlaceDetail.tsx`.
- 기존 일정·보관함 장소에 OSM·편집 카탈로그 이름·좌표를 스냅샷으로 이전: `supabase/migrations/20261207100000_place_snapshot_catalog_backfill.sql`(뷰+RPC, 재실행 안전), `src/lib/placeSnapshotCache.ts`, `src/lib/database.types.ts`.
- `#/usage`에 DB 조회 성공·비율·절약 GetPlace·GetPlace 월 잔여. `src/googleUsage.ts`, `src/Usage.tsx`.
- E2E `tests/e2e/db-first-getplace.spec.ts`: 30곳 여행 진입+새로고침 10회 이전 22회 → 0회. [Google Maps DB First](concepts/google-db-first.md), [사용량 보호](concepts/google-api-usage-guard.md), [성과 지표](concepts/performance-and-cost-metrics.md). README·`docs/GOOGLE_MAPS_API_OPTIMIZATION.md`·`docs/database.md` 갱신.

## [2026-12-07] ingest | 자체 데이터 장소 새로고침 후 '저장된 장소' 수정
- 원인: `pinlog-` 장소(저장 장소 DB·추천·방송·행사) 이름이 메모리에만 있어 새로고침 시 유실. 수정: `ownPlaceSeeds` 스냅샷 저장(`src/places.ts`, `src/Editor.tsx`, `src/Vault.tsx`, `src/lib/placeSnapshotCache.ts`), `curatedSpotForId` pinlog 조회(`src/lib/curatedPlace.ts`, `src/events.ts`, `src/TripHome.tsx`), 기존 데이터 `supabase/migrations/20261207120000_place_snapshot_pinlog_backfill.sql`. E2E `tests/e2e/map-saved-nearby.spec.ts`. [Google Maps DB First §0](concepts/google-db-first.md).

## [2026-12-07] ingest | 일정 장소 이름을 항목 별칭으로 DB 저장
- 원인(운영): Google 검색으로 넣은 장소가 별칭 없이 저장돼 새로고침 시 `저장된 장소`. 사용자 결정으로 추가 시 이름을 `itinerary_items.alias`/`stays.alias`에 저장(`entryName` in `src/places.ts`, `src/Sheet.tsx`, `src/Editor.tsx`, `src/Explore.tsx`), 기존 항목은 이름 불러오기 1회 후 별칭 저장. E2E `tests/e2e/db-first-getplace.spec.ts` 2건 추가. [Google Maps DB First §0](concepts/google-db-first.md), [issues](issues.md).

## [2026-12-07] ingest | '이 지역 맛집 찾기' 쏠림·교토 0건 수정
- 운영 진단: 오사카 결과 60곳이 화면 중심 300m 안(중심 거리순), 교토·나라 0건(운영 `discovery_places`에 행 없음). `spreadInView` 격자 샘플링 + 4분면 읽기(`src/app/api/v1/nearby-pois/route.ts`, `src/lib/nearbyAlternatives.ts`), 머리말 문구(`src/Sheet.tsx`), 운영 적재 SQL `supabase/manual/discovery_places_*.sql`. 테스트: 단위 `nearbyAlternatives.test.ts`, E2E `map-saved-nearby.spec.ts`. dev-team(PM·Arch·Dev·QA) 검토 반영. [지도 장소 카드와 검색](features/map-place-card-and-search.md).

## [2026-12-07] ingest | 맛집 전체보기·카드 상세 바로 열기
- 레일 '더 보기' → `전체보기 N` 세로 격자(`RailOrAll`, `src/KansaiGourmetGuide.tsx`), 맛집·명소 카드 → 검색 목록 없이 첫 결과 상세(`openByName`, `src/TripHome.tsx`, `src/KansaiSpotGuide.tsx`). E2E `kansai-gourmet.spec.ts`·`kansai-spots.spec.ts`. [첨부 맛집 패키지](features/kansai-gourmet-package.md).

## [2026-12-07] ingest | 교토·나라 적재 SQL 운영 스키마 맞춤
- 운영 `discovery_places`에 `address`·`opening_hours`·`phone` 열이 없어 SQL 실행 실패(42703). 교토·나라는 세 열이 모두 비어 있어 빼고 다시 추출(`supabase/manual/discovery_places_*.sql`). 세 열을 지운 임시 표 리허설: 4,594·860행, 재실행 0행. 운영 스키마가 로컬 마이그레이션과 어긋남 → [issues](issues.md).

## [2026-12-07] ingest | 운영 DB 동기화 (prod_sync_20261207.sql)
- 운영 SQL 편집기 읽기 전용 점검: postgis·discovery 열 18·함수 6·인덱스 7·트리거 1 누락, 데이터 discovery_places 오사카 8,102/교토 0/나라 0, evidence 3, sources 4, curated_spot_keys 38, kansai_spot_candidates 0. `supabase/manual/prod_sync_20261207.sql`(converge 마이그레이션 본문 + 쇼핑 카탈로그 4개 + 로컬 데이터 pg_dump `--on-conflict-do-nothing`) 한 파일로 대체(교토·나라 5개 파일 삭제). 로컬 리허설 2회 동일 → 운영 적용 COMMIT: 오사카 10,986·교토 4,594·나라 860, evidence 1,734, sources 7, curated_spot_keys 16,355, curated_place_ids 10, kansai_spot_candidates 570, 쇼핑 915. 운영 API 교토·나라 각 60곳 확인. 직접 연결 주소는 IPv6 전용이라 Session pooler(`aws-1-ap-southeast-1`) 사용. [지도 장소 카드와 검색](features/map-place-card-and-search.md).

## [2026-12-07] ingest | 탐색 결과 카드에 DB 장소 사진
- '장소 탐색 · 일정에 추가' 결과 카드에 첨부 패키지 실제 사진 → 음식 종류 예시 사진(이 가게 아님 표기) → 아이콘 순으로 표시(`src/Sheet.tsx`, `src/PlaceDetail.tsx` `PickThumb` export, `src/styles.css` `.pcard-main`). E2E `map-saved-nearby.spec.ts`가 사진 로드 확인. 로컬 `.env.local`의 `NEXT_PUBLIC_SUPABASE_*`가 빠져 있어 로컬 값으로 다시 채움. [지도 장소 카드와 검색](features/map-place-card-and-search.md).

## [2026-12-07] ingest | SQL 파일 저장소 제외·기록 정리
- 사용자 요청으로 모든 `*.sql`(supabase/migrations 27개, supabase/manual 6개, vendor 1개)을 git 전체 기록에서 지우고(`git filter-repo --path-glob '*.sql' --invert-paths`) `.gitignore`에 `*.sql` 추가. 파일은 로컬에만 남는다. 코드 변경·커밋 수(75)는 그대로, 해시만 바뀜. 함정: 새로 클론하면 마이그레이션이 없어 `supabase db reset`으로 로컬 DB를 만들 수 없다 → [issues](issues.md).

## [2026-12-07] ingest | 마커 위 미리보기 카드·전체 화면 상세
- 사용자 승인(MAP LOCK)으로 지도에 `popup` 계약 추가(`src/MapView.tsx`·`src/GoogleMap.tsx`·`src/FallbackMap.tsx`, `npm run map:lock`). `PlacePeek`(마커 위 작은 카드) → '자세히 보기' 전체 화면 `PlaceDetail`(Modal `th-place-page`, 뒤로가기로 닫힘), `src/Editor.tsx`. 트리플 실제 화면은 공개 자료로 확인 못 함(앱이 NOL로 통합) → dev-team 검토로 '덮는 전체 화면 + pushState' 선택. 실제 Google 지도로 데스크톱·모바일 확인 중 키 일일 한도에 걸려 이후는 스텁·대체 지도로 검증. 기존 실패 8건(`flow`·`design-rich`)은 변경 전에도 실패. [지도 장소 카드와 검색](features/map-place-card-and-search.md).

## [2026-12-07] ingest | 목록 트리플식 한 줄 설명 + 포트폴리오 의사결정 기록
- `src/lib/placeOneLiner.ts`
  - 신규: `placeOneLiner`, `menuOneLiner`
  - 테스트: `src/lib/placeOneLiner.test.ts`를 `npm test`에 추가
- 연결: `KansaiGourmetGuide.tsx`, `TripHome.tsx`, `Sheet.tsx`
- E2E: `gourmet-list.spec.ts`에 설명 줄 검사 추가
- 문서: `docs/PORTFOLIO_DECISIONS.md` 신규 (작업 4건의 고민 흐름)
- 기존 실패: `trip-discovery.spec.ts`의 "장소 상세" dialog가 이번 변경 전(HEAD)에도 실패한다. 원인 미확인.

## [2026-12-07] ingest | 탐닉 실제 가게 사진 색인 추가와 이름 매칭 완화
- `src/kansaiPhotos.json`: 탐닉 145곳 추가, 총 1,232건
- `src/kansaiPhotos.ts`: 이름 포함 + 150m 매칭 추가(지역명 오매칭 방지 조건 포함)
- 테스트: `src/kansaiPhotos.test.ts`
- 결과: DB 장소 중 실제 사진이 붙는 곳 250 → 318곳

## [2026-12-07] ingest | 간사이 첨부 카드와 실제 장소 사진 연결
- 맛집·탐닉·명소 카드에서 선택한 사진을 상세까지 전달하며 동명 결과와 검색 실패에도 첨부 사진을 우선한다. 탐색과 근처 추천에서 음식 종류 예시 사진을 제거했다.
- 25장의 출처를 확인해 갱신했다. 사진 색인 1,232 → 1,257개, JPEG 디코딩 1,257/1,257. 개장 예정인 이머시브 저니 오사카 1곳은 공식 안내를 연결했다.
- 근거 파일은 `src/kansaiPhotos.json`, `src/kansaiNow.json`, `src/PlaceDetail.tsx`, `src/TripHome.tsx`와 `tests/e2e/kansai-gourmet.spec.ts`다. [첨부 맛집](features/kansai-gourmet-package.md)·[상세 갤러리](features/place-detail-and-gallery.md)·[지도 장소 카드](features/map-place-card-and-search.md)·[음식 아이콘·사진](features/cuisine-icons-and-photos.md)·[알려진 문제](issues.md)를 연동했다.
- 검증은 `npm run check`(단위 테스트 317개), `npm run build`, 간사이 카드·지도·근처 추천 Playwright 데스크톱/모바일 12개, `npm run wiki:check`를 통과했다. 320·390·673·841·1024·1280·1440·2560px에서 가로 넘침과 해당 영역 axe를 확인했다.

## [2026-12-08] ingest | 대체 지도 안내 닫기 겹침 수정과 일정 휴무일 안내
- `src/styles.css`: `.map-state.is-fallback`을 z-index 1002로 올려 '이 지역 찾기'(1001)가 '안내 닫기'를 가리지 않게 했다.
- `src/logic.ts` `closedOnWeekday`·`weekdayOf`, `src/places.ts` `useOpeningPeriods`, `src/Editor.tsx`: 이미 불러온 Google 정규 영업시간(`openingPeriods`)에 그 날 요일 영업 구간이 없으면 일정 카드에 "M/D(요일) 휴무일일 수 있어요"를 표시한다. 새 Google 호출은 없고, 상세를 불러오지 않은 장소·OSM 원문 영업시간·공휴일 특별 휴무는 판단하지 않는다(미확인).
- 테스트: `src/logic.test.ts`. `npm run check`의 실패 2건(`src/convini.test.ts`, `supabase/manual/*.sql` 없음)은 SQL 미포함 결정에 따른 기존 문제다.
- 이 PC 클론에서 `core.autocrlf=true` 때문에 CRLF로 체크아웃되어 `map:check` 지문·ECC 검사가 실패했다. 저장소 로컬 `core.autocrlf=false`로 바꾸고 다시 받아 해결했다.

## [2026-12-08] ingest | 내장 간사이 장소 검색(역·거점 162 + 명소 570)
- 첨부 패키지 `kansai_general_places_package.zip`을 `scripts/import-kansai-places.mjs`로 `src/kansaiPlaces.json`(732곳)과 `public/kansai/places/`(사진 150장), `src/kansaiPhotos.json`(1,407개)으로 넣었다.
- `src/kansaiPlaces.ts` `searchKansaiPlaces`, `src/places.ts` `searchText`: 내장 결과를 먼저, Google 결과를 뒤에 붙이고 Google 실패 시 내장 결과만 보여준다. `src/Editor.tsx`: 지도 없이도 텍스트 검색 실행.
- 사용자 결정: Google 콘텐츠 영구 저장(약관 위험 수용) → [issues](issues.md), [지도 장소 카드·검색](features/map-place-card-and-search.md).
- 검증: `npm run check` 통과 318·실패 2(기존 SQL 누락), 로컬 브라우저에서 Google 키 없이 `나라역` 검색·추가·새로고침 확인. 운영 배포 후 확인은 미검증.

## [2026-12-08] ingest | 내장 간사이 장소 데이터 Google 약관 준수로 축소
- 사용자 요청으로 역·거점 사진 150장(`public/kansai/places/`)과 사진 색인 항목, Google 평점·리뷰 수·영어 이름을 지웠다. `src/kansaiPhotos.json`은 e7d0772와 같다.
- `src/kansaiPlaces.ts` `coordFresh`: 좌표 확인일+30일이 지나면 검색에서 제외. `src/kansaiPlaces.test.ts`가 만료 시 실패한다. `scripts/import-kansai-places.mjs`는 사진을 복사하지 않는다.
- 검증: `npm run check` 통과 319·실패 2(기존 SQL 누락), 로컬에서 `나라역` 검색 4건(사진·평점 없음). 운영 배포 확인은 미검증. → [지도 장소 카드·검색](features/map-place-card-and-search.md), [issues](issues.md)

## [2026-12-08] ingest | 사진 포함 커밋 이력 제거
- 사용자 요청으로 d9f7a24(사진·평점 포함)와 937287b를 f24be27 하나로 합쳐 `main`에 `--force-with-lease`로 push했다. `git log --all -- public/kansai/places` 결과 없음.
- 사용자가 좌표를 직접 수집했다고 했으나 패키지 README가 Google Places 좌표라고 밝혀 30일 만료를 유지하기로 했다(사용자 선택).
- GitHub가 참조 없는 커밋을 보관하는 기간, Vercel의 이전 배포(사진 포함 빌드)는 미확인. → [issues](issues.md)

## [2026-12-08] ingest | 만료된 내장 간사이 좌표를 Google 검색 좌표 캐시로 갱신
- `src/kansaiPlaces.ts` `matchKansaiPlaces` 분리, `searchKansaiPlaces(…, refreshed)`: 30일 지난 내장 좌표 대신 Place ID의 30일 좌표 캐시 값을 쓴다. `src/places.ts` `searchText`가 만료 후보(최대 20곳)만 `loadPlaceCoords`로 읽는다. 새 저장소·Google 호출 추가 없음.
- 내장 파일의 만료 좌표는 그대로 남으므로 `src/kansaiPlaces.test.ts`의 30일 테스트는 유지한다(갱신·삭제 알림).
- 검증: `npm run check` 통과 320·실패 2(기존 SQL 누락), 로컬 `나라역` 검색 회귀 확인. 만료 후 실제 캐시 갱신 경로는 단위 테스트로만 확인(브라우저 미검증). → [지도 장소 카드·검색](features/map-place-card-and-search.md)

## [2026-12-08] ingest | 장소 검색 단어별 일치와 PINLOG DB 카탈로그 이름 검색
- 증상: Google 한도 중 `교토 요도바시` 검색 실패. 내장 데이터에 `요도바시 카메라 멀티미디어 교토`가 있으나 검색어 전체를 붙여 비교해 못 찾았다.
- `src/kansaiPlaces.ts` `matchKansaiPlaces`: 단어별 일치(도시·지역 포함). `src/places.ts` `searchCatalogByName`: 로그인 시 `discovery_places` 이름 검색을 Google 앞에 붙인다.
- 검증: `npm run check` 통과 321·실패 2(기존 SQL 누락), `src/kansaiPlaces.test.ts`에 단어별 일치 테스트, 로컬 비로그인 `교토 요도바시` 1건 확인. 로그인 상태의 DB 카탈로그 검색은 로컬 DB가 비어 있어 미검증. → [지도 장소 카드·검색](features/map-place-card-and-search.md)

## [2026-12-08] ingest | 첨부 맛집·탐닉 장소를 내장 검색에 추가
- 증상: 첨부 맛집·탐닉 가게가 Google 한도 중 검색되지 않았다(사진·카드만 있고 검색 데이터에 없었다).
- `scripts/import-kansai-places.mjs`가 명소·거점·맛집·탐닉 세 패키지를 받아 `src/kansaiPlaces.json` 1,409곳을 만든다. 맛집은 타베로그·OSM 좌표라 만료 없음(`d` 없음, `pinlog-kansai-gourmet-<id>`), 탐닉은 Google 좌표라 2027-01-03 만료. `src/kansaiPlaces.ts`: 음식 분류, `d` 없는 항목은 만료 없음, 단어별 점수를 이름 일치 수로 정렬.
- 검증: `npm run check` 통과 322·실패 2(기존 SQL 누락), 로컬에서 `하시모토야` 검색(사진·타베로그 링크) → 일정 추가 → 새로고침 후 이름 유지. 새로고침 후 비로그인 지도 핀 위치는 미검증. → [지도 장소 카드·검색](features/map-place-card-and-search.md)

## [2026-12-08] ingest | 선택 가게 이름 입력란 제거
- 사용자 요청으로 `src/Sheet.tsx` 장소 추가 폼·일정 수정 시트, `src/Explore.tsx` 일정 추가 폼의 `가게 이름 (선택)`/`가게 별칭 (선택)` 입력란 삭제. 자동 이름 저장(`entryName`)·기존 별칭 보존은 유지.
- 검증: `npm run check` 실패 2(기존 쇼핑 SQL·사진 누락)만, 로컬 일정 수정 시트에서 입력란 없음 확인. → [지도 장소 카드·검색](features/map-place-card-and-search.md)

## [2026-12-08] ingest | 검색·이 지역 찾기를 첨부 데이터로 제한, 찾기 버튼 복구
- 사용자 결정으로 OSM `discovery_places`(일본어 가게) 대신 `src/kansaiPlaces.json`만 카테고리·이름 검색에 쓴다(`kansaiInView`, `searchText`). Google 텍스트 검색은 첨부 데이터에 없을 때만.
- `이 지역 찾기` 버튼이 마커 카드가 열려 있으면 숨던 조건을 바꿨다(`src/Editor.tsx`).
- 검증: `npm run check` 실패 2(기존), E2E map-auth-failure·map-saved-nearby·map-google(desktop) 통과. → [지도 장소 카드·검색](features/map-place-card-and-search.md)

## [2026-12-08] ingest | 동선 최적화 동선 변화 애니메이션
- `src/OptimizeDialog.tsx`에 기존(점선)·새(실선) 동선 SVG 그림과 목록 행 이동 애니메이션, `다시 보기`를 추가. `src/styles.css` `.opt-motion*`·`.opt-route` 최소 높이 수정.
- 검증: `npm run check` 실패 2(기존), 임시 E2E로 1280px axe 0건. 390px에서 기존 명도 대비 위반 1건 발견(미수정). → [동선 최적화](concepts/itinerary-optimization.md)

## [2026-12-08] ingest | 동선 그림에서 붙은 장소도 떨어져 보이게
- `src/logic.ts` `evenOut`(순위 펼치기)·`spreadPoints`(겹침 밀어내기)를 `src/OptimizeDialog.tsx` `RouteMotion`에 적용. 그림 높이 170.
- 검증: `npm run check` 통과 325·실패 2(기존), 390·1280px 스크린샷 확인. → [동선 최적화](concepts/itinerary-optimization.md)
- 후속: `.opt-preview` 세로 flex 로 경로 목록·안내 겹침 수정 (`src/styles.css`).

## [2026-12-08] ingest | 최적화 모드별 결과 표시, 첨부 맛집 타베로그 점수 표시
- `src/OptimizeDialog.tsx`: 세 모드를 모두 계산해 버튼에 거리·시간, 같으면 안내. `.opt-mode.on small` 명도 대비 수정 → [동선 최적화](concepts/itinerary-optimization.md)
- 첨부 맛집 "평점 없음" 원인(검색 데이터에 타베로그 점수 없음) 수정: `src/kansaiPlaces.json`·`scripts/import-kansai-places.mjs`·`ratingLabel`·`seedPlaces` → [지도 장소 카드·검색](features/map-place-card-and-search.md)
- 검증: `npm run check` 통과 327·실패 2(기존), axe 390·1280 0건, 로컬 브라우저 확인.

## [2026-12-07] ingest | 간사이 맛집 목록 지도에서 보기
- `GourmetList`가 현재 도시·지역의 전체 결과를 기존 Google 지도의 결과 핀으로 연다. 맛집 선택 목록과 핀은 같은 선택을 사용하며 목록 복귀 시 도시·지역·정렬이 유지된다.
- 패키지 ID로 기존 좌표를 재사용했다. 오사카 310곳, 교토 171곳, 나라 62곳의 유효한 좌표를 확인했다. 지도 보기 경로는 Places를 호출하지 않는다.
- 근거 파일은 `src/KansaiGourmetGuide.tsx`, `src/kansaiPhotos.ts`, `src/ui-system.css`, `tests/e2e/gourmet-list.spec.ts`다. [맛집 목록](features/kansai-gourmet-package.md)과 [지도 좌표 폴백](features/map-focus-from-recommendation.md)을 갱신했다.
- Playwright에서 지도 버튼 부재를 먼저 재현한 뒤 데스크톱·모바일 E2E 8개를 통과했다. 지도 SDK 대역으로 기온 21곳과 필터 복귀를 확인했고, 320~2560px의 8개 폭에서 가로 넘침은 0, 390/1280px의 지도 axe 위반은 0이었다. 실제 Google 타일과 실기기는 미확인이다. `npm run check` 단위 317개, 빌드, 위키 검사 통과.

## [2026-12-08] ingest | 마커를 누르면 그 마커 위치로 지도 이동
- 파일: `src/GoogleMap.tsx`(항상 `panTo`), `src/FallbackMap.tsx`(선택 시 `panTo` 추가), `scripts/map-lock.json`
- 기존 실패 E2E 2건(이번 변경을 빼도 실패): `map-saved-nearby`(.map-peek color-contrast), `db-first-getplace`:193

## [2026-12-09] ingest | 지도 기본 아이콘으로 저장 명소 열기·카드 일차 선택·검색 범위 제한
- 기본 아이콘 Place ID → 첨부 데이터 카드
  - `MapView.tsx`(`onPoi`), `GoogleMap.tsx`, `kansaiPlaces.ts`(`kansaiByPlaceId`), `Editor.tsx`
- 미리보기 카드 '일정 추가' + 일차 선택: `PlaceDetail.tsx`(`PlacePeek`), `Editor.tsx`
- 대체 지도 즉시 이동: `FallbackMap.tsx`
- 검색을 여행 도시 150km 안으로 제한: `logic.ts`(`nearTrip`·`TRIP_RADIUS_M`), `places.ts`(`searchText`)
- 테스트
  - 단위: `kansaiPlaces.test.ts`, `logic.test.ts`
  - E2E: `map-saved-nearby.spec.ts`(일차 선택)
- 결과: check 331 통과, 지도 E2E 통과
- 기존 실패 그대로: `db-first-getplace`:193. 원인은 '라멘'이 내장 간사이 데이터에 먼저 걸리는 것이다.

## [2026-12-09] ingest | 결과를 누르면 일정 마지막 장소로 이동하던 버그 수정
- 파일: `src/GoogleMap.tsx`, `src/FallbackMap.tsx`(일정 핀·검색 결과 이동 effect 분리), `scripts/map-lock.json`
- 결과: check 331 통과, 지도 E2E 4건 통과
- 미검증: 실제 Google 지도 확인, 회귀 E2E

## [2026-12-09] ingest | 여행 홈 추천 로딩 5초+ 원인 분석(함수 리전 iad1 ↔ DB 서울)과 수정
- 운영 측정: `/api/v1/discovery` 오사카 5.9~7.8s, 교토 4.2~6.1s. 응답 헤더 `x-vercel-id: icn1::iad1` 에서 함수가 미국 동부에서 실행됨을 확인했다. Supabase 는 한국에서 24ms 거리다.
- 수정
  - `vercel.json` `regions: ["icn1"]`
  - `src/app/api/v1/discovery/route.ts`: 장소·place_id 배치를 `Promise.all` 로 병렬화하고 `Server-Timing` 을 추가했다.
- 문서: `docs/PORTFOLIO_DECISIONS.md` §5
- 검증: check 331 통과, discovery-pagination E2E 통과. `trip-discovery-phase3` 1건은 변경 전부터 실패한다. 운영 전후 수치는 배포 후 미검증이다.

## [2026-12-09] ingest | '지도에서 위치 보기' 이동이 핀 자동 맞춤에 덮이던 버그, 믿고 가는 맛집 지도 보기
- `focus.hold` 추가: `MapView.tsx`·`GoogleMap.tsx`·`FallbackMap.tsx`·`Editor.tsx` → [지도 이동](features/map-focus-from-recommendation.md)
- `GourmetTabs` 지도에서 보기(`GourmetMap` 재사용) → [맛집 패키지](features/kansai-gourmet-package.md)
- 결과: check 331 통과, kansai-gourmet·gourmet-list E2E 8건 통과
- 기존 실패(변경 전에도 실패): award-filters, broadcast-food

## [2026-12-09] ingest | 추천 API 리전 이전 후 운영 재측정
- bf838b9 배포 후 `x-vercel-id: icn1::icn1` 확인
- `/api/v1/discovery` 측정
  - 오사카: 5.9~7.8s → 1.2~1.3s (콜드 스타트 첫 호출 2.8s)
  - 교토: 4.2~6.1s → 0.96~1.2s
- 남은 시간은 evidence·places 조회가 대부분이다 (`Server-Timing`).
- 기록: `docs/PORTFOLIO_DECISIONS.md` §5
