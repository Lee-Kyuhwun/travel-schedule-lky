---
title: 장소명 한국어 표시
type: concept
updated: 2026-11-29
sources: [src/placeName.tsx, src/translate.ts, src/jaKo.ts, src/jaKo.test.ts, src/places.ts, src/copy.ts, src/PlaceDetail.tsx, src/TripHome.tsx, src/TripDiscovery.tsx, src/app/api/v1/translate/route.ts, supabase/migrations/20261129130000_translation_cache.sql]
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
- **OSM/정적 장소명만** `/api/v1/translate`의 `persist:true`로 Supabase `translation_cache`에 SHA-256 원문 해시·번역문을 저장한다(ODbL 1.0, 재사용 허용). `SpotRow`·`SpotCard`·`DiscoveryCard`·`SpotEvidence`가 이 경로다. 원문이 바뀌면 해시가 달라져 다시 번역한다.
- **Google/Hot Pepper 원문은 DB에 저장하지 않는다.** `useKoName` 기본값과 `useKoText`는 `persist:false`로 클라이언트 메모리 캐시만 쓴다. Google 장소 데이터의 영구 저장 제한([Google 장소 데이터 규칙](google-places-policy.md))과 Hot Pepper의 DB 복제 금지 조건을 지키기 위해서다. 새로고침하면 다시 번역한다.
- 라우트는 `persist:false`에서 Supabase를 읽거나 쓰지 않는다. 정책 확인: 고유 문장 `persist:false` 전후 DB 행 17→17, `persist:true` 첫 요청 `miss`·두 번째 `hit`로 17→18.
- 서버 라우트는 1200자 제한·성공 시 `Cache-Control: private, max-age=86400`.

## 적용 범위
지도 카드·탐색 결과·보관함 목록·도시 탐색 카드·일정 목록(`useKoName`). 사용자가 붙인 **별칭이 있으면 별칭이 항상 우선**이다.

## 이름 복사 (2026-11-28)
- 상세 머리의 제목과 현지 원문은 각각 복사 버튼을 가진다. 제목은 화면과 같은 `alias ?? 한국어 이름`, 원문은 상세 캐시의 `nativeName` 이며, 둘이 같거나 원문이 없으면 버튼을 중복하지 않는다.
- 복사는 표시 중인 문자열만 클립보드에 넣고 번역·Google API 를 새로 호출하지 않는다. 상세 캐시가 없어 원문이 비어 있어도 저장된 제목은 복사된다 → [장소 상세](../features/place-detail-and-gallery.md).
- 2026-11-29 실제 Hot Pepper 상세에서 `こなれ 難波店` 복사 버튼을 눌러 클립보드 값이 원문과 같은 것을 확인했다. 목록 행도 원문이 있으면 `일본어 복사`를 붙인다.

## 2026-11-29 OSM 이름 일괄 표시

- 오사카 `PINLOG 추천 맛집` 후보 238곳 중 223곳의 DB `name_ko`가 일본어였다. 정적 60곳만 한국어였기 때문에 수집 후보를 그대로 노출하면 일본어 이름이 보였다.
- `useKoName`을 목록 카드·행·발견 카드·상세에 연결하고 OSM 이름만 `persist:true`로 번역했다. 브라우저 첫 페이지 20개에서 일본어 이름 0, 복사 버튼 20개를 확인했다.
- 238곳 전체를 한 번에 번역하지 않는다. `Section`은 20개씩 더 보기 때문에 화면에 마운트되는 20개만 요청한다. 남은 페이지의 한국어 완료율은 **미측정**이다.

## 함정
- gtx 는 비공식 엔드포인트라 막힐 수 있다 → 실패 시 원문 표시로 자연스럽게 후퇴한다([issues](../issues.md)).
- 로마자 이름을 번역하면 어색한 음역이 나올 수 있다. 공식 한국어 명칭이 있는 유명 장소는 1순위(Google 한국어 응답)에서 해결된다.
