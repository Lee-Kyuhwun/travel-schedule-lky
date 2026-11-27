---
title: 사올 것 리스트
type: feature
updated: 2026-11-27
sources: [7e4b4d9, supabase/migrations/20261125120000_shopping.sql, src/image.ts, src/Sheet.tsx]
---

# 사올 것 리스트

여행별 쇼핑 품목을 **사진·수량**과 함께 저장하고 검색해서, 매장에서 같은 물건을 쉽게 찾게 하는 기능. 준비물(`checklist_items`)과 의미가 달라 별도 테이블 `shopping_items` 를 쓴다.

## 데이터
- 컬럼: `text`(1~200자), `done`, `qty`(1~999, 선택), `image`(선택), `position`.
- `image` 는 브라우저에서 줄인 **data URL** 을 400000자 이하로 그대로 보관한다. 로컬 스택이 `storage-api` 를 끄고 돌기 때문에 파일 저장소를 쓰지 않았다 → [데이터 모델](../concepts/data-model-and-rls.md)
- RLS: 부모 여행 소유자만 접근 (다른 자식 테이블과 같은 규칙).

## 사진 축소 (`src/image.ts`)
긴 변 640px JPEG, 품질 0.72 로 줄인다. `createImageBitmap(file, { imageOrientation: 'from-image' })` 로 EXIF 회전을 반영해 세로 사진이 눕지 않게 하고, 지원하지 않으면 object URL + `<img>` 로 폴백한다.

## UI
`Sheet.tsx` 안에 추가(약 +124줄): 사진 업로드, 수량 입력, 검색. 항목 삭제는 [꾹 눌러 선택 삭제](long-press-select-delete.md) 와 별개다(미확인: 쇼핑 항목에 적용 여부).

## 관련 변경
`src/logic.ts` 모델과 `validateState`, `src/lib/db.ts`, `src/lib/database.types.ts`, `tests/rls.test.ts`, `src/lib/db.test.ts` 도 함께 바뀜.
