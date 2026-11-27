---
title: Google 장소 데이터 규칙
type: concept
updated: 2026-11-27
sources: [docs/database.md, README.md, src/places.ts, 1fed483, 6173ae3]
---

# Google 장소 데이터 규칙

- **영구 저장은 Place ID 만.** 이름·주소·평점·좌표·리뷰는 저장하지 않고 열 때마다 조회한다(Google 약관 준수). 장소 정보는 `src/places.ts` 의 런타임 캐시에만 있고 localStorage 에도 넣지 않는다.
- API: Maps JavaScript API + Places API (New). 키는 브라우저에 노출되므로 HTTP 리퍼러·API 제한 필수. 지도 ID 가 없으면 `DEMO_MAP_ID` 로 동작한다.
- 후기 요약(Gemini 기반)은 영어로만 내려온다 → [한국어화](../features/korean-translation.md).
- 정렬: 음식점·카페·술집·빵집은 평점 → 평가 수 순, 평점 없는 곳은 뒤에 `평점 없음`.
- 일본의 음식 카테고리는 `타베로그에서 확인` 링크만 제공한다. 확인된 URL 이 없으면 일본어 상점명 + 지역으로 검색하는 링크이고, **타베로그 점수는 표시하지 않는다**.
- 검색 확장(1fed483): 빵집·마트 카테고리 추가, 쇼핑 매장 유형 확대, 인기순·거리순 결과를 합쳐 동네 상점이 빠지지 않게 함.
- `이 지역 ○○ 찾기`는 사용자가 누를 때만 조회한다(지도 이동만으로는 조회하지 않음). 늦게 도착한 이전 응답은 무시한다.
- **Maps Demo Key 는 사진·후기를 주지 않는다**(2026-11-27 확인). 사진이 없을 때는 Wikimedia Commons 에서 이름이 맞는 주변 사진을 찾아 출처와 함께 보여준다 → [음식 종류별 아이콘과 대체 사진](../features/cuisine-icons-and-photos.md). Google 문서: "User-generated content, such as user-submitted photos and reviews, is not available through the Maps Demo Key." 실제로 에펠탑 Place Details 가 평점 4.7·리뷰 501,749개인데도 `photos: 0`, `reviews: 0` 으로 왔다. 같은 키에 결제 계정을 연결하면 코드 변경 없이 채워진다. 앱은 사진이 없을 때 "사진을 불러올 수 없어요" + Google 지도 사진 링크를 보여준다(`src/PlaceDetail.tsx`).

## GetPlace 일일 할당량·400/429 처리 (2026-11-27)
- Places API (New) `GetPlace` 는 검색과 **별도**로 프로젝트당 **하루 100회**(`GetPlaceRequestPerDayPerProject`, `quota_limit_value: 100`) 제한이 있다. Demo Key 로 실제 429 응답에서 확인했다.
- 증상: 앱을 열 때 저장된 장소 ID 를 `ensure()` 로 한꺼번에 조회하면서 3건이 동시에 429 가 났고, 상세를 열면 추가로 429 가 났다. 응답 메시지가 `limit 'GetPlaceRequest per day'` 라서 재시도로는 풀리지 않는 **일일 소진**이었다.
- 대응: `enqueuePlace()` 로 GetPlace 를 한 번에 하나씩 300ms 간격으로 보낸다. 429 를 만나면 `pinlog.placeQuotaUntil` 에 **다음 태평양 자정**(Google 할당량 초기화 시각)을 기록하고, 그날은 네트워크 요청 없이 `error` 상태로 둔다. 상세 사진은 Commons 폴백을 계속 시도하고, 현지어 이름 조회도 할당량이 없으면 건너뛴다.
- 화면: 일정 첫 진입의 **빨간 오류 배너와 "정보를 불러오지 못한 장소" 문구를 없앴다**. 정보가 없으면 `장소`/`숙소` 중립 라벨을 쓰고, 할당량 소진 시에만 회색 `hint` 로 안내한다. 편집 시트의 재시도는 유지한다. `ensure()` 에서 2곳 이상이 동시에 실패하면 SDK 오류 형태와 무관하게 일일 소진으로 간주하는 안전장치도 두었다.
- `SearchText` 400: `locationBias` 사각형의 폭이 180°를 넘으면 `Invalid rectangle viewport`(400) 다. 도시 이름으로 처음 지도 위치를 잡을 때 쓰던 전 세계 범위(east 180 / west -180)가 원인이었다. `searchText()` 는 **빈 검색어를 요청하지 않고**, 폭이 180°를 넘는 bias 는 생략한다.
- 한계: 회로 차단은 429 **반복**을 막을 뿐 할당량을 늘리지 않는다. 지속적으로 상세를 보려면 결제 계정을 연결한 표준 키가 필요하고, 새로고침마다 저장 장소를 다시 조회하는 구조를 서버 캐시 등으로 줄이는 검토가 필요하다(미구현, [issues](../issues.md)).

화면 동작은 [지도 장소 카드·검색](../features/map-place-card-and-search.md).
