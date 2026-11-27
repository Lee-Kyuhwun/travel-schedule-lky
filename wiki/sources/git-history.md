---
title: git 이력 요약
type: source
updated: 2026-11-27
sources: [git log]
---

# git 이력 요약 (2026-11-16 ~ 2026-11-25, 병합 제외 7건)

| 날짜 | 커밋 | 내용 | 위키 |
|---|---|---|---|
| 11-16 | `5b7bbe3` | Initial commit (Vercel 템플릿, Vite SPA 기반) | [개요](../overview.md) |
| 11-16 | `9512b63` | Supabase 인증·DB 영구 저장: 로그인, proxy, 11개 테이블 + RLS + RPC 2개, store DB 동기화, 국가·보관함 메모·컬렉션 추가, 단위/RLS/E2E 테스트, ERD 문서. `Sheet.tsx` 의 JSX 안 `//` 주석이 화면에 보이던 버그 수정 | [데이터 모델](../concepts/data-model-and-rls.md), [동기화](../concepts/optimistic-sync.md) |
| 11-16 | `1fed483` | 지도 장소 상세 카드, 검색 범위 확장, 일정 일괄 삭제, 타베로그 링크 개선 | [지도 카드·검색](../features/map-place-card-and-search.md) |
| 11-17 | `6173ae3` | 지도 카드에서 바로 일정 추가, 목록 요약, 보관함 일괄 삭제, 방문·체류 시간 입력 제거 | [지도 카드·검색](../features/map-place-card-and-search.md), [꾹 눌러 삭제](../features/long-press-select-delete.md) |
| 11-17 | `6139aba` | 꾹 눌러 선택 삭제, 삭제 확인 단계 제거, 가게 설명 한국어화 | [꾹 눌러 삭제](../features/long-press-select-delete.md), [한국어화](../features/korean-translation.md) |
| 11-25 | `7e4b4d9` | 사올 것 리스트(사진·수량·검색), `shopping_items` 마이그레이션 | [사올 것](../features/shopping-list.md) |
| 11-25 | `84db17d` | 편명으로 항공사 이름·비행 시간 표시 | [항공 정보](../features/flight-info.md) |

`feat/supabase-persistence` 브랜치를 `main` 에 4번 병합했다(PR #1 포함). 커밋 작성 도구: `9512b63` 은 Claude, 이후 `1fed483`~`84db17d` 는 Codebuff (커밋 메시지 푸터 기준).
