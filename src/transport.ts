/**
 * @file transport.ts — 오사카·교토·나라 공항 이동·대중교통·교통패스 정적 데이터
 *
 * 원칙: 가격·운행 정보는 공식 사이트에서 확인한 값만 적고, 확인일을 함께 둔다.
 *       판매가 끝난 상품은 현재 상품 목록에 넣지 않고 별도 안내로만 쓴다.
 *       Google API 나 실시간 경로 엔진 없이 링크와 정적 문장만으로 동작한다.
 * Java 대응: 화면에 뿌리는 설정 데이터(DTO 목록). 렌더링 로직은 TripHome.tsx 에 둔다.
 */

export type TransportSource = { label: string; url: string }

export type AirportRoute = {
  id: string
  name: string
  time: string
  fare: string
  arrive: string
  transfer: string
  best: string
  watch: string
  source: TransportSource
}

export type AirportGroup = {
  id: string
  label: string
  summary: string
  routes: AirportRoute[]
  note?: string
}

export type TransitMode = {
  id: string
  name: string
  detail: string
  sources: TransportSource[]
}

export type KansaiPass = {
  id: string
  name: string
  tag: string
  price: string
  validity: string
  coverage: string
  exclusions: string
  purchase: string
  fit: string
  source: TransportSource
  note?: string
}

/** 가격·운행 정보를 공식 페이지에서 확인한 날. */
export const TRANSPORT_CHECKED_AT = '2026-12-01'

export const TRANSPORT_INTRO =
  '간사이공항에서 오사카·교토·나라로 가는 방법과 시내 교통, 실제 판매 중인 패스를 한곳에 모았어요. 표시한 운임은 성인 편도 기준이며, 좌석 종류·구매 시점·환율에 따라 달라질 수 있어요.'

const KATE = { label: 'KATE 공항 리무진', url: 'https://www.kate.co.jp/timetable/index' }
const JR_FARE = { label: 'JR 서일본 길찾기·운임', url: 'https://www.jr-odekake.net/' }
const HARUKA = { label: 'JR 서일본 하루카 운임', url: 'https://www.westjr.co.jp/global/en/pdf/press_20261030.pdf' }
const NANKAI = { label: '난카이 라피트·디지털 티켓', url: 'https://www.nankai.co.jp/traffic/digital/rapit.html' }

