---
title: 오프라인·장애 대응 UX (여행 중 네트워크 단절)
type: concept
updated: 2026-12-03
sources: [src/lib/offlineCache.ts, src/store.ts, src/App.tsx, src/proxy.ts, src/app/PwaRegister.tsx, public/sw.js, public/offline.html, src/lib/placeSnapshotCache.ts, src/GoogleMap.tsx, src/MapView.tsx, src/lib/mapFallback.ts, src/TripHome.tsx, tests/e2e/offline-cache.spec.ts, tests/e2e/google-offline.spec.ts, docs/PROJECT_ARCHITECTURE.md]
---

# 오프라인·장애 대응 UX

> 2026-12-01. 여행 중 네트워크가 끊기거나 외부 서비스가 실패해도 **사용자 소유 일정·메모·보관함·사올 것**을
> 볼 수 있게 했다. 오프라인 쓰기는 저장 구조가 안전하지 않아 **읽기 전용**으로 제한하고, 저장되지 않은
> 변경을 ‘저장됨’으로 표시하지 않는다.

## 1. 먼저 확인한 기존 구조

| 계층 | 기존 상태 | 판단 |
|---|---|---|
| IndexedDB | **없음** | 오프라인 재시작 시 사용자 데이터가 사라짐 |
| localStorage | 세션 복구용 `pinlog.v2`, 환율, 최근 맛집, Google 차단 시각만 | 일정 본문 캐시 없음 |
| Service Worker | `public/sw.js`가 **캐시 없이 통과** | 오프라인 내비게이션 불가 |
| 장소 스냅샷 | `placeSnapshotCache` 메모리 Map(새로고침 시 소멸) | 좌표·이름이 오프라인에서 사라짐 |
| 동기화 | `store.update()` 즉시 반영 → 0.4초 뒤 `pushDiff` → 실패 시 DB 재조회·롤백 | 쓰기 충돌 해결 없음(마지막 저장 승리) |
| 지도 | Google Maps JavaScript API (2026-12-01 복구). MapLibre/OpenFreeMap은 삭제 | 로딩/오류/빈 상태 분리, SDK 장애 시 원인·재시도·목록 계속·외부 지도, Provider 자동 전환 없음 (2026-12-03) |
| 수집 피드 | `/api/v1/discovery` 실패 시 `discovery=null` → 정적 추천으로 폴백 | 화면을 비우지 않음 |

**결론:** 읽기 캐시(IndexedDB)와 오프라인 내비게이션 안전망만 보완하면 되고, 동기화 구조는 바꾸지 않는다.
오프라인 쓰기는 서버 버전·충돌 해결이 없어 **도입하지 않는다**.

## 2. 구현

### 2.1 사용자별 읽기 전용 캐시 — `src/lib/offlineCache.ts`

- IndexedDB `pinlog-offline` v1, object store `states`(key=userId), `snapshots`(key=userId).
- localStorage `pinlog.offline.user` 에 마지막 사용자 UUID만 둔다(비밀값 아님). 세션이 만료돼
  `getUser()` 가 실패해도 어느 사용자의 캐시인지 알기 위해서다.
- 저장 시점: 서버 조회 성공 직후, 그리고 `pushDiff` 성공 직후의 **서버와 일치한 상태만**.
- 스냅샷은 이름·주소·좌표만 저장한다. Google/Hot Pepper 응답은 저장하지 않는다(기존 정책 유지).

### 2.2 store — 실패 시 읽기 전용 폴백

- `loadState()` 실패 → 마지막 userId의 IndexedDB 상태를 읽어 `status='offline'` 으로 보여준다.
- `ready=false` 로 두어 `update()`/`replace()` 를 막고, 시도하면 “오프라인에서는 변경을 저장할 수 없어요”를 알린다.
  → 저장되지 않은 변경이 ‘저장됨’으로 보이는 경로가 없다.
- `online` 이벤트에서 서버 상태를 다시 읽어 `saved` 로 복구한다(오프라인 동안 쓴 변경이 없으므로 병합 불필요).
- 로그아웃: `signOut` 이 해당 userId의 IndexedDB 키·스냅샷·앱 셸 캐시를 지우고 `pinlog.offline.user` 를 제거한다.

### 2.3 오프라인 안전망 — `public/offline.html` + `public/sw.js`

- SW는 **same-origin GET 내비게이션만** 가로채고, 실패하면 미리 캐시한 `/offline.html` 을 반환한다.
- `/offline.html` 은 IndexedDB에서 마지막 사용자 상태·스냅샷을 읽어 여행명·일차별 장소(별칭/스냅샷 이름)·
  좌표·메모·준비물 진행·사올 것·보관함을 **텍스트로만** 그린다(`textContent`, XSS 없음).
