# TypeScript 가이드 — 이 프로젝트의 실제 코드로 배우기

> 모든 예시는 이 저장소의 실제 코드입니다. 파일 경로를 함께 적었으니 열어서 주변 주석까지 읽으면 좋습니다.

## 0. 먼저 알아야 할 실행 모델

TypeScript 는 **컴파일하면 타입이 전부 사라지는 JavaScript** 입니다. Java 처럼 `.class` 가 남지 않고, 타입은 개발 중 검사용입니다.

```bash
npx tsc --noEmit     # 타입만 검사(파일 생성 없음)
npm run build        # Next.js 가 번들 생성(타입 검사 포함)
```

`tsconfig.json` 은 `strict`, `noUnusedLocals`, `noUnusedParameters` 가 켜져 있습니다. 즉 **쓰지 않는 변수도 오류**입니다(Java 의 경고를 오류로 올린 상태).

- 타입은 런타임에 존재하지 않는다 → `if (x instanceof Trip)` 같은 검사는 불가능. 그래서 이 프로젝트는 판별 필드(`kind`)를 씁니다.
- 숫자는 전부 `number`(int/long/double 구분 없음, IEEE754 배정도).
- 객체는 참조, 문자열은 불변.

## 1. const / let / var

```ts
// src/logic.ts
const DAY_COLORS = ['#8b5cf6', '#ed1572', ...]   // 재할당 금지
let prev = -1                                    // 재할당 가능
```

| 키워드 | 재할당 | 재선언 | 스코프 | 이 프로젝트 |
|---|---|---|---|---|
| `const` | ✗ | ✗ | 블록 | 기본값. 배열/객체 **내용**은 바꿀 수 있다 |
| `let` | ✓ | ✗ | 블록 | 반복문 누적, 커서 |
| `var` | ✓ | ✓ | 함수 | **사용하지 않음**(호이스팅·스코프 함정) |

Java 의 `final` 과 비슷하지만 차이:
- `final List<X> l` 처럼 `const arr = []` 도 요소 추가는 가능합니다. **참조 고정**일 뿐입니다.
- `const` 는 선언 시 반드시 초기화해야 합니다(Java `final` 지역변수와 동일).

## 2. 기본 타입 · 배열 · 객체

```ts
// src/logic.ts
export type LatLng = { lat: number; lng: number }   // 값 객체(record) 느낌
export const CATS: { id: Cat; label: string; food: boolean; hidden?: true }[] = [...]
```

- 배열: `number[]` 또는 `Array<number>`. `List<Integer>` 와 달리 **박싱 구분이 없습니다**.
- 객체 리터럴 `{ lat, lng }` 는 클래스 없이 만드는 DTO. Java 14+ `record LatLng(double lat, double lng)` 와 가장 가깝습니다.
- `readonly` 는 이 프로젝트에서 거의 쓰지 않고, 대신 **수정 함수에서 복사본을 만듭니다**(불변성).

## 3. type vs interface

이 프로젝트는 **`type` 만 사용**합니다(예: `Trip`, `Stay`, `MapProps`). 이유:

```ts
// type 은 유니온·교차·매핑 같은 "타입 수식"이 가능하다
export type Item =
  | { id: string; kind: 'place'; placeId: string; ... }
  | { id: string; kind: 'memo'; text: string }

export type Stop = LatLng & { name?: string; placeId?: string }   // 교차 = 필드 합성
```

- `interface` 는 객체 모양 확장(`extends`)과 선언 병합에 강하지만 유니온을 만들 수 없습니다.
- Java `interface` 와 이름만 같고 역할이 다릅니다. TS `interface` 는 "구조"만 기술하고 구현을 강제하지 않습니다.

## 4. 제네릭

```ts
// src/lib/supabase/client.ts
export type Db = SupabaseClient<Database>          // DB 스키마 타입을 입힌 클라이언트
// src/places.ts
let loading: Promise<void> | null = null
// src/logic.ts
const map = new Map<string, string>()
```

Java 의 `List<T>`, `Optional<T>` 와 같은 개념입니다. 차이:
- TS 제네릭은 **런타임에 지워집니다**(erasure). `new T()` 불가.
- `useState<Place[]>([])` 처럼 **함수 호출에 타입 인자**를 줄 수 있습니다(Java 메서드 제네릭과 동일).

## 5. Union / Intersection

