---
title: 추천 장소 데이터 소스와 UI 레퍼런스
type: concept
updated: 2026-11-29
sources: [src/TripDiscovery.tsx, src/discoveryEvidence.ts, src/discoveryPlaceIds.ts, src/discoveryPhotos.ts, src/trend.ts, src/curation.ts, src/lib/curatedPlace.ts, supabase/migrations/20261128120000_curated_place_ids.sql, supabase/migrations/20261129120000_discovery_pipeline.sql, scripts/collect-discovery.mjs, scripts/curate-discovery.mjs, scripts/curateVerify.mjs, data/curation/verified-media-2026-11.json, data/curation/verified-award-2026-11.json, wiki/concepts/google-places-policy.md, wiki/concepts/map-api-alternatives.md, wiki/concepts/recommendation-pipeline.md, wiki/sources/verification-notes-2026-11.md]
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
| Instagram / TikTok / YouTube / 네이버 블로그 | Instagram 해시태그 7일 30개, TikTok Research API 는 비영리 연구 전용, 네이버 블로그 검색은 `total` 만 제공 | – | 장소 단위 언급량을 합법적으로 얻을 방법 없음 | **'SNS 인기' 표시 안 함** — 2026-11-29부터 공식 YouTube RSS의 최근 소개만 별도 피드로 사용 |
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

## 추가로 확인한 트리플 화면 (공식 사용법 글 목업, 2026-11-28 직접 확인)
- **여행지 홈**: 강조색 배경의 머리. `X` · 검색 · 지도 · 메뉴 아이콘, `오사카 여행`, 큰 질문형 제목, `+ 일정 등록` 알약 버튼, `가이드 · 항공 · 숙소 · 관광 · 맛집` 탭 줄. 아래에는 `오사카, 이런 곳은 어떠세요?` + 원형 썸네일 기사 목록(오른쪽 `>`).
- **앱 홈**: 상단 아이콘 바로가기(항공권·숙소·투어티켓·배낭톡·AI 일정추천), `30일 뒤 여행이 시작되네요!` + `이런 곳에 관심 있을 것 같아요` 큰 사진 카드 가로 스크롤.
- **장소 상세 기본정보**: 지도 → 회색 상자(주소·전화·홈페이지 라벨/값) → `[현지에서 길묻기]` `[길찾기(파랑)]` → `이용가능시간, 휴무일 ⌄` / `오늘 07:00 - 17:00`.
- **준비물 체크리스트**: 여행 이름·기간 위에 큰 제목, 접히는 카테고리(`필수 준비물 ⌃`), 원형 체크 + 항목명 + 회색 보조 설명, 점선 원 `아이템 추가`, `카테고리 추가` 알약 버튼.
- **오프라인 가이드**: 원형 사진 + 지역명 + 용량 + 다운로드 원형 버튼 목록.
- **이식한 것**: 상세 기본정보 상자와 길묻기·길찾기, 이용 시간, 액션 줄(위 장소 상세), 목록 머리 도시 드롭다운, n일 뒤 안내.
- **보류**:
  - 체크리스트 카테고리 접기·보조 설명: `checklist` 데이터에 카테고리 필드가 없어 스키마 변경이 필요하다.
  - 지도 하단 카드 캐러셀: 다른 작업이 `Editor.tsx` 를 수정 중이었다.
  - 앱 홈 아이콘 바로가기: 대상 기능이 없다(항공권·투어 예약 등).
  - 오프라인 가이드: 기능 범위 밖.
- 트리플 로고·사진·문구는 쓰지 않았다(배치와 정보 구조만 참고).


## 도시별 발견 홈 재조사 (2026-11-28)

### 관찰한 화면과 선택

