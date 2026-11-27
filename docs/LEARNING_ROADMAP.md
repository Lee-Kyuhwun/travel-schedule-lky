# 학습 로드맵 — Java 개발자가 이 프로젝트를 읽는 순서

> 하루 1~2시간 기준 7단계. 각 단계는 **읽기 → 확인 → 실습** 순서입니다.
> 실습은 모두 "동작을 바꾸지 않는" 안전한 것부터 시작합니다.

## 0단계. 돌려보기 (30분)

```bash
npm install
cp .env.example .env.local     # Supabase URL/KEY, Google Maps KEY
npm run db:start
npx supabase migration up
npm run dev
```

- [ ] 로그인 → 여행 만들기 → 장소 검색 → 일정 추가까지 직접 해본다.
- [ ] 브라우저 개발자도구 Network 탭에서 Supabase(`/rest/v1/...`)와 `/api/v1/translate` 요청을 관찰한다.
- 확인 질문: "화면 데이터는 서버(Next)가 아니라 **브라우저**가 Supabase 에서 가져온다"는 것을 요청 목록으로 확인했는가?

## 1단계. 도메인 로직 (가장 쉬운 입구)

**읽기**: `src/logic.ts` → `src/logic.test.ts` → `src/flight.ts`

- 타입 별칭, 유니온(`Cat`, `Item`), `Record`, 구조 분해, `map/filter/find/some/reduce`.
- Java 비교: `record` + `sealed interface` + `Stream`.
- [ ] `legs()` 가 `(Leg | null)[]` 를 반환하는 이유를 설명할 수 있는가? (메모는 좌표가 없음)
- [ ] `sortResults()` 가 원본을 바꾸지 않는 이유?
- **실습**: `logic.test.ts` 에 `distance()` 테스트 하나 추가 → `npm test`.

## 2단계. 상태와 저장 (Spring Service 감각)

**읽기**: `src/store.ts` → `src/lib/db.ts` → `supabase/migrations/*.sql`

- `useState`/`useRef`/`useCallback`/`useEffect` 의 역할 분담.
- 낙관적 업데이트, 디바운스, `while` 저장 루프, 실패 시 롤백.
- `toTrip()`(행→모델), `pushDiff()`(변경분→RPC), RLS.
- [ ] `synced` 와 `latest` 가 왜 state 가 아니라 ref 인가?
- [ ] `save_trip` 이 "지우고 다시 넣기"인 이유와 장단점?
- **실습**: `loadState()` 의 `Promise.all` 중 하나를 일부러 실패시켜 오류 상태 표시를 확인(되돌리기).

## 3단계. React 기본기 (작은 컴포넌트부터)

**읽기**: `src/Cover.tsx` → `src/Hold.tsx` → `src/PlaceDetail.tsx` → `src/Sheet.tsx`

- JSX/TSX, props, 조건부 렌더링, 리스트와 key, 이벤트 핸들러.
- `Hold`: `useRef` 타이머 + 클로저 + cleanup.
- `PlaceDetail`: props 콜백 패턴(상태는 부모, 표시는 자식).
- [ ] `PlaceDetail` 이 `place` 를 직접 수정하지 않고 `onToggleSave` 를 부르는 이유?
- [ ] `Hold` 에서 10px 이동 시 취소하는 이유?
- **실습**: `Cover` 의 색상 배열에 색 하나 추가.

## 4단계. 지도와 효과 (React 심화)

**읽기**: `src/MapView.tsx` → `src/GoogleMap.tsx` → `src/Editor.tsx`

- `useEffect` 의존성, `useRef` 로 지도 객체 보관, 명령형 API 와 React 의 경계.
- `useMemo`/`useCallback` 이 실제로 필요한 지점(핀 배열, `coord` 콜백).
- 첫 진입 위치 effect 의 1회 실행 패턴.
- [ ] props 가 바뀌면 마커를 모두 지우고 다시 그리는 이유? 더 나은 방법은?
- [ ] `fitBounds` 를 언제 호출해야 하는가?
- **실습**: 마커 클릭 시 콘솔에 placeId 를 찍어본다.

## 5단계. Next.js 앱 계층

**읽기**: `src/app/layout.tsx` → `page.tsx` → `ClientApp.tsx` → `src/App.tsx` → `src/proxy.ts` → `src/app/api/**/route.ts`

