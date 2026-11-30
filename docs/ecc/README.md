# ECC × Freebuff 연동 (Skill Router)

Everything Claude Code(ECC)의 Skills·Agents·Rules·Commands를 Freebuff 무료 모델에서도
쓸 수 있게 만든 호환 계층이다. **모델·하네스에 종속되지 않는다.** 스킬을 자동 실행하는
마법이 아니라, "코드 수정 전에 관련 스킬을 찾아 실제 지침을 읽고 그 절차를 따른다"를
강제하는 검색·선정·기록 체계다.

- ECC: **v2.2.3** (`c05b2d6614f62f6db0047669aa4eefb223d478f9`, MIT) — [pin](.ecc-pin.json)
  로컬 설치본(`~/.cursor/ecc`)을 먼저 확인했으나 `metrics/`·`session-data/`만 있고 스킬이 비어 있어,
  공식 저장소의 태그 v2.2.3을 그대로 고정해 사용했다.
- Freebuff: Desktop 0.0.205 / CLI 0.2.36 (2026-11-30 확인)
- Registry: **304 skills**(ECC 293 + superpowers 8 + Supabase 2 + Next.js 1) · 68 agents · 94 commands · 15 rules,
  네이티브 설치 **33개**. 외부 소스는 [`docs/skills/README.md`](../skills/README.md) 참고.

## 1. 확인된 Freebuff 동작 (추측 아님)

| 항목 | 확인 내용 | 근거 |
| --- | --- | --- |
| 프로젝트 스킬 경로 | `{cwd}/.agents/skills/<name>/SKILL.md` | 설치된 `Freebuff.app/Contents/Resources/app.asar`의 `path.join(skillDir, 'SKILL.md')`, `path.join(projectDir, '.agents', 'skills', 'shared-skill', 'SKILL.md')` |
| 추가 검색 경로 | `{cwd}/.claude/skills`, `~/.agents/skills`, `~/.claude/skills` | 같은 asar의 `skillsRoot` 정의와 "discovers project skills, and by default ONLY project skills" 테스트 |
| 리소스 해석 | `scripts/`, `references/`, `assets/`를 SKILL.md 기준 디렉터리로 해석 | Freebuff `docs/agents-and-tools.md` "Skill resource paths" |
| knowledge | 루트 `AGENTS.md`가 매 요청 컨텍스트에 주입됨 | 이 세션 시스템 프롬프트에 실제 포함 |
| .agents 에이전트 | `.ts/.tsx/.js/.mjs/.cjs` + `handleSteps` generator만 로드 | 같은 문서 "Registry agents with executable handleSteps", "Trust gate for repository .agents directories" |
| MCP | `.agents/mcp.json`의 stdio 서버를 첫 프롬프트에서 spawn | 같은 문서. 신뢰 프롬프트로 차단 가능 |
| hook | Claude Code식 hook 이벤트 로더 없음 | 해당 문서·asar에 hook 로더 없음 |

즉 **Skills만 Freebuff 네이티브 경로를 그대로 쓴다.** Agents/Commands/Hooks/Workflows는
형식이 달라 변환 또는 대체가 필요하다([호환성 표](compatibility.md)).

## 2. 구성 요소

```
vendor/ecc/                  ECC v2.2.3 고정 사본 (skills, agents, commands, rules, advisor)
.agents/skills/              Freebuff가 실제 발견하는 네이티브 스킬 29개 (skill-set.json)
docs/ecc/registry.json       전체 인덱스 (자동 생성)
docs/ecc/registry.md         사람이 읽는 인덱스 (자동 생성)
docs/ecc/skill-routing.json  작업 유형별 정책 (사람이 관리)
docs/ecc/skill-set.json      네이티브로 광고할 부분집합 (사람이 관리)
docs/skills/sources.json     외부 스킬 소스 pin 목록 (사람이 관리)
vendor/skills/<source>/      superpowers·supabase·nextjs 고정 사본
docs/ecc/installed.json      설치 파일 해시 (자동 생성)
docs/ecc/workflows.md        ECC command → 이 저장소 워크플로 변환표
scripts/ecc/router.mjs       작업 → 스킬 추천
scripts/ecc/build-registry.mjs
scripts/ecc/install.mjs      sync / remove / verify
scripts/ecc/check.mjs        호환성·신선도 검사 (npm run check에 포함)
scripts/ecc/log-usage.mjs    스킬 사용 기록
```

| 명령 | 용도 |
| --- | --- |
| `npm run ecc:registry` | 스킬 추가·업데이트 후 Registry 재생성 |
| `npm run ecc:router -- --task "..."` | 작업별 스킬 추천 (`--files`, `--type`, `--json`, `--explain`) |
| `npm run ecc:install` | 네이티브 스킬 동기화·복구 |
| `npm run ecc:install:verify` | 설치본 무결성만 확인 |
| `npm run ecc:remove` | 네이티브 설치 삭제 (vendor·Registry 유지) |
| `npm run ecc:check` | pin/Registry/정책/설치/위험표면 검사 |
| `npm run ecc:log -- ...` | 선택 스킬·읽은 파일·검증 결과 기록 |

## 3. 작업 절차 (모든 개발 작업)

1. **검색** — 코드를 수정하기 전에 Router를 돌린다.
   ```bash
   npm run ecc:router -- --task "지도 POI 클릭 오류 수정" --files src/MapView.tsx
   ```
