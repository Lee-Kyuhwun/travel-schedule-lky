# PINLOG — 지도 기반 여행 일정 편집 · 장소 탐색

Next.js 16 (App Router, Turbopack) + React + TypeScript + Supabase (Postgres · Auth · RLS).
여행·일정·보관함은 로그인한 계정에 저장되어 어느 기기에서든 복원됩니다.

## 실행

```bash
npm install
cp .env.example .env.local   # 운영 Supabase URL / publishable key 입력
npm run dev                  # http://127.0.0.1:3010 (포트 고정)
```

개발 서버 포트는 **3010**으로 고정되어 있다. `npm run dev` = `next dev -p 3010`이고,
Playwright 기본 주소도 `http://127.0.0.1:3010`이다. 다른 포트를 쓰려면 `E2E_BASE_URL`로만 바꾼다.

**HMR**: Next.js 16 dev 서버는 자기 오리진과 다른 호스트의 개발 요청을 막는다.
`next.config.ts`의 `allowedDevOrigins`에 `127.0.0.1`·`localhost`가 없으면 브라우저 콘솔에
`WebSocket connection to 'ws://127.0.0.1:3010/_next/hmr' failed`가 반복되고 코드 변경이 자동 반영되지 않는다.
현재 설정은 두 호스트를 허용하며, WebSocket Upgrade가 `101 Switching Protocols`로 연결되는지 확인할 수 있다.

| 명령 | 내용 |
|---|---|
| `npm run check` | 타입 검사 + 단위 테스트 |
| `npm run test:rls` | 로컬 테스트 DB에 사용자 A·B 를 만들어 RLS 를 검증 (운영 DB면 실행 차단) |
| `npm run test:rls:local` | `supabase status`의 로컬 API·anon 키를 주입해 RLS 14개를 검증 |
| `npm run test:e2e` | Playwright (데스크톱 + 모바일). 운영 DB면 실행 차단, 포트 변경은 `E2E_BASE_URL` |
| `npm run design:check` | 디자인 토큰·임의 색상·공통 컴포넌트·문서 거버넌스 검사 |
| `npm run map:check` | Google Maps 고정·금지 Provider 0건·보호 파일 지문 검사 |
| `npm run design:visual` | Playwright 디자인 Visual Regression (로그인 8개 뷰포트) |
| `npm run db:reset` | 로컬 DB 를 비우고 마이그레이션 재적용 |
| `npm run db:types` | `src/lib/database.types.ts` 재생성 |
| `npm run discovery:seed` | 정적 큐레이션 60곳·근거를 발견 카탈로그 seed 로 이관 |
| `npm run discovery:collect` | OSM/Overpass 후보 수집 (`DISCOVERY_CITY=osaka` 등으로 도시 제한) |
| `npm run discovery:derive` | DB 기반 table/budget 공개 근거 재계산 |
| `npm run discovery:curate -- --file <json> [--apply]` | 수동 근거 URL 검증·등록 |
| `npm run discovery:report` | 도시·카테고리·중복·빌드 시간·payload 리포트 |

## 환경변수와 DB 구성 (로컬·운영 동일 DB)

개인 프로젝트이므로 **로컬 개발·Vercel Preview·Production 모두 같은 운영 Supabase 프로젝트**를 쓴다.
DB를 나누지 않는 대신, 데이터를 쓰는 테스트는 로컬 DB로 격리한다.

| 환경 | Supabase | 비고 |
| --- | --- | --- |
| 로컬 `npm run dev` | 운영 프로젝트 | `.env.local`의 `NEXT_PUBLIC_SUPABASE_URL`·`_PUBLISHABLE_KEY` |
| Vercel Preview | 운영 프로젝트 | 같은 두 변수를 Preview 환경에도 등록 |
| Vercel Production | 운영 프로젝트 | 동일 |
| 테스트(RLS·E2E) | **로컬 Supabase** | `npm run db:start` 후 `scripts/assert-test-db.mjs`가 운영 host를 차단 |

- 키 값은 저장소·로그·Wiki에 쓰지 않는다. `SUPABASE_SERVICE_ROLE_KEY`는 수집·큐레이션 스크립트와 CI 전용이고 앱 런타임에는 넣지 않는다.
- URL과 publishable key가 같은 프로젝트인지 확인하려면 `GET {URL}/auth/v1/health`에 `apikey` 헤더를 붙여 200이 나오는지 본다(401이면 다른 프로젝트의 키).
- `401 42501`(insufficient_privilege)은 키 오류가 아니라 **스키마·GRANT 누락**이다. 절차는 [`docs/supabase-remote-apply.md`](docs/supabase-remote-apply.md).
- 테스트 안전장치: `npm run test:rls`·`npm run test:e2e`는 `.env.local`(또는 `TEST_ENV_FILE`)의 URL host가 `localhost`/`127.0.0.1`/`54321`이 아니면 **실행을 차단**한다. 의도적으로 운영에 테스트 데이터를 남기려면 `ALLOW_PRODUCTION_TESTS=1`을 명시한다(권장하지 않음).
- Supabase Authentication > URL Configuration에는 `http://127.0.0.1:3010`, `http://localhost:3010`, 운영 도메인의 `/auth/confirm`·`/auth/reset-password`가 필요하다. 대시보드 설정은 저장소에서 바꿀 수 없다.

