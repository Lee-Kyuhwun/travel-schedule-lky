---
title: ECC × Freebuff Skill Router
type: concept
updated: 2026-11-30
sources: [vendor/ecc/VERSION, docs/ecc/README.md, docs/ecc/compatibility.md, docs/ecc/rules.md, docs/ecc/skill-routing.json, docs/ecc/skill-set.json, scripts/ecc/router.mjs, scripts/ecc/build-registry.mjs, scripts/ecc/check.mjs, scripts/ecc/install.mjs, /Applications/Freebuff.app/Contents/Resources/app.asar, AGENTS.md]
---

# ECC × Freebuff Skill Router

> **한 줄 결론:** ECC v2.2.3의 **293개 스킬과 68개 에이전트를 로컬 Registry로 인덱싱**하고,
> Freebuff가 실제로 읽는 `.agents/skills`에는 **29개만** 노출했다. 코드 수정 전 Router가
> 의도·파일·스택·위험도로 1~3개를 고르고, 그 `SKILL.md`를 실제로 읽는 절차를 `AGENTS.md`에
> 넣었다. 7개 실제 요청으로 선정 결과를 검증했고, 강제 실행이 아닌 부분은 그렇게 적었다.

## 1. 문제

ECC는 Claude Code 기준으로 만들어진다. Skills·Agents·Commands·Hooks·Workflows가 모두
Claude의 로더·이벤트·slash command·Workflow 도구를 전제한다. Freebuff에는 그중 일부만 있다.
"그럴 것이다"로 가정하면 존재하지 않는 자동 실행을 했다고 착각하게 된다. 그래서 먼저
**설치된 Freebuff 바이너리에서 실제 지원 범위를 확인**하고, 되는 것만 네이티브로 쓰고
나머지는 프롬프트·스크립트로 대체하는 구조를 택했다.

## 2. 확인한 Freebuff 동작 (근거)

| 항목 | 확인 내용 | 근거 |
|---|---|---|
| 프로젝트 스킬 | `{cwd}/.agents/skills/<name>/SKILL.md` | `app.asar`의 `path.join(skillDir, 'SKILL.md')`, `path.join(projectDir, '.agents', 'skills', 'shared-skill', 'SKILL.md')` |
| 추가 경로 | `.claude/skills`, `~/.agents/skills`, `~/.claude/skills` | 같은 asar의 `skillsRoot`와 `discovers project skills, and by default ONLY project skills` 테스트 |
| 리소스 | `scripts/`·`references/`·`assets/`를 SKILL.md 디렉터리 기준으로 해석 | Freebuff `docs/agents-and-tools.md` |
| knowledge | 루트 `AGENTS.md`가 매 요청 주입 | 이 세션 시스템 프롬프트에 실제 포함 |
| `.agents` 에이전트 | `handleSteps` generator(TS/JS)만 로드 | 같은 문서 "Registry agents with executable handleSteps" |
| MCP | `.agents/mcp.json` stdio 서버를 첫 프롬프트에 spawn | 같은 문서 |
| hook | Claude식 hook 이벤트 로더 없음 | 문서·asar에 로더 없음 |

버전: Freebuff Desktop **0.0.205**(`FREEBUFF_APP_VERSION`), CLI **0.2.36**.

## 3. 설치와 호환성 분류

ECC **v2.2.3**(`c05b2d66`, MIT)을 `vendor/ecc/`에 고정했다(8.8MB). `hooks/`·`workflows/`는
Claude 전용 실행 부품이라 **복사하지 않았다**. `vendor/ecc/scripts/package.json`에
`{"type":"commonjs"}`를 둬 ESM 프로젝트에서 공식 advisor가 실행되게 했다.

| 구성요소 | 수량 | 분류 |
|---|---|---|
| Skills | 293 | native **256** / partial **25** / claude-only **12** |
| Agents | 68 | 변환 후 사용 (markdown → 역할 프롬프트, `spawn_agents` 있을 때만 Subagent) |
| Commands | 94 | 프롬프트·워크플로 대체 (slash 실행기 없음) |
| Rules | 15 (common 10 + TS 5) | 요약·링크·충돌 명시 |
| Hooks | 6 | 사용 불가 → 검증 스크립트·기존 git hook으로 대체 |
| MCP | 1 세트 | 기본 비활성, 보안 검토 후 선택 |
| Workflows | 2 | 사용 불가 (Claude Workflow 도구) → 순차 단계 |

