---
title: 동선 최적화 — 순수 순서 재배치 엔진
type: concept
updated: 2026-11-28
sources: [src/optimizer.ts, src/optimizer.legacy.ts, src/optimizerFixtures.ts, src/optimizer.test.ts, src/OptimizeDialog.tsx, src/Editor.tsx, scripts/bench-optimizer.mjs, benchmarks/optimizer/bench.json, package.json]
---

# 동선 최적화 — 순수 순서 재배치 엔진

> **한 줄 결론:** PINLOG의 동선 최적화는 이제 “여행 일정을 계획하는 엔진”이 아니라
> **사용자가 이미 넣은 장소의 방문 순서만 바꾸는 순수 재배치 엔진**이다.
> 작은 문제는 정확해(전수 탐색/Held-Karp), 큰 문제는 결정론적 휴리스틱으로 풀고,
> 거리 행렬의 누락 구간은 0으로 바꾸지 않는다. 거리·시간은 실제 경로 API가 아니라
> 고정 좌표와 이동수단 보정으로 만든 **추정값**이다.

이 페이지는 2026-11-28 재작성 이후의 구현을 설명한다. 이전 문서에 있던 TSPTW·6개 가중치·
Hard/Soft 시간창·`여유로운 여행`·예상 시간표는 **더 이상 현재 엔진의 동작이 아니다**.
과거 구현은 비교용으로만 `src/optimizer.legacy.ts`에 복사해 두었고 앱은 import하지 않는다.

## 1. 왜 전면 재검토했나 — 기존 알고리즘의 문제

### 1.1 기존 구조

기존 `src/optimizer.ts`는 다음을 한 점수에 섞었다.

- 총 이동 거리
- 총 이동 시간
- 권장 방문 시간대와 예상 대기
- 식사 연속·식사 간격
- 지역 전환·백트래킹
- 휴식
- Hard 패널티: 예약 지연, 확인된 영업시간 위반, 설정 하루 종료 초과
- 장소별 체류 시간(사용자 입력 또는 카테고리 기본값)

모드 프리셋은 `recommended / distance / time / relaxed` 네 가지였고, 6개 가중치를
`0.30/0.25/...`처럼 합산했다. 8곳 이하 전수 탐색, 9곳 이상 NN+2-opt+relocate+swap+SA를
사용했다. 즉 “알고리즘 자체”보다 **목적 함수가 일정 계획과 섞여 있는 것**이 핵심 문제였다.

### 1.2 확인한 증상

- 4곳짜리 샘플에서 `recommended`, `distance`, `time`이 **같은 순서·같은 메트릭**을 냈다.
  모드별 가중치는 달랐지만, Hard 시간 패널티와 체류·대기 비용이 작은 문제에서 지배적이어서
  이동 거리/시간 차이가 최종 순서를 바꾸지 못했다.
- 재현 가능한 현재 fixture(4곳, 왕복이 많은 입력)에서도 기존 엔진은
  `recommended/distance/time` 모두 **81,858m · 182.7분, 같은 순서**였다.
  `relaxed`만 82,967m · 184.8분으로 달랐다.
- 사용자가 본 “4곳인데 개선이 작다”는 현상은 두 원인을 구분해야 한다.
  1. **입력이 이미 그 문제의 최적해에 가까운 경우**: 4곳은 순열이 24개뿐이라
     입력 순서가 우연히 좋으면 개선 폭이 작다. 이는 알고리즘 고장이 아니다.
  2. **목적 함수가 이동 효율을 희석한 경우**: 체류·대기·영업시간·종료 초과가 점수를 지배하면
     거리/시간을 더 줄일 수 있는 순서가 선택되지 않는다. 기존 모드가 모두 같은 결과를 낸 것이
     이쪽 증거다.
- 최적화 전후의 거리·시간 자체는 `before/after`에 각각 계산되고 있었다. 다만 **무엇을 최소화하는지**가
  불명확했고, 옵션이 실제로 다른 목적을 계산한다고 보기 어려웠다. 새 엔진은 목적별 비교를
  단위 테스트(`src/optimizer.test.ts`)로 분리했다.

### 1.3 이번에 제거한 계산 요소

사용자 요청에 따라 아래는 **비용 함수와 제약에서 완전히 제외**했다.

- 장소별 체류 시간
- 예상 대기 시간
- 식사 시간·휴식 시간
- 하루 여행 가능 시간(시작/종료 시각)
- 영업시간에 따른 일정 배치
- 체크인·체크아웃 시간

`Item.time`은 데이터 모델에 남아 있지만, 새 엔진에서는 **그 장소의 현재 슬롯을 고정하는 신호**로만
쓴다. 예약 시간표를 계산하거나 늦음을 패널티로 만들지 않는다. `Item.stay`는 다른 화면에서
쓸 수 있지만 최적화 엔진은 읽지 않는다. 테스트 `체류 시간은 순서 최적화 결과에 영향을 주지 않는다`가
이를 고정한다.

장소 삭제·다른 일차 이동은 하지 않는다. 엔진의 출력 `order`는 입력과 같은 길이이며, 메모와
좌표 없는 장소는 원래 슬롯에 남는다. 기존 고정 장소와 숙소 출발/복귀 조건도 유지한다.

## 2. 새 문제 모델

### 2.1 입력

```
OptimizeInput
  items: 현재 일차의 Item[]
  coord(item): LatLng | null
  info(item): PlaceInfo | null
  lockedIds?: string[]          // 현재 슬롯 고정
  leg?(from, to): TravelLeg | null
  startLeg?(to): TravelLeg | null
  endLeg?(from): TravelLeg | null
  settings: {
    mode: 'distance' | 'time' | 'recommended'
    transport: 'walk' | 'transit' | 'bus' | 'mixed'
    route?: 'open' | 'roundTrip'
    start?: LatLng | null
    end?: LatLng | null
    seed?: number               // 휴리스틱 결정론
    exactLimit?: number         // 테스트/벤치 전용
  }
```

