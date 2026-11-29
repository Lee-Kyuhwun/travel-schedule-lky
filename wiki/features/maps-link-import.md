---
title: 구글 지도 공유 링크로 장소 추가
type: feature
updated: 2026-11-28
sources: [src/lib/mapsLink.ts, src/lib/mapsLinkFetch.ts, src/app/api/v1/place-link/route.ts, src/mapsLinkClient.ts, src/LinkImport.tsx, src/places.ts, src/Sheet.tsx, src/Editor.tsx, src/App.tsx, src/app/share/page.tsx, src/lib/share.ts, public/manifest.webmanifest, public/sw.js, src/lib/mapsLink.test.ts]
---

# 구글 지도 공유 링크로 장소 추가

## 사용자 흐름

1. Google 지도에서 장소를 열고 **공유 → 링크 복사**한다.
2. 일정 편집 화면의 장소 시트 상단 **구글 지도 링크로 추가**에 붙여넣고 **링크 분석**을 누른다.
3. 서버가 URL 힌트를 만들고, 브라우저가 기존 장소 캐시·API로 장소를 확인한다.
4. 장소 상세 미리보기에서 **추가할 일차**와 선택적 표시 이름을 고른 뒤 **일정에 추가**를 누른다.

일차 탭에서 링크를 열면 **현재 일차가 기본값**이다. 정확히 한 곳으로 확인되면 검색 목록을 거치지 않고 바로 미리보기가 열린다. 후보가 여러 곳이거나 실제 장소 좌표가 없으면 자동 등록하지 않고 후보를 보여 준다.

## 지원하는 URL

`parseMapsUrl()`(`src/lib/mapsLink.ts`)이 다음을 구분한다.

| 입력 | 처리 |
|---|---|
| `maps.app.goo.gl/...`, `goo.gl/maps/...` | 서버에서 30x `Location`을 최대 4회 추적한 뒤 다시 파싱 |
| `www.google.com/maps/place/...`, `maps.google.com/...` | 장소명·좌표·`data=` 힌트 파싱 |
| `query_place_id=ChIJ...`, `q=place_id:ChIJ...` | Place ID를 권위 식별자로 사용 |
| `?q=위도,경도` + Place ID | 실제 장소 좌표로 인정 |
| `!3d/!4d`가 있는 `data=` URL | 실제 장소 좌표로 인정 |
| `/@위도,경도,줌`만 있는 URL | **지도 중심**으로만 분류. 장소 좌표로 쓰지 않음 |
| `/maps/search`, `/maps/dir`, `/maps/@...` | 검색·길찾기·지도 화면으로 분류해 장소 등록 거부 |
| 좌표만 있는 `/maps/place/34.69,135.50` | 이름/Place ID가 없으므로 `map`으로 거부 |

- 장소명은 URL 디코드 후 태그·제어문자를 제거한다. Android 공유가 경로에 `장소명 + 도로명 주소`를 함께 넣는 경우(`12-7 Nanbasennichimae`, `2 Chome-5-9 ...`, `〒`), 주소가 시작되는 지점 앞에서 이름을 자른다. 이 규칙은 `src/lib/mapsLink.test.ts`에 고정했다.
- 일본어·한국어·영어 이름을 같은 경로로 읽는다. 이름은 URL 힌트일 뿐 Google 콘텐츠를 DB에 저장하지 않는다.
- 단축 URL의 최종 URL은 `google.com`, `maps.google.*`, `maps.app.goo.gl`, `goo.gl`만 허용한다.

## 장소 확인 순서

`resolveMapsLink()`(`src/mapsLinkClient.ts`)는 새 Google API 경로를 만들지 않고 기존 `src/places.ts` 계층에 위임한다.

1. **Place ID가 있으면** `fetchPlaceById()` → 기존 GetPlace 큐·캐시·사용량 보호를 탄다. 이미 캐시에 있으면 API 0회.
2. **이름 + 실제 장소 좌표(`!3d/!4d`)**면 `searchLinkCandidates()`로 500m 안을 Text Search 1회. 150m 안에 한 곳만 있고 300m 안에 경쟁 후보가 없을 때만 자동 확정한다.
3. **이름 + 지도 중심(`@`)만** 있으면 중심 주변 500m를 검색하되 **절대 자동 확정하지 않는다.** 후보 목록에서 사용자가 고른다.
4. **이름만** 있으면 전 세계 Text Search 결과를 후보로 보여 준다. 동일 이름의 다른 지점을 자동 선택하지 않는다.
5. 후보가 없거나 API가 실패하면 오류 문구와 함께 **`‘{장소명}’으로 직접 검색`** 버튼을 제공한다. 기존 검색 결과를 고르면 같은 일정 추가 폼으로 이어진다.

