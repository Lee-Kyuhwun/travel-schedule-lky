---
title: 추천 장소 데이터 소스와 UI 레퍼런스
type: concept
updated: 2026-11-28
sources: [src/curation.ts, src/lib/curatedPlace.ts, supabase/migrations/20261128120000_curated_place_ids.sql, wiki/concepts/google-places-policy.md, wiki/concepts/map-api-alternatives.md]
---

# 추천 장소 데이터 소스와 UI 레퍼런스

[여행 홈](../features/trip-home.md)을 만들 때 조사한 결과다(2026-11-28). 웹 자료는 조사용 하위 에이전트가 읽었다. 링크는 근거로 남기며, 원문을 옮기지 않았다.

## UI 레퍼런스 (트리플)
- **확인된 사실 (조사 에이전트 보고)**:
  - 트리플 앱은 2026-11-03 서비스를 종료하고 NOL 로 통합됐다([App Store](https://apps.apple.com/kr/app/id1225499481), [byline](https://byline.network/2026/09/08_298172/)).
  - triple.guide 는 nol.yanolja.com 으로 302 리다이렉트된다.
  - 따라서 아래 화면 구조는 과거 리뷰와 분석 글에 근거한 것이다. 현재 앱 화면으로는 확인하지 못했다.
- 하단 내비는 여행홈 / 일정 / 여행도구 / 저장 4칸이고, 도시를 고르면 도시 전용 내비가 생긴다([journey-to-inspiration](https://journey-to-inspiration.tistory.com/49), [iamsangji](https://iamsangji.tistory.com/entry/UX-STUDY7-TRAVEL-TECH)).
- 2025-04 메인 홈 개편 내용([야놀자 보도자료](https://www.yanoljagroup.com/ko/press_release/view?id=1468)):
  - 국내 홈과 해외 홈을 하나로 합쳤다.
  - AI 숏폼 '스토리'를 넣었다.
  - 테마·무드 탐색과 실시간 인기 도시를 보여준다.
  - 도시별로 '이 도시를 계획 중인 사용자 수'를 표시한다.
- 리뷰에서 나온 비판:
  - 가이드와 홈의 내용이 중복된다.
  - 탭을 누르면 새 페이지가 열린다.
  - 장소 선택 화면에 지도와 거리 표시가 없다.
  - 첫 화면이 과밀하다.
- **반영한 것**:
  - 여행별 히어로와 D-Day.
  - 한 화면 안에서 바뀌는 카테고리 칩(새 페이지로 이동하지 않음).
  - 카드에서 바로 일정 추가.
  - `지도에서 보기` 로 지도와 거리 정보 연결.
  - 빈 섹션 숨김(과밀 완화).
  - 하단 내비 5칸(사용자 요구: 탐색 추가).
- **반영하지 않은 것**: 실시간 '계획 중인 사용자 수'와 AI 숏폼. 우리에게는 데이터가 없다.
- 섹션 순서는 출처에서 확인하지 못했다(미확인). 맛집 목록·카드·상세 구조는 아래 1차 자료로 확인했다.

## 트리플 맛집 목록·카드 1차 자료 (2026-11-28 추가 조사)
- 근거:
  - 공식 글 「트리플이 소개하는 트리플 사용법」(본문 2023.01, [Wayback 2025-04](https://web.archive.org/web/20250408174824/https://triple.guide/articles/8e26647d-9e7b-4346-8517-4945ced97bb8))의 앱 목업 이미지. [맛집 리스트](https://media.triple.guide/triple-cms/c_limit,f_jpg,h_1024,w_1024/26d13d96-c6ba-4b60-b25b-b6755dbfe345.jpeg)와 [지도 카드](https://media.triple.guide/triple-cms/c_limit,f_jpg,h_1024,w_1024/246f9beb-5cba-4e3f-8033-540003156eb2.jpeg) 두 장은 직접 열어 확인했다.
  - 웹 맛집 상세 [Wayback 2025-07](https://web.archive.org/web/20250717180155/https://triple.guide/restaurants/037af36e-453e-48bd-ad70-85d667ee14a1).
- **맛집 리스트 행**:
  - 텍스트는 왼쪽, 둥근 정사각 썸네일은 오른쪽이다. 저장(하트)은 썸네일 우상단에 겹쳐 있다.
  - 텍스트 순서는 굵은 이름 → 회색 설명 1~2줄(없으면 생략) → `552m | 카페/디저트`(거리는 파란색)다.
  - **목록 행에는 별점·리뷰 수·가격이 없다.**
- **필터 칩**: `주변 1km ▾`, `추천순 ▾`, `영업중`(켜지면 파란 배경), `예약가능`. 헤더는 `오사카 맛집 ▾`(도시 드롭다운) + 검색 + 지도 아이콘이다.
- **지도 하단 카드**: 왼쪽 썸네일(저장 하트 겹침), 이름, 두 줄 설명, `음식점 · 난바`, 별 5개 아이콘 + `(112) · 저장 13,626`. 가로로 넘기는 캐러셀로 추정된다.
- **상세 순서**:
  1. 이름(한글 + 원어), 리뷰 수, 저장 수, 지역
  2. 사진(출처 표기)
  3. 저장·일정추가·리뷰쓰기·공유
  4. 한 줄 소개
  5. 대표메뉴(현지 통화 가격)
  6. 기본정보(주소·전화·가는 방법·Google 지도)
  7. 길찾기
  8. 이용 시간
  9. 이용 팁
  10. 리뷰
  11. 소셜 리뷰(네이버 블로그 링크)
- **평점 출처**: 트리플 자체 사용자 리뷰다(JSON-LD `aggregateRating` 4.7/171 = 화면 리뷰 수). Google 평점을 쓴 흔적은 없다. 우리는 자체 리뷰가 없으므로 Google 평점을 쓰고 출처를 표기한다.
- **반영한 것**: 행 배치(텍스트 왼쪽·썸네일 오른쪽·저장 겹침), 텍스트 순서(이름 → 설명 → 분류·지역).
- **다르게 한 것**:
  - 평점 줄을 목록 행에 둔다(사용자 요구). 거리 대신 지역을 쓴다(사용자 위치를 묻지 않음).
  - 필터 칩(영업중·정렬)은 아직 만들지 않았다.
- 미확인: 2024~2026 최신 앱 행에 별점이 추가됐는지, 정렬 옵션 전체, 음식 종류 칩이 있었는지.

## 데이터 소스 판정
| 소스 | 무료 한도 | 저장 가능 범위 | 평점·인기 | 이번 판단 |
|---|---|---|---|---|
| Google Places (New) | Essentials 월 1만 / Pro 5천 / Enterprise 1천 ([가격](https://developers.google.com/maps/billing-and-pricing/pricing)). Demo Key 는 GetPlace 하루 100회 | place_id 무기한, 좌표 30일. 이름·평점·리뷰 저장 금지([정책](https://developers.google.com/maps/documentation/places/web-service/policies)) | rating·userRatingCount(Enterprise) | **사용**. 카드를 누를 때만 연결한다. Supabase 에는 place_id 만 저장 |
| Hot Pepper Gourmet | 1회 최대 100건 | 24시간 이내 갱신, 제3자 DB 복제 금지([약관](https://cdn.p.recruit.co.jp/terms/rws-t-1001/index.html)) | 평점 없음 | 기존 지도 실시간 탭만 사용. 여행 홈 캐시에는 넣지 않음 |
| OSM / Overpass, Geoapify | Nominatim 초당 1건, Geoapify 하루 3,000 크레딧 | ODbL, 출처 표기 필수 | 없음 | 추천 근거로 쓸 정보가 없어 미사용([map-api-alternatives](map-api-alternatives.md)) |
| 타베로그 | 공개 API 없음(확인 범위) | 복제·재게시 금지([규약](https://tabelog.com/help/rules/)) | 점수 표시 금지 | 링크만 제공(기존 정책) |
| JNTO·지역 관광 공식 사이트 | – | JNTO 텍스트·이미지 무단 사용 금지, 링크 권장([JNTO](https://www.jnto.go.jp/en/site-info/site-policy.html)). osaka-info.jp·kyoto.travel·visitnara.jp 약관은 미확인 | – | 문구는 쓰지 않고 **공식 링크만** 가이드에 넣음 |
| 지자체 오픈데이터 | 무료 | 보통 CC BY | 없음 | 오사카부 카탈로그만 확인. 교토·나라는 미확인이라 보류 |
| Instagram / TikTok / YouTube / 네이버 블로그 | Instagram 해시태그 7일 30개, TikTok Research API 는 비영리 연구 전용, 네이버 블로그 검색은 `total` 만 제공 | – | 장소 단위 언급량을 합법적으로 얻을 방법 없음 | **'SNS 인기' 표시 안 함** |
| Wikimedia Commons / 위키백과 | 무료 | 파일별 라이선스, 저작자 표기 | – | 사진 출처로 사용(작성자·라이선스 표기) |

## 채택한 구조: 편집 큐레이션 + 실시간 연결
1. **편집 데이터는 저장소의 정적 TS** (`src/curation.ts`):
   - 직접 쓴 소개라 약관 문제가 없다.
   - 진입 비용이 0이고(DB·API 호출 없음) 코드 리뷰로 버전을 관리할 수 있다.
   - Supabase 에 같은 내용을 두면 마이그레이션과 시드를 따로 관리해야 하므로 두지 않았다.
2. **Supabase 에는 출처가 허용하는 것만 저장한다**:
   - `curated_place_ids`(key → Google place_id, 무기한 허용)와 기존 `google_place_coords`(좌표 30일)만 쓴다.
   - '접속마다 재수집하지 않기'는 이 place_id 캐시로 만족한다. 한 번 연결한 장소는 모든 사용자가 Text Search 없이 일정에 넣는다.
3. **평점·사진**:
   - 평점은 Google 실시간 값만 쓰고 출처를 표기한다.
   - 사진은 위키백과 대표 이미지만 쓰고 출처를 표기한다. 확인되지 않은 사진은 숨긴다.
4. **'인기'라는 말은 Google 평점·평가 수 기준 목록에만 쓴다.** 편집 추천은 'PINLOG 추천'으로 구분한다.

## 한계와 갱신 주기
- 큐레이션은 사람이 갱신한다. 분기마다 출처 URL 응답을 다시 확인하는 것을 권장한다. 링크 검사는 일회성 스크립트로 했고 CI 에는 넣지 않았다.
- Google 현행 서비스 약관 원문(Places 섹션)과 지역 관광 사이트 약관은 직접 확인하지 못했다(미확인).
- '한국인 여행객 추천', '현지인 추천' 섹션은 근거 데이터가 없어 만들지 않았다.

## 일본 현지 맛집 API 재조사 (2026-11-28, 맛집 목록 조합)
조사 에이전트 보고 기준이며, 링크는 근거로 남긴다.
| API | 상태·조건 | 평점 | 판단 |
|---|---|---|---|
| Hot Pepper Gourmet | 운영 중. 이메일 인증으로 키를 무료 발급([등록](https://webservice.recruit.co.jp/register)). 쿼터 수치는 비공개. 캐시는 24시간 이내 갱신, DB 복제 금지. 모든 화면에 크레딧, 사진에는 `画像提供：ホットペッパー グルメ` ([가이드라인](https://webservice.recruit.co.jp/doc/hotpepper/guideline.html)) | 없음 | **채택** — 사진·장르·예산·소개 보강용 |
| Yahoo! JAPAN YOLP 로컬서치 | 하루 5만 건. 캐시·저장 원칙적 금지, 수익 서비스 제외. 2026-11-16 생성 AI 관련 조항 추가([이용방법](https://developer.yahoo.co.jp/webapi/map/)) | 평점 없음(ReviewCount 만, rating 은 정렬 조건뿐) | 제외 — 캐시 금지에 비해 얻는 것이 적음 |
| ぐるなび API | 무료 제공 종료·신규 등록 중단(공식 FAQ 검색 요약, 원문 403) | – | 사용 불가 |
| Foursquare Places | Pro 1만 건 무료. 평점·사진·평가 수는 Premium(1천 건당 $18.75, 무료 구간 없음)([요금](https://foursquare.com/pricing/)) | 유료 | 제외 |
| 楽天·食べログ·Retty | 공개 맛집 API 를 찾지 못함(미검증) | – | 제외 |

- 결론: Google(평점·place_id·일정 추가) + Hot Pepper(현지 정보) 조합. 평점이 있는 무료·합법 일본 현지 API 는 찾지 못했다.
- 트리플 맛집 카드의 실제 배치(썸네일 위치·필드)는 1차 자료로 확인하지 못했다(앱 종료). 행 UI 는 요구 목록과 일반적인 여행앱 목록 패턴을 따랐다.