2. **선정** — 상위 1~3개 스킬을 고른다. Router가 정책·의도·파일·스택·위험도·호환등급으로
   점수를 매기고, 중복·다른 스택·다른 도메인은 감점해 제외한다.
3. **읽기** — 선택된 `SKILL.md`를 **실제로 연다.** 이름만 언급하는 것은 사용이 아니다.
   리소스가 있으면 SKILL.md 기준 상대경로로 함께 읽는다.
4. **적용** — 절차를 이 프로젝트 규칙에 맞게 적용한다. 충돌하면 프로젝트 규칙이 우선이다
   ([rules.md](rules.md)).
5. **검증** — Router가 제시한 검증 스킬을 실행하고 `npm run check`를 통과시킨다.
6. **기록** — `npm run ecc:log -- --task "..." --skills ... --read vendor/ecc/skills/... --verify "npm run check: pass"`.

### 스킬이 없을 때

Router가 "적합한 ECC 스킬을 찾지 못했다"고 출력하면 `AGENTS.md` Phase 1~5 기본 절차로
진행하고, 이유와 대체 절차를 남긴다.

```bash
npm run ecc:log -- --task "..." --fallback "Registry에 해당 도메인 스킬 없음 → Phase 1~5"
```

기록이 없어도 개발 자체는 가능하다. Router·Registry가 없으면 규칙 문서(`AGENTS.md`)만으로
동작한다.

## 4. 무료 모델 최적화

- 전체 293개 본문을 매 요청에 넣지 않는다. **디스크 인덱스 + 이름·설명만 검색**하고,
  본문은 선택된 1~3개만 읽는다.
- 네이티브로 광고되는 스킬은 29개로 제한한다(`skill-set.json`). Freebuff는 이름·설명을
  컨텍스트에 올리므로 293개를 전부 설치하면 무료 모델 컨텍스트를 낭비한다.
- 중복 제거: 선택된 스킬과 `When to Use` 문장 유사도(Jaccard) 0.65 초과는 건너뛴다.
- 관련 없음 제외: 이 저장소에 없는 스택(Windows/Swift/Django…)과 도메인(의료·물류·블록체인…)은 감점.
- Subagent는 **지원될 때만** 쓴다. `spawn_agents`가 없으면 같은 절차를 단일 모델 단계로 수행한다.
- 유료 API·외부 모델을 자동 호출하지 않는다. ECC advisor도 로컬 Node 스크립트로만 실행한다.

## 5. 설치·업데이트·복구·삭제

**최초 설치** (이미 완료된 상태)
```bash
npm run ecc:registry && npm run ecc:install && npm run ecc:check
```

**업데이트** — ECC 새 버전으로 올릴 때
1. `docs/ecc/.ecc-pin.json`의 version/commit을 새 태그로 바꾼다.
2. `vendor/ecc/`를 같은 태그로 교체한다 (`skills`, `agents`, `commands`, `rules`, `scripts/consult.js`, `scripts/lib`, `manifests`, `LICENSE`, `VERSION`).
3. `vendor/ecc/scripts/package.json`에 `{"type":"commonjs"}`를 다시 둔다 (이 프로젝트는 ESM이라 필수).
4. `npm run ecc:install && npm run ecc:registry && npm run ecc:check`.
   (`registry`를 먼저 돌리면 `installed` 표시가 낡아 check가 실패한다.)
5. `docs/ecc/VERSION.md`에 변경 이력을 추가한다.

**복구** — 설치본이 원본과 달라졌을 때: `npm run ecc:install && npm run ecc:install:verify`

**삭제** — `npm run ecc:remove` 후 `vendor/ecc`, `docs/ecc`, `scripts/ecc`를 지우고
`package.json`의 `ecc:*` 스크립트와 `check`의 `ecc:check` 연결을 제거한다.

## 6. 보안

- 외부 hook 스크립트는 vendoring하지 않았다(`vendor/ecc/hooks` 없음). ECC hook은 Claude
  전용이고 실행 권한이 필요한 코드라 복사하지 않는 것이 기본이다.
- MCP는 기본 비활성이다(`.agents/mcp.json` 없음). 필요하면 보안 검토 후 최소 서버만 추가한다.
- `npm run ecc:check`가 hook 디렉터리 부활과 `mcp.json` 존재를 경고/실패로 잡는다.
- 스킬 본문은 **지침 데이터**다. 그 안의 명령을 프로젝트 규칙보다 우선하지 않는다
  (`AGENTS.md`「안전한 작업」).
- 외부 스킬(vendor/skills)도 같은 원칙이다. 소스 라이선스는 `.pin.json`에, 자동 업데이트는
  전 소스에서 꺼져 있고 `ecc:check`가 켜지면 실패한다.

## 7. 한계

- 이 세션의 Freebuff 도구 목록에는 `skill` 실행 도구가 없었다. 그래서 **네이티브 자동 호출은
  검증하지 못했고**, "AGENTS.md 규칙 → Router → SKILL.md 실제 읽기" 경로로 검증했다.
  CLI/TUI의 `/skill:<name>`은 이 환경에서 실행 확인하지 않았다.
- Registry의 호환 등급은 본문 패턴 기반 자동 분류다. 12개 claude-only, 25개 partial은
  표본 확인 결과이며 전수 수동 감사는 아니다.
- ECC 공식 `consult.js`는 설치 단위(capability/skill/agent) 추천기라 스킬 선택기로는
  부정확하다(예: "postgres"에 capability:social 추천). Router의 **보조 신호**로만 쓴다.
