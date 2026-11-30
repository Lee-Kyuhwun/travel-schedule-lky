---
title: 외부 Skill 카탈로그와 통합 Router
type: concept
updated: 2026-11-30
sources: [docs/skills/README.md, docs/skills/sources.json, vendor/skills/, docs/ecc/registry.json, docs/ecc/skill-routing.json, scripts/ecc/router.mjs, scripts/ecc/check.mjs, scripts/ecc/install.mjs, AGENTS.md]
---

# 외부 Skill 카탈로그와 통합 Router

> **한 줄 결론:** ECC 외에 **superpowers v7.0.2·Supabase agent-skills v0.1.9·Next.js skills canary**만
> MIT 라이선스와 커밋 고정을 확인하고 vendoring했다. Registry는 **304 skills**(ECC 293 + 외부 11),
> Freebuff 네이티브 노출은 **33개**(외부 4개)다. Router는 소스별 역할(`sourcePreference`)로
> 같은 목적의 스킬을 중복 선택하지 않는다.

## 1. 조사 결과와 선정 기준

GitHub 인기도가 아니라 **라이선스 → 유지보수 → 실제 기능 → Freebuff 호환성 → 토큰 비용** 순으로 봤다.
저장소 라이선스가 `null`인 소스는 사본을 저장소에 넣지 않았다(재배포 권한 불명).

| 후보 | 판정 | 근거 |
| --- | --- | --- |
| obra/superpowers v7.0.2 | **설치** | MIT, 15개 스킬 중 8개 채택. `systematic-debugging`이 근본 원인 분석을 강제 |
| supabase/agent-skills v0.1.9 | **설치** | MIT, `supabase`·`supabase-postgres-best-practices` 2개. RLS·마이그레이션 정본 |
| vercel/next.js canary skills | **설치** | Next.js 저장소 자체가 MIT. `next-bundle-optimizer` 1개(+references 3) |
| vercel-labs/agent-skills | 제외 | GitHub API `license: null` → 재배포 권한 확인 불가 |
| anthropics/skills | 제외 | 라이선스 없음 + 문서/아티팩트 도메인 무관 |
| microsoft/playwright-cli (Apache-2.0) | 대체 | 이미 `@playwright/test`+`e2e-testing`+84 E2E가 있어 중복. 필요 시 `npx playwright-cli@0.180.0` |
| microsoft/playwright-mcp | 불가 | MCP는 매 요청 도구 정의를 컨텍스트에 올리고 브라우저 프로세스를 띄운다 |
| upstash/context7 (MIT) | 대체 | MCP 대신 `web_search`/`read_url`, CLI는 `npx ctx7@0.13.1` |
| skills.sh CLI (vercel-labs/skills, MIT) | 미사용 | 자동 업데이트·네트워크 설치 대신 수동 vendoring으로 버전 고정 |

## 2. 구조

```text
docs/skills/sources.json     소스 pin·라이선스·역할 (사람이 관리, 유일한 기준)
vendor/skills/<source>/      고정 사본 + LICENSE + .pin.json(tag/commit/tarballSha256)
docs/ecc/registry.json       304개 인덱스 (자동 생성, source 필드 포함)
.agents/skills/              33개 네이티브 (Freebuff가 실제로 발견)
```

`scripts/ecc/lib.mjs`의 `skillSources()`가 sources.json을 읽고, Registry·설치·검사가 같은 목록을 쓴다.
소스 간 스킬 id가 충돌하면 `ecc:registry`가 실패한다.

## 3. Router 동작

1. 요청 → 유형 분류(`feature`·`bugfix`·`ui`·`db`·`security`·`performance`·`algorithm`·`data`…)
2. 파일 힌트(`supabase/migrations/`·`tests/e2e/`·`src/ui/` 등), 프로젝트 스택, 위험도 계산
3. Registry 304개 점수화: 정책 가중치 + 이름/설명/When to Use + 파일 + 스택 + 호환등급 − off-stack
4. `sourcePreference` 보너스: bugfix→superpowers, db→supabase, performance→nextjs
5. 1~3개 선택(When to Use Jaccard 0.65 초과는 중복 제외), 검증 스킬 함께 출력
6. 선택된 `SKILL.md` 실제 읽기 → 절차 적용 → `npm run check`

## 4. 9개 시나리오 검증 (2026-11-30)

| 요청 | 1순위 | 2순위 |
| --- | --- | --- |
| Supabase Migration·RLS | `supabase-postgres-best-practices` [supabase] | `postgres-patterns` [ecc] |
| Google API 한도 초과 | `api-design` | `error-handling` |
| MapLibre POI 클릭 버그 | `tdd-workflow` | `systematic-debugging` [superpowers] |
| SNS 추천 알고리즘 | `recsys-pipeline-architect` | `benchmark` |
| React 렌더링 성능 | `react-performance` | `benchmark-optimization-loop` |
| 트리플 UI/UX | `frontend-patterns` | `frontend-a11y` |
| Galaxy Z Fold 반응형 | `frontend-patterns` | `frontend-a11y` |
| TS 오류·E2E 실패 | `tdd-workflow` | `verification-loop` |
| 보안·코드 리뷰 | `security-review` | `workspace-surface-audit` |

설계상 의도한 대로 **DB는 Supabase 소스, 버그는 근본 원인 스킬, 나머지는 ECC**가 우선한다.
`next-bundle-optimizer`는 React 성능 시나리오에서 3순위권으로 밀리는데, 렌더링 최적화 질문에는
`react-performance`가 더 직접적이기 때문이다. 번들·의존성 질문에는 1순위가 된다.

## 5. 토큰 최적화

- Registry는 디스크 인덱스다. 본문은 선택된 1~3개만 읽는다.
- Freebuff에 이름·설명이 노출되는 네이티브는 33개로 제한(외부 4개: `systematic-debugging`,
  `verification-before-completion`, `supabase-postgres-best-practices`, `next-bundle-optimizer`).
- 중복 제거: superpowers의 `test-driven-development`는 ECC `tdd-workflow`와 목적이 같아 설치하지 않았다.
- MCP·Subagent는 기본 비활성. `spawn_agents`가 없는 세션은 단일 모델 단계로 대체한다.

## 6. 유지보수

```bash
npm run ecc:install && npm run ecc:registry && npm run ecc:check   # 순서 중요
```

- `ecc:check` 9개 항목: pin 일치, vendor 구조, Registry 신선도, **native 설치 목록 일치**,
  소스 pin·라이선스·자동업데이트 꺼짐, 정책 참조 유효, 네이티브 무결성, 위험 표면, 사용 기록.
- 업데이트: 새 태그 tarball을 `/tmp`에 받아 `vendor/skills/<id>` 교체 → `.pin.json`·`sources.json` 갱신 → 위 3개 명령.
- 삭제: `sources.json`에서 제거 + `vendor/skills/<id>` 삭제 → install → registry.
  `skill-set.json`에 남아 있으면 check가 실패한다(조용한 누락 방지).

## 7. 한계

- 스킬 **자동 실행**은 미검증. 이 세션 도구 목록에 `skill` 실행 도구가 없어 "Router → SKILL.md 읽기 → 적용"으로 검증했다.
- `next-bundle-optimizer`의 `next analyze`는 Turbopack 전용이며 16.4.6에서 동작 확인만 했고,
  실제 번들 감소 수치는 측정하지 않았다(변경 없이 audit만 가능).
- superpowers의 서브에이전트·worktree·브랜치 마무리 스킬은 이 저장소 절차(승인 없는 Commit/Push 금지)와 맞지 않아 제외했다.
