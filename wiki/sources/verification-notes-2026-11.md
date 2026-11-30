---
title: 2026-11 로컬 매체·수상 근거 실검증 기록
type: source
updated: 2026-11-29
sources: [data/curation/verified-media-2026-11.json, data/curation/verified-award-2026-11.json, data/curation/official-lists-2026-11.json, data/curation/sources/michelin-2026-ja.json, scripts/curate-discovery.mjs, scripts/curateVerify.mjs, https://www.lmaga.jp/terms/, https://www.lmaga.jp/feed/, https://osaka-info.jp/en/octb-site-policy/, https://osaka-info.jp/en/discover-kansai/osaka-gourmet/, https://tabelog.com/help/rules/, https://guide.michelin.com/en/jp/osaka-region/osaka/restaurants/bib-gourmand, https://guide.michelin.com/en/jp/osaka-region/osaka/restaurants, https://guide.michelin.com/jp/ja/article/michelin-guide-ceremony/michelin-guide-kyoto-osaka-2026-bib-gourmand, https://award.tabelog.com/hyakumeiten, https://award.tabelog.com/en/restaurants, https://award.tabelog.com/hyakumeiten/okonomiyaki/2025]
---

# 2026-11 로컬 매체·수상 근거 실검증 기록

[추천 장소 데이터 소스](../concepts/recommendation-data-sources.md)의 “근거는 실제 본문에서 확인” 원칙을 이 날짜에 맞춰 적용한 기록이다. 서비스 코드·DB 스키마는 바꾸지 않았다. 만든 입력 파일은 `data/curation/verified-media-2026-11.json`, `data/curation/verified-award-2026-11.json` 두 개뿐이다. 먼저 `dry-run`으로 본문 검증을 통과시킨 뒤 **로컬 Supabase에만 `--apply`** 했다(원격 DB·커밋·푸시·배포 없음).

## 최종 개수

| 파일 | place 항목 | 이 중 신규 full 레코드 | 근거 | 발췌 최대 길이 |
|---|---:|---:|---:|---:|
| `verified-media-2026-11.json` | 12 (evidenceOnly 3 + full 9) | 9 | 13 | 89자 |
| `verified-award-2026-11.json` | 1 (evidenceOnly) | 0 | 1 | 56자 |
| 합계 | 13 항목(고유 place 12) | 9 | 14 | 89자 |

도시·카테고리별 근거 수(매체/수상 파일 합계):

| 도시 | local | new | queue | budget | award | 합계 |
|---|---:|---:|---:|---:|---:|---:|
| 오사카 | 2 | 2 | 1 | 1 | 1 | 7 |
| 교토 | 2 | 1 | 0 | 0 | 0 | 3 |
| 나라 | 2 | 1 | 1 | 0 | 0 | 4 |
| 합계 | 6 | 4 | 2 | 1 | 1 | 14 |

`evidenceOnly` 3곳은 `osaka:rikuro`, `osaka:aoi-napoli-ombra`, `osaka:fukutaro`다. 이 키는 기존 `src/curation.ts`·`src/discoveryPlaceIds.ts`·기존 큐레이션 입력에 있었으므로 이름·좌표를 덮어쓰지 않고 근거만 붙였다. DB 실제 보유 여부는 아래 한계를 참고.

## 실제로 확인한 URL과 문자열

모든 URL은 `checkedAt: 2026-11-29`다. `publishedAt`은 페이지에 표시된 날짜를 그대로 옮겼고, 날짜 표기가 없는 공식 가이드는 `null`로 명시했다. `mustContain`은 페이지 본문에서 그대로 찾은 1~3개 리터럴이다. `placeName`은 별도 필드로 항상 포함했다.

| 도시·장소 | URL | publishedAt | placeName / mustContain |
|---|---|---|---|
| 오사카·리쿠로(가격) | https://www.lmaga.jp/news/2026/11/1123466/ | 2026-11-23 | `りくろーおじさんの店` / `2026年11月24日`, `1165円` |
| 오사카·리쿠로(줄) | https://www.lmaga.jp/news/2026/11/1113256/ | 2026-11-17 | `りくろーおじさんの店` / `なんば本店`, `行列の絶えない人気店` |
| 오사카·AOI NAPOLI OMBRA | https://www.lmaga.jp/news/2026/11/1122858/ | 2026-11-22 | `AOI NAPOLI OMBRA` / `11月20日に開園`, `同日オープン` |
| 오사카·후쿠타로(local) | https://osaka-info.jp/en/discover-kansai/osaka-gourmet/ | null | `Fukutaro` / `An incredibly popular local spot for okonomiyaki`, `Wait times are long` |
| 오사카·하나자 | https://www.lmaga.jp/news/2026/11/1117001/ | 2026-11-26 | `花座` / `ホテル阪神大阪`, `予約殺到` |
| 오사카·캐러멜리온 | https://www.lmaga.jp/news/2026/11/1112036/ | 2026-11-17 | `キャラメリオン` / `11月18日`, `阪神梅田本店` |
| 교토·카메야 요시나가 | https://www.lmaga.jp/news/2026/09/1103387/ | 2026-09-25 | `亀屋良長` / `1803年`, `琥珀糖` |
| 교토·이노다 커피 | https://www.lmaga.jp/news/2026/09/1104865/ | 2026-09-30 | `イノダコーヒ` / `アラビアの真珠`, `864円` |
| 교토·유니클로 커피 | https://www.lmaga.jp/news/2026/11/1116868/ | 2026-11-05 | `ユニクロコーヒー` / `11月6日`, `西日本初` |
| 나라·우오만 | https://www.lmaga.jp/news/2026/01/1016549/ | 2026-01-21 | `魚万商店` / `1901年`, `餅飯殿町` |
| 나라·돔돔 가시바 | https://www.lmaga.jp/news/2026/03/1032948/ | 2026-03-05 | `ドムドムハンバーガー` / `じゃんぼスクエア香芝`, `約40人` |
| 나라·공차 야마토코리야마 | https://www.lmaga.jp/news/2025/11/991603/ | 2025-11-10 | `ゴンチャ` / `奈良初進出`, `イオンモール大和郡山` |
| 나라·하나나 | https://www.lmaga.jp/news/2026/01/1005703/ | 2026-01-05 | `hanana` / `古都華パフェ`, `3200円` |
| 오사카·후쿠타로(award) | https://osaka-info.jp/en/discover-kansai/osaka-gourmet/ | null | `Fukutaro` / `listed in the Michelin guide` |

각 `excerpt`는 위 페이지에서 가져온 그대로이며 200자를 넘지 않는다. 이노다 커피 근거는 매장 방문 기사가 아니라 콜라보 상품 기사이므로 `claim`에 그 제한을 적었다. 수상 근거도 연도·부문이 원문에 없어 “미슐랭 가이드 등재 언급”까지만 적었고 연도를 만들지 않았다.

## 좌표 확인 (신규 full 9곳)

좌표는 추정하지 않고 OSM 객체에서 받았다. Nominatim 검색은 사용자 에이전트 `PINLOG-research/1.0 (manual venue coordinate verification)`으로 초당 약 1건(1.3초 간격)만 요청했다. node는 `https://api.openstreetmap.org/api/0.6/node/<id>.json`으로, way는 `https://nominatim.openstreetmap.org/lookup?osm_ids=W<id>`로 중심 좌표를 다시 대조했다.

| place key | OSM 객체 | 좌표 | 정확도 한계 |
|---|---|---|---|
| `osaka:hanaza` | way 220747839 (`ホテル阪神`) | 34.6968767, 135.4876655 | 호텔 건물 수준, 매장실 수준 아님 |
| `osaka:caramelion-hanshin-umeda` | node 5865318031 (`阪神梅田本店`) | 34.7011649, 135.4986066 | 백화점 수준 |
| `kyoto:kameya-yoshinaga` | node 5570325521 (`亀屋良長`) | 35.0037839, 135.7529674 | 매장 node |
| `kyoto:inoda-coffee` | node 5010320831 (`イノダコーヒ本店`) | 35.0080944, 135.7631906 | 매장 node |
| `kyoto:uniqlo-coffee-kyoto` | node 4880993221 (`ユニクロ`) | 35.0078665, 135.7686074 | 건물 수준 |
| `nara:uo-man` | node 4620112467 (`魚万`) | 34.6806492, 135.8290886 | 매장 node |
| `nara:domdom-kashiba` | way 416251621 (`ジャンボスクエア香芝`) | 34.5389956, 135.7027681 | 쇼핑센터 수준 |
| `nara:gongcha-yamato-koriyama` | node 710632859 (`イオンモール大和郡山`) | 34.6511604, 135.8022923 | 쇼핑센터 수준 |
| `nara:hanana-kumagashi` | way 310662819 (`道の駅大和路へぐり`) | 34.6234707, 135.7063871 | 휴게소 수준 |

## 출처 판정

- **허용 — Lmaga.jp**: `https://www.lmaga.jp/robots.txt`와 `https://www.lmaga.jp/terms/`를 확인했다. 약관은 무단 전재·복제를 금지하면서도 “著作権法第32条（引用）に規定される範囲で利用する際には、引用元として当サイトの名称「Lmaga.jp」とURL（https://www.Lmaga.jp/）を明記してください”라고 요구한다. 이번 입력은 짧은 발췌(최대 89자)와 발행처 `Lmaga.jp`·원문 URL만 담고 본문을 대량 복제하지 않았다. 목록은 `https://www.lmaga.jp/feed/`와 `https://www.lmaga.jp/news/area/{osaka,kyoto,nara}/`에서 골랐다.
- **허용 — 오사카 관광국 공식 가이드**: `https://osaka-info.jp/en/octb-site-policy/`에서 “当サイトの画面あるいは内容を自分のホームページに取り込んではいけません。 著作権法で許された範囲を超えて複製してはいけません。”와 “当サイトへのリンクは原則フリーですが、リンクをはる場合は、当サイトへのリンクと分かるよう、「大阪観光局」と記載してください。”를 확인했다. 짧은 문장만 인용하고 발행처를 `大阪観光局 (Osaka Convention & Tourism Bureau)`로 명시했다. 페이지에 발행일이 없어 `publishedAt`은 `null`이다.
- **허용 — OSM/Nominatim**: ODbL 1.0 좌표·객체명이다. `source.label`에 객체 종류와 수준을 적고 ODbL-1.0을 명시했다. Overpass 공개 인스턴스는 대기 시간이 초과돼 좌표 조회에 쓰지 않았다.
- **거부 — 타베로그 수상 페이지**: `https://tabelog.com/rstLst/awards/`와 `https://tabelog.com/osaka/rstLst/award_100/`은 HTTP 403, 제목 `Just a moment...`로 본문을 받지 못했다. `https://tabelog.com/awards/rst/rst2025/`, `https://tabelog.com/awards/rst/rst2026/`은 HTTP 404였다. `https://tabelog.com/help/rules/`의 약관은 확인했지만 규약상 점수·본문 복제를 쓸 수 없고 공개 API도 없다. 따라서 타베로그 수상 근거는 만들지 않았다. 수상 파일의 1건은 타베로그가 아니라 오사카 관광국 문구다.
- **거부 — 추가 SNS/API**: `.env.local`의 키 존재 여부만 확인했고 `YOUTUBE_API_KEY`, `YOUTUBE_DATA_API_KEY`, `NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`, `INSTAGRAM_ACCESS_TOKEN`, `TIKTOK_ACCESS_TOKEN`, `GOOGLE_MAPS_API_KEY`는 없었다. 기존 `data/curation/sns-2026-11.json`에 이미 YouTube RSS 근거가 있으므로 중복 수집하지 않고 새 SNS 항목도 만들지 않았다.
- **거부 — 웹 검색**: `websearch`가 `{"error":{"type":"unknown","message":"Web search cancelled"},"content":[]}`를 반복 반환해 검색 결과를 근거로 쓰지 않았다.
- **거부/제외 후보**:
  - https://www.lmaga.jp/news/2026/11/1119908/ — 본문은 확인했으나 장소가 “大阪府堺市”로 앱의 오사카시 범위를 벗어남.
  - https://www.lmaga.jp/news/2026/11/1119572/ — 기사 확인, `おかげ庵 箕面小野原店`에 대한 Nominatim 결과 0건이라 좌표 미확인.
  - https://www.lmaga.jp/news/2026/07/1076893/ — 기사 확인, `近鉄百貨店 奈良店`/`近鉄奈良店` Nominatim 결과 0건이라 좌표 미확인.
  - https://www.lmaga.jp/news/2026/11/1122541/ — 후보만 확인, 기사 본문 검증과 좌표 확인 모두 미완료.
  - https://www.lmaga.jp/news/2026/11/1118797/ — 후보만 확인, 기사 본문 검증 미완료.
  - https://www.lmaga.jp/news/2025/08/949073/ — 후보만 확인, 기사 본문 검증과 좌표 확인 모두 미완료.
  - `田中長奈良漬店`, `琅茶 Wolf Tea 京都`, `堀内果実園`, `ホテル ジオメティック大阪梅田` — Nominatim 결과 0건으로 좌표 미확인.
  - Overpass `https://overpass-api.de/api/interpreter`는 90초, `https://overpass.kumi.systems/api/interpreter`는 40초 응답 없음(타임아웃). `overpass-api.de/api/status`는 HTTP 406이었다.

## 정확한 검증 절차

1. 각 후보 URL을 `curl -sS --max-time 15 -A 'PINLOG-research/1.0' <URL>`로 inner HTML 파일을 받았다. Lmaga 목록은 `<h3 class="title">`, `class="date"`, `<div class="main_txt">`를 Python `re`·`html.unescape`로 읽어 제목·발행일·본문을 분리했다. HTTP 상태만 보고 통과시키지 않았다.
2. 로컬에서 `scripts/curateVerify.mjs`의 `pageText`와 `matchesEvidenceContent`를 그대로 import해 `[placeName, ...mustContain]`이 실제 페이지 텍스트에 있는지, `excerpt`도 정확히 포함되는지 검사했다. 14건 전부 OK였고 발췌는 모두 200자 이하였다.
3. 최종 JSON에 `placeName`, `mustContain`(1~3개), `publishedAt`, `checkedAt`, `publisher`, URL을 넣고 아래 명령을 실행했다.

```
npm run discovery:curate -- --file data/curation/verified-media-2026-11.json
# 장소 출처 9개, 근거 13건의 본문을 확인합니다…
# {"ok": true, "mode": "dry-run", "places": 9, "evidence": 13, "warnings": 0}

npm run discovery:curate -- --file data/curation/verified-award-2026-11.json
# 장소 출처 0개, 근거 1건의 본문을 확인합니다…
# {"ok": true, "mode": "dry-run", "places": 0, "evidence": 1, "warnings": 0}

# dry-run 통과 후 로컬 DB 반영 (SUPABASE_URL=$API_URL, SERVICE_ROLE_KEY는 npx supabase status -o env 로 조달)
npm run discovery:curate -- --file data/curation/verified-media-2026-11.json --apply
# 저장 완료: 장소 9곳, 근거 13건
npm run discovery:curate -- --file data/curation/verified-award-2026-11.json --apply
# 저장 완료: 장소 0곳, 근거 1건
```

`--apply` 직후 `discovery_runs` 에 `curation` 2건이 `status=ok` 로 기록됐다. 로컬 카탈로그는 15,713→**15,722곳**, 근거는 424→**437행**이다. 신규 3곳(`osaka:hanaza`, `kyoto:kameya-yoshinaga`, `nara:hanana-kumagashi`)은 각각 `local` 섹션 후보에 들어가 전체보기에서 확인된다(첫 페이지 미리보기 12건보다 낮은 순위라 전체보기에서 노출된다).

`dry-run`의 `places` 수는 DB에 새로 넣을 full 레코드 수이므로 12개 place 항목 중 evidenceOnly 3개는 제외된 9다. 스크립트는 근거 URL에 `GET`(리다이렉트 추적, 15초 제한, `PINLOG-curation/1.0`)을 보내고, `pageText`가 script·style·태그를 제거하고 공백을 정규화한 텍스트에서 `placeName`과 `mustContain` 전부를 찾는다. 하나라도 없으면 실패이고 401/403도 본문 확인 실패로 처리한다. 장소 출처 URL은 HEAD→GET 상태만 확인한다. 이번 실행에서 경고와 오류는 0이었다.

## 미쉐린·타베로그 선정 (2026-11-29)

기존 기록의 수상 근거 1건은 타베로그가 아니라 오사카 관광국의 “미쉐린 등재” 언급이었다. 이번에는 미쉐린 2026 공개 목록을 선정 등급까지 파싱한 JSON과, 기존에 검증한 타베로그 3건을 분리해 화면에 연결했다. **로컬 DB만** 사용했고 원격 DB·배포는 하지 않았다.

### 미쉐린 2026

- 공식 페이지: `https://guide.michelin.com/en/jp/osaka-region/osaka/restaurants/bib-gourmand`, `https://guide.michelin.com/en/jp/osaka-region/osaka/restaurants`, `https://guide.michelin.com/jp/ja/article/michelin-guide-ceremony/michelin-guide-kyoto-osaka-2026-bib-gourmand`.
- `data/curation/sources/michelin-2026-ja.json`는 이름·주소·좌표·등급·음식 종류·가격대·원문 URL만 기록하고 설명문은 복제하지 않았다. `retrieved_at`은 2026-11-29, 라이선스 표기는 “MICHELIN Guide 2026 공개 목록(사실 정보만 기록, 설명문 미복제)”이다.
- 536곳: 오사카 245, 교토 253, 나라 38. 등급별 장소 수:

| 도시 | 빕 구르망 | 스타 | 셀렉티드 | 합계 |
|---|---:|---:|---:|---:|
| 오사카 | 59 | 78 | 108 | 245 |
| 교토 | 46 | 94 | 113 | 253 |
| 나라 | 1 | 12 | 25 | 38 |
| **합계** | **106** | **184** | **246** | **536** |

- 스타는 1·2·3스타를 모두 `미쉐린 스타` 필터에 포함한다. `claim` 문장에 등급이 없는 미쉐린 언급은 셀렉티드로 추정하지 않는다.

### 타베로그

- 공식 목록: `https://award.tabelog.com/hyakumeiten`, `https://award.tabelog.com/en/restaurants`, 카테고리 예 `https://award.tabelog.com/hyakumeiten/okonomiyaki/2025`.
- 약관 `https://tabelog.com/help/rules/` 제6·8·9조는 정보의 복제·저장·전송을 제한한다. 공개 명단이라는 이유로 전체를 크롤링·저장하지 않았고, 평점이 높은 가게를 백명점으로 분류하지도 않았다. 로고·선정 이미지·사진은 권한 확인 전 사용하지 않는다.
- 검증된 3건만 DB에 있다.

| 장소 | 선정 | 원문 |
|---|---|---|
| 교토 `kyoto:daiichi-asahi` 本家 第一旭 本店 | 2025 타베로그 라멘 WEST 백명점 | `https://award.tabelog.com/hyakumeiten/ramen_west/2025` |
| 교토 `kyoto:francois` フランソア喫茶室 | 2026 타베로그 찻집 백명점 | `https://award.tabelog.com/hyakumeiten/kissaten` |
| 오사카 `osaka:fukutaro` 福太郎 本店 | 2025 타베로그 오코노미야키 백명점 | `https://tabelog.com/osaka/A2701/A270202/27002665/` |

- Tabelog Award(`Gold/Silver/Bronze`) 저장 행은 0이다. 화면에는 공식 목록 링크와 빈 상태만 둔다. 최신 연도는 라멘 2025·오코노미야키 2025·찻집 2026만 확인했고, 다른 음식 종류는 최신 선정 미확인으로 둔다.
- 100곳 목표는 **미달**이다. 이용 권한이 확인된 근거가 3건뿐이므로 수치를 채우지 않았다.

### 데이터 연결과 검증

- 로컬 DB의 award 근거는 오사카 246(미쉐린 245+타베로그 1), 교토 255(253+2), 나라 38이다. `award` 후보 전체에서 등급별 facet을 만들고 서버에서 `award`·`price`·`tag`·`area`를 필터링한다.
- 가격은 같은 장소의 `budget` 근거에서 확인한 `¥`~`¥¥¥¥`를 연결했다. 오사카 전체 246곳은 `¥` 21·`¥¥` 51·`¥¥¥` 142·`¥¥¥¥` 32, 빕 59곳은 `¥` 20·`¥¥` 38·`¥¥¥` 1곳이다.
- `node --test src/awards.test.ts src/discovery.test.ts` 17/17, `npm test` 198/198. E2E `tests/e2e/award-filters.spec.ts` desktop/mobile 2/2에서 전체 `¥¥¥¥` 32, 59 전체보기 10→20→다음 20곳 40, 빕 `¥` 20, 음식 종류 `스시` 3, 지역 `키타` 31, Tabelog Award 빈 상태와 공식 링크, quota 상태의 빕 상세·후쿠타로 저장·일정 추가·지도 이동을 확인했다. 전체 E2E는 2차 실행 30 passed/4 skipped였고, 1차에서 기존 `google-offline` 모바일 1건이 로그인 직후 일시 실패했으나 단독·재실행에서 통과했다.
- 원격 DB에는 이 데이터를 넣지 않았다. 운영 화면 검증도 하지 않았다.

## 한계

- publishable key로 `discovery_places` 읽기는 `42501 permission denied`였다. `.env.local` 에 `SUPABASE_SERVICE_ROLE_KEY` 는 없지만, `npx supabase status -o env` 의 로컬 service role 키로 DB 쓰기와 place_key 확인이 가능했다. `evidenceOnly` 선택은 여전히 기존 소스·입력 파일의 키를 근거로 했다.
- `--apply` 는 **로컬 Supabase 에만** 실행했다. 원격 DB·마이그레이션·커밋·푸시·배포는 하지 않았다.
- dry-run 시점에는 반영 전 수치(15,713/424)를 기록했고, 위 `--apply` 이후 수치(15,722/437)로 갱신했다.
- 수상 근거는 오사카 관광국의 일반 언급이며 연도·부문·타베로그 수상 정보가 없다.
- 건물·시설 수준 좌표 6곳(호텔·백화점·의류점 건물·쇼핑센터 2곳·휴게소)은 개별 매장 입구 좌표가 아니다.
- UI 변경이 없어 브라우저 뷰포트 검사는 하지 않았다. 타베로그·SNS·웹 검색의 대체 소스는 위 기준으로 제외했다.
