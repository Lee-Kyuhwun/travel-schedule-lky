---
title: 첨부 간사이 맛집 목록
type: feature
updated: 2026-12-07
sources: [src/kansaiGourmet.json, src/kansaiGourmet.ts, src/KansaiGourmetGuide.tsx, src/kansaiGourmet.test.ts, src/TripHome.tsx, src/lib/database.types.ts, supabase/manual/kansai_gourmet_catalog.sql, tests/kansai-gourmet-rls.test.ts, tests/e2e/kansai-gourmet.spec.ts]
---

# 첨부 간사이 맛집 목록

## 2026-12-07 맛집 목록의 지도 보기

- 여행 홈의 맛집 목록 제목 옆 `지도에서 보기`를 누르면 현재 도시·지역에 해당하는 전체 결과를 기존 Google 지도에 표시한다. 목록은 한 번에 20곳씩 보여 주지만 지도에는 표시 가능한 전체 지점이 들어간다. 지도 화면을 닫으면 같은 도시·지역·정렬의 목록으로 돌아간다.
- `src/KansaiGourmetGuide.tsx`의 지도 화면은 공통 `Modal`·`Header`·`PlaceCard`와 `GoogleMap`을 사용한다. 핀과 키보드로 접근 가능한 맛집 선택 목록은 같은 선택 상태를 공유한다. 선택 카드에서 기존 장소 상세를 연다.
- 패키지 맛집 ID를 `src/kansaiPhotos.json`의 기존 좌표와 연결한다. 지도 화면을 열 때만 색인과 지도를 불러온다. 지도 보기에서 Google Places를 호출하지 않으며, 지도 SDK와 타일은 기존 경로로 로딩한다. 좌표가 없는 DB 추가 행은 목록에 남고 지도 표시 수에서 빠진다.
- 기준 데이터 543곳의 유효한 좌표를 확인했다. 지도 렌더러의 카메라·검색 핀 동작과 보호 파일은 그대로 사용한다. [지도 좌표 폴백](map-focus-from-recommendation.md).

## 2026-12-07 첨부 장소 사진 연결

