# LLM Wiki 로그

append-only. 항상 맨 아래에 추가한다. 형식은 [SCHEMA](SCHEMA.md#logmd-형식) 참고.
최근 5건: `grep "^## \[" wiki/log.md | tail -5`

## [2026-11-27] setup | LLM Wiki 도입
- `wiki/SCHEMA.md`, `index.md`, `log.md` 생성. 3층(raw / wiki / schema) 구조와 ingest·query·lint 절차 정의
- `AGENTS.md`, `CLAUDE.md`, `FREEBUFF.md` 에 "작업 후 위키 기록 필수" 규칙 추가
- `.githooks/pre-commit` + `npm run wiki:check`: 코드 변경 커밋에 로그 항목이 없으면 차단 (Freebuff 자동 갱신 강제용)
- 근거: 사용자 요청 (2026-11-27)

## [2026-11-27] ingest | 지금까지의 작업 백필 (git 이력 12건, docs/, 소스)
- 새 페이지: overview, issues, features/{map-place-card-and-search, long-press-select-delete, shopping-list, flight-info, korean-translation}, concepts/{data-model-and-rls, optimistic-sync, google-places-policy}, sources/git-history
- 발견한 문제 → issues.md: README 낡음(`src/demo.ts` 없음), `docs/database.md` 에 `shopping_items` 누락, `visit_time`·`stay_minutes` 컬럼 미사용 가능성, gtx 비공식 엔드포인트 의존
- 근거: `5b7bbe3`..`84db17d`, `docs/database.md`, `docs/adr-0001-nextjs-supabase.md`, `src/flight.ts`, `src/translate.ts`, `src/Hold.tsx`, `src/image.ts`, `supabase/migrations/*`
- 테스트·빌드는 다시 돌리지 않음

## [2026-11-27] ingest | 숙소 다중 일차·장소 상세·보관함 지도·여행 탐색
- 바꾼 것: ① 숙소를 여러 일차(연속/비연속)에 표시하고 체크인~체크아웃으로 자동 선택(`stays.day_indexes`, save_trip 갱신) ② 장소명 한국어 우선 + 현지 원문 병기 ③ 장소 상세 카드에 사진 스와이프 갤러리·출처 표기·기본 이미지·길찾기 ④ 보관함 지도를 카테고리 필터·클러스터·선택 동기화로 구현 ⑤ 여행 지도 첫 진입 위치 규칙 ⑥ 여행 탐색 홈·도시 상세(`#/explore`, `#/city/<id>`)
- 건드린 페이지: features/stay-multi-day, features/place-detail-and-gallery, features/vault-map, features/explore-home, concepts/place-names-ko, concepts/map-initial-view, index, overview
- 근거: supabase/migrations/20261127120000_stay_days.sql, src/logic.ts, src/Sheet.tsx, src/Editor.tsx, src/PlaceDetail.tsx, src/Vault.tsx, src/Explore.tsx, src/cities.ts, src/placeName.tsx