- 외부 요청(Supabase·Google 지도)은 SW가 건드리지 않는다. 타일·장소 데이터를
  자체 캐시하지 않아 이용 정책을 침해하지 않는다.
- `/offline.html` 은 `src/proxy.ts` PUBLIC 목록에 추가해 비로그인 리다이렉트를 막는다.
- Next 앱 번들 하이드레이션에 의존하지 않는다. 개발(Turbopack)과 프로덕션 모두에서 동작한다.

### 2.4 상태 표시 — 오류와 오프라인 구분

- `.sync` 에 `offline` 상태를 추가하고, `.offline-note` 로 “오프라인 저장본… 변경은 저장되지 않아요”를 띄운다.
- 오류(빨강 `sync-error`)와 오프라인(중립 안내)을 분리한다.
- 데이터가 실제로 0건인 경우와 실패를 구분한다: 수집 피드는 실패 시 정적 폴백, 저장 데이터는 오프라인 캐시,
  캐시도 없을 때만 오류 문구를 보여준다.

## 3. 장애별 동작과 검증

| 장애 | 동작 | 검증 |
|---|---|---|
| Google API 한도 초과 | 저장 일정·좌표·메모 유지, 상세의 사진·평점만 숨김 | 기존 `google-offline.spec.ts` 429/403·POI 테스트 **통과**(이번 회귀 15/15) |
| Supabase 응답 실패 | 마지막 저장본을 읽기 전용으로 표시(`status=offline`) | 신규 E2E **통과** (`**/rest/v1/**` abort) |
| 지도 SDK 로딩 실패 | 로딩 스피너 → 오류 카드(원인·재시도·일정 목록 계속·외부 지도), 일정 목록 유지 | 2026-12-03 게스트 390×844에서 403·재시도 요청 1→2회·목록 포커스 확인. 2026-12-03 `google-offline.spec.ts` 1/1로 403·429·network abort까지 확인 |
| 외부 콘텐츠 수집 실패 | `/api/v1/discovery` 실패 → 정적 추천 피드, 로딩 문구 제거 | 신규 E2E **통과** |
| 인터넷 연결 끊김 | 오프라인 재시작 → `/offline.html` 이 IndexedDB 저장본 표시 | 신규 E2E **통과** (오프라인 reload) |
| 매우 느린 모바일 네트워크 | 기존 요청 병합·60초 캐시·10초 타임아웃으로 대기 | **미측정** (스로틀링 E2E 없음) |

지도 SDK가 로드된 뒤 마커 생성 중 예외가 나는 경우도 2026-12-03에 격리했다. 마커 effect 예외가 앱 전체를
언마운트하지 않고 지도만 오류 카드로 바뀌며, 오류 카드보다 위에 열린 장소 상세 카드는 닫을 수 있다.

## 4. 데이터 격리·충돌·캐시 정책

- **사용자 격리:** IndexedDB key가 userId다. 다른 계정의 키를 읽지 않는다. 로그아웃 시 해당 키와
  앱 셸 캐시를 지운다(로그아웃 E2E에서 `states` 개수 0 확인).
- **로그아웃:** `clearOfflineUser` + `clearOfflineCache` + `pinlog.offline.user` 제거. 다음 사용자에게
  이전 사용자의 화면을 보여주지 않는다.
- **다중 기기 충돌:** 기존 정책 그대로 **마지막 저장 승리**(버전·병합 없음). 오프라인 쓰기를 막아
  오프라인 변경이 나중에 다른 기기 수정을 덮어쓰는 상황을 만들지 않는다.
- **캐시 범위:** 사용자 소유 값과 허용된 장소 스냅샷(이름·좌표)만. Google 콘텐츠·타일·Hot Pepper는 저장하지 않는다.

## 5. 검증 결과

| 명령 | 결과 |
|---|---|
| `npm run check` | design **11/0/0**, ecc **9/0/0**, tsc 0, unit **212/212** |
| `npm run build` | 성공, 15 routes(정적 `offline.html` 포함) |
| `npx playwright test tests/e2e/offline-cache.spec.ts --project=desktop` | **5/5** |
| `google-offline.spec.ts` + `design.spec.ts` 회귀 | **15/15** |
| 로그아웃 후 IndexedDB `states` 개수 | 0 |

## 6. 한계

- **매우 느린 네트워크**는 CDP 스로틀링으로 측정하지 않았다. 기존 캐시·타임아웃 경로만 유지했다.
- 오프라인 화면은 **읽기 전용 텍스트 안전망**이다. TripHome의 카드·지도·인터랙션을 재현하지 않는다
  (앱 번들이 없을 때도 읽을 수 있어야 하므로 의도적으로 분리). 스타일은 브라우저 시스템 색만 쓴다.
