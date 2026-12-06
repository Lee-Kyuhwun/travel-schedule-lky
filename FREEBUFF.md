# FREEBUFF.md — PINLOG

Freebuff(Codebuff)로 작업할 때의 지침. 지도 기반 여행 일정 앱 (Next.js 16 + React 19 + TypeScript + Supabase). 프로젝트 지식은 `wiki/` 에 있다.

## [MAP ARCHITECTURE LOCK] — 최우선 제약조건

Google Maps JavaScript API가 기본이자 유일한 대화형 지도 Provider다. `AGENTS.md`의
[MAP ARCHITECTURE LOCK] 8개 규칙이 모든 디자인·성능·비용·리팩토링·장애 대응·자율 개선보다
우선한다. MapLibre·OpenFreeMap·Leaflet·OSM 래스터로 자동 전환하거나(예외: Google 실패 시 `FallbackMap` 대체 지도, 2026-12-06 승인) 주변 POI 자동 조회·표시를
추가하지 않는다. Provider나 지도 핵심 UX 변경은 이유·대안·영향도를 보고하고 사용자 승인을 먼저 받는다.
`npm run map:check`가 자동 검사하며 `npm run check`에 포함된다. 보호 파일 변경은 승인 후
`npm run map:lock`으로 지문을 갱신한다(실수 방지 장치이며 완전한 보안 경계는 아니다).
Freebuff가 읽는 이 파일과 `AGENTS.md`가 충돌하면 `AGENTS.md`를 따른다.

## Ponytail 개발 규칙 — Full 모드

Ponytail **v5.3.3** (`96608e078b2d5ea607c5c3b8b5a54d1c1fba6846`, MIT) 원문을 `docs/ponytail/upstream/` 에 두고 쓴다.
Freebuff는 slash-command host가 아니므로 명령 대신 원문 절차를 따른다.
작업 전 [`upstream/AGENTS.md`](docs/ponytail/upstream/AGENTS.md), 진단·리뷰·부채 정리에는 해당 `upstream/skills/*/SKILL.md` 를 읽는다.
적용 방식·업데이트는 [`docs/ponytail/UPSTREAM.md`](docs/ponytail/UPSTREAM.md).

- 기본 모드는 **Full**이며 원문을 요약해 대체하지 않는다.
- 새 코드 전에 필요성 → 기존 재사용 → 언어/프레임워크 기본 기능 → 설치된 라이브러리 → 더 단순한 구현 순으로 검토한다.
- 충돌 시 보안, 데이터 호환성, 기존 기능, 접근성, Java 학습용 주석을 우선하고 `wiki/issues.md` 에 적는다.

## UI/UX 디자인 시스템 — 모든 UI 작업에 적용

단일 기준은 [`DESIGN.md`](DESIGN.md), 구현 기준은 `src/design-tokens.css`·`src/ui-system.css`·
`src/ui/index.tsx`다. Freebuff·다른 AI 모델·도구와 무관하게 적용한다.

- 모든 UI 작업 전에 `DESIGN.md`를 읽고 기존 토큰·공통 컴포넌트를 우선 사용한다.
- 사용자 승인 없이 새 색상·스타일·컴포넌트 규칙을 도입하지 않는다. 기능 추가를 이유로 전체 디자인을 바꾸지 않는다.
- `npm run design:check`, 타입·단위 테스트·빌드, 필요한 Visual Regression(320~2560px)과 axe-core WCAG 2.2 AA 검사를 통과해야 완료다.
- 디자인 시스템과 충돌하는 변경은 완료로 처리하지 않는다. 자세한 규칙과 예외는 `AGENTS.md`와 `DESIGN.md` §8을 따른다.

## 개발 작업 절차 — 모든 작업에 적용

`AGENTS.md`의 「적용 범위와 우선순위」·「Context Engineering」·「작업 난이도별 실행 전략」·
「Ponytail 개발 규칙」·「개발 작업 절차 — Phase 1~5」·「도구와 Subagent 활용」·
「코드 품질」·「성능·비용」·「안전한 작업」·「완료 기준과 최종 응답」을 그대로 따른다. 요약:

