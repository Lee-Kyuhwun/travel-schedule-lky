# 추천 파이프라인 오프라인 평가 산출물

- `report.json`, `report.md` — `scripts/eval-discovery.mjs` 가 만든 측정값과 계산식.
- 골드셋: `data/eval/gold-set.json` (tune/holdout 분리, 각 행이 DB `discovery_evidence` 1행에 대응).
- 재현: `node --experimental-strip-types scripts/eval-discovery.mjs` (package.json 수정 없음).
- 자격: `.env.local` 의 `SUPABASE_SERVICE_ROLE_KEY` 를 우선 사용한다. 이 환경의 `.env.local` 에는 없어 `npx supabase status -o env` 의 로컬 service role 키를 읽는다. 키 값은 어디에도 출력·저장하지 않는다.
- `EVAL_TODAY` 로 평가 기준일을 바꿀 수 있다. 기본값은 골드셋 확인일과 같은 `2026-11-29` 이다. 실행 시각·난수는 결과에 영향을 주지 않는다.
- tune 은 파라미터 선택 전용, holdout 는 같은 설정을 적용한 단일 관찰값이다. 상세 한계는 [report.md](report.md) 참고.