```ts
// src/logic.ts — Cat 은 문자열 9개만 허용하는 "enum 대용"
export type Cat = 'restaurant' | 'cafe' | 'bar' | ... | 'airport'
// src/places.ts — 캐시 항목은 세 가지 중 하나
export type Entry = PlaceInfo | 'loading' | 'error'
```

- 유니온(`|`)은 "이 중 하나". Java 로 치면 **sealed interface + 구현체들**에 가깝습니다.
- 좁히기(narrowing)는 타입 검사로 합니다:
  ```ts
  const p = infoOf(e)          // PlaceInfo | null
  if (p) { p.name }            // null 검사로 좁혀짐
  if (typeof e === 'object')   // 'loading' | 'error' 제거
  ```
- 교차(`&`)는 "둘 다". `Stop = LatLng & { name?: string }` 는 필드 합성입니다.

## 6. Optional Property / Optional Chaining / Nullish Coalescing

```ts
// src/logic.ts
export type Stay = { id: string; placeId: string; alias?: string; ... days?: number[] }
// src/lib/db.ts
...(s.alias ? { alias: s.alias } : {})     // 값이 있을 때만 키를 만든다
// src/store.ts
const { data: { user } } = await db.auth.getUser()
if (!user) { location.assign('/login'); return }
```

- `alias?: string` = `string | undefined`. **`null` 이 아니라 `undefined`** 를 씁니다.
- `a?.b` 는 `a` 가 null/undefined 면 예외 없이 `undefined`.
- `a ?? b` 는 **null/undefined 일 때만** b. `a || b` 는 `0`, `''`, `false` 도 대체하므로 다릅니다. 이 프로젝트는 숫자 기본값에 `??` 를 씁니다.

## 7. 구조 분해 · Spread · Rest

```ts
// 구조 분해: src/store.ts
const { state, update, replace, status, error, email, signOut } = useStore()
// 함수 인자에서 바로: src/PlaceDetail.tsx
export function PlaceDetail({ place: p, alias, saved, onToggleSave, onClose, add, inPlan }: PlaceDetailProps)
// Spread(복사/병합): src/logic.ts
return { id, kind: 'place', placeId, ...opt(o, 'alias', 'time', 'memo') }
// Spread(배열): src/Editor.tsx
const ids = [...trip.days.flat().flatMap(...), ...trip.stays.map(s => s.placeId)]
// Rest: src/Hold.tsx
export function Hold({ onHold, children, ...rest }: LiHTMLAttributes<HTMLLIElement> & { onHold?: () => void })
```

`...` 는 위치에 따라 의미가 다릅니다.
- **값 쪽**: 펼치기(복사). Java 의 `new ArrayList<>(list)`, `putAll` 과 유사.
- **매개변수 쪽**: 나머지 모으기(Java varargs 와 유사하지만 배열로 받음).

## 8. 화살표 함수 · 콜백 · 클로저

```ts
// src/logic.ts — 콜백을 인자로 받는 함수 (함수형 인터페이스 자리)
export function legs(items: Item[], coord: Coord): (Leg | null)[]
export type Coord = (it: Item) => LatLng | null
// 사용: src/Editor.tsx
const coord = useCallback((it: Item) => (it.kind === 'place' ? infoOf(get(it.placeId)) : null), [get])
```

- 화살표 함수는 **자신의 `this` 를 만들지 않습니다**(렉시컬 this). Java 람다와 캡처 방식이 비슷합니다.
- 클로저: 함수가 정의될 때의 변수를 붙잡습니다. 아래는 오래된 응답을 버리는 패턴입니다.
  ```ts
  // src/Editor.tsx
  const my = ++req.current                  // 이번 요청 번호
  const list = await searchText(q, v)
  if (my !== req.current) return            // 그 사이 새 요청이 있으면 폐기
  ```
  `my` 는 이 함수 호출만의 지역 변수이고, `req` 는 `useRef` 가 준 **렌더 간 유지되는 상자**입니다.

## 9. 배열 메서드 (Java Stream 대응)

