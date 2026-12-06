---
title: 무료 지도·장소 API 대안 검토
type: concept
updated: 2026-11-28
sources: [src/places.ts, package.json, google-places-policy.md, Google Places 정책 페이지, Geoapify pricing, MapTiler Cloud terms, Nominatim usage policy, OpenFreeMap]
---

# 무료 지도·장소 API 대안 검토 (2026-11-28 질의)

> **현재 정책(2026-12-01):** Google Maps JavaScript API가 기본이자 유일한 대화형 지도 Provider다.
> 이 문서의 MapLibre/OpenFreeMap 전환 검토는 **과거 조사**이며, 현재는 사용자 승인 없이 전환할 수 없다.
> [MAP ARCHITECTURE LOCK](map-architecture-lock.md)을 따른다.
> **2026-12-06:** Google 실패 시에만 Leaflet + OSM 타일 대체 지도를 쓰는 예외가 승인됐다(정상 시 전환 아님).

외부 글이 추천한 "OpenFreeMap + MapLibre + Geoapify + Hot Pepper" 조합을 이 프로젝트 기준으로 따져 본 결과. 웹 검색으로 확인한 것과 확인하지 못한 것을 구분한다.

## 결정을 좌우하는 제약
- **Google Places 데이터는 Google 지도 위에만 표시할 수 있다.** Places 정책: 지도에 표시하면 Google 지도여야 하고, 비 Google 지도와 함께 쓰는 것은 금지. 현재 검색·주변 검색·상세가 전부 Google Places(`src/places.ts`)라서 **지도만 MapLibre 로 바꾸는 것은 약관 위반**이다. 지도를 바꾸려면 장소 검색도 함께 바꿔야 한다.
- 현재 막힌 원인은 Demo Key(결제 미연결)의 GetPlace 100회/일과 사진·후기 미제공이다 → [Google 장소 규칙](google-places-policy.md).
- 평점 정렬, 후기 요약, 사진, `현재 영업중` 필터는 Google 데이터에 의존한다. OSM 기반 대안으로 바꾸면 평점·후기는 사라진다.
- `places.provider` 컬럼이 이미 있어(`google | custom`) 제공자 추가는 스키마상 가능하다 → [데이터 모델](data-model-and-rls.md).

## 판정
| API | 판정 | 이유 |
|---|---|---|
| Google Maps URLs | ✅ 이미 사용 | 길찾기 버튼. 키·할당량 없음. 대중교통 길찾기는 이것으로 충분 |
| Haversine 직선거리 | ✅ 이미 사용 | `직선 750m` 버튼 |
| Supabase DB 캐시 | ✅ 이미 사용 | Google 은 place_id·좌표(30일)만 허용 → [좌표 캐시](google-place-cache.md) |
| Hot Pepper Gourmet | ⚠️ 보조로 가능 | 일본 음식점 전용, 무료 키. Google 지도 위에 다른 출처 데이터를 띄우는 건 Google 약관 문제 아님. 등록 매장 위주, 출처 표기 필요. 할당량·저장 조건은 공식 문서 미확인 |
| Geoapify | ⚠️ 전면 전환 시에만 | 무료 3,000 크레딧/일, 출처 표기하면 상업 이용 가능(공식). 결과 저장 허용은 경쟁사 블로그 기준이라 미확인. OSM 데이터라 일본 소규모 가게 커버리지·평점 약함 |
| OpenFreeMap + MapLibre | ❌ 현재 금지 | 키 없음, 요청 제한 없음, SLA 없음. Google Places 와 같이 못 씀. `maplibre-gl` 의존성 추가 필요. MAP LOCK으로 전환 금지 |
| Supabase PostGIS | ⚠️ 자체 데이터가 생기면 | Google 콘텐츠는 저장 불가라 지금은 공간 검색할 데이터가 좌표 캐시뿐 |
| MapTiler 무료 | ❌ | 공식 약관상 무료 플랜은 비상업용. OpenFreeMap 대비 이점 없음 |
| Nominatim (공개 서버) | ❌ | 전체 사용자 합산 초당 1회, 자동완성 금지, 초과 시 IP 차단 |
| OpenStreetMap 공식 타일 | ❌ | 상업·대량 사용 대상 아님 |
| Yahoo! YOLP | ❌ | 2020-10-31 일부 API 종료. 남은 API 범위 미확인, Yahoo JAPAN ID 필요 |
| ODPT | ❌ (지금은) | 자체 경로 탐색을 만들어야 의미가 있음. Google Maps URLs 로 대체. 등록 조건 미확인 |
| Mapbox | 미검토 | 이번에 약관을 확인하지 않음 |

## 개인·비상업 용도일 때 바뀌는 판정 (2026-11-28 추가)
사용자가 확인: 이 앱은 **본인 여행용 비영리 앱**이다. 사용자 1명이라 호출량도 매우 적다.
- **MapTiler 무료** ❌ → ✅: 약관의 "비상업용 한정"에 해당. 단, 할당량을 넘으면 서비스가 멈추고 MapTiler 출처 표기가 필요하다.
- **Nominatim 공개 서버** ❌ → ⚠️: 1명이 쓰는 앱이라 초당 1회 한도는 문제가 없다. 자동완성 금지는 그대로지만 현재 검색 UI는 제출형이라 해당하지 않는다. 앱 이름이 담긴 User-Agent/Referer 와 출처 표기는 필요하다. 장소(가게) 검색 품질은 Google 보다 약하다.
- **Hot Pepper** ⚠️: 상업 이용 여부 걱정이 사라진다. 출처 표기는 여전히 필요하다.
- **바뀌지 않는 것**: Google Places 데이터를 비 Google 지도에 표시하는 금지와, place_id·좌표 외 저장 금지는 상업 여부와 무관하다. 그래서 "지도만 교체"는 여전히 불가.
- 개인 1명 사용량이면 Google 결제 계정을 연결해도 월 무료 사용량 안에 들어갈 가능성이 높다(수치는 Google 콘솔에서 확인, 미확인). 이 경우 가장 적은 작업으로 지금 문제(GetPlace 100회/일, 사진·후기 없음)가 풀린다.

## 권장 순서
1. 지금 구조 유지 + Google 결제 계정 연결 검토 (GetPlace 100회·사진/후기 문제를 코드 변경 없이 해결. 무료 사용량 수치는 Google 콘솔에서 확인)
2. 일본 맛집 보완이 필요하면 Hot Pepper 를 2번째 제공자로 추가 (서버 라우트 경유, 키 숨김)
3. Google 의존을 끊는 전환은 **현재 금지**다. 필요하면 이유·대안·영향도를 보고하고 사용자 승인을 먼저 받은 뒤, 검색 데이터까지 함께 전환하는 별도 작업으로 다룬다.

## 근거 링크
- [Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies) · [Geoapify pricing](https://geoapify.com/pricing) · [MapTiler Cloud terms](https://www.maptiler.com/terms/cloud/) · [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/) · [OpenFreeMap](https://openfreemap.org) · [YOLP 일부 종료 공지](https://map.yahoo.co.jp/blog/2020/02/)