- 파일 기반 라우팅, Server/Client Component, `'use client'`, `ssr:false`.
- 해시 라우팅(`#/trip/...`)과 Next 라우팅의 차이.
- Route Handler 와 Spring Controller 비교, 환경변수(`NEXT_PUBLIC_*`)의 인라인 시점.
- [ ] `/` 페이지가 정적인데도 로그인 후 데이터가 보이는 이유?
- [ ] `proxy.ts` 가 없으면 어떤 문제가 생기는가?
- **실습**: `/api/v1/health` 를 브라우저로 열어 응답 JSON 확인.

## 6단계. 데이터가 많은 화면

**읽기**: `src/places.ts` → `src/Vault.tsx` → `src/Explore.tsx` → `src/cities.ts` → `src/placeName.tsx` → `src/translate.ts`

- 외부 API 클라이언트, 세션 캐시, 구독(`useSyncExternalStore`), 중복 요청 방지.
- `useMemo` 파생 목록, 요청 번호로 오래된 응답 무시, 클러스터링.
- 번역 캐시·큐·폴백.
- [ ] `places.ts` 가 전역 Map 을 쓰는데도 안전한 이유? (탭 = 한 사용자)
- [ ] `remember()` 가 구독자에게 알리는 방식?
- **실습**: `cities.ts` 에 도시 하나 추가하고 탐색 홈에 뜨는지 확인.

## 7단계. 검증과 문서화

**읽기**: `tests/rls.test.ts` → `tests/e2e/flow.spec.ts` → `docs/PROJECT_ARCHITECTURE.md` → 이 문서들

- RLS 통합 테스트가 사용자 A/B 를 만드는 방식, 정리(cleanup) 순서.
- e2e 가 실제로 검증하는 흐름.
- [ ] RLS 테스트가 없으면 어떤 버그를 놓치는가?
- **실습**: `npm run check` 를 돌리고, 실패를 하나 만들어 어떤 메시지가 나오는지 본다.

## 부록 A. 파일별 "무엇을 배우는가" 치트시트

| 파일 | 학습 주제 |
|---|---|
| `src/logic.ts` | 타입 설계, 순수 함수, 배열 메서드, 유효성 검사 |
| `src/store.ts` | 커스텀 훅, ref, 낙관적 업데이트, async 루프 |
| `src/lib/db.ts` | Repository, 매핑, 중첩 select, RPC |
| `src/places.ts` | 외부 API, 캐시, 구독, Promise 공유 |
| `src/GoogleMap.tsx` | 명령형 API + effect, ref, 클러스터 |
| `src/Editor.tsx` | 복잡한 파생 상태, 드래그, 조건부 렌더 |
| `src/Sheet.tsx` | 판별 유니온 모드, 폼, 재사용 |
| `src/App.tsx` | 해시 라우팅, 이벤트 리스너 cleanup |
| `src/Explore.tsx` | 비동기 목록, 요청 경쟁, 카드 UI |
| `src/Vault.tsx` | 필터 파생 상태, 지도+목록 동기화 |
| `src/PlaceDetail.tsx` | props 설계, 갤러리, 출처 표기 |
| `src/app/**` | App Router, 실행 영역, Route Handler |
| `src/proxy.ts` | 인증 필터, 쿠키 세션 |
| `tests/rls.test.ts` | 실제 DB 권한 검증 |

## 부록 B. Java 개발자가 특히 조심할 5가지

1. **"그 줄만 실행된다"는 착각** — 상태 변경 시 컴포넌트 함수 전체가 다시 실행됩니다.
2. **`await` 뒤 state** — 최신값이 아닐 수 있습니다. ref 를 쓰세요.
3. **타입 = 런타임** — 외부 JSON 은 반드시 검증(`validateState`).
4. **`sort` 원본 변경** — `[...arr].sort()`.
5. **effect 의존성** — 린트가 없으니 "이 effect 가 무엇에 의존하는가"를 스스로 적어보세요.

## 부록 C. 다음에 확장해 볼 것 (학습용)

- 여행 복제 기능: `freshIds()` 를 써서 새 id 로 복사 → `save_trip`.
- 저장 충돌 감지: `trips.updated_at` 추가 → `pushDiff` 에서 비교.
- 컴포넌트 테스트: `PlaceDetail` 부터 RTL 도입.
- 오프라인: IndexedDB 에 `AppState` 캐시 → 재연결 시 `pushDiff`.
