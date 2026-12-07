/**
 * @file events.ts — 오사카·교토·나라 기간 한정 행사·축제·전시 정적 데이터와 여행 날짜 판정
 *
 * 역할: 여행 날짜와 겹치는 행사를 먼저 고르고, 끝난 행사는 추천에서 빼며,
 *       올해 일정이 발표되지 않은 반복 행사는 '확정'으로 올리지 않는다.
 * 원칙: 행사명·기간·장소·입장료·운영시간·예약 여부는 공식 발표에서 확인한 값만 적고 확인일을 둔다.
 *       확인하지 못한 값은 '확인 필요'로 표시하며 추측해 채우지 않는다.
 *       Google·외부 API 호출 없이 정적 데이터와 날짜 비교만 한다.
 * Java 대응: 화면에 뿌리는 행사 DTO 목록 + 날짜 비교 static 유틸 메서드.
 * 학습 문법: 리터럴 유니온, readonly 배열, Date.UTC 기반 일(day) 번호 비교, 구조 분해.
 */

import type { Source, Spot } from './curation.ts'

export type EventCategory = 'blossom' | 'autumn' | 'illumination' | 'christmas' | 'festival' | 'night' | 'exhibition' | 'popup' | 'seasonal'

/** 공식 발표 상태. tba(일정 미정)는 절대 '확정'으로 올리지 않는다. */
export type EventStatus = 'confirmed' | 'tba' | 'cancelled' | 'changed'

export type EventReservation = 'required' | 'recommended' | 'none' | 'unknown'

export type KansaiEvent = {
  id: string
  city: 'osaka' | 'kyoto' | 'nara'
  name: string
  nameJa?: string
  category: EventCategory
  /** 이 일정이 발표된 연도. 여행 연도와 다르면 '그해 일정 미발표'로 다룬다. */
  year: number
  /** YYYY-MM-DD. 일정 미정이면 없다. */
  start?: string
  end?: string
  /** 화면에 보여줄 기간 문장(공식 표기 그대로) */
  periodText: string
  venue: string
  /** 기존 장소 카탈로그(SPOTS) key. 있으면 좌표·지역을 그곳에서 가져온다. */
  spotKey?: string
  lat: number
  lng: number
  admission: string
  hours: string
  reservation: EventReservation
  status: EventStatus
  /** 상태가 confirmed가 아닐 때 이유 */
  statusNote?: string
  /** 매년 반복 행사 여부(다음 해 일정 판정에 쓴다) */
  annual?: boolean
  official: Source
  checkedAt: string
  note?: string
}

export const EVENT_CHECKED_AT = '2026-12-01'

export const EVENT_CATEGORY_LABEL: Record<EventCategory, string> = {
  blossom: '벚꽃',
  autumn: '단풍',
  illumination: '일루미네이션',
  christmas: '크리스마스 마켓',
  festival: '전통 축제',
  night: '야간 특별 개방',
  exhibition: '기간 한정 전시',
  popup: '팝업스토어',
  seasonal: '계절 명소',
}

export const EVENT_RESERVATION_LABEL: Record<EventReservation, string> = {
  required: '예약 필요',
  recommended: '예약 권장',
  none: '예약 불필요',
  unknown: '예약 확인 필요',
}

const checked = EVENT_CHECKED_AT

