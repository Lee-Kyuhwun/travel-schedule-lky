# PINLOG Design System Proposal

## 원칙

PINLOG는 여행자가 `발견 → 저장 → 일정 추가 → 지도 확인`을 한 방향으로 반복하는 서비스다. 화면마다 새 패턴을 만들지 말고 이 루프를 중심으로 정보 계층을 고정한다. 트리플에서 참고할 것은 브랜드가 아니라 지도와 일정의 연결, 추천의 맥락성, 다음 행동을 짧게 만드는 구조다.

## 토큰 제안

```css
:root {
  --color-primary: #2f80ed;
  --color-primary-strong: #1769d1;
  --color-ink: #111827;
  --color-muted: #6b7280;
  --color-surface: #ffffff;
  --color-subtle: #f5f7fb;
  --color-border: #e5e7eb;
  --color-success: #16834b;
  --color-danger: #c62828;
  --radius-sm: 8px;
  --radius-md: 14px;
  --radius-lg: 22px;
  --space-1: 4px; --space-2: 8px; --space-3: 12px;
  --space-4: 16px; --space-5: 20px; --space-6: 24px;
  --space-8: 32px; --space-10: 40px;
  --shadow-card: 0 2px 12px rgb(17 24 39 / 8%);
}
```

글자 크기는 body 16px/1.5, 보조 13~14px, 페이지 제목 32~40px, 카드 제목 17~20px를 기준으로 한다. 색만으로 상태를 전달하지 말고 아이콘/텍스트/outline을 함께 사용한다. 본문 대비는 WCAG AA를 목표로 한다.

## 컴포넌트 규칙

`Button`은 primary/secondary/ghost/danger를 두고 높이 44px 이상으로 통일한다. `PlaceCard`는 사진, 장소명, 지역·카테고리, 근거/가격, 저장, 일정 추가 순서로 고정한다. `ScheduleItem`은 날짜·순서·시간·장소·다음 이동 정보·더보기로 구성한다. 저장 상태는 `저장`/`저장됨`을 텍스트로 노출한다.

모달보다 바텀시트를 우선한다. 날짜 이동·일정 추가·필터는 바텀시트로 열고, 닫혀도 스크롤 위치를 보존한다. 토스트는 저장/추가 성공에 사용하고 오류는 토스트만으로 끝내지 않는다.

## 레이아웃

- 홈: 최대 1200px, 상단 여행 CTA, 최근 여행, 추천 미리보기.
- 탐색: 데스크톱 3열 카드 그리드, 섹션 앵커/탭을 sticky로 유지.
- 일정: 데스크톱 좌측 일정 패널 360~440px + 우측 지도 flex 영역. 지도 실패 시 패널이 전체 폭을 사용할 수 있어야 함.
- 모바일: 상단 검색과 날짜 탭을 고정하고 `리스트/지도` segmented control로 전환.
- Fold 펼침: 720~840px에서는 2열을 사용하되 360~430px의 모바일 규칙을 재사용하지 않는다. 패널 최소 320px, 지도 최소 360px를 보장한다.

## 상태 규칙

모든 비동기 영역은 loading skeleton, empty, error, success 상태를 갖는다. 지도 오류는 재시도·목록 계속·외부 지도 열기를 제공한다. 검색 결과 없음은 검색어 수정, 카테고리 초기화, 주변 추천을 제시한다. 이미지 실패는 대체 배경과 장소 아이콘을 사용한다.

## 측정해야 할 것

LCP < 2.5s, CLS < 0.1, INP < 200ms를 목표로 삼되 실제 측정 전에는 성과로 보고하지 않는다. 카드 이미지에는 width/height 또는 aspect-ratio를 지정하고, 지도 초기화는 화면 진입 시 1회로 제한하며 도시/카테고리 변경 시 요청을 디바운스한다.
