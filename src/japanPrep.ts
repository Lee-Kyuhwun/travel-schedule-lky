/**
 * @file japanPrep.ts — 일본 여행 준비 가이드(필수/선택 준비물·계절 옷차림·공식 출처) 정적 데이터
 *
 * 역할: 준비물 시트의 '일본 여행 준비 가이드'가 쓰는 항목·출처·확인일과, 이미 담은 항목을
 *       다시 추가하지 않기 위한 중복 판정 순수 함수를 제공한다.
 * 원칙: 입국 요건처럼 바뀔 수 있는 정보는 공식 출처와 확인일을 함께 두고, 확인한 값만 적는다.
 *       사용자의 체크리스트(텍스트·완료 상태)를 읽기만 하고 덮어쓰지 않는다.
 * 의존성: 없음(React·DB·API 호출 없음). 화면 렌더는 Sheet.tsx 의 PrepGuide 가 맡는다.
 * Java 대응: 화면에 뿌리는 설정 데이터(DTO 목록)와, 목록 비교만 하는 정적 유틸 메서드.
 * 학습 문법: readonly 배열 매개변수, 구조 분해, 정규식 치환, Array.prototype.some/includes.
 */

export type PrepSource = { label: string; url: string }

export type PrepItem = {
  /** 체크리스트에 실제로 들어갈 문장 */
  text: string
  /** 필수(꼭 챙길 것) / 선택(개인 취향·상황에 따라) */
  essential: boolean
  /** 왜 필요한지, 무엇을 확인해야 하는지 한두 문장 */
  detail?: string
  /** 이미 담은 항목인지 판정할 키워드(정규화 후 부분 일치) */
  match: string[]
  /** 값·제도가 바뀔 수 있는 안내의 공식 출처 */
  source?: PrepSource
}

export type PrepGroup = {
  id: string
  title: string
  items: PrepItem[]
  source?: PrepSource
}

export type PrepSeason = {
  id: 'spring' | 'summer' | 'autumn' | 'winter'
  label: string
  months: string
  items: string[]
  note: string
}

/** 입국·세관·통신처럼 바뀔 수 있는 안내를 공식 페이지에서 확인한 날. */
export const PREP_CHECKED_AT = '2026-12-01'

export const PREP_INTRO =
  '필수는 빠지면 여행이 막히는 항목, 선택은 취향과 상황에 따라 더하면 좋은 항목이에요. 이미 담은 준비물은 건드리지 않고, 없는 항목만 골라 추가할 수 있어요.'

const MOFA_VISA: PrepSource = { label: '일본 외무성 비자 면제', url: 'https://www.mofa.go.jp/j_info/visit/visa/short/novisa.html' }
const JNTO_VISA: PrepSource = { label: 'JNTO 입국·비자 안내', url: 'https://faq.japan-travel.jnto.go.jp/ko/plan/visa-info' }
const VJW: PrepSource = { label: 'Visit Japan Web (디지털청)', url: 'https://services.digital.go.jp/ko/visit-japan-web/' }
const CUSTOMS: PrepSource = { label: '일본 세관 휴대품 안내', url: 'https://www.customs.go.jp/zeikan/pamphlet/guide_k.pdf' }
const ICOCA: PrepSource = { label: 'JR 서일본 ICOCA', url: 'https://www.westjr.co.jp/global/en/howto/icoca/' }
const SAFETY: PrepSource = { label: '외교부 영사콜센터', url: 'https://www.0404.go.kr/' }
const JNTO_SAFETY: PrepSource = { label: 'JNTO 안전 정보', url: 'https://www.jnto.go.jp/safety-tips/kor/index.html' }