export const KANSAI_EVENTS: KansaiEvent[] = [
  // ── 오사카 ──
  {
    id: 'osaka:castle-sakura-night',
    city: 'osaka',
    name: '오사카성 니시노마루 정원 관영 야간 개원',
    nameJa: '大阪城 西の丸庭園 観桜ナイター',
    category: 'blossom',
    year: 2026,
    start: '2026-03-20',
    end: '2026-04-12',
    periodText: '2026-03-20 ~ 04-12',
    venue: '오사카성 니시노마루 정원',
    spotKey: 'osaka:castle',
    lat: 34.6873,
    lng: 135.5259,
    admission: '350엔 (중학생 이하·오사카시 거주 65세 이상 무료)',
    hours: '9:00~21:00 · 라이트업 18:00~21:00',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '오사카성 공원 공식', url: 'https://osakacastlepark.jp/' },
    checkedAt: checked,
    note: '벚꽃 개화 상황에 따라 야간 개원 기간이 달라질 수 있어요. 2027년 일정은 아직 발표되지 않았어요.',
  },
  {
    id: 'osaka:midosuji-illumination',
    city: 'osaka',
    name: '미도스지 일루미네이션 2026',
    nameJa: '御堂筋イルミネーション2026',
    category: 'illumination',
    year: 2026,
    start: '2026-11-03',
    end: '2026-12-31',
    periodText: '2026-11-03 ~ 12-31',
    venue: '미도스지 (한신 앞 교차로~난바 서구치)',
    lat: 34.6755,
    lng: 135.5010,
    admission: '무료',
    hours: '17:00~25:00',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '오사카 빛의 향연 공식', url: 'https://hikari-kyoen.com/core/midosuji' },
    checkedAt: checked,
    note: '보행 공간이 넓지 않아 사진을 찍을 때 차도로 나가지 않도록 주의하세요.',
  },
  {
    id: 'osaka:hikari-renaissance',
    city: 'osaka',
    name: 'OSAKA 빛의 르네상스 2026',
    nameJa: 'OSAKA光のルネサンス2026',
    category: 'illumination',
    year: 2026,
    start: '2026-12-11',
    end: '2026-12-25',
    periodText: '2026-12-11 ~ 12-25',
    venue: '오사카시청 주변 ~ 나카노시마 공원',
    lat: 34.6935,
    lng: 135.5045,
    admission: '무료 (빛의 마르셰 음식·음료 별도)',
    hours: '17:00~25:00 · 중앙공회당 프로젝션 17:30~21:30',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '오사카 빛의 향연 공식', url: 'https://hikari-kyoen.com/core/renaissance' },
    checkedAt: checked,
    note: '중앙공회당 프로젝션은 12분마다 약 10분간 상영되고 21:20에 마지막 상영이에요. 시청 앞 파사드와 나카노시마 거리는 11-03~12-31에도 켜져요.',
  },
  {
    id: 'osaka:tenshiba-christmas',
    city: 'osaka',
    name: '크리스마스 마켓 in 오사카 텐시바 2026',
    nameJa: 'クリスマスマーケットin大阪 てんしば 2026',
    category: 'christmas',
    year: 2026,
    start: '2026-11-20',
    end: '2026-12-25',
    periodText: '2026-11-20 ~ 12-25',
    venue: '덴노지 공원 텐시바 · 텐시바 i:na',
    lat: 34.6466,
    lng: 135.5136,
    admission: '입장 무료 (음식·음료·체험 별도)',
    hours: '11:00~21:00 · 12-19~ 21:30 · 첫날 16:00~',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '크리스마스 마켓 in 오사카 공식', url: 'https://osaka-christmasmarket.com/' },
    checkedAt: checked,
    note: '워크숍·마그컵은 사전 예약이 따로 있어요. 크리스마스 직전 주말은 매우 붐벼요.',
  },
  {
    id: 'osaka:tenjin-matsuri',
    city: 'osaka',
    name: '오사카 텐진마츠리 2026',
    nameJa: '天神祭 2026',
    category: 'festival',
    year: 2026,
    start: '2026-07-24',
    end: '2026-07-25',
    periodText: '2026-07-24 ~ 07-25',
    venue: '오사카 텐만구 · 오카와 주변',
    lat: 34.6963,
    lng: 135.5122,
    admission: '무료 (유료 관람석 별도)',
    hours: '7/24 요이미야 · 7/25 본제 · 불꽃 19:30경',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '오사카 텐만구 공식', url: 'https://osakatemmangu.or.jp/saijireki/tjm/' },
    checkedAt: checked,
    note: '당일 주변 도로가 통제되고 신사에 주차장이 없어요. 유료 관람석은 별도 판매예요.',
  },
  {
    id: 'osaka:cafune-holiday-popup',
    city: 'osaka',
    name: 'Cafuné 오사카 홀리데이 팝업',
    nameJa: 'Cafuné Osaka Holiday Pop Up',
    category: 'popup',
    year: 2026,
    start: '2026-12-10',
    end: '2027-01-24',
    periodText: '2026-12-10 ~ 2027-01-24',
    venue: '루쿠아 오사카 3F',
    lat: 34.7046,
    lng: 135.4955,
    admission: '입장 무료',
    hours: '10:30~20:30 (루쿠아 오사카 운영 시간)',
    reservation: 'none',
    status: 'confirmed',
    official: { label: 'Cafuné 공식 보도자료', url: 'https://prtimes.jp/main/html/rd/p/000000047.000149641.html' },
    checkedAt: checked,
    note: '재고는 매일 달라져요. 한정 노벨티는 소진되면 끝나요.',
  },

  // ── 교토 ──
  {
    id: 'kyoto:gion-matsuri',
    city: 'kyoto',
    name: '기온마츠리 2026',
    nameJa: '祇園祭 2026',
    category: 'festival',
    year: 2026,
    start: '2026-07-01',
    end: '2026-07-31',
    periodText: '2026-07-01 ~ 07-31',
    venue: '야사카 신사 · 시내 각 산보코초',
    lat: 35.0036,
    lng: 135.7785,
    admission: '무료 (유료 관람석 별도)',
    hours: '전야제 7/14~16 · 7/21~23 · 산보코 순행 7/17·7/24 09:00~',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '기온마츠리 산보코 연합회', url: 'https://www.gionmatsuri.or.jp/schedule' },
    checkedAt: checked,
    note: '2026년 순행은 7/17 전야제와 7/24 후야제로 나뉘어요. 2027년 일정은 2026-12-01 기준 공식 일정에 없어요.',
  },
  {
    id: 'kyoto:gozan-okuribi',
    city: 'kyoto',
    name: '고잔 오쿠리비 (오산 송화) 2026',
    nameJa: '京都五山送り火 2026',
    category: 'festival',
    year: 2026,
    start: '2026-08-16',
    end: '2026-08-16',
    periodText: '2026-08-16',
    venue: '교토 시내 각 산 (가모가와 강변 등 관람지)',
    lat: 35.0110,
    lng: 135.7720,
    admission: '무료',
    hours: '20:00 점화 (각 산 약 30분)',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '교토시 관광 공식 (京都観光Navi)', url: 'https://ja.kyoto.travel/event/major/okuribi' },
    checkedAt: checked,
    note: '점화 당일 각 산 등산은 금지예요. 강변은 어두워 발밑을 확인하세요.',
  },
  {
    id: 'kyoto:kiyomizudera-autumn-night',
    city: 'kyoto',
    name: '기요미즈데라 가을 야간 특별참배 2026',
    nameJa: '清水寺 秋の夜間特別拝観 2026',
    category: 'night',
    year: 2026,
    start: '2026-11-21',
    end: '2026-11-30',
    periodText: '2026-11-21 ~ 11-30',
    venue: '기요미즈데라',
    lat: 34.9949,
    lng: 135.7850,
    admission: '500엔',
    hours: '17:30~21:00 (접수 종료)',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '기요미즈데라 공식', url: 'https://www.kiyomizudera.or.jp/event/yakan.php' },
    checkedAt: checked,
    note: '봄·여름·가을 연 3회 야간 참배를 해요. 2027년 봄 일정은 아직 발표되지 않았어요.',
  },
  {
    id: 'kyoto:kodaiji-autumn-night',
    city: 'kyoto',
    name: '고다이지 가을 야간 특별참배 2026',
    nameJa: '高台寺 秋の夜間特別拝観 2026',
    category: 'night',
    year: 2026,
    start: '2026-10-23',
    end: '2026-12-13',
    periodText: '2026-10-23 ~ 12-13',
    venue: '고다이지',
    lat: 35.0002,
    lng: 135.7806,
    admission: '800엔 (중고생 400엔)',
    hours: '17:00~22:00 (접수 21:30)',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '고다이지 공식', url: 'https://www.kodaiji.com/saiji.html' },
    checkedAt: checked,
    note: '한 번 나가면 같은 표로 다시 들어갈 수 없어요. 엔토쿠인과 공통 참배권은 1,200엔이에요.',
  },
  {
    id: 'kyoto:christmas-market-aeon',
    city: 'kyoto',
    name: '교토 크리스마스 마켓 2026 (이온몰 KYOTO)',
    nameJa: 'KYOTO CHRISTMAS MARKET 2026',
    category: 'christmas',
    year: 2026,
    start: '2026-12-05',
    end: '2026-12-27',
    periodText: '2026-12-05 ~ 12-27',
    venue: '이온몰 KYOTO Sakura관 1F Niwa·Kaede 광장',
    lat: 34.9814,
    lng: 135.7583,
    admission: '입장료 안내 없음 (음식·음료 별도)',
    hours: '평일 15:00~21:00 · 주말·공휴일 12:00~21:00',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '주최 보도자료 (교토상공회의소)', url: 'https://www.kyo.or.jp/kyoto/pdf/z07_20261015_asalink_kaiinpress.pdf' },
    checkedAt: checked,
    note: '교토역에서 도보 약 5분이에요. 입장료는 공식 안내에 적혀 있지 않아 음식·음료만 유료로 봤어요.',
  },
  {
    id: 'kyoto:chiikawa-popup',
    city: 'kyoto',
    name: '치이카와 팝업스토어 교토역',
    nameJa: 'ちいかわ POP UP STORE エキマルア・ラ・モードJR京都駅西口店',
    category: 'popup',
    year: 2026,
    start: '2026-11-26',
    end: '2026-12-10',
    periodText: '2026-11-26 ~ 12-10',
    venue: 'JR 교토역 2F 서쪽 개찰구 밖',
    lat: 34.9858,
    lng: 135.7588,
    admission: '입장 무료',
    hours: '10:00~21:00 (마지막 날 18:00)',
    reservation: 'unknown',
    status: 'confirmed',
    official: { label: '치이카와 공식 특설 사이트', url: 'https://chiikawa-info.jp/p26/pus_ekky/' },
    checkedAt: checked,
    note: '혼잡 시 입장을 제한할 수 있어요. 상품 재고는 현장에서 확인해야 해요.',
  },

  // ── 나라 ──
  {
    id: 'nara:toukae',
    city: 'nara',
    name: '나라 등화회 2026',
    nameJa: 'なら燈花会 2026',
    category: 'illumination',
    year: 2026,
    start: '2026-08-05',
    end: '2026-08-14',
    periodText: '2026-08-05 ~ 08-14',
    venue: '나라 공원 일대 (고후쿠지·가스가타이샤 주변)',
    lat: 34.6850,
    lng: 135.8430,
    admission: '무료',
    hours: '19:00~21:30',
    reservation: 'none',
    status: 'confirmed',
    annual: true,
    official: { label: '나라 등화회 공식', url: 'https://www.toukae.jp/' },
    checkedAt: checked,
    note: '날씨에 따라 일부 내용이 바뀌거나 중단될 수 있어요. 2027년 일정은 아직 발표되지 않았어요.',
  },
  {
    id: 'nara:shosoin-exhibition',
    city: 'nara',
    name: '제78회 쇼소인전',
    nameJa: '第78回 正倉院展',
    category: 'exhibition',
    year: 2026,
    start: '2026-10-24',
    end: '2026-11-09',
    periodText: '2026-10-24 ~ 11-09',
    venue: '나라 국립박물관 동·서신관',
    lat: 34.6836,
    lng: 135.8386,
    admission: '일반 2,000엔 · 고대생 1,500엔 · 초중생 500엔',
    hours: '8:00~18:00 · 금·토·일·공휴일 20:00까지 (입관은 폐관 60분 전)',
    reservation: 'required',
    status: 'confirmed',
    annual: true,
    official: { label: '쇼소인전 공식', url: 'https://shosoin-ten.jp/info/' },
    checkedAt: checked,
    note: '일시지정권 예약제예요. 2026년은 10-24~11-09에 열렸고 2027년 일정은 아직 발표되지 않았어요.',
  },
  {
    id: 'kyoto:gion-matsuri-2027',
    city: 'kyoto',
    name: '기온마츠리 2027',
    nameJa: '祇園祭 2027',
    category: 'festival',
    year: 2027,
    periodText: '2027년 7월 (날짜 미발표)',
    venue: '야사카 신사 · 시내 각 산보코초',
    lat: 35.0036,
    lng: 135.7785,
    admission: '미정',
    hours: '미정',
    reservation: 'unknown',
    status: 'tba',
    statusNote: '2026-12-01 기준 공식 일정에 2027년 날짜가 아직 없어요. 확정된 일정으로 보지 마세요.',
    annual: true,
    official: { label: '기온마츠리 산보코 연합회', url: 'https://www.gionmatsuri.or.jp/schedule' },
    checkedAt: checked,
  },
]

