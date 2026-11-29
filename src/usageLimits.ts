/**
 * @file usageLimits.ts — Google API 사용량 제한의 순수 계산
 *
 * 역할: 환경변수 한도 파싱, 70/90/100% 단계 계산, AP별·사용자별·분당·전체 차단 판정,
 *       태평양시 날짜/자정 계산, 검색 요청 병합 키 생성. DOM·Supabase 의존이 없어 node --test 로 검증한다.
 * 의존성: 없음.
 * 데이터 흐름: googleUsage.ts → decide()/usageLevel() → Supabase RPC 또는 로컬 fallback.
 * Java 대응: @ConfigurationProperties 로 읽은 LimitPolicy + 순수 도메인 서비스.
 * 학습 문법: 문자열 리터럴 유니온, 구조 분해, Record, Intl.DateTimeFormat, ?? 연산자.
 */

// Google API 종류. 실제 HTTP 요청 단위로 센다.
export type GoogleApi =
  | 'maps-js'                 // Maps JavaScript API 스크립트 로드(지도 1회)
  | 'places-search-text'      // Places API (New) Text Search
  | 'places-search-nearby'    // Places API (New) Nearby Search (요청 1회당 1)
  | 'places-get-place'        // Places API (New) GetPlace (기본/상세/현지어 각각 1)

// 차단 사유. 429/일일 한도와 분당 한도를 구분해 UI·로그에 쓴다.
export type UsageReason = 'api-daily' | 'api-minute' | 'user-daily' | 'user-minute' | 'global-daily' | 'api-monthly' | 'user-monthly' | 'global-monthly' | 'quota-block'

// 사용량 경고 단계. 70% 도달 시 기록, 90% 도달 시 비필수 기능 제한, 100% 차단.
export type UsageLevel = 0 | 70 | 90 | 100

// 한도 정책. 0 = 앱 자체 제한 없음(Google 쪽 한도는 별도).
export type UsageLimits = {
  apiDaily: number
  apiMinute: number
  userDaily: number
  userMinute: number
  globalDaily: number
  apiMonthly?: number
  userMonthly?: number
  globalMonthly?: number
}

// 판정에 쓰는 현재 카운터. 모두 "이번 요청을 포함한" 값이다.
export type UsageCounts = {
  api: number
  apiMinute: number
  user: number
  minute: number
  global: number
  apiMonthly?: number
  userMonthly?: number
  globalMonthly?: number
}

/** 환경변수 문자열을 0 이상의 정수 한도로 바꾼다. 잘못된 값은 fallback. */
export function parseLimit(raw: string | undefined, fallback = 0): number {
  if (raw == null || raw.trim() === '') return fallback
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}

/** 한도 대비 사용량의 경고 단계. 한도가 0이면 제한 없음으로 보고 0을 돌려준다. */
export function usageLevel(used: number, limit: number): UsageLevel {
  if (limit <= 0) return 0
  if (used >= limit) return 100
  if (used >= limit * 0.9) return 90
  if (used >= limit * 0.7) return 70
  return 0
}

/**
 * 현재 카운터가 한도를 넘었는지 판정한다. 우선순위는 AP별 → 사용자 일일 → 사용자 분당 → 전체 일일.
 * 한도가 0인 항목은 검사하지 않는다(공식 Google 한도를 임의로 만들지 않기 위함).
 */
export function decide(counts: UsageCounts, limits: UsageLimits): { allowed: boolean; reason: UsageReason | null; level: UsageLevel } {
  let reason: UsageReason | null = null
  if (limits.apiDaily > 0 && counts.api > limits.apiDaily) reason = 'api-daily'
  else if (limits.userDaily > 0 && counts.user > limits.userDaily) reason = 'user-daily'
  else if (limits.apiMinute > 0 && counts.apiMinute > limits.apiMinute) reason = 'api-minute'
  else if (limits.userMinute > 0 && counts.minute > limits.userMinute) reason = 'user-minute'
  else if (limits.globalDaily > 0 && counts.global > limits.globalDaily) reason = 'global-daily'
  else if ((limits.apiMonthly ?? 0) > 0 && (counts.apiMonthly ?? 0) > (limits.apiMonthly ?? 0)) reason = 'api-monthly'
  else if ((limits.userMonthly ?? 0) > 0 && (counts.userMonthly ?? 0) > (limits.userMonthly ?? 0)) reason = 'user-monthly'
  else if ((limits.globalMonthly ?? 0) > 0 && (counts.globalMonthly ?? 0) > (limits.globalMonthly ?? 0)) reason = 'global-monthly'

  const level = Math.max(
    usageLevel(counts.api, limits.apiDaily),
    usageLevel(counts.apiMinute, limits.apiMinute),
    usageLevel(counts.user, limits.userDaily),
    usageLevel(counts.minute, limits.userMinute),
    usageLevel(counts.global, limits.globalDaily),
    usageLevel(counts.apiMonthly ?? 0, limits.apiMonthly ?? 0),
    usageLevel(counts.userMonthly ?? 0, limits.userMonthly ?? 0),
    usageLevel(counts.globalMonthly ?? 0, limits.globalMonthly ?? 0),
  ) as UsageLevel
  return { allowed: reason === null, reason, level }
}

