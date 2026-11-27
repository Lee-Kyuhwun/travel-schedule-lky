# FREEBUFF.md — PINLOG

Freebuff(Codebuff)로 작업할 때의 지침. 지도 기반 여행 일정 앱 (Next.js 16 + React 19 + TypeScript + Supabase). 프로젝트 지식은 `wiki/` 에 있다.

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

위키 규칙 전문은 `wiki/SCHEMA.md`. 같은 규칙이 `AGENTS.md`, `CLAUDE.md` 에도 있고, 어긋나면 `wiki/SCHEMA.md` 가 우선이다.
