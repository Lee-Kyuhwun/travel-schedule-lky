---
title: 방송·유튜브에서 만난 맛집
type: feature
updated: 2026-12-01
sources: [src/broadcastGuide.ts, src/BroadcastFoodGuide.tsx, src/broadcastGuide.test.ts, src/JapanThemes.tsx, src/TripHome.tsx, src/TripDiscovery.tsx, src/curation.ts, src/styles.css, tests/e2e/broadcast-food.spec.ts]
---

# 방송·유튜브에서 만난 맛집

여행 홈 **음식·쇼핑** 안에 추가한 세 번째 탭이다. TV·유튜브에서 실제로 가게에 들어가 먹은 장면이 확인된 오사카·교토·나라 음식점 50곳을 프로그램별로 탐색하고, 기존 장소 상세·저장·일정 추가·지도 보기로 연결한다. 방송 출연을 인기·품질 순위로 바꾸지 않고, 방송 로고·영상 캡처·출연자 사진은 사용하지 않는다.

## 참고한 트리플 원문

- 스트리트 푸드 파이터 도쿄: https://triple.guide/articles/81e902b1-d9f1-4dde-9183-b65e5b9b6c74
- 스트리트 푸드 파이터 후쿠오카: https://triple.guide/articles/7e00e7be-6b64-4b14-8d6b-893bee2c98fe
- 오사카 대표 현지인 마부장 추천: https://triple.guide/articles/3b6c2e7c-50c0-4562-a871-2a1563630784
- 한국인은 잘 모르는 일본 찐 맛집: https://triple.guide/articles/15e14dba-a8d0-4e8d-8235-6e240e8c36c3

## 트리플 원문 분석

사용자가 지정한 원문 4개를 먼저 읽고 **프로그램/지역 묶음 → 음식점 카드 → 장소 상세** 구조만 참고했다. 사진·로고·문구는 복제하지 않았다.

- 스트리트 푸드 파이터 도쿄·후쿠오카: 프로그램 회차별로 가게를 묶고, 음식 사진과 짧은 소개를 붙인다. **도쿄·후쿠오카 편만 확인됐고 오사카·교토·나라 편은 없었다.** 존재하지 않는 오사카 편을 만들지 않았다.
- 오사카 마부장 추천: 오사카의 실제 가게를 소개하지만, 원문이 방송 출연·가게 공식 확인을 모두 제공하지 않는 항목이 있어 **공식 회차/원본 영상으로 상호가 확인된 곳만** 남겼다.
- 한국인은 잘 모르는 일본 찐 맛집: 편집 추천 성격이 강해 **방송 출연 맛집으로 분류하지 않았다**.
- 공통 UX: 프로그램/지역 필터, 대표 메뉴, 원본 보기, 지도·장소 상세로 이어지는 동선. PINLOG는 이 동선을 기존 `DiscoveryCard`·`PlaceDetail`로 재사용했다.

## 수집·검증 기준

공식 방송사 회차 페이지(상호·주소·방문 장면), 방송사/채널의 원본 영상, 가게 공식 사이트·예약/지도 정보, 일본 국토지리원(GSI) 주소 검색을 교차 확인했다. **블로그·커뮤니티에 이름만 언급된 곳은 등록하지 않았다.**

- Street Food Fighter는 **도쿄(S1E4, 2018-05-14)·후쿠오카(S1E7, 2018-06-04)** 만 확인됐고, S2에도 일본 편이 없다. TVING/tvN 공식 페이지가 개별 상호를 확정해 주지 않아 음식점 데이터에는 넣지 않았다.
- 2024 SBS Plus 《백종원의 배고파》에도 간사이 편이 없고, 2026 YouTube 《출장 중 배고파》는 별도 시리즈로 오사카 3곳을 확인했다.
- 《배틀트립》·《짠내투어》·《원나잇 푸드트립》은 방송사 공개 페이지가 가게 이름을 확정해 주지 않아 **이번 데이터에서 제외**했다.
- 《오사카 오쌍뽀》는 TV Osaka 공식 회차 페이지, 《오토나타비》는 TV Osaka 공식 회차 페이지, 《고독한 미식가》는 TV Tokyo 공식 회차 페이지를 근거로 썼다.
- 《오사카에사는사람들TV》·《성시경의 먹을텐데》·《출장 중 배고파》는 YouTube 원본 영상의 제목·설명·채널을 근거로 썼다. TV Osaka 페이지에는 영상 타임스탬프가 없고, 성시경 영상도 확인 가능한 타임스탬프를 남기지 않아 **타임스탬프는 오사사 2곳·백종원 3곳, 총 5곳**만 표시한다.
- 공식 회차 페이지: TV Osaka 《오사카 오쌍뽀》 https://www.tv-osaka.co.jp/ip4/ossampo/ , 《오토나타비》 https://www.tv-osaka.co.jp/ip4/otonatabi/ , TV Tokyo 《고독한 미식가》 https://www.tv-tokyo.co.jp/kodokunogurume/ . 주소 좌표는 GSI `https://msearch.gsi.go.jp/address-search/AddressSearch?q=<주소>` 로 확인했다.
- 좌표는 GSI `https://msearch.gsi.go.jp/address-search/AddressSearch?q=<주소>`의 지번 좌표를 우선했다. 지번 단위가 부족한 2곳은 시장·건물 블록, 2차 자료만 있는 2곳은 secondary로 표시했다.

