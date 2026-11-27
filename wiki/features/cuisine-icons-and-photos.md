---
title: 음식 종류별 아이콘과 대체 사진
type: feature
updated: 2026-11-27
sources: [src/logic.ts, src/places.ts, src/Cover.tsx, src/MapView.tsx, src/PlaceDetail.tsx, src/photos.ts, src/app/api/v1/place-image/route.ts]
---

# 음식 종류별 아이콘과 대체 사진

## 음식 종류별 아이콘

- Google Places 는 `ramen_restaurant`, `sushi_restaurant`, `korean_restaurant`, `barbecue_restaurant` 같은 **세부 타입**을 준다. `logic.ts` 의 `cuisineOf(types)` 가 이를 12가지 `Cuisine` 으로 줄인다.
- `places.ts` 의 `toInfo()` 가 `PlaceInfo.cuisine` 을 채우고, `Cover.tsx` 의 `iconOf(p)` 가 음식 아이콘을 고른다. 음식 종류가 없으면 기존 `CAT_ICON` 을 쓴다.
- 분류: `ramen`(라멘·국수), `sushi`(초밥), `rice`(한·중·일·동남아·인도), `burger`, `pizza`(이탈리아), `fish`(해산물), `bbq`(고기구이), `dessert`(디저트), `coffee`(카페), `beer`(술집·이자카야), `bread`(빵집), `other`(그 외 음식점).
- 적용 위치: 지도 검색 핀(`MapView.rpinHtml`), 목록 타일(`Editor`, `Sheet`, `Vault`, `Explore`, `PlaceDetail`), 상세 폴백 일러스트. 카테고리 칩은 대분류라 기존 `CAT_ICON` 을 유지한다.
- 한계: Google 이 `restaurant` 만 주고 세부 타입이 없으면 `other`(포크·나이프)로 표시된다.

## 사진: Google 다음 Wikimedia Commons

- Google Places 사진은 결제가 연결된 표준 키에서만 온다. Maps Demo Key 는 사진·후기를 응답에서 제외한다 → [Google 장소 데이터 규칙](../concepts/google-places-policy.md).
- `PlaceDetail` 은 Google 사진이 없으면 `useCommonsPhotos()` 로 `/api/v1/place-image` 를 호출한다. Google 상세가 실패한 경우에도 좌표로 시도한다.
- 라우트는 Commons `geosearch`(반경 250m, 파일 20개)로 후보를 받고, **파일 제목에 장소 이름(한국어) 또는 현지 원문 이름 토큰이 들어간 사진만** 최대 3장 채택한다. 주변의 무관한 풍경 사진을 매장 사진으로 오해하지 않게 하기 위해서다.
- 출처 표기: 사진마다 작성자 이름을 파일 설명 페이지 링크로 걸고, 카드 아래에 `사진: Wikimedia Commons · <라이선스>` 를 표시한다. 응답은 1일 캐시한다.
- 매칭되는 사진이 없으면 음식 종류 아이콘 + 카테고리 그라디언트 일러스트를 보여주고 `Google 지도에서 사진 보기` 링크를 둔다. **없는 사진을 만들어 보여주지 않는다.**
- 2026-11-27 확인: 카니도라쿠 도톤보리 본점(34.6685, 135.5012)은 사진 1장(CC BY 3.0), 존재하지 않는 상호는 0장.
