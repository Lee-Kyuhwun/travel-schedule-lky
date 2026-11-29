# 기능 가이드 — 사용자 동작 → 상태 → 화면 → DB

각 기능은 **① 사용자 동작 ② 실행되는 함수 ③ 상태 변화 ④ 화면 반영 ⑤ DB** 순서로 적었습니다.

---

## 1. 여행 생성·수정

**동작**: 홈에서 "새 여행" → 이름/도시/국가/기간 입력 → 만들기. 카드의 "수정"으로 같은 폼 재사용.

**코드**
- `src/App.tsx` — `TripDialog` 폼, `save()` 에서 `update(t => ...)`
- `src/logic.ts` — `uid()`, `dayCount(start, end)`, `resizeDays(days, n)`
- `src/store.ts` — `update()` → `structuredClone` → `setState` → 400ms 뒤 `pushDiff`
- `src/lib/db.ts` — `pushDiff` → `rpc('save_trip', { p: tripJson })`
- `supabase/migrations/*` — `save_trip(p jsonb)` 가 여행 1건 + 자식 행을 한 트랜잭션으로 교체

**흐름**
```
입력 → update(t => { t.trips.push({...}) })
     → 화면 즉시 갱신(낙관적) → "저장 중" 표시
     → save_trip RPC 성공 → status='saved'
     → 실패 시 loadState() 로 서버 상태 복원 + 오류 문구
```

**포인트**: 기간을 줄이면 `resizeDays` 가 남는 일차의 항목을 마지막 날로 합칩니다(데이터 유실 방지). 기간을 늘리면 빈 배열을 추가합니다.

---

## 2. 여행 일정 관리

**동작**: 일차 탭 선택 → 장소 검색/보관함에서 추가 → 위/아래 버튼 또는 드래그로 순서 변경 → 방문 시각·체류 시간·메모 입력. "거리순 정렬"로 최단 순서 제안.

**코드**
- `src/Editor.tsx` — `DayTabs`, `setDay`, `move(from,to)`, `drag` ref, `addPlace(day, id)`, `suggest`
- `src/logic.ts` — `legs(items, coord)`(직선 거리), `routeLength`, `suggestOrder`(가장 가까운 곳 우선), `resizeDays`
- `src/Sheet.tsx` — `mode='place'` 검색, `mode='item'` 상세 편집

**흐름**
```
탭 클릭 → setDay(i) → trip.days[i] 렌더
검색 결과 클릭 → addPlace → days[i].push({kind:'place', placeId})
드래그 → move(from,to) → splice 두 번으로 순서 교체
"거리순 정렬" → suggestOrder → 미리보기 → "이 순서로 적용"
```

**포인트**
- `Item` 은 `place` | `memo` 판별 유니온입니다. 메모는 좌표가 없어 거리 계산에서 건너뜁니다(`legs` 는 `Leg | null` 반환).
- 거리는 **직선 거리**(haversine, `distance()`)입니다. 실제 도보 경로가 아니므로 화면에도 "직선"으로 표기합니다.

---

## 3. 숙소 등록·다중 일차 선택

**동작**: 숙소 시트에서 장소 검색 → 체크인/체크아웃 입력 → 사용할 일차를 체크(기본: 체크인~체크아웃 자동 선택).

**코드**
- `src/Sheet.tsx` — 숙소 폼, `.day-pick` 체크박스, "체크인~체크아웃으로 자동 선택"
- `src/logic.ts` — `stayDayIndexes(tripDays, start, s)`, `validateState` 의 `days` 검증
- `src/Editor.tsx` — 일차 헤더 아래 `.day-stay` 줄에 그 날의 숙소 표시
- `src/lib/db.ts` — `stays.day_indexes int[]` 매핑
- `supabase/migrations/20261127120000_stay_days.sql` — 컬럼 추가 + `save_trip` 재정의

**흐름**
```
숙소 저장 → stay.days = [0,1,2]     (0-based 일차 인덱스)
→ Editor: day d 렌더 시 days.includes(d) 인 숙소만 표시
→ DB: stays.day_indexes = '{0,1,2}' (Postgres int[])
```