지도 중심을 실제 장소 좌표로 등록하는 경로는 없다. `PlaceInfo`는 검색/상세가 돌려준 실제 좌표만 갖고, 중심은 검색 반경의 기준으로만 쓰인다.

## 기존 기능과의 연결

- 일정에 들어간 장소는 기존 장소와 같은 `ItineraryItem`이므로 지도 마커·일차별 색·점선 동선·거리순 제안·동선 최적화·메모·수정·삭제·길찾기가 그대로 동작한다.
- `remember()`가 검색 결과를 기존 런타임 캐시에 넣어, 일정에 추가할 때 두 번째 GetPlace가 필요 없다.
- 같은 일차에 같은 `placeId`가 있으면 **일정에 추가**를 비활성화하고 `이미 이 일차에 같은 장소가 있어요`라고 알린다. 다른 일차에 있으면 중복 등록은 허용하되 동선이 겹칠 수 있다고 안내한다.
- 사진은 기존 `PlaceDetail` 정책을 따른다. Google 사진이 없거나 모두 로딩에 실패하면 갤러리 영역을 렌더하지 않고 Commons 폴백도 실패하면 이미지 영역을 숨긴다.
- 음식점 세부 종류는 기존 `cuisineLabel` 계산을 그대로 쓴다. 링크용 추가 필드나 별도 분류 호출은 없다.

## 모바일 공유(PWA Web Share Target)

- `public/manifest.webmanifest`에 `share_target`을 추가했다. `action: /share`, `method: GET`, `params: title/text/url`. `public/sw.js`는 캐시 없는 pass-through 서비스워커이고 `PwaRegister`가 등록한다.
- `/share`는 proxy 공개 경로다. `url`·`text`·`title`을 합쳐 Google 지도 URL만 꺼내 `sessionStorage`(`pinlog.share.url`)에 저장하고 `/`로 이동한다. 저장소를 못 쓰면 `localStorage`를 시도하고, 둘 다 실패하면 붙여넣기 안내를 보여 준다.
- 로그인하지 않았으면 proxy가 `/login`으로 보낸다. 같은 탭에서 로그인하면 `App`이 저장된 URL을 한 번만 읽어 **여행·일차 선택 다이얼로그**를 열고, 선택 후 `#/trip/<id>/plan`으로 이동해 장소 시트의 링크 폼을 자동 분석한다. 같은 여행 화면에서 다시 공유해도 `shareTarget.at` nonce로 새 요청을 구분한다.
- 지원 범위(공식 문서 기준): Chrome Android 76+, Samsung Internet 12+, ChromeOS 89+, Chrome/Edge 데스크톱 89+. Safari·Firefox·Android WebView는 Web Share Target을 지원하지 않는다. 미지원 브라우저에서는 기존 **링크 복사 → 붙여넣기**가 정상 경로다. Android 공유 메뉴에 PINLOG가 보이려면 PWA를 설치해야 한다.
- Galaxy Z Fold는 Chrome Android 계열로 같은 share target을 쓰며, 화면은 기존 `600/840/1200px` 적응형 레이아웃을 따른다. **실기기 공유 메뉴·설치 후 동작은 확인하지 않았다.**

## 보안

`src/lib/mapsLinkFetch.ts`는 자동 리다이렉트를 쓰지 않는다.

- `redirect: 'manual'`로 30x의 `Location`만 읽고, **HTTPS·기본 포트 443·허용 Google 도메인**만 다음 홉으로 인정한다.
- 최대 4홉, 홉당 3.5초 `AbortSignal.timeout`. 응답 본문은 즉시 `cancel()`한다.
- 각 홉의 hostname을 `dns.lookup(all:true)`로 확인하고 사설·루프백·링크로컬·멀티캐스트·IPv4-mapped IPv6 주소면 거부한다. 허용 도메인 밖으로 이동하는 링크는 요청 자체를 보내지 않는다.
- API 라우트는 본문 `Content-Length`와 실제 `req.text()` 길이를 모두 **8KB**로 제한하고, IP당 분당 30회로 제한한다. 응답은 `Cache-Control: no-store`이고 내부 오류 문구·스택을 노출하지 않는다.
- 라우트는 **Google API 키를 사용하지 않는다.** Places 호출은 기존 브라우저 SDK 계층(`withGoogleUsage`·Rate Limit·GetPlace 큐)을 그대로 탄다. 따라서 새 링크 기능 때문에 API 키가 서버로 복사되거나 클라이언트에 추가 노출되지 않는다.
- 단축 URL 캐시는 서버 메모리에 최종 URL만 10분 저장한다. 장소명·평점 같은 Google 콘텐츠는 서버 캐시에 넣지 않는다.

