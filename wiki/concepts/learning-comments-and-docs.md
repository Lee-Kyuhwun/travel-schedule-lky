# 학습용 주석과 docs 8문서

Java/Spring 개발자가 이 프로젝트를 학습·포트폴리오·면접에 쓸 수 있도록 만든 자료. **동작은 바꾸지 않고 주석과 문서만 추가**했다.

## 소스 주석 규칙

- 모든 직접 작성 파일 상단에 `@file` 헤더: 역할 / 의존성 / 데이터 흐름 / Java 대응 / 학습 문법 5항목.
- 함수·컴포넌트는 JSDoc(목적·매개변수·반환·실행 시점), 중요한 줄은 인라인으로 "왜"를 설명.
- 반복 문법은 최초 등장에서 상세히, 이후에는 짧게.
- 제외: `src/lib/database.types.ts`(자동 생성), 라이브러리·빌드 산출물.

## docs 8문서

| 파일 | 내용 |
|---|---|
| `docs/PROJECT_ARCHITECTURE.md` | 스택, 디렉터리, 실행 영역, 레이어↔Spring 대응, 데이터 모델, 인증·저장 흐름 |
| `docs/TYPESCRIPT_GUIDE.md` | const/let, type/interface, 제네릭, 유니온, `?.`/`??`, 구조 분해, 배열 메서드, Promise, import/export, 타입 가드 |
| `docs/JAVA_COMPARISON.md` | Java↔TS 대응표, 구조적 타이핑·null/undefined·동시성·예외 차이, Spring 계층 비교 |
| `docs/FEATURE_GUIDE.md` | 10개 기능의 동작→함수→상태→화면→DB 흐름 |
| `docs/PORTFOLIO_GUIDE.md` | 기술 선택 이유, 7개 문제 해결, 보안·비용, 한계와 개선 |
| `docs/INTERVIEW_QA.md` | 26개 예상 질문과 실제 코드 근거 답변 |
| `docs/LEARNING_ROADMAP.md` | 7단계 학습 순서, 파일별 치트시트, 실습 |
| `docs/GOOGLE_MAPS_API_OPTIMIZATION.md` | Google 호출 전수 분석, 원자 카운터·70/90/100·캐시·모니터, 환경변수·Cloud Console, 전후 호출 수, Java 비교, 검증 한계 |

`docs/` 기존 문서(`adr-0001-nextjs-supabase.md`, `database.md`)는 그대로 둔다.

## 사실 관계 원칙

- 사용하지 않는 기술(Redux, JPA, Jest, Tailwind, NextAuth, ESLint)은 "없음"으로 명시.
- 성능 수치·사용자 수 등 확인되지 않은 성과는 쓰지 않는다.
- 검증은 `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run wiki:check` 로 확인한 것만 기록.