**포인트**: 한 숙소를 여러 날에 묶을 수 있어 "3일은 호텔 A, 4일은 호텔 B" 같은 이동 일정을 표현합니다. `days` 가 비어 있으면 체크인~체크아웃 범위로 계산합니다(`stayDayIndexes`).

---

## 4. 장소 검색 및 추천

**동작**: 검색어 입력 또는 카테고리 칩(맛집/카페/술집/베이커리/쇼핑/마트/명소/숙소/공항) 선택 → 결과를 평점·리뷰순으로 정렬. 도시 탐색에서는 "지금 가기 좋은 도시", "계절 추천", "최근 본 도시" 를 제안.

**코드**
- `src/places.ts` — `searchText(q, view)`, `searchNearby(cat, view)`, `remember(list)`, `sortResults`
- `src/cities.ts` — `CITIES`, `goodNow()`, `inSeason()`, `seasonOf()`, `cityView()`
- `src/Explore.tsx` — `ExploreHome`(섹션), `CityPage`(카테고리별 결과)
- `src/Sheet.tsx` — 편집 화면 검색 시트

**흐름**
```
검색어 입력 → 폼 제출 → searchText(한국어면 지역 힌트 추가)
→ 결과 PlaceInfo[] → remember() (전역 캐시 + 구독자 알림)
→ sortResults(list, cat) → 카드 렌더
```

**포인트**
- `Cat` 은 `CATS` 표에서 `find` 문자열과 Google `types` 로 변환됩니다. Google 의 세부 타입(`japanese_restaurant` 등)은 `catOfTypes` 로 대분류에 매핑합니다.
- 검색 결과는 **저장하지 않습니다**. Google 약관상 이름·좌표를 DB 에 보관할 수 없어 Place ID 만 남기고 열 때 다시 조회합니다.
- 도시 추천은 평점·리뷰 수 같은 **없는 데이터를 만들지 않고**, 좌표·소개·여행 적기(월)만으로 계산합니다.
- 홈의 **인기 관광 명소·맛집**은 선택한 도시의 실제 Google Places 인기순 결과를 `searchPopular`(카테고리당 1회)로 가져옵니다. 카드에서 보관함 저장·일정 추가가 되고, 결과는 `HOME_CACHE`(세션)에 캐시합니다.
- 도시 카드·히어로 사진은 Wikipedia 문서 대표 이미지를 Commons 작가·라이선스와 함께 쓰고, 국기·SVG처럼 부적합하면 좌표 주변 Commons 사진으로 대체합니다(`/api/v1/city-image`). 없으면 기존 SVG 표지로 폴백하며, 사진 요청은 동시 2개·7일 캐시로 제한합니다.
- `GetPlace` 는 검색과 별도로 프로젝트당 하루 100회 제한이 있습니다. `src/places.ts` 는 요청을 300ms 간격으로 직렬화하고, 429(일일 소진) 이후에는 다음 태평양 자정까지 요청을 보내지 않습니다. `searchText` 는 빈 검색어와 폭 180° 초과 `locationBias` 를 보내지 않아 400 을 피합니다.
- 일정 첫 진입에서는 실패해도 빨간 오류 배너를 띄우지 않습니다. 정보가 없으면 `장소`/`숙소` 중립 라벨을 쓰고, 할당량 소진 시에만 회색 안내와 편집 시트의 재시도를 제공합니다.

---

## 5. 해외 장소명 한국어 번역

**동작**: 해외 장소 카드에서 이름이 로마자/한자면 한국어 음역을 함께 보여준다.

**코드**
- `src/placeName.tsx` — `needsKorean()`(내부), `koName()`(내부), `useKoName()`
- `src/translate.ts` — `translateKo()` (캐시 + 동시 2개 큐), `useKoText()`
- `src/app/api/v1/translate/route.ts` — Google gtx → MyMemory 폴백

**흐름**
```
PlaceInfo.name → needsKorean()? (한글 없음 && 라틴/한자)
→ 캐시 확인 → 없으면 큐에 넣고 POST /api/v1/translate
→ 응답에 한글이 있으면 캐시 저장 → useKoName 이 state 갱신 → "한국어 (원문)" 표시
→ 실패/빈 응답이면 원문만 표시
```