- `items` 중 `kind: 'place'`이고 좌표가 있는 항목만 계산 대상 `Stop`이 된다.
- 메모, 좌표 없는 장소는 **자유 슬롯이 아니다**. `fillSlots`가 원래 인덱스에만 자유 장소를 채운다.
- `time`이 있는 장소와 `lockedIds`는 고정 슬롯이다.
- 시간이 있는 장소가 **일정 순서를 고정**하지만, 그 시각을 기준으로 다른 장소를 배치하거나
  대기 시간을 계산하지 않는다.

### 2.2 경계: 비순환과 순환

```
open:      (start?) → 자유/고정 장소 순서 → (end?)
roundTrip: start → ... → start (또는 지정 end)
```

- `start`/`end`는 경계 더미 노드다. 있으면 첫 구간/마지막 구간의 거리·시간을 합계에 넣는다.
- 순환 경로는 `start`가 필수다. 없으면 경고를 남기고 `open`으로 계산한다.
- `route:'roundTrip'`의 `end`가 생략되면 `lodgingEnd ?? lodgingStart ?? start`로 돌아온다.
- UI는 “숙소에서 출발”과 “숙소로 복귀(순환)”를 분리한다. 숙소로 복귀하려면 숙소 출발이 필요하다.
- 비순환 경로의 “마지막 장소에서 종료”는 `end`가 없을 때다. 마지막 장소 자체가 도착점이므로
  별도 복귀 구간이 없다.

### 2.3 목적 함수

`TravelLeg`는 `distanceMeters`, `durationMinutes`, `source`, `estimated`를 가진다.
거리 행렬의 각 셀은 `TravelLeg | null`이며 **null은 “계산 실패”**다.

| 모드 | 1차 목적 | 2차(동점) | 계산 |
|---|---|---|---|
| 최단 거리 `distance` | 총 이동 거리(m) 최소 | 총 이동 시간 | 각 구간 거리 합. 시간은 같은 거리일 때만 비교 |
| 최단 시간 `time` | 총 이동 시간(0.1분) 최소 | 총 이동 거리 | 각 구간 시간 합. 거리는 같은 시간일 때만 비교 |
| 추천 동선 `recommended` | `0.7×T + 0.3×(D/250)` (0.001분 단위) | 음식 연속 패널티 | 시간을 70%, 거리를 분 단위 환산해 30% 반영 |

`recommended`의 식을 Java처럼 쓰면:

```java
// D = meters, T = minutes
double blended = 0.7 * T + 0.3 * (D / 250.0);
long primary = Math.round(blended * 1000);   // 0.001분 정밀도
```

`D/250`은 “1km를 4분으로 환산”한 값이다. 즉 0.3 × (D/1000 × 4)와 같다.
카테고리 보조 패널티는 **primary가 같은 후보끼리만** 작동하도록 primary의 하위 자리에 더한다.
현재 구현은 `primary×1e6 + categoryPenalty`이고, `categoryPenalty`는 음식점/술집이 연속할 때 1이다.
0.001분의 이동 비용 차이는 1e6보다 크므로, 카테고리가 이동 비용이 다른 후보의 순서를 뒤집지 못한다.

카테고리 규칙은 일부러 작다.

- 음식점(`restaurant`)·술집(`bar`)이 연속할 때만 +1.
- 카페·빵집·쇼핑·관광에는 별도 가중치를 주지 않는다.
- 거리/시간 모드에서는 카테고리를 전혀 쓰지 않는다.
- 완전히 같은 이동 비용이면 음식 연속이 적은 순서를 고른다. 이동 비용이 다르면 이동 비용이 이긴다.

### 2.4 고정 슬롯과 자유 장소가 섞인 문제

예를 들어 `[자유 A, 고정 F, 자유 B, 자유 C]`에서 고정 F는 2번째 슬롯에 남는다.
자유 장소 B/C는 F 앞뒤의 자유 슬롯 사이를 넘나들 수 있다. 따라서 고정 장소를 기준으로
“구간별 TSP”로 나누면 **자유 장소가 고정 장소를 사이에 두고 자리를 바꾸는 경우**를 놓친다.
새 엔진은 이 경우를 다음처럼 처리한다.

- 고정 장소가 하나라도 있으면, 자유 장소의 **모든 순열**을 원래 고정 슬롯에 채워 평가한다.
  자유 장소 10곳 이하까지만 허용한다(10! = 3,628,800).
- 고정 장소가 없으면 Held-Karp DP를 쓸 수 있다.
- 이 선택은 “작은 문제는 정확”이라는 약속과 “고정 장소는 움직이지 않는다”는 약속을 동시에 지킨다.

## 3. 알고리즘 조사와 선택

### 3.1 비교표