export const AIRPORT_GROUPS: AirportGroup[] = [
  {
    id: 'namba',
    label: '난바',
    summary: '라피트 34~39분 · 공항급행 43~45분 · 버스 48~50분',
    routes: [
      {
        id: 'rapit',
        name: '난카이 특급 라피트 α·β',
        time: '34~39분',
        fare: '1,670엔 (특급권 포함) · 디지털 1,410엔',
        arrive: '난바역',
        transfer: '없음',
        best: '가장 빠르고 좌석을 지정할 수 있어 공항 도착 첫날에 편해요.',
        watch: '특급권이 필요하고, 디지털 티켓은 스마트폰과 카드 결제가 필요해요.',
        source: NANKAI,
      },
      {
        id: 'nankai-express',
        name: '난카이 공항급행',
        time: '약 43~45분',
        fare: '970엔',
        arrive: '난바역',
        transfer: '없음',
        best: '가장 저렴하고 배차가 잦아 시간을 크게 아끼지 않아도 될 때 좋아요.',
        watch: '좌석 지정이 없고 짐을 둘 공간이 라피트보다 좁아요.',
        source: NANKAI,
      },
      {
        id: 'bus-namba',
        name: '공항 리무진 버스',
        time: '48~50분',
        fare: '1,400엔',
        arrive: '난바 OCAT',
        transfer: '없음',
        best: '캐리어가 크거나 많아 환승 없이 앉아서 가고 싶을 때 좋아요.',
        watch: '도로 정체를 받고, 공항발 막차가 21시대라 심야 도착에는 맞지 않아요.',
        source: { label: 'KATE 난바(OCAT) 노선', url: 'https://www.kate.co.jp/en/timetable/detail/oc' },
      },
    ],
  },
  {
    id: 'umeda',
    label: '우메다',
    summary: 'JR 간쿠쾌속 65~70분 · 버스 약 60분',
    routes: [
      {
        id: 'kansai-rapid-umeda',
        name: 'JR 간쿠쾌속',
        time: '65~70분',
        fare: '1,210엔',
        arrive: '오사카역',
        transfer: '없음',
        best: '우메다까지 환승 없이 가는 가장 저렴한 철도 옵션이에요.',
        watch: '정류장이 많고, 오사카역에서 호텔까지 지하를 걸어야 할 수 있어요.',
        source: JR_FARE,
      },
      {
        id: 'bus-umeda',
        name: '공항 리무진 버스',
        time: '약 60분',
        fare: '1,800엔',
        arrive: '오사카역 앞',
        transfer: '없음',
        best: '짐이 많을 때 오사카역 앞까지 한 번에 가요.',
        watch: '정체 시 70분 이상 걸릴 수 있고, 좌석이 먼저 차면 다음 차를 기다려야 해요.',
        source: KATE,
      },
    ],
    note: '하루카는 오사카역에 서지 않아요. 하루카를 타려면 신오사카에서 미도스지선으로 갈아타야 해요(약 5분, 240엔).',
  },
  {
    id: 'tennoji',
    label: '덴노지',
    summary: '하루카 35~40분 · JR 간쿠쾌속 약 50분',
    routes: [
      {
        id: 'haruka-tennoji',
        name: 'JR 하루카',
        time: '35~40분',
        fare: '1,600엔 (외국인 단기체류 편도 할인)',
        arrive: '덴노지역',
        transfer: '없음',
        best: '덴노지·아베노 하루카스 쪽 숙소라면 가장 빠른 철도예요.',
        watch: '할인권은 외국 여권·단기체류 조건이고, 일반 운임은 더 비싸요.',
        source: HARUKA,
      },
      {
        id: 'kansai-rapid-tennoji',
        name: 'JR 간쿠쾌속',
        time: '약 50분',
        fare: '1,060엔',
        arrive: '덴노지역',
        transfer: '없음',
        best: '하루카보다 10분 남짓 느리지만 운임이 저렴해요.',
        watch: '출퇴근 시간에는 붐빌 수 있어요.',
        source: JR_FARE,
      },
    ],
  },
  {
    id: 'kyoto',
    label: '교토',
    summary: '하루카 75~80분 · 버스 85~90분',
    routes: [
      {
        id: 'haruka-kyoto',
        name: 'JR 하루카',
        time: '75~80분',
        fare: '2,700엔 (외국인 단기체류 편도 할인)',
        arrive: '교토역',
        transfer: '없음',
        best: '공항에서 교토역까지 갈아타지 않는 유일한 철도 직통이에요.',
        watch: '할인권은 사전 구매·여권 조건이 있고, 일반 운임은 더 비싸요.',
        source: HARUKA,
      },
      {
        id: 'bus-kyoto',
        name: '공항 리무진 버스',
        time: '85~90분',
        fare: '2,800엔',
        arrive: '교토역 하치조구치',
        transfer: '없음',
        best: '큰 짐을 버스 아래에 맡기고 앉아서 갈 수 있어요.',
        watch: '공항 방면은 예약이 필요하고, 정체 시 2시간 가까이 걸릴 수 있어요.',
        source: KATE,
      },
    ],
  },
  {
    id: 'nara',
    label: '나라',
    summary: '버스 약 1시간 43분 · JR 95~110분',
    routes: [
      {
        id: 'bus-nara',
        name: '공항 리무진 버스',
        time: '약 1시간 43분',
        fare: '2,400엔',
        arrive: 'JR 나라역·긴테쓰 나라역(일부 편)',
        transfer: '없음',
        best: '짐을 들고 나라까지 한 번에 갈 때 가장 편해요.',
        watch: '대서전을 경유하고 편수가 적어 시간표 확인이 꼭 필요해요.',
        source: { label: 'KATE 나라 노선', url: 'https://www.kate.co.jp/timetable/detail/NR' },
      },
      {
        id: 'jr-nara',
        name: 'JR 간쿠쾌속 → 덴노지 → 야마토지선',
        time: '95~110분',
        fare: '약 1,570엔',
        arrive: 'JR 나라역',
        transfer: '덴노지에서 1회',
        best: '버스 시간이 맞지 않을 때 대안이고, JR 패스가 있으면 유리해요.',
        watch: '덴노지에서 야마토지선으로 갈아타야 하고 배차 간격이 있어요.',
        source: JR_FARE,
      },
      {
        id: 'nankai-kintetsu-nara',
        name: '난카이 → 난바 → 긴테쓰',
        time: '100~110분',
        fare: '약 1,650엔',
        arrive: '긴테쓰 나라역',
        transfer: '난바에서 1회 + 도보 5~8분',
        best: '긴테쓰 나라역이 나라공원과 가까워 도보 동선이 짧아요.',
        watch: '난바에서 회사가 바뀌어 한 번 더 걸어야 하고, 짐이 많으면 불편해요.',
        source: { label: '긴키 일본 철도', url: 'https://www.kintetsu.co.jp/' },
      },
    ],
  },
]

