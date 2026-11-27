# LLM Wiki 스키마 (PINLOG)

이 폴더(`wiki/`)는 LLM 이 **직접 쓰고 유지하는** 프로젝트 지식 베이스다. 사람은 읽고 질문하고 방향을 정한다. 질문마다 코드를 처음부터 다시 읽지 않도록, 작업에서 얻은 지식을 한 번 정리해 계속 최신으로 둔다.
이 파일이 위키의 스키마(규칙)다. `AGENTS.md` / `CLAUDE.md` / `FREEBUFF.md` 는 모두 이 파일을 따르라고 지시한다.

## 3개 층

| 층 | 위치 | 규칙 |
|---|---|---|
| Raw sources | git 이력, `docs/`, 코드, `supabase/migrations/` | 위키가 **수정하지 않는다**. 읽기 전용 근거 |
| Wiki | `wiki/**` | LLM 이 전적으로 소유. 만들고, 고치고, 교차 링크를 유지한다 |
| Schema | 이 파일 + 에이전트 지시 파일 | 사람과 LLM 이 함께 발전시킨다 |

## 폴더

```
wiki/
  SCHEMA.md      이 파일
  index.md       전체 카탈로그 (페이지마다 링크 + 한 줄 요약). 모든 ingest 에서 갱신
  log.md         시간순 기록 (append-only)
  overview.md    프로젝트 한눈에 보기
  features/      기능 페이지 (사용자가 보는 것)
  concepts/      설계·규칙 페이지 (왜 이렇게 했나)
  sources/       raw 소스 요약 (git 이력 등)
  issues.md      모순·낡은 문서·빈 곳·할 일
```

## 페이지 형식

파일명은 `kebab-case.md`, 본문은 한국어. 맨 위에 frontmatter:

```yaml
---
title: 사올 것 리스트
type: feature        # overview | feature | concept | source | issue
updated: 2026-11-27  # 마지막으로 고친 날짜
sources: [7e4b4d9, supabase/migrations/20261125120000_shopping.sql]  # 커밋 해시·파일 경로
---
```

- 다른 페이지는 **상대 경로 마크다운 링크** `[텍스트](../concepts/x.md)` 로 건다 (GitHub 와 Obsidian 모두에서 열린다).
- 사실에는 근거(커밋 해시, 파일 경로)를 붙인다. 확인하지 않은 것은 "미확인"이라고 적는다. 추측으로 채우지 않는다.
- 새 정보가 기존 서술과 어긋나면 덮어쓰지 말고 `issues.md` 에 모순으로 적고, 맞는 쪽으로 고친 뒤 이유를 로그에 남긴다.

## log.md 형식

항상 맨 아래에 추가한다. 항목 첫 줄은 아래 접두어를 지킨다(`grep "^## \[" wiki/log.md | tail -5` 로 파싱된다).

```
## [YYYY-MM-DD] <종류> | <제목>
- 바꾼 것 / 건드린 페이지
- 근거: 커밋 해시 또는 파일
```

종류: `setup` · `ingest`(작업·소스 반영) · `query`(질문 답이 새 페이지가 됨) · `lint`(점검) · `fix`(위키 오류 수정)

## 작업 (Operations)

### Ingest — **코드·스키마·문서를 바꾸는 모든 작업이 끝날 때마다 필수**
1. 무엇을 왜 바꿨는지 정리한다 (커밋 메시지 수준이 아니라, 나중에 읽을 사람이 알아야 할 것: 결정, 제약, 함정).
2. 관련 `features/`·`concepts/` 페이지를 **고친다**. 없으면 만든다. 한 작업이 여러 페이지를 건드리는 것이 정상이다.
3. `index.md` 에 새 페이지를 넣고 바뀐 페이지의 한 줄 요약을 갱신한다.
4. `log.md` 맨 아래에 항목을 추가한다.
5. 낡아진 문서(README, `docs/database.md` 등)를 발견하면 고치거나 `issues.md` 에 적는다.
6. 커밋 전에 `npm run wiki:check` 를 실행한다. (커밋 시 git hook 이 같은 검사를 한다)

### Query
질문을 받으면 `index.md` 를 먼저 읽고 관련 페이지를 연 뒤 답한다. 새로 알아낸 비교·분석·결론이 가치 있으면 페이지로 저장하고 `query` 로그를 남긴다.

### Lint
요청이 있을 때 점검한다: 페이지 간 모순, 낡은 주장, 들어오는 링크가 없는 고아 페이지, 페이지가 없는 중요 개념, 빠진 교차 링크. 결과는 `issues.md` 와 `lint` 로그에 남긴다.

## 강제 장치

- `.githooks/pre-commit`: `src/ supabase/ tests/ docs/ package.json README.md` 를 바꾸는 커밋에 `wiki/log.md` 의 새 `## [` 항목이 없으면 커밋을 막는다. 위키 갱신이 필요 없는 작업(오타 등)은 `WIKI_SKIP=1 git commit ...` 으로 건너뛰되, 이유를 커밋 메시지에 적는다.
- `npm run wiki:check`: 커밋 전에 작업 트리 기준으로 같은 검사를 한다. 에이전트는 최종 답변 전에 이것을 돌린다.
- `npm install` 시 `prepare` 스크립트가 `core.hooksPath` 를 `.githooks` 로 설정한다.