## 맛집 발견 데이터

여행 홈의 `믿고 가는 맛집`은 `discovery_places`(OSM 후보)와 `discovery_evidence`(카테고리별 근거)를 읽습니다. 근거가 없는 장소는 추천하지 않으며, API 가 실패하면 기존 정적 큐레이션으로 폴백합니다.

- 후보는 OpenStreetMap/Overpass 에서 수집합니다(`© OpenStreetMap contributors · ODbL 1.0`). `OVERPASS_URL` 을 지정하지 않으면 공개 인스턴스를 씁니다.
- `SUPABASE_SERVICE_ROLE_KEY` 는 수집·큐레이션 스크립트와 GitHub Actions 전용입니다. 앱 런타임에 넣지 마세요.
- 수동 근거는 `npm run discovery:curate -- --file data/curation/official-guides-2026-11.json --apply` 처럼 URL 확인 후 등록합니다. 기존 OSM 장소에는 `evidenceOnly: true` 로 근거만 붙일 수 있습니다.
- `.github/workflows/discovery-collect.yml` 은 주 1회 OSM 후보를 갱신합니다. `SUPABASE_URL`·`SUPABASE_SERVICE_ROLE_KEY` secret 이 없으면 skip 합니다. 파생 근거는 `discovery:derive` 로 따로 실행합니다.
- Google 은 place_id 만, Hot Pepper 는 24시간 이내 캐시만 쓰고 DB 에 복제하지 않습니다. Tabelog·SNS 대량 수집은 하지 않습니다. 구조와 제약은 `wiki/concepts/recommendation-pipeline.md`.

## 디자인 시스템

모든 UI 작업은 [`DESIGN.md`](DESIGN.md)를 단일 기준으로 삼는다. 색·타이포·간격·반경·그림자는
`src/design-tokens.css`, 화면 공통 스타일은 `src/ui-system.css`, 공통 컴포넌트는 `src/ui/index.tsx`만
사용한다. 새 색상·컴포넌트 규칙은 사용자 승인과 `DESIGN.md` 갱신 없이 추가하지 않는다.
`npm run design:check`가 임의 색상·중복 컴포넌트·문서 규칙을 검사하고,
`tests/e2e/design.spec.ts`가 320~2560px 레이아웃 회귀를 확인한다.

2026-12-03 Manus UI/UX 감사 후속 작업으로 일정 더보기의 `메모`·`지도 보기`·`삭제`, 다음 장소의 직선 거리 기반
`약 N분` 추정, 좁은 화면의 44px 액션 배치를 반영했다. 문제별 상태·전후 자료·미검증 범위는
[`docs/ui-ux-audit/STATUS.md`](docs/ui-ux-audit/STATUS.md)에 기록했다.

## 개발 규칙

Ponytail **v5.3.3** (`96608e078b2d5ea607c5c3b8b5a54d1c1fba6846`, MIT)의 공식 `AGENTS.md`와 스킬 원문을 [`docs/ponytail/upstream/`](docs/ponytail/upstream/)에 그대로 두고 **Full 모드**로 따른다. 적용 방식·업데이트 절차는 [`docs/ponytail/UPSTREAM.md`](docs/ponytail/UPSTREAM.md), 프로젝트 규칙과의 통합은 [`AGENTS.md`](AGENTS.md)에 있다. Freebuff는 slash-command host가 아니므로 `/ponytail-*` 명령 대신 원문 스킬 절차를 직접 수행한다.

모든 개발 작업은 [`AGENTS.md`](AGENTS.md)의 Phase 1~5(분석·설계·구현·검증·리뷰)와 Wiki 기록 규칙을 따른다. 최종 응답은 변경 내용·기술적 판단·검증 결과·성과·변경 파일·미해결 한계를 구분해 적는다.

## 구조

| 경로 | 역할 (Java 로 치면) |
|---|---|
| `src/proxy.ts` | 세션 갱신 + 비로그인 차단 (Filter) |
| `src/app/login`, `src/app/auth/confirm`, `src/app/auth/reset-password` | 로그인·회원가입·비밀번호 찾기, 이메일 인증/OAuth 콜백, 새 비밀번호 설정 |
| `src/lib/supabase/{client,server,env}.ts` | 브라우저/서버 클라이언트, env 검증 |
| `src/lib/db.ts` | 데이터 접근 계층 (Repository): 조회 조립, 변경분 저장 |
| `src/store.ts` | 상태 + 동기화: 낙관적 업데이트, 실패 시 롤백 |
| `supabase/migrations/` | 스키마 · RLS · RPC (버전 관리) |