## 확보 수치 (2026-12-01)

| 구분 | 수치 |
|---|---|
| 전체 | **50곳** |
| 오사카 / 교토 / 나라 | **41 / 4 / 5** |
| 오사카 오쌍뽀 | 31 |
| 오토나타비 | 8 |
| 고독한 미식가 | 3 |
| 오사카에 사는 사람들 | 3 |
| 성시경의 먹을텐데 | 2 |
| 백종원 출장 중 배고파 | 3 |
| 실제 시식 / 방문만 확인 | **42 / 8** |
| 좌표 정확도 | exact 46 · block 2 · secondary 2 |
| 가게·주소 추가 교차 확인 | 10곳 |
| 방송 원본 URL | 50곳 (TV Osaka·TV Tokyo·YouTube) |
| 확인된 영상 타임스탬프 | 5곳 (오사사 2·백종원 3) |
| 블로그 출처 | 0 |
| 광고·협찬 | 전부 `unknown`(공식 표기 미확인) |

- 동일 상호·동일 지점 중복은 0이다. 같은 상호의 다른 지점은 주소가 다르면 별도 장소로 유지한다.
- `헤이조엔`·`신후카에 구리`는 2차 자료 좌표, `주고쿠사이 엔엔`·`TACOS SLAVE`는 블록 좌표다. 카드에 `지번 좌표`·`시장·건물 블록 좌표`·`2차 자료 좌표`로 표시한다.
- 가격은 방송 페이지에 적힌 **방송 당시 금액 12건**만 `priceNote`로 남겼다. 현재 가격은 확인하지 않았고, 가격이 없는 곳은 만들지 않았다.
- 영업 상태는 `방송사 페이지에 폐업·이전 안내 없음 (2026-12-01 확인)`, `방문 전 영업시간 확인`처럼 **확인한 범위만** 쓴다. 현재 영업 중이라고 단정하지 않는다.
- 후보 중 폐업·이전이 확인된 곳은 넣지 않았다. 다만 50곳 전부의 현재 영업 상태를 전화·공식 예약 페이지로 재확인한 것은 아니다.

## 구현 구조

- `src/broadcastGuide.ts`: 50개 `RAW` 데이터, 프로그램 정의, `BROADCAST_SPOTS`, `broadcastSpotsOf`, `broadcastCountOf`, `BROADCAST_COUNTS`. 각 항목은 기존 `Spot`에 `broadcast: BroadcastInfo`를 더한 형태다.
- `src/curation.ts`: `BroadcastInfo`(프로그램·회차·방송일·원본 URL·타임스탬프·시식/방문·광고 표기·영업 상태·주소·좌표 정확도·방송 당시 가격)와 `Spot.broadcast`를 추가했다.
- `src/BroadcastFoodGuide.tsx`: 기존 `FilterChip`·`DiscoveryShelf`·`DiscoveryCard`를 재사용한다. 프로그램 칩(도시에 있는 프로그램만), 전체/프로그램별 전체보기, 검증 현황, 기준·한계 `details`를 제공한다. 600px 미만에서는 긴 상호·회차·원본 링크가 읽히도록 한 열로 표시한다.
- `src/JapanThemes.tsx`: `음식 가이드`·`방송 맛집`·`쇼핑 가이드` 3탭. 기존 탭 구조와 `jt-*` 스타일을 그대로 쓴다.
- `src/TripDiscovery.tsx`: 방송 카드에 원본 링크, `SpotEvidence`에 프로그램·회차·방송일·시식/방문·광고 미확인·주소·좌표 정확도·방송 당시 가격·영업 상태를 표시한다.
- `src/TripHome.tsx`: 방송 스팟을 검색 풀(`allSpots`)에 포함하고, `openSpot`·`saveSpot`·`addSpot`에서 `resolveSpot`(Google Text Search/GetPlace)을 호출하지 않는다. `pinlog-<key>` 합성 ID와 GSI 좌표를 `seedPlaces`/`rememberPlaceCoords`에 넣어 상세·저장·일정·지도가 Google 한도와 무관하게 동작한다.