호환 등급은 `SKILL.md` 본문 패턴으로 자동 분류한다. `AgentShield`, `hooks.json`,
`Workflow tool`, `.claude/settings` 반복 언급은 claude-only, MCP·외부 CLI 전제는 partial.
`search-first`·`verification-loop`처럼 훅을 **언급만** 하는 스킬이 부당하게 감점되던 문제를
"의존 강도" 기준으로 고쳤다(설명이 훅을 정의하거나 설정 파일을 직접 다룰 때만 claude-only).

## 4. 구조

```
vendor/ecc/              ECC 고정 사본 + 공식 consult advisor
.agents/skills/          Freebuff 네이티브 스킬 29개 (+ installed.json 해시)
docs/ecc/registry.json   전체 인덱스 (293/68/94/15)
docs/ecc/registry.md     사람이 읽는 인덱스
docs/ecc/skill-routing.json  작업 유형 → 스킬 정책
docs/ecc/skill-set.json      네이티브로 광고할 29개
scripts/ecc/{build-registry,router,install,check,log-usage}.mjs
```

`npm run check` = 디자인 검사 + **ecc:check** + tsc + 단위 테스트. Registry를 갱신하지 않고
스킬을 추가하면 `ecc:check`가 실패한다.

## 5. Router 선정 방식

1. **의도 분류** — 13개 작업 유형(feature/bugfix/ui/api/db/security/performance/refactor/
   algorithm/deploy/research/docs/test)에 한·영 키워드 사전을 적용. 긴 키워드에 가중치를 준다
   (`api`보다 `캐싱`·`마이그레이션`이 구체적).
2. **토큰 확장** — 한글 요청과 영어 스킬 설명의 간극을 별칭표로 메운다(캐싱→cache, 지도→map,
   오류→bug/error …).
3. **신호 결합** — 정책 가중치 + 이름 일치(1.6) + 설명 일치(0.5) + `When to Use` 일치(1.0)
   + 파일 힌트(1.2) + 프로젝트 스택(0.3/개) + 위험도 보정.
4. **감점** — claude-only −3, 다른 스택·도메인(Windows/Swift/Django/의료/블록체인…) −2.5,
   `orch-*` 오케스트레이션 −1.5, partial −0.3.
5. **중복 제거** — 선택된 스킬과 `When to Use` 문장 Jaccard 0.65 초과는 건너뛴다.
6. **가드** — `design-system`·`frontend-design-direction`은 "DESIGN.md 우선", `deep-research`는
   "MCP 없으면 web_search 대체"를 함께 출력한다.

ECC 공식 advisor(`consult.js`)는 **로컬 실행 가능**하지만 설치 컴포넌트 추천기라
(`"postgres rls security"` → `capability:social`) 보조 신호로만 출력한다.

## 6. 무료 모델 최적화

- 전체 293개 본문을 매 요청에 넣지 않는다. 이름·설명만 검색하고 본문은 선택된 1~3개만 읽는다.
- 네이티브 광고는 29개로 제한. Freebuff가 이름·설명을 컨텍스트에 올리므로 293개 전부
  설치하면 무료 모델 컨텍스트를 낭비한다.
- Subagent는 지원될 때만. 없으면 같은 절차를 단일 모델 단계로 수행하고, ECC 에이전트를
  "실행했다"고 쓰지 않는다.
- 유료 API·외부 모델 자동 호출 없음. advisor도 로컬 Node 스크립트다.
- 단순 수정은 Router 1회 + 검증 1회로 끝낼 수 있게, 복잡한 작업만 계획·독립 리뷰를 붙인다.

## 7. 실제 사용 검증 (2026-11-30)

`node scripts/ecc/router.mjs --task ...` 실행 결과. 모두 `.agents/skills`에 설치된 스킬이다.