DB 설계와 ERD 는 `docs/database.md`, 결정 배경은 `docs/adr-0001-nextjs-supabase.md`.

## 클라우드 Supabase / Vercel 연결

1. Supabase 프로젝트 생성 → `docs/database.md` 의 "운영 DB 에 적용하기" 실행
2. Authentication > URL Configuration: Site URL 과 Redirect URL 에 `https://<도메인>/auth/confirm`, `https://<도메인>/auth/reset-password` 추가
3. Vercel 프로젝트 환경변수(Production / Preview / Development): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`, `HOTPEPPER_API_KEY`
4. Google Cloud 의 API 키 HTTP 리퍼러에 배포 도메인 추가

service role 키는 앱 런타임에서 쓰지 않습니다. 발견 데이터 수집·큐레이션 스크립트와 GitHub Actions 에만 서버 환경변수로 넣고, `NEXT_PUBLIC_` 접두어를 붙이거나 클라이언트에 노출하지 마세요.

## Google Maps

`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` 필수 (Maps JavaScript API + Places API (New)). HTTP 리퍼러·API 제한을 반드시 설정하세요. 장소 정보(이름·주소·평점)는 저장하지 않고 Place ID와 정책상 허용된 좌표(최대 30일)만 저장합니다.

**Maps Demo Key 주의**: Demo Key 는 지도·검색은 되지만 Google 정책상 **사용자 사진·후기를 API 응답에서 제외**합니다. 사진·후기까지 보려면 결제 계정을 연결한 표준 키가 필요합니다(같은 키에 결제를 연결해도 됩니다). 이 경우 상세 카드는 **Wikimedia Commons** 에서 좌표 주변·이름이 맞는 사진을 찾아 작성자·라이선스와 함께 보여주고, 없으면 `Google 지도에서 사진 보기` 링크를 둡니다(`/api/v1/place-image`).

### API 사용량 보호

- 모든 앱-주도 Google 호출은 `withGoogleUsage()`를 거쳐 **Supabase RPC 원자 카운터**에 예약됩니다. `supabase/migrations/20261127130000_google_usage.sql`을 운영 DB에도 적용하세요(로컬은 `npm run db:start`/`db:reset` 시 자동).
- 적용 전이거나 네트워크가 끊기면 localStorage 폴백으로 동작하며, 모니터에 `로컬 폴백`으로 표시됩니다.
- 개발자용 모니터: 로그인 후 홈의 **API 사용량** 또는 `#/usage`. API별/일별/잔여/차단/오류/중복 병합/최근 내역을 보여주며 API Key는 표시하지 않습니다.
- 한도는 `.env.example`의 `NEXT_PUBLIC_GOOGLE_*_LIMIT`으로 조정합니다(0 = 앱 제한 없음). GetPlace 기본 100은 Demo Key에서 확인한 값이며, Search/Nearby/Maps JS의 공식 수치는 확인되지 않아 기본 0으로 둡니다.
- DB L2 캐시는 Google 정책상 허용된 **place_id·lat·lng만** `google_place_coords`에 저장합니다(좌표 최대 30일). 이름·주소·평점·리뷰·검색 결과는 DB에 저장하지 않습니다.
- **DB First(2026-12-07)**: 저장 일정·보관함·상세 카드는 사용자 별칭·`place_snapshots`(OSM·자체 추천·직접 입력)·30일 좌표만으로 그리며 GetPlace를 자동 호출하지 않습니다. Google 이름·사진·후기·영업시간은 `Google 정보 불러오기`/`Google에서 이름 불러오기` 버튼을 눌렀을 때만 받습니다. 기존 장소는 `20261207100000_place_snapshot_catalog_backfill.sql`이 자체 카탈로그 이름·좌표로 채웁니다(운영 DB에도 적용 필요).
- 브라우저가 Maps JS SDK를 직접 호출하는 구조이므로 개발자도구로 우회하면 앱 카운터를 건너뛸 수 있습니다. Google Cloud Console의 실제 할당량이 최종 기준입니다. 자세한 분석과 결정은 `docs/GOOGLE_MAPS_API_OPTIMIZATION.md`.

## Hot Pepper

`HOTPEPPER_API_KEY`를 **서버 환경변수**로 넣으면 장소 탐색 시트의 `Hot Pepper` 탭에서 실제 조회가 됩니다. 키 발급: <https://webservice.recruit.co.jp/register>. `NEXT_PUBLIC_` 접두어를 붙이지 마세요.