/** YYYY-MM-DD → UTC 자정 기준 일(day) 번호. 시간대·서머타임 영향 없이 날짜만 비교한다. */
function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number)
  return Date.UTC(y, m - 1, d) / 86_400_000
}

export type EventPhase = 'ongoing' | 'upcoming' | 'ended' | 'tba' | 'cancelled'

/** 오늘 기준 행사 상태. 일정 미정·취소는 날짜 계산보다 먼저 판정한다. */
export function eventPhase(event: KansaiEvent, today: string): EventPhase {
  if (event.status === 'tba' || !event.start || !event.end) return 'tba'
  if (event.status === 'cancelled') return 'cancelled'
  const now = dayNumber(today)
  if (now > dayNumber(event.end)) return 'ended'
  if (now >= dayNumber(event.start)) return 'ongoing'
  return 'upcoming'
}

/** 여행 기간과 하루라도 겹치는지. 시작일·종료일 모두 포함한다. */
export function overlapsTrip(event: KansaiEvent, tripStart: string, tripEnd: string): boolean {
  if (!event.start || !event.end) return false
  return dayNumber(event.end) >= dayNumber(tripStart) && dayNumber(event.start) <= dayNumber(tripEnd)
}

export type EventSelection = {
  /** 여행 기간과 겹치고 아직 끝나지 않은 확정 행사 (우선 표시) */
  matched: KansaiEvent[]
  /** 이번 여행 기간에는 없지만 아직 열리는 확정 행사 */
  other: KansaiEvent[]
  /** 일정 미정·취소·그해 일정 미발표 (확정으로 표시하지 않음) */
  pending: KansaiEvent[]
}

