# ECC 설치 버전과 변경 이력

## 현재

| 항목 | 값 |
| --- | --- |
| ECC 버전 | **2.2.3** |
| 태그 | `v2.2.3` |
| 커밋 | `c05b2d6614f62f6db0047669aa4eefb223d478f9` |
| 저장소 | https://github.com/affaan-m/ECC |
| 라이선스 | MIT (`vendor/ecc/LICENSE`) |
| 설치일 | 2026-11-30 |
| vendoring 크기 | 약 8.8 MB |

포함: `skills/`(293), `agents/`(68), `commands/`(94), `rules/common`(10), `rules/typescript`(5),
`scripts/consult.js` + `scripts/lib` + `manifests`(공식 advisor), `README.upstream.md`, `LICENSE`, `VERSION`.

제외: `hooks/`(Claude 전용 실행 코드), `workflows/`(Claude Workflow 도구 전용), `ecc2/`(Rust),
`docker/`, `tests/`, `assets/`, 플러그인 매니페스트.

`vendor/ecc/scripts/package.json`은 `{"type":"commonjs"}`만 담은 파일이다. 이 프로젝트가
`"type": "module"`이라 ECC의 CommonJS 스크립트(consult.js, lib/*)를 실행하려면 필요하다.

## 변경 이력

| 날짜 | 버전 | 변경 |
| --- | --- | --- |
| 2026-11-30 | 2.2.3 | 최초 도입. Registry/Router/설치/검사/기록 스크립트 구축, 네이티브 스킬 29개 설치, AGENTS.md 절차 연결 |

## 업데이트 절차

[README §5](README.md#5-설치업데이트복구삭제)를 따른다. 요약:

1. `.ecc-pin.json` 갱신 → 2. `vendor/ecc` 교체 → 3. CJS package.json 재배치 →
2. `npm run ecc:registry && npm run ecc:install && npm run ecc:check` →
3. 이 파일의 "현재" 표와 "변경 이력" 갱신.

## 롤백

이전 커밋의 `vendor/ecc`와 `docs/ecc`를 되돌리고 `npm run ecc:install`을 다시 실행한다.
네이티브 스킬은 `docs/ecc/installed.json`에 기록된 것만 지우므로 사용자가 `.agents/skills`에
따로 넣은 스킬은 영향을 받지 않는다.