- 코드 수정 전 `npm run ecc:router`로 ECC 스킬을 찾고 선택된 `SKILL.md`를 실제로 읽는다. 정본은 `AGENTS.md` 「ECC Skill Router」, 설치·한계는 `docs/ecc/README.md`.
- `wiki/index.md`와 관련 코드·git 상태를 먼저 확인하고, 문제를 재현해 근본 원인을 찾는다.
- UI 작업은 `DESIGN.md`와 기존 토큰·공통 컴포넌트를 먼저 확인한다.
- 조사·설계는 필요한 만큼만 하고, 기존 코드·라이브러리·단순한 구현을 우선한다.
- 구현 후 diff, 정상·경계·실패 케이스, 기존 기능 회귀를 검증한다. `npm run check`를 기본으로
  필요 시 `npm run build`·E2E·벤치마크를 실행한다. Lint는 현재 실행 수단이 없으므로 통과했다고 쓰지 않는다.
- 요구사항 누락·보안·데이터 정합성·race condition·메모리 누수·성능·복잡성을 별도 관점으로 리뷰한다.
- 최종 응답은 변경 내용, 주요 기술적 판단, 검증 결과, 개선 성과, 변경 파일, 미해결 문제·한계
  6항목으로 쓰고, 확인하지 못한 것은 "미검증"으로 밝힌다.

## 작업 흐름 (위키 자동 갱신)

Freebuff 로 한 작업은 **위키가 갱신되어야 끝난 것이다.** 사용자가 시키지 않아도 아래를 매번 한다.

1. **시작**: `wiki/index.md` 를 읽고 관련 페이지를 연다. (개요·명령·코드 지도: `wiki/overview.md`)
2. **작업**: 코드·스키마·테스트·문서를 바꾼다.
3. **위키 갱신** (최종 답변 전에):
   - 관련 `wiki/features/`·`wiki/concepts/` 페이지를 고친다. 없으면 만든다 (결정·제약·함정 중심, 근거로 커밋 해시나 파일 경로).
   - `wiki/index.md` 에 새 페이지를 넣고 바뀐 요약을 고친다.
   - `wiki/log.md` 맨 아래에 `## [YYYY-MM-DD] ingest | 제목` 항목을 추가한다 (append-only).
   - 낡아진 문서(README, `docs/`)는 고치거나 `wiki/issues.md` 에 적는다.
4. **검증**: `npm run wiki:check` 를 실행해 통과시킨다. 실패하면 위키를 고친 뒤 다시 실행한다.
5. **커밋**: 위키 파일(`wiki/**`)을 코드와 **같은 커밋**에 포함한다. 커밋 메시지 푸터(`Co-Authored-By: Codebuff`)는 그대로 둔다.
6. **보고**: 최종 답변에 갱신한 위키 페이지를 적는다.

## 자동으로 강제되는 것
- `.githooks/pre-commit` 이 `src/ supabase/ tests/ docs/ package.json README.md` 변경 커밋에 `wiki/log.md` 새 항목이 없으면 **커밋을 막는다.** Freebuff 가 커밋할 때도 똑같이 적용된다.
- 막히면 위키를 갱신하고 다시 커밋한다. `--no-verify` 로 우회하지 않는다. 위키가 정말 필요 없는 변경(오타 등)만 `WIKI_SKIP=1 git commit` 으로 건너뛰고 이유를 커밋 메시지에 적는다.
- 새로 clone 한 환경은 `npm install` 한 번이면 hook 이 연결된다(`prepare` 스크립트). 안 됐으면 `git config core.hooksPath .githooks`.

## 주의
- `.freebuff/` 폴더(`project-id`)는 Freebuff Desktop 이 쓰는 파일이다. 수정하거나 커밋하지 않는다.
- 위키에는 확인한 사실만 적는다. 확인하지 못한 것은 "미확인"으로 쓴다.
- `docs/`, git 이력은 raw 소스다. 위키가 요약하되 수정은 작업 목적일 때만 한다.

위키 규칙 전문은 `wiki/SCHEMA.md`. 같은 규칙이 `AGENTS.md`, `CLAUDE.md` 에도 있고, 위키 규칙이 어긋나면 `wiki/SCHEMA.md` 가 우선한다.

개발 절차의 canonical 문서는 `AGENTS.md`이며, 이 파일은 그 요약을 유지한다.
