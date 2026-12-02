/**
 * @file placePractical.ts — 공식 출처로 확인한 장소 실용 정보
 *
 * 역할: OSM·Google 에 없는 영업시간·휴무·예약·결제·혼밥·메뉴·입장료·접근 정보를
 *       공식 홈페이지에서 확인한 값만 정적으로 보강한다.
 * 원칙: 확인하지 못한 필드는 아예 만들지 않는다. 값이 없으면 화면에서도 렌더하지 않는다.
 *       Google API 를 호출하지 않고, 확인일(checkedAt)과 출처를 함께 남긴다.
 * Java 대응: enum/상수 테이블 + key lookup. DB 마이그레이션 없이 코드에 둔 큐레이션 데이터다.
 */

import { DISCOVERY_PLACE_IDS } from './discoveryPlaceIds.ts'

export type PracticalKind = 'food' | 'shop' | 'sight'

export type PracticalSource = {
  label: string
  url: string
}

export type PlacePractical = {
  kind: PracticalKind
  /** 공식 안내의 영업·관람 시간 (여러 시간대면 줄바꿈 없이 한 문장으로) */
  hours?: string
  /** 정기 휴무·휴관일. 공식 안내에 없으면 넣지 않는다. */
  closed?: string
  /** 확인된 가격대 (음식점 예산, 입장권 가격 등) */
  price?: string
  /** 대표 메뉴. 가격을 확인한 메뉴만 가격을 붙인다. */
  menu?: readonly string[]
  /** 공식 메뉴·상품 안내 링크 */
  menuUrl?: string
  reservation?: string
  payment?: string
  solo?: string
  storeType?: string
  products?: string
  admission?: string
  station?: string
  access?: string
  /** 대표 공식 페이지 */
  officialUrl: string
  sourceLabel: string
  /** 공식 페이지에 없는 항목을 교차 확인한 출처 (예: 타베로그, 게이한) */
  extraSources?: readonly PracticalSource[]
  /** 공식 페이지 확인일 (YYYY-MM-DD) */
  checkedAt: string
}

/**
 * key 는 curation.ts 의 SPOTS key 와 같다. PlaceInfo.id 는 `pinlog-<key>` 이므로
 * 두 형태를 모두 조회한다. 공식 URL 로도 찾아 OSM/Google ID 가 달라도 연결한다.
 */
