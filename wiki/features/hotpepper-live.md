---
title: Hot Pepper 실시간 맛집 탭
type: feature
updated: 2026-11-29
sources: [src/HotPepperTab.tsx, src/hotpepper.ts, src/jaKo.ts, src/jaKo.test.ts, src/app/api/v1/hotpepper/route.ts, src/app/api/v1/translate/route.ts, src/translate.ts, src/placeName.tsx, src/TripHome.tsx, src/Sheet.tsx, src/Editor.tsx, src/styles.css, .env.example]
---

# Hot Pepper 실시간 맛집 탭

## 무엇인가
장소 탐색 시트의 **Hot Pepper** 탭에서 지도 중심 주변의 일본 맛집을 실시간으로 조회한다.
Google 검색 결과·보관함과 섞지 않고, Hot Pepper 데이터에는 **저장·일정 추가 동작이 없다**.

- 진입: `Sheet.tsx`의 `PlaceTab` → `Hot Pepper` 탭 → `HotPepperTab`(`src/HotPepperTab.tsx`).
- 기본 조회: 탭을 열면 키워드 없이 지도 중심 주변을 한 번 조회한다(최대 20곳).
- 키워드: 일본어 매장명·음식 종류(예: `ラーメン`, `寿司`)로 다시 조회한다.
- 표시: 한국어 이름·세부 음식 종류·예산·지역·한 줄 소개·영업시간·휴무·사진·Hot Pepper/Google 지도 링크. 이름·음식 종류·영업 안내는 `displayShop`/`jaKo.ts`에서 한국어로 만들고, 일본어 상호 원문은 보조 정보로 두고 복사할 수 있다.
- 표시하지 않음: 평점·리뷰(API가 제공하지 않음), 저장 버튼, 일정 추가 버튼, 지도 핀.

## 데이터 흐름
1. `Editor.tsx`의 `hotPepperSearch(keyword)`가 현재 `view.current`의 중심·반경을 읽는다.
2. 일본 대략 경계(위도 24–46, 경도 122–146) 밖이면 호출하지 않고 빈 결과를 돌려준다.
3. `src/hotpepper.ts`의 `searchHotPepper()`가 `/api/v1/hotpepper`를 호출한다.
4. `src/app/api/v1/hotpepper/route.ts`가 Supabase 로그인을 확인하고, 서버의 `HOTPEPPER_API_KEY`로
   `https://webservice.recruit.co.jp/hotpepper/gourmet/v1/`를 호출한다.
5. 응답은 화면용 최소 필드로 정규화되고, **5분 동안 서버 메모리에만** 캐시된다. 여행 홈의 `mode=food`는 기본 20건 + 음식 키워드 8종×12건을 서버에서 합쳐 중복을 제거한다(최대 116건, 2026-11-29 오사카 90·교토 93·나라 66곳).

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

## 2026-11-29 한국어 표시·다중 검색 검증

- **검색 범위**: 기본 `order=4` 100건 한 번 대신 `FOOD_KEYWORDS = ['ラーメン','うどん','寿司','焼肉','カツ','海鮮','お好み焼き','串カツ']` 별 12건 + 기본 20건을 조회했다. 서버 업스트림 9회, 브라우저 네트워크 요청은 `mode=food` 1회이며 5분 캐시 뒤에는 재사용한다. 2026-11-29 실제 응답은 오사카 90, 교토 93, 나라 66곳이었다(중복 제거 후).
- **분류**: `genre`/`sub_genre`/`catch`/`name`/`intro`에서 근거가 있는 세부 음식만 먼저 고른다. 오사카 90곳의 `cuisine` 분포는 이자카야 14, 야키니쿠 14, 라멘 11, 스시 8, 우동 8, 오코노미야키 8이었다. 기존 단일 100건에서는 이자카야가 55곳이었다. `居酒屋`/`和食`/`ダイニングバー・バル`만으로 분류하지 않고, 우동 전문점이 이자카야로 보이던 사례는 우동을 먼저 고르는 순서로 고쳤다. `食べ放題`/`飲み放題`/`個室`/할인은 음식 종류가 아니라 제공 조건(`offers`)으로 분리했다.
- **번역**: 이름은 광고·설명 접두/접미를 떼고 `name_kana` 음역 → 가나만 남으면 직접 음역 → 한자 읽기 보정 순서다. 소개는 정적 사전 → 필요한 문장만 gtx → MyMemory(`ja|ko`) 순서. 오사카·교토·나라 실제 Hot Pepper 이름은 90/90, 93/93, 66/66 한국어 표시가 나왔다. 라이브 20행과 상세에서 이름·음식 종류·영업 안내의 일본어 잔여는 0이었고, 상세의 `こなれ 難波店` 원문 복사는 클립보드에서 확인했다.
- **비용·약관**: OSM 이름처럼 재사용이 허용된 원문만 Supabase `translation_cache`에 저장한다(`persist:true`). Google/Hot Pepper 원문은 DB에 저장하지 않고 클라이언트 메모리 캐시만 쓴다. 정책 확인에서 `persist:false` 요청은 DB 행을 늘리지 않았고, `persist:true`는 첫 요청 `miss`·두 번째 `hit`였다.
- **브라우저**: 390×844와 1280×900에서 오사카 라이브 20행(HP 17 + Google 3), 음식 종류 8종 이상, 가로 넘침 0, 페이지·콘솔 오류 0. `실시간 불러오기` 응답 완료까지 1.34~1.36초(로컬, 네트워크 1회).
- **검증 명령**: `npm run check` 145/145, `npm run build` 성공, `git diff --check` 통과. 실제 Hot Pepper 키로 데이터를 확인했다. `HOTPEPPER_API_KEY`는 서버에만 둔다.
- **미검증**: Hot Pepper 탭 자체를 브라우저에서 열어 본 검증(홈 라이브 목록·상세는 확인), 실제 Galaxy Z Fold, 교토·나라 화면 전체, 다중 사용자 쿼터 한도. Hot Pepper API SLA·레이트 리밋은 공식 확인하지 못했다. 5분 캐시는 24시간 이내 갱신 조건을 지키지만, 9회 업스트림 조회의 공식 쿼터 보장은 없다.

## 관련 페이지
- [지도 장소 카드·검색](map-place-card-and-search.md) — 같은 장소 시트의 Google 탐색 결과·보관함.
- [Google 장소 데이터 규칙](../concepts/google-places-policy.md) — Google 데이터 저장 제한.
- [무료 지도·장소 API 대안 검토](../concepts/map-api-alternatives.md) — Hot Pepper를 보조 후보로 판정한 배경.