- 다중 기기 동시 수정의 **병합·충돌 해결**은 없다(마지막 저장 승리). 공동 편집 요구가 생기면 버전 컬럼과
  낙관적 잠금이 필요하다.
- 두 계정을 한 기기에서 번갈아 쓰는 격리 E2E는 만들지 않았다(로그아웃 삭제 경로로 간접 확인).
- 실제 iOS Safari·Galaxy Z Fold 실기기, 운영 Supabase·Vercel 장애는 미검증이다.
- Service Worker는 same-origin 내비게이션만 다룬다. 외부 타일 장애는 지도 컴포넌트가 처리한다.

## 링크

- [Google 장애와 무관한 일정·마커](google-independent-schedule.md)
- [낙관적 동기화와 인증](optimistic-sync.md)
- [개발 환경·HMR·테스트 격리](dev-environment-and-test-isolation.md)
- [지도 기본 POI 클릭](map-poi-click.md)

## Google 지도 인증·하루 할당량 실패 (2026-12-06)
- Google 은 키 인증 실패와 Demo Key 하루 할당량 초과("Maps Demo Key limit reached")를 **스크립트 로드가 끝난 뒤** 지도를 만들 때 `window.gm_authFailure` 로 알린다. 로더 Promise 는 이미 resolve 돼 reject 가 무시됐고, 지도는 `is-ready` 로 남아 Google 오류 문구 위에 "표시할 장소가 아직 없어요" 를 띄웠다(모바일·데스크톱 공통).
- 수정: `src/places.ts` 의 `gm_authFailure` 가 사용자 문구를 저장(`googleAuthFailure()`)하고 `pinlog:google-auth-failure` 이벤트를 보낸다. `src/GoogleMap.tsx` 가 이벤트를 받거나 마운트 때 플래그를 보고 오류 카드(다시 시도·일정 목록 계속·외부 지도)를 보여준다.
- 함정: 실패한 SDK 는 같은 페이지에서 재인증하지 않는다 → 이 경우 "다시 시도" 는 `location.reload()`.
- 근거: E2E `tests/e2e/map-auth-failure.spec.ts`(SDK 스텁, 실제 키 사용 안 함). 수정 전 실패·수정 후 통과 확인. 실제 할당량 초과 상태에서 브라우저로도 오류 카드 표시 확인.
- 후속(같은 날): 좌표가 있으면 오류 카드 대신 대체 지도(OpenStreetMap)를 띄운다 → [지도 잠금 예외](map-architecture-lock.md).

## 대체 지도에서 검색 결과 핀이 안 뜨던 문제 (2026-12-06)
- 증상(사용자 스크린샷): Google 실패로 대체 지도(OSM)일 때 '카페' 칩 → 시트에 저장 장소 60곳, 지도에는 결과 핀 없음(일정 핀 주변만 보임).
- 원인: `src/FallbackMap.tsx` 가 ① `onView` 를 한 번도 호출하지 않아 `Editor` 의 `view.current` 가 Google 실패 전/기본 영역에 머물렀고 검색이 화면과 다른 지역(미나미)을 조회 ② `focus` 를 무시하고 일정 핀에만 맞춰 결과 핀이 화면 밖에 그려짐.
- 수정: Leaflet `moveend` 마다 `onView(viewOf(bounds, center, zoom))`(Google `idle` 과 같은 계약), `focus.key` 변경 시 Google 과 같은 줌 규칙(1점 15, 여러 점 fit·최대 16)으로 이동. 보호 파일(`GoogleMap.tsx`·`MapView.tsx`) 변경 없음, `map:check` 통과.
- 루프 없음 근거: `Editor.onMapView` 는 영역을 저장하고 '이 지역 찾기' 버튼만 띄운다(자동 재검색 없음). 그래서 이동 → 영역 보고 → 검색 → 이동 순환이 생기지 않는다(dev-team 검토에서 4역할 중 3역할이 지적한 위험을 코드로 확인).
- E2E `map-auth-failure.spec.ts` '대체 지도에서 카테고리 검색 결과 핀이 보이는 영역 안에 뜬다': Google 요청 abort → 칩 → 요청 영역 중앙에 3곳 스텁 → 결과 핀 3개가 대체 지도 박스 안. 수정 전 코드로는 검색 요청 0건으로 실패, 수정 후 desktop·mobile 통과.
- 미적용: 대체 지도의 '내 위치' 표시(`me`)와 결과 묶음(cluster)은 여전히 Google 전용.
