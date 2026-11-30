# 외부 스킬 소스 (ECC 외) — 2026-11-30 조사·설치

ECC 하나로 부족한 영역(근본 원인 분석, Supabase 공식 DB 규칙, Next.js 번들 분석)을 채우기 위해
**라이선스가 확인되고 커밋을 고정할 수 있는** 소스만 `vendor/skills/`에 vendoring했다.
설치 목록·pin은 `docs/skills/sources.json`이 유일한 기준이다.

## 1. 설치한 소스

| 소스 | 버전/커밋 | 라이선스 | 설치 스킬 | 역할 |
| --- | --- | --- | --- | --- |
| [obra/superpowers](https://github.com/obra/superpowers) | v7.0.2 · `c62ffea` | MIT | 8개 중 2개 네이티브(`systematic-debugging`, `verification-before-completion`), 8개 전부 Registry | 근본 원인 분석·계획·리뷰 |
| [supabase/agent-skills](https://github.com/supabase/agent-skills) | v0.1.9 · `544bfc5` | MIT | `supabase`, `supabase-postgres-best-practices` | Postgres·RLS·마이그레이션 정본 |
| [vercel/next.js skills](https://github.com/vercel/next.js/tree/canary/skills) | canary `54cd7c8` | MIT | `next-bundle-optimizer` (+references 3개) | 번들·클라이언트 의존성 분석 |

superpowers 8개: `systematic-debugging`, `verification-before-completion`, `requesting-code-review`,
`receiving-code-review`, `writing-plans`, `executing-plans`, `brainstorming`, `dispatching-parallel-agents`.

## 2. 조사했지만 설치하지 않은 소스 (이유 포함)

| 후보 | 판정 | 이유 |
| --- | --- | --- |
| [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) | 제외 | GitHub API 기준 **저장소 라이선스 없음**(`license: null`). 사본을 저장소에 넣어 재배포할 권한을 확인할 수 없다. React 성능은 기존 ECC `react-performance`·`benchmark`로 대체 |
| [anthropics/skills](https://github.com/anthropics/skills) | 제외 | 같은 이유(라이선스 없음) + 문서·PDF·아티팩트 스킬은 이 프로젝트와 무관 |
| [microsoft/playwright-cli](https://github.com/microsoft/playwright-cli) | 미설치, CLI 대체 | Apache-2.0. 이미 `@playwright/test` + `e2e-testing` 스킬 + 84개 E2E가 있어 중복. 필요 시 `npx playwright-cli@0.180.0`을 **사용자가** 실행 |
| [microsoft/playwright-mcp](https://github.com/microsoft/playwright-mcp) | 제외 | MCP 서버는 매 요청 도구 정의를 컨텍스트에 올리고 브라우저 프로세스를 띄운다. Playwright E2E로 같은 검증을 더 싸게 한다 |
| [upstash/context7](https://github.com/upstash/context7) | 미설치, 문서 조회로 대체 | MIT. MCP는 토큰·권한 비용이 크고, 이 세션은 `web_search`/`read_url`로 공식 문서를 직접 읽는다. CLI는 `npx ctx7@0.13.1` |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) (skills.sh CLI) | 미설치 | MIT. 설치 CLI지만 자동 업데이트·네트워크 설치를 기본으로 쓰지 않는다는 원칙에 따라 수동 vendoring을 택했다 |
| `next-cache-components-*`, `next-partial-prefetching-*` | 제외 | 이 앱이 Cache Components/PPR 실험 기능을 쓰지 않는다 |
| `next-dev-loop` | 제외 | Next.js MCP를 전제한다. 이 환경에는 MCP가 없다 |

`skills.sh`는 위 저장소들의 배포 인덱스로만 참고했고, 설치 경로는 직접 vendoring으로 통일했다.

## 3. Freebuff 호환성

| 기능 | 상태 | 근거 |
| --- | --- | --- |
| Agent Skills / `SKILL.md` | **네이티브** | Freebuff가 `{cwd}/.agents/skills/<name>/SKILL.md`를 발견. `references/`는 SKILL.md 기준 상대경로로 읽는다 |
| Custom Agents | 부분 | `.agents`의 TS `handleSteps`만 로드. markdown 에이전트는 역할 프롬프트로 대체 |
| MCP | 선택 | `.agents/mcp.json`이 있을 때만 실행. 기본 비활성 |
| Commands / Hooks / Workflows | 불가 | slash 실행기·hook 이벤트 로더·Workflow 엔진 없음 → npm 스크립트·문서 절차로 대체 |
| Subagents | 세션 의존 | `spawn_agents`가 있을 때만. 없으면 단일 모델 단계 |
| knowledge | 네이티브 | 루트 `AGENTS.md`가 매 요청 주입됨 |

## 4. 토큰 예산

- Registry 304개(ECC 293 + 외부 11)는 **디스크 인덱스**다. 매 요청에 본문을 넣지 않는다.
- Freebuff에 이름·설명이 노출되는 네이티브 설치는 **33개**로 제한한다(`docs/ecc/skill-set.json`).
  외부 스킬은 4개만 네이티브(`systematic-debugging`, `verification-before-completion`,
  `supabase-postgres-best-practices`, `next-bundle-optimizer`)이고 나머지는 Registry에만 있어
  Router가 선택했을 때만 읽는다.
- Router는 1~3개만 고르고, `When to Use` 유사도 0.65 초과는 중복으로 제외한다.

## 5. 설치·업데이트·삭제

```bash
npm run ecc:install && npm run ecc:registry && npm run ecc:check
```

- **업데이트**: 새 태그의 tarball을 `/tmp`에 받아 `vendor/skills/<id>/`를 교체하고
  `.pin.json`(version/commit/tarballSha256/fetchedAt/installed)과 `sources.json`을 갱신한 뒤 위 3개 명령.
- **복구**: `npm run ecc:install` (해시 기록 기준으로 다시 복사) → `npm run ecc:check`.
- **삭제**: `sources.json`에서 소스를 빼고 `vendor/skills/<id>`를 지운 뒤
  `npm run ecc:install && npm run ecc:registry` (skill-set에 남아 있으면 check가 실패한다).
- 자동 업데이트는 모든 소스에서 꺼져 있고 `ecc:check`가 `autoUpdate`가 켜지면 실패한다.

## 6. 검증 기록 (2026-11-30)

- `npm run ecc:registry` → skills 304 (ecc 293 / superpowers 8 / supabase 2 / nextjs 1)
- `npm run ecc:install` → 네이티브 33 (ecc 29 / superpowers 2 / supabase 1 / nextjs 1)
- `npm run ecc:check` → **9 passed, 0 warnings, 0 errors**
- Router 9개 시나리오: 첫 선택이 Supabase→`supabase-postgres-best-practices`,
  버그→`tdd-workflow`+`systematic-debugging`, 보안→`security-review`, 알고리즘→`recsys-pipeline-architect`로 나뉘었다.
- `next analyze`는 Next.js 16.4.6에서 사용 가능(Turbopack)함을 확인했다(번들 스킬의 전제).

## 7. 남은 한계

- 외부 스킬의 **자동 실행**은 검증하지 않았다. 이 환경의 도구 목록에 `skill` 실행 도구가 없어
  "Router → SKILL.md 실제 읽기 → 절차 적용" 경로로 검증했다.
- `dispatching-parallel-agents`는 `spawn_agents`가 있는 세션에서만 의미가 있다.
- superpowers의 서브에이전트·git worktree·브랜치 마무리 스킬은 이 저장소 절차와 맞지 않아 제외했다.