| 요청 | 유형 / 위험도 | 1~3순위 | 실제로 읽은 SKILL.md |
|---|---|---|---|
| Google API 캐싱 개선 | api, performance / normal | content-hash-cache-pattern 8.1, api-design 7.8, backend-patterns 7.2 | content-hash-cache-pattern |
| 지도 POI 클릭 오류 수정 | bugfix / normal | tdd-workflow 7.4, error-handling 3.8, verification-loop 3.6 | tdd-workflow, verification-loop |
| Supabase Migration 추가 | db / **high** | postgres-patterns 6.8, database-migrations 6.6, security-review 3.9 | postgres-patterns, database-migrations, security-review |
| SNS 추천 알고리즘 개선 | algorithm / normal | recsys-pipeline-architect 8.9, benchmark 3.0, verification-loop 2.8 | recsys-pipeline-architect |
| 트리플 UI/UX 수정 | ui / normal | frontend-patterns 7.1, frontend-a11y 5.0, e2e-testing 4.1 + **DESIGN.md 가드** | frontend-patterns, e2e-testing, design-system |
| 보안 취약점 점검 | security / **high** | security-review 9.4, workspace-surface-audit 4.1, coding-standards 3.9 | security-review |
| 단위 테스트 및 E2E 실패 해결 | test / normal | e2e-testing 11.1, react-testing 8.1, ai-regression-testing 6.2 | e2e-testing, tdd-workflow |

- 기록: `.ecc/skill-usage.jsonl` 7건. 각 항목에 선택 스킬, 실제 읽은 파일(존재 확인),
  검증 명령 결과가 들어간다. `log-usage.mjs`는 없는 파일을 `--read`로 넘기면 exit 1.
- 스킬이 없는 요청은 Router가 "찾지 못했다"를 출력하고 `--fallback`으로 이유를 남긴다.
  Registry·Router가 없어도 `AGENTS.md` Phase 1~5로 개발은 계속된다.
- 적용 메모: `tdd-workflow`의 80% 커버리지·TDD 필수는 이 저장소에 커버리지 도구가 없어
  게이트로 쓰지 않는다. `verification-loop`의 lint 단계는 lint 스크립트가 없어 건너뛴다.
  `content-hash-cache-pattern`은 Python 예시라 TypeScript로 개념만 옮긴다. `design-system`은
  기존 `DESIGN.md`를 대체하지 않는다.

## 8. 유지보수

| 상황 | 명령 |
|---|---|
| 스킬 추가·수정 후 | `npm run ecc:registry` (check가 신선도 검사) |
| 네이티브 설치 복구 | `npm run ecc:install` / `npm run ecc:install:verify` |
| 네이티브 설치 제거 | `npm run ecc:remove` (vendor·Registry 유지) |
| 사용 기록 | `npm run ecc:log -- --task ... --skills ... --read ...` |
| 상태 점검 | `npm run ecc:check` (pin/Registry/정책/설치/MCP·hook 위험표면) |
| ECC 업데이트 | `docs/ecc/VERSION.md` 절차 (pin → vendor 교체 → registry → install → check) |

## 9. 한계

- **이 세션의 Freebuff 도구 목록에 `skill` 실행 도구가 없었다.** 네이티브 자동 호출은
  검증하지 못했고, "AGENTS.md 규칙 → Router → SKILL.md 실제 읽기" 경로로 검증했다.
  CLI/TUI의 `/skill:<name>`도 이 환경에서 실행 확인하지 않았다.
- 호환 등급은 본문 패턴 자동 분류다. claude-only 12개·partial 25개를 전수 수동 감사하지 않았다.
- 원격 CI·실기기·운영 환경은 이번 작업에서 검증하지 않았다(코드 변경이 스크립트·문서 중심).
- `vendor/ecc` 8.8MB가 저장소에 추가된다. 업데이트 시 pin과 CJS package.json을 함께 관리해야 한다.
- `.ecc/skill-usage.jsonl`은 개인 작업 이력이라 `.gitignore`에 넣었다(기록 자체는 로컬에 남는다).

## 8. 통합 Router로 확장 (2026-11-30)

ECC 전용이던 Router를 외부 소스까지 인덱싱하도록 넓혔다. Registry는 304개
(ECC 293 + superpowers 8 + Supabase 2 + Next.js 1)이고, 소스 목록은
`docs/skills/sources.json`이 유일한 기준이다. 네이티브 설치는 33개다.
소스별 역할은 `sourcePreference`(bugfix→superpowers, db→supabase, performance→nextjs)로
고정했고, `ecc:check`에 "Registry.installed가 .agents/skills와 일치" 검사를 추가했다.
상세는 [외부 Skill 카탈로그](skill-catalog.md).