**포인트**
- 번역 결과를 DB 나 localStorage 에 저장하지 않습니다(Google 콘텐츠 파생물 저장 제한).
- 요청이 몰리지 않도록 동시 실행을 2개로 제한하고, 같은 문장은 **진행 중 Promise 를 공유**합니다.
- 서버 라우트를 두는 이유: 브라우저에서 외부 번역 API 를 직접 부르면 CORS 와 키 노출 문제가 생깁니다.

---

## 6. 지도 및 마커 관리

**동작**: 일정 핀이 지도에 표시되고, 클릭하면 상세 카드가 열린다. 경로는 점선으로 이어지고, "전체 보기"로 핀에 맞춰 확대한다. 보관함에서는 줌에 따라 마커가 클러스터로 묶인다.

**코드**
- `src/GoogleMap.tsx` — `AdvancedMarkerElement`, `Polyline`, `fitBounds`, `zoom_changed` → 클러스터 재계산
- `src/MapView.tsx` — `MapProps`(pins/results/selected/focus), `pinHtml`
- `src/logic.ts` — `viewOf(bounds, center)`, `dirUrl(a, b)`
- `src/Editor.tsx` / `src/Vault.tsx` — 핀 목록 구성과 `onPin`/`onResult` 콜백

**흐름**
```
props.pins 변경 → useEffect → 기존 마커 제거 → 새 마커 생성
→ 클릭 리스너가 부모의 onPin(id) 호출 → 부모 상태 selected 변경
→ 다시 렌더 → 선택 핀만 강조
```

**포인트**
- 마커를 React 엘리먼트로 그리지 않고 **명령형 DOM/지도 API** 로 그립니다. 지도 객체는 `useRef` 에 보관하고, `useEffect` 의존성 배열이 바뀔 때만 동기화합니다.
- 보관함 클러스터는 줌 단계에 따라 격자 크기를 정해 같은 칸의 마커를 하나로 묶는 방식입니다(라이브러리 미사용).

---

## 7. 사용자 현재 위치 조회

**동작**: 지도 위 "내 위치" 버튼 → 브라우저 위치 권한 요청 → 성공 시 그 지점으로 이동/주변 검색, 실패 시 안내 문구.

**코드**
- `src/Editor.tsx` — `locate()` (`navigator.geolocation.getCurrentPosition`), `geo` 상태(`busy`/`msg`), 첫 진입 위치 effect
- `src/places.ts` — 위치 좌표를 `View` 로 만들어 `searchNearby`

**흐름**
```
클릭 → geo.busy=true → 브라우저 권한 팝업
성공: setFocus({points:[here]}) + 주변 장소 조회
실패: geo.msg = "위치를 가져오지 못했어요…" (권한 거부/시간 초과 구분)
```

**포인트**
- 첫 진입 시에는 **한 번만** 위치를 시도합니다(`focused`/`cityTried` ref). 매 렌더마다 권한 팝업이 뜨는 것을 막습니다.
- 위치는 서버로 보내지 않고 지도 중심과 주변 검색에만 씁니다.

---

## 8. 장소 보관함

**동작**: 상세 카드의 북마크 → 보관함 화면에서 카테고리 필터·지도·목록으로 확인, 컬렉션으로 분류, 삭제.

**코드**
- `src/logic.ts` — `saveToVault(vault, ref)`, `PlaceRef`
- `src/store.ts` — `findPlace`, `toggleSave`
- `src/Vault.tsx` — `VaultScreen`, `VaultRow`
- `src/lib/db.ts` — `loadState` 의 `saved_places`/`collections` 조회, `pushDiff` 의 `save_library`
- `supabase/migrations` — `save_library(p_vault, p_collections)` RPC

**흐름**
```
북마크 → saveToVault → state.vault 에 {placeId, alias?, note?}
→ Vault: ensure(ids) 로 상세 일괄 조회 → 필터 → 마커/목록
→ 삭제/이름변경 → update() → save_library RPC
```

