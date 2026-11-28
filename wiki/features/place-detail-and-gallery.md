---
title: 장소 상세 카드와 사진 갤러리
type: feature
updated: 2026-11-28
sources: [src/PlaceDetail.tsx, src/places.ts, src/styles.css, src/Editor.tsx, src/Explore.tsx, src/Vault.tsx, src/Sheet.tsx]
---

# 장소 상세 카드와 사진 갤러리

트리플의 장소 상세처럼 **사진을 먼저 보여주고**, 이름·카테고리·평점·주소·영업시간·소개·후기와 `보관함 저장 / 일정 추가 / 길찾기` 를 한 카드에 모았다. `src/PlaceDetail.tsx` 하나를 지도 카드·도시 탐색·보관함이 함께 쓴다(중복 컴포넌트 제거).

## 사진
- `PlaceDetail` 은 `place.photos`(최대 6장, 480px URL)를 **가로 스크롤 스냅 갤러리**로 보여준다. 사진이 여러 장이면 옆 사진이 살짝 보여 스와이프할 수 있음을 알린다.
- `loading="lazy" decoding="async"` 로 지연 로딩. 사진 URL 은 `places.ts` 상세 캐시에만 있고 저장하지 않는다.
- 사진마다 제공자(`authorAttributions[0].displayName`)를 캡션으로, 카드 아래에 "사진: Google 지도 사용자 제공" 고지를 넣어 **Google 사진 출처 표시 정책**을 지킨다.
- Google 사진이 없으면(데모 키 포함) `/api/v1/place-image` 로 **Wikimedia Commons** 사진을 찾아 작성자·라이선스와 함께 보여준다 → [음식 종류별 아이콘과 대체 사진](cuisine-icons-and-photos.md).
- 그마저 없으면 **갤러리 영역을 렌더하지 않는다**(2026-11-28). 예전에는 카테고리 아이콘 + 그라디언트(`.pd-fallback`)를 보여줬지만, 기본 이미지·빈 영역을 남기지 않기 위해 제거했다. 이미지가 사라지면 이름·평점·주소가 카드 맨 위에 자연스럽게 붙는다.
- 사진 URL 이 있어도 로딩에 실패하면 `<img onError>` 가 그 사진을 목록에서 빼고, 마지막 한 장까지 실패하면 갤러리가 사라진다. 실패한 URL 은 모듈 스코프 `Set`(`brokenPhotos`)에 기억해 카드를 다시 열어도 재요청하지 않는다.
- Hot Pepper 카드도 같은 원칙이다: 사진이 없거나 실패하면 `hp-photo` 이미지 영역을 렌더하지 않는다(빈 타일 없음).
- "사진 더 보기 / 후기 더 보기"는 Google 지도 탭 링크(`googleMapsLinks`)로 연결한다.

## 정보
- 이름 아래에 확인된 음식 종류를 `pd-cuisine` 으로 표시한다(2026-11-28). `cuisineLabel` 이 없으면 줄을 렌더하지 않는다. 분류 방식은 [음식 종류별 아이콘·한글 라벨·대체 사진](cuisine-icons-and-photos.md).
- 평점·평가 수는 `ratingLabel()` 그대로(출처 Google). **없는 값을 만들지 않는다.**
- 소개(editorialSummary)·후기 요약(Gemini)은 영어로 오므로 `useKoText` 로 한국어만 보여준다 → [가게 설명 한국어화](korean-translation.md).
- 현지 원문 이름은 상세 조회에서 국가별 언어(JP=ja, CN/TW/HK=zh, TH=th, VN=vi)로 한 번 더 받아 `pd-native` 로 함께 보여준다 → [장소명 한국어 표시](../concepts/place-names-ko.md).

## 동작
- 보관함 토글은 상태를 직접 바꾼다(낙관적 저장 경로). 해제하면 컬렉션에서도 함께 뺀다.
- 보관함 저장·일정 추가: 사용자가 입력한 가게 이름이 필수다. Google 이름을 자동으로 채우지 않고, 이름이 비어 있으면 버튼을 비활성화한다. 일정 추가는 일차 select + 버튼. 지도 카드에서는 이미 일정에 있는 항목이면 숨긴다.
- 길찾기: `google.com/maps/dir/?api=1&destination=<이름>&destination_place_id=<ID>` (현재 위치에서 안내).
