---
title: 첨부 간사이 맛집 목록
type: feature
updated: 2026-12-03
sources: [src/kansaiGourmet.json, src/kansaiGourmet.ts, src/KansaiGourmetGuide.tsx, src/kansaiGourmet.test.ts, src/TripHome.tsx, src/lib/database.types.ts, supabase/manual/kansai_gourmet_catalog.sql, tests/kansai-gourmet-rls.test.ts, tests/e2e/kansai-gourmet.spec.ts]
---

# 첨부 간사이 맛집 목록

2026-12-03 수정: 이 데이터가 기존 추천 피드의 여섯 탭과 별도 버튼에만 연결돼 있어 `믿고 가는 맛집`에서 바로 보이지 않았다. 같은 탭 블록의 첫 `추가 맛집` 탭을 기본으로 열어 현재 도시의 목록·검색·음식 필터를 바로 보여준다. 기존 현지인·한국인·대기·선정·가성비·지역 음식 탭은 그대로 두고, 확인되지 않은 분류에 첨부 항목을 섞지 않는다. 목록은 기존 DB 조회와 정적 대체 경로를 재사용한다.

화면 검증: 데스크톱·모바일에서 오사카 310·교토 171·나라 62곳, 기존 탭 전환, 빈 DB·오류 시 정적 대체와 재시도, 검색·원본 링크를 확인했다. 320/390/673/841/1024/1280/1440/2560px 가로 넘침 0, 390/1280px의 탭 영역 axe WCAG 2.2 AA 위반 0. 2026-12-03 분리 스냅샷의 `npm run check` 295개·`npm run build` 통과, 두 기능의 데스크톱·모바일 Playwright 6/6 통과. 실기기·운영 배포는 미확인이다.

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