- 범위는 `kansai_all_data_package-3.zip`의 맛집 543·탐닉 145·명소 570, 총 1,258행이다. JPEG가 있다는 ZIP 검증은 장소 일치 여부를 보장하지 않았다. 일반 음식 예시 사진을 그리던 상세·근처 추천·지도 미리보기·탐색 카드의 대체 규칙을 제거했다.
- 첨부 카드가 상세를 열 때 사진 경로를 유지한다(`src/TripHome.tsx`, `src/PlaceDetail.tsx`). Google 검색은 Place ID 또는 첨부의 전체 이름과 150m 거리로 지점이 유일할 때 결과를 연결한다. 검색 실패나 동명 결과가 있으면 첨부 좌표와 사진으로 상세를 연다. 일반 지도 결과에서 사진을 찾을 때도 전체 이름과 좌표를 쓰며, 두 후보가 일치하거나 이미 알고 있는 Google ID가 다르면 이름만으로 연결하지 않는다. 별칭은 사진 식별에 사용하지 않는다.
- 25장은 원본 장소를 확인해 갱신했다. Commons 20장, 출처 링크로 사용 가능한 이치넨자카 1장, 나라시 개방 데이터 1장, 지점 주소가 일치하는 타베로그 외관 3장이다. 타베로그 3장에는 교토 안지 이자카야와 오사카 미도리 식당의 영상 썸네일, 오사카 아라비쿠 카페의 임시 이미지 교체가 포함된다. [이치넨자카 사용 조건](https://www.photo53.com/kiyomizudera2.php), [나라시 개방 데이터](https://www.city.nara.lg.jp/soshiki/107/188262.html).
- 한키의 길은 북산대교 남쪽 징검다리와 사진 촬영 좌표를 교토 관광안내와 대조해 맞은편에서 본 산책로로 확인했다. 각 새 사진의 원본 링크와 해당하는 저작자·라이선스는 `src/kansaiPhotos.json`과 상세 캡션에 있다. 로컬 이미지로 크기를 조정했으며 외부 이미지 요청은 없다. [교토 관광안내](https://global.kyoto.travel/en/faq/detail.php?faq_id=1028).
- 사진 색인은 1,232 → 1,257개 경로다. 타베로그 맛집 543곳의 첨부 파일이 로컬 원본과 일치하며, 색인에 빠졌던 `nara-gen`과 `kyoto-shimpuku-saikan`을 보완했다. 탐닉에는 전체 Google Place ID를 연결했다. 1,257장의 JPEG를 전수 디코딩했다. 기존 첨부 사진 전부의 촬영 지점은 독립적으로 미확인이다.
- 이머시브 저니 오사카는 2026-12-19 개장 예정이며 오사카 지점 실사를 확인하지 못했다. NOW 카드에서 임시 사진을 빼고 공식 안내 링크를 표시한다. 운영 배포·실기기는 미확인이다. [오사카 지점 공식 안내](https://immersivejourney.jp/locations/osaka/).

## 2026-12-06 맛집 탭을 패키지 분류로 채움 (사용자 결정)
- **사용자 결정(2026-12-06): 맛집 탭(현지인 추천·줄 서는 맛집·가성비 등)은 다른 곳(검증 후보 DB `discovery`, 큐레이션)이 아니라 보내 준 맛집 데이터의 분류로 필터링한다.** 이전의 "현지인 추천 플래그는 검증하지 않아 표시하지 않는다"는 판단을 대체한다.
- 원인: 원본 `kansai_all_data_package-2.zip` 의 `kansai_restaurants_all.json` 에는 `localRecommended`·`priceTier`·`hiddenGem`·`snsPopular`·`why`·`prosCons` 가 있었으나 `src/kansaiGourmet.json` 으로 옮길 때 빠졌다(id 543/543 일치). 탭 숫자(현지인 3·한국인 2…)는 검증 후보 DB에서, 첨부 맛집은 탭 아래 "첨부 맛집에서 더 보기"에 추정 규칙(리뷰 수·관광지 지역)으로만 붙어 있었다.
- 조치: 6개 필드를 `kansaiGourmet.json` 에 추가(`true` 플래그만, `priceTier` 미확인 제외, dict 형태 `prosCons` 는 "장점: … / 단점: …" 문자열로). `GOURMET_TABS`(`src/kansaiGourmet.ts`) 규칙:
  - 현지인 추천 = `localRecommended === true` (198곳: 오사카 131·교토 57·나라 10)
  - 줄 서는 맛집 = `prosCons` 의 단점 부분에 대기·줄·웨이팅·행렬 (67곳: 9·44·14)
  - 가성비 = `priceTier` 초가성비·가성비 (344곳: 185·116·43)
  - 미쉐린·타베로그 선정 = `awards` 있음, ○○식 한 끼 = 지역 대표 음식 종류(패키지에 분류 없음)
  - 한국인 여행객 = 맛집 543곳에는 분류가 없어 같이 보낸 탐닉(@space_tamnik, 한국인 맛집 유튜버) 자료로 채움(85·52·2). NOW의 "유튜버가 먹어 보고 평가한 맛집" 선반은 중복을 막으려고 이 탭으로 합쳤다.
- 화면: 간사이 도시는 `TripDiscovery` 의 검증 후보 탭(`CurationTabs`) 대신 `GourmetTabs`(`src/KansaiGourmetGuide.tsx`, 같은 tablist 마크업·키보드 이동)를 그린다. 탭 숫자는 패키지 기준, 20개씩 더 보기, 마지막 `전체` 탭은 기존 검색 목록. 다른 도시는 기존 탭 그대로. 예전에는 다른 도시에도 빈 `추가 맛집` 탭이 넘어가던 조건을 `hasGourmetCity` 로 막았다.
- DB: 운영 DB 행에는 새 필드가 없으므로 `fetchCatalog` 가 같은 id 의 앱 JSON 값을 채운다(DB 값 우선). 탭·전체·음식 가이드의 같은 도시 조회는 `sharedRequest` 로 1회로 합친다.
- 잃은 것: 오사카의 미쉐린 빕 구르망·스타 필터(검증 DB `awardFacets`)는 간사이 탭에서 사라졌다. 패키지 `awards` 에는 타베로그 어워드·백명점만 있다. `tests/e2e/award-filters.spec.ts`(실제 로그인 필요, 이전부터 실패)는 갱신하지 않았다.
- 검증: `src/kansaiGourmet.test.ts`(198/344/67 집계), `tests/e2e/kansai-gourmet.spec.ts` 데스크톱·모바일(DB 실패·분류 없는 DB 성공 모두 같은 숫자, 탭 전환·더 보기·검색·키보드, 320/390/1280 가로 넘침 0, axe 0, 교토·나라 숫자), `kansai-spots`·`gourmet-list` E2E 통과.

## 2026-12-05 첨부 사진 표시 (사용자 결정: 가능)
- **사용자 결정(2026-12-05): 개인 저장용이므로 첨부 패키지의 사진을 앱에 넣어 표시해도 된다.** 이전에 정책 때문에 빼 두었던 명소 사진(Google 지도 사용자 사진 `lh3.googleusercontent.com`)과 맛집 사진(타베로그)을 모두 표시한다.
- 데이터: `src/kansaiPhotos.json` 1,087건(명소 546 + 맛집 543, 필드 Place ID·한/일 이름·좌표·URL·출처). 처음 필요할 때만 동적 import(약 290KB). 매칭 `findKansaiPhoto`: Place ID 일치 → 한·일 이름 일치 + 300m.
- 표시: 장소 상세 갤러리(Google 사진이 없을 때 첫 장, 출처 `첨부 자료 · 링크 만료 가능`), `이 근처 맛집·명소` 48px 썸네일, `첨부한 간사이 장소`·`추가 맛집` 목록 썸네일. 모든 사진은 원격 URL(`referrerPolicy=no-referrer`)이며 깨지면 숨기고 아이콘으로 대체한다.
- 남은 위험: 링크 만료(토큰), 원격 호스트 차단, 공개 배포 시 원 서비스 약관 문제. 2026-12-05 표본 3건은 200.

2026-12-03 수정: 이 데이터가 기존 추천 피드의 여섯 탭과 별도 버튼에만 연결돼 있어 `믿고 가는 맛집`에서 바로 보이지 않았다. 같은 탭 블록의 첫 `추가 맛집` 탭을 기본으로 열어 현재 도시의 목록·검색·음식 필터를 바로 보여준다. 기존 현지인·한국인·대기·선정·가성비·지역 음식 탭은 그대로 두고, 확인되지 않은 분류에 첨부 항목을 섞지 않는다. 목록은 기존 DB 조회와 정적 대체 경로를 재사용한다.

화면 검증: 데스크톱·모바일에서 오사카 310·교토 171·나라 62곳, 기존 탭 전환, 빈 DB·오류 시 정적 대체와 재시도, 검색·원본 링크를 확인했다. 320/390/673/841/1024/1280/1440/2560px 가로 넘침 0, 390/1280px의 탭 영역 axe WCAG 2.2 AA 위반 0. 2026-12-03 재검증은 `npm run check` 301개·`npm run build` 통과, 두 기능의 데스크톱·모바일 Playwright 6/6 통과. 실기기·운영 배포는 미확인이다.

여행 홈의 `추가 맛집` 탭과 음식별 목록에서 첨부 `kansai_gourmet_package-2.zip`의 오사카 310·교토 171·나라 62곳, 총 543곳을 살펴본다. 이전 36개 후보는 모두 원본 URL이 일치해 중복 행으로 더하지 않았고, 기존 후보의 SNS 링크는 함께 표시한다. 한·일 상호, 지역, 음식 종류로 검색하고 종류 필터와 20개씩 더 보기를 쓴다. 가게를 펼치면 첨부된 원본 링크, 확인일, 가격대·메뉴·시간·예약·결제·선정 이력 및 타베로그 사진 URL을 확인할 수 있다. 없는 필드는 추정하지 않는다.

## 판단과 출처

- 사용자는 대화에서 타베로그 정보와 사진의 이 앱 저장·재배포에 대한 별도 이용 허락이 있다고 확인했다. 허락 문서와 세부 범위는 이 저장소에서 확인하지 않았다. 일반 [타베로그 이용약관](https://tabelog.com/help/rules) 제8·9조는 허락이나 법적 예외가 없는 이용과 복제를 제한한다.
- 첨부 보고서는 사진이 타베로그 원본 또는 리뷰 사진이며 URL의 토큰이 만료될 수 있다고 설명한다. 사진은 상세를 펼칠 때 원격 URL로 불러온다. 543개 사진의 현재 접근 가능 여부와 각각의 권리 범위는 검증하지 않았다.
- 229곳의 Google 평점·리뷰와 출처가 불명확하거나 지도에서 온 좌표는 저장하지 않는다. 입력 자료의 거리 기반 매칭만으로 같은 가게라고 확정할 수 없으며, Google 데이터는 [기존 저장 정책](../concepts/google-places-policy.md)을 따른다. 상세에서 사용자가 장소 검색 버튼을 눌렀을 때 기존 Google·Hot Pepper 경로로 찾는다. 위치가 자동으로 일정이나 지도에 등록되지는 않는다.
- 첨부의 자체 점수·SNS 인기·현지인 추천 플래그는 판단 근거를 개별 검증하지 않아 표시하지 않는다. 가격·시간·선정·평점은 첨부의 확인일 시점 값이며 현재 영업 여부를 보증하지 않는다.
- 첨부 원본 SQL과 독립 HTML 지도는 적용하지 않았다. 새 `kansai_gourmet_catalog` 테이블의 `id`·`city`·`data`를 사용하고, 중복 URL을 막는다. 사용자별 정보와 기존 추천 테이블은 건드리지 않는다. RLS와 GRANT로 비로그인 읽기·일반 사용자 쓰기를 차단하고 로그인 사용자는 읽을 수 있다. 목록을 열 때 현재 도시의 DB 행을 비동기로 조회·검증하며, 비로그인·DB 장애·빈 응답이면 안내와 재시도를 표시하고 첨부 목록으로 대체한다. 새로운 지도 제공자나 자동 POI 조회는 없다.
- `supabase/manual/kansai_gourmet_catalog.sql`은 새 테이블, 정책, 543개 행을 단일 트랜잭션에서 생성한다. 이미 테이블이 있으면 실패하므로 기존 행을 덮어쓰지 않는다. 로컬 Supabase에는 적용했으며 운영 DB는 2026-12-03 확인 시 테이블이 없었고 CLI 인증 부재로 미적용 상태다.

## 검증과 한계

- `node --test src/kansaiGourmet.test.ts`: 도시별 310/171/62, 원본 URL 유일성, Google 평점·좌표 제외, 필터 결합 확인.
- `npm run check`: 디자인·지도 잠금·ECC·타입 및 단위 테스트 295개 통과.
- 로컬 Postgres 실제 적재 543건, 도시 310/171/62, URL 유일 543, Google 평점·좌표 0을 확인하고 DB JSON 543건을 이식 파일과 전체 비교했다. `node --env-file=.env.local --test tests/kansai-gourmet-rls.test.ts`: 실제 로컬 Supabase REST 2/2 통과(익명 차단·인증 읽기·인증 쓰기 차단). 로컬 DB 확인 가드가 있다.
- `npx playwright test tests/e2e/kansai-gourmet.spec.ts --project=desktop --project=mobile`: 2/2 통과. fixture와 가짜 DB 응답으로 오류 시 첨부 목록 대체·재시도·목록·검색·더 보기·상세·원본 링크, 320/390/673/841/1024/1280/1440/2560px의 문서 가로 넘침과 390/1280px의 dialog axe WCAG 2.2 AA를 확인했다. 실제 원격 사진 요청은 차단한 테스트다.
- `npm run build`, `npm run wiki:check`: 통과. 운영 반영·실기기·원격 배포·현재 사진 성공률과 Google/Hot Pepper 실제 검색 결과는 미확인. 성능 전후 수치는 측정하지 않았다.
- 첨부 데이터 543곳의 현재 영업·가격·주소·선정 이력과 장소 검색의 개별 정확도는 전수 확인하지 않았다. 운영 DB 반영이나 배포는 하지 않았다.

## 패키지-3 로컬 사진·탐닉 추가 (2026-12-06)

- 첨부 `kansai_all_data_package-3.zip` 의 `images/gourmet`(543장)·`images/spots`(570장)를 `public/kansai/{gourmet,spots}/<id>.jpg` 로 넣었다. 맛집 카드·한 줄 목록(`useGourmetPhoto`, `src/KansaiGourmetGuide.tsx`)은 로컬 파일 → 원격 `photoUrl` → 숨김 순서로 쓴다. DB 행과 JSON 대체 목록의 `id` 가 같아 둘 다 같은 규칙이다.
- 탐닉 145곳 중 앱에 없던 6곳(오사카 1·교토 5)을 `src/kansaiNow.json` 의 `tamnik` 에 같은 형식(`t:<Place ID>`)으로 덧붙였다. 한국인 여행객 탭 수는 오사카 85→86, 교토 52→57(패키지 집계와 같음).
- DB 실패 안내는 경고(`role=alert`, "DB에서 맛집을 불러오지 못해…")에서 조용한 상태 줄(`저장된 목록으로 보는 중 · 다시 시도`, `role=status`)로 바꿨다(감사 문서 P0).
- 검증: `tests/e2e/gourmet-list.spec.ts` 가 첫 썸네일이 `/kansai/gourmet/…jpg` 이고 실제로 그려지는지(naturalWidth>0), `kansai-gourmet.spec.ts` 데스크톱·모바일 통과.

## 2026-12-07 전체보기·상세 바로 열기
- 탭·전체 목록의 가로 레일 '더 보기'(옆으로 계속 늘어남)를 없애고 `RailOrAll`(`src/KansaiGourmetGuide.tsx`)로 바꿨다. 레일 20곳 미리보기 → `전체보기 N` 을 누르면 같은 카드를 세로 격자(`discover-grid`)로 펼치고 아래로 내리면 20곳씩 자동으로 붙는다(`MoreButton`), `접기`로 레일 복귀. `DiscoveryShelf` 와 같은 방식이라 새 스타일 없음.
- 맛집 카드 이름·명소 `상세 보기`를 누르면 Google 검색 결과 목록 대신 `openByName`(`src/TripHome.tsx`)이 Text Search 1회의 첫 결과 상세를 바로 연다. 상세 제목·일정 별칭은 자료의 한국어 이름. 자료에 좌표가 없어 검색 1회는 필요하다. 첫 결과가 다른 가게일 수 있다(미검증: 동명 지점).
- E2E `kansai-gourmet.spec.ts`(전체보기 펼침·접기, 상세 바로 열기·Text Search 1회), `kansai-spots.spec.ts` 버튼 이름.

## 목록 한 줄 설명 (트리플식, 2026-12-07)
- `src/lib/placeOneLiner.ts`
  - `placeOneLiner(why|intro, prosCons)`: 추천 글에서 설명 문장만 고른다. 점수·리뷰·수상·가격·운영 정보 조각은 뺀다.
  - `menuOneLiner(menu, kind)`: 설명이 없으면 대표 메뉴로 "…을/를 맛볼 수 있는 ○○ 맛집" 문장을 만든다.
  - 둘 다 없으면 null로 두고 줄을 그리지 않는다.
- 적용 위치
  - 맛집 GourmetRow: 메뉴 문장을 쓰면 "대표 메뉴" 줄은 숨긴다.
  - TripHome 관광지 RowBody
  - Sheet 탐색 카드: gist가 없을 때만 쓴다.
- 결정: LLM 생성과 템플릿은 쓰지 않는다. 새 사실을 만들지 않는 추출 방식이다. OSM 자동 소개("…OpenStreetMap에 … 등록된 장소")는 설명이 없는 것으로 본다.
- 측정
  - 첨부 543곳 중 487곳에 설명이 붙는다.
  - 오사카 평점순 상위 20곳 중 11곳에 붙는다. 나머지는 원문에 설명도 메뉴도 없다.
- 함정: 상위 맛집일수록 why가 "카테고리 / 타베로그 점수, 가격." 양식이다. 그래서 전체 평균과 첫 화면 체감이 다르다.

## 여행 홈 '믿고 가는 맛집'에서 지도에서 보기 (2026-12-09)
- `GourmetTabs` 에 '지도에서 보기' 버튼을 추가했다. 맛집 탭(`GourmetList`)에 이미 있던 `GourmetMap` 을 그대로 재사용한다.
- 띄우는 대상은 지금 고른 기준의 맛집이다. '전체'는 도시의 모든 첨부 맛집이다.
- '한국인 여행객'(탐닉)은 다른 자료라서 버튼을 두지 않는다.
- E2E: `kansai-gourmet.spec.ts`(열기·닫기).
