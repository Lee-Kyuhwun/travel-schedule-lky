# ECC → Freebuff 호환성 목록

기준: ECC **v2.2.3**, Freebuff Desktop 0.0.205 / CLI 0.2.36, 2026-11-30.

분류는 네 가지다.

- **그대로 사용 가능** — Freebuff가 같은 형식으로 읽거나, 프롬프트 지침만으로 실행된다.
- **변환 후 사용 가능** — 형식 변환 또는 경로 재배치가 필요하다.
- **프롬프트·스크립트로 대체 가능** — 원 기능은 못 쓰지만 같은 목적을 지침/스크립트로 달성한다.
- **현재 환경에서 사용 불가능** — 실행 기반이 없어 대체물만 남는다.

## 요약

| ECC 구성요소 | 수량 | Freebuff 상태 | 분류 |
| --- | --- | --- | --- |
| Skills (`SKILL.md`) | 293 | `.agents/skills/`에서 네이티브 발견 | 그대로 사용 가능 (249~256) |
| Skills (MCP/외부 CLI 의존) | 25 | MCP 미설정, 웹 도구로 부분 대체 | 변환 후 사용 가능 |
| Skills (hook/AgentShield/설정 의존) | 12 | 하네스 부품 없음 | 프롬프트로 대체 (일부 불가) |
| Agents (`agents/*.md`) | 68 | markdown 에이전트 로더 없음 | 변환 후 사용 가능 (역할 프롬프트) |
| Commands (`commands/*.md`) | 94 | slash 실행기 없음 | 프롬프트·워크플로로 대체 |
| Rules (`rules/common`, `rules/typescript`) | 15 | knowledge에 직접 주입 안 됨 | 변환 후 사용 가능 (요약·링크) |
| Hooks (`hooks/*.json`) | 6 | 이벤트 로더 없음 | 현재 환경에서 사용 불가능 → 검증 스크립트 |
| MCP (`mcp-configs/mcp-servers.json`) | 1 | `.agents/mcp.json`으로 가능하나 기본 비활성 | 보안 검토 후 선택 |
| Workflows (`workflows/*.workflow.js`) | 2 | Claude Workflow 도구 전용 | 현재 환경에서 사용 불가능 → 단계 절차 |

Registry의 실제 집계는 `npm run ecc:registry` 출력과 `docs/ecc/registry.json`의 `compat`을 본다.
2026-11-30 기준 **native 256 / partial 25 / claude-only 12**.

## Skills

| 상태 | 의미 | 예 | 처리 |
| --- | --- | --- | --- |
| 그대로 | 본문이 절차·체크리스트 | `tdd-workflow`, `verification-loop`, `security-review`, `coding-standards`, `api-design`, `postgres-patterns`, `e2e-testing` | `.agents/skills`에 복사해 네이티브로 광고, Router가 선택 |
| 변환 후 | MCP·외부 CLI를 전제 | `deep-research`(firecrawl/exa), `documentation-lookup`(Context7), `search-first`(MCP 검색), `github-ops`(GitHub MCP) | 웹 도구(`web_search`/`read_url`)·로컬 명령으로 대체한다고 SKILL.md 적용 시 명시. Router가 `partial`로 표시 |
| 프롬프트 대체 | hook/AgentShield/설정 파일 | `security-scan`, `gateguard`, `delivery-gate`, `hookify-rules`, `plankton-code-quality`, `config-gc`, `continuous-learning*` | 스킬 절차의 **체크리스트만** 사용. 실행 부품은 `scripts/ecc/check.mjs`·`npm run check`로 대체 |

`security-scan`은 AgentShield 전용이라 이 환경에서 실행할 수 없다. 대체: `security-review`
스킬 + 이 저장소의 기존 검사(`npm run check`, 디자인 가드, RLS 테스트).

## Agents (68)

ECC agent는 `name/description/model/tools` frontmatter를 가진 **markdown 역할 정의**다.
Freebuff의 `.agents` 로더는 `handleSteps` generator가 있는 **실행 코드**만 로드하고,
markdown 에이전트 파일은 로드하지 않는다. 따라서:

- **변환 후 사용 가능**: agent의 본문을 역할 프롬프트로 쓴다. `spawn_agents`가 있으면
  해당 역할을 Subagent 프롬프트로 전달하고, 없으면 같은 역할을 단일 모델의 단계로 수행한다.
- 모델 지정(`sonnet` 58 / `opus` 4 / `haiku` 6)은 이 환경에서 의미가 없다. Router는 모델을
  쓰지 않고 역할 설명만 사용한다.
- Registry의 `agents[]`에 `compat: "prompt-only"`와 이유를 기록했다. Router는 상위 1개만
  제안하며 "spawn_agents 지원 시" 조건을 붙인다.

## Commands (94)