/**
 * 여행 날짜 기준으로 행사를 고른다.
 * - 끝난 행사(end < today)는 어느 목록에도 넣지 않는다.
 * - annual 행사의 발표 연도가 여행 연도보다 이르면 '그해 일정 미발표'로 pending에 둔다.
 * - 취소는 여행 기간과 겹칠 때만 pending에 남겨 이유를 보여준다.
 */
export function selectEvents(events: readonly KansaiEvent[], tripStart: string, tripEnd: string, today: string): EventSelection {
  const tripYear = Number(tripStart.slice(0, 4))
  const matched: KansaiEvent[] = []
  const other: KansaiEvent[] = []
  const pending: KansaiEvent[] = []
  for (const event of events) {
    const phase = eventPhase(event, today)
    if (phase === 'tba') { pending.push(event); continue }
    if (phase === 'cancelled') {
      if (overlapsTrip(event, tripStart, tripEnd)) pending.push(event)
      continue
    }
    // 여행 연도보다 이전에 발표된 일정은 그해 확정 일정이 아니다.
    // 매년 반복하는 행사만 '일정 미발표'로 남기고, 일회성 팝업·전시는 다음 해 여행에서 숨긴다.
    if (tripYear > event.year) {
      if (event.annual) pending.push(event)
      continue
    }
    if (phase === 'ended') continue
    if (overlapsTrip(event, tripStart, tripEnd)) matched.push(event)
    else other.push(event)
  }
  const byStart = (a: KansaiEvent, b: KansaiEvent) => (a.start ?? '9999').localeCompare(b.start ?? '9999')
  matched.sort(byStart)
  other.sort(byStart)
  pending.sort(byStart)
  return { matched, other, pending }
}

