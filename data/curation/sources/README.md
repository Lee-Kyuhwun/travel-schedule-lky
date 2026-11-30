# 공식 추천 목록 원문과 가져오기 기록 (2026-11-29)

이 디렉터리는 **추천 근거를 만든 원문 스냅샷**을 보관한다. 런타임에 외부 사이트를 다시 긁지 않으며,
아래 목록에서 이름·주소·좌표·선정 정보를 직접 파싱해 `data/curation/official-lists-2026-11.json`을 만들었다.

## 가져온 원문

| 출처 | 원문 | 파싱 결과 | DB 반영 |
|---|---|---|---|
| 미쉐린 가이드 2026 일본어 목록 | `guide.michelin.com/jp/ja/{osaka,kyoto,nara}-region/restaurants` 7·7·3페이지 | 오사카 245 · 교토 253 · 나라 38 = **536** | `award` 536건. 기존 이름 일치 60곳은 `evidenceOnly`, 476곳은 신규 |
| 나라현 공식 여행 가이드 | `visitnara.jp/travel-directory/api/data/` | `Eat & Drink` bbox 내 **84** | `local` 84건. 7곳은 기존 이름 일치, 77곳 신규 |
| 교토시 종합 관광안내소 배포물 | `global.kyoto.travel/resource/global/download/68-pdf.pdf` (2026-07-31) | 식당 **57** (이름·전화·주소·휴무) | `local` 34건. 23곳은 좌표를 확인하지 못해 **DB에서 제외** |
| 오사카 관광국 배리어프리 미식 가이드 | `osaka-info.jp/en/special/universal/gourmet` | **27** (이름·주소) | `local` 25건. 2곳(스이타·사카이)은 오사카시 bbox 밖이라 제외 |
| GOOD LUCK TRIP 한국어 오사카 맛집 32선·디렉터리 | `gltjp.com/ko/article/item/20657/`, `gltjp.com/ko/catalog/directory/gourmet/osaka` | 32선 15 pins·21 rows, 디렉터리 21 rows | `korean` 22+9=31건. 22곳 신규, 나머지는 기존 장소 근거 보강 |

공식 4종 합계 **672개 장소 행**, **1,264개 근거 행**(award 536, budget 585, local 143). 신규 605, 기존 근거 보강 67. 여기에 한국어 보조 출처 GLT가 **31개 근거 행**(22곳 신규)을 더한다. 2026-11-29 로컬 DB 최종값은 활성 카탈로그 **16,350곳**, 근거 **1,731행**, 화면 추천 **1,070곳**이다(카테고리 간 중복 제외 전).

## 본문 확인 방법

- 미쉐린: 각 카드의 `data-restaurant-name`·`data-lat`·`data-lng`·`data-map-pin-name`·`.card__menu-footer--score`를 파싱하고, 좌표가 도시 bbox 안인지 확인했다. 카드에 실제로 있는 이름·등급·요리 종류·가격대만 저장했고 설명문은 복제하지 않았다.
- 나라: 공식 API의 `fields.nameJp`·`fields.addressJp`·`fields.lat/lng`·`fields.subCategory`·`fields.priceBudget`을 사용했다. `Eat & Drink` 카테고리와 bbox를 코드로 검사했다.
- 교토: PDF 2쪽에서 이름·전화·주소·휴무를 추출했다. 주소의 `左·右·上·中·東·下·伏·北·西` 접두어를 구(區)로 확장한 뒤 GSI 주소검색으로 좌표를 확인했고, 주소의 지명과 결과 지명이 겹치지 않으면 좌표를 채택하지 않았다.
- 오사카: 공식 페이지의 `wovn-src` 원문 이름과 주소를 사용했다. 전화번호 안내문이 아니라 `住所` dl만 골라 GSI로 좌표를 확인했다. bbox 밖 2곳은 제외했다.
- **상세 URL은 사용자 참고 링크이며, HTTP 200 응답을 근거 검증으로 세지 않았다.** 근거는 위 목록/API/PDF 스냅샷의 실제 필드에서 확인했다. 상세 페이지마다 이름 문자열이 같은지는 별도로 전수 확인하지 않았으므로 `--skip-url-check`로 등록했고, 그 한계를 보고서에 적었다.

`SHA256SUMS`는 보관 중인 원문 HTML·PDF와 파싱 JSON의 해시다. 스냅샷 JSON은 `records` 배열에 파싱 결과를 그대로 담아 재현 가능하게 했다. 미쉐린 원문 HTML 17장은 CloudFront WAF가 재다운로드를 202/403으로 막아 **저장소에 원본 바이트를 남기지 못했다**. 대신 `michelin-2026-ja.json`에 카드에서 읽은 이름·좌표·등급·가격대를 그대로 보존했고, 그 한계를 [검증 기록](../../../wiki/sources/verification-notes-2026-11.md)에 적었다.

## 제외·한계

- 교토 PDF 23곳: 도로 교차점·건물명만 있어 GSI가 구(區) 중심밖에 주지 않거나 지명이 불일치했다. 지도에 잘못 찍지 않기 위해 신규 등록하지 않았다.
- 오사카 2곳: 스이타시(EXPOCITY)·사카이시(라라포트 사카이)라 오사카시 bbox 밖이다.
- 미쉐린·나라 공식 목록의 영업시간·평점·대기 정보는 원문에 없으므로 만들지 않았다.
- 한국어 상호명은 확인된 공식 표기가 없어 일본어 원문을 그대로 `name_ko`에 넣었다. 임의 음역을 만들지 않았다.
