# ECC Commands → 이 저장소 워크플로

Freebuff Desktop에는 slash command 실행기가 없다. ECC `commands/*.md`(94개)의 절차를
**이 저장소에서 실제로 실행 가능한 워크플로**로 옮긴 표다. 명령 이름은
`vendor/ecc/commands/`에 실재하는 것만 적었다.

| ECC command | 원래 하는 일 | 이 저장소의 워크플로 |
| --- | --- | --- |
| `/plan` | 기능 계획서 작성 | `ecc:router --task ... --type feature` → `intent-driven-development` 읽기 → `AGENTS.md` Phase 2(범위·완료 조건·검증 방법) 작성 |
| `/prp-plan`, `/prp-implement` | 제품 요구 → 구현 계획 → 실행 | `plan`과 동일. 계획 파일은 저장소에 커밋하지 않고 작업 중에만 쓴다 |
| `/feature-dev` | 기능 단위 개발 루프 | `intent-driven-development` → `tdd-workflow` → `verification-loop` (Phase 1~5) |
| `/code-review`, `/review-pr` | 새 코드 리뷰 | Router `--type refactor` → `coding-standards` 읽기 → `AGENTS.md` Phase 5 관점 + `git diff` 검토 |
| `/build-fix` | 빌드 실패 수리 | Router `--type bugfix` → `tdd-workflow`(재현) → `npm run build` → `verification-loop` |
| `/test-coverage` | 커버리지 확인 | `npm test`(node --test). **커버리지 도구가 없어 수치를 주장하지 않는다** — [`rules.md`](rules.md) 충돌 1 |
| `/e2e` 계열 | E2E 실행 | `npm run test:e2e` (Playwright). 스킬은 `e2e-testing` |
| `/security-scan` | AgentShield 스캔 | **실행 불가.** 대체: `security-review` 체크리스트 + 기존 검사 + `npm run test:rls:local` |
| `/refactor-clean` | 죽은 코드·중복 정리 | Router `--type refactor` → `coding-standards` → 기존 동작 테스트 유지(`npm run check`) |
| `/update-docs`, `/update-codemaps` | 문서 갱신 | `living-docs-governance` 읽기 → `wiki/` 갱신 + `npm run wiki:check` (기존 규칙이 정본) |
| `/quality-gate` | 품질 게이트 | `npm run check` = 디자인 + **ecc:check** + tsc + 단위 테스트. 필요 시 `npm run build`·E2E |
| `/save-session`, `/resume-session`, `/sessions`, `/checkpoint` | 세션 저장·복원 | `wiki/log.md`(append-only) + `npm run ecc:log`. 세션 자동 저장 런타임은 없다 |
| `/learn`, `/learn-eval` | 세션에서 배운 것 축적 | `wiki/` 페이지 갱신 + `wiki/issues.md`에 한계 기록 (기존 위키 규칙) |
| `/harness-audit`, `/skill-health` | 하네스·스킬 감사 | `npm run ecc:check` + `npm run ecc:registry` (Registry 신선도·설치 무결성) |
| `/skill-create` | 새 스킬 작성 | `vendor/ecc/skills/`에 추가 → `npm run ecc:registry` → `skill-set.json`에 넣을지 결정 → `npm run ecc:install` |
| `/react-review`, `/react-test`, `/react-build` | React 전용 점검 | `frontend-patterns`·`react-testing` 읽기 + 기존 명령(`npm run check`, `npm run test:e2e`) |

## 원칙

- **명령을 새로 만들지 않는다.** 이미 있는 npm 스크립트·git hook·위키 절차를 재사용한다.
- 슬래시 명령을 "실행했다"고 쓰지 않는다. 위 표의 오른쪽 열이 실제로 한 일이다.
- 언어별 명령(`/go-*`, `/kotlin-*`, `/rust-*`, `/vue-*`, `/flutter-*`, `/cpp-*`, `/fastapi-*`)은
  이 저장소 스택(Next.js/React/TypeScript)과 무관하므로 옮기지 않았다. Router도 해당 스택
  스킬을 감점해 제외한다.