export const PLACE_PRACTICAL: Readonly<Record<string, PlacePractical>> = {
  'osaka:551': {
    kind: 'food',
    hours: '매장 10:00~21:30 · 레스토랑 11:00~21:30',
    closed: '매월 1·3번째 화요일 (12월 31일 휴무, 공휴일·행사로 변동)',
    menu: ['부타만(돼지고기 찐빵)', '해산물 야키소바'],
    menuUrl: 'https://www.551horai.co.jp/wp/wp-content/uploads/2026/08/%E6%9C%AC%E5%BA%97202609.pdf',
    reservation: '단체·연회는 전화 문의',
    payment: '신용카드 사용 가능',
    station: 'Osaka Metro 난바역 11번 출구',
    access: '도보 약 1분',
    officialUrl: 'https://www.551horai.co.jp/shop/list/13',
    sourceLabel: '551 붓타만 공식 매장 안내',
    checkedAt: '2026-12-01',
  },
  'osaka:ichiran-annex': {
    kind: 'food',
    hours: '아지슈추 카운터 24시간 · 테이블석 8:00~23:00',
    closed: '연중무휴',
    price: '라멘 1,180엔~',
    menu: ['천연 돈코쓰 라멘 1,180엔', '가에다마(추가 면) 210엔'],
    menuUrl: 'https://ichiran.com/shop/kinki/dotonbori-south/',
    reservation: '예약 불가',
    payment: '신용카드·전자머니·QR 결제',
    solo: '1인용 아지슈추 카운터 30석',
    station: 'Osaka Metro 난바역 14번 출구',
    access: '도보 약 3분',
    officialUrl: 'https://ichiran.com/shop/kinki/dotonbori-south/',
    sourceLabel: '이치란 공식 매장 안내',
    extraSources: [{ label: '타베로그', url: 'https://tabelog.com/osaka/A2701/A270202/27052917/' }],
    checkedAt: '2026-12-01',
  },
  'osaka:daruma': {
    kind: 'food',
    hours: '평일 11:00~22:30 · 주말·공휴일 10:30~22:30 (L.O. 마감 30분 전)',
    closed: '연중무휴',
    price: '1,500~2,500엔',
    menu: ['쿠시카츠', '도테야키'],
    menuUrl: 'https://www.kushikatu-daruma.com/shop/31/',
    reservation: '예약 불가',
    payment: '현금만',
    station: 'Osaka Metro 동물원앞역',
    access: '도보 약 5분',
    officialUrl: 'https://www.kushikatu-daruma.com/shop/31/',
    sourceLabel: '쿠시카츠 다루마 공식 매장 안내',
    extraSources: [{ label: '타베로그', url: 'https://tabelog.com/osaka/A2701/A270202/27001293/' }],
    checkedAt: '2026-12-01',
  },
  'osaka:kukuru': {
    kind: 'food',
    hours: '평일 테이크아웃 10:30~21:30 · 이트인 11:00~20:30 / 주말·공휴일 테이크아웃 10:00~21:45 · 이트인 10:30~20:30',
    menu: ['오오타코 타코야키', '아카시야키', '다코부샤부(예약)', '다코카마메시'],
    menuUrl: 'https://dotonbori-kukuru.com/dotonbori-honten',
    reservation: '다코부샤부는 5일 전까지, 좌석은 전날까지 전화·타베로그 예약',
    station: 'Osaka Metro 난바역',
    access: '도보 약 3분',
    officialUrl: 'https://dotonbori-kukuru.com/dotonbori-honten',
    sourceLabel: '쿠쿠루 공식 도톤보리 본점 안내',
    extraSources: [{ label: '타베로그', url: 'https://tabelog.com/osaka/A2701/A270202/27001546/' }],
    checkedAt: '2026-12-01',
  },
  'osaka:rikuro': {
    kind: 'food',
    hours: '1F 9:00~20:00 · 2F 카페 11:00~17:30 (L.O. 16:30)',
    menu: ['구운 치즈케이크', '애플파이', '푸딩'],
    menuUrl: 'https://www.rikuro.co.jp/shoplist/134.html',
    reservation: '예약 불가',
    payment: '신용카드 사용 가능',
    station: 'Osaka Metro 난바역',
    access: '난바역 하차, 에비스바시 상점가 안',
    officialUrl: 'https://www.rikuro.co.jp/shoplist/134.html',
    sourceLabel: '리쿠로 공식 난바 본점 안내',
    checkedAt: '2026-12-01',
  },
  'osaka:castle': {
    kind: 'sight',
    hours: '9:00~18:00 (입장은 17:30까지)',
    closed: '12월 28일~1월 1일',
    admission: '성인 1,200엔 · 대학·고교생 600엔 · 중학생 이하 무료',
    reservation: '입장 예약 불필요 · 웹 티켓 사전 구매 가능',
    payment: '현금·신용카드·전자머니·QR 결제',
    station: 'Osaka Metro 다니마치 4초메역·텐마바시역, JR 오사카조코엔역',
    access: '각 역에서 도보 15~20분',
    officialUrl: 'https://www.osakacastle.net/guide/',
    sourceLabel: '오사카성 공식 관람 안내',
    checkedAt: '2026-12-01',
  },
  'osaka:kuromon': {
    kind: 'shop',
    storeType: '시장·상점가',
    products: '해산물·과일·식료품·길거리 음식 · 약 150개 점포',
    hours: '점포마다 다름 (대개 오전~저녁)',
    closed: '점포마다 다름',
    admission: '입장 무료',
    reservation: '예약 불필요',
    station: 'Osaka Metro 일본바시역 10번 출구',
    access: '도보 약 5분',
    officialUrl: 'https://kuromon.com/access/',
    sourceLabel: '구로몬 시장 공식 안내',
    checkedAt: '2026-12-01',
  },
  'kyoto:kiyomizu': {
    kind: 'sight',
    hours: '6:00 개문 · 폐문 18:00 (7~8월 18:30, 야간 특별 참배 기간 21:30)',
    admission: '일반 500엔 · 초·중학생 200엔',
    station: '게이한 기요미즈고조역',
    access: '도보 약 25분 · 교토역에서 시내버스 206·100계통 고조자카 하차 도보 10분',
    officialUrl: 'https://www.kiyomizudera.or.jp/access.php',
    sourceLabel: '기요미즈데라 공식 참배·교통 안내',
    extraSources: [{ label: '게이한 관광 안내', url: 'https://www.keihan.co.jp/visiting/spot/detail/055.html' }],
    checkedAt: '2026-12-01',
  },
  'nara:todaiji': {
    kind: 'sight',
    hours: '대불전 4~10월 7:30~17:30 · 11~3월 8:00~17:00 (법화당·계단원 8:30~16:00)',
    closed: '특별 행사·긴급 상황 외 연중무휴',
    admission: '대불전 성인 800엔 · 초등학생 400엔 (각 당·박물관 별도)',
    reservation: '예약 불필요 (단체 포함)',
    payment: '현금만',
    station: '긴테쓰 나라역',
    access: '도보 약 20분 · 시내순환버스 도다이지대불전 앞 하차 도보 5분',
    officialUrl: 'https://www.todaiji.or.jp/information/haikan',
    sourceLabel: '도다이지 공식 참배 안내',
    checkedAt: '2026-12-01',
  },
}

