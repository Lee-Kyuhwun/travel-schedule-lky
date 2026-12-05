/**
 * @file tripPhase.ts — 여행 상태(전·중·후) 판정과 목적지 시간대 날짜 계산 (순수 함수)
 *
 * 역할: 여행의 출발일·종료일과 '목적지 시간대의 오늘'로 여행 전/중/후 상태를 계산한다.
 *       화면은 이 결과로 지금 필요한 바로가기를 먼저 보여준다(TripStatusPanel).
 * 의존성: 없음(Intl 내장). DB·API·geolocation 을 호출하지 않는다.
 * 경계 규칙:
 *  - today < start → before(여행 전), daysUntil = start - today
 *  - start <= today <= end → during(여행 중), dayIndex = today - start (0부터). 출발일=0일차, 종료일=마지막 일차.
 *  - today > end → after(여행 후)
 *  - start/end/today 형식이 잘못됐거나 start > end, 또는 날짜 미설정('') → unknown(날짜 미정)
 * Java 대응: enum(Phase) + 순수 static 메서드. 시간대는 java.time.ZoneId 에 해당.
 * 학습 문법: 리터럴 유니온 타입, Record 조회, Intl.DateTimeFormat.formatToParts, 날짜 문자열 비교.
 */

/** 여행 상태. before=여행 전, during=여행 중, after=여행 후, unknown=날짜 미정/잘못됨 */
export type TripPhase = 'before' | 'during' | 'after' | 'unknown'

/** 도시 국가 코드 → IANA 시간대. 카탈로그(cities.ts)의 code 로 목적지 시간대를 정한다. */
const TZ_BY_COUNTRY: Record<string, string> = {
  JP: 'Asia/Tokyo',
  KR: 'Asia/Seoul',
  TH: 'Asia/Bangkok',
  VN: 'Asia/Ho_Chi_Minh',
  TW: 'Asia/Taipei',
  HK: 'Asia/Hong_Kong',
  SG: 'Asia/Singapore',
  FR: 'Europe/Paris',
  ES: 'Europe/Madrid',
}

/** 국가 코드에 맞는 IANA 시간대. 모르면 undefined(=기기 로컬 시간대). */
export function timeZoneOfCountry(code?: string): string | undefined {
  return code ? TZ_BY_COUNTRY[code.toUpperCase()] : undefined
}

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * 특정 IANA 시간대의 오늘 날짜(YYYY-MM-DD).
 * 시간대를 모르거나 브라우저가 지원하지 않으면 기기 로컬 날짜로 대체한다.
 */
export function todayInZone(timeZone: string | undefined, now: Date = new Date()): string {
  if (!timeZone) return isoDate(now)
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(now)
    const get = (type: string) => parts.find(p => p.type === type)?.value ?? ''
    const y = get('year'), m = get('month'), d = get('day')
    if (y && m && d) return `${y}-${m}-${d}`
  } catch {
    // 잘못된 시간대 문자열 등은 로컬로 대체
  }
  return isoDate(now)
}

const isIso = (s: string) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00Z'))
// 날짜 문자열을 UTC 자정 기준 일(day) 번호로 바꾼다. 시간대·서머타임 영향 없이 날짜 차이만 계산한다.
const dayNumber = (s: string) => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5)

export type TripStatus = {
  phase: TripPhase
  /** 판정에 쓴 목적지 기준 오늘 날짜 */
  today: string
  /** 여행 전이면 출발까지 남은 일수(D-0 = 출발일 당일 아님, before 는 today<start 이므로 최소 1) */
  daysUntil: number | null
  /** 여행 중이면 0부터 시작하는 일차 인덱스 */
  dayIndex: number | null
  /** 여행 전체 일수(양 끝 포함). 날짜가 잘못되면 null */
  totalDays: number | null
}

/**
 * 출발일·종료일·오늘로 여행 상태를 계산한다.
 * 세 값 모두 YYYY-MM-DD 이고 start <= end 여야 한다. 아니면 phase='unknown'.
 */
export function tripStatus(start: string, end: string, today: string): TripStatus {
  if (!isIso(start) || !isIso(end) || !isIso(today)) {
    return { phase: 'unknown', today, daysUntil: null, dayIndex: null, totalDays: null }
  }
  const s = dayNumber(start), e = dayNumber(end), t = dayNumber(today)
  if (e < s) return { phase: 'unknown', today, daysUntil: null, dayIndex: null, totalDays: null }
  const totalDays = e - s + 1
  if (t < s) return { phase: 'before', today, daysUntil: s - t, dayIndex: null, totalDays }
  if (t > e) return { phase: 'after', today, daysUntil: null, dayIndex: null, totalDays }
  return { phase: 'during', today, daysUntil: null, dayIndex: t - s, totalDays }
}

/** 메인 홈 배치 결과: 히어로 1개 + 다가오는 여행 + 지난 여행 */
export type HomeTrips<T> = {
  hero: T | undefined
  /** 여행 중 → 출발이 가까운 순 → 날짜 미정 */
  upcoming: T[]
  /** 최근에 끝난 순 */
  past: T[]
}

/**
 * 메인 홈의 히어로와 목록 순서를 정한다 (트리플식: 지금 필요한 여행을 먼저).
 * 히어로 우선순위: 여행 중(남은 일수가 적은 순) > 가장 가까운 예정 > 최근 연 여행 > 첫 여행.
 * Java 대응: Comparator 체인으로 정렬한 뒤 findFirst().orElse(...) 하는 static 메서드.
 */
export function homeTrips<T extends { id: string; end: string }>(
  trips: readonly T[], statusOf: (t: T) => TripStatus, lastTripId?: string,
): HomeTrips<T> {
  const rows = trips.map(t => ({ t, s: statusOf(t) }))
  // 정렬 키: 여행 중(0, 남은 일수) → 예정(1, D-n) → 날짜 미정(2)
  const rank = (s: TripStatus): [number, number] =>
    s.phase === 'during' ? [0, (s.totalDays ?? 0) - (s.dayIndex ?? 0)]
      : s.phase === 'before' ? [1, s.daysUntil ?? 0]
        : [2, 0]
  const upcoming = rows.filter(r => r.s.phase !== 'after')
    .sort((a, b) => { const x = rank(a.s), y = rank(b.s); return x[0] - y[0] || x[1] - y[1] })
  const past = rows.filter(r => r.s.phase === 'after').sort((a, b) => b.t.end.localeCompare(a.t.end))
  const live = upcoming.find(r => r.s.phase === 'during' || r.s.phase === 'before')
  const hero = live?.t ?? trips.find(t => t.id === lastTripId) ?? trips[0]
  return { hero, upcoming: upcoming.map(r => r.t), past: past.map(r => r.t) }
}