### 왜 DB Migration을 하지 않았나

기존 `discovery_places`·`discovery_evidence`·`discovery_sources`와 `Spot`/evidence 패턴을 최대한 재사용하되, 운영 스키마 변경은 사용자 승인 없이 할 수 없다. 현재 `discovery_evidence.category`에 `broadcast` 값이 없고, 50곳을 운영 DB에 적재하려면 Migration·seed·RLS·API 응답 변경이 필요하다. 이번 작업은 **기존 정적 큐레이션 + evidence 패턴**으로 구현했고, 운영 DB Migration·대량 적재는 하지 않았다. DB 피드에 편입하려면 별도 승인 후 `broadcast` category와 seed script를 추가해야 한다.

## 비용·지도 보호

- 탭 진입·프로그램 필터·카드 열기·저장·일정 추가까지 **Google Places/Text Search 호출 0회**다. E2E에서 `maps.google|googleapis.com|/api/v1/hotpepper` 요청이 0임을 확인했다.
- 방송 맛집을 지도에 자동 표시하지 않는다. 사용자가 상세에서 `지도에서 위치 보기` 또는 일정 추가 토스트의 `지도에서 보기`를 눌렀을 때만 기존 `/plan` 지도 흐름으로 이동한다.
- Google Maps JavaScript API·기존 마커/카메라/Quota Manager/스냅샷 구조를 바꾸지 않았다. `npm run map:check` 10개 확인 통과.

## 검증

- `npx tsc --noEmit` — 0 errors.
- `node --experimental-strip-types --test src/broadcastGuide.test.ts` — 6/6: 50곳·고유 key/이름·기존 카탈로그 중복 0·프로그램/도시 수·필수 필드·방송 원본 host·블로그 출처 0·광고 unknown·좌표 정확도.
- `npm test` — **279/279** (기존 테스트 + 방송 데이터 테스트).
- `npm run build` — 성공, 18 routes.
- `npm run design:check` — 11 passed/0 warnings/0 errors. `npm run map:check` — 10개 확인.
- `npx playwright test tests/e2e/broadcast-food.spec.ts --project=desktop` **1/1**, `--project=mobile` **1/1**. 프로그램 필터(성시경 2곳), 카드→상세→방송 원본, 저장, 2일차 추가, 지도 이동, Google 요청 0, 가로 넘침 0(390/673/1280)을 확인했다.
- 실제 화면을 390×844·673×841(Fold)·1280×900에서 캡처해 확인했다. 390px에서는 방송 카드가 한 열, 673/1280px에서는 두 열 이상으로 읽힌다.
- 확인하지 않은 것: 운영 DB Migration·적재, 실제 Google 쿼터 소진 상태의 서버 응답, 모든 가게의 현재 영업·가격, TV Osaka 회차의 영상 타임스탬프, 실기기·스크린리더·원격 배포.

## 한계·후속

- 방송 출연과 가게의 **현재 영업 상태**는 같은 것이 아니다. 50곳 모두의 전화·예약 페이지 재확인은 하지 않았고, `방송사 페이지에 폐업·이전 안내 없음`과 `방문 전 확인`을 구분해 표시한다.
- 가격은 방송 당시 금액만 있고 현재 가격은 미확인이다. 방송 출연을 인기·품질 순위로 환산하지 않는다.
- 방송 로고·영상 캡처·출연자 사진은 권한 확인 전 사용하지 않아 카드가 텍스트 중심이다. 라이선스가 확인되면 `DiscoveryPhoto`에 별도 자산으로 추가할 수 있다.
- `discovery_places` DB 행으로의 편입, 프로그램별 전체 목록의 서버 페이지네이션, 방송 원본의 임베드 재생은 후속 작업이다.
