---
title: 항공사 이름·비행 시간
type: feature
updated: 2026-11-27
sources: [84db17d, src/flight.ts, src/flight.test.ts]
---

# 항공사 이름·비행 시간

편명과 공항 코드만으로 항공권 목록과 일정의 예약 줄에 **항공사 이름**과 **비행 시간**을 덧붙여 보여준다. 저장 구조는 그대로(편명·공항·날짜·시각만 저장)이고 표시용 계산이다. UI 는 `Sheet.tsx`(항공권 목록), `Editor.tsx`(일정 예약 줄).

## 동작 (`src/flight.ts`)
- `airlineName(no)`: 편명 앞 2글자(IATA, 공백 제거·대문자)를 `AIRLINES` 표에서 찾는다. 표에 없으면 `undefined` → 편명만 표시.
- `flightMinutes(f)`: `AIRPORT_TZ` 표에서 출발·도착 공항의 IANA 시간대를 찾아 현지 시각을 UTC 로 바꿔 뺀다. `Intl.DateTimeFormat` 으로 오프셋을 구하므로 서머타임을 반영한다. 오프셋을 두 번 보정해 DST 경계에서도 어긋나지 않게 했다.
- `flightDuration(f)`: `1시간 45분` 형태 문자열.

## 표시하지 않는 경우
- 공항이 `AIRPORT_TZ` 에 없을 때 (시간대를 모르므로)
- 날짜·시각 형식이 이상할 때
- 결과가 0분 이하이거나 30시간 이상일 때 (날짜 입력 실수로 간주)

## 유지보수 메모
- 새 항공사·공항은 표에 한 줄 추가하면 된다. 목록은 한국·일본·중국권·동남아·중동·미주·유럽·오세아니아 위주.
- 테스트: `src/flight.test.ts` (`npm test` 에 포함).
- 데이터 모델: `flights` 테이블 → [데이터 모델](../concepts/data-model-and-rls.md)
