# 예상 면접 질문 & 답변

> 답변은 모두 **이 저장소의 실제 구현**을 근거로 합니다. 파일 경로를 함께 외우면 설명이 구체적으로 들립니다.

## TypeScript

**Q1. TypeScript 의 타입은 런타임에 존재하나요?**
아니요. 컴파일 시 제거됩니다. 그래서 외부 JSON 은 타입 선언만으로 검증할 수 없어 `src/logic.ts` 의 `validateState()` 처럼 런타임 검사를 직접 합니다. 반대로 내부 코드는 컴파일러가 전부 검사하므로 `strict` 를 켜 두면 안전합니다.

**Q2. `type` 과 `interface` 중 왜 `type` 만 쓰나요?**
유니온이 필요했기 때문입니다. `Item`(place|memo), `Entry`(PlaceInfo|'loading'|'error'), `SheetMode` 는 `type` 으로만 표현됩니다. `interface` 는 객체 확장에는 편하지만 유니온을 만들 수 없어 한 가지 스타일로 통일했습니다.

**Q3. 제네릭은 어디에 쓰나요?**
`SupabaseClient<Database>`(스키마 타입을 입힌 클라이언트), `useState<Place[]>`(상태 타입), `Promise<void>`(로딩 캐시), `Map<string, string>`(번역 캐시). Java 제네릭과 달리 런타임에 지워지므로 `new T()` 는 불가능합니다.

**Q4. 유니온 타입을 안전하게 다루는 방법은?**
판별 필드로 좁힙니다. `Item` 은 `kind: 'place' | 'memo'` 를 갖고, `if (it.kind === 'place')` 안에서만 `placeId` 에 접근합니다. `Entry` 는 `typeof e === 'object'` 로 `'loading' | 'error'` 를 걸러냅니다(`infoOf`).

**Q5. `?.` 와 `??` 의 차이는?**
`?.` 는 null/undefined 면 접근을 멈추고 `undefined` 를 돌려줍니다. `??` 는 null/undefined 일 때만 오른쪽 값을 씁니다. `||` 는 `0`, `''`, `false` 도 대체하므로 숫자 기본값에는 `??` 를 씁니다.

**Q6. 불변성은 어떻게 지키나요?**
`store.update()` 가 `structuredClone(state)` 로 깊은 복사본을 만든 뒤 수정합니다. 배열 정렬도 `[...arr].sort()` 로 복사 후 정렬합니다. React 는 참조가 바뀌어야 변경을 감지하기 때문입니다.

**Q7. 클로저로 인한 stale closure 를 겪은 적 있나요?**
저장 루프에서 겪을 수 있어 `latest`/`synced` 를 `useRef` 로 두었습니다. `await` 이후 state 를 읽으면 오래된 값이 잡히므로, 항상 `.current` 에서 최신 값을 읽고 `while (latest.current !== synced.current)` 로 이어서 저장합니다.

## React

**Q8. 상태가 바뀌면 어떤 일이 일어나나요?**
컴포넌트 함수가 **처음부터 다시 실행**되고, 반환된 JSX 를 이전 결과와 비교(reconciliation)해 바뀐 DOM 만 갱신합니다. 그래서 컴포넌트 안의 일반 변수는 매 렌더 초기화되고, 유지하려면 `useState`/`useRef` 를 씁니다.

**Q9. `useState` 와 `useRef` 의 차이는?**
`useState` 는 값이 바뀌면 렌더를 예약합니다. `useRef` 는 렌더와 무관한 상자를 유지합니다(지도 객체, 타이머 id, 요청 번호, 이전 값). 화면에 반영할 값이면 state, 아니면 ref 입니다.

**Q10. `useEffect` 의존성 배열은 왜 중요한가요?**
배열의 값이 바뀔 때 effect 를 다시 실행합니다. 누락하면 오래된 값을 참조하고, 너무 많이 넣으면 매 렌더 실행됩니다. 이 프로젝트는 지도 동기화(`pins`, `selected`), 첫 진입 위치(1회), 번역 요청(`raw`)처럼 **"무엇이 바뀌면 다시 해야 하는가"** 를 기준으로 넣었습니다.

**Q11. cleanup 은 언제 쓰나요?**
이벤트 리스너·타이머·구독 해제입니다. `App.tsx` 는 `hashchange` 리스너를, `Hold.tsx` 는 길게 누르기 타이머를, `useKoName` 은 언마운트 후 `setState` 를 막는 플래그를 정리합니다.

**Q12. `useMemo`/`useCallback` 은 언제 쓰나요?**
계산 비용이 있거나 자식의 effect 의존성으로 쓰일 때입니다. `Editor` 의 `coord` 콜백은 `GoogleMap` 의 effect 의존성이라 `useCallback` 으로 안정화했고, `Vault` 의 필터된 목록은 `useMemo` 로 재계산을 줄였습니다. "일단 다 감싸기"는 이득이 없습니다.

**Q13. 커스텀 훅의 장점은?**
상태와 효과를 재사용 가능한 단위로 묶습니다. `useStore`(전역 상태+저장), `useKoName`(이름 번역), `Hold`(길게 누르기), `useDetail`(장소 상세)이 그렇습니다. 훅은 **컴포넌트 최상위에서만** 호출해야 합니다(조건문 안 호출 금지).

