---
title: Ponytail 개발 규칙과 코드베이스 정리
type: concept
updated: 2026-11-28
sources: [docs/ponytail/UPSTREAM.md, docs/ponytail/upstream/AGENTS.md, docs/ponytail/upstream/skills, src/usageLimits.ts, src/places.ts, src/googleUsage.ts, src/HotPepperTab.tsx, src/Editor.tsx, src/Vault.tsx, src/placeName.tsx, package.json]
---

# Ponytail 개발 규칙과 코드베이스 정리

> **한 줄 결론:** Ponytail **v5.3.3**(`96608e07`, MIT) 원문을 저장소에 그대로 두고 Full 모드로
> 적용했다. 진단은 “줄 수 줄이기”가 아니라 **의미가 중복된 판정·상태 매핑·죽은 공개 API**를
> 없애는 데 집중했다. 동선 최적화 정확도와 API 보호 로직은 그대로 유지했다.

## 1. 도입 배경

최근 기능(지도 검색, Hot Pepper, 적응형 레이아웃, 사용량 보호)이 빠르게 추가되면서
같은 판단이 여러 파일에 복사되는 일이 생겼다. 특히 Google 429/할당량 판정은
`places.ts`와 `googleUsage.ts`에 각각 존재했고, 한쪽만 고치면 사용량 차단이 어긋날 수 있었다.
Ponytail의 Audit → Review → Debt 절차를 빌려 **실제 결합도와 중복**을 찾고, 위험도가 낮은
순서로 고치는 것이 목적이었다.

## 2. 적용한 원본과 설치 방식

| 항목 | 값 |
|---|---|
| 버전 | v5.3.3 |
| upstream commit | `96608e078b2d5ea607c5c3b8b5a54d1c1fba6846` |
| PINLOG vendoring commit | `2291c5d` |
| 라이선스 | MIT, `Copyright (c) 2026 DietrichGebert` |
| 원문 | `docs/ponytail/upstream/` |
| 모드 | **Full** |

Freebuff/Codebuff는 Ponytail 플러그인의 slash-command host가 아니다. 공식 `INSTALL.md`의
"Any other agent" 방식대로 원문 파일을 vendoring하고 `AGENTS.md`가 원문을 읽도록 지시했다.
`/ponytail-*` 명령 대신 `SKILL.md`의 절차를 직접 수행한다. 기존 `AGENTS.md`,
`CLAUDE.md`, `FREEBUFF.md`는 덮어쓰지 않고 Ponytail 참조 절만 추가했다.

- 적용·업데이트 절차: [`docs/ponytail/UPSTREAM.md`](../../docs/ponytail/UPSTREAM.md)
- 공식 규칙 원문: [`upstream/AGENTS.md`](../../docs/ponytail/upstream/AGENTS.md)
- 진단/리뷰/부채/성과 스킬: `docs/ponytail/upstream/skills/*/SKILL.md`

## 3. 진단 결과 — 실제로 확인한 것

기준: 2026-11-28 작업 트리, TS/TSX 57파일 12,658줄, 테스트 7파일.

| 후보 | 판정 | 근거 |
|---|---|---|
| `places.ts`·`googleUsage.ts`의 할당량 판정 중복 | **수정** | 같은 429/`RESOURCE_EXHAUSTED` 문자열·중첩 `error.code` 판정이 두 곳에 있었다 |
| `nextPacificMidnight` 중복 | **수정** | `usageLimits.ts`와 `places.ts`에 같은 태평양 자정 계산 |
| 음식 카테고리 필터 3회 복사 | **수정** | 주변 검색·더 보기·텍스트 검색에서 같은 람다 |
| `HotPepperTab` 초기 로드/`load()` 상태 매핑 중복 | **수정** | 성공·`not_configured`·일반 오류 매핑이 두 블록에 복사 |
| `Editor.tsx`의 `Query` 타입 | **수정** | `places.ts`의 `MoreQuery`와 구조가 완전히 같았다 |
| 죽은 export `vaultPlace`, `detailOf` | **제거** | 정의 외 참조 0 |
| 죽은 `clearRequestCache` | **제거** | 정의 외 참조 0 |
| 미사용 `SEARCH_DEBOUNCE_MS` | **제거** | 정의 외 참조 0 |
| 미사용 `optimizerMeta` | **제거** | 정의 외 참조 0, UI가 쓰지 않음 |
| `placeName`의 `PlaceName`, `koNameOf` | **제거** | 정의 외 참조 0 |
| `EXPLORE_CATS` | **제거** | 정의 외 참조 0 |
| `MapView.tsx` | **유지** | 컴포넌트가 아니라 공유 지도 타입·마커 HTML. 미사용 파일 아님 |
| `optimizer.legacy.ts` | **유지** | 앱 번들에 없고 벤치마크 기준선. 과거 구현 비교용 |
| `database.types.ts` | **유지** | Supabase 생성 파일. 손으로 줄이면 재생성 시 되돌아감 |
| 미사용 npm 패키지 | **없음** | Knip 후보를 호출 관계로 재확인 |
| `.hiring-panel/` | **범위 제외** | 이 작업과 무관한 미추적 디렉터리 |