**포인트**
- 보관함에는 **Place ID 만** 저장합니다. 이름·사진은 열 때 `ensure()` 로 조회합니다.
- `save_library` 는 보관함과 컬렉션을 함께 저장하는 RPC 1회입니다(여러 요청으로 나누면 중간 상태가 남음).

---

## 9. 장소 상세 정보 및 이미지

**동작**: 카드 클릭 → 큰 사진 갤러리, 평점/리뷰 수, 주소, 영업시간, 전화, 홈페이지, 후기, 출처 표기. "일정에 추가", "길찾기", "저장".

**코드**
- `src/PlaceDetail.tsx` — `PlaceDetail`(props: place, alias, saved, onToggleSave, onClose, add, inPlan)
- `src/places.ts` — `ensureDetail(id, country)`, `useDetail(id, country)`, `nativeOf`, `PlaceDetail` 타입
- `src/logic.ts` — `ratingLabel`, `placeUrl`, `tabelogLink`, `catOf`
- `src/translate.ts` — 리뷰/주소 번역(`useKoText`)

**흐름**
```
place.id → useDetail(id, country)
→ GET Place Details (photos, reviews, opening_hours, formatted_address…)
→ photos[] 를 authorAttributions 와 함께 표시 (출처 표기 의무)
→ 사진이 없으면 갤러리 숨김 + Google 지도 링크
```

**포인트**
- **Maps Demo Key 는 사진·후기를 주지 않습니다.** Google 이 데모 키 응답에서 사용자 콘텐츠를 제외하므로 `photos` 가 비어 있습니다. 이때 **Wikimedia Commons** 에서 좌표 주변(250m)·이름이 맞는 사진을 최대 3장 찾아 작성자·라이선스와 함께 보여줍니다(`src/photos.ts` → `/api/v1/place-image`). 그마저 없으면 갤러리를 숨기고 `Google 지도에서 사진 보기` 링크만 둡니다. 결제 계정을 연결한 표준 키에서는 같은 코드로 Google 사진이 표시됩니다.
- 음식점 아이콘은 Google 세부 타입(`ramen_restaurant`, `sushi_restaurant`, `korean_restaurant`, `barbecue_restaurant` …)을 `cuisineOf()` 로 판정해 라멘·초밥·밥·버거·피자·해산물·BBQ·디저트 등으로 나눠 그립니다(`iconOf`).
- **음식 종류 한글 라벨(2026-11-28)**: `cuisineLabelOf(types, name)` 가 `primaryType`·`types` 를 한국어로 바꿉니다(`라멘`, `스시`, `규카츠`, `야키토리·이자카야` 등). 검색 카드·도시 탐색·지도 상세·보관함·일정 항목이 같은 `PlaceInfo.cuisineLabel` 을 쓰고, `japanese_restaurant`/`restaurant` 같은 포괄 타입은 표시하지 않습니다. 이름은 명시적 음식 단어만 보조로 쓰며, 메뉴 수준 정보는 추측하지 않습니다. `SEARCH_FIELDS` 에 이미 있는 `types` 를 쓰므로 추가 HTTP 호출은 0회이고, Google 콘텐츠이므로 DB/localStorage 에 저장하지 않습니다.
- 상세는 **세션 캐시**에만 보관합니다(`detailsCache`). 새로고침하면 다시 조회합니다.
- 사진 URL 은 Google 이 주는 URI 를 그대로 쓰고, 작가 표기를 함께 노출합니다.
- 상세 조회는 비용이 큰 호출이라 같은 ID 를 여러 번 열어도 한 번만 요청합니다(`ensureDetail` 의 중복 방지).

---

## 10. 데이터베이스 저장 및 조회

**동작**: 로그인하면 내 여행·보관함이 뜨고, 모든 편집은 자동 저장된다. 다른 기기에서 로그인하면 같은 데이터가 보인다.