| 자료 | 관찰과 적용 |
|---|---|
| [트리플 공식 목업](https://media.triple.guide/triple-cms/c_limit%2Cf_auto%2Ch_1024%2Cw_1024/3198cbd3-ef85-4649-a6a7-d71e39229ff4.jpeg), [여행 UX 여정 캡처](https://journey-to-inspiration.tistory.com/49), [트리플 화면 분석](https://iamsangji.tistory.com/entry/UX-STUDY7-TRAVEL-TECH), [트리플 리뷰](https://nowgnoheel.tistory.com/151) | 선택된 도시 제목, 상단 검색과 일정 진입, 본문 카테고리, 가이드·카페·식당, 반복 방문용 하단 메뉴가 확인된다. 세부 가이드에는 방문 팁이 있다. 짧은 메타 정보와 제목 대비, 행 끝 쪽 정사각형 썸네일, 가로 탐색의 일부 카드 노출을 참고했다. 캡처의 실제 CSS 높이·여백은 미확인이다. |
| [트리플 공식 사이트](https://triple.guide/), [App Store](https://apps.apple.com/kr/app/id1225499481), [2025 메인 홈 개편 발표](https://www.yanoljagroup.com/ko/press_release/view?id=1468), [앱 사용 영상](https://www.youtube.com/watch?v=vkw9ClijpBE) | 공식 사이트의 NOL 이동과 앱 종료를 확인했다. 개편 발표의 전역 홈 영감 피드·숏폼은 도시 홈 배치의 근거에서 분리했다. 사용 영상은 앱 소개와 일정 챕터를 확인했으며 실제 재생은 미확인이다. |
| [TripNaru 오사카](https://tripnaru.com/ko/scenes?city=OSA), [Eatsploration 목업](https://www.amandaliew.design/work/eatsploration), [Time Out Osaka](https://www.timeout.com/osaka/restaurants/must-go-restaurants-osaka-city), [Osaka Metro NiNE 코스](https://metronine.osaka/en/metro-course/info-course/) | TripNaru 검색 인덱스에서 도시 범위의 영상, 게시 날짜·집계 확인일·원본 재생을 확인했다. 직링크의 시각 렌더는 미확인이다. Eatsploration의 도시 검색과 가로형 이야기 카드, Time Out의 제목·작성자·추천 사유, Metro의 인접 코스를 참고했다. |
| [Pinterest 도톤보리 음식 지도](https://www.pinterest.com/pin/next-adventure--259942209729660160/), [Behance FoodCation](https://www.behance.net/gallery/80448873/FoodCation-APP-UX-Case-Study), [교토시 Instagram 소개](https://plus.kyoto.travel/entry/recommendInstagram) | Pinterest의 동네 묶음과 교토 공식 안내의 세로 이미지·게시 날짜 패턴을 참고했다. Behance는 검색 요약만 확인했고 원본 접속은 403이었다. |

기존 PINLOG의 대표 음식과 맛집 목록은 비슷한 크기의 카드와 목록이 연속했고 첫 화면에서 도시 검색이나 일정 주변 탐색으로 이어지지 않았다. 새 디자인은 2.2:1 모바일 도시 사진, 16:9 데스크톱 사진, 4:5 방문 영상 카드, 정사각형 보조 썸네일과 글 중심 신규 오픈 블록을 혼합했다. 제목과 메뉴·가격·지역의 위계를 글꼴과 여백으로 표현했다. PINLOG의 색상·아이콘·별도 사진을 사용했다. [브라우저 전후 보기](../artifacts/trip-discovery/README.md).

### 추천 근거와 성능·비용

- 발행 데이터는 직접 쓴 소개, 좌표, 실제 Google Place ID, 출처와 확인일을 분리한다. 기사·관광청·매장 메뉴·원본 영상·타베로그 선정 발표에서 확인한 사실을 기록한다. Google 리뷰 수와 SNS 반응은 합산하지 않는다. [Google Places 저장·표기 규칙](https://developers.google.com/maps/documentation/places/web-service/policies).
- 신규 오픈은 180일과 날짜 근거를 요구한다. 최근 소개는 120일 안에 서로 다른 매체·방문 채널 2곳을 요구한다. 공식 매장의 공지나 기사 전재는 독립 발행처로 세지 않는다. 내부 정렬은 날짜 감쇠 최대 40, 발행처 최대 21, 확인 최신성 최대 15를 사용한다. 도시·음식 일치는 통과 조건이다. 그 세션에 평가 30건 이상과 평점 3.2 미만이 모두 있는 후보는 신상·최근 소개에서 제외한다. 평점을 새로 요청하지 않는다.
- 일반 맛집 인기 결과는 기존 Google·Hot Pepper 추천순 경로에 남았다. SNS 방문 영상은 해당 장소의 원본 방문 기록과 게시일을 요구한다. 인기도를 확인한 경우에도 플랫폼·통계 필드·원본 URL·조회 확인일이 있는 공개 값만 다루고 비교는 같은 플랫폼·필드 안으로 제한한다. 이번에 확보한 수치는 집계 시점이 불명확해 발행하지 않았다. 한국어 기사 소개는 한국인 방문 비율이나 인기를 나타내지 않는다. 타베로그 공개 선정은 연도와 부문을 붙이고 보다 최근의 점수는 원본에서 확인하도록 연결한다.
- Instagram oEmbed는 공개 콘텐츠 표시용이다. TikTok Display API는 계정 권한이 필요하고 Research API는 연구 자격을 요구한다. 네이버 블로그 검색 API는 제목·링크·게시일을 반환하며 반응 수는 제공하지 않는다. 일부 원본은 접근이 제한되어 이번 버전은 외부 링크를 채택했다. YouTube는 공식 API에서 게시일과 공개 통계를 제공하지만, API 저장 통계는 30일 내 갱신 조건이 있고 별도 출처와 섞어 계산하는 지표에는 제약이 있다. [Instagram oEmbed](https://developers.facebook.com/docs/graph-api/reference/instagram-oembed/) · [TikTok Display API](https://developers.tiktok.com/docs/en/display-api-get-started) · [TikTok 임베드](https://developers.tiktok.com/docs/en/embed-player) · [네이버 블로그 검색 API](https://developers.naver.com/docs/serviceapi/search/blog/blog.md) · [YouTube 통계](https://developers.google.com/youtube/data/reference/rest/v3/videos) · [YouTube 개발자 정책](https://developers.google.com/youtube/terms/developer-policies).
- 지도 연결을 위해 출시 전에 ID 전용 Text Search와 Maps Resolution을 사용했다. Google 공개 요금표 기준 두 경로는 ID 전용 무료 SKU다. 동일 푸드홀의 개별 판매점 2곳과 더 큰 공원의 하위 숲 1곳은 정확한 개별 ID를 구분할 수 없어 후보에서 제외했다. 폐점한 교토 오와리야와 이치란 본관도 현재 추천에서 제외하고 이치란 별관을 확인했다. DB 스키마 변경 없이 기존 저장 모델을 사용한다. [Google 기본 요금표](https://developers.google.com/maps/billing-and-pricing/pricing) · [Maps Resolution](https://developers.google.com/maps/ai/maps-experience-agent-tools/resolution-api).
- 메인 진입의 데이터 갱신은 배포한 정적 카탈로그와 이미지로 충분하다. 원본은 배포 전에 수동 재확인하고 신상·최근 소개는 시간 창을 넘으면 자동 제외한다. 메뉴 가격과 계절 정보는 출처 갱신 시 확인일을 같이 갱신한다. Google이 허용한 Place ID만 정적으로 저장하며 기존 좌표 캐시의 30일 만료를 유지한다. Hot Pepper는 사용자가 눌렀을 때 기존 서버 5분 캐시 경로를 쓰고 결과는 20개씩 표시한다. 검색 결과는 진입 시 미리 가져오지 않는다.
- 사진은 Wikimedia Commons의 개별 파일 라이선스를 확인하고 WebP 크기 조정 후 저작자·원본·라이선스·편집 사실을 화면과 코드에 표시했다. 관광기관 홍보 사진과 SNS 게시물은 복제하지 않고 원본으로 연결한다. [Commons 재사용 안내](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia).

## 지속 카탈로그 구축 (2026-11-29)

2026-11-28 의 “현지인·한국인 근거가 없어 섹션을 만들지 않았다”는 판단은 유지한다. 2026-11-29 에는 **근거가 확인된 소수만 탭에 넣고**, 후보 카탈로그를 OSM 으로 분리해 다음 수집을 가능하게 했다. 전체 구조·수치·한계는 [지속 수집·검증 맛집 추천 파이프라인](recommendation-pipeline.md)에 있다.

- **채택**: OpenStreetMap/Overpass. ODbL 1.0 이라 장소·좌표·음식 종류를 영구 저장하고 출처를 표시할 수 있다. 2026-11-29 활성 14,493곳(오사카 10,059·교토 3,820·나라 614). 공개 인스턴스 SLA 는 없고 오사카 10k bbox 는 HTTP 502 가 반복됐다.
- **저장하지 않음**: Google 은 place_id 만, Hot Pepper 는 24시간 이내 캐시만 쓰고 DB 복제 금지, Tabelog 는 공개 API 가 없어 수동 선정 명단만, Instagram·TikTok·YouTube·Naver 는 공식 API 자격·표시·갱신 제한 때문에 대량 자동 수집하지 않는다.
- **수동 근거**: 오사카 관광국·교토시 공식 가이드에서 확인한 3곳에 local/queue 근거 4건을 URL 확인 후 추가했다. 관광국 소개만으로 “현지인 인기”를 판정하지 않고, 근거 종류와 확인일을 함께 저장한다.
- **결과**: 오사카 6탭은 4/2/2/1/5/234. table 234곳은 OSM 음식 종류 기반 후보이며 “맛있다”는 검증이 아니다. local·korean·queue·award·budget 은 1~5곳으로 목표 20곳에 못 미친다. 근거 없이 채우지 않았다.
- **운영**: `discovery:collect` → `derive` → `curate` → `report`. GitHub Actions 는 주 1회 `collect` 만 실행한다. 여행 홈은 인증 API 를 5분 캐시하고 실패 시 정적 큐레이션으로 폴백한다. 외부 API 실시간 호출은 없다.

## SNS 트렌드 실제 수집 (2026-11-29)

2026-11-28 의 “SNS 인기 표시 안 함”은 유지한다. 플랫폼 전체 언급량·조회수 비교는 하지 않고, 최근 원본 게시물이 있는지만 보여 준다.

- **허용한 것**: 공식 YouTube 채널 RSS 3개(OSAKA INFO·Kyoto DMO·We are OSAKA)와 Lmaga.jp RSS, 원본 watch URL의 공개 메타데이터, 수동 원본 링크. 4개 소스에서 65건(15/15/15/20)을 읽었고 모두 마지막 성공 상태다.
- **저장**: 영상·기사 URL, 발행처, 게시일, 제목, 플랫폼, 외부 ID, 광고 표시, 확인일. 조회수·좋아요는 Data API 키가 없어 저장하지 않는다.
- **금지**: Instagram·TikTok·네이버 블로그 자동 크롤링, Google 리뷰 수로 SNS 반응 대체, 확인되지 않은 ‘인기’ 표기.
- **결과**: 최근 120일 13곳/33행/27발행처. 오사카 7·교토 2·나라 4곳. 수동 SNS 30건의 고유 URL 24개를 확인했고 경고는 0이었다.
- **판정**: SNS는 기존 6탭과 분리한 NOW 피드다. 점수·중복·한계는 [SNS 트렌드 장소 발견·갱신](sns-trend-discovery.md), 기존 파이프라인은 [지속 수집·검증 맛집 추천](recommendation-pipeline.md)에 있다.

## 2026-11 현지 매체·수상 근거 실검증 (2026-11-29)

기존 원칙을 실제 입력에 적용했다. HTTP 200만으로 근거를 인정하지 않고, `placeName`과 `mustContain` 리터럴을 `scripts/curateVerify.mjs`의 `pageText`로 정규화한 본문에서 확인했다. 전체 URL·발췌·발행일·거부 사유는 [2026-11 실검증 기록](../sources/verification-notes-2026-11.md)에 있다.

- **채택**: Lmaga.jp 기사 12건(인용 시 출처명·URL 명시 요구 준수), 오사카 관광국 공식 가이드 2건(같은 URL에 local·award 근거 각각), OSM/Nominatim 좌표 9곳. 발췌는 최대 89자이고 `publishedAt`이 없는 공식 페이지는 `null`로 명시했다.
- **결과**: 매체 파일 12 place 항목(evidenceOnly 3 + 신규 9)/근거 13건, 수상 파일 evidenceOnly 1/근거 1건. 도시별 근거는 오사카 7·교토 3·나라 4, 카테고리는 local 6·new 4·queue 2·budget 1·award 1이다.
- **검증**: 두 파일 모두 `npm run discovery:curate -- --file <json>` dry-run에서 오류·경고 0이었다. 인용문 검사와 좌표 대조 결과는 위 소스 문서에 있다.
- **거부**: 타베로그 수상 페이지는 403(`Just a moment...`)·404로 본문 확인 불가, 추정 URL은 만들지 않았다. SNS API 키가 없어 새 SNS 근거를 추가하지 않았고, 웹 검색 취소와 Overpass 타임아웃도 근거로 쓰지 않았다.
- **한계**: DB place_key 열거가 권한 오류(`42501`)로 막혀 evidenceOnly 판단은 기존 소스에 기반했다. `--apply`는 실행하지 않았고, 연도·부문 없는 “미슐랭 등재” 언급은 수상 근거로만 제한했다.