## 4. 주요 리팩터링 사례

### 4.1 할당량 판정을 순수 함수로 통합

**선정 이유:** 보안·비용 보호 로직이다. 두 구현이 갈라지면 429를 한쪽만 차단해
API 비용이 새거나, 반대로 정상 요청을 막을 수 있다. UI/네트워크에 의존하지 않는
`usageLimits.ts`가 이미 순수 판정의 집이므로 그곳으로 모았다.

Before — `places.ts`와 `googleUsage.ts`에 각각:

```ts
function isQuotaError(e: unknown): boolean {
  if (typeof e === 'string') return /quota|too many requests|\b429\b/i.test(e)
  const x = e as { code?: number; message?: string; error?: { code?: number } } | null
  const text = [x?.message, x?.error?.message].filter(Boolean).join(' ')
  return x?.code === 429 || x?.error?.code === 429 || /quota|.../i.test(text)
}
```

After — `usageLimits.ts` 한 곳:

```ts
export function isQuotaLike(e: unknown): boolean { /* 문자열·Error·중첩 응답 */ }
export function quotaBlockUntil(e: unknown, now = Date.now()): number {
  const perMinute = /per minute|per second|rate limit/i.test(msg) && !/per day|daily/i.test(msg)
  return perMinute ? now + 60_000 : nextPacificMidnight(new Date(now))
}
```

`places.ts`는 `isQuotaLike`/`quotaBlockUntil`을, `googleUsage.ts`는 같은 함수를 import한다.
`quotaBlockUntil`에 `now`를 주입할 수 있게 해 태평양 자정·분당 차단을 고정 시각으로 테스트한다.
`usage.test.ts`에 문자열/Error/`{code:429}`/`{error:{code:429}}`와 분당·일일 차단 테스트 2개를 추가했다.

### 4.2 태평양 자정 계산 중복 제거

`places.ts`의 `nextPacificMidnight`는 `usageLimits.ts` 구현과 같은 계산이었다.
한쪽만 DST 규칙이 바뀌면 사용량 초기화 시각이 어긋나므로 `usageLimits.ts`만 남겼다.
`places.ts`는 40여 줄의 중복 계산을 잃고 `quotaBlockUntil` 호출로 대체됐다.

### 4.3 Hot Pepper 상태 매핑 단일화

**선정 이유:** 초기 `useEffect`와 검색 `load()`가 성공·설정 누락·일반 오류를 각각 매핑해,
한쪽에 새 오류 코드를 추가하면 다른 쪽이 빠뜨릴 수 있었다.

Before: 두 블록에 같은 `setState({ status: data.shops.length ? 'ok' : 'empty', ... })`와
`HotPepperError && code === 'not_configured'` 분기가 반복.

After:

```ts
function toState(data: HotPepperResult): State {
  return { status: data.shops.length ? 'ok' : 'empty', items: data.shops, total: data.total }
}
function toError(e: unknown): State {
  if (e instanceof HotPepperError && e.code === 'not_configured') { ... }
  return { status: 'error', items: [], total: 0, message: ... }
}
```

초기 로드는 `then(toState)`/`catch(toError)`, 수동 검색은 `toState(await search(q))`/`catch(toError)`를 쓴다.
표시 문구와 상태 전이는 그대로다.

### 4.4 음식 카테고리 필터 3회 → 1회

**선정 이유:** “식당/카페 칩은 주 유형까지 확인한다”는 정책이 세 검색 경로에 복사돼 있었다.
호텔·백화점 안 식당을 제외하는 규칙이 한 경로에서만 바뀌는 것을 막는다.

