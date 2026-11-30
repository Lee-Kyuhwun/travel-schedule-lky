# ECC Rules 통합 — 채택 / 충돌 / 대체

ECC `rules/common`(10개)과 `rules/typescript`(5개)를 이 프로젝트 규칙과 대조한 결과다.
원문은 `vendor/ecc/rules/`에 있고, **정본은 언제나 `AGENTS.md` + `DESIGN.md` + `wiki/SCHEMA.md`**다.
충돌 시 우선순위는 `AGENTS.md`「적용 범위와 우선순위」를 따른다.

## 공통 (rules/common)

| 규칙 | 핵심 | 판정 |
| --- | --- | --- |
| `coding-style.md` | 불변성, 파일 구성, 명명 | **채택** — 기존 규칙과 일치 |
| `code-review.md` | 리뷰 시점·체크리스트(정확성, 보안, 성능, 테스트) | **채택** — `AGENTS.md` Phase 5와 병행 |
| `security.md` | 시크릿은 환경변수, 입력 검증, 최소 권한 | **채택** |
| `testing.md` | TDD 필수, 커버리지 80%, 실패 시 구현을 고친다 | **부분 채택** — 아래 충돌 1 |
| `development-workflow.md` | 계획 → TDD → 리뷰 → 커밋 | **부분 채택** — 커밋은 사용자 요청 시에만 |
| `git-workflow.md` | 브랜치·커밋 규약 | **부분 채택** — 요청 없는 commit/push 금지가 우선 |
| `patterns.md` | 공통 설계 패턴 | **채택** — 기존 구조 재사용 원칙과 동일 |
| `performance.md` | 모델 선택, 컨텍스트 관리, 계획 모드 | **부분 채택** — 아래 충돌 2 |
| `agents.md` | 에이전트 위임, 병렬 실행 계약 | **대체** — 아래 충돌 3 |
| `hooks.md` | hook 아키텍처, TodoWrite | **대체** — 아래 충돌 4 |

## TypeScript (rules/typescript)

| 규칙 | 핵심 | 판정 |
| --- | --- | --- |
| `coding-style.md` | 명시적 타입, `any` 회피, 불변성, 배럴 최소화 | **채택** |
| `patterns.md` | API 응답 형식, 에러 처리 형태 | **부분 채택** — 기존 API 응답 shape이 우선 |
| `security.md` | 입력 검증, XSS/SQLi, 시크릿 | **채택** |
| `testing.md` | 테스트 구조·모킹·커버리지 | **부분 채택** — 커버리지 도구 없음 |
| `hooks.md` | 편집 후 자동 포맷/린트 hook | **대체** — 아래 충돌 4 |

## 충돌과 결정

### 1. 80% 커버리지 · TDD 필수 → 부분 채택

ECC `testing.md`는 커버리지 80%와 TDD를 **필수**로 둔다. 이 저장소는 `node --test`를 쓰고
커버리지 수집 도구가 없으며, ESLint도 TypeScript 7.0 호환 문제로 도입하지 않았다
(`AGENTS.md` Phase 4). 따라서:

- **채택**: 버그는 실패 회귀 테스트를 먼저 만들고 고친다. 새 로직은 테스트를 함께 넣는다.
- **불채택**: 커버리지 수치를 게이트로 삼지 않는다. 측정 수단이 없으므로 "80% 통과"를 주장하지 않는다.
- ECC `tdd-workflow` 스킬을 쓸 때도 이 완화를 먼저 밝힌다.

### 2. 모델 선택 전략 → 모델 독립으로 대체

ECC `performance.md`는 opus/sonnet/haiku 티어 선택을 전제한다. 이 프로젝트는 특정 모델에
종속되지 않으므로 **모델 티어 지침은 쓰지 않고**, 컨텍스트 예산·단계 분할·불필요한 조사 금지
원칙만 채택한다.

### 3. 에이전트 위임·병렬 실행 → 단일 모델 단계로 대체

ECC `agents.md`는 `Task` 도구와 ECC 전용 에이전트 이름을 전제한다. Freebuff에서 Subagent
(`spawn_agents`)를 쓸 수 있으면 독립적인 읽기 전용 조사만 병렬로 돌리고, 없으면 같은 절차를
순차 단계로 수행한다. ECC 에이전트 이름을 "실행했다"고 쓰지 않는다.

### 4. Hook 기반 자동화 → 검증 스크립트·절차로 대체

Freebuff에는 Claude Code hook 이벤트 로더가 없다. ECC `hooks.md`의 자동 포맷·린트·게이트는
다음으로 대체한다.

- 커밋 차단: 기존 `.githooks/pre-commit` + `npm run wiki:check` (실제로 동작하는 유일한 강제 장치)
- 품질 게이트: `npm run check` (디자인 + ECC + 타입 + 단위), 필요 시 `npm run build`·E2E
- 나머지는 문서화된 절차이며 **강제 실행이 아니다.**

## ECC 규칙을 프로젝트 규칙으로 승격하지 않는 이유

1. 이 저장소의 규칙이 더 구체적이다(디자인 토큰, 위키 갱신, 검증 명령, 응답 6항목).
2. 같은 지침을 여러 파일에 복제하면 충돌 시 정본이 모호해진다.
3. ECC는 293개 스킬·68개 에이전트를 전제하므로, 그대로 넣으면 무료 모델 컨텍스트를 잠식한다.

그래서 **요약 + 링크 + 충돌 명시**만 두고, 실행 지침은 Router가 고른 스킬 본문에서 읽는다.
