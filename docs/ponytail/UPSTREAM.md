# Ponytail upstream — 적용 기록

PINLOG는 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail)의 공식 규칙을
**요약·재해석하지 않고 원문 그대로** 이 저장소에 두고 참조한다.

## 고정 버전

| 항목 | 값 |
|---|---|
| 버전 | **v5.3.3** |
| Git commit | `96608e078b2d5ea607c5c3b8b5a54d1c1fba6846` |
| 커밋 시각 | 2026-10-29T11:59:31Z |
| 라이선스 | MIT — `Copyright (c) 2026 DietrichGebert` |
| 원문 위치 | `docs/ponytail/upstream/` |

## 가져온 파일

| 원문 | 이 저장소 |
|---|---|
| `AGENTS.md` | [`upstream/AGENTS.md`](upstream/AGENTS.md) |
| `LICENSE` | [`upstream/LICENSE`](upstream/LICENSE) |
| `README.md` | [`upstream/README.md`](upstream/README.md) |
| `INSTALL.md` | [`upstream/INSTALL.md`](upstream/INSTALL.md) |
| `skills/ponytail/SKILL.md` | [`upstream/skills/ponytail/SKILL.md`](upstream/skills/ponytail/SKILL.md) |
| `skills/ponytail-audit/SKILL.md` | [`upstream/skills/ponytail-audit/SKILL.md`](upstream/skills/ponytail-audit/SKILL.md) |
| `skills/ponytail-review/SKILL.md` | [`upstream/skills/ponytail-review/SKILL.md`](upstream/skills/ponytail-review/SKILL.md) |
| `skills/ponytail-debt/SKILL.md` | [`upstream/skills/ponytail-debt/SKILL.md`](upstream/skills/ponytail-debt/SKILL.md) |
| `skills/ponytail-gain/SKILL.md` | [`upstream/skills/ponytail-gain/SKILL.md`](upstream/skills/ponytail-gain/SKILL.md) |
| `skills/ponytail-help/SKILL.md` | [`upstream/skills/ponytail-help/SKILL.md`](upstream/skills/ponytail-help/SKILL.md) |

파일 내용은 upstream과 동일하게 유지한다. 프로젝트 사정에 맞춘 설명은 이 문서와
`AGENTS.md`의 참조 절에만 쓰고 `upstream/` 안의 원문은 고치지 않는다.

## 설치 방식 — instruction-only, Full 모드

Freebuff/Codebuff는 Ponytail 플러그인의 slash-command host가 아니다. 따라서 공식
`INSTALL.md`의 "Any other agent" 경로를 따른다.

1. 공식 규칙·스킬 원문을 저장소에 vendoring한다 (위 표).
2. `AGENTS.md`가 원문 `upstream/AGENTS.md`와 필요한 `SKILL.md`를 읽으라고 지시한다.
   `CLAUDE.md`, `FREEBUFF.md`도 같은 지시를 갖는다.
3. 기본 모드는 **Full**이다. 새 세션도 저장소의 `AGENTS.md`를 읽으므로 같은 규칙이 적용된다.
4. `/ponytail`, `/ponytail-audit` 같은 명령은 이 환경에서 제공되지 않는다. 대신 해당
   `SKILL.md`의 절차를 직접 수행한다.

### 공식 명령 구조

upstream은 명령을 `commands/*.toml`과 호스트별 plugin manifest로 배포한다. 이 저장소는
명령 실행 파일을 가져오지 않고, 명령이 호출하는 스킬 원문만 가져왔다.

| 명령 | 하는 일 | 이 저장소에서 |
|---|---|---|
| `/ponytail [lite \| full \| ultra \| off]` | 강도 설정·확인 | `AGENTS.md`에 Full 기본값을 명시 |
| `/ponytail-review` | 현재 diff 리뷰 (버그·보안·부하·테스트·속도·삭제 후보) | `skills/ponytail-review/SKILL.md` 절차 |
| `/ponytail-audit` | 저장소 전체 진단, 우선순위 정렬 | `skills/ponytail-audit/SKILL.md` 절차 |
| `/ponytail-debt` | 미룬 `shortcut:` 주석을 부채 원장으로 수집 | `skills/ponytail-debt/SKILL.md` 절차 |
| `/ponytail-gain` | 측정된 성과 표시 | `skills/ponytail-gain/SKILL.md` 절차 |
| `/ponytail-help` | 명령 빠른 참조 | `skills/ponytail-help/SKILL.md` 절차 |
| `/ponytail band ...` | Claude Code 전용 비용 밴드 | 해당 없음 (호스트 기능) |

명령은 skill-capable host에서만 동작한다. 이 프로젝트의 Freebuff/Codebuff 세션은
instruction-only이므로 표의 “이 저장소에서” 열을 따른다.

## 사용하는 절차

| 상황 | 원문 |
|---|---|
| 기본 코드 작성·수정 규칙 (Full) | `upstream/AGENTS.md`, `upstream/skills/ponytail/SKILL.md` |
| 전체 진단 | `upstream/skills/ponytail-audit/SKILL.md` |
| 변경 리뷰 | `upstream/skills/ponytail-review/SKILL.md` |
| 기술 부채 정리 | `upstream/skills/ponytail-debt/SKILL.md` |
| 성과 측정 | `upstream/skills/ponytail-gain/SKILL.md` |
| 사용법 | `upstream/skills/ponytail-help/SKILL.md` |

## 업데이트 절차

1. upstream의 새 tag/commit을 확인하고 아래 표를 갱신한다.
2. 위 표의 파일을 **같은 commit**에서 다시 받아 `upstream/`을 교체한다.
3. `LICENSE`의 저작권 표시가 바뀌지 않았는지 확인한다.
4. `npm run check`, `npm run wiki:check`를 통과시킨다.
5. `wiki/concepts/ponytail-development-rules.md`와 `wiki/log.md`에 버전·commit·변경 이유를 남긴다.

```bash
BASE=https://raw.githubusercontent.com/DietrichGebert/ponytail/<commit>
curl -fsSL "$BASE/AGENTS.md" -o docs/ponytail/upstream/AGENTS.md
# LICENSE, README.md, INSTALL.md, skills/*/SKILL.md 도 같은 방식
```

## 라이선스

MIT. 원문 라이선스 전문은 [`upstream/LICENSE`](upstream/LICENSE)에 있으며,
`Copyright (c) 2026 DietrichGebert` 표시를 유지한다. 이 저장소의 프로젝트 코드는 별도
라이선스를 따르지 않는다(비공개 프로젝트).
