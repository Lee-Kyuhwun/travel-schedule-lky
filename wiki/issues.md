---
title: 알려진 문제·낡은 문서·빈 곳
type: issue
updated: 2026-12-07
sources: [README.md, docs/database.md, src/, src/discoverySocial.ts, src/SnsTrend.tsx, supabase/migrations/20261130120000_discovery_social_integrity.sql]
---

# 알려진 문제·낡은 문서·빈 곳

해결하면 항목을 지우지 말고 `해결(날짜, 커밋)` 으로 표시한다.

## 내장 간사이 장소 데이터 (2026-12-08)
- [ ] 내장 간사이 좌표(`src/kansaiPlaces.json`)는 Google 좌표라 확인일+30일(명소 2027-01-02, 역·거점 2027-01-07)에 만료된다. 앱은 만료 항목을 쓰지 않지만 파일은 남으므로 그 전에 새 패키지로 갱신하거나 삭제한다. 사진 150장이 들어갔던 커밋(d9f7a24·937287b)은 f24be27 하나로 합쳐 강제 push해 브랜치 이력에서 지웠다. GitHub 캐시·Vercel 이전 배포에 남은 사본은 미확인.
- [ ] 지도 표시의 `Maps Demo Key limit reached`(Maps JavaScript 2D 하루 한도)는 그대로다. 결제 계정 연결이 필요하다.

