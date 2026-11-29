---
title: 장소명 한국어 표시
type: concept
updated: 2026-11-28
sources: [src/placeName.tsx, src/translate.ts, src/places.ts, src/copy.ts, src/PlaceDetail.tsx, src/app/api/v1/translate/route.ts]
---

# 장소명 한국어 표시

해외 장소 이름을 **한국어로 우선 표시하고 현지 원문을 함께** 보여준다. (예: `麺や 醤すけ心斎橋店` → 서버 번역으로 `멘야 쇼스케 신사이바시점`)

## 순서
1. **Google 한국어 응답**(`language: 'ko'`)에 한국어 공식 명칭이 있으면 그대로 쓴다.
2. 한국어가 없으면 `/api/v1/translate` 로 음역·번역한다. 한자·가나·로마자 이름만 대상이고, 이미 한글이면 요청하지 않는다(`needsKorean`).
3. 번역이 실패하거나 한글이 없는 결과면 **원래 이름을 그대로** 보여준다(빈 이름 금지).
4. 현지 원문은 상세 조회에서 국가별 언어(JP=ja, CN/TW/HK=zh, TH=th, VN=vi)로 한 번 더 받아 `pd-native` 로 함께 표시한다 → [장소 상세](features/place-detail-and-gallery.md).

## 캐시·비용
- `translate.ts` 의 문장 캐시·진행 중 공유·동시 2개 대기열을 그대로 재사용한다(장소명 전용 큐를 새로 만들지 않음).
- 번역 결과는 **모듈 메모리에만** 둔다. Google 장소 텍스트를 localStorage/DB 에 저장하지 않는 원칙([Google 장소 데이터 규칙](google-places-policy.md))을 지키기 위해서다. 새로고침하면 다시 번역한다.
- 서버 라우트는 1200자 제한·성공 시 `Cache-Control: private, max-age=3600`.

## 적용 범위
지도 카드·탐색 결과·보관함 목록·도시 탐색 카드·일정 목록(`useKoName`). 사용자가 붙인 **별칭이 있으면 별칭이 항상 우선**이다.

## 이름 복사 (2026-11-28)
- 상세 머리의 제목과 현지 원문은 각각 복사 버튼을 가진다. 제목은 화면과 같은 `alias ?? 한국어 이름`, 원문은 상세 캐시의 `nativeName` 이며, 둘이 같거나 원문이 없으면 버튼을 중복하지 않는다.
- 복사는 표시 중인 문자열만 클립보드에 넣고 번역·Google API 를 새로 호출하지 않는다. 상세 캐시가 없어 원문이 비어 있어도 저장된 제목은 복사된다 → [장소 상세](../features/place-detail-and-gallery.md).

## 함정
- gtx 는 비공식 엔드포인트라 막힐 수 있다 → 실패 시 원문 표시로 자연스럽게 후퇴한다([issues](../issues.md)).
- 로마자 이름을 번역하면 어색한 음역이 나올 수 있다. 공식 한국어 명칭이 있는 유명 장소는 1순위(Google 한국어 응답)에서 해결된다.