**코드**
- `src/lib/db.ts` — `TRIP_SELECT`(중첩 select), `loadState()`, `pushDiff(prev, next)`, `toTrip`, `toLibrary`
- `src/store.ts` — `loadState` 호출, `latest`/`synced` ref, 저장 루프
- `supabase/migrations/*` — 테이블, RLS 정책, `save_trip`/`save_library`
- `tests/rls.test.ts` — 사용자 A/B 로 격리 검증

**조회 흐름**
```
로그인 세션 → loadState()
→ Promise.all([ trips+자식들, saved_places+places, collections+links, profile ])
→ toTrip()/toLibrary() 로 행 → 앱 모델 변환
→ setState
```

**저장 흐름**
```
update() → 400ms 디바운스 → pushDiff(synced, latest)
→ 바뀐 여행만 save_trip (JSON 비교로 변경 감지)
→ 삭제된 여행 delete (cascade)
→ 보관함 save_library
→ profile.last_trip_id
→ 성공 시 synced = latest / 실패 시 재조회 + 오류
```

**포인트**
- 조회는 여행 1번 + 자식 6종을 **중첩 select 한 번**으로 가져옵니다(N+1 방지).
- `save_trip` 은 자식 행을 지우고 다시 넣습니다. 순서(`position`)·일차(`day_index`)를 한 번에 확정할 수 있고, 부분 저장이 남지 않습니다.
- RLS 로 모든 쿼리가 `auth.uid()` 범위로 제한됩니다. 앱이 실수해도 남의 데이터는 보이지 않습니다.

## 11. 넓은 화면(폴더블·태블릿)에서의 동작

- 접힌 폰과 600px 미만은 기존과 같습니다: 지도 위·목록 아래, 하단 내비, 바텀시트. 지도 위 검색과 카테고리를 그대로 씁니다.
- 600px 부터 왼쪽 내비게이션 레일 + 일정 목록 + 지도 2단입니다. 목록과 지도는 각각 독립 스크롤합니다.
- **장소 탐색**을 열면 검색·카테고리·결과가 왼쪽 패널로 이동하고 오른쪽 지도는 그대로 남습니다. 600–999px는 좁은 열이라 카테고리를 `<select>`로, 1000px 이상은 칩으로 보여줍니다. 일반 폰은 기존 지도 위 검색을 유지합니다.
- **보관함**(`#/vault`)은 840px부터 왼쪽 필터·목록, 오른쪽 지도 2단입니다. 상세 카드는 지도 위쪽에 떠서 Google 로고·저작권을 가리지 않습니다.
- 600–1199px에서는 좁은 목록 열에서 잘리던 항공권·숙소 등 **바로가기를 숨기고**, 같은 기능을 레일의 `여행 도구`에서 엽니다. 1200px 이상은 바로가기가 줄바꿈됩니다.
- 지도 확장 버튼을 누르면 목록을 접고 지도를 넓게 봅니다(840px에서 492→772px). 다시 누르면 목록이 원래 스크롤 위치로 돌아옵니다.
- 화면을 접거나 펼쳐도 열린 시트, 검색어, 카테고리, 목록 스크롤, 지도 중심·줌, 선택한 마커, 작성 중인 입력은 유지됩니다. 리사이즈 중 React 커밋·Google 재호출은 0회였고, 지도는 다시 만들지 않고 크기만 바뀝니다.
- 힌지가 있는 기기에서는 목록/지도가 접는 선을 넘지 않도록 배치됩니다(Chrome 138+ viewport segments). 지원하지 않는 브라우저에서는 일반 600/840 레이아웃으로 보입니다.
- 넓은 화면의 주요 조작은 48px, 보조 칩·카드 버튼은 40–44px입니다. 모든 인라인 링크를 48px로 만들지는 않았습니다.

## 12. 동선 최적화 (순수 순서 재배치)

**동작**: 일차 헤더의 `동선 최적화` → 모드(추천 동선·최단 거리·최단 시간), 이동 수단,
숙소 출발·복귀, 장소별 고정만 고른다. 체류·방문 시간·가중치·하루 시작/종료는 입력하지 않는다.
전후 거리·시간·순서를 확인한 뒤 `이 순서 적용`을 누르면 일정이 바뀐다. 적용 직후 한 번
`이전 순서로 되돌리기`가 가능하고, 다른 수동 편집을 하면 스냅샷은 폐기된다.

