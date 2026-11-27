# Java ↔ TypeScript 비교표 (이 프로젝트 기준)

## 1. 한눈에 보는 대응

| Java | TypeScript | 이 프로젝트 예시 |
|---|---|---|
| `final` 지역변수 | `const` | `const DAY_COLORS = [...]` (`src/logic.ts`) |
| 지역변수 | `let` | `let prev = -1` (`src/logic.ts`) |
| `record LatLng(double lat, double lng)` | `type LatLng = { lat: number; lng: number }` | `src/logic.ts` |
| `enum Cat { ... }` | 문자열 리터럴 유니온 | `type Cat = 'restaurant' \| 'cafe' \| ...` |
| `sealed interface Item permits ...` | 판별 유니온 | `type Item = {kind:'place',...} \| {kind:'memo',...}` |
| `List<T>` | `T[]` | `Item[][]`(일차별 일정) |
| `Map<K,V>` | `Map<K,V>` (JS 내장) | `new Map<string, PlaceRef>()` |
| `Optional<T>` | `T \| undefined` | `alias?: string` |
| `x == null ? a : b` | `x ?? a` | `p.rating ?? -1` |
| `obj?.getX()` | `obj?.x` | `links?.photosURI` |
| `stream().map().collect()` | `arr.map()` | `ids.map(id => ...)` |
| `stream().filter().findFirst()` | `arr.find()` | `CATS.find(c => c.id === id)` |
| `anyMatch` | `some` | `order.some(...)` |
| `CompletableFuture<T>` | `Promise<T>` | `Promise<PlaceInfo[]>` |
| `.join()` / `allOf()` | `await` / `Promise.all` | `loadState()` 의 병렬 조회 |
| 람다 `x -> ...` | 화살표 `x => ...` | `list.filter(p => p.rating)` |
| 제네릭 `class Box<T>` | `function f<T>()` (런타임 소거) | `SupabaseClient<Database>` |
| `interface` (계약) | `type`/`interface` (구조) | `MapProps`, `SheetMode` |
| varargs / 배열 인자 | rest `...args` | `...opt(o, 'alias')` |
| `@ConfigurationProperties` | env 검증 함수 | `supabaseEnv()` (`src/lib/supabase/env.ts`) |
| `OncePerRequestFilter` | `proxy.ts` | `src/proxy.ts` |
| `@RestController` | Route Handler | `src/app/api/v1/translate/route.ts` |
| `@Repository` + EntityManager | `src/lib/db.ts` + supabase-js | PostgREST, RPC |
| `@Transactional` | RPC 함수 1회 | `public.save_trip(jsonb)` |
| JPA `@PreAuthorize` | RLS 정책 | `user_id = auth.uid()` |

## 2. 결정적으로 다른 점

### 2.1 타입은 런타임에 없다
Java 는 리플렉션으로 `instanceof`/애노테이션을 읽을 수 있지만, TS 타입은 **컴파일 후 완전히 사라집니다**.
그래서 JSON 검증은 타입이 아니라 **코드**로 합니다.

```ts
// src/logic.ts — validateState: unknown 을 한 필드씩 검사
const obj = (v: unknown, m: string) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(m))
```

Java 로 치면 `ObjectMapper.readValue(json, Trip.class)` + Bean Validation 을 손으로 쓴 셈입니다.

### 2.2 구조적 타이핑 (nominal typing 아님)
Java 는 클래스 이름이 맞아야 대입되지만, TS 는 **모양이 같으면 같은 타입**입니다.

```ts
type A = { id: string }
type B = { id: string; name: string }
const b: B = { id: '1', name: 'x' }
const a: A = b      // OK (필드가 더 많아도 됨)
```

이 성질 덕분에 DTO 를 상속 없이 조합(`LatLng & { name?: string }`)할 수 있습니다.

### 2.3 null vs undefined
- Java: `null` 하나. (Optional 로 감싸는 관례)
- TS: `null` 과 `undefined` 두 가지. 이 프로젝트는 **선택 필드에 `undefined` 만** 씁니다(`alias?: string`). DB 의 `null` 은 매퍼에서 키를 생략해 `undefined` 로 바꿉니다.

```ts
...(it.alias ? { alias: it.alias } : {})   // null 이면 키 자체를 만들지 않는다
```

