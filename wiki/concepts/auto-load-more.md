# 더 보기 자동 불러오기 (무한 스크롤)

2026-12-06 사용자 요청: "모든 곳에 더보기 안눌러도 스크롤 내리면 자동으로 데이터 나오게".

## 결정
- 공통 컴포넌트 `MoreButton`(`src/ui/index.tsx`): 버튼이 IntersectionObserver 로 화면(아래 200px 여유)에 들어오면 `onMore` 를 자동 호출한다. 버튼은 그대로 남겨 키보드·스크린리더·IntersectionObserver 미지원 환경에서 직접 누를 수 있다(접근성).
- 관찰자는 버튼이 있는 동안 하나만 둔다 → 버튼이 화면에 **들어오는 순간**에만 불러온다. 붙인 뒤에도 계속 보이면 다시 부르지 않는다.
  - **함정(실측)**: 처음엔 표시 개수가 바뀔 때마다 다시 관찰했는데, 행 이미지가 로드되기 전엔 행이 짧아 버튼이 계속 보이는 상태라 교토 맛집 171곳을 스크롤 없이 연쇄로 모두 불러왔다(E2E `gourmet-list` 실패로 발견). 진입 시점에만 불러오게 바꿔 해결.
- `disabled`(API 불러오는 중)에는 관찰하지 않아 중복 요청이 없다.
- 가로 레일(`.discover-rail`, `KansaiGourmetGuide` 탭 목록)은 버튼이 늘 화면에 남아 자동이 의미 없어 수동 버튼 유지.
- 새 색상·스타일 없음: 각 자리의 기존 클래스(`btn`, `th-more`, `discover-more`, `pd-picks-more`)를 그대로 넘긴다.

## 적용 위치
- `JapanShopping.tsx` 상품 30개씩, `TripHome.tsx` 목록·실시간 맛집, `KansaiGourmetGuide.tsx` 2곳(가로 레일 제외), `KansaiSpotGuide.tsx`, `TripDiscovery.tsx` 섹션·랭킹 더 보기와 '검증된 다음 20곳 불러오기'(API 다음 페이지), `PlaceDetail.tsx` 근처 맛집 '더보기'(접기는 수동).
- 지도 검색 결과 시트(`Sheet.tsx`)는 이미 스크롤 끝 자동 불러오기가 있었다.

## 일부러 자동화하지 않은 것
- 섹션 머리의 '전체보기 N' 토글(`TripDiscovery`, `SnsTrend`, `TripHome` 섹션): 섹션을 여는 선택이라 스크롤만으로 모든 섹션이 펼쳐지면 탐색이 어려워진다.
- '편의점 상품 더 보기'(다른 화면으로 이동), 일정 행의 '더보기' 메뉴.

관련: [디자인 시스템](../../DESIGN.md), [SNS 트렌드](sns-trend-discovery.md)

## 검증
- E2E desktop·mobile: `gourmet-list`(스크롤 시 20→40, 버튼 클릭 없이), `kansai-gourmet`, `kansai-spots`, `japan-shopping`, `discovery-pagination`, `place-detail-nearby` 18/18 통과.
