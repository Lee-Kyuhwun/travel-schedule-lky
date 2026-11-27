# PINLOG — 지도 기반 여행 일정 편집 · 장소 탐색

Next.js 16 (App Router, Turbopack) + React + TypeScript + Supabase (Postgres · Auth · RLS).
여행·일정·보관함은 로그인한 계정에 저장되어 어느 기기에서든 복원됩니다.

## 실행

```bash
npm install
cp .env.example .env.local   # 키 입력
npm run db:start             # 로컬 Supabase (Docker 필요). 마이그레이션이 자동 적용됨
npx supabase status          # API URL / publishable key 확인 → .env.local 에 입력
npm run dev                  # http://localhost:3000
```

| 명령 | 내용 |
|---|---|
| `npm run check` | 타입 검사 + 단위 테스트 |
| `npm run test:rls` | 실제 DB 에 사용자 A·B 를 만들어 RLS 를 검증 |
| `npm run test:e2e` | Playwright (데스크톱 + 모바일). 포트가 다르면 `E2E_BASE_URL=http://localhost:3001` |
| `npm run db:reset` | 로컬 DB 를 비우고 마이그레이션 재적용 |
| `npm run db:types` | `src/lib/database.types.ts` 재생성 |

## 구조

| 경로 | 역할 (Java 로 치면) |
|---|---|
| `src/proxy.ts` | 세션 갱신 + 비로그인 차단 (Filter) |
| `src/app/login`, `src/app/auth/confirm` | 로그인·회원가입, 이메일 인증/OAuth 콜백 |
| `src/lib/supabase/{client,server,env}.ts` | 브라우저/서버 클라이언트, env 검증 |
| `src/lib/db.ts` | 데이터 접근 계층 (Repository): 조회 조립, 변경분 저장 |
| `src/store.ts` | 상태 + 동기화: 낙관적 업데이트, 실패 시 롤백 |
| `supabase/migrations/` | 스키마 · RLS · RPC (버전 관리) |

DB 설계와 ERD 는 `docs/database.md`, 결정 배경은 `docs/adr-0001-nextjs-supabase.md`.

## 클라우드 Supabase / Vercel 연결

1. Supabase 프로젝트 생성 → `docs/database.md` 의 "운영 DB 에 적용하기" 실행
2. Authentication > URL Configuration: Site URL 과 Redirect URL 에 `https://<도메인>/auth/confirm` 추가
3. Vercel 프로젝트 환경변수(Production / Preview / Development): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`
4. Google Cloud 의 API 키 HTTP 리퍼러에 배포 도메인 추가

service role / secret 키는 이 앱에서 쓰지 않습니다. 넣지 마세요.

## Google Maps

`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` 필수 (Maps JavaScript API + Places API (New)). HTTP 리퍼러·API 제한을 반드시 설정하세요. 장소 정보(이름·주소·평점)는 저장하지 않고 Place ID 만 저장합니다.

**Maps Demo Key 주의**: Demo Key 는 지도·검색은 되지만 Google 정책상 **사용자 사진·후기를 API 응답에서 제외**합니다. 사진·후기까지 보려면 결제 계정을 연결한 표준 키가 필요합니다(같은 키에 결제를 연결해도 됩니다). 이 경우 상세 카드는 **Wikimedia Commons** 에서 좌표 주변·이름이 맞는 사진을 찾아 작성자·라이선스와 함께 보여주고, 없으면 `Google 지도에서 사진 보기` 링크를 둡니다(`/api/v1/place-image`).

## 주요 기능

- 내 여행 홈: 최근 여행 + `이어서 편집`, 여행 카드, 생성·수정·삭제, JSON 내보내기·가져오기
- 여행 탐색(`#/explore`): 인기 도시·지금 여행하기 좋은 곳·계절 추천·최근 검색, 도시별 관광지/맛집/카페/쇼핑 탐색(`#/city/<id>`)과 보관함·일정 추가
- 숙소: 체크인~체크아웃으로 표시 일차를 자동 선택하고, 연속·비연속 여러 일차를 직접 고를 수 있음(각 일차 일정에 숙소 표시)
- 장소 상세: Google 사진 가로 스와이프 갤러리(지연 로딩·출처 표기), 평점·주소·영업시간·소개·후기, 보관함/일정/길찾기
- 보관함 지도(`#/vault`): 카테고리 마커·필터·컬렉션, 확대 수준별 클러스터, 목록↔지도 선택 동기화
- 장소명은 한국어 우선(한자·로마자 상호는 서버 번역으로 음역) + 현지 원문 병기, 실패 시 원문
- 여행 지도 첫 진입: 여행지 안이면 내 위치, 아니면 첫 일정/숙소, 없으면 도시 검색으로 중심 설정
- 일정 편집: `전체 / 일차별` 탭, 번호 핀·일차별 색상·점선 동선, 드래그·버튼 순서 변경, 다른 날짜로 이동, 독립 메모
- 장소 탐색: 검색창(이름·주소·키워드), `내 위치`, 카테고리 칩, `이 지역 ○○ 찾기`(지도 이동만으로는 조회하지 않음, 늦게 온 이전 응답은 무시)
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
src/MapView.tsx   데모 지도(Leaflet) + 지도 공통 props
src/GoogleMap.tsx 실제 지도(Google Maps)
src/Editor.tsx    일정 편집 화면   src/Sheet.tsx  하단 시트 / 사이드 패널
src/App.tsx       홈·여행 다이얼로그 src/styles.css 디자인 토큰(CSS 변수)
```
