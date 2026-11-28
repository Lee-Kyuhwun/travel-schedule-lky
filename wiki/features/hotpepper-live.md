---
title: Hot Pepper 실시간 맛집 탭
type: feature
updated: 2026-11-28
sources: [src/HotPepperTab.tsx, src/hotpepper.ts, src/app/api/v1/hotpepper/route.ts, src/Sheet.tsx, src/Editor.tsx, src/styles.css, .env.example]
---

# Hot Pepper 실시간 맛집 탭

## 무엇인가
장소 탐색 시트의 **Hot Pepper** 탭에서 지도 중심 주변의 일본 맛집을 실시간으로 조회한다.
Google 검색 결과·보관함과 섞지 않고, Hot Pepper 데이터에는 **저장·일정 추가 동작이 없다**.

- 진입: `Sheet.tsx`의 `PlaceTab` → `Hot Pepper` 탭 → `HotPepperTab`(`src/HotPepperTab.tsx`).
- 기본 조회: 탭을 열면 키워드 없이 지도 중심 주변을 한 번 조회한다(최대 20곳).
- 키워드: 일본어 매장명·음식 종류(예: `ラーメン`, `寿司`)로 다시 조회한다.
- 표시: 이름·장르·예산·주소·한 줄 소개·영업시간·휴무·사진·Hot Pepper/Google 지도 링크. 장르는 API 원문(일본어)이며 2026-11-28 Google 음식 라벨과 별개다.
- 표시하지 않음: 평점·리뷰(API가 제공하지 않음), 저장 버튼, 일정 추가 버튼, 지도 핀.

## 데이터 흐름
1. `Editor.tsx`의 `hotPepperSearch(keyword)`가 현재 `view.current`의 중심·반경을 읽는다.
2. 일본 대략 경계(위도 24–46, 경도 122–146) 밖이면 호출하지 않고 빈 결과를 돌려준다.
3. `src/hotpepper.ts`의 `searchHotPepper()`가 `/api/v1/hotpepper`를 호출한다.
4. `src/app/api/v1/hotpepper/route.ts`가 Supabase 로그인을 확인하고, 서버의 `HOTPEPPER_API_KEY`로
   `https://webservice.recruit.co.jp/hotpepper/gourmet/v1/`를 호출한다.
5. 응답은 화면용 최소 필드로 정규화되고, **5분 동안 서버 메모리에만** 캐시된다.

## 서버 보안·호출 규칙
- API 키는 `HOTPEPPER_API_KEY`(서버 전용)로만 읽는다. `NEXT_PUBLIC_` 접두어를 붙이지 않는다.
- 로그인 사용자만 조회할 수 있다(`createClient().auth.getUser()`).
- 입력 검증: `lat`/`lng` 범위, `range` 1–5, `count` 1–20, `start` ≥ 1, 키워드 80자.
- Hot Pepper는 오류도 HTTP 200으로 내려주므로 `results.error`를 확인해 502로 바꾼다.
- 원본 응답·키를 DB나 로그에 남기지 않는다. 사진 URL은 `http`면 `https`로 바꾼다.
- 캐시 키는 좌표를 소수점 3자리(약 100m)로 묶고, 최대 100개·5분 TTL. 만료된 항목은 조회 시 무시한다.

## 정책 준수
Hot Pepper Web Service 이용 규칙에 맞춰 **라이브 조회 전용**으로만 붙였다.

- 제3자 DB에 복제·저장하지 않는다. 일정·보관함·localStorage에 Hot Pepper 결과를 넣지 않는다.
- 서버 메모리 캐시는 5분으로, 24시간 이내 갱신 조건보다 짧다.
- 화면 하단에 `Powered by ホットペッパーグルメ Webサービス` 링크를 표시한다.
- 사진이 있을 때 `画像提供：ホットペッパー グルメ`를 표시한다.
- 평점·리뷰는 표시하지 않는다(제공 필드 아님).
- 일본 지역만 지원하므로 지도 중심이 일본 밖이면 호출하지 않는다.

## 설정
`.env.example`에 `HOTPEPPER_API_KEY=`를 추가했다. 실제 키는 `.env.local`에 넣고 개발 서버를 재시작한다.

```dotenv
HOTPEPPER_API_KEY=발급받은_키
```

키가 없으면 탭은 “Hot Pepper API 키가 설정되지 않았어요” 설정 안내를 보여주고, 다른 기능은 그대로 동작한다.
키 발급: <https://webservice.recruit.co.jp/register> (리쿠르트 WEB 서비스 신규 등록).

## 검증과 한계
- `npx tsc --noEmit` 0, `npm test` 40/40, `npm run build` 성공, `npm run wiki:check` 통과, `git diff --check` 통과.
- 실제 `HOTPEPPER_API_KEY`가 없어 **실데이터 응답·사진·키워드 결과는 확인하지 못했다**.
- 문서의 `key=sample`은 레퍼런스 페이지 전용 키라 실제 조회에 쓸 수 없다(`code 2000`).
- 로그인 세션으로 브라우저에서 탭을 클릭해 확인하지 않았다. 미로그인 API 요청은 `proxy.ts`가 `/login`으로 307 리다이렉트하며, 클라이언트는 이를 로그인 오류로 처리한다. 라우트 자체의 401 분기는 직접 호출로 확인하지 않았다.
- Hot Pepper API의 SLA·레이트 리밋은 문서에서 확인하지 못했다. 앱은 로그인과 5분 캐시로 호출을 줄이지만,
  다중 사용자 환경의 할당량 보호는 별도로 두지 않았다.

## 관련 페이지
- [지도 장소 카드·검색](map-place-card-and-search.md) — 같은 장소 시트의 Google 탐색 결과·보관함.
- [Google 장소 데이터 규칙](../concepts/google-places-policy.md) — Google 데이터 저장 제한.
- [무료 지도·장소 API 대안 검토](../concepts/map-api-alternatives.md) — Hot Pepper를 보조 후보로 판정한 배경.
