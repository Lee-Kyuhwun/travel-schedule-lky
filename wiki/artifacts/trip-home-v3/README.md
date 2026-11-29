# 여행 홈 콘텐츠 IA 재설계 전후 (2026-11-29)

로컬 Next.js 개발 서버(`http://127.0.0.1:3010`), 로컬 Supabase(`127.0.0.1:54321`), Claude 앱 내장 브라우저에서 같은 `오사카 2026` 여행(장소 5곳)을 열었다. 내장 브라우저 창이 작아 큰 폭 캡처는 축소돼 저장됐다(CSS 폭은 표기대로 에뮬레이션).

| 화면 | 개선 전 | 개선 후 |
|---|---|---|
| 모바일 375 × 812 | [첫 화면](before-mobile.jpg) | [첫 화면](after-mobile.jpg) · [맛집 탭](after-mobile-tabs.jpg) |
| 폴더블 690 × 900 | [첫 화면](before-foldable.jpg) | [맛집 탭 2열](after-foldable-tabs.jpg) · [이미지 그리드 3열](after-foldable-grid.jpg) |
| 데스크톱 1440 × 900 | [첫 화면](before-desktop.jpg) | [첫 화면](after-desktop.jpg) · [지금 뜨는 2열](after-desktop-trend.jpg) |

[상세(GetPlace 한도 소진 상태)](after-detail-quota.jpg) · [2일차 추가 완료](after-add-day2.jpg)

- 개선 전: 같은 무게의 섹션 19개가 한 줄로 이어지고, 1곳짜리 섹션(대기·타베로그)도 섹션 하나를 차지했다. 모바일 전체 높이 11,145px.
- 개선 후: 질문형 머리 → 주제 바로가기 → 챕터 5개. 진입 시 첫 챕터만 렌더(모바일 6,828px), 끝까지 스크롤하면 모바일 11,003px·690px 8,429px(전 9,474)·1440px 8,166px(전 8,861). 편의점 도감(다른 작업, 약 2,460px)이 포함된 값이다.
- 세 폭 모두 가로 넘침 0. 진입 시 Google 요청 0건, `/api/v1/city-image` 0건(위키 사진은 스크롤로 보일 때만 요청).
