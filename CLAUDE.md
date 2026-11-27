# CLAUDE.md — PINLOG

지도 기반 여행 일정 앱 (Next.js 16 + React 19 + TypeScript + Supabase). 프로젝트 지식은 `wiki/` 에 있다.

## 시작할 때
`wiki/index.md` 를 먼저 읽고 관련 페이지를 연다. 개요·명령·코드 지도는 `wiki/overview.md`.

## LLM Wiki — 작업이 끝나면 반드시 기록한다 (필수)

코드·스키마·테스트·문서·설정을 바꾼 작업은 **끝내기 전에 `wiki/` 를 갱신한다.** 사용자가 따로 시키지 않아도 한다. 규칙 전문은 `wiki/SCHEMA.md`.

1. 관련 `wiki/features/`·`wiki/concepts/` 페이지를 고친다. 없으면 만든다 (결정·제약·함정 중심, 근거로 커밋 해시나 파일 경로를 적는다).
2. `wiki/index.md` 에 새 페이지를 넣고 바뀐 요약을 고친다.
3. `wiki/log.md` 맨 아래에 `## [YYYY-MM-DD] ingest | 제목` 항목을 추가한다 (append-only).
4. 낡아진 문서(README, `docs/`)를 발견하면 고치거나 `wiki/issues.md` 에 적는다.
5. `npm run wiki:check` 를 통과시킨다.
6. 최종 답변에 갱신한 위키 페이지를 적는다.

- 위키에는 확인한 사실만 적는다. 확인하지 못한 것은 "미확인"으로 쓴다.
- `.githooks/pre-commit` 이 코드 변경 커밋에 `wiki/log.md` 항목이 없으면 커밋을 막는다. 위키가 정말 필요 없는 변경(오타 등)만 `WIKI_SKIP=1 git commit` 으로 건너뛰고, 이유를 커밋 메시지에 적는다. hook 을 `--no-verify` 로 우회하지 않는다.
- `docs/`, git 이력은 raw 소스다. 위키가 요약하되 수정은 작업 목적일 때만 한다.
- 질문에 답하다 새로 알아낸 분석·비교가 가치 있으면 위키 페이지로 저장하고 `query` 로그를 남긴다.

같은 규칙이 `AGENTS.md`, `FREEBUFF.md` 에도 있다. 셋이 어긋나면 `wiki/SCHEMA.md` 가 우선이다.