export const PREP_GROUPS: PrepGroup[] = [
  {
    id: 'passport',
    title: '여권·입국 준비',
    source: JNTO_VISA,
    items: [
      {
        text: '여권 (유효기간 확인)',
        essential: true,
        match: ['여권'],
        detail: '일본 입국에는 유효한 여권이 필요해요. 경유지가 있으면 그 나라 입국 기준도 함께 확인하세요.',
        source: JNTO_VISA,
      },
      {
        text: '여권 사본·사진 따로 보관',
        essential: false,
        match: ['사본', '여권복사'],
        detail: '분실·도난 때 재발급과 신고에 도움이 돼요. 종이 사본은 숙소와 다른 가방에 나눠 두세요.',
      },
      {
        text: '비자 필요 여부 확인',
        essential: true,
        match: ['비자'],
        detail: '한국 여권은 관광 목적 90일 이내 단기체류가 비자 면제예요. 취업·유학처럼 목적이 다르면 비자가 필요해요.',
        source: MOFA_VISA,
      },
      {
        text: '세관 면세 범위 확인',
        essential: false,
        match: ['세관', '면세범위'],
        detail: '성인 1인당 주류 3병(760ml), 담배 200개비, 향수 2온스, 기타 물품 해외 시가 합계 20만 엔까지 면세예요. 1개가 20만 엔을 넘으면 그 물품은 전액 과세돼요.',
        source: CUSTOMS,
      },
    ],
  },
  {
    id: 'booking',
    title: '항공권·숙소 예약 확인',
    items: [
      {
        text: '항공권 e-티켓',
        essential: true,
        match: ['항공권', 'e-티켓', '이티켓'],
        detail: '탑승구·좌석·수하물 규정을 출발 전에 확인하고, 오프라인에서도 열 수 있게 저장하세요.',
      },
      {
        text: '항공사 수하물·좌석 규정 확인',
        essential: false,
        match: ['수하물'],
        detail: '위탁 수하물 무게·개수와 기내 반입 크기는 항공사마다 달라요.',
      },
      {
        text: '숙소 예약 확인서',
        essential: true,
        match: ['숙소', '호텔', '예약확인'],
        detail: '예약자 이름·숙박 일수·조식·취소 규정을 확인하세요. 입국 심사에서 숙소를 물을 수 있어요.',
      },
      {
        text: '숙소 주소·전화 저장',
        essential: false,
        match: ['숙소주소', '숙소전화'],
        detail: '일본어 주소를 캡처해 두면 택시·길찾기에서 바로 보여 줄 수 있어요.',
      },
    ],
  },
  {
    id: 'vjw',
    title: 'Visit Japan Web',
    source: VJW,
    items: [
      {
        text: 'Visit Japan Web 등록',
        essential: false,
        match: ['visitjapan', '비짓재팬', 'vjw'],
        detail: '입국 심사·세관 신고 정보를 미리 등록해 2차원 코드로 제시하는 서비스예요. 의무는 아니지만 등록하면 수속이 빨라져요. 항공권·여권·이메일이 필요하고, 코드 제시는 스마트폰·태블릿으로 해요.',
        source: VJW,
      },
      {
        text: '입국·세관 2차원 코드 열어 두기',
        essential: false,
        match: ['2차원', 'qr'],
        detail: '입국 심사와 세관 신고 코드가 하나로 합쳐져 있어요. 비행기에서 내리기 전에 화면을 열어 두세요.',
        source: VJW,
      },
      {
        text: '면세 구매용 코드 준비',
        essential: false,
        match: ['면세qr', '면세쇼핑', '면세구매'],
        detail: '여권 얼굴 사진과 상륙 허가 정보를 등록해야 면세 코드가 만들어져요. 면세 코드를 받는 점포인지 미리 확인하세요.',
        source: VJW,
      },
    ],
  },
  {
    id: 'network',
    title: 'eSIM·유심·로밍',
    items: [
      {
        text: 'eSIM·유심·로밍 중 하나 준비',
        essential: true,
        match: ['esim', '유심', '로밍', 'sim'],
        detail: '출발 전에 설치·개통을 끝내면 공항에서 바로 지도와 번역을 쓸 수 있어요. eSIM은 기기 지원 여부와 SIM 잠금 해제를 먼저 확인하세요.',
      },
      {
        text: '로밍 요금·속도 비교',
        essential: false,
        match: ['로밍요금', '로밍속도'],
        detail: '통신사 로밍은 개통이 간단하지만 요금이 높을 수 있어요. 데이터 사용량과 테더링 가능 여부를 비교하세요.',
      },
      {
        text: '공용 와이파이 대비 오프라인 저장',
        essential: false,
        match: ['와이파이'],
        detail: '공항·숙소·편의점 와이파이는 편하지만 결제·인증 화면은 모바일 데이터가 필요할 수 있어요.',
      },
    ],
  },
  {
    id: 'money',
    title: '해외 결제 카드·현금',
    items: [
      {
        text: '해외 결제 카드',
        essential: true,
        match: ['해외결제', '신용카드', '체크카드'],
        detail: '비자·마스터카드 같은 국제 브랜드 카드를 2장 이상 나눠 가져가면 한 장이 막혀도 대체할 수 있어요.',
      },
      {
        text: '엔화 현금',
        essential: true,
        match: ['현금', '엔화', '환전'],
        detail: '소액 결제·시장·작은 가게는 아직 현금이 편해요. 금액은 여행 스타일에 맞춰 정하고, 큰돈은 나눠 보관하세요.',
      },
      {
        text: '카드 해외 이용 수수료·한도 확인',
        essential: false,
        match: ['수수료', '한도'],
        detail: '해외 이용 수수료와 일일 한도, 원화 결제(DCC) 선택 시 불리한 점을 미리 확인하세요.',
      },
      {
        text: '동전 지갑',
        essential: false,
        match: ['동전'],
        detail: '100·500엔 동전이 늘어나요. 교통 IC카드에 충전하면 동전을 줄일 수 있어요.',
      },
    ],
  },
  {
    id: 'ic',
    title: '교통 IC카드',
    source: ICOCA,
    items: [
      {
        text: '교통 IC카드 (ICOCA·Suica 등)',
        essential: true,
        match: ['icoca', '스이카', 'suica', '교통ic', 'ic카드'],
        detail: 'JR·지하철·버스·편의점에서 쓸 수 있어요. ICOCA는 발행 보증금 500엔에 충전해서 쓰고, 신칸센·특급은 별도 특급권이 필요해요.',
        source: ICOCA,
      },
      {
        text: '스마트폰 IC카드 준비',
        essential: false,
        match: ['모바일suica', '모바일ic', '스마트폰ic'],
        detail: '아이폰·일부 안드로이드에서 발급할 수 있어요. 등록한 카드에 따라 충전이 안 될 수 있으니 역 발매기에서 현금 충전도 가능한지 확인하세요.',
      },
      {
        text: '공항→숙소 교통편 확인',
        essential: true,
        match: ['공항교통', '공항이동', '교통편', '리무진'],
        detail: '라피트·하루카·리무진버스 중 도착 시간과 짐 양에 맞는 편을 고르고, 막차 시간을 확인하세요. 자세한 노선은 가이드 탭의 공항 이동 안내에 있어요.',
      },
    ],
  },
  {
    id: 'power',
    title: '충전기·여행용 어댑터',
    items: [
      {
        text: '충전기·케이블',
        essential: true,
        match: ['충전기', '케이블'],
        detail: '휴대전화·보조배터리·카메라 충전기를 한 파우치에 모으면 숙소에서 잃어버릴 일이 줄어요.',
      },
      {
        text: '여행용 변환 플러그',
        essential: true,
        match: ['어댑터', '변환플러그', '플러그'],
        detail: '일본은 100V·A형(납작 2핀)이에요. 한국의 220V 둥근 플러그는 모양이 달라 변환 플러그가 필요해요. 충전기가 100~240V 겸용인지 표기를 확인하세요.',
      },
      {
        text: '보조배터리',
        essential: false,
        match: ['보조배터리', '배터리'],
        detail: '리튬이온 배터리는 위탁 수하물에 넣지 말고 기내에 들고 타야 해요. 용량 표시와 항공사 기준을 확인하세요.',
      },
      {
        text: '멀티탭',
        essential: false,
        match: ['멀티탭'],
        detail: '숙소 콘센트가 적을 때 휴대전화·카메라·보조배터리를 한 번에 충전할 수 있어요.',
      },
    ],
  },
  {
    id: 'clothing',
    title: '계절별 의류·준비물',
    items: [
      {
        text: '계절에 맞는 옷',
        essential: true,
        match: ['옷', '의류'],
        detail: '아래 계절별 옷차림을 보고 여행 날짜에 맞는 것만 고르세요. 실내 냉난방이 강해 얇은 겉옷이 유용해요.',
      },
      {
        text: '편한 신발',
        essential: true,
        match: ['신발', '운동화'],
        detail: '역 계단·사찰 계단·돌길이 많아 하루 1만 보 이상 걷기 쉬워요.',
      },
      {
        text: '접이식 우산·우비',
        essential: false,
        match: ['우산', '우비'],
        detail: '장마·태풍철에는 갑자기 비가 와요. 편의점 우산이 비싸지 않지만 첫날부터 젖지 않게 하나 챙기면 좋아요.',
      },
      {
        text: '상비약',
        essential: true,
        match: ['상비약', '의약품'],
        detail: '해열진통제·소화제·밴드·연고를 소량 챙기세요. 처방약은 영문 처방전과 함께 두면 세관에서 설명하기 쉬워요.',
      },
    ],
  },
  {
    id: 'safety',
    title: '여행자보험·비상 연락처',
    source: JNTO_SAFETY,
    items: [
      {
        text: '여행자보험',
        essential: false,
        match: ['보험'],
        detail: '입국 요건은 아니에요. 해외 의료비·휴대품 손해·항공 지연 특약을 비교하고, 가입 증서와 보험사 연락처를 휴대전화에 저장하세요.',
        source: JNTO_SAFETY,
      },
      {
        text: '비상 연락처 저장',
        essential: true,
        match: ['비상', '연락처'],
        detail: '일본 경찰 110, 화재·구급 119, 대한민국 영사콜센터 +82-2-3210-0404예요. 가족 연락처도 함께 저장하세요.',
        source: SAFETY,
      },
      {
        text: '처방약·영문 처방전',
        essential: false,
        match: ['처방'],
        detail: '정기 복용약은 원래 용기와 처방전을 함께 가져가세요. 일부 성분은 반입 제한이 있어 사전 확인이 필요해요.',
      },
      {
        text: '여권 분실 대비 신고처 확인',
        essential: false,
        match: ['분실'],
        detail: '분실하면 가까운 경찰서에서 분실 신고를 하고 주일 한국 대사관·영사관에 연락하세요.',
        source: SAFETY,
      },
    ],
  },
  {
    id: 'plan',
    title: '지도·여행 일정 사전 확인',
    items: [
      {
        text: '지도·일정 오프라인 저장',
        essential: true,
        match: ['지도', '오프라인'],
        detail: '지하철 안이나 산속에서는 데이터가 끊길 수 있어요. 숙소·첫날 일정·귀국편을 오프라인에서 열 수 있게 저장하세요.',
      },
      {
        text: '예약 확인 메일 한곳에 모으기',
        essential: false,
        match: ['예약메일', '예약확인메일', '메일'],
        detail: '항공·숙소·패스·공연 예약 메일을 한 폴더에 모으면 입국 심사와 체크인에서 바로 찾을 수 있어요.',
      },
      {
        text: '첫날 도착 시간·동선 확인',
        essential: false,
        match: ['첫날', '동선'],
        detail: '입국 수속·짐 찾기·시내 이동 시간을 더해 첫날 일정을 느슨하게 잡으세요. 가이드 탭의 공항 이동 안내와 함께 보면 좋아요.',
      },
    ],
  },
]

