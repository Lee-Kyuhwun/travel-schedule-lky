---
title: PINLOG 개요
type: overview
updated: 2026-11-29
sources: [README.md, docs/adr-0001-nextjs-supabase.md, docs/database.md, package.json, src/lib/placeCoordCache.ts, supabase/migrations/20261127134000_google_place_coords.sql, supabase/migrations/20261129120000_discovery_pipeline.sql, src/discoveryBuild.ts, src/discoveryOsm.ts, src/discoverySocial.ts, src/SnsTrend.tsx, scripts/collect-discovery.mjs, scripts/collect-social.mjs]
---

# PINLOG — 지도 기반 여행 일정 편집 · 장소 탐색

지도에서 장소를 찾아 일차별 일정으로 편성하는 여행 계획 앱. 여행·일정·보관함은 로그인한 계정에 저장되어 어느 기기에서든 복원된다.

## 기술 스택
- Next.js 16 (App Router, Turbopack), React 19, TypeScript. 화면은 전부 클라이언트 렌더(`src/app/ClientApp.tsx` → 기존 SPA)
- Supabase: Postgres + Auth(이메일·비밀번호) + RLS. 브라우저가 Supabase 를 직접 호출하고 권한은 RLS 가 강제한다 → [데이터 모델·RLS](concepts/data-model-and-rls.md)
- Google Maps JavaScript API + Places API (New) → [Google 장소 데이터 규칙](concepts/google-places-policy.md) · [사용량 보호](concepts/google-api-usage-guard.md)
- 서버 API 는 `src/app/api/v1/*`(`health`, `translate`, `place-link`, `place-image`, `city-image`, `hotpepper`, `discovery`) → [번역](features/korean-translation.md) · [공유 링크](features/maps-link-import.md) · [발견 파이프라인](concepts/recommendation-pipeline.md)
- 외부 npm 의존성은 `next`, `react`, `@supabase/*` 뿐. 검증용으로 Zod 를 쓰지 않는다(`validateState` 와 DB 제약이 같은 일을 함)
- 개발 규칙은 Ponytail v5.3.3 Full 모드 → [규칙과 코드베이스 정리](concepts/ponytail-development-rules.md)
- 모든 개발 작업은 Phase 1~5(분석·설계·구현·검증·리뷰)와 Wiki 기록 규칙을 따른다 → [개발 작업 절차](concepts/development-workflow.md)
- Google 장소 좌표는 정책상 허용된 필드만 L2 캐시 → [좌표 DB 캐시](concepts/google-place-cache.md)

## 실행·검증
| 명령 | 내용 |
|---|---|
| `npm run dev` | 개발 서버 (포트 3000) |
| `npm run db:start` | 로컬 Supabase (Docker). `storage-api` 등은 끄고 띄운다 |
| `npm run check` | `tsc --noEmit` + 단위 테스트 |
| `npm test` | `node --test` : logic·optimizer·flight·db + usage·requestCache·placeCoordCache·mapsLink·discovery·discoverySocial 등 (164개) |
| `npm run bench:optimizer` | 4/5/10/20/30/50/100곳·9시나리오 동선 최적화 정확성/성능 벤치마크 |
| `npm run test:rls` | 실제 DB 에 사용자 A·B 를 만들어 RLS 검증 (`tests/rls.test.ts`) |
| `npm run test:e2e` | Playwright 데스크톱+모바일 (`tests/e2e/flow.spec.ts`, `trip-discovery.spec.ts`) |
| `npm run design:check` | 디자인 토큰·임의 색상·중복 컴포넌트·문서 거버넌스 검사 |
| `npm run design:visual` | 로그인 화면 320~2560 Visual Regression |
| `npm run wiki:check` | 코드 변경에 위키 로그가 따라왔는지 검사 → [SCHEMA](SCHEMA.md) |