- 지도 중심 주변의 일본 맛집을 실시간으로 조회합니다. 키워드는 일본어(예: `ラーメン`)로 입력합니다.
- Hot Pepper 데이터는 일정·보관함·DB·localStorage에 저장하지 않습니다. 서버 메모리 캐시는 5분입니다.
- `Powered by ホットペッパーグルメ Webサービス`, 사진 사용 시 `画像提供：ホットペッパー グルメ`를 표시합니다. 평점·리뷰는 제공하지 않습니다.
- 키가 없으면 탭은 설정 안내를 보여주고 다른 기능은 그대로 동작합니다. 서버를 재시작한 뒤 확인하세요.

## 주요 기능

- 내 여행 홈: 최근 여행 + `이어서 편집`, 여행 카드, 생성·수정·삭제, JSON 내보내기·가져오기
- 비밀번호 찾기: 로그인 화면에서 이메일로 재설정 링크 발송 → 링크에서 새 비밀번호 설정(6자 이상) → 새 비밀번호로 로그인
- 여행 탐색(`#/explore`): 인기 도시·지금 여행하기 좋은 곳·계절 추천·최근 검색, 도시별 관광지/맛집/카페/쇼핑 탐색(`#/city/<id>`)과 보관함·일정 추가
- 숙소: 체크인~체크아웃으로 표시 일차를 자동 선택하고, 연속·비연속 여러 일차를 직접 고를 수 있음(각 일차 일정에 숙소 표시)
- 장소 상세: Google 사진 가로 스와이프 갤러리(지연 로딩·출처 표기), 평점·주소·영업시간·소개·후기, 보관함/일정/길찾기
- 보관함 지도(`#/vault`): 카테고리 마커·필터·컬렉션, 확대 수준별 클러스터, 목록↔지도 선택 동기화
- 지도 장애: 로딩/오류/빈 상태를 분리하고, 오류에는 `다시 시도`·`일정 목록 계속`·`외부 지도 열기`를 제공합니다. 지도가 실패해도 일정 편집·순서 이동·저장은 계속됩니다.
- 장소명은 한국어 우선(한자·로마자 상호는 서버 번역으로 음역) + 현지 원문 병기, 실패 시 원문
- 여행 지도 첫 진입: 여행지 안이면 내 위치, 아니면 첫 일정/숙소, 없으면 도시 검색으로 중심 설정
- 일정 편집: `전체 / 일차별` 탭, 번호 핀·일차별 색상·점선 동선, 드래그·버튼 순서 변경, 더보기의 메모·지도 보기·삭제·다른 날짜로 이동, 다음 장소 거리와 `약 N분` 직선 추정, 독립 메모
- 장소 탐색: 검색창(이름·주소·키워드), `내 위치`, 카테고리 칩, `이 지역 ○○ 찾기`(지도 이동만으로는 조회하지 않음, 늦게 온 이전 응답은 무시), 검색 결과의 `영업 중`/`영업 종료` 배지와 `현재 영업중` 필터(영업 상태는 검색 시점 기준이며 저장하지 않음)
- 음식점·카페·술집·빵집은 평점 → 평가 수 순 정렬, 평점 없는 곳은 뒤에 `평점 없음`
- 일본의 음식 카테고리는 `타베로그에서 확인` 링크(확인된 URL이 없으면 매장명 + 지역 검색 링크). 타베로그 점수는 표시하지 않습니다.
- 구간 거리 `직선 750m` 버튼 → Google Maps 길찾기(Google 장소는 이름 + Place ID 전달)
- 거리순 재정렬 미리보기(시간 지정 항목 고정), 항공편·숙소, 준비물, 통화별 가계부, 전체·일별 이미지 저장

## 구조

```
src/logic.ts      순수 로직·데이터 모델·가져오기 검증 (테스트: logic.test.ts)
src/demo.ts       데모 모드 샘플 장소·샘플 여행
src/places.ts     Google/데모 장소 제공자 + 런타임 장소 캐시
src/PlaceDetail.tsx 장소 상세 카드(사진 갤러리·저장·일정 추가·길찾기)
src/Vault.tsx     보관함 지도 화면   src/Explore.tsx  여행 탐색 홈·도시 상세   src/cities.ts 도시 카탈로그
src/placeName.tsx 장소명 한국어 표시(번역 캐시)
src/MapView.tsx   지도 공통 props·핀 HTML
src/GoogleMap.tsx 실제 지도(Google Maps)
src/Editor.tsx    일정 편집 화면   src/Sheet.tsx  하단 시트 / 사이드 패널
src/App.tsx       홈·여행 다이얼로그
src/design-tokens.css 디자인 토큰(CSS Variables)   src/ui-system.css 화면 공통 스타일
src/ui/index.tsx  Button·Header·BottomNavigation·PlaceCard 등 공통 컴포넌트
```