**코드**
- `src/optimizer.ts` — 순수 재배치 엔진. `OptimizeInput` → `OptimizerResult`, `TravelLeg`, `estimateLeg`, `optimizeItinerary`
- `src/optimizerFixtures.ts` — 오사카·교토·나라 44개 장소, 9개 시나리오, seed·고정 행렬
- `src/optimizer.legacy.ts` — 비교용 과거 엔진. 앱 import 금지, 벤치마크만
- `src/OptimizeDialog.tsx` — 3모드·이동수단·숙소 경계·고정 UI, `useMemo` 재계산, 적용 전 원본 불변
- `src/Editor.tsx` — `optDay`/`optUndo`/`optIndex`/`optLodging`, 일차 버튼, 적용·되돌리기
- `src/Sheet.tsx` — 일정 수정의 방문 시간·체류 시간 입력(1~1440분, 최적화 비용에는 미사용)
- `scripts/bench-optimizer.mjs` — 4/5/10/20/30/50/100곳 정확성·성능 벤치마크

**흐름**
```
버튼 클릭 → optDay=d → Optimizer
  → 설정과 함께 optimizeItinerary()
     ├─ 좌표 있는 장소만 Stop으로 변환(메모·좌표 없음은 슬롯 고정)
     ├─ 고정 없음 2~8곳 전수 / 9~14곳 Held-Karp / 고정 포함 2~10곳 전수
     ├─ 그 외 NN+2-opt+relocate+swap+SA (근사)
     └─ 거리/시간/추천 혼합 비용, 누락 구간은 0 대체 금지
  → 전후 카드·순서·경고·알고리즘/평가 수 표시
  → 사용자가 적용 → snapshot 보관 → trip.days[d] 교체 → 자동 저장
  → 다른 편집 전까지 '이전 순서로 되돌리기'
```

**포인트**
- **제외 조건**: 체류·대기·식사·휴식·하루 시작/종료·영업시간·체크인/아웃은 비용에 넣지 않는다. `Item.time`은 슬롯 고정 신호로만 쓴다. `stay`도 최적화는 읽지 않는다.
- **목적 구분**: `distance`는 총 거리, `time`은 총 시간, `recommended`는 0.7×시간+0.3×(거리/250). 카테고리는 음식점/술집 연속에 한해 이동 비용이 같을 때만 +1 하위 패널티다.
- **정확/근사**: 고정 없는 2~8곳 전수, 9~14곳 Held-Karp, 고정 포함 2~10곳 전수. n>10의 정확 비교는 하지 않으며 큰 문제는 `exact:false`·경고로 근사임을 표시한다.
- **고정·경계**: 고정 장소는 원래 슬롯에 남는다. 숙소 출발은 start, 복귀는 roundTrip/end로 모델링하고 마지막 장소 종료(open)와 구분한다.
- **거리**: Haversine 직선거리 × 이동수단 우회·속도·대기. 실제 경로 API 호출은 0회이며 화면에 `추정`을 표시한다. 15km 이상은 광역철도로 보정한다.
- **누락**: `TravelLeg | null`의 null은 0으로 바꾸지 않는다. 원본에 누락이 있으면 순서를 바꾸지 않고 경고한다.
- **복잡도**: 행렬 O(n²), 평가 O(n), 전수 O(n!·n), Held-Karp O(n²2ⁿ), 휴리스틱 예산 60,000/20,000/9,000. 100곳 P95 약 40ms(Node 22 arm64). 상세 표는 [최적화 위키](../wiki/concepts/itinerary-optimization.md).
- **레이아웃**: ≤760px 전체 화면 1열, 840px 이상 2열, 세로 힌지는 위·아래. 설정/미리보기 본문만 스크롤하고 하단 적용 버튼은 고정한다.
- **DB**: 스키마 변경 없음. 기존 좌표/L2 캐시·Google API 호출 제한을 유지한다. 경로 데이터 캐시는 실제 provider와 약관 확인 전까지 추가하지 않는다.
