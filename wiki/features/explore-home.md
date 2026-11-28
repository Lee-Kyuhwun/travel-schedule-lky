---
title: 여행 탐색 홈과 도시 상세
type: feature
updated: 2026-11-27
sources: [src/Explore.tsx, src/cities.ts, src/App.tsx, src/places.ts, src/googleUsage.ts, src/lib/requestCache.ts, src/photos.ts, src/app/api/v1/city-image/route.ts, src/styles.css]
---

# 여행 탐색 홈과 도시 상세

내 여행 관리 화면과 **별도로** 여행지를 탐색하는 홈을 만들었다. `#/explore`, 도시 상세는 `#/city/<id>`.

## 홈 (`ExploreHome`)
- 히어로 + 검색: 도시·나라·태그·소개 문구로 카탈로그를 즉시 필터한다(네트워크 호출 없음). 검색 결과의 첫 도시를 제출하면 바로 연다.
- 섹션: 인기 여행 도시 / **지금 N월, 여행하기 좋은 곳**(현재 달이 `bestMonths` 에 있는 도시) / 계절별 추천(봄·여름·가을·겨울 칩) / **인기 관광 명소·맛집** / 최근 검색한 여행지 / 나의 여행·보관한 장소.
- 카드·히어로 이미지는 **Wikipedia 문서 대표 이미지**(한국어 문서)를 Commons 메타데이터와 함께 쓴다. 국기·로고·SVG 처럼 부적합하면 좌표 주변 Commons 사진으로 대체하고, 그래도 없으면 기존 `Cover` SVG 로 폴백한다. 사진 위에 작성자(파일 페이지 링크)를 표기한다 → `src/app/api/v1/city-image/route.ts`, `useCityPhoto`.
- "인기 관광 명소·맛집" 은 선택한 도시의 실제 Google Places 인기순 결과를 관광지·맛집 2줄로 보여준다(`searchPopular`, 카테고리당 1회). **진입 시 자동 호출하지 않고**, `인기 장소 불러오기` 버튼을 누르면 명소→맛집을 순차 조회한다. 60초 캐시가 있으면 0회. 각 카드에서 보관함 저장·일정 추가가 되고, "도시 전체 보기"로 `CityPage` 에 들어간다.
- 홈과 도시 상세의 저장/일정 추가는 `toggleSave`·`addPlace` 로 공유해 중복 로직을 없앴다.

## 도시 카탈로그 (`src/cities.ts`)
- 16개 도시의 좌표·소개·여행 적기(월)·태그. **평점·리뷰 같은 평가 데이터는 넣지 않는다**(임의 생성 금지).
- `goodNow(month)`, `inSeason(season)`, `cityView(city)`(반경 4km) 같은 순수 함수만 제공한다.

## 도시 상세 (`CityPage`)
- 진입 시 `recordRecentCity()` 로 최근 목록에 남기고(LocalStorage, 도시 id 만) 관광지를 자동 조회한다.
- 카테고리 칩: 관광·맛집·카페·쇼핑·빵집·술집·숙소 → `searchNearby`(인기순+거리순 병합, 음식은 평점 정렬).
- 검색창: `searchText` 로 도시 안에서 이름·주소 검색.
- 결과 카드: 이름(한국어)·원문·카테고리·주소·평점·평가 수(모두 Google 값). `보관함에 저장`, `일정에 추가`(여행 → 일차 선택), 카드 클릭 시 `PlaceDetail` 상세.
- 로딩·빈 결과·오류(다시 시도)·API 키 없음 상황을 각각 처리한다.

## 비용·캐싱
- 카테고리 한 번 = Places 주변 검색 2회(인기순·거리순). 탭을 바꿀 때만 호출하고, 지도 이동으로는 호출하지 않는다. 같은 카테고리·영역은 `searchNearby` 의 60초 병합 캐시로 재호출하지 않는다.
- 홈 인기 장소는 `searchPopular` 로 **카테고리당 1회**만 호출하고, `sharedRequest` 60초 런타임 캐시로 재사용한다. 페이지 진입만으로는 Nearby 호출이 0회다.
- 검색은 최소 2자, 동일 검색어·영역 동시 요청 병합, 60초 캐시, 20결과 제한. 결과는 `remember()` 로 세션 캐시에 넣어 상세 카드가 다시 조회하지 않는다.
- 전체 한도·90% 비필수 중지·원자 카운터는 [Google API 사용량 보호](../concepts/google-api-usage-guard.md).
- 도시 사진은 브라우저 캐시 + 라우트 7일 캐시, 같은 도시는 진행 중 요청을 공유하고 **동시 2개**로 제한한다(429 방지).

## 검증 (2026-11-27)
- `npx tsc --noEmit`, `npm test` 33/33, `npm run build` 통과(`/api/v1/city-image` 생성).
- `#/explore` 진입 후 브라우저 네트워크에 Google Maps/Places 요청이 없음을 확인(도시 사진은 Wikimedia). 인기 장소 버튼은 실제 Google 호출을 만들지 않도록 누르지 않았다.
- 도시 사진 수동 확인: 오사카(오사카성, CC BY 2.5), 홍콩(국기 이미지 제외→주변 사진, CC BY 2.0), 다낭(한강 다리, CC BY 2.0), 서울(광화문, CC BY-SA 4.0). 연속 호출 시 Wikimedia 429 가 날 수 있어 동시성 제한을 둠.
- 브라우저에서 로그인 후 화면 렌더는 확인하지 않음.

## 나라 추가 (2026-11-28)
- 카탈로그에 `나라` 를 추가했다(여행 홈 오사카·교토·나라 기준). 위키백과 `나라` 는 동음이의 문서라 `City.wiki = '나라시'` 로 사진을 찾는다. `CityCover` 도 `city.wiki ?? city.name` 을 쓴다. 인기 여행 도시(앞 8개)에 나라가 들어가며 바르셀로나가 밀려났다. → [여행 홈](trip-home.md)