export const TRANSIT_MODES: TransitMode[] = [
  {
    id: 'icoca',
    name: 'ICOCA·교통 IC카드',
    detail:
      'JR·난카이·긴테쓰·한큐·게이한·오사카 메트로·교토 지하철/버스·나라 교통에서 탑승할 수 있어요. 발행 보증금 500엔에 충전해서 쓰고, 신칸센·특급은 별도 특급권이 필요해요.',
    sources: [{ label: 'JR 서일본 ICOCA', url: 'https://www.westjr.co.jp/global/en/howto/icoca/' }],
  },
  {
    id: 'osaka-metro',
    name: '오사카 메트로',
    detail:
      '미도스지선이 우메다·난바·덴노지를 한 줄로 이어요. 운임은 1구 190엔부터 5구 390엔까지이고, 1일권은 엔조이에코카드 평일 820엔·주말 620엔이에요.',
    sources: [{ label: 'Osaka Metro 엔조이에코카드', url: 'https://subway.osakametro.co.jp/guide/page/enjoy-eco.php' }],
  },
  {
    id: 'jr-west',
    name: 'JR 서일본',
    detail:
      '간쿠쾌속·하루카, 교토선 신쾌속, 야마토지선을 써요. 오사카~교토는 약 30분, 오사카~나라는 약 45분이에요. ICOCA 로 탑승하고, 하루카는 특급권이 필요해요.',
    sources: [{ label: 'JR 서일본 길찾기·운임', url: 'https://www.jr-odekake.net/' }],
  },
  {
    id: 'nankai',
    name: '난카이 전철',
    detail:
      '난바~간사이공항 구간을 맡아요. 라피트 34~39분, 공항급행 43~45분이고, 고야산 방면으로도 이어져요. ICOCA 사용 가능.',
    sources: [{ label: '난카이 전철', url: 'https://www.nankai.co.jp/' }],
  },
  {
    id: 'kintetsu',
    name: '긴테쓰',
    detail:
      '오사카 난바~긴테쓰 나라 약 40분, 교토~긴테쓰 나라 약 35분이에요. 긴테쓰 나라역에서 나라공원까지 도보 5~10분이라 나라 당일치기에 편해요. 특급은 별도 요금.',
    sources: [{ label: '긴키 일본 철도', url: 'https://www.kintetsu.co.jp/' }],
  },
  {
    id: 'hankyu-keihan',
    name: '한큐·게이한',
    detail:
      '한큐는 우메다~교토 가와라마치 약 45분, 게이한은 요도야바시~기온시조 약 50분이에요. 후시미 이나리 대사는 게이한 후시미이나리역에서 바로 이어져요.',
    sources: [
      { label: '한큐 전철', url: 'https://www.hankyu.co.jp/' },
      { label: '게이한 전철', url: 'https://www.keihan.co.jp/' },
    ],
  },
  {
    id: 'kyoto-bus',
    name: '교토 버스·지하철',
    detail:
      '교토 시내버스는 균일구간 230엔이고, 지하철·버스 1일권은 1,100엔이에요. 교토역에서 기요미즈데라·기온은 버스, 아라시야마는 JR·한큐가 편해요.',
    sources: [
      { label: '교토시 시내버스 운임', url: 'https://www.city.kyoto.lg.jp/kotsu/page/0000240682.html' },
      { label: '교토 지하철·버스 1일권', url: 'https://www.city.kyoto.lg.jp/kotsu/page/0000028378.html' },
    ],
  },
  {
    id: 'nara-bus',
    name: '나라 관광지 이동',
    detail:
      '긴테쓰 나라역에서 나라공원까지 도보 5~10분, JR 나라역에서 도다이지까지 도보 약 20분이에요. 나라공원 주변은 구루토 버스 성인 250엔, 주말·공휴일 10:00~17:00에 20분 간격으로 다녀요.',
    sources: [
      { label: '나라 교통 1-Day Pass', url: 'https://www.narakotsu.co.jp/route/ticket/1day-pass' },
      { label: '나라 교통', url: 'https://www.narakotsu.co.jp/' },
    ],
  },
]