export const PREP_SEASONS: PrepSeason[] = [
  {
    id: 'spring',
    label: '봄',
    months: '3~5월',
    items: ['얇은 겉옷', '꽃가루 알레르기약', '접이식 우산'],
    note: '낮과 밤 기온 차가 커요. 벚꽃 시기에는 사람이 많아 이동 시간을 넉넉히 잡으세요.',
  },
  {
    id: 'summer',
    label: '여름',
    months: '6~8월',
    items: ['통풍 잘 되는 옷', '자외선 차단제', '휴대용 선풍기', '우비'],
    note: '장마와 태풍이 겹칠 수 있어요. 실내 냉방이 강해 얇은 겉옷도 챙기면 좋아요.',
  },
  {
    id: 'autumn',
    label: '가을',
    months: '9~11월',
    items: ['얇은 겉옷', '긴팔 옷', '접이식 우산'],
    note: '아침저녁으로 쌀쌀해져요. 태풍 잔여 영향이 남는 9월에는 일정을 유동적으로 잡으세요.',
  },
  {
    id: 'winter',
    label: '겨울',
    months: '12~2월',
    items: ['패딩·코트', '목도리·장갑', '보온 내의', '핫팩'],
    note: '건조하고 바람이 차요. 실내는 따뜻해 벗고 입기 쉬운 겹겹이 옷이 편해요.',
  },
]

