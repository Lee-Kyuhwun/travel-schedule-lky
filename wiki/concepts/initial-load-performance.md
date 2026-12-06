# 첫 로그인 후 메인 화면 초기 로딩 분석 (2026-12-06)

사용자 보고: 최초 로그인 후 메인 화면에 정보가 뜨기까지 약 3초. 코드 수정 없이 원인만 조사했다.

## 측정한 사실
- 로컬 dev 서버(3010, 이미 컴파일된 상태)·로컬 Supabase: 문서 TTFB 16~46ms, 로컬 Auth 왕복 약 1ms, 게스트 홈 FCP 340ms. **로컬·웜 상태에서는 3초가 재현되지 않는다.**
- 호스팅 Supabase Auth 왕복(`/auth/v1/health`): 78~400ms (3회).
- 호스팅 프로젝트 JWKS(`/auth/v1/.well-known/jwks.json`)가 `{"keys":[]}` → 레거시 대칭(HS256) 키. 로컬 Supabase는 ES256.
- 운영 빌드(`next build && next start`) 수치는 **미측정**. dev 모드의 첫 방문 컴파일(`/login`, `/`)이 3초의 상당 부분일 수 있다(미확인).

## 직렬 대기 구조 (로그인 사용자)
1. `login/page.tsx` 로그인 성공 → `location.assign('/')` 전체 새로고침.
2. `src/proxy.ts` 가 **모든 매칭 요청**(문서와 `/api/v1/*` 각각)에서 `supabase.auth.getUser()` → Auth 서버 왕복.
3. `ClientApp.tsx` 는 `dynamic(App, { ssr:false })`, `loading` 없음 → App 청크가 올 때까지 빈 화면.
4. `store.ts:105` 클라이언트 `getUser()` (왕복) → 끝나야 `loadState`(4개 병렬 조회, 왕복).
5. 여행 홈 진입 시 `/api/v1/discovery`(프록시 getUser 포함), `google_place_coords`, `japan_shopping_products`(limit 1000) 등.

## 원인 후보와 판단
| 후보 | 근거 | 영향 | 비고 |
|---|---|---|---|
| 클라이언트 `getUser()` → `loadState` 직렬 | `store.ts:105,119` | 높음(왕복 1회) | 프록시가 이미 검증, 데이터는 RLS가 보호 → `getSession()` 후보 |
| 프록시 getUser 매 요청 | `proxy.ts` | 높음(요청마다 왕복) | `city-image`·`place-image`·`place-link`·`translate` 라우트는 자체 인증이 없어 프록시가 유일한 보호. 그냥 빼면 공개됨 |
| `getClaims()` 전환 | Supabase 문서 | 지금은 0 | 대칭 키에서는 서버 호출로 폴백. 대시보드에서 비대칭 키 이관 후에만 효과 |
| 첫 화면 JS 정적 그래프 | `App.tsx` 가 Editor·Explore·Vault·Usage 정적 import, `TripHome.tsx` 약 40개 모듈 | 높음 | 2026-12-05 빌드에서 TripHome 포함 청크 199KB gzip + supabase-js 68KB gzip |
| 중복 요청 | `TripHome.tsx:518` 과 `ConviniScreen` 의 `JapanShopping` 이 각각 전체 카탈로그 조회, `loadDiscovery` 는 완료 결과만 캐시 | 중간 | 기존 `lib/requestCache.ts` `sharedRequest` 재사용 가능. dev 2배는 StrictMode |
| 오프라인 캐시 미활용 | `saveOfflineState(userId)` 는 있으나 오프라인일 때만 읽음 | 재방문에 높음, 첫 로그인엔 없음 | 사용자별 키라 계정 혼입은 없음. 낡은 데이터 편집 정책 결정 필요 |
| `loadPlaceSnapshots` 전체 조회 | `placeSnapshotCache.ts:38` | 낮음 | 첫 표시 뒤 실행, 로컬 785행·95kB |

## 다음 단계 (미적용)
1. 운영 빌드에서 로그인→여행 표시 시간을 측정해 기준선을 잡는다(Playwright).
2. 위험 낮은 것부터: 중복 요청 정리 → 클라이언트 `getSession()` → 홈 외 화면 `dynamic()` → 로그인 화면에서 App 청크 미리 받기.
3. 사용자 결정 필요: Supabase 비대칭 키 이관(대시보드), 프록시 범위 축소 시 인증 없는 4개 라우트에 자체 인증 추가, 캐시 선표시 중 편집 허용 여부.

관련: [성능·비용 성과 지표](performance-and-cost-metrics.md), [오프라인·장애 UX](offline-and-failure-ux.md)