/**
 * 큐레이션 key → Google Place ID 역조회. 여행 홈에서 카드를 열면 PlaceInfo.id 가
 * `pinlog-` 가 아닌 Google ID 이므로, 같은 장소의 공식 정보를 ID 로도 찾는다.
 */
const PRACTICAL_BY_PLACE_ID: ReadonlyMap<string, PlacePractical> = new Map(
  Object.entries(DISCOVERY_PLACE_IDS).flatMap(([key, id]) => {
    const practical = PLACE_PRACTICAL[key]
    return id && practical ? [[id, practical] as const] : []
  }),
)

/** URL 비교용: 프로토콜·www·끝 슬래시·쿼리·해시 차이를 없앤다. */
function normalizeUrl(url: string): string {
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '')
}

/**
 * 장소에 연결된 실용 정보를 찾는다.
 * 1) PlaceInfo.id 직접 일치  2) Google Place ID 역조회  3) `pinlog-` 제거한 큐레이션 key
 * 4) 공식 URL 일치 (Google/OSM ID 가 달라도 같은 공식 페이지면 연결)
 */
export function practicalForPlace(
  place: { id: string; sourceUrl?: string },
): PlacePractical | undefined {
  const direct = PLACE_PRACTICAL[place.id]
  if (direct) return direct

  const byPlaceId = PRACTICAL_BY_PLACE_ID.get(place.id)
  if (byPlaceId) return byPlaceId

  if (place.id.startsWith('pinlog-')) {
    const byKey = PLACE_PRACTICAL[place.id.slice('pinlog-'.length)]
    if (byKey) return byKey
  }

  if (!place.sourceUrl) return undefined
  const target = normalizeUrl(place.sourceUrl)
  return Object.values(PLACE_PRACTICAL).find(p =>
    [p.officialUrl, ...(p.extraSources ?? []).map(s => s.url)].some(u => normalizeUrl(u) === target),
  )
}

/**
 * ‘영업 중/영업 종료’ 배지를 보여도 되는지.
 * 영업시간을 확인하지 못했는데 Google 의 openNow 만으로 배지를 띄우면
 * 휴무일·임시 휴업을 잘못 안내할 수 있으므로, hours 가 있을 때만 허용한다.
 */
export function canShowOpenStatus(hours: string | undefined, openNow: boolean | undefined): boolean {
  return openNow !== undefined && !!hours?.trim()
}

/**
 * 공식 실용 정보의 예약 문구를 카드 배지용 짧은 라벨로 요약한다.
 * 확인되지 않은 문구에서는 빈 값을 반환해 가짜 예약 배지를 만들지 않는다.
 */
export function reservationBadgeOf(reservation?: string): '예약불가' | '완전예약제' | '예약가능' | '예약불필요' | undefined {
  if (!reservation) return undefined
  if (/완전\s*예약/.test(reservation)) return '완전예약제'
  if (/예약\s*불가/.test(reservation)) return '예약불가'
  if (/예약\s*불필요/.test(reservation)) return '예약불필요'
  if (/예약\s*가능|전화.*예약|타베로그\s*예약|사전\s*구매/.test(reservation)) return '예약가능'
  return undefined
}

/** 카드 3줄 요약에 쓸 대표 메뉴·가격 1개를 고른다. */
export function menuPriceOf(practical?: PlacePractical, evidencePrice?: string): string | undefined {
  if (evidencePrice?.trim()) return evidencePrice.trim()
  if (practical?.price?.trim()) return practical.price.trim()
  if (practical?.admission?.trim()) return practical.admission.trim()
  return practical?.menu?.[0]
}

/** 카드 3줄 요약에 쓸 영업·휴무 안내를 간결히 만든다. */
export function hoursSummaryOf(practical?: PlacePractical, openNow?: boolean): { status?: string; detail?: string } {
  if (!practical) return {}
  const status = canShowOpenStatus(practical.hours, openNow)
    ? (openNow ? '영업 중' : '영업 종료')
    : undefined
  const firstHours = practical.hours?.split('/')[0]?.split('·')[0]?.trim()
  const closed = practical.closed ? `휴무 ${practical.closed.split('(')[0].trim()}` : undefined
  const detail = [firstHours, closed].filter(Boolean).join(' · ') || undefined
  return { ...(status ? { status } : {}), ...(detail ? { detail } : {}) }
}