## API 비용·중복 요청 방지

- **Google Maps URL 자체는 무료이고 API 키가 필요 없다.** 공식 문서는 Maps URL의 `query_place_id`/`place_id:` 형식만 안내하며, **URL을 해석해 주는 공식 Google API는 없다.** 따라서 비공식 URL 구조 파서 + 공식 Places API 검증 조합을 선택했다.
- Places API (New)의 GetPlace·Text Search는 기존과 같은 유료 SKU다. 2025-02-28 이후 월 $200 크레딧은 제공되지 않는다(공식 가격 문서 확인). 이번 기능은 **새 API·새 키·새 결제 경로를 추가하지 않았고**, 기존 호출량 보호(`withGoogleUsage`)와 60초 `sharedRequest` 캐시를 재사용한다.
- Place ID URL은 GetPlace 1회, 이름+실제 좌표는 Text Search 1회, 이름만은 Text Search 1회다. 검색 캐시·장소 상세 캐시가 맞으면 0회가 될 수 있다. 미리보기 카드가 열리면 사진·영업시간용 GetPlace 1회가 **별도로** 발생하므로 UI의 `API N회(추정)`는 링크 확인 단계만 센 값이다.
- 같은 링크는 클라이언트에서 5분, 단축 URL 해석은 서버에서 10분 재사용한다. 같은 Place ID는 런타임 장소 캐시에서 재사용한다. 동일 링크를 반복 분석해도 새 검색을 보내지 않는다.
- Places field mask는 기존 `SEARCH_FIELDS`를 그대로 쓴다. 새 필드를 추가하지 않았고, 이름·평점·사진·영업시간은 DB/localStorage에 저장하지 않는다. 영구 저장은 기존 정책대로 Place ID와 사용자가 입력한 alias뿐이며 좌표는 30일 L2 캐시다 → [Google 장소 데이터 규칙](../concepts/google-places-policy.md).

## 검증 결과

### 실행한 검사

- `rm -f tsconfig.tsbuildinfo && npm run check` → **tsc 0, 테스트 92/92 통과**. `mapsLink.test.ts` 12개(공식 URL, 한국어/일본어 이름, Android 주소 분리, Place ID 두 형식, 좌표 query, 단축·검색·길찾기·좌표-only 분류, 허용 도메인, 공유 텍스트, SSRF 주소).
- `npm run build` → Next.js 16.4.6, 13 pages, `/share` static, `/api/v1/place-link` dynamic.
- 개발 서버(`127.0.0.1:3010`)에서 `/share?text=...` 200 `text/html`, `/manifest.webmanifest` 200 `application/manifest+json`, `/sw.js` 200 `application/javascript`, `/icons/icon-192.png` 200 `image/png`. 비로그인 `POST /api/v1/place-link`는 307 `/login`(proxy 차단)이었다.

### 실제 링크 URL 해석 (실측)

2026-11-28에 오사카·교토·나라의 실제 공유 링크 10개를 서버 해석 함수에 넣었다. 모두 HTTP 1홉으로 풀렸고 `kind:'place'`였다.

| 입력(익명화) | 결과 이름 | 실제 좌표 | 시간 |
|---|---|---|---|
| 단축 링크 1 | 불고기 리키마루 도톤보리 | 34.6685996, 135.5011283 | 488ms |
| 단축 링크 2 | OSA COFFEE | 34.708881, 135.5047462 | 459ms |
| 단축 링크 3 | Kamogawa Cafe | 35.0201636, 135.7697791 | 364ms |
| 단축 링크 4 | 나카자키초 역 | 34.7069399, 135.5053825 | 315ms |
| 단축 링크 5 | 야마모토 멘조우 | 35.0141863, 135.7848226 | 502ms |
| 단축 링크 6 | 간코 | 34.6836386, 135.8286673 | 233ms |
| 단축 링크 7 | 나라 공원 | 34.685047, 135.843012 | 523ms |
| 단축 링크 8 | 나카타니도 | 34.681943, 135.8288995 | 214ms |
| 단축 링크 9 | 돈키호테 난바센니치마에점 | 없음(주소만) | 359ms |
| 단축 링크 10 | 돈키호테 도톤보리미도스지점 | 없음(주소만) | 467ms |

