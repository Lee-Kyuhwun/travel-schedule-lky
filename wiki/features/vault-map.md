---
title: 보관함과 지도 연동
type: feature
updated: 2026-11-28
sources: [src/Vault.tsx, src/Sheet.tsx, src/SearchControls.tsx, src/GoogleMap.tsx, src/MapView.tsx, src/App.tsx, src/Editor.tsx, src/googleUsage.ts, src/styles.css]
---

# 보관함과 지도 연동

`#/vault` 화면(`src/Vault.tsx`). 홈·여행 편집의 **보관함** 버튼으로 들어간다. 뒤로 가면 마지막으로 연 여행으로 돌아간다.

## 구성
- **카테고리 칩**: 전체 + `CATS` 9종(음식점·카페·술집·빵집·쇼핑·마트·관광·숙소·공항). 컬렉션이 있으면 컬렉션 칩도 함께 보여준다.
- **지도**: 저장한 장소를 `GoogleMap` 의 `results` 로 넘겨 카테고리 아이콘 마커로 표시한다. `cluster` prop 을 켜면 확대 수준에 따라 묶인다.
- **목록**: 이름(한국어)·카테고리·주소·평점·내 메모. 누르면 지도 중심이 그 장소로 이동하고 상세 카드가 열린다.
- **상세**: `PlaceDetail` 재사용. `저장됨` 버튼을 누르면 보관함에서 빠지고(상세도 닫힘), 목록·지도 마커가 같은 렌더에서 사라진다. 상세는 지도 위쪽에 띄워 Google 로고·저작권(하단)을 가리지 않는다.
- 빼기는 `update()` 로 상태를 바꾸므로 0.4초 뒤 DB 저장 경로를 그대로 탄다 → 다른 기기와도 동기화된다.

## 넓은 화면 (2026-11-28)
- 모바일은 기존처럼 지도 → 필터 → 목록 순서다. `.vault-body` 안에서 지도와 `.vault-side`를 세로로 쌓는다.
- ≥840px는 `grid-template-columns: clamp(300px, 36%, 460px) minmax(0, 1fr)`로 **왼쪽 필터·목록 / 오른쪽 지도** 2단이 된다. 보관함 화면 높이는 `100dvh`이고 왼쪽 목록만 독립 스크롤한다.
- 840×720 측정: 왼쪽 300px, 지도 496px, 문서 가로 overflow 0. 목록 `overflow-y: auto`.
- 카테고리·컬렉션 칩은 모바일에서도 가로 스크롤 대신 줄바꿈해 마지막 칩이 잘리지 않게 했다.
- 상세 카드는 2단에서 지도 오른쪽 위에 `min(380px, 100% - 24px)`로 뜬다.

## 클러스터링
- 외부 라이브러리(`@googlemaps/markerclusterer`)를 넣지 않고 `GoogleMap.tsx` 안에서 격자 방식으로 묶는다.
- 한 칸 크기 = `112.5 / 2^zoom` 도(약 80px). 같은 칸에 2개 이상이면 개수 마커(`.clust`)를 그리고, 누르면 중심으로 이동 + 줌 2단계 확대.
- `zoom_changed` 리스너로 확대 수준을 상태에 두고, **줌이 바뀔 때만** 마커를 다시 그린다.

## 조회 시점 (2026-11-27)
- 여행 편집 화면에 진입했다는 이유로 `state.vault` 전체를 `ensure()`하지 않는다. 일정·숙소만 조회한다.
- `VaultScreen` 또는 하단 시트의 보관함 탭(`VaultView`)을 **실제로 열 때** 저장 장소의 Place ID를 조회한다. 그래서 보관함 10곳이 있는 여행을 열기만 하면 GetPlace 0회다.
- 목록에서 선택하거나 지도 마커를 바꾸는 것만으로 상세를 다시 조회하지 않는다. 상세 카드는 `useDetail` 로 열릴 때만 요청한다.

## 주의
- 카테고리는 저장하지 않는다(Google 데이터 비저장 원칙). `usePlaces()` 캐시에서 실시간으로 읽어 거른다 → [Google 장소 데이터 규칙](../concepts/google-places-policy.md).
- 전체 사용량·한도는 [Google API 사용량 보호](../concepts/google-api-usage-guard.md).
- 보관함이 비었거나 필터 결과가 없으면 각각 다른 빈 상태 문구를 보여준다.