## 코드 지도
| 경로 | 역할 |
|---|---|
| `src/logic.ts` | 순수 로직·데이터 모델·가져오기 검증 (`validateState`) |
| `src/store.ts` | 상태 + DB 동기화 → [동기화](concepts/optimistic-sync.md) |
| `src/lib/db.ts` | 데이터 접근 계층 (조회 조립, 변경분 저장) |
| `src/proxy.ts` | 세션 갱신 + 비로그인 차단 (Next 16 의 옛 middleware). 공개 경로: `/login`, `/auth`, `/share`, `/api/v1/health`, manifest·SW·icons |
| `src/places.ts`, `GoogleMap.tsx`, `MapView.tsx` | 장소 제공자, 지도 |
| `src/lib/mapsLink.ts`, `src/lib/mapsLinkFetch.ts`, `src/app/api/v1/place-link/route.ts`, `src/mapsLinkClient.ts` | Google Maps URL 파서·SSRF 방어 리다이렉트·링크 힌트 API·Place ID/이름 확인 |
| `src/LinkImport.tsx`, `src/lib/share.ts`, `src/app/share/page.tsx`, `src/app/PwaRegister.tsx` | 링크 입력 UI, 공유 URL 저장·착륙, PWA 서비스워커 등록 |
| `src/usageLimits.ts`, `googleUsage.ts`, `lib/requestCache.ts`, `Usage.tsx` | 70/90/100 판정, Supabase 원자 예약·폴백, 요청 병합, `#/usage` 모니터 |
| `src/lib/placeCoord.ts`, `src/lib/placeCoordCache.ts` | 허용된 place_id/lat/lng만 30일 L2 캐시, batch read/write |
| `src/Editor.tsx`, `Sheet.tsx`, `SearchControls.tsx`, `App.tsx`, `Cover.tsx` | 화면 (편집·하단 시트·공용 검색/카테고리·홈·표지) |
| `src/optimizer.ts`, `OptimizeDialog.tsx` | 하루 동선 순수 재배치 엔진·모달 (전수/Held-Karp/휴리스틱, 3모드, 고정·숙소 경계) |
| `src/flight.ts`, `image.ts`, `translate.ts`, `Hold.tsx`, `exportImage.ts` | 항공 표시·사진 축소·번역·꾹 누르기·이미지 저장 |
| `DESIGN.md`, `src/design-tokens.css`, `src/ui-system.css`, `src/ui/index.tsx` | UI 단일 기준, CSS Variables 토큰, 공통 프리미티브·화면 스타일 → [디자인 시스템](features/design-system.md) |
| `src/PlaceDetail.tsx`, `placeName.tsx` | 장소 상세(사진 갤러리·저장/일정/길찾기), 장소명 한국어 표시 |
| `src/Vault.tsx`, `src/Explore.tsx`, `cities.ts` | 보관함 지도 화면, 여행 탐색 홈·도시 상세, 도시 카탈로그 |
| `src/TripHome.tsx`, `src/TripDiscovery.tsx`, `src/SnsTrend.tsx`, `src/discoveryBuild.ts`, `src/discoveryOsm.ts`, `src/discoverySocial.ts`, `src/lib/discovery.ts` | 여행 홈, DB 발견 피드·6탭·SNS NOW·전체보기, OSM·SNS 파싱·점수 |
| `scripts/{seed,collect,derive,curate,report}-discovery.mjs`, `scripts/collect-social.mjs` | OSM·SNS 수집, 근거 재계산·수동 큐레이션·리포트 |
| `supabase/migrations/` | 스키마·RLS·RPC (`..._init.sql`, `..._shopping.sql`, `..._google_usage*.sql`, `..._google_place_coords.sql`, `..._discovery*.sql`) |

## 기능 페이지
- [디자인 시스템 — 트리플 기반 UI/UX](features/design-system.md)
- [트리플 UI/UX 레퍼런스 분석](concepts/triple-ui-reference.md)
- [지도 장소 카드·검색](features/map-place-card-and-search.md)
- [일정 장소 일차 이동](features/itinerary-day-move.md)
- [구글 지도 공유 링크로 장소 추가](features/maps-link-import.md)
- [꾹 눌러 선택 삭제](features/long-press-select-delete.md)
- [일본 편의점 도감과 사올 것 연동](features/convini-guide.md)
- [사올 것 리스트](features/shopping-list.md)
- [항공사 이름·비행 시간](features/flight-info.md)
- [가게 설명 한국어화](features/korean-translation.md)
- [숙소 여러 일차 표시](features/stay-multi-day.md)
- [장소 상세 카드와 사진 갤러리](features/place-detail-and-gallery.md)
- [보관함과 지도 연동](features/vault-map.md)
- [여행 탐색 홈과 도시 상세](features/explore-home.md)
- [동선 최적화](concepts/itinerary-optimization.md)
- [여행 홈](features/trip-home.md)
- [지속 수집·검증 맛집 추천 파이프라인](concepts/recommendation-pipeline.md)
- [SNS 트렌드 장소 발견·갱신](concepts/sns-trend-discovery.md)
- [Google API 사용량 보호·모니터링](concepts/google-api-usage-guard.md)

변경 이력은 [git 이력 요약](sources/git-history.md), 알려진 문제는 [issues](issues.md).