| TS | 하는 일 | Java |
|---|---|---|
| `map(f)` | 변환 후 새 배열 | `stream().map(...).toList()` |
| `filter(f)` | 조건 통과만 | `filter` |
| `find(f)` | 첫 요소 또는 `undefined` | `filter(...).findFirst()` |
| `some(f)` | 하나라도 참이면 `true` | `anyMatch` |
| `every(f)` | 모두 참이면 `true` | `allMatch` |
| `reduce(f, init)` | 누적 단일 값 | `reduce` |
| `flatMap(f)` | 펼쳐서 합치기 | `flatMap` |
| `sort(cmp)` | **원본을 바꾼다** | `sorted`(원본 불변) |

```ts
// src/Editor.tsx — 실패한 장소만 추리기
const failed = [...new Set(ids)].filter(id => get(id) === 'error')
// src/Editor.tsx — 원본을 지키려면 복사 후 정렬
[...c.trip.expenses].sort((a, b) => a.date.localeCompare(b.date))
// src/logic.ts — 거리 합계
const total = legs(items, coord).reduce((s, l) => s + (l?.meters ?? 0), 0)
```

**주의**: JS `sort` 는 원본 배열을 제자리에서 바꿉니다. React 상태 배열은 반드시 `[...arr].sort()`.

## 10. async / await / Promise

```ts
// src/places.ts — 스크립트 로딩을 한 번만 (Promise 캐시)
let loading: Promise<void> | null = null
export function loadGoogle(): Promise<void> {
  loading ??= new Promise<void>((resolve, reject) => { ... })
  return loading
}
// src/store.ts — 저장 루프
while (latest.current !== synced.current) {
  const target = latest.current
  await pushDiff(db, synced.current, target)
  synced.current = target
}
```

Java 비교:
- `Promise<T>` ≈ `CompletableFuture<T>`
- `async` 함수 ≈ `CompletableFuture` 를 돌려주는 메서드
- `await` ≈ `.join()` (단, **스레드를 막지 않고** 이벤트 루프에 제어를 돌려줍니다)
- `Promise.all` ≈ `CompletableFuture.allOf`

JS 는 **단일 스레드 이벤트 루프**입니다. `await` 중에도 다른 클릭·렌더가 처리되므로, Java 의 블로킹 I/O 와 혼동하면 안 됩니다. CPU 를 오래 쓰는 계산(수천 개 정렬 등)은 그대로 메인 스레드를 막습니다.

## 11. import / export

```ts
import { useState, useEffect } from 'react'          // named import
import type { Trip } from './logic'                  // 타입만 (컴파일 후 사라짐)
import { Editor } from './Editor'                    // named export
import App from './App'                              // default export
export function toTrip(r: TripRow): Trip { ... }
export default function Page() { ... }
```

- `export default` 는 파일당 하나. Next.js 의 `page.tsx`/`layout.tsx` 는 프레임워크가 default 를 요구합니다.
- `import type` 은 번들에 포함되지 않습니다.
- 테스트 파일은 Node 가 직접 실행하므로 `./logic.ts` 처럼 **확장자를 붙입니다**(`src/logic.test.ts`).

## 12. 타입 추론 · 단언 · 가드

```ts
// 추론: 타입을 안 적어도 초기값에서 추론
const [q, setQ] = useState('')            // string
// 단언: 내가 아는 타입을 컴파일러에게 알려줌 (검사는 안 함, 위험)
const json = (await res.json()) as Gtx
// 가드: 런타임 검사 + 타입 좁히기
const infoOf = (e: Entry | undefined): PlaceInfo | null => (e && typeof e === 'object' ? e : null)
function isDate(s: unknown): s is string { ... }   // 커스텀 타입 가드
```

`as` 는 **캐스팅이 아니라 컴파일러 설득**입니다. 실제 값이 다르면 런타임에 터집니다. 이 프로젝트는 외부 API 응답에만 제한적으로 씁니다.

## 13. 자주 하는 실수 (이 프로젝트에서 실제로 조심한 것)

1. **`sort` 원본 변경** → `[...arr].sort()`
2. **`||` 로 기본값** → 숫자/불리언은 `??`
3. **상태 직접 수정** → `structuredClone` 후 수정(`store.ts` 의 `update`)
4. **`useEffect` 의존성 누락** → 린트가 없으므로 리뷰로 확인. 누락하면 오래된 값이 갇힌다(stale closure)
5. **`await` 뒤 state 읽기** → `latest.current` 처럼 ref 로 "지금" 값을 읽는다
6. **배열 index 를 key 로** → 항목 id 를 key 로(`<Fragment key={it.id}>`)
