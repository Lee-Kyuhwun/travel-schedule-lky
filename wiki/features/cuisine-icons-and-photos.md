---
title: 음식 종류별 아이콘·한글 라벨·대체 사진
type: feature
updated: 2026-12-07
sources: [src/logic.ts, src/logic.test.ts, src/places.ts, src/Sheet.tsx, src/Explore.tsx, src/Vault.tsx, src/PlaceDetail.tsx, src/styles.css, https://developers.google.com/maps/documentation/places/web-service/place-types]
---

# 음식 종류별 아이콘·한글 라벨·대체 사진

## 음식 종류별 아이콘

- Google Places 는 `ramen_restaurant`, `sushi_restaurant`, `korean_restaurant`, `barbecue_restaurant` 같은 **세부 타입**을 준다. `logic.ts` 의 `cuisineOf(types)` 가 이를 12가지 `Cuisine` 으로 줄인다.
- `places.ts` 의 `toInfo()` 가 `PlaceInfo.cuisine` 을 채우고, `Cover.tsx` 의 `iconOf(p)` 가 음식 아이콘을 고른다. 음식 종류가 없으면 기존 `CAT_ICON` 을 쓴다.
- 분류: `ramen`(라멘·국수·우동·소바), `sushi`(초밥), `rice`(한·중·일·동남아·인도·돈카츠·냄비요리), `burger`, `pizza`(이탈리아), `fish`(해산물), `bbq`(고기구이·야키토리), `dessert`(디저트), `coffee`(카페·고양이/애견 카페), `beer`(술집·이자카야·칵테일바), `bread`(빵집), `other`(그 외 음식점).
- 적용 위치: 지도 검색 핀(`MapView.rpinHtml`), 목록 타일(`Editor`, `Sheet`, `Vault`, `Explore`), 상세 헤더 아이콘(`PlaceDetail`). 카테고리 칩은 대분류라 기존 `CAT_ICON` 을 유지한다.
- 한계: Google 이 `restaurant` 만 주고 세부 타입이 없으면 `other`(포크·나이프)로 표시된다.

## 음식 종류 한글 라벨 (2026-11-28)

### 배경
일본 음식점 이름은 `一蘭`, `美津の`, `鳥貴族`처럼 음식이 드러나지 않는 경우가 많아, 검색 결과 카드의 이름·카테고리·주소만으로는 무엇을 파는 집인지 알기 어려웠다. 이름을 추측해 번역하지 않고, **API 가 준 타입을 우선** 사용해 음식 종류를 한국어로 표시한다.

### 데이터 출처와 분류 순서
- Google Places (New) 응답에는 `Cuisine`·`Tags` 같은 별도 필드가 없다. 음식 분류 근거는 `primaryType`·`types`이고, 상세 화면의 `primaryTypeDisplayName`은 화면 표시용 이름이다. 이 앱은 검색 응답에서 이미 받는 두 타입 필드만 쓴다.
1. **Google `primaryType` + `types`** — `src/places.ts` 의 `SEARCH_FIELDS` 에 이미 두 필드가 있어 **추가 HTTP 호출·추가 field mask 없이** 분류한다. `toInfo()` 가 `cuisineLabelOf(types, displayName)` 를 호출한다.
2. **공식/향후 세부 타입의 정확한 패턴** — `okonomiyaki_restaurant`, `takoyaki_restaurant`, `udon_restaurant`, `soba_restaurant`, `tsukemen_restaurant`, `tempura_restaurant`, `tendon_restaurant`, `shabu_shabu_restaurant`, `sukiyaki_restaurant`, `tonkotsu_ramen_restaurant`, `gyukatsu_restaurant`, `kaiten_sushi_restaurant` 같은 값이 오면 그 타입 자체를 근거로 쓴다. 2026-11-28 Google 공식 일본 음식 타입 목록에는 이 값들이 없지만, API가 주는 경우를 버리지 않기 위한 매핑이다.
3. **상호명의 명시적 음식 단어** — `규카츠`, `豚骨`, `つけ麺`, `回転寿司`, `お好み焼き`, `たこ焼き`, `天ぷら`, `うどん`, `そば`처럼 이름에 음식이 적힌 경우만 보조로 읽는다. 브랜드명·메뉴·리뷰 텍스트로 추측하지 않는다.
4. **확인 불가면 숨김** — `japanese_restaurant`, `restaurant` 같은 포괄 타입만 있으면 `cuisineLabel` 필드를 만들지 않고 UI 줄도 렌더하지 않는다. `美津の`처럼 이름에도 음식 단어가 없으면 오코노미야키로 추측하지 않는다.

### Google 공식 타입 → 한국어
- `ramen_restaurant` → 라멘
- `sushi_restaurant` → 스시
- `tonkatsu_restaurant` → 돈카츠
- `yakiniku_restaurant` → 야키니쿠
- `yakitori_restaurant` → 야키토리
- `japanese_izakaya_restaurant` → 이자카야
- `japanese_curry_restaurant` → 일본 카레
- `hot_pot_restaurant` → 냄비요리
- `noodle_shop` → 국수
- `seafood_restaurant` → 해산물
- 그 외 `steak_house`, `barbecue_restaurant`, `hamburger_restaurant`, `pizza_restaurant`, `italian_restaurant`, `chinese_noodle_restaurant`, `dim_sum_restaurant`, `korean_barbecue_restaurant`, `korean_restaurant`, `chinese_restaurant`, `thai_restaurant`, `vietnamese_restaurant`, `indian_restaurant`, `mexican_restaurant`, `french_restaurant`, `spanish_restaurant`, `sandwich_shop`, `soup_restaurant`, `salad_shop` 등은 각각 한국어 라벨을 둔다. `food_court`·`meal_takeaway`·`buffet_restaurant`·`breakfast_restaurant`·`brunch_restaurant`·`fast_food_restaurant`처럼 음식 종류가 아니라 장소/영업 형태인 타입은 라벨을 만들지 않는다.
- `bakery`/`cake_shop`/`donut_shop`/`bagel_shop`/`pastry_shop`/`dessert_restaurant`/`dessert_shop`/`ice_cream_shop`, `coffee_shop`/`tea_house`, `pub`/`wine_bar`/`cocktail_bar`/`sports_bar`/`beer_garden`/`brewpub`, `cat_cafe`/`dog_cafe`도 같은 표에 포함한다.
- `japanese_restaurant`, `restaurant`, `cafe`, `bar`, `food` 등은 라벨을 만들지 않는다.

### 이름 보조 규칙
- `豚骨`/`돈코츠` → `돈코츠 라멘`, `つけ麺`/`츠케멘` → `츠케멘`, `回転寿司`/`회전초밥` → `회전초밥`, `牛カツ`/`규카츠` → `규카츠`처럼 **타입보다 구체적인 이름**은 상위 라벨(`라멘`, `스시`, `돈카츠`, `국수`)을 대체한다. 한국어 표기 `라면`·`초밥`·`돈가스`도 같은 보조 신호로 읽는다.
- 이름의 음식 단어가 타입과 무관하면 타입을 신뢰한다. 예: `ramen_restaurant` + 이름 `스시 카레` → `라멘`.
- `카레` 이름 + `japanese_curry_restaurant` 타입은 더 구체적인 `일본 카레`를 유지한다.
- `noodle_shop`처럼 넓은 타입은 `라멘`·`우동`·`소바` 등 더 구체적인 라벨이 있으면 생략한다.
- 여러 타입이 확인되면 최대 2개를 `·`로 연결한다. 예: `japanese_izakaya_restaurant` + `yakitori_restaurant` → `야키토리·이자카야`.

### 외부 소스 검토 (도입하지 않음)
- **OpenStreetMap `cuisine`**: `okonomiyaki` 224개·`takoyaki` 284개·`tempura` 25개(2026-11-28 taginfo 전 세계 기준)로 일본 음식점 전체를 덮기에는 커버리지가 낮다. ODbL 파생 DB의 공유·표시 의무와 공용 Overpass의 앱 백엔드 사용 제한도 있어 이번에는 쓰지 않았다.
- **Hot Pepper Gourmet API**: 실제 가게 데이터가 풍부하지만 API 키가 필요하고, 캐시를 24시간 이내 갱신·삭제해야 하며 제3자 DB 복사·재배포가 금지된다. 현재 앱은 실시간 조회 탭에만 쓰고 Google 검색 결과의 분류 소스로 섞지 않는다.
- **Tabelog**: 공개 API와 허용 가능한 이용 조건을 확인하지 못해 제외했다.
- **결론**: 추가 호출·약관 위험 없이 이미 받은 Google `types`와 명시적 상호명만 사용한다. 커버리지가 부족한 메뉴 수준 정보는 표시하지 않는다.

### 표시 위치
- 검색 결과 카드: `src/Sheet.tsx` `PlaceCard`, `src/Explore.tsx` `CityPlace` — 이름/현지 원문 아래, 카테고리·주소 위.
- 지도 마커 클릭 상세: `src/PlaceDetail.tsx` `.pd-head` — 이름 아래 `pd-cuisine`.
- 일정 항목 수정: `src/Sheet.tsx` `ItemEdit` — 이름 아래.
- 보관함: `src/Vault.tsx` `VaultRow` — 이름 아래.
- `src/styles.css` `.pcard-cuisine, .pd-cuisine` — `--accent-deep` 색, `overflow-wrap: anywhere`. 별도 아이콘·배지·툴팁을 추가하지 않아 기존 사진·평점·주소·영업시간 줄의 위계를 유지한다.
- 라벨이 없으면 `<small>` 자체를 렌더하지 않아 빈 줄이 생기지 않는다.

### API 비용·캐시
- **추가 HTTP 호출 0회.** `SEARCH_FIELDS` 는 이미 `primaryType`·`types` 를 요청한다. 상세 카드의 `place` 도 검색/`ensure()` 의 `SEARCH_FIELDS` 응답에서 오므로 같은 `cuisineLabel` 을 쓴다. 사진·후기용 `DETAIL_FIELDS` 는 타입 필드를 추가하지 않았다. 검색 결과 1건당 정적 배열 필터 1회뿐이다.
- 정적 매핑은 `logic.ts` 모듈 상수라 번역 API·DB·localStorage를 쓰지 않는다. 같은 장소를 다시 열어도 재번역·재분류하지 않는다.
- Google 콘텐츠인 `cuisineLabel` 은 `PlaceInfo` 의 **런타임 캐시**에만 둔다. `localStorage`·Supabase에 저장하지 않는다. 기존 Supabase 캐시는 정책상 허용된 `place_id`/`lat`/`lng` 좌표뿐이라 음식 라벨 저장 용도로 사용하지 않는다.
- 기존 저장 장소는 열 때 `ensure()`/`useDetail()` 로 다시 조회하면서 자연스럽게 라벨이 채워진다. 일괄 재조회·백필을 하지 않는다.
- 2026-11-28 Node에서 `cuisineLabelOf` 20만 회 실행: 139.9ms, **0.70µs/회**(같은 프로세스, 단일 측정). 네트워크·렌더링 시간은 포함하지 않는다.

### 음식 종류 필터 검토
- 이번 변경에서는 **별도 음식 종류 필터를 추가하지 않았다.** 현재 카테고리 칩(`음식점`·`카페`·`술집`·`빵집`)과 Google 주변 검색의 `includedTypes`/`fitness` 구조를 유지한다.
- 이유: ① Google `types`는 장소마다 조합이 달라 단일 필터 키가 안정적이지 않다 ② 라벨은 표시용 문자열이라 필터 키로 쓰면 번역·표기 변경에 취약하다 ③ 모바일 시트의 칩이 이미 많아 세부 칩을 추가하면 탐색 비용이 커진다.
- 후속으로 필요하면 라벨이 아니라 **확인된 Google 타입 키**(`ramen_restaurant` 등)를 기준으로 한 칩/선택 필터를 검토한다. 서버 검색 조건을 바꾸는 게 아니라 현재 결과를 클라이언트에서 거르는 방식이면 추가 API 호출은 0회다.

### 검증
- `npm run check`: `tsc --noEmit` 0, 테스트 **61/61** 통과.
- `npm run build`: Next.js 16.4.6 프로덕션 빌드 성공.
- `git diff --check`: 공백 오류 0.
- 공식 타입 fixture(실제 Google 응답 아님)로 확인한 대표값:

| 도시 | 상호명 | 가정한 타입 | 표시 |
|---|---|---|---|
| 오사카 | 一蘭 道頓堀店 | `ramen_restaurant` | 라멘 |
| 오사카 | 美津の | `japanese_restaurant` | 표시 안 함 |
| 오사카 | 焼肉ライク 梅田店 | `yakiniku_restaurant` | 야키니쿠 |
| 오사카 | 鳥貴族 梅田店 | `japanese_izakaya_restaurant`, `yakitori_restaurant` | 야키토리·이자카야 |
| 오사카 | スシロー 難波店 | `sushi_restaurant` | 스시 |
| 교토 | 本家 第一旭 本店 | `ramen_restaurant` | 라멘 |
| 교토 | 牛カツ京都勝牛 四条河原町 | `tonkatsu_restaurant` | 규카츠 |
| 교토 | 京極かねよ | `seafood_restaurant` | 해산물 |
| 나라 | 志津香 公園店 | `japanese_restaurant` | 표시 안 함 |
| 나라 | 中谷堂 | `japanese_restaurant` | 표시 안 함 |
| 나라 | 麺闘庵 | `noodle_shop` | 국수 |

- 단위 테스트는 공식 타입, 복수 타입, 이름 보조, 이름과 타입이 충돌할 때 타입 우선, 확인 불가, 카페, 국수 상위 라벨 생략, 비공식 세부 타입 패턴을 고정한다(`src/logic.test.ts`).

### 한계·미확인
- 실제 Google Places 응답의 `types` 조합은 API 키·일일 할당량 때문에 **확인하지 못했다.** 위 표의 타입은 공식 타입 문서와 대표 업종을 바탕으로 한 fixture다.
- `一蘭`의 돈코츠, `美津の`의 오코노미야키처럼 **메뉴/조리법 수준**은 Google `types`에 없고 이름에도 없으면 표시하지 않는다. `리뷰 요약` 텍스트를 파싱해 추측하지 않는다.
- 실제 브라우저에서 검색 카드·지도 상세·보관함의 줄바꿈/높이를 클릭해 확인하지 않았다. CSS는 기존 `small` 줄과 같은 흐름이고 `overflow-wrap`만 추가했지만, 320px·폴더블 힌지 실기기 시각 검증은 미확인이다.
- `Hot Pepper` 탭의 `genre`는 `cuisineLabelOf` 대상이 아니지만, 2026-11-29부터 `jaKo.ts`의 `displayShop`·`classifyFood`가 별도로 한국어 세부 음식 종류를 만든다. 원문 장르는 보조 정보로 남는다.
- `cuisineLabel`은 Google 콘텐츠이므로 DB에 저장하지 않는다. 따라서 저장 장소를 오프라인/할당량 소진 상태에서 열면 라벨도 보이지 않는다(이름·평점과 같은 정책).
- 음식 종류별 검색·필터와 Supabase 영구 분류 캐시는 구현하지 않았다.

## 사진: Google 다음 Wikimedia Commons

- Google Places 사진은 결제가 연결된 표준 키에서만 온다. Maps Demo Key 는 사진·후기를 응답에서 제외한다 → [Google 장소 데이터 규칙](../concepts/google-places-policy.md).
- `PlaceDetail` 은 Google 사진이 없으면 `useCommonsPhotos()` 로 `/api/v1/place-image` 를 호출한다. Google 상세가 실패한 경우에도 좌표로 시도한다.
- 라우트는 Commons `geosearch`(반경 250m, 파일 20개)로 후보를 받고, **파일 제목에 장소 이름(한국어) 또는 현지 원문 이름 토큰이 들어간 사진만** 최대 3장 채택한다. 주변의 무관한 풍경 사진을 매장 사진으로 오해하지 않게 하기 위해서다.
- 출처 표기: 사진마다 작성자 이름을 파일 설명 페이지 링크로 걸고, 카드 아래에 `사진: Wikimedia Commons · <라이선스>` 를 표시한다. 응답은 1일 캐시한다.
- 매칭되는 사진이 없으면 갤러리 영역을 렌더하지 않고 `Google 지도에서 사진 보기` 링크만 둔다(2026-11-28). **없는 사진을 만들어 보여주지 않는다.**
- 2026-11-27 확인: 카니도라쿠 도톤보리 본점(34.6685, 135.5012)은 사진 1장(CC BY 3.0), 존재하지 않는 상호는 0장.

## PINLOG DB 장소의 음식 종류 표시 (2026-12-06)
- 문제: 상세 '이 근처 맛집·명소'와 지도 저장 장소 결과는 DB(OpenStreetMap) 장소라 사진이 거의 없고, 아이콘이 모두 포크·나이프라 무엇을 파는지 알 수 없었다.
- `poiCuisineOf({ cuisine, name, native })`(`src/logic.ts`): OSM `cuisine` 값(`chinese`, `ramen;japanese`)을 `${값}_restaurant` 로 바꿔 기존 Google 타입 표(`cuisineLabelOf`)를 재사용하고, 상호명·OSM 값에 이름 규칙(焼肉→야키니쿠, `beef_bowl`→규동 등)을 적용. 아이콘은 `cuisineOf` 결과가 넓은 '밥그릇'이면 이름 라벨(라멘·스시·야키니쿠 등)로 구체화.
- 표시: `src/PlaceDetail.tsx` 근처 카드 썸네일 아이콘·라벨(사진이 있으면 사진 우선), 카드에서 연 상세(`cuisine`/`cuisineLabel` 전달), `src/Editor.tsx` `savedPlaceInfos`(지도 저장 장소 결과 카드 아이콘·`pcard-cuisine`).
- 예: 千日前 やすだや(chinese) → 밥그릇 · 중식, 炭火焼肉肉八(cuisine 없음) → 고기구이 · 야키니쿠. 로컬 DB 오사카에는 `cuisine` 없는 음식점이 많아(전체 8,978행이 null) 이름에도 단서가 없으면 기존처럼 '음식점'.
- ~~대표 사진은 넣지 않았다~~ → 2026-12-06 사용자 요청으로 추가(아래 「음식 종류 대표 사진」).
- 테스트: `logic.test.ts` 'poiCuisineOf'.

## 음식 종류 대표 사진 (2026-12-06, 사용자 요청 "이거 넣어야해")

이 절은 2026-12-07 변경 전의 동작을 기록한다. 현재는 첨부 장소 사진이 없는 목록·지도 미리보기에 종류 아이콘이 표시된다. [첨부 장소 사진 연결](kansai-gourmet-package.md#2026-12-07-첨부-장소-사진-연결).
- `src/cuisinePhotos.ts`: 한국어 라벨 49개 → 사진 44장, 라벨이 없으면 아이콘 분류(`Cuisine`) → 사진. `rice`(일반 일식)·`other` 는 대표할 사진이 없어 아이콘 유지. `cuisinePhotoOf({ cuisineLabel, cuisine })`.
- 출처 선정: 각 음식 영문 Wikipedia 문서의 대표 이미지 → Commons API `extmetadata` 로 라이선스·저작자 확인(2026-12-06). 제외: GFDL(샐러드, 전문 첨부 의무), 조리 과정 사진(페이스트리), 저작자 여럿 콜라주(이탈리안 → 피자 CC0), 사람이 크게 나온 사진(베트남 → 쌀국수), 음식이 작게 보이는 사진(타코야키 교체), 맥락이 맞지 않는 사진(영국 펍 외관 → 맥주잔). 문서 이미지가 없는 태국 음식은 팟타이, 규카츠·텐동은 돈카츠·텐푸라.
- 이미지: Commons 표준 썸네일 **330px** 핫링크(Wikimedia 허용, 2026년 표준 크기만 캐시). 44개 URL HEAD 200 확인(2026-12-06), 장당 약 50KB. 로딩 실패 시 기존 `brokenPhotos` 로 아이콘 복귀. 로컬 파일로 내려받지 않았다.
- 오해 방지(실제 가게 사진 아님):
  - 근처 카드 글에 '대표 사진', 썸네일 대체 텍스트 "OO 대표 사진(실제 가게 사진 아님)".
  - 목록 아래 `.pd-credit`: "'대표 사진'은 음식 종류를 보여 주는 예시로 이 가게의 사진이 아니에요. 사진: 저작자 · 라이선스(파일 페이지 링크)".
  - 상세 갤러리: Google·첨부 간사이·Commons 장소 사진이 **하나도 없을 때만** 대표 사진 1장, 캡션 "음식 대표 사진(이 가게 아님) · 저작자 · 라이선스".
- 우선순위: 실제 가게 사진(첨부 간사이 패키지) > 음식 대표 사진 > 아이콘.
- 미적용: 지도 검색 결과 카드(`Sheet.tsx` `PlaceCard`)는 원래 사진 없이 아이콘 타일만 쓰는 구조라 그대로 두었다(카드를 열면 상세 갤러리에 대표 사진).
- 검증: `logic.test.ts` 'cuisinePhotoOf'(라벨·대체 규칙, 모든 항목 출처·라이선스·비 GFDL), E2E `place-detail-nearby` 대표 사진 로드·'대표 사진' 표기·Commons 링크.
