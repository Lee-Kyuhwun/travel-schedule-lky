---
title: Git 저장소 위생과 .gitignore
type: concept
updated: 2026-11-28
sources: [.gitignore, .claude/launch.json, .portfolio-local/, .hiring-panel/, AGENTS.md]
---

# Git 저장소 위생과 .gitignore

## 1. 목적

서비스 코드·마이그레이션·테스트·기술 문서만 Git에 남기고, 포트폴리오·채용 자료·로컬 도구 설정·빌드 캐시는 로컬에 둔다. 특히 `.gitignore`에만 추가하고 이미 추적 중인 파일을 그대로 두면 계속 커밋되므로, **추적 해제와 ignore 규칙을 함께** 확인한다.

## 2. 이번 추적 정리

| 파일 | 처리 | 근거 |
|---|---|---|
| `.claude/launch.json` | Git 추적에서 제거, 로컬 파일 유지 | `npm run dev`와 같은 로컬 실행 설정이고 코드·문서에서 참조하지 않는다. 150B. |
| `.portfolio-local/` | 이미 비추적, 루트 ignore 추가 | 포트폴리오 원본·백업 보존용 |
| `.hiring-panel/` | 이미 비추적, 루트 ignore 추가 | 채용 패널 결과물, 서비스 코드 아님 |
| `.freebuff/` | 이미 자체 `.gitignore`로 제외, 루트 ignore 추가 | 에이전트 로컬 메타데이터 |
| `.env.local`, `.env.*` | 비추적, ignore 유지 | 실제 키·로컬 설정. `.env.example`만 추적 |

`docs/INTERVIEW_QA.md`는 채용 패널 생성물이 아니라 실제 코드 근거로 작성된 기술 문서이고 [학습용 주석과 docs](learning-comments-and-docs.md)에서 참조하므로 유지했다. `docs/`의 나머지 기술 문서와 `wiki/`도 유지한다.

## 3. .gitignore 구성

Next.js 공식 `create-next-app` 템플릿, GitHub `Nextjs.gitignore`, Vercel의 로컬 메타데이터 제외, Supabase의 Next.js 예제를 기준으로 이 프로젝트에 필요한 항목만 골랐다.

- **의존성·빌드**: `/node_modules/`, `/.next/`, `/out/`, `/dist/`, `/build/`, `/.turbo/`, `/.cache/`, `*.tsbuildinfo`, `/next-env.d.ts`
- **테스트·커버리지**: `/coverage/`, `/.nyc_output/`, `/test-results/`, `/playwright-report/`, `/blob-report/`, `/playwright/.cache/`
- **환경변수·인증서**: `.env`, `.env.*`, `!.env.example`, `*.pem`
- **로컬 Supabase**: `/supabase/.temp/`, `/supabase/.branches/`
- **OS·에디터·로그·임시 파일**: `.DS_Store`, `Thumbs.db`, `*.log`, `*.tmp`, `*.swp`, `*.swo`, `*~`, `*.bak`, `*.orig`, `*.rej`, `/.idea/`, `/.vscode/`
- **Vercel**: `/.vercel/`
- **별도 작업물**: `/portfolio/`, `/.portfolio-local/`, `/.hiring-panel/`, `/docs/PORTFOLIO_GUIDE.md`
- **AI·로컬 도구**: `/.claude/`, `/.freebuff/`

`supabase/.gitignore`는 Supabase CLI가 만드는 중첩 규칙(`.temp`, `.branches`, dotenvx)이라 삭제하지 않았다. 루트 규칙과 중복되지만 Supabase 도구가 저장소 루트와 별개로 읽는 파일이라 유지한다.

## 4. 보존한 파일

- `src/`, `tests/`, `supabase/migrations/`, `supabase/config.toml`
- `benchmarks/bench-realistic.mjs`, `benchmarks/optimizer/bench.{json,csv,html}`, `scripts/bench*.mjs`
- `wiki/` 전체와 `wiki/artifacts/adaptive/` 측정 스냅샷
- `docs/` 기술 문서, `README.md`, `AGENTS.md`·`CLAUDE.md`·`FREEBUFF.md`
- `.env.example`, `package.json`, `package-lock.json`, `public/` 서비스 아이콘·manifest·SW

`benchmarks/optimizer/bench.json`(약 3.4MB)과 Wiki 썸네일(약 7.3MB)은 다시 만들 수 있지만, 이전 벤치마크·레이아웃 검증의 근거이므로 삭제하지 않았다. 자동 생성물이라는 이유만으로 과거 측정 결과를 지우지 않는다.

## 5. 검증

- `git ls-files`: **초기 200 → `.claude` 제거 199 → 신규 Wiki 1개 포함 최종 200개** (순수 정리 1개 감소, 문서 1개 증가)
- 제거: `.claude/launch.json` 1개, 150B
- `git ls-files -ci --exclude-standard`: 추적 중이면서 ignore되는 파일 없음
- `git check-ignore`: `.claude/launch.json`, `.freebuff/`, `.env.local`, `.next/`, `tsconfig.tsbuildinfo`, `supabase/.temp/`, `.hiring-panel/`, `.portfolio-local/`, `.vercel/`, 테스트 산출물이 모두 제외됨
- `.env.example`은 ignore되지 않음
- 인덱스만으로 만든 임시 체크아웃에서 `npm ci`(53 packages) → `npm run check` **97/97** → `npm run build` **13 routes** 통과
- 현재 추적 파일에서 실제 API 키 패턴 없음. 과거 `AIza` 검색은 `src/googleUsage.ts`의 키 마스킹 정규식이며 실제 키가 아니다. `.env` 계열 파일은 과거 이력에도 없다.
- 이번 작업은 `.gitignore`와 로컬 설정 추적 해제만 하므로 Git 이력 재작성·Force Push를 하지 않았다. 스테이징된 문서를 포함한 `.git`은 약 9.7MB이고 pack은 8.33MiB로 유지된다.

## 6. 한계와 후속

- 이번 변경은 **스테이징만** 했고 커밋·Push하지 않았다. 사용자가 diff를 확인한 뒤 커밋해야 원격에 반영된다.
- `.claude/launch.json`은 과거 커밋에는 150B로 남아 있다. 민감 정보가 아니고 이력 재작성 비용이 더 크므로 제거하지 않았다.
- 작업 중 다른 세션이 `src/hotpepper.ts`, `src/hotpepper.test.ts`, `src/logic.ts`, `src/places.ts`, `src/app/api/v1/hotpepper/route.ts`, 새 `src/ranking.ts`를 수정·추가했다. 이 변경은 이번 정리와 무관하므로 건드리지 않았고, 클린 체크아웃 검증에도 포함하지 않았다.
- `npm run test:rls`와 E2E는 실행하지 않았다. 이번 변경은 화면·스키마·API 동작을 바꾸지 않는다.