**Q14. 리스트 key 에 index 를 쓰면?**
항목을 삭제·재정렬하면 React 가 다른 항목을 같은 것으로 착각해 입력 상태나 DOM 이 엉킵니다. 이 프로젝트는 `it.id`, `p.id` 같은 안정적인 id 를 씁니다.

## Next.js

**Q15. Server Component 와 Client Component 의 차이는?**
Server Component 는 서버에서만 실행되어 DB/비밀키에 접근할 수 있고 브라우저 번들에 포함되지 않습니다. Client Component 는 `'use client'` 를 선언하고 상태·이벤트·브라우저 API 를 씁니다. `layout.tsx`/`page.tsx` 는 서버, `ClientApp.tsx` 이하 앱은 클라이언트입니다.

**Q16. 왜 `ssr: false` 로 앱을 띄우나요?**
앱이 `localStorage`, `window`, 지도 SDK, 해시 라우팅에 의존해 서버에서 렌더할 수 없습니다. 서버는 껍데기 HTML 만 보내고 브라우저에서 앱을 실행해 하이드레이션 불일치를 피합니다. 대신 첫 화면 데이터는 브라우저가 조회하므로 초기 로딩이 한 박자 늦습니다.

**Q17. `proxy.ts` 는 Spring 의 무엇과 같나요?**
`OncePerRequestFilter` 입니다. 모든 요청 앞에서 Supabase 세션을 갱신하고, 비로그인 요청을 `/login` 으로 돌립니다. `config.matcher` 는 필터를 적용할 경로 패턴입니다.

**Q18. Route Handler 는 Controller 와 어떻게 다른가요?**
파일 경로가 곧 URL 이고(`app/api/v1/translate/route.ts` → `POST /api/v1/translate`), `export async function POST(req)` 가 핸들러입니다. `@RestController` 처럼 DI 컨테이너가 없어 필요한 클라이언트를 함수 안에서 만듭니다.

## 데이터·보안

**Q19. RLS 는 어떻게 동작하나요?**
Postgres 가 모든 쿼리에 정책을 적용합니다. 예: `using (user_id = auth.uid())`. 앱이 `where` 를 빠뜨려도 남의 행은 반환되지 않습니다. `save_trip` 은 `security invoker` 라 호출자 권한으로 실행되어 RLS 가 그대로 적용됩니다.

**Q20. `service_role` 키를 쓰지 않는 이유는?**
RLS 를 우회하는 관리자 키입니다. 브라우저 번들에 들어가면 치명적이므로 프로젝트에 두지 않았습니다. 서버에서도 일반 세션 클라이언트만 사용합니다.

**Q21. 왜 저장을 RPC 하나로 처리하나요?**
여행 1건 + 자식 6개 테이블을 여러 요청으로 저장하면 중간 실패 시 순서가 꼬입니다. `save_trip(jsonb)` 는 한 트랜잭션에서 자식 행을 교체하므로 **전부 성공 또는 전부 실패**입니다. Spring 의 `@Transactional` 을 DB 함수로 옮긴 형태입니다.

**Q22. 낙관적 업데이트의 실패 처리는?**
`pushDiff` 가 실패하면 `loadState()` 로 서버 상태를 다시 읽어 화면을 되돌리고 `status='error'` 로 안내합니다. 저장 중 새 변경이 생기면 `while` 루프가 최신 상태를 이어서 저장합니다.

## 기능 설계

**Q23. Google 장소 데이터를 DB 에 저장하지 않는 이유는?**
Google 약관이 Places 콘텐츠의 저장·재배포를 제한합니다. 그래서 `places` 테이블에는 Place ID 만 두고, 이름·좌표·사진은 세션 캐시에만 두었다가 열 때 다시 조회합니다. 데이터가 항상 최신이라는 부수 효과도 있습니다.

**Q24. 번역 요청 폭주를 어떻게 막았나요?**
같은 문장 캐시 + 진행 중 Promise 공유 + 동시 2개 큐 + 서버 폴백(gtx→MyMemory) + 한글 없는 응답은 빈 값 처리. 카드 20개가 떠도 실제 요청은 2개씩 나가고, 실패해도 원문이 남습니다.

**Q25. 지도 마커를 React 로 렌더하지 않은 이유는?**
Google Maps 가 자체 DOM/캔버스를 관리하기 때문입니다. React 가 마커를 소유하면 재렌더마다 충돌합니다. 지도 객체는 `useRef`, 동기화는 `useEffect` 로 하고, 클릭은 콜백으로 부모 상태를 바꿉니다.

**Q26. 이 구조의 한계는?**
① 두 기기 동시 편집 시 마지막 저장이 이깁니다(버전 컬럼 없음) ② 컴포넌트 단위 테스트 부재 ③ ESLint 미설정 ④ 거리 계산이 직선 ⑤ 첫 로딩이 CSR 이라 느립니다. 다음 단계는 `updated_at` 기반 충돌 감지, RTL 도입, lint 규칙 추가입니다.

## 포트폴리오
- 직접 사용하며 고친 UX 사례 정리: [PORTFOLIO_UX_DOGFOODING.md](PORTFOLIO_UX_DOGFOODING.md)