### 2.4 동시성 모델
- Java: 스레드 풀, 블로킹 I/O, `synchronized`.
- JS: **단일 스레드 이벤트 루프**. `await` 는 스레드를 멈추지 않고 콜백을 예약합니다.
- 그래서 "동시에 두 번 저장"을 막을 때 락(`synchronized`) 대신 **불리언 ref** 를 씁니다.

```ts
// src/store.ts
const busy = useRef(false)
if (busy.current) return
busy.current = true
```

### 2.5 예외
- Java: checked exception 이 있어 `throws` 를 강제.
- TS: **모든 예외가 unchecked**. `try/catch` 는 선택이고, `catch (e)` 의 `e` 는 `unknown`(strict) 입니다.
- 이 프로젝트는 `(e as Error).message` 로 좁혀 사용자 메시지에 넣습니다.

### 2.6 오버로딩
- Java: 메서드 오버로딩 가능.
- TS: 구현은 하나만. 대신 **유니온 타입 + 선택 인자**로 처리합니다.

```ts
function DaySelect({ trip, value, onChange }: { trip: Trip; value: number; onChange: (d: number) => void })
```

## 3. Spring 계층과의 비교

| Spring | 이 프로젝트 | 차이 |
|---|---|---|
| Controller | `src/app/**/page.tsx`, `api/**/route.ts` | 파일 경로가 곧 URL. `@RequestMapping` 불필요 |
| Service | `src/store.ts` | 트랜잭션을 직접 열지 않고 RPC 에 위임 |
| Repository | `src/lib/db.ts` | SQL/JPA 대신 PostgREST 쿼리 문자열 |
| DTO | `Trip`, `Stay`, `PlaceInfo` | 클래스가 아닌 타입 + 객체 리터럴 |
| Entity | 없음 | DB 테이블은 SQL, 앱은 DTO 로만 다룸 |
| Security Filter | `src/proxy.ts` | Next 16 의 proxy(옛 middleware) |
| `@Scheduled`/배치 | 없음 | 저장은 사용자 조작 시 디바운스로 발생 |
| `@Cacheable` | `src/places.ts` 의 Map 캐시 | TTL 없이 세션 동안만 유지 |
| Testcontainers | `npm run test:rls` | 로컬 Supabase 에 실제 사용자 2명 생성 |
| Actuator `/health` | `/api/v1/health` | `rpc('ping')` 으로 DB 왕복 확인 |

## 4. 자주 헷갈리는 지점

| 헷갈림 | 정리 |
|---|---|
| `const list = []` 인데 push 가 되나? | 된다. 참조 고정일 뿐. Java `final List` 와 같다 |
| `arr.sort()` | 원본을 바꾼다. `[...arr].sort()` |
| `a || b` vs `a ?? b` | `0`, `''`, `false` 를 대체할지 여부 |
| `==` vs `===` | 이 프로젝트는 `===` 만 쓴다(암묵 형변환 방지) |
| `interface` | Java 의 계약이 아니라 구조 설명. `implements` 개념 없음 |
| `enum` | 이 프로젝트는 유니온 타입을 쓴다. `enum` 미사용 |
| `Promise` 를 await 안 하면 | 그냥 진행된다(Java `CompletableFuture` 무시와 같음). `void` 를 붙여 의도를 표시한다(`void run(...)`) |
| `useEffect` = `@PostConstruct`? | 아니다. 의존성이 바뀔 때마다 다시 실행된다 |
| `useState` = 인스턴스 변수? | 비슷하지만 **값이 바뀌면 함수 전체가 다시 실행**된다 |

## 5. Java 경험이 도움이 되는 부분 / 방해되는 부분

**도움**
- 불변 객체·방어적 복사 습관 → `structuredClone` 사용에 그대로 적용
- 계층 분리(컨트롤러/서비스/리포지토리) → `page / store / db` 구조 설계에 그대로 적용
- 트랜잭션 경계 감각 → `save_trip` RPC 설계에 적용

**방해**
- "상태를 바꾸면 그 줄만 지나간다"는 사고 → React 는 **함수를 처음부터 다시 실행**합니다. 그래서 파생값은 매번 계산하거나 `useMemo` 로 캐시합니다.
- "스레드로 동시성 해결" → 브라우저는 이벤트 루프 하나입니다. `await` 뒤의 상태는 바뀌어 있을 수 있어 ref 로 최신값을 읽습니다.
- "타입이 런타임에 있다" → JSON 은 반드시 **런타임 검증**을 거쳐야 합니다(`validateState`).