- URL 해석 성공 **10/10**(실측), 평균 **약 392ms**, P95 **523ms**(10개 표본, 단일 실행, 로컬 네트워크). 같은 단축 링크를 다시 넣었을 때 서버 캐시로 **0ms**였다. 이 수치는 URL 리다이렉트 해석만 잰 값이며 Places API 장소 확인 시간은 포함하지 않는다.
- Place ID 직접 URL 2형식(`maps/search/?query_place_id=...`, `maps/place/?q=place_id:...`)은 실제 `ChIJ...` ID로 이름/ID를 **2/2 파싱**했다. 쇼핑 링크 2개는 이름 뒤 주소를 분리한 뒤 **2/2** 장소명만 남았다.
- 식별 정확도·카테고리·음식 종류·영업시간·사진의 실제 Google 응답은 **검증하지 않았다.** 로그인 세션·GetPlace/Text Search 실호출이 필요한데 이번 검증 환경에서는 인증 후 API를 호출할 수 없었다. 따라서 URL 계층 정확도 10/10과 장소 식별 정확도를 같은 성과로 합치지 않는다.

### 사용자 조작 횟수

- 붙여넣기 경로의 설계값은 **링크 붙여넣기 → 분석 → 추가 = 2회 클릭**(일차·이름은 기본값/선택). 공유 경로는 **공유 → 여행·일차 선택 → 추가**다.
- 실제 사용자 조작 시간·클릭 수는 브라우저 E2E로 측정하지 않았다. 위 값은 UI 설계 기준이며 실측 성과가 아니다.

## 한계·미확인

- **실제 Places API 확인 미검증**: 로그인 세션이 없어 `/api/v1/place-link` 인증 후 응답, GetPlace/Text Search, 후보 선택, 일정 추가 E2E를 실행하지 못했다.
- **PWA 공유 실기기 미검증**: Android/Galaxy Z Fold에 설치한 뒤 공유 메뉴에서 PINLOG가 뜨는지, 로그인 후 자동 재개가 실제로 되는지 확인하지 않았다. `/share` 랜딩과 manifest·SW 응답만 확인했다.
- **이름만 있는 링크**: Android 공유 링크는 `!1s0x...:0x...`(ftid)만 있고 `ChIJ` Place ID·실제 좌표가 없는 경우가 있다. 이때는 Text Search 후보 선택이 필요하며 자동 등록하지 않는다. ftid를 Places API Place ID로 변환하는 공식 방법은 확인하지 못했다.
- **미리보기 상세 호출**: `PlaceDetail`이 사진·영업시간을 위해 GetPlace를 1회 더 호출할 수 있다. 링크 UI의 `API N회(추정)`에는 포함되지 않는다.
- **Safari·Firefox**: Web Share Target 미지원이라 붙여넣기만 가능하다. iOS 공유 시트 연동은 구현하지 않았다.
- **세션 저장 범위**: 공유 URL은 같은 탭의 `sessionStorage`에 있다. 로그인/OAuth가 새 탭·새 브라우저 세션으로 열리면 이어지지 않을 수 있다.
- **실제 장소 좌표가 없는 링크**는 후보 선택이 한 번 더 필요하다. 이는 잘못된 자동 등록을 막기 위한 의도된 동작이다.
- 카테고리·음식 종류·사진은 기존 `toInfo`/`PlaceDetail` 경로에 의존하므로, Google Demo Key의 사진·후기 제한과 GetPlace 일일 100회 한도를 그대로 받는다 → [Google API 사용량 보호](../concepts/google-api-usage-guard.md).

## 공식 자료

- [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) — `query_place_id`·`place_id:` 형식
- [Place ID](https://developers.google.com/maps/documentation/places/web-service/place-id) — Place ID의 의미와 영구 식별자
- [Maps URL architecture](https://developers.google.com/maps/documentation/maps/architecture/maps-url) — URL 구성요소
- [Places 가격](https://developers.google.com/maps/billing-and-pricing/pricing) — GetPlace/Text Search SKU
- [Web Share Target](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target) — 지원 브라우저·manifest·GET/POST 조건