/** 일정에 넣어도 되는 행사인지: 확정 일정이고, 여행 시작일 이후에 아직 끝나지 않아야 한다. */
export function canAddToTrip(event: KansaiEvent, tripStart: string): boolean {
  return event.status === 'confirmed' && !!event.start && !!event.end && dayNumber(event.end) >= dayNumber(tripStart)
}

/** 여행 기간 안에서 이 행사를 넣기 좋은 일차(0부터). 겹치는 첫날을 쓴다. */
export function eventDayIndex(event: KansaiEvent, tripStart: string, tripEnd: string, totalDays: number): number {
  if (!event.start || !event.end) return 0
  const first = Math.max(dayNumber(event.start), dayNumber(tripStart))
  const last = Math.min(dayNumber(event.end), dayNumber(tripEnd))
  const index = first - dayNumber(tripStart)
  if (last < first || index < 0 || index >= totalDays) return 0
  return index
}

/** 다음 해 여행인데 그해 일정이 없을 때 보여줄 문장. */
export function yearNotice(event: KansaiEvent, tripYear: number): string {
  if (event.status === 'tba') return event.statusNote ?? '개최 일정이 아직 발표되지 않았어요.'
  if (event.annual && tripYear > event.year) return `${event.year}년 일정만 발표됐어요. ${tripYear}년 날짜는 아직 없어요.`
  return ''
}

/** 행사는 카탈로그 장소가 아니어도 좌표를 알고 있어 Google 호출 없이 지도·일정에 연결한다. */
export const eventSpot = (event: KansaiEvent): Spot => ({
  key: `event:${event.id}`, city: event.city, kind: 'sight', ko: event.name, ja: event.nameJa ?? event.name,
  area: event.venue, tag: EVENT_CATEGORY_LABEL[event.category], intro: `${event.periodText} · ${event.venue}`,
  lat: event.lat, lng: event.lng, source: event.official,
})