slash command는 Freebuff Desktop에서 실행되지 않는다. 각 command의 본문은 절차 문서이므로
Router 정책(`docs/ecc/skill-routing.json`)과 `AGENTS.md` Phase 1~5로 흡수했다.
`/plan`, `/code-review`, `/verify`처럼 스킬과 중복되는 것은 스킬 쪽을 정본으로 쓴다.

## Rules (15)

`rules/common` 10개 + `rules/typescript` 5개를 `vendor/ecc/rules/`에 두고,
이 프로젝트 규칙과의 충돌·채택 여부를 [rules.md](rules.md)에 정리했다.

규칙을 `AGENTS.md`에 그대로 붙이지 않았다. 이미 이 저장소의 규칙(우선순위, Phase 1~5,
디자인 시스템, 위키)이 더 구체적이고, ECC 규칙 원문을 복제하면 충돌 시 어느 쪽이 정본인지
모호해진다. **요약 + 링크 + 충돌 명시**가 이 저장소의 기존 `docs/ponytail/UPSTREAM.md` 방식과도 맞다.

## Hooks (6)

Claude Code hook 이벤트(PreToolUse/PostToolUse/SessionStart/Stop/PreCompact)에 해당하는
로더가 Freebuff에 없다. 실행 코드를 vendoring하지 않았고, 목적별 대체는 다음과 같다.

| ECC hook 목적 | 대체 |
| --- | --- |
| 커밋 전 위키 강제 | 기존 `.githooks/pre-commit` + `npm run wiki:check` (이미 동작) |
| 품질 게이트 | `npm run check` (디자인 + ECC + 타입 + 단위), `npm run build` |
| 컨텍스트/세션 저장 | `wiki/log.md` 수동 기록, `npm run ecc:log` |
| 보안 스캔 | `security-review` 체크리스트 + 기존 검사 |

**강제 실행이라고 과장하지 않는다.** Git hook만 실제로 커밋을 막고, 나머지는 절차 규칙이다.

## MCP

`mcp-configs/mcp-servers.json`은 GitHub·Supabase·Firecrawl·Jira 등을 정의하지만 대부분
키가 필요하고, stdio 서버는 사용자 머신에서 코드를 실행한다. 기본 비활성이며, 필요하면
`.agents/mcp.json`에 **최소 서버만** 추가하고 보안 검토를 남긴다. `ecc:check`가 존재를 경고한다.

## Workflows (2)

`workflows/orch-review.workflow.js`는 Claude Code Workflow 도구(백그라운드 다중 에이전트)용이다.
Freebuff에는 같은 엔진이 없으므로 **순차 단계 + 독립 리뷰 관점**으로 대체한다
(`AGENTS.md` Phase 5, `verification-loop`).

## ECC 공식 Component Advisor

`vendor/ecc/scripts/consult.js`(schema `ecc.consult.v1`)는 **로컬에서 실행 가능**하다.
다만 목적이 "설치 컴포넌트 추천"이라 스킬 선택기로는 부정확하다
(예: `"postgres rls security"` → `capability:social` 추천). Router는 이를 **보조 신호**로만
출력하고 최종 선택에는 반영하지 않는다.

## 외부 Skill 소스 (2026-11-30)

ECC 외에 라이선스가 확인된 소스만 `vendor/skills/`에 고정했다. 상세·제외 이유는
[`docs/skills/README.md`](../skills/README.md).

| 소스 | 구성 | Freebuff 상태 | 분류 |
| --- | --- | --- | --- |
| obra/superpowers v7.0.2 (MIT) | SKILL.md 8개 (전체 15개 중) | `.agents/skills` 네이티브 2개 + Registry 8개 | 그대로 사용 가능 |
| supabase/agent-skills v0.1.9 (MIT) | SKILL.md 2개 | 네이티브 1개 + Registry 2개 | 그대로 사용 가능 |
| vercel/next.js skills canary (MIT) | `next-bundle-optimizer` + references 3 | 네이티브 1개 | 그대로 사용 가능 (`next analyze`는 Turbopack 필요 — 16.4.6에서 확인) |
| vercel-labs/agent-skills | React/웹 디자인 스킬 | — | **제외**: 저장소 라이선스 없음 |
| anthropics/skills | 문서·아티팩트 스킬 | — | **제외**: 라이선스 없음 + 도메인 무관 |
| microsoft/playwright-cli (Apache-2.0) | CLI | 기존 Playwright E2E로 대체 | 프롬프트·스크립트 대체 |
| microsoft/playwright-mcp | MCP 서버 | 미설정 | 현재 환경에서 사용 불가능(토큰 비용) → E2E |
| upstash/context7 (MIT) | MCP/CLI | MCP 미설정 | CLI·공식 문서 조회로 대체 |

소스별 역할은 Router의 `sourcePreference`(bugfix→superpowers, db→supabase, performance→nextjs)로
고정해 같은 목적의 스킬이 동시에 뽑히지 않게 한다.
