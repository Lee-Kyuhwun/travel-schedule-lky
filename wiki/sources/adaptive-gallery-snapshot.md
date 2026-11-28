---
title: 적응형 레이아웃 갤러리 스냅샷
type: source
updated: 2026-11-28
sources: [portfolio/adaptive/index.html, portfolio/adaptive/after/metrics.json, portfolio/adaptive/after/check.json, portfolio/adaptive.mjs, portfolio/adaptive-check.mjs]
---

# 적응형 레이아웃 갤러리 스냅샷

2026-11-28 폴더블·대화면 작업의 결과물을 Wiki에서 바로 열 수 있게 보관한 사본이다. 원본은 `portfolio/adaptive/`에 있고, 이 페이지는 그중 **갤러리 HTML·미리보기·측정 JSON**을 고정한다.

## 보관 위치

| 파일 | 내용 |
|---|---|
| [index.html](../artifacts/adaptive/index.html) | Wiki용 갤러리. 9개 viewport 전후, 탐색·보관함·상태 전환·힌지 캡처 |
| `wiki/artifacts/adaptive/thumbs/` | 560px 미리보기 31개 파일(32개 이미지 슬롯, 390 after 중복). 전체 해상도 원본은 HTML의 이미지 링크로 연다 |
| [metrics.json](../artifacts/adaptive/metrics.json) | 9개 viewport의 지도·목록 폭과 문서 overflow |
| [check.json](../artifacts/adaptive/check.json) | 접기/펼치기·지도 확장·재펼침·힌지 측정값 |

전체 해상도 PNG(약 31MB)는 `portfolio/adaptive/{before,after}/`에 그대로 두었다. Wiki에는 7.4MB 미리보기만 두어 지식 베이스를 가볍게 유지하고, HTML의 각 이미지에서 원본을 연다.

## 담긴 화면

- **전후 비교 9쌍**: 320×720, 360×800, 390×844, 600×800, 700×850, 768×1024, 840×720, 1024×768, 1440×900. 원본 갤러리는 6쌍만 보여주지만 Wiki 사본은 9쌍 전부를 표시한다.
- **넓은 화면 탐색**: 600은 시트 240 / 지도 304, 840은 280 / 492, 1024는 307 / 649, 1440은 432 / 936.
- **보관함**: 840은 왼쪽 필터·목록 300 / 지도 496, 390은 기존 모바일.
- **상태 전환**: 390→700 재펼침, 700→840, 지도 확장(492→772), 가로·세로 힌지, 여행 도구.

## 핵심 측정값

| 항목 | 값 | 근거 |
|---|---|---|
| 600×800 지도 면적 | 324×800 = 259,200 | 이전 600×272 대비 **+58.8%** (측정) |
| 840×720 지도 | 491×720 | 이전 420×720 대비 **+16.9%** (측정) |
| 1024×768 지도 | 613×768 | 이전 512×768 대비 **+19.7%** (측정) |
| 1440×900 지도 | 888×900 | 레일 72px 추가로 이전보다 **−9.4%**, 화면의 61.7% (측정) |
| 문서 overflow | 9개 기본 viewport 모두 0 | `scrollWidth - clientWidth` (측정) |
| 접기/펼치기 API 호출 | **0** | `adaptive-check.mjs` (측정) |
| 지도 인스턴스 재생성 | **0** | 동일 인스턴스 비교 (측정) |
| React 커밋 | **0** | DevTools hook (측정) |
| CLS | **0** | layout-shift observer (측정) |
| 레이아웃 전환 | **34.6–40.4ms** | 2회, 2 rAF까지의 상한 (측정) |
| 지도 확장 | 492→772px | 목록 스크롤·검색어·카메라 유지 (측정) |

브레이크포인트 선정 이유, 상태 보존 방식, 조사 근거는 [폴더블·대화면 적응형 레이아웃](../concepts/adaptive-foldable-layout.md)에 있다. 장소 탐색과 보관함 동작은 [지도 장소 카드·검색](../features/map-place-card-and-search.md), [보관함과 지도 연동](../features/vault-map.md)을 본다.

## 재생성

원본 갤러리와 측정값은 다음 명령으로 다시 만든다. 개발 서버가 `127.0.0.1:3010`에서 실행 중이어야 한다.

```sh
OUT=portfolio/adaptive/after node portfolio/adaptive.mjs
node portfolio/adaptive-check.mjs
```

Wiki 사본의 HTML은 원본 갤러리를 복사한 뒤 전체 해상도 링크를 `portfolio/`로 돌리고, viewport 9쌍을 모두 표시하도록 `labels`를 확장한 것이다. 미리보기는 560px로 줄였다.

## 한계

- 실제 Galaxy Z Fold 기기는 없다. 힌지는 Chrome CDP `Emulation.setDisplayFeaturesOverride`로 주입했고, 물리 힌지 두께·접는 각도·실제 Chrome Android `env()` 값은 검증하지 못했다.
- Google Places 일일 한도가 소진되어 실제 검색 결과·장소 추가 흐름은 빈 결과/오류 상태로만 확인했다.
- 마지막 재검증 중 Google Maps JavaScript 2D Demo Key 일일 할당량도 소진되어 지도가 부분 타일 후 오류 상태가 됐다. 600×800의 정상 지도 캡처는 소진 전에 찍은 것이며, 현재 지도 오류가 보이면 표준 결제 키가 필요하다.
- 주요 조작은 48px 이상으로 넓혔지만 일부 보조 칩·버튼은 40–44px다. “모든 터치 영역 48px”라고 주장하지 않는다.