export const KANSAI_PASSES: KansaiPass[] = [
  {
    id: 'westqr-area',
    name: 'WEST QR 간사이 에어리어 패스',
    tag: '공항 포함',
    price: '1일 2,700 · 2일 4,700 · 3일 5,500 · 4일 6,700엔 (어린이 반값)',
    validity: '연속 1~4일 (사용 시작일 04:00~마지막 날 24:00)',
    coverage: 'JR 재래선 보통열차(신쾌속·쾌속 포함)와 하루카 자유석, 하루카 지정석 2회',
    exclusions: '신칸센, 하루카 외 특급, 그린차. 특급 이용 시 별도 특급권.',
    purchase: '해외 여행사·예약 사이트에서 사전 구매 후 WEST QR 등록. 일본 국내와 JR 서일본 온라인에서는 판매하지 않아요.',
    fit: '공항과 교토·신오사카를 하루카로 오가며 2~4일 JR로 이동하는 여행',
    source: { label: 'JR 서일본 WEST QR 간사이 에어리어', url: 'https://www.westjr.co.jp/global/en/ticket/westqr/kansaiarea' },
    note: '종이 간사이 에어리어 패스는 2026-09-30 판매 종료. 기존 구매분은 유효기간 안에서 그대로 쓸 수 있어요.',
  },
  {
    id: 'westqr-mini',
    name: 'WEST QR 간사이 미니 패스',
    tag: '공항 미포함',
    price: '3일 3,000엔 (어린이 1,500엔)',
    validity: '연속 3일',
    coverage: 'JR 재래선 보통열차(신쾌속·쾌속 포함)',
    exclusions: '하루카·특급·신칸센. 공항 이동은 난카이 등 별도 교통수단 필요.',
    purchase: '해외 여행사·예약 사이트에서 사전 구매 후 WEST QR 등록. 외국 여권·단기체류 조건.',
    fit: '하루카 없이 오사카·교토·나라를 JR로 3일 이상 오갈 때',
    source: { label: 'JR 서일본 WEST QR 간사이 미니', url: 'https://www.westjr.co.jp/global/en/ticket/westqr/kansaimini' },
  },
  {
    id: 'osaka-amazing',
    name: '오사카 주유패스 1day·2day',
    tag: '관광지 포함',
    price: '1일 3,500엔 · 2일 5,000엔 (성인만)',
    validity: '사용 시작일 03:00~다음 날 02:59를 하루로 계산. 2일권은 연속 2일.',
    coverage: '오사카 메트로·시내버스와 오사카 시내 한큐·한신·게이한·난카이·긴테쓰 지정 구간, 약 40개 시설',
    exclusions: 'JR, 공항 리무진, 좌석 지정 특급, 오사카 시외 구간. 시설별 1회 입장.',
    purchase: '스루토 QRtto에서 스마트폰으로 구매. 신용카드 결제, 1회 4장까지.',
    fit: '오사카 시내 관광지를 2곳 이상 보고 지하철을 3회 이상 타는 날',
    source: { label: '오사카 주유패스', url: 'https://osaka-amazing-pass.com/' },
    note: '간사이공항판 28시간권은 5,300엔. 난카이 공항→난바 편도 1회가 포함되고 반대 방향은 안 돼요.',
  },
  {
    id: 'enjoy-eco',
    name: '오사카 메트로 엔조이에코카드',
    tag: '시내 전용',
    price: '평일 820엔 · 주말·공휴일 620엔 (어린이 310엔)',
    validity: '사용한 날 하루 (24시간권 아님)',
    coverage: '오사카 메트로 전선(유메시마역 제외)과 오사카 시내버스 대부분',
    exclusions: '유메시마역, IKEA 쓰루하마행 등 일부 버스, 온디맨드 버스, 한큐·긴테쓰 등 직통 사철',
    purchase: '오사카 메트로 역 자동발매기·정기권 발매소·매점. 사용 전에 미리 살 수 있어요.',
    fit: '오사카 시내에서 지하철을 3~4회 이상 타는 날',
    source: { label: 'Osaka Metro 엔조이에코카드', url: 'https://subway.osakametro.co.jp/guide/page/enjoy-eco.php' },
  },
  {
    id: 'kyoto-1day',
    name: '교토 지하철·버스 1일권',
    tag: '시내 전용',
    price: '1,100엔 (어린이 550엔)',
    validity: '사용한 날 하루 (24시간권 아님)',
    coverage: '교토 시영 지하철·시영버스 전선, 교토 버스·게이한 버스·서일본 JR 버스 일부',
    exclusions: 'JR 열차, 한큐·게이한·긴테쓰 등 사철, 공항 리무진, 일부 계절·고속 노선',
    purchase: '시버스·지하철 안내소, 정기권 발매소, 지하철 역 창구, 시버스 차내(수량 한정)',
    fit: '교토 시내 버스를 3회 이상 타고 지하철도 섞어 쓸 때',
    source: { label: '교토시 지하철·버스 1일권', url: 'https://www.city.kyoto.lg.jp/kotsu/page/0000028378.html' },
    note: '성수기 버스 정체가 심하면 지하철과 걸어서 이동하는 편이 빠를 수 있어요.',
  },
  {
    id: 'nara-1day',
    name: '나라공원·니시노쿄 1-Day Pass',
    tag: '시내 전용',
    price: '600엔 (어린이 300엔)',
    validity: '1일',
    coverage: '나라 교통 버스의 나라공원·니시노쿄 구간(구루토 버스 포함)',
    exclusions: '긴테쓰·JR 열차, 오사카·교토에서 오는 버스, 유효 구간 밖 버스',
    purchase: 'JR 나라 안내소, 긴테쓰 나라 안내소, 학원마에·오지·야기 안내소',
    fit: '나라공원과 니시노쿄(야쿠시지·도쇼다이지)를 버스로 3회 이상 오갈 때',
    source: { label: '나라 교통 1-Day Pass', url: 'https://www.narakotsu.co.jp/route/ticket/1day-pass' },
    note: '나라공원만 도보로 둘러본다면 1일권 없이 구루토 버스 250엔이나 도보가 나아요.',
  },
]

/** 판매가 끝난 상품은 현재 목록과 섞지 않고 별도 문단으로만 알린다. */
export const ENDED_PASS_NOTE =
  '종이 JR 간사이 에어리어 패스는 2026-09-30 판매를 끝냈어요. 이미 산 패스는 유효기간 안에서 쓸 수 있고, 새로 사려면 WEST QR 간사이 에어리어 패스를 이용해야 해요.'