// 태평양시 벽시계 구성요소 (Google 일일 할당량 초기화 기준)
function pacificParts(now: Date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  }).formatToParts(now)
  const p: Record<string, number> = {}
  for (const x of parts) if (x.type !== 'literal') p[x.type] = Number(x.value)
  return p
}

/** 태평양시 기준 날짜 키(YYYY-MM-DD). 브라우저 시간대가 달라도 Google 일일 한도와 같은 날짜를 쓴다. */
export function dayKeyPacific(now: Date = new Date()): string {
  const p = pacificParts(now)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** 다음 태평양시 자정의 epoch ms. 일일 한도 소진 시 이 시각까지 요청을 막는다. */
export function nextPacificMidnight(now: Date = new Date()): number {
  const p = pacificParts(now)
  // 태평양 벽시계를 UTC로 착각해 만든 값과 실제 UTC의 차이 = 그 시점의 UTC 오프셋
  const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second)
  const offset = asUTC - now.getTime()
  return Date.UTC(p.year, p.month - 1, p.day) - offset + 24 * 3600_000
}

/** 태평양시 기준 월 키(YYYY-MM). 월간 예산 표시와 로컬 폴백에 쓴다. */
export function monthKeyPacific(now: Date = new Date()): string {
  return dayKeyPacific(now).slice(0, 7)
}

/** 분당 버킷 키(YYYY-MM-DDTHH:mm). 서버 시각이 아니라 브라우저에서 분당 제한을 셀 때 쓴다. */
export function minuteKey(now: Date = new Date()): string {
  return `${dayKeyPacific(now)}T${String(now.getMinutes()).padStart(2, '0')}`
}

/** Google SDK가 던지는 429·할당량 오류를 문자열·Error·중첩 응답 모두에서 판별한다. */
export function isQuotaLike(e: unknown): boolean {
  if (typeof e === 'string') return /quota|too many requests|\b429\b/i.test(e)
  const x = e as {
    code?: number; status?: string; message?: string; name?: string
    error?: { code?: number; status?: string; message?: string }
  } | null
  const text = [x?.message, x?.name, x?.status, x?.error?.message, x?.error?.status].filter(Boolean).join(' ')
  return x?.code === 429 || x?.error?.code === 429 || /quota|too many requests|resource_exhausted|\b429\b/i.test(text)
}

/** 분당 제한이면 1분, 일일·알 수 없는 할당량이면 다음 태평양 자정까지 차단한다. */
export function quotaBlockUntil(e: unknown, now: number = Date.now()): number {
  const msg = typeof e === 'string' ? e : (e as { message?: string } | null)?.message ?? ''
  const perMinute = /per minute|per second|rate limit/i.test(msg) && !/per day|daily/i.test(msg)
  return perMinute ? now + 60_000 : nextPacificMidnight(new Date(now))
}

/**
 * 동일 검색 요청을 하나로 합칠 때 쓰는 키. Google 콘텐츠(장소명 등)는 키에 넣지 않는다.
 * 좌표는 소수 3자리(약 100m)로 반올림해 지도 이동에 따른 미세한 중복을 줄인다.
 */
export function dedupeKey(api: string, feature: string, parts: (string | number)[]): string {
  const norm = (v: string | number) =>
    typeof v === 'number' ? String(Math.round(v * 1000) / 1000) : v.trim().toLowerCase().replace(/\s+/g, ' ')
  return [api, feature, ...parts.map(norm)].join('|')
}

/** 검색어 최소 길이. 1글자 검색은 결과 품질이 낮고 호출만 늘어 차단한다. */
export const SEARCH_MIN_CHARS = 2
/** 같은 검색 결과를 재사용하는 시간(ms). 런타임 메모리에만 두고 저장하지 않는다. */
export const SEARCH_CACHE_MS = 60_000