```ts
const fitsFoodCat = (cat: Cat) => (p: google.maps.places.Place) =>
  !catOf(cat)!.food || !p.primaryType || catOfTypes([p.primaryType]) === cat
```

`searchNearby`, `searchMore`, `searchText`가 같은 함수를 쓴다. 필터 조건과 결과 형태는 동일하다.

### 4.5 죽은 공개 API 제거

`vaultPlace`, `detailOf`, `clearRequestCache`, `SEARCH_DEBOUNCE_MS`, `optimizerMeta`,
`placeName.PlaceName`, `placeName.koNameOf`, `EXPLORE_CATS`는 정의 외 참조가 0이었다.
내부에서만 쓰는 `recordRecentCity`, `needsKorean`, `CUISINE_ICON`, `flightMinutes`는
삭제하지 않고 `export`만 제거했다. `Hold.useLongPress`처럼 내부 사용 중인 후보도 유지했다.

### 4.6 검색 질의 타입 통합

`Editor.tsx`의 `Query`와 `places.ts`의 `MoreQuery`는 구조가 같았다. `Editor`가
`type MoreQuery`를 import해 `type Query = MoreQuery`로 별칭만 두게 했다. 화면 코드의
`Query` 이름과 학습 주석은 유지하면서 정의는 한 곳으로 모았다.

## 5. 정량 결과

측정은 변경 전 `HEAD`의 `src`와 현재 작업 트리를 같은 명령으로 비교했다.
Ponytail 공식 벤치마크 수치는 사용하지 않았다.

| 지표 | Before | After | 변화 |
|---|---:|---:|---:|
| 전체 TS/TSX LOC | 12,658 | 12,599 | **-59 (-0.5%)** |
| 실행 코드 LOC (테스트·생성 타입 제외) | 11,303 | 11,230 | **-73 (-0.6%)** |
| 테스트 LOC | 853 | 867 | +14 (테스트 2개 추가) |
| 함수 수 (lizard, 테스트·legacy 제외) | 493 | 486 | **-7** |
| 함수 수 (선언 정규식) | 313 | 308 | -5 |
| 평균 순환 복잡도 (lizard AvgCCN) | 3.0 | 3.0 | 변화 없음 |
| 복잡도 경고 (lizard) | 11 | 11 | 변화 없음 |
| 중복률 (jscpd 8줄/60토큰) | 0.0736% (1건/9줄) | 0%~0.37%* | 개선 주장 안 함 |
| 런타임 의존성 | 5 | 5 | 변화 없음 |
| dev 의존성 | 7 | 7 | 변화 없음 |
| `.next` 디렉터리 | 288,112KB | 281,652KB | -6,460KB (-2.2%) |
| 클라이언트 chunk 합계 | 약 1,028KiB | 1,008KiB | 약 -20KiB |
| 빌드 시간 | 1.67s | 2.10s | 단일 실행, 노이즈 |
| 단위 테스트 | 58/58 | **60/60** | +2, 100% |
| 동선 최적화 외부 API 호출 | 0 | 0 | 변화 없음 |
| 런타임 Google·Hot Pepper 호출 | 기존 검색/상세 경로 | 새 호출 0 | 변화 없음 |

\* jscpd는 제외 범위에 민감했다. 기존 0.0736%는 `Explore.tsx`/`Sheet.tsx`의 9줄 UI 중복 1건이고
이번에 제거하지 않았다. 앱 코드만 보면 0%로 측정되기도 했으며, 원시 범위는 `optimizer.legacy.ts`
복사본 때문에 0.37%다. **중복률 감소를 이번 성과로 주장하지 않는다.**

`.next` 디렉터리와 chunk 합계는 Turbopack 캐시·파일 해시에 따라 실행마다 달라졌다. 코드 변경은
클라이언트 번들에 포함되지 않는 서버/죽은 export 정리가 대부분이므로 **번들 감소도 성과로 주장하지 않는다.**

### 동선 최적화 정확도·성능

`npm run bench:optimizer` — 163케이스, 외부 API 호출 0회.

| 항목 | 결과 |
|---|---|
| 정확 엔진 | 54행, 정확해 도달률 100%, 평균 Gap 0% |
| n=10 휴리스틱 강제 | 9행, 도달률 88.9%, 평균 Gap 0.03% |
| 누락 구간 대체 | 0건 (거리 0으로 채우지 않음) |
| 중복 방문 | 0건 |
| P95 실행 시간 | 0.1~36.4ms (기록된 이전 실행 0.1~40.9ms) |