| 알고리즘 | 정확도 | 시간 | 공간 | 확장성 | TypeScript/브라우저 적용 | 이 프로젝트 역할 |
|---|---|---|---|---|---|---|
| Brute Force | 전역 최적 보장 | O(n!·n) | O(n) 재귀 + O(n²) 행렬 | 10~11곳부터 급격히 불가 | 구현 쉬움, 작은 문제에 적합 | 자유 2~8곳, 고정 포함 2~10곳 |
| Held-Karp DP | 전역 최적 보장 | O(n²·2ⁿ) | O(n·2ⁿ) | 15곳 전후부터 메모리·시간 부담 | TypedArray로 구현 가능 | 고정 없는 9~14곳 |
| Nearest Neighbor | 보장 없음(근사) | O(n²) | O(n) | 매우 좋음 | 쉬움 | 큰 문제 초기해 |
| 2-opt | 지역 최적 | 1패스 O(n³) (후보 O(n²)×평가 O(n)) | O(n) | 좋음 | 쉬움 | 큰 문제 주 개선 |
| 3-opt | 지역 최적(2-opt보다 강함) | O(n⁴) 수준 | O(n) | 구현·검증 비용 큼 | 복잡 | 채택하지 않음 |
| Lin-Kernighan | 매우 강한 휴리스틱 | 구현·튜닝 의존, 최악 지수적 | 복잡 | 큰 문제에 강함 | 구현 부담 큼 | 대안으로만 검토 |
| Simulated Annealing | 보장 없음 | 반복 예산에 비례 | O(n) | 좋음 | 쉬움, seed 고정 가능 | 지역 최적 탈출 보조 |
| OR-Tools Routing | 설정에 따라 최적/근사, 보장 없음 | search limit 의존 | solver 의존 | 서버/WASM | JS/WASM·서버 추가 비용 | 현재 앱에는 미도입 |

참고:

- TSP의 NP-hard성과 정의: [Wikipedia — Travelling salesman problem](https://en.wikipedia.org/wiki/Travelling_salesman_problem)
- Held-Karp의 `O(n²2ⁿ)` 시간·`O(n2ⁿ)` 공간: [Wikipedia — Held–Karp algorithm](https://en.wikipedia.org/wiki/Held%E2%80%93Karp_algorithm)
- Nearest Neighbor의 근사 한계: [SIAM J. Comput., Rosenkrantz, Stearns, Lewis (1977)](https://epubs.siam.org/doi/10.1137/0206041)
- 2-opt/3-opt/LK 계열의 지역 탐색: [Glover, Handbook of Combinatorial Optimization — TSP](https://leeds-faculty.colorado.edu/glover/Publications/TSP.pdf), [Springer — The Traveling Salesman Problem](https://link.springer.com/chapter/10.1007/978-3-031-13714-3_5)
- OR-Tools가 최적을 보장하지 않고 search limit을 권장하는 점: [OR-Tools TSP](https://developers.google.com/optimization/routing/tsp), [OR-Tools routing tasks](https://developers.google.com/optimization/routing/routing_tasks)
- Google Routes `computeRouteMatrix`의 element/traffic 제한(625 elements, traffic-aware 100): [공식 문서](https://developers.google.com/maps/documentation/routes/compute_route_matrix)
- 시간창 TSP의 어려움과 정확해 연구: [Solomon, TSPTW](https://pubsonline.informs.org/doi/10.1287/opre.43.2.367), [INFORMS, state-space relaxations](https://pubsonline.informs.org/doi/10.1287/ijoc.1110.0456)

### 3.2 왜 이 조합인가

- **4~8곳**은 24~40,320개 순열이다. 전수 탐색이 DP보다 구현이 단순하고, 고정 슬롯과
  카테고리 동점 비교를 그대로 넣을 수 있다. 정확해를 보장한다.
- **9~14곳, 고정 없음**은 Held-Karp가 전수보다 훨씬 적은 상태를 본다. 14곳이면
  `14×2¹⁴ ≈ 229k` 상태이고 TypedArray로 브라우저에서도 감당 가능하다.
- **고정 포함 10곳 이하**는 고정 슬롯을 채우는 모든 자유 순열을 평가한다. 고정 장소를
  경계로 쪼개는 DP는 자유 장소가 고정 장소를 넘는 경우를 놓치므로 쓰지 않는다.
- **그 외**는 정확해를 주장하지 않는다. 원래 순서 + 여러 시작점 NN + 2-opt/relocate/swap +
  결정론적 SA로 “현재 순서보다 나쁘지 않은” 후보를 찾는다. 100곳에서도 40ms 안팎이다.
- **Lin-Kernighan/3-opt/OR-Tools**는 더 강할 수 있지만, 현재 TypeScript 클라이언트 번들에서
  구현·검증 비용과 이득을 비교하면 이 앱의 하루 30~100곳 규모에는 과하다. OR-Tools는
  서버/WASM과 search limit 설계가 추가로 필요하다. 나중에 서버 최적화가 필요해지면
  `OptimizeInput`의 거리 행렬을 그대로 넘기는 별도 어댑터가 맞다.

### 3.3 정확/근사 선택 규칙

```
자유 장소 0~1        → 변경 없음 (전수 1개)
고정 장소 있음
  자유 2~10          → Brute Force (고정 슬롯 유지, 정확)
  자유 11+           → Heuristic (근사)
고정 장소 없음
  자유 2~8           → Brute Force (정확)
  자유 9~14          → Held-Karp DP (정확)
  자유 15+           → Heuristic (근사)
```

`settings.exactLimit`은 테스트/벤치마크 전용이다. 0이면 휴리스틱을 강제한다.
UI는 이 값을 노출하지 않는다. `exactLimit`을 작게 잡으면 정확해 대비 Gap을 측정할 수 있다.

### 3.4 휴리스틱 세부

1. 초기해
   - 원래 순서
   - 시작점이 있으면 시작점에서 Nearest Neighbor
   - 시작점이 없으면 앞쪽 최대 8개 장소를 각각 첫 장소로 두고 NN
2. 지역 탐색
   - 2-opt: 구간 뒤집기
   - relocate: 한 장소를 다른 위치로 이동
   - swap: 두 장소 교환
   - 각 후보를 O(n)으로 평가하고, 개선되면 현재 해를 갱신
3. Simulated Annealing
   - swap 55% / relocate 45%
   - `delta < 0` 또는 `exp(-delta/T) > random`이면 수용
   - seed 고정 LCG, `Math.random()` 미사용
4. 예산
   - 31곳 이하 60,000 평가
   - 31~60곳 20,000
   - 61곳 이상 9,000
   - SA 반복은 최대 5,000
5. 최종
   - 원래 순서가 더 좋으면 원래 순서 유지
   - 원본에 누락 구간이 있으면 후보가 좋아 보여도 적용하지 않음
   - 최종 `after`는 원래 순서와 후보 중 실제로 더 좋은 쪽을 다시 평가한 값

## 4. 거리 행렬·경로 데이터·API

### 4.1 `TravelLeg` 계약

```ts
type TravelLeg = {
  distanceMeters: number
  durationMinutes: number
  source: 'straight-line-estimate' | 'distance-matrix' | 'route-api' | 'zero'
  estimated: boolean
}
```

- `leg(from, to)`가 `null`을 반환하면 **그 방향의 경로를 모른다**는 뜻이다.
- 엔진은 null을 0으로 바꾸지 않는다. 그 후보는 `feasible=false`, `missingLegs++`가 된다.
- 원본 경로에 누락이 있으면 최적화를 적용하지 않고 원래 순서를 반환한다.
  이유: 일부 구간을 0으로 채우면 “공짜 이동”이 생겨 실제보다 좋은 가짜 해가 나온다.
- `startLeg`/`endLeg`도 같은 계약이다. 고정 출발/도착 구간이 없으면 `null`이 아니라
  “경계 없음”으로 처리한다. 이 둘을 혼동하지 않는다.
- `source`와 `estimated`는 UI 표시용이다. 기본 추정은 항상 `estimated:true`; 외부 행렬은
  호출자가 `false`로 넘긴다. UI는 `result.after.estimated`가 true이면 “추정값”을 표시한다.

### 4.2 인덱스와 방향

- 행렬의 행/열 인덱스는 **입력 Item 순서의 장소 Stop**이다. Place ID를 직접 인덱스로 쓰지 않는다.
- `matrix.index`는 `itemId → row` 매핑이고, `startLegs[stopIndex]`/`endLegs[stopIndex]`를 쓴다.
- `i === j`는 `ZERO_LEG`이다. 같은 장소를 두 번 방문하지 않으므로 비용 0이 맞다.
- 비대칭 행렬을 지원한다. `get(i,j)`와 `get(j,i)`를 구분하며, 테스트 `비대칭 행렬은 방향별
  거리·시간을 그대로 사용한다`가 결과 구간 합과 총합을 검증한다.
- 실제 Google `computeRouteMatrix`를 붙일 때는 **요청 element 순서와 응답 originIndex/
  destinationIndex를 그대로 매핑**해야 한다. 현재 UI는 이 API를 호출하지 않는다.

### 4.3 기본 추정

`estimateLeg`는 Haversine 직선거리 + 이동수단 보정이다.

| 이동수단 | 우회 | 속도 | 대기 |
|---|---:|---:|---:|
| 도보 | 1.25 | 4.5km/h | 0 |
| 지하철 | 1.35 | 18km/h | 8분 |
| 버스 | 1.40 | 13km/h | 6분 |
| 혼합 | 1.2km 미만 도보, 이상 지하철 | — | — |
| 15km 이상 | 1.15 | 32km/h(광역철도) | 최소 12분 |

- 같은 좌표(소수 4자리)와 이동수단 조합은 `legCache`(최대 50,000개)에서 재사용한다.
- 이것은 **직선거리 추정**이지 실제 도보·자동차 경로가 아니다. UI에 반드시 추정이라고 표시한다.
- 엔진은 `fetch`·Google SDK·Supabase를 import하지 않는다. 따라서 최적화 중 외부 API 호출은
  구조적으로 0회다. 기존 장소 검색/상세 API의 호출 제한·캐시는 변경하지 않았다.
- 실제 경로 API를 붙일 때는 무료 할당량·625 element 제한을 고려해 **상위 후보의 구간만**
  보정하고, provider 약관이 허용하는 필드·TTL만 캐시해야 한다. 이번 작업에서는 실제 호출을
  하지 않았고, 고정 행렬로 인덱스·방향·누락 동작을 검증했다.

## 5. 테스트 데이터

`src/optimizerFixtures.ts`에 오사카·교토·나라의 실제 장소 이름 44개와 대략 좌표를 고정했다.
좌표는 테스트용 소수점 4자리 근사값이며 Google Places 실시간 데이터가 아니다.

- 장소 수: 4, 5, 10, 20, 30, 50, 100
- 100곳은 44개를 결정론적으로 확장(같은 이름 뒤에 번호, 반경 0.55km 지터)
- 시나리오:
  - `random`: 무작위 배치
  - `optimized`: 출발점 기준 최근접 순서에 가까운 입력
  - `zigzag`: 앞/뒤를 번갈아 꺼내 왕복이 많은 입력
  - `multi-region`: 오사카→교토→나라를 반복
  - `cluster`: 난바 반경 1.2km에 밀집
  - `mixed`: 음식점·카페·쇼핑·관광·술집·빵집을 번갈아
  - `fixed-endpoints`: 난바역 출발·우메다역 도착, 첫/마지막 장소 고정
  - `asymmetric`: 고정 행렬에서 방향별 시간이 2.2~3.6배인 구간
  - `missing`: 일부 방향 구간을 `null`로 반환
- seed: `20261128`; 무작위 시나리오는 `+0/+1/+2` 세 번 반복.
- 고정 행렬 테스트는 `estimateLeg`를 베이스로 방향/누락을 주입한다. 실제 API를 호출하지 않는다.

재현:

```bash
npm test
npm run bench:optimizer
```

`bench:optimizer`는 `benchmarks/optimizer/bench.json`, `bench.csv`, `bench.html`을 만든다.
HTML에는 장소 수별 막대 그래프와 전체 표가 있다.

## 6. 정확성 검증

### 6.1 단위 테스트 (`src/optimizer.test.ts`, 18개)

| 테스트 | 고정하는 계약 |
|---|---|
| 시간 파싱 | HH:MM만 허용, 잘못된 값 null |
| 직선 추정 | 양수, `estimated`, 캐시, 20m 미만 0분 |
| 모드별 목적 | 고정 행렬에서 거리/시간/추천이 다른 순서를 선택 |
| 추천 카테고리 | 이동 비용이 같을 때만 음식 연속을 피함 |
| 9곳 Held-Karp | **독립 9! 전수 탐색**과 거리 최적해 일치 |
| 비악화 | 4·10·20·50곳, 5개 시나리오에서 거리/시간이 입력보다 나빠지지 않음 |
| 고정 | 고정 슬롯의 itemId가 그대로, 자유 장소만 재배치 |
| 시간 지정 | 시간 있는 장소는 슬롯 고정, 시간표 계산 없음 |
| 체류 무시 | `stay`를 999로 바꿔도 순서/거리 동일 |
| 메모/좌표 없음 | 삭제·중복 없이 원래 슬롯, `missingCoordinates` 집계 |
| 순환/비순환 | open은 n−1구간, roundTrip은 n+1구간(출발/복귀 포함) |
| 출발·도착 고정 | 10곳, 2곳 고정, 누락/중복 0, 시간 비악화 |
| 누락 | null 구간이 있으면 0으로 채우지 않고 변경 없음 + 경고 |
| 비대칭 | 방향별 시간 합과 총합 일치, 제공 구간 표시 |
| 이미 최적 | 억지로 다른 순서를 만들지 않음 |
| 50·100곳 | 휴리스틱, 5초 이내, 장소 보존 |
| seed 재현 | 같은 입력·seed면 같은 순서·거리·평가 수 |
| 추천 비악화 | 30곳 혼합에서 거리·시간 모두 입력 이하 |

### 6.2 정확해 비교 원칙

- **n ≤ 10, 고정 출발/도착 없음, 고정 행렬 없음**에서만 정확해를 계산했다.
- n=4/5/8 이하: 전수 탐색, n=9/10: Held-Karp. n=10을 넘으면 정확해라고 부르지 않는다.
- 벤치마크에서 정확 엔진 54행 **도달률 100%, 평균 Gap 0%**.
  이는 “정확 엔진이 정확 알고리즘을 썼다”는 내부 일관성 검증이고, 실제 도로 최적해와의
  비교는 아니다.
- n=10에서 **휴리스틱을 강제**한 9행은 도달률 **88.9%**, 평균 Gap **0.03%**였다.
  즉 작은 문제에서도 휴리스틱이 항상 정확하지는 않다. 그래서 기본값은 n≤10에서 정확해다.
- n>10은 기준해가 없으므로 “최적”이라는 단어를 쓰지 않는다. 대신 입력/정렬/기존 엔진 대비
  개선율과 실행 시간만 기록한다.

### 6.3 재현 가능한 기존 vs 신규 4곳

```
기존 엔진 (recommended/distance/time 모두)
  81,858m · 182.7분 · 같은 순서
기존 엔진 relaxed
  82,967m · 184.8분
신규 엔진 (distance/time/recommended, 동일 최적)
  81,846m · 182.7분
```

이 4곳은 이미 거의 최적이어서 개선 폭이 12m(0.015%)뿐이다. **개선 폭이 작다고 알고리즘이
고장 난 것은 아니다.** 반대로 같은 fixture에서 기존 3개 모드가 같은 결과를 낸 것은
목적 함수가 이동 효율을 구분하지 못했다는 증거다.

## 7. 성능·정확도 벤치마크 (2026-11-28)

### 7.1 조건

- 163개 case: 7개 장소 수 × 9개 시나리오 × (무작위 3 seed, 나머지 1 seed) × 거리/시간 모드
  + n=10 휴리스틱 강제 9개
- 신규 엔진 5회, 기존 엔진 3회 반복. P95는 신규 5회의 95백분위(사실상 최댓값에 가까움).
- 좌표는 fixture, 거리·시간은 Haversine/고정 행렬 **추정**. 실제 경로 API 호출 0회.
- 기존 엔진 비교는 출발/도착 고정·고정 행렬 시나리오에서 API가 같지 않아 제외했다(표의 `—`).
- 입력/정렬/기존/신규의 평균은 **일부 경로 누락 시나리오를 제외한 정상 입력**에서 시나리오와 seed를 모두 평균한 값이다. 실제 여행 표본 평균이 아니다. 누락은 별도 시나리오로 검증했다.

### 7.2 장소 수별 요약 (거리 모드)

| n | 케이스 | 입력 평균 | 신규 평균 | 입력 대비 | 단순 거리순 대비 | 기존 대비 | 정확 Gap | P95 |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 4 | 10 | 98.0km | 78.8km | 17.3% | 0.4% | 0% | 0% | 0.2ms |
| 5 | 10 | 127.6km | 80.3km | 33.7% | 0.3% | 0% | 0% | 0.1ms |
| 10 | 10 | 243.1km | 90.6km | 57.1% | 1.8% | 2.4% | 0% | 11.1ms |
| 20 | 10 | 539.5km | 107.2km | 72.1% | 5.9% | 6.1% | 기준해 없음 | 1.9ms |
| 30 | 10 | 783.4km | 123.0km | 76.6% | 6.9% | 2.2% | 기준해 없음 | 5.7ms |
| 50 | 10 | 1,273.6km | 150.7km | 79.8% | 8.3% | 2.5% | 기준해 없음 | 22.2ms |
| 100 | 10 | 2,474.9km | 173.5km | 83.9% | 6.9% | 9.6% | 기준해 없음 | 34.0ms |

`단순 거리순 대비`가 양수면 신규가 더 좋다는 뜻이다. n=10의 1.8%는 신규가 단순 거리순보다
1.8% 더 좋았다는 의미이고, n=20 이상의 5.9~8.3%도 같은 방향이다. 이는 “첫 장소 고정 NN”보다
전역 재배치가 더 낫다는 뜻이며, 실제 사용자 경로의 평균 개선율로 일반화할 수 없다.

### 7.3 시간 모드

| n | 입력 평균 | 신규 평균 | 입력 대비 | 단순 거리순 대비 | 기존 대비 | P95 |
|---:|---:|---:|---:|---:|---:|---:|
| 4 | 229.8분 | 178.2분 | 18.0% | 0.6% | 0% | 0.1ms |
| 5 | 300.2분 | 194.6분 | 30.6% | 0.2% | 0% | 0.3ms |
| 10 | 601.0분 | 267.1분 | 49.5% | 7.9% | 0.1% | 11.9ms |
| 20 | 1,305.5분 | 422.2분 | 61.7% | 6.8% | 2.2% | 2.2ms |
| 30 | 1,929.9분 | 535.0분 | 65.9% | 6.1% | 0.6% | 5.8ms |
| 50 | 3,149.6분 | 733.6분 | 70.5% | 9.3% | 0.9% | 22.9ms |
| 100 | 6,200.1분 | 996.9분 | 76.5% | 8.4% | 6.5% | 40.9ms |

### 7.4 비악화·누락·중복

- 최단 거리 모드: **모든 정상 케이스에서 입력 거리 이하** (비악화율 100%).
- 최단 시간 모드: **모든 정상 케이스에서 입력 시간 이하** (비악화율 100%).
- 중복 장소 **0**, 장소 삭제 **0**. `missing` 시나리오의 누락 구간은 1~13개였고,
  해당 케이스는 의도대로 변경 없음·경고·0 대체 금지로 처리됐다. 누락 케이스는 정상 입력
  평균에서 제외해 개선율이 왜곡되지 않게 했다.
- 추천 모드 12개 표본(n=10/20/50/100, random/mixed/cluster)은 모두 거리·시간 동시 비악화였고,
  거리 50.7~93.5%, 시간 43.7~84.5% 개선됐다. 단, 추천 모드의 1차 목적은 혼합값이므로
  “거리 최단”과 같은 결과를 보장하지 않는다.

### 7.5 기존 엔진과의 비교 해석

기존 엔진은 `recommended/distance/time`에서 거리·시간 외 체류·대기·영업시간·종료 초과를
함께 최소화했다. 그래서:

- 입력 순서가 이미 최적에 가까운 4~5곳에서는 기존 개선율이 0%였다.
- 더 큰 문제에서는 기존 엔진도 0.1~9.6% 개선했지만, 신규 엔진의 순수 재배치보다 작았다.
- 이 비교는 “기존 엔진이 나쁘다”는 뜻이 아니다. 두 엔진의 목적 함수가 다르다.
  기존 엔진은 일정 계획까지 포함했고, 신규 엔진은 순서만 다룬다.

### 7.6 산출물

- `benchmarks/optimizer/bench.json` — 케이스 원자료, 정확 Gap, P95, seed, 경고
- `benchmarks/optimizer/bench.csv` — 표 계산용
- `benchmarks/optimizer/bench.html` — 사람이 읽는 표+SVG 막대 그래프

## 8. 실패 사례와 한계

1. **실제 경로가 아니다**: 직선거리 추정. 도보 도로·계단·환승·정체·공사와 다르다.
2. **실제 API 미검증**: Google Routes/Distance Matrix를 호출하지 않았다. 인덱스·방향·누락은
   고정 행렬로 검증했지만 실제 응답 스키마와 quota 동작은 future work다.
3. **n>10 최적 보장 없음**: 휴리스틱이다. `exact:false`와 경고를 UI에 표시한다.
4. **고정 + 10곳**: 10! = 3.6M을 평가하므로 기기·브라우저에 따라 수백 ms가 될 수 있다.
   현재 벤치마크의 고정 10곳은 실제 자유 8곳(고정 2곳)이라 12ms였다. 고정 1곳+자유 10곳은
   별도 측정이 필요하다.
5. **누락 구간이 하나라도 원본에 있으면 전체 최적화를 적용하지 않는다**: 안전 우선 정책이다.
   일부만 복구하는 partial solve는 하지 않는다.
6. **카테고리는 아주 제한적**: 음식점/술집 연속만 동점 보조. 카페·쇼핑·관광의 “자연스러운 흐름”은
   이동 비용과 동점이 아니면 고려하지 않는다. 사용자가 원하면 별도 soft objective가 필요하다.
7. **UI 출발/도착**: 현재 UI는 숙소 좌표를 start/end로 쓴다. 공항·역을 임의의 출발/도착으로
   고르는 화면은 없다. 엔진은 `settings.start/end`로 지원한다.
8. **고정 장소의 의미**: 고정은 “현재 슬롯의 itemId”다. 고정 장소 사이의 절대 시각을 계산하지 않는다.
9. **Web Worker 미사용**: 100곳 40ms 수준이라 현재는 메인 스레드에서 계산한다. 저사양 기기에서
   체감 지연이 생기면 Worker로 옮길 수 있다.
10. **세션 캐시**: `legCache`는 50,000개 상한 외 TTL이 없다. 장기 세션 메모리는 제한적이다.
11. **벤치마크 일반화 금지**: fixture 평균은 실제 여행 표본이 아니다. “100곳에서 76% 개선”은
    이 입력들에서의 계산값이며 모든 사용자에게 같은 비율을 약속하지 않는다.

## 9. 재현과 확장

### 9.1 명령

```bash
npx tsc --noEmit
npm test                       # 전체 58/58, optimizer 18/18
npm run bench:optimizer        # 약 22초, benchmarks/optimizer/*
npm run build
npm run wiki:check
git diff --check
```

### 9.2 실제 행렬을 넣는 방법

현재 UI는 추정값만 쓰지만, 엔진은 다음처럼 실제/고정 행렬을 받는다.

```ts
const result = optimizeItinerary({
  items, coord, info, name,
  leg: (from, to) => matrix.get(`${from.placeId}>${to.placeId}`) ?? null,
  startLeg: to => matrix.get(`start>${to.placeId}`) ?? null,
  endLeg: from => matrix.get(`${from.placeId}>end`) ?? null,
  settings: { mode: 'time', transport: 'mixed', route: 'roundTrip', start, end },
})
```

- `null`을 절대 `{ distanceMeters: 0, durationMinutes: 0 }`로 바꾸지 않는다.
- 응답의 `source:'distance-matrix'`, `estimated:false`를 넣으면 UI가 “제공된 행렬”로 표시한다.
- 실제 API 호출은 `leg` 콜백 밖에서 상위 후보에만 수행하고, 엔진 안에서는 네트워크를 쓰지 않는다.

## 10. Java 개발자를 위한 구현 읽기

### 10.1 타입

- `OptimizeInput`/`OptimizerResult` = 요청/응답 DTO(record).
- `Stop` = 내부 값 객체(장소 + 좌표 + 카테고리 + 고정 여부). public DTO가 아니다.
- `TravelLeg | null` = “구간이 없음”을 표현하는 nullable 값. Java라면 `Optional<TravelLeg>`에
  가깝지만, 성능·직렬화 때문에 여기서는 `null`을 명시적 계약으로 쓴다.
- `OptimizeMode` = 문자열 유니온(Java enum). 컴파일 후 런타임 객체가 없다.

### 10.2 평가 함수

`evaluate(route, matrix, mode)`는 후보 순서를 한 번 순회하며:

1. 이전 장소→현재 장소 구간을 행렬에서 조회
2. null이면 `missingLegs++`, `feasible=false`, objective=∞
3. 거리/시간/목적 점수를 누적
4. 시작·도착 경계가 있으면 첫/마지막 구간 추가
5. 최종 `steps`는 적용/미리보기 때만 만든다

후보 평가가 O(n)인 이유는 행렬 조회가 O(1)이기 때문이다. 시간표·체류·영업시간을 계산하지 않으므로
기존 엔진보다 훨씬 단순하다.

### 10.3 Held-Karp

`dp[mask][last]`는 “방문한 자유 장소 집합 mask, 마지막이 last일 때의 최소 비용”이다.
Java의 `double[][]` 대신 `Float64Array`를 1차원으로 펼쳐 `mask * k + last`로 접근한다.
`parent` 배열로 순서를 복원한다. 시작 경계는 초기값, 도착 경계는 마지막 `+ endCost`로 더한다.
자유 장소가 14개를 넘으면 이 배열이 커지므로 호출하지 않는다.

### 10.4 전수 탐색과 고정 슬롯

`bruteForceOrder`는 자유 장소의 순열을 재귀적으로 만든다. 각 순열을 `routeOf`로
원래 슬롯에 채운 뒤 `evaluate`한다. 고정 장소는 `slotStops`에 남아 있고, 자유 슬롯만
순열로 채워지므로 고정 장소의 itemId/위치가 바뀌지 않는다. 10!은 3.6M이므로 이 경로는
자유 장소 10개 이하에서만 호출한다.

### 10.5 비교와 안전장치

- 후보는 `feasible && objective < best.objective`일 때만 채택한다.
- 원본이 infeasible이면 후보가 feasible이어도 채택하지 않는다.
- 최종 적용 전 한 번 더 `evaluate`해 `before/after`를 같은 평가기로 계산한다.
- `changed`는 itemId 순서 비교로만 결정한다. 거리·시간이 같아도 순서가 다르면 true다.
- `counts`로 입력/출력 장소 수, 중복, 좌표 없음, 고정 수를 노출한다.

## 11. 관련 파일

| 파일 | 역할 |
|---|---|
| `src/optimizer.ts` | 새 순수 엔진(정확/휴리스틱, 행렬, 경계, 검증) |
| `src/optimizer.legacy.ts` | 비교용 과거 엔진(앱 import 금지, 벤치마크만) |
| `src/optimizerFixtures.ts` | 44개 실제 장소, 9개 시나리오, 고정 행렬/seed |
| `src/optimizer.test.ts` | 18개 단위 테스트(독립 9! 기준 포함) |
| `src/OptimizeDialog.tsx` | 3모드·이동수단·숙소 출발/복귀·고정 UI, 추정 표시 |
| `src/Editor.tsx` | `optDay`/`optUndo`/`optLodging`, 적용·되돌리기 |
| `scripts/bench-optimizer.mjs` | 입력/정렬/기존/신규, Gap, P95, JSON/CSV/HTML |
| `benchmarks/optimizer/*` | 벤치마크 산출물 |

## 12. 참고 문서

- [TSP 정의·NP-hard](https://en.wikipedia.org/wiki/Travelling_salesman_problem)
- [Held-Karp DP](https://en.wikipedia.org/wiki/Held%E2%80%93Karp_algorithm)
- [Nearest Neighbor 근사 한계](https://epubs.siam.org/doi/10.1137/0206041)
- [TSP local search/3-opt/LK](https://leeds-faculty.colorado.edu/glover/Publications/TSP.pdf)
- [TSP handbook chapter](https://link.springer.com/chapter/10.1007/978-3-031-13714-3_5)
- [Google OR-Tools TSP](https://developers.google.com/optimization/routing/tsp)
- [OR-Tools routing search limits](https://developers.google.com/optimization/routing/routing_tasks)
- [Google Routes computeRouteMatrix limits](https://developers.google.com/maps/documentation/routes/compute_route_matrix)
- [Google Routes 개요](https://developers.google.com/maps/documentation/routes)
- [TSPTW 정확해 연구](https://pubsonline.informs.org/doi/10.1287/opre.43.2.367)
- [TSPTW state-space relaxations](https://pubsonline.informs.org/doi/10.1287/ijoc.1110.0456)

## 2026-12-08 동선 변화 애니메이션 (사용자 요청)

- 사용자 요청: 옵션마다 스팟이 기존과 달리 어떻게 움직이는지 애니메이션으로 보여 달라.
- `src/OptimizeDialog.tsx` `RouteMotion`: 미리보기에 작은 SVG 그림을 둔다. 기존 순서는 회색 점선, 새 순서는 액션 색 실선이 1.2초에 걸쳐 그려지고 번호 점이 방문 순서대로 나타난다. 순서가 바뀐 곳은 채운 점. 지도 타일·외부 API 없이 위경도를 직사각형 투영(경도 cos(위도) 보정)으로 그린다.
- 축척은 장소들로만 맞춘다. 멀리 있는 숙소까지 포함하면 장소가 한 점으로 뭉쳐서, 숙소(검은 사각형)는 테두리에 붙여 방향만 보인다.
- 목록 행: 직전 순서 자리에서 새 자리로 600ms 미끄러진다(`--from` 행 수 × 100% translateY). 처음 열 때는 현재 일정 순서에서 출발, 모드를 바꾸면 직전 결과 순서에서 출발한다. 순서가 같으면 다시 재생하지 않는다. 이름 옆에 `기존 N번`을 표시. `다시 보기` 버튼으로 현재 일정 순서부터 재생.
- 직전 순서는 렌더 중 상태 조정(useState) 으로 기억한다. `design:check`가 `style={obj}`를 금지하므로 `style={{ '--from': n } as CSSProperties}` 형태만 쓴다.
- 함정: `.opt-route`는 `overflow: hidden`이라 그리드 행 최소 높이가 0이 되어, 미리보기 칸이 좁으면 목록이 납작해졌다 → `min-height: min-content`.
- 접근성: SVG `role="img"`·요약 `aria-label`. `prefers-reduced-motion`은 전역 규칙이 애니메이션을 즉시 끝내 최종 상태(선·점 표시)로 보인다.
- 검증: `npm run check` 실패 2(기존 쇼핑 자료), 임시 E2E로 1280px axe 위반 0·가로 넘침 없음, 순서가 바뀐 7행 이동 확인(스크린샷). 390px axe는 기존 `.opt-mode.on small` 명도 대비 위반 1건(이번 변경과 무관, 미수정). 실기기·실제 운영 일정은 미검증.
- 2026-12-08 후속 (사용자 요청 "붙어 있어도 떨어진 것처럼"): 그림 좌표는 실제 축척이 아니다. `evenOut`(`src/logic.ts`)이 x·y를 순위로 그림 전체에 펼쳐 실제 위치와 7:3으로 섞고(동서남북 상대 순서 유지), `spreadPoints`가 남은 점을 최소 34px 밀어낸다(같은 좌표는 황금각 방향). 숙소도 함께 펼친다. 단위 테스트 `logic.test.ts` 2건. 390·1280px 스크린샷에서 8곳이 겹치지 않음을 확인. 거리 비율은 그림에서 읽을 수 없다(의도).
- 2026-12-08 후속 2: 미리보기(`.opt-preview`)가 그리드일 때 스크롤 칸이 좁으면 자동 행이 내용보다 작아져 경로 목록이 아래 안내(`.opt-warn`)와 겹쳤다(측정: 목록 아래 972px, 다음 요소 위 692px). `.opt-preview`를 세로 flex·자식 `flex: none`으로 바꿔 해결(390·1280px 모두 겹침 없음). 앞의 `min-height: min-content` 우회는 제거.
- 2026-12-08 후속 3 ("추천·최단 거리·최단 시간 모두 동작 안 함"): 엔진은 모드별 비용(`legScore`)을 정상 적용했다. 직선거리 추정에서는 가까운 순서가 곧 빠른 순서라 테스트 일정 12곳에서 세 모드 결과(13.2km·1시간 31분, 같은 순서)가 같아 버튼이 안 먹는 것처럼 보였다. 이제 세 모드를 모두 계산해 버튼마다 결과 거리·시간을 보여 주고, 세 순서가 같으면 `opt-same` 안내("이 일정은 세 기준의 최적 순서가 같아요…")를 띄운다. 선택된 카드 설명 명도 대비(`.opt-mode.on small`)도 본문색으로 고쳐 390·1280px axe 위반 0건.
