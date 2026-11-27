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

화면 동작은 [지도 장소 카드·검색](../features/map-place-card-and-search.md).