알고리즘 코드는 이번에 바꾸지 않았다. 품질 지표는 이전 기록과 동일하고, P95 차이는
단일 실행의 노이즈로 판단한다. **실행 성능이 개선됐다고 주장하지 않는다.**

## 6. 제거한 기술 부채

- 429/할당량 판정 2벌 → 1벌, 태평양 자정 계산 2벌 → 1벌
- 음식 카테고리 필터 3벌 → 1벌
- Hot Pepper 성공/오류 상태 매핑 2벌 → 1벌
- `Query`/`MoreQuery` 중복 타입 → 1벌
- 참조 0인 공개 함수·상수 8개
- 내부 전용 심볼의 불필요한 `export` 4개

## 7. 유지한 복잡성과 이유

| 유지 | 이유 |
|---|---|
| `optimizer.ts`의 전수/Held-Karp/휴리스틱 분기 | 문제 크기별 정확도·시간 보장이 다르고 테스트로 경계를 고정했다 |
| `optimizer.legacy.ts` | 앱 번들에 없고 과거 구현 비교·벤치마크 기준선이다 |
| `googleUsage.ts` RPC 예약 + localStorage 폴백 | 네트워크/마이그레이션 전에도 앱이 동작해야 한다 |
| Supabase 낙관적 저장·롤백 | 오프라인·실패 시 데이터 손실을 막는 기존 동작 |
| `MapView.tsx` | 미사용 컴포넌트가 아니라 지도 타입·마커 HTML 공유 모듈 |
| `database.types.ts` | 생성 파일. 수동 축약은 `db:types`에서 사라진다 |
| Java 학습용 주석·알고리즘 설명 | 프로젝트의 학습 목적. LOC보다 가치가 크다 |
| API route의 인증·검증·타임아웃 | 보안·비용 보호. 단순화 대상이 아니다 |

## 8. 검증과 한계

- 통과: `tsc --noEmit`, `npm test` **60/60**, `npm run build`, `npm run bench:optimizer`.
- 통과: `npm run wiki:check` (이 페이지·로그 갱신 후).
- 미실행: **ESLint.** TypeScript 7.0은 컴파일러 API를 제공하지 않아
  `eslint-config-next`의 `typescript-eslint`가 시작 시 실패한다. 공식 우회는 TS 6을
  `typescript` 이름으로 두는 별도 구성이지만, 프로젝트 컴파일러를 바꾸지 않기 위해
  이번에는 도입하지 않았다. ESLint 의존성·설정도 남기지 않았다.
- 미검증: 실제 Google Places/Hot Pepper 호출, 실제 브라우저에서의 수동 클릭 흐름.
  API 키·할당량 제약 때문에 고정 데이터·단위 테스트·빌드로 대체했다.
- DB 스키마·마이그레이션·RLS·인증 경로는 변경하지 않았다. 기존 데이터 형식과 호환된다.
- `optimizer.legacy.ts`와 `database.types.ts`는 의도적으로 중복·생성 코드를 포함한다.

## 9. 향후 기준

1. 같은 판정/매핑이 두 파일에 생기면 순수 함수로 올릴 수 있는지 먼저 본다.
2. 새 `export`는 실제 외부 참조가 생길 때만 한다. 내부 전용이면 export하지 않는다.
3. 검색 필터·오류 상태·날짜 경계는 한 곳에서만 정의한다.
4. 타입은 이미 있는 DTO(`MoreQuery`, `PlaceInfo` 등)를 재사용한다.
5. 줄 수 감소보다 호출 관계와 테스트 가능성을 기준으로 삼는다.
6. 최적화·사용량 보호·RLS·인증·접근성 코드는 “짧아 보인다”는 이유로 제거하지 않는다.
7. 변경 후 `npm run check`와 `npm run build`를 통과시키고, 위키에 Before/After와 한계를 남긴다.
8. ESLint가 필요해지면 TS 6 사이드카 구성을 별도 작업으로 결정한다.

## 관련 페이지

- [개발 작업 절차와 검증 기준](development-workflow.md) — Phase 1~5, 충돌 우선순위, 최종 응답, Lint 한계