/** 비교용 정규화: 소문자로 만들고 공백·괄호·문장부호를 지운다. */
function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s()[\]{}·.,/\\'"~!?+\-_:;]/g, '')
}

/** 이미 체크리스트에 있는 항목인지 키워드로 판정한다. */
export function hasPrepItem(list: readonly { text: string }[], item: PrepItem): boolean {
  const texts = list.map(entry => normalize(entry.text))
  return item.match.some(keyword => {
    const key = normalize(keyword)
    return key.length > 0 && texts.some(text => text.includes(key))
  })
}

/** 아직 담지 않은 항목만 돌려준다(사용자가 쓴 항목·완료 상태는 건드리지 않는다). */
export function missingPrepItems(list: readonly { text: string }[], items: readonly PrepItem[]): PrepItem[] {
  return items.filter(item => !hasPrepItem(list, item))
}

/** 계절별 옷차림 중 아직 없는 문장만 돌려준다. */
export function missingSeasonItems(list: readonly { text: string }[], season: PrepSeason): string[] {
  const texts = list.map(entry => normalize(entry.text))
  return season.items.filter(item => {
    const key = normalize(item)
    return !texts.some(text => text.includes(key))
  })
}

/** 필수 항목 기준 진행 수(선택 항목은 분모에서 뺀다). */
export function prepProgress(list: readonly { text: string }[]): { done: number; total: number; missing: number } {
  const essential = PREP_GROUPS.flatMap(group => group.items).filter(item => item.essential)
  const done = essential.filter(item => hasPrepItem(list, item)).length
  return { done, total: essential.length, missing: essential.length - done }
}