## 간사이 패키지 사진 (2026-12-07)
- [x] ZIP의 JPEG 전수 검사는 실제 장소와의 일치 여부를 확인하지 않았다. 첨부 장소 사진 경로에서 음식 종류 예시 사진을 제거했다. [첨부 장소 사진 연결](features/kansai-gourmet-package.md#2026-12-07-첨부-장소-사진-연결).
- [ ] 이머시브 저니 오사카 실사는 미확인이다. 12월 19일 개장 예정인 오사카 지점의 공식 안내를 연결했다. 운영 공개 배포 전에 기존 첨부 사진의 이용 허락 범위는 별도 확인이 필요하다.

## Discovery 스키마 드리프트 / 503 (2026-12-01)
- [x] **해결(2026-12-01, 로컬 검증) 원인 규명**: `/api/v1/discovery` 가 `discovery_sources.last_status` 등을 명시 select 하나 원격에 컬럼이 없어 `42703` → 503. 코드 결함이 아니라 원격 스키마 드리프트다. 로컬(완전 적용)에선 200.
- [x] **해결(2026-12-01) 후속 Migration 준비**: `20261201090000_discovery_schema_converge.sql`. 기존 미적용 4개(20261129210000·20261130120000·20261130180000·20261130190000) 본문을 문구 변경 없이 idempotent 재적용. 기존 Migration 미수정. 로컬 `supabase migration up` 성공.
- [ ] **운영 DB 미적용 (승인 대기)**: 원격은 여전히 드리프트. `supabase db push`(또는 후속 Migration) 적용 전. 절차·백업·롤백은 [개념 페이지](concepts/discovery-schema-and-503-recovery.md) §7.
- [ ] **원격 migration 이력 미확인**: 원격 `schema_migrations` 를 서비스 롤/CLI 링크 없이 읽지 못해, 4개가 '적용됨'으로 기록됐는지 확인하지 않았다. 이력 비의존 후속 Migration 으로 대비했다.
- [ ] **원격 데이터 의존 제약**: canonical URL 중복·platform_host_check·set not null 은 원격 기존 행에 의존. 실패 시 트랜잭션 롤백 후 중복 정리 필요(로컬은 통과).

## 지역 가이드·테마 코스 (2026-12-01)
- [ ] **우지 등 카탈로그 공백**: `kyoto-uji` 는 기존 `SPOTS` 에 현지 장소가 없어 지역 설명과 공식 링크만 보여준다. 교토 시내 말차 장소로 대신 채우지 않았다. 실제 우지 장소를 추가하려면 공식 출처·좌표·허용 범위 확인이 먼저다.
- [ ] **이동 시간 미측정**: 코스는 `반나절~하루 · 추정` 범위만 표시한다. 실제 경로·소요 시간·환승을 측정하지 않았고, 체류시간을 고정하지 않아 기존 동선 최적화는 장소 순서만 계산한다.
- [ ] **지역 설명 갱신**: 대표 관광지·쇼핑 문구는 2026-12-01 확인한 공식 페이지와 기존 카탈로그 소개 범위다. 시설 영업시간·요금·휴무는 별도 확인 대상이다.
- [ ] **실기기·운영 DB 미검증**: 1280×900·390×844 브라우저에서만 확인했다. 스크린리더와 실제 기기, 운영 DB에서는 확인하지 않았다.

## 콘텐츠 최신성·만료 (2026-12-01)
- [x] **해결(2026-12-01) URL 200 = 최신 오판**: `discovery_evidence.expires_at` 이 DB에만 있고 피드 빌더가 쓰지 않았다. `src/freshness.ts` 의 `isCurrentEvidence` 로 `buildDiscoveryFeed`·`buildSnsTrendFeed`·API를 거르고, 만료 행은 삭제하지 않는다.
- [x] **해결(2026-12-01) OSM 가격대 근거 소실 위험**: `budget` 을 공식 전용 `placeDetails` 로 매핑하면 `source_kind='open'` 근거 251곳(오사카)이 사라진다. `generalGuide` 로 조정하고 테스트로 고정했다.
- [ ] **수동 검증 미실행**: 행사·영업시간·교통·선정·쇼핑·입국·안전의 기존 확인일을 새로 갱신하지 않았다. 정책은 확인일이 오래되면 자동으로 `expired` 처리할 뿐, 내용을 다시 확인하지는 않는다.
- [ ] **수동 검증 점검표·알림 없음**: 관리 화면 최소화 요구로 정기 점검표·Slack/이메일 알림을 만들지 않았다. GitHub Actions 는 SNS·OSM 만 자동 갱신한다.
- [ ] **UI 갱신 문구 브라우저 미확인**: `freshnessSuffix` 는 정상이면 빈 문자열이라 레이아웃 변화가 없어야 하지만, 390/841/1280px 실제 노출은 확인하지 않았다.
- [ ] **운영 DB·원격 스키마**: `expires_at`·`discovery_sources` 컬럼은 로컬에만 완전 적용된 상태다. 원격 적용 전에는 API가 503일 수 있다 → [드리프트 복구](concepts/discovery-schema-and-503-recovery.md).

## Google DB First·월간 예산 (2026-11-29)
- [ ] **운영 Supabase 미적용**: `20261129140000_google_usage_monthly.sql`은 로컬 DB에만 적용했다. 원격에 적용하기 전에는 새 앱 코드의 11인자 `reserve_google_api_call` 호출이 실패해 로컬 폴백으로 떨어진다. 배포 전 `supabase db push` 대상 확인 필요.
- [ ] **사진 미디어가 앱 카운터 밖**: 상세 응답의 photo URI를 `<img>`로 읽는 요청은 `withGoogleUsage`를 거치지 않는다. Place Photos SKU 청구 여부·횟수는 Google Cloud 사용량에서 별도 확인해야 한다 → [DB First](concepts/google-db-first.md).
- [ ] **실제 429·월간 소진 미재현**: 2026-11-29 검증은 로컬 RPC와 Mock 벤치마크다. 실제 Google 429, 월간 무료 구간 소진, Vercel 다중 인스턴스 경쟁은 재현하지 않았다.
- [x] **DB First UI 일부 확인(2026-11-29)**: Playwright `trip-discovery.spec.ts` desktop/mobile 2/2로 추천 최소 카드, quota 안내, 저장·일정 추가를 확인했다. 다만 실제 저장 여행을 새로고침해 L2 좌표로 복원되는 경로와 `Google 정보 불러오기`의 실제 성공 응답은 로그인 실데이터로 확인하지 않았다.
- [x] **해결(2026-11-30) 기존 flow E2E 불일치**: `flow.spec.ts`의 여행 생성 후 기대값을 TripHome 기준으로 정리했고, 전체 E2E에서 "여행을 만들고 장소를 저장·편성한 뒤 다시 접속해도 그대로 복원된다"가 통과했다.

## SNS 수집·추천 (2026-11-30)
- [ ] **도시별 30곳 목표 미달**: SNS + 비선정 official/editorial 최근 120일 고유 장소가 오사카 22·교토 10·나라 5다. 미쉐린·타베로그 선정 가이드를 포함한 `media` 카드는 30장씩 보이지만, 이를 SNS 인기로 부르지 않는다. 가상 장소로 채우지 않았고 공개 RSS/수동 출처를 더 늘려야 한다.
- [ ] **API 자격 없음**: `YOUTUBE_API_KEY`가 없어 YouTube 검색 3개 소스가 건너뛰어졌다. Instagram·TikTok·Naver 자동 수집은 공식 자격·약관 확인 전까지 하지 않는다. 공개 RSS 7개만 실행했다.
- [ ] **운영 DB·Actions 미적용**: 후속 Migration과 수집 결과는 로컬 Supabase에만 있다. 호스팅 DB migration, `prod` secret, GitHub Actions 실제 실행은 하지 않았다. 원격 자동 갱신은 미검증이다.
- [ ] **장소 매칭 정확도**: 이번 자동 수집의 장소 매칭은 2건뿐이라 precision/recall을 통계적으로 측정할 수 없다. 제목 기반 매칭 규칙과 단위 테스트는 있지만 대규모 라벨셋 평가는 없다.
- [ ] **실기기**: Galaxy Z Fold는 673px 뷰포트로만 확인했고 실제 힌지·Safari·iOS는 미검증이다. 7/30/90일 필터의 실제 데이터 경계일(7일째·90일째)도 별도 고정 날짜 fixture로 재확인하지 않았다.

## 동시 편집으로 인한 쇼핑 모델 불일치 (2026-11-29)
- [x] **해결(2026-11-29) 최종 타입·단위 테스트 실패**: 다른 편집 세션이 `src/logic.ts`의 `ShopItem`을 축소하고 `src/Sheet.tsx`·`src/convini.ts`를 수정했지만 테스트·UI가 이전 API를 참조해 `tsc`가 실패했다. 이후 쇼핑 모델 변경 세션이 UI·테스트·DB 매핑을 함께 정리해 최종 `tsc` 0, `npm test` 193/193, `npm run build` 16 routes 통과를 확인했다.
- [x] **해결(2026-11-29) 디자인 최종 검증 차단**: 최종 트리에서 `design:check` 8 passed/1 warning, `tsc` 0, `npm test` 175/175, `build`(14 routes), E2E 4/4 통과. → [디자인 시스템](features/design-system.md) §9.

## 낡은 문서
- [ ] **README.md**: 구조 섹션이 `src/demo.ts`(현재 없음)와 Leaflet 데모 지도를 설명하고, `구조` 제목이 두 번 나온다. ADR 은 데모 모드를 제거했다고 적었다. (2026-11-27 확인)
- [x] **해결(2026-11-28)**: `docs/database.md` ERD 에 `shopping_items` 와 `20261128130000_shopping_taxfree.sql` 확장 컬럼, `save_trip` 쇼핑 저장, RLS 목록을 반영했다.
- [ ] 항공사·사올 것 등 최근 기능이 README `주요 기능` 에 없다.

## 최근 확인 (2026-11-27)
- 장소 3곳이 첫 진입에서 실패하던 것은 GetPlace 일일 100회 소진 때문이다. 빨간 오류 배너/‘정보를 불러오지 못한 장소’ 문구는 중립 라벨과 회색 안내로 바꿨다(`src/places.ts`, `src/Editor.tsx`, `src/Sheet.tsx`). 할당량이 회복되기 전에는 이름 자체를 가져올 수 없다. **해결(2026-11-27)**: 저장된 일정 행은 alias → 실시간 이름 → `장소`/`숙소`로 항상 표시하고, 사용자 alias 입력란과 L2 좌표 핀을 추가했다. Google 콘텐츠를 캐시하지 않으므로 이름은 사용자가 별칭을 넣기 전까지 중립 라벨이다.
**추가 수정(2026-11-27)**: 실패한 GetPlace ID를 `failedIds`로 추적해 한도가 풀리면 자동 재조회하고(탭 복귀·온라인 복구 포함), "2곳 이상 동시 실패 = 일일 소진" 휴리스틱을 제거했다. 검색하지 않아도 이름이 복구된다. 실제 소진 중에는 정책상 여전히 중립 라벨이며, 이 한계는 남는다.

## 최근 확인 (2026-11-28)
- [ ] **Hot Pepper API 키 미설정**: `HOTPEPPER_API_KEY`가 없어 실제 응답·사진·키워드 결과를 확인하지 못했다. 탭은 설정 안내를 보여준다. 키를 넣어도 서버 재시작이 필요하고, 로그인 세션으로 브라우저 클릭 검증은 하지 않았다 → [Hot Pepper 탭](features/hotpepper-live.md).
- [ ] **기존 이름 없는 행**: 2026-11-28부터 새 일정 추가·보관함 저장·장소 수정은 사용자 입력 가게 이름을 필수로 받지만, 기존에 `alias`가 null인 행은 사용자가 수정하기 전까지 `장소`/`숙소` 중립 라벨로 보인다. Google 이름 자동 저장은 약관상 하지 않는다.
- [ ] **브라우저 확인**: 가게 이름 필수화는 `npx tsc --noEmit`, `npm test` 40/40, `npm run build`를 통과했지만, 목록 보관함 저장·상세 카드·일정 수정 폼을 브라우저에서 클릭해 확인하지 않았다.

## 구글 지도 공유 링크 (2026-11-28)
- [ ] **인증 후 Places 확인 미검증**: `/share`·manifest·SW·아이콘은 200, 비로그인 API는 307 `/login`까지 확인했다. 로그인 세션이 없어 GetPlace/Text Search, 후보 선택, 일정 추가 E2E를 실제로 호출하지 못했다. URL 해석 10/10과 장소 식별 정확도를 같은 성과로 보지 않는다 → [구글 지도 공유 링크로 장소 추가](features/maps-link-import.md).
- [ ] **PWA 공유 실기기 미검증**: Android·Galaxy Z Fold에 PWA를 설치한 뒤 Google 지도 공유 메뉴에 PINLOG가 뜨는지, 여행·일차 선택과 로그인 후 재개가 실제로 이어지는지 확인하지 않았다.
- [ ] **이름만 있는 링크**: `!1s0x...:0x...` ftid만 있고 `ChIJ` Place ID·실제 장소 좌표가 없는 Android 링크는 Text Search 후보 선택이 필요하다. ftid→Place ID 공식 변환은 확인하지 못했다.
- [ ] **미리보기 추가 GetPlace**: `PlaceDetail`이 사진·영업시간을 위해 GetPlace를 1회 더 호출할 수 있고, UI의 `API N회(추정)`에는 포함되지 않는다.
- [ ] **Safari·Firefox·iOS**: Web Share Target 미지원이라 붙여넣기만 된다. iOS 공유 시트 연동은 구현하지 않았다.
- [ ] **세션 저장 범위**: 공유 URL은 같은 탭 `sessionStorage`에 있어 로그인/OAuth가 새 탭·새 세션으로 열리면 이어지지 않을 수 있다.
- [ ] **실제 사용자 조작 수 미측정**: 설계상 붙여넣기→분석→추가 2회 클릭이지만 브라우저 E2E로 시간·클릭 수를 재지 않았다.

## 쇼핑 체크리스트 (2026-11-29)
- [x] **해결(2026-11-29) 브라우저 검증**: 사올 것 시트를 390·673·1280px Chromium에서 열어 상품 추가(사진·메모·가격)·수정·삭제·완료 체크·취소선·새로고침 유지·전체 금액 합계·원화 보조를 확인했다. 시트와 페이지 가로 넘침은 0. 편의점 도감의 `담기`로 추가한 상품도 같은 목록에 저장됐다. `tests/e2e/shopping-list.spec.ts` desktop/mobile 2/2 → [사올 것 리스트](features/shopping-list.md).
- [ ] **RLS 통합 테스트 차단**: `tests/rls.test.ts` 에 새 쇼핑 `price`·`memo`·`source_url` fixture 와 `save_trip` 저장 검증을 넣었다. `npm run test:rls` 를 실행했지만 `.env.local` 이 가리키는 원격 Supabase 프로젝트의 publishable key 가 `401 Invalid API key` 로 거부되어 13건 모두 실행 전 실패했다. 운영 데이터를 건드리지 않도록 로컬 Supabase 또는 검증용 프로젝트에서 다시 실행해야 한다.
- [ ] **운영 DB 마이그레이션 미적용**: `20261128130000_shopping_taxfree.sql` 은 저장소에만 추가했다. 호스팅 Supabase 에 `db push` 하지 않았다. 2026-11-29 간소화는 새 마이그레이션 없이 앱 호환만으로 처리했다.
- [x] **해당 없음(2026-11-29) 면세 미지원 매장 필드**: 사올 것 화면에서 면세 기능을 제거해 `taxFree`·매장 합산 판정 자체가 없다. DB 컬럼은 이전 행 호환용으로만 남아 있다.
- [x] **해당 없음(2026-11-29) 일반/소모품·50만 엔 상한**: 앱이 면세 적격 여부를 판정하지 않는다. 공식 제도 배경만 [일본 면세 계산](concepts/japan-tax-free-calculation.md)에 기록했다.
- [ ] **수수료 기준 차이**: 앱은 환급 수수료를 세액 기준으로만 계산한다. 매장·대행사가 세전가 기준 등을 쓰면 실제 금액과 다를 수 있다.
- [ ] **영수증 단위 절사 차이**: 앱은 품목 단가마다 1엔 미만을 버린다. 국세청 No.6371 은 인보이스에서 세율별·영수증당 한 번 절사하므로 영수증 합계와 1엔 안팎 차이가 날 수 있다.
- [ ] **환율 API 없음**: 100엔당 원화를 수동 입력해 `localStorage` 에만 저장한다. 자동 환율·캐시는 도입하지 않았다. 요구사항이 자동 환율을 필수로 해석하면 후속 작업이 필요하다.

## 코드와 스키마 불일치 가능성
- [x] **해결(2026-11-28)**: `itinerary_items.visit_time`, `stay_minutes`를 일정 수정 시트의 `방문 시간`·`체류 시간` 입력과 동선 최적화의 고정 일정·기본 체류로 다시 사용한다. DB 스키마 변경은 없다.
- [ ] 동선 최적화의 `legCache`는 50,000개 상한이 있지만 TTL은 없다. 장기 세션 메모리 사용은 추가 확인이 필요하다.
- [ ] 꾹 눌러 선택 삭제가 사올 것 항목에도 적용되는지 미확인.

## 동선 최적화 (2026-11-28)
- [ ] **실제 경로 provider 없음**: 거리·시간은 Haversine × 이동수단 보정 추정이다. Google Routes/Distance Matrix를 실제 호출해 비교하지 않았다. 고정 행렬로 방향·인덱스·누락은 검증했고, 화면에는 추정/제공을 표시한다 → [최적화](concepts/itinerary-optimization.md).
- [ ] **n>10 최적 보장 없음**: 고정 없는 9~14곳은 Held-Karp 정확해, 그 이상은 휴리스틱이다. n>10은 기준해가 없어 “최적”이라고 부르지 않고 `exact:false`·경고로 표시한다. n=10 휴리스틱 강제 9행은 도달률 88.9%·평균 Gap 0.03%였다.
- [ ] **고정 10곳 비용**: 자유 장소 10곳+고정이면 10!을 평가한다. 이번 fixture의 고정 10곳은 실제 자유 8곳이라 11ms였지만, 자유 10곳은 기기별 추가 측정이 필요하다.
- [ ] **누락 시 전체 중단**: 원본 경로에 null 구간이 하나라도 있으면 후보가 좋아 보여도 순서를 바꾸지 않는다. 부분 복구는 하지 않는 안전 우선 정책이다.
- [ ] **카테고리 보조 제한**: 추천 모드도 음식점/술집 연속만 동점 패널티다. 카페·쇼핑·관광의 “자연스러운 흐름”은 이동 비용이 같지 않으면 고려하지 않는다.
- [ ] **UI 출발/도착**: 현재 화면은 숙소 좌표만 start/end로 쓴다. 공항·역을 임의 출발/도착으로 고르는 UI는 없고 엔진의 `settings.start/end`만 지원한다.
- [ ] **모달 설정 비영속**: 이동수단·숙소 옵션·고정 체크는 모달을 닫으면 기본값으로 돌아간다. 일정에 저장되는 것은 적용된 순서뿐이다.
- [ ] **브라우저 검증 범위**: 빌드·타입·단위 테스트는 통과했지만, 새 3모드 모달의 실제 브라우저 클릭·적용·되돌리기·모바일 레이아웃은 이번 러너 재시작 이후 재확인하지 않았다.

## 환경 설정
- [ ] **ESLint 미도입**: 2026-11-28 기준 `package.json`에 lint script가 없고, ESLint는 TypeScript 7.0에 필요한 컴파일러 API가 없어 `eslint-config-next`가 시작하지 못한다. `AGENTS.md` Phase 4와 [개발 작업 절차](concepts/development-workflow.md)에 실행 불가를 명시했다. 필요해지면 TS 6 사이드카 구성을 별도로 결정한다.
- [ ] **Google Maps Demo Key**: 지도·검색은 되지만 사용자 사진·후기는 API 응답에서 제외된다(2026-11-27 확인: 에펠탑 `photos:0`, `reviews:0`). 사진·후기까지 보려면 결제 계정을 연결한 표준 키가 필요하다. 상세 카드는 사진 대신 "Google 지도에서 사진 보기" 링크를 보여준다 → [Google 장소 데이터 규칙](concepts/google-places-policy.md).
- [x] **GetPlace 100회/일 (부분 해결, 2026-11-27)**: Demo Key 프로젝트의 `GetPlaceRequestPerDayPerProject` 한도가 100회다. Supabase 원자 예약 + GetPlace 전용 차단 + 300ms 직렬화 + 보관함 지연 조회/상세 캐시로 호출을 줄였다 → [사용량 보호](concepts/google-api-usage-guard.md). 표준(결제) 키 없이 100회를 늘릴 수는 없고, 실제 Google 성공/429는 당일 소진으로 재검증하지 못했다.
- [ ] **운영 Supabase 마이그레이션 미적용**: 로컬에는 `..._google_usage.sql`/`..._google_usage_grants.sql` 을 적용하고 RPC·권한을 검증했지만, 호스팅 DB에는 적용하지 않았다. 미적용 프로젝트는 모니터가 `로컬 폴백`으로 표시되고 전체/다중 기기 보호가 꺼진다.
- [ ] **브라우저 SDK 우회**: 개발자도구로 Maps JS/Places를 직접 호출하면 앱 카운터를 건너뛴다. Cloud Console 할당량·키 제한이 최종 방어선이다.

## 위험
- [ ] 번역 라우트가 비공식 gtx 엔드포인트에 의존한다. 막히면 MyMemory 로 폴백하고, 둘 다 실패하면 설명이 숨겨진다 → [한국어화](features/korean-translation.md).
- [ ] 삭제 확인·undo 가 없다(6139aba 결정). 실수 삭제를 되돌릴 수 없다.
- [ ] 같은 계정을 여러 탭에서 동시에 편집하면 마지막 저장이 이긴다 → [동기화](concepts/optimistic-sync.md).

## 확인하지 못한 것
- 2026-11-28 **성능 수치 중 미측정**: API 응답 시간, Lighthouse/LCP, DB 실행 시간·실행 계획, 캐시 적중률, 동시 사용자 처리량, 금액 기준 비용은 측정하지 않았다. 이유와 가정은 [성능·비용 성과 지표](concepts/performance-and-cost-metrics.md) §6 에 있다. 번들은 gzip +4.8% 늘었고 이는 개선이 아니라 트레이드오프다.
- 2026-11-28 **지도 카메라·장소 이미지 검증 범위**: 카테고리 변경 시 중심·줌 유지, `fitKey` 불변, 지도 재생성 0회, 사진 없음/실패 시 갤러리 숨김은 확인했다. 다만 ①좌표 핀이 있는 여행에서 지도가 핀 전체로 튀는 증상의 직접 재현 ②Google 검색 일일 한도 소진으로 카테고리 검색 결과·핀 갱신 ③데스크톱·모바일 실제 앱 화면의 시각 확인은 하지 못했다. 한도는 태평양시 자정에 풀린다.
- 2026-11-28 **영업중 필터 자동 더 불러오기**: 실브라우저에서 확인했다(영업 중 2곳 필터 → 스크롤 없이 자동 조회 → `더 찾기`로 이어서 조회). 다만 `peek`(접힌 시트) 중 자동 조회 중지와 영업 중 0곳인 지역의 빈 결과 문구는 클릭으로 확인하지 않았다 → [지도 장소 카드·검색](features/map-place-card-and-search.md).
- 2026-11-27 Google API 최적화 변경은 `tsc --noEmit`, `npm test` 33/33, `npm run build` 를 통과했다. RPC는 authenticated 역할·트랜잭션 롤백으로 일일/API별 분당 차단을 확인했다.
- 검증 중 앱 활동으로 실제 호출이 기록됐다: Nearby Search 성공 12 units, GetPlace 1건 `RESOURCE_EXHAUSTED`, Maps JS 1건. GetPlace 차단이 태평양 자정까지 표시됐다. 통제된 429 재현은 하지 않았다.
- 인기 장소 버튼은 추가 Google 호출을 만들지 않도록 누르지 않았다. 홈(`#/explore`) 진입 시 Google 네트워크 요청 0회는 브라우저 로그로 확인했다.
- 2026-11-28 **폴더블/대화면 검증 한계**: 실제 Galaxy Z Fold 기기가 없어 힌지를 Chrome CDP `Emulation.setDisplayFeaturesOverride` 로만 주입했다. 물리 힌지 두께·접는 각도·자세 전환 애니메이션, 실제 Chrome Android 의 `env(viewport-segment-*)` 값, 세로 폴드의 실기기 렌더는 확인하지 못했다. Playwright 기본 스크린샷은 오버레이를 반영하지 않아 힌지 이미지는 `Page.captureScreenshot` 으로 따로 찍었다. 레이아웃 전환 시간(ms)과 React 커밋 횟수는 재지 않았고, 카테고리 칩 38px·카드 보조 버튼 40px은 48px 터치 목표에 못 미친다 → [적응형 레이아웃](concepts/adaptive-foldable-layout.md).
- 2026-11-28 **Triple 대화면 사례 미확보**: Google Maps·Airbnb 는 공개 화면과 사례 글로 패턴을 확인했지만, Triple 의 넓은 화면 UI 를 설명하는 공식 문서는 찾지 못해 디자인 근거에서 제외했다.

## 음식 종류 한글 라벨 (2026-11-28)
- [ ] **실제 Google `types` 미확인**: 오사카·교토·나라 대표 상호는 공식 타입 fixture로만 검증했다. API 키·일일 할당량 때문에 실제 응답의 `primaryType`/`types` 조합을 확인하지 못했다. 실제 응답이 `japanese_restaurant`만 주는 장소는 라벨이 숨겨진다.
- [ ] **메뉴 수준 정보 없음**: `一蘭`의 돈코츠, `美津の`의 오코노미야키처럼 Google 타입·상호명에 없는 조리법은 표시하지 않는다. 리뷰 요약을 파싱해 추측하지 않는다. 사용자 예시와 달리 `美津の`는 `japanese_restaurant`만 있으면 라벨을 숨기는 것이 정상 동작이다.
- [ ] **브라우저 시각 검증 없음**: 검색 카드·지도 상세·보관함에서 새 라벨 줄의 320px 모바일·폴더블 힌지·태블릿 줄바꿈/높이를 실제 클릭으로 확인하지 않았다. `npm run check`(61/61)·`npm run build`만 통과했다.
- [ ] **음식 종류 필터 미구현**: 기존 카테고리 칩만 유지한다. 세부 필터가 필요하면 라벨 문자열이 아니라 확인된 Google 타입 키를 클라이언트에서 거르는 방식으로 추가 검토한다(추가 API 0회).
- [x] **Hot Pepper 장르 한국어화 없음 (2026-11-29 해결)**: 여행 홈 라이브 목록·상세와 `HotPepperTab`이 `displayShop`의 `jaKo.ts` 정적 분류를 쓴다. 오사카 라이브 20행·상세에서 일본어 이름/음식 종류 잔여 0, 상세 원문 복사 확인. Hot Pepper 탭 자체를 브라우저에서 열어 본 검증은 아직 없다.
- [ ] **영구 분류 캐시 없음**: Google 콘텐츠 정책상 `cuisineLabel`을 DB/localStorage에 저장하지 않는다. 오프라인·할당량 소진 시 라벨은 보이지 않는다.

## 일차 이동 (2026-11-28)
- [x] 1→2일차, 3→1일차, 빈 일차 대상, 2개 일괄 이동, 실행 취소, 새로고침 유지, 원래 순서 복원을 로컬 브라우저에서 확인했다. `npm run check` 97/97, `npm run build` 성공.
- [ ] **중복 안내 UI 미재현**: 실제 여행에 같은 Place ID 중복이 없어 브라우저에서 중복 이동을 시도하지 않았다. `moveItemsToDay`·수정 시트 가드는 단위 테스트와 코드로만 확인했다 → [일정 장소 일차 이동](features/itinerary-day-move.md).
- [x] **DB 실패 롤백**: `save_trip` RPC만 HTTP 500으로 강제해 2일차로의 낙관적 이동이 1일차 원래 순서로 돌아오고 오류가 표시되는 것을 확인했다. 이때 남아 있던 성공·실행 취소 배너도 옮긴 id가 대상 일차에 없으면 지우도록 수정했다. 실제 네트워크 단절·RLS 거부는 별도로 만들지 않았다.
- [ ] **드래그·모바일 미검증**: `전체` 보기의 일차 카드 간 HTML5 드래그를 실제 포인터로 수행하지 않았고, 실제 모바일·Galaxy Z Fold 터치 환경도 확인하지 않았다. 터치에는 메뉴·일괄 이동을 쓴다.
- [ ] **Place 이름 중립 라벨**: 검증 중 GetPlace 일일 한도가 소진되어 새로고침 뒤 저장된 장소가 `저장된 장소`로 보였다. 이동 전에도 같은 조건이며, 순서·Place ID는 유지됐다.

## 여행 홈 (2026-11-28)
- `curated_place_ids` 는 key 화이트리스트·형식 검사만 한다. 허용 key 에 틀린 place_id 를 먼저 쓰면 서버가 막지 못한다(Places API 서버 검증 미구현). 틀린 행은 수동 삭제.
- 트리플 앱은 2026-11-03 종료(조사 에이전트 보고, 앱스토어·302 리다이렉트 확인). 레퍼런스는 과거 분석 글 기준이며 현재 화면은 미확인.
- `docs/FEATURE_GUIDE.md`·`docs/PROJECT_ARCHITECTURE.md` 에 여행 홈 라우팅(`#/trip/<id>` = 홈, `/plan` = 지도)이 아직 없다. 다른 작업이 같은 문서를 수정 중이라 이번에는 위키만 갱신했다.
- 검증 중 로컬 DB 에 다른 작업의 미적용 마이그레이션 `20261128130000_shopping_taxfree.sql` 을 적용했다(코드가 이미 그 컬럼을 조회해 앱 로딩이 실패했기 때문). 이후 그 파일이 다시 수정됐으므로 로컬 DB 와 파일이 다를 수 있다 — 그 작업 쪽에서 `supabase db reset` 또는 재적용 확인 필요.
- 위키백과 `다코야키` 대표 이미지는 가로형 기준(`usable()`)에 맞지 않아 카드 사진이 숨는다(의도된 동작).

## 장소 이름 복사 (2026-11-28)
- [ ] **실제 현지 원문 미검증**: GetPlace 일일 한도 소진으로 실제 앱의 `nativeName` 행과 복사 버튼을 열지 못했다. fixture 로 한국어·일본어 긴 이름 레이아웃만 확인했고, 실제 응답의 원문 유무·표시는 **미확인**이다 → [장소 상세](features/place-detail-and-gallery.md).
- [ ] **실기기 터치 미검증**: `pointer: coarse` 40×40 규칙은 CSS 코드로만 확인했다. 실제 모바일·폴더블에서 터치 영역과 토스트 위치를 눌러 확인하지 않았다.
- [x] **해결(2026-11-30) 전체 테스트 1건 실패(다른 작업)**: 2026-11-28 `hotpepper.test.ts`의 표기·가나 기대값 불일치는 후속 수정됐고, 2026-11-30 최종 `npm test` **201/201** 및 `npm run check`가 통과했다.

## 디자인 시스템 v5 (2026-11-29)
- [x] **320px 홈 헤더 잘림**: `max-width:359px`에서 로고·검색·로그아웃 간격을 줄이고 `새 여행` 라벨을 아이콘으로 축약해 가로 넘침 0.
- [x] **편의점 390px 헤더·거터**: `.cv-home/.cv-guide`에 `padding-inline`을 적용하고 599px 이하 헤더를 1열로 바꿔 `내 사올 것` 버튼이 화면 밖으로 나가던 문제를 고쳤다.
- [x] **보관함 0곳 레이아웃**: 빈 상태에서 지도·필터를 렌더하지 않고 EmptyState + `여행 탐색` CTA만 보여 준다. 1280px에서 버튼이 세로로 늘어나던 grid stretch도 `align-content:center`로 수정했다.
- [x] **저장 상태 배지**: `저장됨`이 화면 상단에 계속 떠 있던 것을 시각적으로 숨기고, `저장 중/실패`만 보이게 했다. `data-sync`는 E2E를 위해 DOM에 남긴다.
- [x] **SNS 중복 active**: 주제 `전체`와 종류 `모든 종류`가 동시에 파란 링으로 보이던 중복 칩을 제거하고, 종류 칩을 다시 누르면 전체로 돌아가게 했다.
- [x] **2560px 홈 하단 내비**: 1024px+에서 하단 3개 내비를 숨기고 헤더 `보관함` 링크로 대체해 내비가 화면 전체를 가로지르던 문제를 없앴다.
- [ ] **실제 Galaxy Z Fold 미검증**: 673/841 viewport와 CSS 힌지 규칙만 확인했다. 물리 힌지·접기·터치 목표는 미확인이다 → [디자인 시스템](features/design-system.md).
- [ ] **2020 트리플 공식 픽셀 미확정**: 공개 자료로 hex·폰트·간격을 확정할 수 없다. PINLOG 토큰은 구조 기반 자체 토큰이며 트리플 공식 값이 아니다 → [트리플 레퍼런스](concepts/triple-ui-reference.md).
- [ ] **CI 미실행**: `.github/workflows/design-check.yml`은 로컬에서 파일만 검토했고 GitHub Actions에서 실행하지 않았다. 인증 Visual Regression은 `E2E_DESIGN_*` secret이 없으면 skip한다.
- [x] **해결(2026-11-30) Visual Regression 마스킹**: 사진·지도는 `design-mask.css`/중립색으로 가려 레이아웃만 비교하고, 실제 canvas·마커·POI는 `design-rich.spec.ts`, 사진 `naturalWidth > 0`은 별도 검사로 확인한다. 사람이 사진 내용·색을 최종 검토하는 일부는 남아 있다 → [디자인 v5 스크린샷](artifacts/design-v5/README.md).
- [x] **해결(2026-11-30) 최종 통합 검증**: `tsc` 0, `npm test` 201/201, `npm run check` 11 design checks, `npm run build` 18 routes, 기존 38 Visual desktop 10/10, 실제 데이터 5/5, **전체 E2E 76 passed/8 skipped/0 failed(exit 0)**, production `/design-fixture` 404를 확인했다. 성능은 production `/login` LCP 28–44ms·CLS 0·long task 0·총 237,776B였다. → [디자인 시스템](features/design-system.md) §9.

## SNS 트렌드 장소 발견 (2026-11-29)
- [ ] **SNS API 자격 없음**: Instagram·TikTok·네이버 블로그는 공식 자격이 없어 자동 수집하지 않는다. 수동 원본 링크 등록만 가능하다 → [SNS 트렌드](concepts/sns-trend-discovery.md).
- [ ] **YouTube 반응 지표 없음(구현은 추가됨)**: `youtube-search` 수집·30일 TTL 코드는 들어갔지만 `YOUTUBE_API_KEY` 가 없어 실행하지 못했다(2026-11-29). 아래는 키를 넣기 전 상태다. Data API 키가 없어 조회수·좋아요·언급 증가율을 저장하지 못했다. `popularityVerified`는 전부 false이고 화면은 `최근 소개`다. Google 리뷰 수로 대체하지 않는다.
- [ ] **SNS 규모가 작음**: 최근 120일 14곳/33행. 교토 3곳·나라 4곳뿐이라 빈 주제 섹션이 생길 수 있다. 자동 제목 매칭의 대규모 precision은 측정하지 않았다.
- [ ] **원격·실기기 미검증**: 원격 Supabase migration·배포, 실제 Galaxy Z Fold를 확인하지 않았다. 673×841은 CSS 뷰포트이며 물리 힌지·접기 동작은 아니다.
- [x] **해결(2026-11-30) flow E2E 불일치**: TripHome 기준 기대값으로 정리했고 전체 E2E에서 통과했다. 2026-11-29 러너 재시작으로 유실됐던 결과는 2026-11-30 전체 실행으로 다시 확인했다.

## 추천 데이터 목표 (2026-11-29)
- [x] **도시 총량 300/200/100**: 공식 목록 4종·GLT·나라 OSM 반영 후 오사카 536·교토 401·나라 133. 근거는 1,731행, 활성 카탈로그 16,350곳.
- [x] **local·award·budget·table 20곳+**: 오사카 31/246/251/234, 교토 41/255/256/99, 나라 87/38/88/9.
- [x] **300곳 상한·payload**: 커서 페이지네이션과 evidence Range 조회로 오사카 초기 99,729 bytes(전체 대비 84.4% 감소), 전체 목록도 끝까지 중복 0.
- [x] **평가·실화면**: 골드 holdout F1 0.6571·장소 매칭 61/61, 한국어 탭 23곳을 실제 Chromium에서 확인.
- [ ] **queue·korean 교토/나라·sns·trending·new 20곳**: queue 3/1/3, korean 10/1, sns 7/3/4, trending 6/1/2, new 2/1/0. 공식·허용 출처만으로 채우지 않았다.
- [ ] **운영 DB·원격 배포**: 로컬 Supabase만 반영했고 원격 마이그레이션·Vercel·실기기는 미검증이다.

## 수집 워크플로·Instagram (2026-11-29)
- [x] **환경 secret 미선언**: `prod` 환경 secret 을 job 이 읽지 못하던 문제 → `environment: prod` 추가 → [수집 워크플로 운영](concepts/discovery-collect-operations.md).
- [x] **Overpass 지연으로 OSM 단계 장시간 실행**: job 분리·0.02° 타일·45분 상한·체크포인트 캐시로 대응(변경 후 실제 OSM 실행은 미검증).
- [ ] **CI design-check 원격 미검증**: 기존 `macos-14` 러너 취소 이력이 있었다. 2026-11-30 workflow를 `static`(Ubuntu)·`visual-macos`·`engine-smoke`로 나누고 `workflow_dispatch`·실패 artifact를 추가했지만, 원격 GitHub Actions에서 실제 실행하지 못했다. 러너를 바꾸면 macOS 스냅샷 비교가 어긋날 수 있어 로컬 darwin 기준을 유지했다.
- [ ] **YouTube 검색 매칭률 미측정**: 키 등록 전. 영상 제목에 가게 이름이 없으면 근거가 거의 안 쌓인다(관광국 채널 30건 중 0건).
- [ ] **Instagram 큐가 비어 있음**: 섹션이 보이지 않는다. 실제 게시물로 oEmbed 응답(200 / 오류 2207047)·`embed.js` 렌더·토큰 없는 호출 한도는 미검증. 스크립트의 운영 DB 실행도 미검증 → [SNS 트렌드](concepts/sns-trend-discovery.md).
- [ ] **운영 카탈로그 규모 미확인**: `discovery_places` 행 수를 운영 DB 에서 확인하지 않았다.
- [ ] **가게 공식 Instagram 계정 링크(OSM `contact:instagram`)**: 보유율 미측정, 컬럼 마이그레이션 필요로 보류.

## Google 장애 독립성 (2026-11-29, 지도 부분은 2026-12-01 갱신)
- [x] **저장 일정이 Google 응답에 의존**: `place_snapshots`(사용자 소유 이름·주소·좌표)와 OSM/자체 추천으로 분리했다. 일정 진입은 `seedPlaces()`만 쓰고 Google GetPlace를 자동 호출하지 않는다. **현재 지도는 Google Maps이고, Google 지도 장애 시 마커는 없지만 일정 목록·좌표·보관함은 유지한다** → [Google 장애와 무관한 일정·마커](concepts/google-independent-schedule.md).
- [x] **이름만 있고 좌표가 없던 기존 스냅샷**: `mergeSnapshotSeed()`가 기존 값을 유지하면서 빠진 자체 추천 좌표만 보완한다. 로컬에서 츠텐카쿠·카이유칸·하루카스 300을 확인했다.
- [ ] **간사이 국제공항 좌표 미복구**: 확인된 자체 추천/OSM 좌표가 없어 `지도 위치 미확인`으로 남겼다. 임의 좌표를 넣지 않았다. OSM/Geoapify 검증 좌표를 확보한 뒤 보완해야 한다.
- [ ] **운영 마이그레이션 미적용**: `20261129170000_place_snapshots.sql`은 로컬에만 적용했다. 운영 `supabase db push` 전 백필 대상·RLS·RPC를 확인해야 한다.

## 미쉐린·타베로그 선정 탭 (2026-11-29)
- [x] **로컬 award 246곳·필터**: 오사카 빕 59·스타 78·셀렉티드 108+타베로그 1. 교토 255·나라 38. `awardFacets` 전체 개수, 가격대/음식 종류/지역 서버 필터, 공식 목록 링크, quota 폴백 상세·저장·일정 추가·지도 이동을 E2E desktop/mobile 2/2로 확인했다. 전체 E2E는 2차 30 passed/4 skipped(1차 `google-offline` 모바일 1건은 단독·재실행 통과).
- [ ] **타베로그 100곳 목표 미달**: 공식 약관 제6·8·9조의 복제·저장 제한으로 검증된 3건만 유지한다. 새 선정이 나오면 공식 목록에서 사람이 확인한 근거만 `curation` 입력으로 추가해야 한다.
- [ ] **Tabelog Award 0건**: Gold/Silver/Bronze 저장 행이 없다. 공식 링크와 빈 상태만 있고, 수상 등급 데이터는 미확보다.
- [ ] **운영 DB·원격 배포 미적용**: 로컬 Supabase에만 공식 목록이 있다. 원격 마이그레이션·Vercel 배포 전에는 운영 화면에서 1곳 폴백이 남을 수 있다.
- [ ] **실기기 미검증**: 실제 Galaxy Z Fold·Safari에서 필터 가로 스크롤과 select 줄바꿈을 확인하지 않았다. 390/344px Chromium과 673/841px 디자인 E2E만 확인했다.
- [ ] **실제 Google 한도 장애 미검증**: 429/403은 Playwright route로 모사했고 실제 Google 일일 쿼터 소진·키 미설정 서버는 재현하지 않았다. 10초 로딩 타임아웃도 실제로 기다리는 테스트는 없다.
- [ ] **전체 좌표 보유 장소의 브라우저 렌더 미검증**: 로컬 DB audit 기준 좌표 보유 107건 중 데모 여행 14핀을 브라우저에서 확인했다. 107건 전체를 한 화면에 모아 렌더하지는 않았다.
- [ ] **실제 Galaxy Z Fold 미검증**: 673×841·841×673 뷰포트에서 핀 유지까지만 확인했고 물리 힌지·터치·접기 애니메이션은 미확인이다.
- [x] **OSM 공개 타일 의존(해결)**: 2026-12-01 Google Maps 복구로 `FreeMap`·`tile.openstreetmap.org` 의존을 삭제했다. 다른 타일 Provider로 대체하지 않는다.

## 지도 기본 POI 클릭 (2026-11-29, 2026-12-01 폐기)
> 아래 항목은 당시 MapLibre 실험 기록이다. 현재 관련 코드는 삭제됐고 Google 기본 POI 클릭을 쓴다.
- [x] **래스터 타일은 클릭 불가(과거 기록)**: 당시 `VectorMap`으로 전환해 `queryRenderedFeatures`를 썼다. 2026-12-01 Google Maps 복구로 이 경로를 삭제했다 → [지도 기본 POI 클릭](concepts/map-poi-click.md).
- [x] **도심 라벨 20개 상한**: zoom별 조회 상한(13 미만 0, 13대 30, 14대 50, 15대 100, 16대 180, 17+ 300)과 라벨 상한 120으로 바꿨다. 일정·숙소·검색 마커 자리를 먼저 예약하고, 실제 DOM 폭을 보수적으로 추정해 충돌 0을 확인했다. 20개 고정은 제거됐다.
- [x] **OSM 카탈로그 공백**: 지도 벡터 POI 클릭 → DB 정확 조회 → Overpass 단일/주변 조회 → 후보 선택 → 이름·좌표 manual 폴백 순서를 구현했다. Overpass 장애·한도에서도 일정 추가가 가능하고, 여러 후보를 자동 등록하지 않는다. 상세는 OSM 태그가 있을 때만 주소·영업시간·웹사이트·전화를 표시한다.
- [ ] **Google 네이티브 POI 클릭(현재)**: `GoogleMap.tsx`의 `clickableIcons: true`로 동작 경로는 복구했고 Google 지도·타일은 실제 렌더됐다. 다만 좌표 기반 자동 클릭 probe 에서 `.gm-style-iw` 정보창을 재현하지 못해 미검증이다(앱 마커가 클릭을 가로챈 경우 포함).
- [x] **Firefox/WebKit MapLibre 스모크(폐기)**: `map-browser.spec.ts`는 삭제됐다. 현재 엔진 검증은 Google Maps 외부 키·네트워크에 의존하므로 별도 범위로 둔다.
- [x] **전체 E2E**: 2026-11-29 최종 **48 passed, 0 skipped, 0 failed**. 1~4일차 저장·복원, DB에 없는 벡터 POI 클릭, 무료 폴백·manual, Google route 차단, 빠른 연속 이동 라벨 겹침 0, Fold viewport, 디자인 8폭이 포함된다.
- [x] **캔버스 벡터 POI의 키보드 접근(폐기)**: MapLibre 캔버스·`.fm-poi` 레이어를 삭제해 해당 문제는 더 이상 존재하지 않는다. Google 기본 POI의 키보드 동작은 Google Maps SDK에 맡긴다.
- [ ] **운영 마이그레이션(범위 축소)**: `20261129210000_map_poi_lookup.sql`은 벡터 클릭 경로 삭제로 현재 앱에서 쓰지 않는다. `20261129180000_nearby_discovery_places.sql`은 사용자 요청 기반 주변 대안에 계속 필요하므로 원격 적용 여부를 확인해야 한다. DB 삭제·되돌림은 하지 않는다.
- [ ] **실제 Overpass·운영 관측 미검증**: 공개 Overpass의 rate limit·장애·데이터 지연은 route abort와 로컬 캐시로만 모사했다. 운영 Vercel의 다중 인스턴스 rate limit(사용자당 30회/분)은 인스턴스별 메모리라 전역 제한이 아니다.
- [ ] **실제 Galaxy Z Fold·Safari·Vercel 미검증**: 673×841·841×673은 Playwright viewport이고, Firefox/WebKit은 데스크톱 엔진 스모크다. 물리 힌지·터치·접기 애니메이션·운영 도메인은 확인하지 않았다.
- [ ] **무료 경로의 정보 한계**: OSM에 평점·리뷰 수·사진·가격대가 없으면 표시하지 않는다. 실제 Google Place ID가 있는 DB 행에서만 명시적 `Google 정보 불러오기`가 가능하다. 타베로그는 검증된 URL이 없으면 검색 링크만 제공한다.

## 지도 아키텍처 복구·잠금 (2026-12-01)
- [x] **OpenFreeMap 자동 전환·자동 POI**: `7fa9678`의 `VectorMap`·`FreeMap`·`loadNearbyPois`·벡터 POI 클릭 경로를 삭제하고 `GoogleMap`으로 복구했다 → [복구 기록](concepts/map-architecture-lock.md).
- [x] **문서·자동 검사**: `AGENTS.md`·`DESIGN.md`·`CLAUDE.md`·`FREEBUFF.md`에 MAP LOCK을 추가했고, `npm run map:check`가 Provider·금지 import·자동 POI·보호 파일 지문을 검사한다. `MapImpl = FreeMap` 변조와 `loadPois(v)` 주입에서 실제 실패, 원복 후 통과를 확인했다.
- [ ] **보호 파일 지문 우회 가능**: `npm run map:lock`은 개발자가 실행할 수 있으므로 완전한 보안 경계가 아니다. 악의적 변경은 막지 못하며 코드 리뷰·사용자 승인이 최종 방어선이다.
- [ ] **Google 장애 시 지도 마커 없음**: 의도된 정책이다. 일정 목록·저장 좌표·보관함은 남지만 지도 위 핀은 Google SDK 없이 그려지지 않는다. 다른 Provider로 자동 전환하지 않는다.
- [x] **Google 지도 렌더·마커·경로·카메라**: `map-google.spec.ts` desktop/mobile 2/2, Fold 344/673/841. Google 타일, 일정 20·숙소 2 핀, Polyline, 카테고리 변경 카메라 유지, 동선 최적화 재렌더, 금지 Provider/자동 POI 0회.
- [x] **Google 403·429·네트워크 장애**: `google-offline.spec.ts` desktop/mobile 2/2, 오류 안내·일정 유지·다른 Provider 미전환.
- [x] **지도에서 보기**: `award-filters.spec.ts` 1/1, 일정 추가 토스트에서 `/plan` 이동 후 추천 장소 카드·핀 표시.
- [ ] **모바일 동선 최적화 적용**: mobile fixture 에서 하단 내비가 시트 하단 버튼을 가려 적용 클릭이 차단됐다. 지도·핀은 mobile/Fold에서 확인했고 최적화 적용은 desktop만 확인했다.
- [ ] **네이티브 POI 클릭 자동 검증**: Google 지도는 렌더됐지만 자동 좌표 클릭으로 정보창을 열지 못했다. 실제 마우스로 별도 확인이 필요하다.

## 디자인 시스템 최종 통합 검증 (2026-11-30)
- [x] **최종 코드 기준 정적 검증**: `npx tsc --noEmit` 0, `npm test` **201/201**, `npm run build` 성공 **18 route**, `npm run design:check` **11 passed/0 warnings/0 errors**.
- [x] **기존 Visual 38개 보존**: desktop 10/10 통과. mobile 프로젝트가 기준을 중복 생성하지 않도록 rich visual은 mobile에서 skip. 실패를 숨기기 위해 기준을 일괄 갱신하지 않았다.
- [x] **실제 데이터·접근성**: `design-rich.spec.ts` desktop 15/15 + mobile 10/10(visual 5 skip). 5일·20곳·숙소 2·보관함 12·사올 것 8, SNS 6카드, 미쉐린·타베로그, quota 429/Google 한도, API 503 폴백, discovery 로딩 `role=status`, 사진 naturalWidth, 22핀, Fold 344/673/841 연속 Resize, axe WCAG 2.2 AA 위반 0.
- [x] **디자인 가드 자체 검증**: `#ff0000`·inline shadow·`.bnav` 중복을 임시로 넣었을 때 4 errors/exit 1. 실제 실패를 확인한 뒤 파일을 삭제했다.
- [x] **CLS 회귀 수정**: 수집 피드보다 SNS가 늦게 삽입되어 여행 홈 CLS가 **0.219**였다. discovery 성공·실패 확정 뒤 SNS·피드·추천 기준을 함께 렌더하고 8초 timeout fallback을 두어 **CLS 0**으로 수정했다. rich 여행 홈 1280/390에서 재측정했다.
- [x] **production fixture 차단**: `/design-fixture`가 production에서 307 로그인으로 새던 것을 proxy에서 인증 전 **404**로 수정하고 build 후 curl로 확인했다.
- [x] **로컬 Supabase**: `20261130120000_discovery_social_integrity.sql`이 로컬 DB에 미적용이어서 `npx supabase migration up`으로 적용했고, migration list에서 로컬=원격(로컬 DB) 일치를 확인했다. RLS **14/14**.
- [ ] **성능 전후 비교**: production 로그인 LCP 28~68ms·CLS 0·240,776B, dev rich 여행 홈 LCP 356ms·CLS 0을 측정했다. 디자인 변경 전 동일 환경 수치가 없어 전후 비교는 부분 해결이다.
- [ ] **실기기·원격 환경**: 실제 Galaxy Z Fold·iPhone·Android·Safari, GitHub Actions, Vercel Preview, 운영 Supabase migration, 실제 Google/Hot Pepper 키 응답은 미검증이다.

## 테스트 환경 메모 (2026-11-29)
- [x] **`npm run test:rls` 로컬 검증**: `.env.local`이 원격 URL과 `sb_publishable_...` 키를 가리켜 기본 실행은 401이었다. 새 `npm run test:rls:local`이 `npx supabase status -o env`의 로컬 `API_URL`·`ANON_KEY`를 주입해 **13/13**을 통과했다. 원격 키를 로컬 테스트에 쓰지 않는다.
- [ ] **기본 `npm run test:rls` 설정**: 저장소의 `.env.local`은 원격 프로젝트를 가리키므로 기본 명령은 여전히 401이다. 로컬은 `npm run test:rls:local`, 원격 검증은 별도 테스트 프로젝트·계정이 필요하다.

## ECC Skill Router — 미확인·한계 (2026-11-30)

- **네이티브 자동 호출 미검증**: 이 Freebuff 세션의 도구 목록에 `skill` 실행 도구가 없었다.
  검증한 경로는 "AGENTS.md 규칙 → `npm run ecc:router` → 선택된 `SKILL.md` 실제 읽기"다.
  CLI/TUI `/skill:<name>`도 실행 확인하지 않았다.
- **호환 등급은 자동 분류**: `SKILL.md` 본문 패턴 기준. claude-only 12개·partial 25개를 전수 수동 감사하지 않았다.
- **ECC rules 충돌**: `rules/common/testing.md`의 80% 커버리지·TDD 필수는 이 저장소에 커버리지 도구가 없어 게이트로 쓰지 않는다(`docs/ecc/rules.md`).
- **부피**: `vendor/ecc` 8.8MB가 저장소에 추가된다. 업데이트 시 `.ecc-pin.json`과 `vendor/ecc/scripts/package.json`(CJS)을 함께 관리해야 한다.
- **advisor 신뢰도**: ECC 공식 `consult.js`는 설치 단위 추천기라 스킬 선택기로 부정확하다. 보조 신호로만 쓴다.

## 통합 검증 — 원격 권한·사올 것 상한·라우터 공백 (2026-11-30, 로컬)

- [x] **원격 401 원인 규명(실측)**: 같은 publishable key 로 `/auth/v1/health` 200, `/rest/v1/trips` 401 `42501 insufficient_privilege`, `/rest/v1/awards`·`discovery_social_items` 404 `PGRST205`. 키 문제가 아니라 **누락 마이그레이션(스키마 차이) + 테이블 GRANT 부재**다. 절차 `docs/supabase-remote-apply.md`.
- [x] **명시적 GRANT 마이그레이션**: `20261130180000_explicit_table_privileges.sql`(schema usage·authenticated CRUD·함수 EXECUTE, **anon 테이블 권한 없음**, 컬럼 권한 테이블 제외). 로컬 `migration up` 적용 → RLS **14/14**.
- [x] **컬럼 권한 회귀 발견·복구**: 180000 초안이 `discovery_sources`/`discovery_runs` 까지 테이블 전체 SELECT 를 주어 `last_error`·`errors`·`stats` 차단이 풀렸다(RLS 11번 실패). `20261130190000_discovery_column_grants_restore.sql` 로 컬럼 단위 권한을 다시 고정하고 14/14 복구.
- [x] **사올 것 1억 엔 상한**: `src/logic.ts` 가 상한 초과 가격을 조용히 삭제하던 것을 `MAX_SHOP_PRICE` 상수 + **메모에 원금액 보존**으로 바꿨다. 경계값(100,000,000 통과 / 100,000,001 제외) 테스트 추가, unit **202/202**. 로컬 `shopping_items` 65행 중 상한 초과 0건.
- [x] **ECC 라우터 분류 공백**: `data` 유형(수집·품질·폴백·중복·precision/recall)과 `test` 키워드(검증·경계값·회귀)를 `docs/ecc/skill-routing.json` 에 추가. 이전 "분류 없음" 2건이 각각 `test`(e2e-testing·tdd-workflow), `data`(error-handling·content-hash-cache-pattern)로 분류됨.
- [x] **`git diff --check`**: `src/lib/database.types.ts` 의 trailing whitespace(생성 파일) 제거 → exit 0.
- [ ] **원격 적용·Vercel Preview**: 실행하지 않았다(승인·자격증명 필요). `docs/supabase-remote-apply.md` 에 dry-run·검증 SQL·롤백·env 체크리스트만 준비.
- [ ] **원격 authenticated RLS**: 운영 계정 2개가 없어 교차 접근 차단을 운영에서 확인하지 못했다. 로컬 14/14 는 운영 통과가 아니다.

## 외부 Skill 소스 — 한계 (2026-11-30)

- [ ] **자동 실행 미검증**: Freebuff 도구 목록에 `skill` 실행 도구가 없어 "Router → SKILL.md 실제 읽기"까지만 검증했다. CLI `/skill:<name>`도 이 환경에서 확인하지 않았다.
- [ ] **`next-bundle-optimizer` 실효 미측정**: `next analyze`(Turbopack) 동작만 확인했고 번들 감소 수치는 측정하지 않았다. audit 모드로 소스·의존성을 바꾸지 않았다.
- [x] **Registry.installed 신선도**: `ecc:registry`를 `ecc:install`보다 먼저 돌리면 native 표시가 낡는 문제를 check 3c로 잡고, 문서 순서를 install→registry로 고쳤다.
- [ ] **제외한 소스의 대체**: React 성능은 ECC `react-performance`, 브라우저 검증은 기존 Playwright E2E, 최신 문서는 `web_search`/`read_url`·`npx ctx7`. 라이선스가 확인되면 vercel-labs/agent-skills를 다시 검토한다.

## 오프라인·장애 대응 (2026-12-01)
- [x] **해결(2026-12-01) 오프라인 재시작 데이터 소실**: 사용자별 IndexedDB 읽기 캐시(`states`/`snapshots`)와 SW `/offline.html` 안전망으로 마지막 저장본을 읽을 수 있다. E2E 5/5.
- [x] **해결(2026-12-01) 오프라인 저장본을 '저장됨'으로 오표시**: `status='offline'` + `ready=false`로 쓰기를 막고 별도 안내를 띄운다.
- [ ] **매우 느린 네트워크 미측정**: CDP 스로틀링·저속망 E2E를 만들지 않았다. 기존 요청 병합·60초 캐시·10초 타임아웃 경로만 유지.
- [ ] **다중 기기 수정 충돌 병합 없음**: 기존과 같이 마지막 저장 승리. 오프라인 쓰기를 막아 악화는 피했지만, 동시 편집 병합·버전 컬럼은 없다.
- [ ] **두 계정 교대 격리 E2E 없음**: IndexedDB key=userId와 로그아웃 삭제 경로로 간접 확인했다. 같은 기기에서 A→로그아웃→B 로그인 후 A 캐시가 안 보이는지 자동화하지 않았다.
- [ ] **오프라인 화면은 읽기 전용 안전망**: 앱 번들 없이도 읽도록 `/offline.html`이 텍스트 목록만 그린다. TripHome 카드·지도·인터랙션은 오프라인에서 재현하지 않는다.
- [ ] **실기기·운영 장애 미검증**: iOS Safari, Galaxy Z Fold, 운영 Supabase/Vercel 장애를 재현하지 않았다.

## 일본 음식·쇼핑 테마 가이드 (2026-12-01)
- [ ] **다른 도시 discovery 피드 미로딩**: 테마 가이드는 현재 도시 discovery + 전체 정적 `SPOTS`만 받는다. 오사카 여행 중 교토 상권은 정적 앵커만 보이고 교토 discovery 장소는 나오지 않는다. 추가 API 호출을 피하려고 택한 범위다.
- [ ] **장소 없는 음식 테마**: 야키토리·츠케멘·우동·돈카츠·덴푸라·카레 등은 기존 추천·수집 데이터에 맞는 장소가 없어 검색 안내만 나온다. 새 Place ID를 만들지 않기 위한 제한이다.
- [ ] **가격·재고 실시간 미확인**: 공식 확인 가격 예시 4개 외에는 `공개 가격 미확인`이고, 매장 재고·현재 판매·면세 여부는 조회하지 않는다. 확인일 2026-12-01 이후 변경은 반영되지 않는다.

## 방송·유튜브 맛집 (2026-12-01)
- [ ] **DB 미편입**: 50곳은 `src/broadcastGuide.ts`의 정적 `Spot`+evidence이고 `discovery_places`/`discovery_evidence`/`discovery_sources` 행이 아니다. `discovery_evidence.category`에 `broadcast`가 없고 운영 Migration·대량 적재는 승인 전이라 하지 않았다. DB 피드·서버 페이지네이션을 쓰려면 category 추가 Migration과 seed가 필요하다.
- [ ] **현재 영업·가격 재확인 범위**: 방송사 페이지에 폐업·이전 안내가 없다는 것과 방문 전 확인 문구만 있으며, 50곳 전부의 현재 영업·전화·예약·가격을 재확인하지 않았다. 가격은 방송 당시 금액 12건만 표시한다.
- [ ] **TV Osaka 타임스탬프 없음**: TV Osaka 회차 페이지는 영상 타임스탬프를 제공하지 않아 31곳+8곳 중 원본 영상이 있는 프로그램(오사사·성시경·백종원)에만 타임스탬프가 있다.
- [ ] **사진·로고 권한**: 방송 로고·영상 캡처·출연자 사진은 이용 권한을 확인하지 않아 카드가 텍스트 중심이다. 라이선스 확인 전 추가하지 않는다.
- [ ] **Street Food Fighter·여행 예능 제외**: SFF는 도쿄·후쿠오카만 확인되고 오사카·교토·나라 편이 없으며, 《배틀트립》·《짠내투어》·《원나잇 푸드트립》은 공식 페이지가 가게 이름을 확정해 주지 않아 데이터에서 제외했다. 블로그 기반으로 채우지 않는다.
- [ ] **Google 실제 쿼터 소진 미검증**: E2E는 localStorage 차단으로 모사했고, 운영 서버의 실제 429·키 소진 상태는 재현하지 않았다.

## 2026-12-02 — 읽기 전용 공유와 최신 쇼핑 운영 반영

- 로그인 없이 다른 기기에서 볼 수 있는 여행 공유는 **보기 전용**이라는 사용자 선호를 확인했다. 현재 게스트 데이터는 기기에만 있고 공유 스냅샷 저장·읽기 및 접근 통제는 구현되지 않았다. 개인 여행 공개 범위·링크 폐기·만료·익명 쓰기 남용 대책과 DB/RLS 검증을 거쳐야 한다.
- 신규 쇼핑 66개는 운영 DB에 반영되어 총 769개·번호 불일치 0건을 확인했다. 앱과 사진의 배포 후 실제 조회 검증은 필요하다.

- 2026-12-05 첨부 간사이 사진(Google 지도 사용자 사진 546·타베로그 543)을 사용자 결정(개인 저장용, 가능)으로 원격 URL 표시 중. 링크 만료·호스트 차단 시 사진이 사라지며, 공개 배포로 바꾸면 원 서비스 약관을 다시 확인해야 한다. 근거: src/kansaiPhotos.json, wiki/features/place-detail-and-gallery.md

- [2026-12-05] `tests/e2e/kansai-gourmet.spec.ts` 가 design-fixture 화면에서 `추가 맛집` 탭을 찾지 못해 실패(변경 전 커밋에서도 재현). 원인 미확인.
- [2026-12-05] `tests/e2e/award-filters.spec.ts` 가 변경 전 커밋에서도 실패. 원인 미확인.
- [2026-12-06] `tests/e2e/japan-shopping.spec.ts:77` (비로그인 여행 새로고침 유지) 가 변경 전에도 실패. 원인 미확인.
- [2026-12-06] 쇼핑 770~900 추가 SQL(`supabase/manual/japan_shopping_catalog_770_900.sql`) 운영 DB 미적용.
- [2026-12-06] `public/tamnik/*.jpg`(탐닉 맛집 매장 사진 137장) 출처 미확인. Google Places 사진이면 서버 저장·재배포가 Google Maps Platform 약관에 걸릴 수 있음. 출처 확인 전까지 주의, 문제 시 `kansaiNow.json` tamnik `photo` 를 YouTube 썸네일로 되돌리면 됨.
- [2026-12-06] `tests/e2e/design-rich.spec.ts` 100·282·381행(rich fixture·convini 시각 기준·"믿고 가는 맛집" 링크)이 변경 전 커밋에서도 실패. 원인 미확인.
- (2026-12-06) 간사이 맛집 탭을 패키지 분류로 바꾸면서 오사카 미쉐린 빕 구르망·스타 필터(검증 DB `awardFacets`)가 화면에서 빠졌다. 필요하면 `GourmetTabs` 의 선정 탭에 검증 DB 필터를 다시 붙인다. `tests/e2e/award-filters.spec.ts` 는 실제 로그인이 필요해 이전부터 실패 상태이며 갱신하지 않았다.
- (2026-12-06) Google 지도가 모바일·데스크톱 모두 "죄송합니다. 문제가 발생했습니다."로 안 뜸. 콘솔: `Maps Demo Key limit reached: Your daily quota for Maps JavaScript 2D has been met`(Demo Key 일일 할당량 소진, 태평양 자정 = 한국 17:00 초기화). 원인 후보: 같은 날 E2E를 여러 번 돌렸고 E2E가 `maps.googleapis.com` 을 막지 않아 실제 키로 지도를 로드한다(미확정, 호출 수 미집계). 앱은 이 오류를 감지하지 못해 `map is-ready` + "표시할 장소가 아직 없어요" 안내를 Google 오류 화면 위에 띄운다 → 실패 UI(재시도·외부 지도·일정 계속)가 안 나옴. 감지 수정은 승인 후 반영 완료([오프라인·장애 UX](concepts/offline-and-failure-ux.md)). 남은 것: 다른 E2E 는 여전히 실제 키로 지도를 로드함. 근본 해결은 Google Cloud 에서 Demo Key 프로젝트 업그레이드(사용자 작업).

## 2026-12-06 — 첨부 패키지-3 반영

- [ ] **공개 저장소에 첨부 사진 1,151장 포함**: 맛집(타베로그)·명소(Google 지도 사용자)·탐닉(YouTube 썸네일)·트렌드 사진을 `public/` 에 넣었다. 패키지 문서는 "개인 열람용, 공개 배포 시 교체" 라고 적고, GitHub 저장소는 PUBLIC 이다. 사용자 결정(2026-12-05 "개인 저장용", 타베로그 사진 저장·재배포 권한 보유 발언)에 따랐지만 Google·YouTube 사진 권한은 미확인이다.
- [x] **운영 DB 미적용** (2026-12-07 적용, 915개): `supabase/manual/japan_shopping_catalog_901_915.sql` 은 로컬 롤백 검증만 했다. 운영 반영 전까지 901~915 는 보이지 않는다.
- [ ] **감사 문서 P1/P2 미반영(승인 필요)**: 내비 2단계 축소·CTA 용어 통일·여행 단위 보관함·통합 카드·필터 압축은 DESIGN.md 상 전체 디자인 변경이라 사용자 승인 전 구현하지 않았다. 유니클로/GU 재고 46건(2026-12-06 스냅샷)은 빨리 낡는 데이터라 기능으로 넣지 않았다.
- [ ] **명소 570 중 24곳 데이터 미반영**: 사진은 `public/kansai/spots` 에 있지만 명소 목록 데이터(DB `kansai_spot_candidates`)는 이번에 바꾸지 않았다.
- [ ] **Google 장소 표시 이름을 일정 별칭으로 영구 저장**: Google Maps Platform 약관은 Place ID 외 콘텐츠 영구 저장을 허용하지 않는다. 사용자 결정(2026-12-07 "비영리 개인사용이라 그냥 저장")으로 `itinerary_items.alias`·`stays.alias`에 저장한다. 공개·상용 전환 시 재검토 필요.
- [x] **운영 discovery_places 교토·나라 적재 대기** (2026-12-07 `prod_sync_20261207.sql` 로 해결): `supabase/manual/discovery_places_*.sql` 5개를 운영 SQL 편집기에서 실행해야 교토·나라 '맛집 찾기'가 나온다. 미쉐린 출처 행 포함(공개 저장소) — 사용자 결정 "비영리 개인사용"(2026-12-07). 로컬·운영 적재 경로가 수동이라 다시 어긋날 수 있다.
- [x] **운영 discovery_places 스키마 불일치** (2026-12-07 converge 본문 적용으로 해결): 운영에 `address`·`opening_hours`·`phone` 열이 없다(2026-12-07 SQL 실행 오류로 확인). 로컬 마이그레이션 일부가 운영에 적용되지 않았을 수 있다. 빠진 마이그레이션은 미확인.

- [ ] (2026-12-07) `*.sql`이 저장소에서 빠짐(사용자 결정). 다른 PC에서 클론하면 `supabase/migrations`가 없어 로컬 DB 스키마를 만들 수 없다. 마이그레이션은 이 PC 로컬과 운영 DB에만 있다. 문서(README·위키)의 SQL 경로 안내는 "로컬 전용"으로 읽는다.

- [ ] (2026-12-07) 대체 지도(OSM) 모드 모바일에서 'Google 지도 대신 OpenStreetMap' 안내가 마커 위 미리보기 카드를 가린다(안내 닫기로 해소). 보관함 지도(`Vault.tsx`)·여행 탐색(`Explore.tsx`)은 아직 예전 상세 패널을 쓴다.
- [ ] (2026-12-07) E2E `flow.spec.ts`(보관함에 저장 버튼·장소 탐색 버튼)와 `design-rich.spec.ts`(믿고 가는 맛집 링크·발견 API 폴백 문구·rich-convini 스크린샷) 8건이 기존 코드에서도 실패한다. 원인 미확인.

- [x] (2026-12-08) 동선 최적화 모달 390px에서 선택된 모드 카드 설명(`.opt-mode.on small`, `src/styles.css:1081-1083`)이 axe color-contrast 위반 1건. 동선 애니메이션 작업 중 발견 → 같은 날 본문색으로 수정.
