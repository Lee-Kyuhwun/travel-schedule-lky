/**
 * @file googleUsage.ts — Google API 사용량 중앙 관리 (브라우저)
 *
 * 역할: 모든 앱-주도 Google 호출 직전에 Supabase RPC로 원자적 예약을 하고, 한도/경고/차단/요청 병합/오류를 기록한다.
 *       Supabase 마이그레이션이 아직 적용되지 않았거나 네트워크가 끊기면 localStorage 기반 로컬 카운터로 폴백한다.
 * 의존성: `lib/supabase/client`(인증된 RPC), `usageLimits`(순수 판정), `lib/requestCache`(요청 병합은 places.ts에서 사용).
 * 데이터 흐름: places.ts → withGoogleUsage() → reserve_google_api_call RPC → Google SDK 호출 → finish_google_api_event RPC.
 * Java 대응: Resilience4j RateLimiter + Bucket4j + @Transactional 카운터 + Micrometer 지표. RPC의 UPSERT는 DB 행 잠금을 이용한 원자 카운터다.
 * 학습 문법: PromiseLike, 구조 분해, unknown 캐스팅, localStorage try/catch, 모듈 싱글톤, 제네릭 래퍼.
 *
 * 한계(반드시 문서화): Google Maps JS SDK는 브라우저가 직접 호출하므로 개발자도구로 SDK를 직접 호출하면 이 계층을 우회할 수 있다.
 *       따라서 이 카운터는 "앱이 만드는 호출"을 줄이고 한도 초과를 조기에 막는 안전장치이며,
 *       Google Cloud Console의 실제 사용량/할당량을 대체하지 않는다.
 */

import { getSupabase } from './lib/supabase/client'
import {
  dayKeyPacific, decide, isQuotaLike, minuteKey, monthKeyPacific, nextPacificMidnight, parseLimit, quotaBlockUntil, usageLevel,
  type GoogleApi, type UsageLevel, type UsageLimits, type UsageReason,
} from './usageLimits'

export const API_LABEL: Record<GoogleApi, string> = {
  'maps-js': 'Maps JavaScript API',
  'places-search-text': 'Places Text Search (New)',
  'places-search-nearby': 'Places Nearby Search (New)',
  'places-get-place': 'Places GetPlace (New)',
}

const API_DAILY: Record<GoogleApi, number> = {
  'maps-js': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_DAILY_LIMIT),
  'places-search-text': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_SEARCH_TEXT_DAILY_LIMIT),
  'places-search-nearby': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_SEARCH_NEARBY_DAILY_LIMIT),
  // Demo Key에서 실제 확인한 GetPlace 하루 100회. 표준 키로 바꾸면 환경변수로 조정한다.
  'places-get-place': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_GET_PLACE_DAILY_LIMIT, 100),
}
const API_MINUTE = parseLimit(process.env.NEXT_PUBLIC_GOOGLE_API_MINUTE_LIMIT)
const USER_DAILY = parseLimit(process.env.NEXT_PUBLIC_GOOGLE_USER_DAILY_LIMIT)
const USER_MINUTE = parseLimit(process.env.NEXT_PUBLIC_GOOGLE_USER_MINUTE_LIMIT)
const GLOBAL_DAILY = parseLimit(process.env.NEXT_PUBLIC_GOOGLE_GLOBAL_DAILY_LIMIT)
// 월간 안전 여유분. Google 무료 구간(가정: Maps JS Essentials 10,000 / Search Pro 5,000 /
// GetPlace Enterprise 1,000)의 80%로 기본 상한을 둔다. 실제 키·플랜에 맞게 env로 조정한다.
const API_MONTHLY: Record<GoogleApi, number> = {
  'maps-js': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_MAPS_JS_MONTHLY_LIMIT, 8_000),
  'places-search-text': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_SEARCH_TEXT_MONTHLY_LIMIT, 4_000),
  'places-search-nearby': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_SEARCH_NEARBY_MONTHLY_LIMIT, 4_000),
  'places-get-place': parseLimit(process.env.NEXT_PUBLIC_GOOGLE_GET_PLACE_MONTHLY_LIMIT, 800),
}
const USER_MONTHLY = parseLimit(process.env.NEXT_PUBLIC_GOOGLE_USER_MONTHLY_LIMIT)
const GLOBAL_MONTHLY = parseLimit(process.env.NEXT_PUBLIC_GOOGLE_GLOBAL_MONTHLY_LIMIT)

const LIMITS: UsageLimits = {
  apiDaily: 0, apiMinute: API_MINUTE, userDaily: USER_DAILY, userMinute: USER_MINUTE, globalDaily: GLOBAL_DAILY,
  userMonthly: USER_MONTHLY, globalMonthly: GLOBAL_MONTHLY,
}
const limitsFor = (api: GoogleApi): UsageLimits => ({ ...LIMITS, apiDaily: API_DAILY[api], apiMonthly: API_MONTHLY[api] })

// ───────────────────────── 로컬 폴백(마이그레이션 전·오프라인) ─────────────────────────
type LocalApi = { calls: number; blocked: number; errors: number; deduped: number; minuteCalls: number }
type LocalEvent = { id: number; api: string; feature: string; outcome: string; at: number; ms?: number }
// dbServed: GetPlace 없이 DB·자체 데이터로 장소 카드를 채운 횟수 (이 브라우저·태평양 일자)
type LocalState = { day: string; minute: string; apis: Record<string, LocalApi>; events: LocalEvent[]; dbServed?: number }

const LOCAL_KEY = 'pinlog.googleUsage.local.v1'
let localState: LocalState | null = null
let localSeq = 1

function emptyLocal(day: string, minute: string): LocalState {
  return { day, minute, apis: {}, events: [] }
}
function readLocal(): LocalState {
  const day = dayKeyPacific()
  const minute = minuteKey()
  if (localState) {
    // 자정이 지나면 일일 카운터를, 분이 바뀌면 분당 카운터를 초기화한다.
    if (localState.day !== day) localState = emptyLocal(day, minute)
    else if (localState.minute !== minute) {
      Object.values(localState.apis).forEach(a => { a.minuteCalls = 0 })
      localState.minute = minute
    }
    return localState
  }
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null') as LocalState | null
    if (parsed && parsed.day === day && parsed.apis && Array.isArray(parsed.events)) {
      // 분이 바뀌면 분당 카운터만 초기화
      if (parsed.minute !== minute) {
        Object.values(parsed.apis).forEach(a => { a.minuteCalls = 0 })
        parsed.minute = minute
      }
      localState = parsed
      localSeq = Math.max(1, ...parsed.events.map(e => e.id + 1))
      return parsed
    }
  } catch { /* 저장소를 못 쓰면 메모리만 사용 */ }
  localState = emptyLocal(day, minute)
  return localState
}
function saveLocal() {
  if (!localState) return
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify(localState)) } catch { /* 무시 */ }
}
function localApi(state: LocalState, api: string): LocalApi {
  return (state.apis[api] ??= { calls: 0, blocked: 0, errors: 0, deduped: 0, minuteCalls: 0 })
}
function localEvent(api: string, feature: string, outcome: string): number {
  const s = readLocal()
  const id = localSeq++
  s.events.push({ id, api, feature, outcome, at: Date.now() })
  s.events = s.events.slice(-50)
  saveLocal()
  return id
}

// ───────────────────────── 일일 차단·경고 상태 ─────────────────────────
const BLOCK_KEY = 'pinlog.googleUsage.blockedUntil'
let lastLevel: UsageLevel = 0
let lastLevelDay = ''
let warnedDay = ''
let warnedLevel: UsageLevel = 0
let dbBrokenUntil = 0
let dbError = ''

const blockKey = (api: GoogleApi) => `${BLOCK_KEY}.${api}`
function readBlocked(key: string): number {
  try { return Number(localStorage.getItem(key)) || 0 } catch { return 0 }
}
// 이전 버전에서 GetPlace 429를 전역 키에 저장한 경우, 같은 시각의 placeQuotaUntil과
// 일치하면 GetPlace 전용 키로 옮긴다. 전역 차단 때문에 지도/검색까지 막히는 것을 방지한다.
function migrateLegacyGetPlaceBlock() {
  try {
    const legacy = readBlocked(BLOCK_KEY)
    if (!legacy || localStorage.getItem('pinlog.placeQuotaUntil') !== String(legacy)) return
    const apiKey = blockKey('places-get-place')
    if (!readBlocked(apiKey)) localStorage.setItem(apiKey, String(legacy))
    localStorage.removeItem(BLOCK_KEY)
  } catch { /* 저장소를 못 쓰면 무시 */ }
}
if (typeof window !== 'undefined') migrateLegacyGetPlaceBlock()
/** 일일 차단을 기록한다. api를 주면 그 API만, 생략하면 모든 Google 호출을 막는다. */
function blockUntil(ts: number, api?: GoogleApi) {
  const key = api ? blockKey(api) : BLOCK_KEY
  try { localStorage.setItem(key, String(Math.max(ts, Date.now()))) } catch { /* 무시 */ }
}
function maxBlockedUntil(): number {
  let max = readBlocked(BLOCK_KEY)
  for (const api of Object.keys(API_LABEL) as GoogleApi[]) max = Math.max(max, readBlocked(blockKey(api)))
  return max
}
/**
 * 일일/전체 한도 소진으로 오늘 Google 호출을 멈췄는지.
 * api를 주면 전체 차단 + 그 API 차단을 함께 본다. GetPlace 한도가 찼다고 검색까지 막지 않기 위함이다.
 * (분당 제한은 별도로 예외만 던진다)
 */
export function usageQuotaDead(api?: GoogleApi): boolean {
  const keys = api ? [BLOCK_KEY, blockKey(api)] : [BLOCK_KEY]
  let until = 0
  const now = Date.now()
  for (const key of keys) {
    const v = readBlocked(key)
    if (v && now >= v) {
      try { localStorage.removeItem(key) } catch { /* 무시 */ }
    } else until = Math.max(until, v)
  }
  return now < until
}
function markWarning(level: UsageLevel, dailyLevel: UsageLevel = level) {
  const day = dayKeyPacific()
  // 비필수 호출 중지는 분당 버스트가 아니라 '일일' 단계로 판단한다.
  // 분당 90%에서 pauseLevel 을 올리면 다음 분에도 추천이 영구히 멈추기 때문이다.
  lastLevel = dailyLevel
  lastLevelDay = day
  if (level >= 70 && (warnedDay !== day || warnedLevel < level)) {
    warnedDay = day; warnedLevel = level
    // 사용량 경고는 개발자 콘솔에 한 번만 남긴다. UI 모니터에도 같은 값이 표시된다.
    console.warn(`[google-usage] 오늘 Google API 사용량이 ${level}%에 도달했습니다. (${dayKeyPacific()} 기준)`)
  }
}

// ───────────────────────── Supabase RPC 타입(생성 타입 전 단계) ─────────────────────────
type Result<T> = { data: T | null; error: { message: string } | null }
type UsageDb = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<Result<unknown>>
  from: (table: string) => {
    select: (cols: string) => {
      eq: (col: string, val: string) => PromiseLike<Result<unknown[]>>
      order: (col: string, opts: { ascending: boolean }) => { limit: (n: number) => PromiseLike<Result<unknown[]>> }
    }
  }
}
const usageDb = () => getSupabase() as unknown as UsageDb

type ReserveResponse = {
  allowed: boolean
  reason: UsageReason | null
  eventId: string
  day: string
  resetAt: string
  monthResetAt?: string
  apiCalls: number; apiLimit: number
  apiMinuteCalls?: number; apiMinuteLimit?: number
  userCalls: number; userLimit: number
  minuteCalls: number; minuteLimit: number
  globalCalls: number; globalLimit: number
  apiMonthlyCalls?: number; apiMonthlyLimit?: number
  userMonthlyCalls?: number; userMonthlyLimit?: number
  globalMonthlyCalls?: number; globalMonthlyLimit?: number
}
type Reservation = { api: GoogleApi; feature: string; units: number; day: string; eventId?: string; localId?: number; local: boolean }

function parseReserve(data: unknown): ReserveResponse | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Partial<ReserveResponse>
  if (typeof d.allowed !== 'boolean' || typeof d.apiCalls !== 'number' || typeof d.userCalls !== 'number') return null
  return d as ReserveResponse
}

/** 한도/오류 사유를 담는 예외. UI는 reason으로 '추천 일시 중지'와 '일일 소진'을 구분할 수 있다. */
export class GoogleUsageError extends Error {
  constructor(public reason: UsageReason | 'paused', message: string) {
    super(message)
    this.name = 'GoogleUsageError'
  }
}

function sleep(ms: number) { return new Promise(r => setTimeout(r, ms)) }

// 일시적 네트워크/5xx만 1회 재시도한다. 400·401·403·429는 재시도하지 않는다.
function isTransient(e: unknown): boolean {
  const msg = (e as { message?: string } | null)?.message ?? ''
  return /network|failed to fetch|timeout|temporar|unavailable|\b5\d\d\b/i.test(msg) && !/quota|\b429\b|\b4\d\d\b/i.test(msg)
}

// 자정이 지나면 이전 날의 90% 상태가 남아 비필수 호출을 영구히 막지 않도록 초기화한다.
function currentLevel(): UsageLevel {
  const day = dayKeyPacific()
  if (lastLevelDay !== day) {
    lastLevel = 0; lastLevelDay = day
    warnedLevel = 0; warnedDay = day
  }
  return lastLevel
}

function markDbBroken(message: string) {
  dbBrokenUntil = Date.now() + 5 * 60_000
  dbError = message.slice(0, 200)
  // 마이그레이션 전이면 매 호출마다 실패하지 않도록 5분간 로컬 집계로 동작한다.
  console.warn('[google-usage] Supabase 사용량 RPC를 사용할 수 없어 로컬 집계로 전환합니다.', dbError)
}

// ───────────────────────── 예약(원자 카운터) ─────────────────────────
async function reserve(api: GoogleApi, feature: string, units: number, essential: boolean): Promise<Reservation> {
  if (usageQuotaDead(api)) throw new GoogleUsageError('api-daily', '이 API의 오늘 사용 한도에 도달했어요.')
  if (!essential && currentLevel() >= 90) throw new GoogleUsageError('paused', '사용량 보호를 위해 추천 호출을 잠시 멈췄어요.')

  const limits = limitsFor(api)
  const day = dayKeyPacific()

  if (Date.now() >= dbBrokenUntil) {
    try {
      const { data, error } = await usageDb().rpc('reserve_google_api_call', {
        p_api: api, p_feature: feature, p_units: units,
        p_api_daily: limits.apiDaily, p_api_minute: limits.apiMinute,
        p_user_daily: limits.userDaily, p_user_minute: limits.userMinute,
        p_global_daily: limits.globalDaily,
        p_api_monthly: limits.apiMonthly ?? 0, p_user_monthly: limits.userMonthly ?? 0,
        p_global_monthly: limits.globalMonthly ?? 0,
      })
      if (error) markDbBroken(error.message)
      else {
        const r = parseReserve(data)
        if (!r) markDbBroken('empty usage response')
        else {
          const dailyLevel = Math.max(
            usageLevel(r.apiCalls, r.apiLimit),
            usageLevel(r.userCalls, r.userLimit),
            usageLevel(r.globalCalls, r.globalLimit),
            usageLevel(r.apiMonthlyCalls ?? 0, r.apiMonthlyLimit ?? 0),
            usageLevel(r.userMonthlyCalls ?? 0, r.userMonthlyLimit ?? 0),
            usageLevel(r.globalMonthlyCalls ?? 0, r.globalMonthlyLimit ?? 0),
          ) as UsageLevel
          markWarning(Math.max(
            dailyLevel,
            usageLevel(r.apiMinuteCalls ?? 0, r.apiMinuteLimit ?? 0),
            usageLevel(r.minuteCalls, r.minuteLimit),
          ) as UsageLevel, dailyLevel)
          if (!r.allowed) {
            const reason = (r.reason ?? 'user-daily') as UsageReason
            if (reason !== 'user-minute' && reason !== 'api-minute') {
              const monthly = reason.endsWith('-monthly')
              const reset = monthly ? Date.parse(r.monthResetAt ?? '') : Date.parse(r.resetAt)
              const onlyApi = reason === 'api-daily' || reason === 'api-monthly' || reason === 'quota-block'
              const fallback = monthly
                ? Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 1)
                : nextPacificMidnight()
              blockUntil(Number.isFinite(reset) ? reset : fallback, onlyApi ? api : undefined)
            }
            const minute = reason === 'user-minute' || reason === 'api-minute'
            const monthly = reason.endsWith('-monthly')
            throw new GoogleUsageError(reason, minute ? '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.' : monthly ? '이번 달 Google API 예산에 도달했어요.' : '오늘 Google API 사용 한도에 도달했어요.')
          }
          return { api, feature, units, day, eventId: r.eventId, local: false }
        }
      }
    } catch (e) {
      if (e instanceof GoogleUsageError) throw e
      markDbBroken((e as Error).message)
    }
  }

  // ── 로컬 폴백: 마이그레이션 전·Supabase 장애 시 이 브라우저에서만 제한한다.
  const s = readLocal()
  const a = localApi(s, api)
  a.calls += units
  a.minuteCalls += units
  const userCalls = Object.values(s.apis).reduce((n, x) => n + x.calls, 0)
  const minuteCalls = Object.values(s.apis).reduce((n, x) => n + x.minuteCalls, 0)
  const d = decide({ api: a.calls, apiMinute: a.minuteCalls, user: userCalls, minute: minuteCalls, global: 0 }, limits)
  // 전체(global)는 로컬 폴백에서 알 수 없으므로 일일 pause 단계는 API/사용자 일일만 본다.
  const dailyLevel = Math.max(usageLevel(a.calls, limits.apiDaily), usageLevel(userCalls, limits.userDaily)) as UsageLevel
  markWarning(d.level, dailyLevel)
  if (!d.allowed) {
    a.blocked += 1
    if (d.reason !== 'user-minute' && d.reason !== 'api-minute') blockUntil(nextPacificMidnight(), d.reason === 'api-daily' ? api : undefined)
    saveLocal()
    const minute = d.reason === 'user-minute' || d.reason === 'api-minute'
    throw new GoogleUsageError(d.reason ?? 'user-daily', minute ? '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요.' : '오늘 Google API 사용 한도에 도달했어요.')
  }
  const localId = localEvent(api, feature, 'reserved')
  saveLocal()
  return { api, feature, units, day, localId, local: true }
}

// 오류 문자열에 URL/API 키가 섞여 DB에 남지 않도록 마스킹한다(모니터에도 원문을 노출하지 않는다).
function redactError(error?: string): string | null {
  if (!error) return null
  return error.replace(/key=[^&\s]+/gi, 'key=***').replace(/AIza[0-9A-Za-z_-]{20,}/g, '***').slice(0, 300)
}

function finish(res: Reservation, outcome: 'ok' | 'error' | 'quota', ms: number, error?: string) {
  if (res.local) {
    const s = readLocal()
    const event = s.events.find(e => e.id === res.localId)
    if (event) { event.outcome = outcome; event.ms = ms }
    if (outcome !== 'ok') localApi(s, res.api).errors += 1
    saveLocal()
    return
  }
  if (!res.eventId) return
  // 결과 기록은 사용자 화면을 막지 않도록 fire-and-forget. 실패해도 카운터는 이미 예약돼 있다.
  void Promise.resolve(usageDb().rpc('finish_google_api_event', {
    p_event: res.eventId, p_outcome: outcome, p_ms: ms, p_error: redactError(error),
  })).catch(() => { /* 모니터링용 기록 실패는 무시 */ })
}

/**
 * Google 호출을 사용량 계층으로 감싼다. 실제 SDK 호출은 run() 안에서만 일어난다.
 * - units: 실제 HTTP 요청 수 (Nearby는 인기순·거리순 2회)
 * - essential: false면 90% 도달 시 호출하지 않는다 (홈 추천·현지어 조회)
 * - retry: 일시적 네트워크 오류에 한해 600ms 후 1회만 재시도
 */
export async function withGoogleUsage<T>(
  api: GoogleApi,
  feature: string,
  run: () => Promise<T>,
  opts: { units?: number; essential?: boolean; retry?: boolean } = {},
): Promise<T> {
  const units = Math.max(1, Math.min(10, Math.floor(opts.units ?? 1)))
  const essential = opts.essential !== false
  const first = await reserve(api, feature, units, essential)
  const start = Date.now()
  try {
    const out = await run()
    finish(first, 'ok', Date.now() - start)
    return out
  } catch (e) {
    const quota = isQuotaLike(e)
    finish(first, quota ? 'quota' : 'error', Date.now() - start, (e as Error).message)
    if (quota) blockUntil(quotaBlockUntil(e), api)
    if (opts.retry && !quota && isTransient(e)) {
      await sleep(600)
      const second = await reserve(api, feature, units, essential)
      const t2 = Date.now()
      try {
        const out = await run()
        finish(second, 'ok', Date.now() - t2)
        return out
      } catch (e2) {
        const q2 = isQuotaLike(e2)
        finish(second, q2 ? 'quota' : 'error', Date.now() - t2, (e2 as Error).message)
        if (q2) blockUntil(quotaBlockUntil(e2), api)
        throw e2
      }
    }
    throw e
  }
}

/** 검색 결과 재사용·동시 요청 병합으로 실제 Google 호출을 생략한 횟수(이 브라우저 세션/일자). */
export function noteDeduped(api: GoogleApi, _feature: string) {
  const s = readLocal()
  localApi(s, api).deduped += 1
  saveLocal()
}

/** DB First 로 장소 n곳을 GetPlace 없이 채웠음을 기록한다. 예전 구조였다면 각각 GetPlace 1회였다. */
export function noteDbServed(n: number) {
  const s = readLocal()
  s.dbServed = (s.dbServed ?? 0) + n
  saveLocal()
}

// ───────────────────────── 모니터링 스냅샷 ─────────────────────────
export type UsageApiRow = {
  api: GoogleApi
  label: string
  calls: number
  limit: number
  remaining: number | null
  minuteCalls: number
  minuteLimit: number
  monthlyCalls: number
  monthlyLimit: number
  blocked: number
  errors: number
  deduped: number
  level: UsageLevel
}
export type UsageEvent = { api: string; feature: string; outcome: string; durationMs?: number; at: string }
export type UsageFeatureRow = { feature: string; calls: number }

// 최근 이벤트를 기능별로 묶어 보여준다. 일일 전체 집계가 아니라 '최근 30건' 기준임을 UI에 명시한다.
function featureCounts(events: UsageEvent[]): UsageFeatureRow[] {
  const counts = new Map<string, number>()
  for (const e of events) {
    const key = e.feature || '(기타)'
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([feature, calls]) => ({ feature, calls }))
    .sort((a, b) => b.calls - a.calls)
}
export type UsageSnapshot = {
  day: string
  month: string
  persisted: boolean
  dbError: string
  userCalls: number
  userLimit: number
  userRemaining: number | null
  minuteCalls: number
  minuteLimit: number
  globalCalls: number | null
  globalLimit: number
  globalRemaining: number | null
  globalMonthlyCalls: number | null
  globalMonthlyLimit: number
  globalMonthlyRemaining: number | null
  level: UsageLevel
  blockedUntil: number
  apis: UsageApiRow[]
  features: UsageFeatureRow[]
  recent: UsageEvent[]
  deduped: number
  /** DB·자체 데이터로 채운 장소 수 = 절약한 GetPlace 수 (이 브라우저 기준) */
  dbServed: number
  blocked: number
  errors: number
}

type DbUsageRow = { api?: string; calls?: number; blocked?: number; errors?: number }
type DbEventRow = { api?: string; feature?: string; outcome?: string; duration_ms?: number | null; created_at?: string }

function rowsByApi(rows: DbUsageRow[]) {
  const out = new Map<string, DbUsageRow>()
  for (const r of rows) if (r.api) out.set(r.api, r)
  return out
}

/** 사용량 페이지용 스냅샷. Supabase가 없으면 로컬 폴백 값을 돌려주고 persisted=false 로 표시한다. */
export async function fetchUsageSnapshot(): Promise<UsageSnapshot> {
  const day = dayKeyPacific()
  const month = monthKeyPacific()
  const local = readLocal()
  const localDeduped = Object.values(local.apis).reduce((n, a) => n + a.deduped, 0)

  if (Date.now() >= dbBrokenUntil) {
    try {
      const db = usageDb()
      const minuteAt = new Date(); minuteAt.setSeconds(0, 0)
      const userRes = await db.from('google_api_usage').select('api,calls,blocked,errors').eq('day', day)
      const minuteRes = await db.from('google_api_usage_minute').select('api,calls').eq('minute', minuteAt.toISOString())
      const globalRes = await db.from('google_api_usage_global').select('api,calls,blocked,errors').eq('day', day)
      const monthlyRes = await db.from('google_api_usage_monthly').select('api,calls,blocked,errors').eq('month', month + '-01')
      const globalMonthlyRes = await db.from('google_api_usage_global_monthly').select('api,calls,blocked,errors').eq('month', month + '-01')
      const blockRes = await db.from('google_api_blocks').select('api,blocked_until').order('blocked_until', { ascending: false }).limit(20)
      const eventRes = await db.from('google_api_events').select('api,feature,outcome,duration_ms,created_at').order('created_at', { ascending: false }).limit(30)
      if (userRes.error) throw new Error(userRes.error.message)
      if (minuteRes.error) throw new Error(minuteRes.error.message)
      if (globalRes.error) throw new Error(globalRes.error.message)
      if (monthlyRes.error) throw new Error(monthlyRes.error.message)
      if (globalMonthlyRes.error) throw new Error(globalMonthlyRes.error.message)
      if (blockRes.error) throw new Error(blockRes.error.message)
      if (eventRes.error) throw new Error(eventRes.error.message)

      const userRows = rowsByApi((userRes.data ?? []) as DbUsageRow[])
      const minuteRows = rowsByApi((minuteRes.data ?? []) as DbUsageRow[])
      const globalRows = rowsByApi((globalRes.data ?? []) as DbUsageRow[])
      const monthlyRows = rowsByApi((monthlyRes.data ?? []) as DbUsageRow[])
      const globalMonthlyRows = rowsByApi((globalMonthlyRes.data ?? []) as DbUsageRow[])
      const apis: UsageApiRow[] = (Object.keys(API_LABEL) as GoogleApi[]).map(api => {
        const row = userRows.get(api)
        const calls = Number(row?.calls ?? 0)
        const minuteCalls = Number(minuteRows.get(api)?.calls ?? 0)
        const monthlyCalls = Number(monthlyRows.get(api)?.calls ?? 0)
        const limit = API_DAILY[api]
        const monthlyLimit = API_MONTHLY[api]
        return {
          api, label: API_LABEL[api], calls, limit,
          remaining: limit > 0 ? Math.max(0, limit - calls) : null,
          minuteCalls, minuteLimit: API_MINUTE,
          monthlyCalls, monthlyLimit,
          blocked: Number(row?.blocked ?? 0), errors: Number(row?.errors ?? 0),
          deduped: local.apis[api]?.deduped ?? 0,
          level: Math.max(usageLevel(calls, limit), usageLevel(minuteCalls, API_MINUTE), usageLevel(monthlyCalls, monthlyLimit)) as UsageLevel,
        }
      })
      const userCalls = apis.reduce((n, a) => n + a.calls, 0)
      const globalCalls = [...globalRows.values()].reduce((n, r) => n + Number(r.calls ?? 0), 0)
      const globalMonthlyCalls = [...globalMonthlyRows.values()].reduce((n, r) => n + Number(r.calls ?? 0), 0)
      const recent: UsageEvent[] = ((eventRes.data ?? []) as DbEventRow[]).map(e => ({
        api: e.api ?? '', feature: e.feature ?? '', outcome: e.outcome ?? '',
        durationMs: e.duration_ms ?? undefined, at: e.created_at ?? '',
      }))
      const level = Math.max(
        ...apis.map(a => a.level),
        usageLevel(userCalls, USER_DAILY),
        usageLevel(globalCalls, GLOBAL_DAILY),
        usageLevel(globalMonthlyCalls, GLOBAL_MONTHLY),
      ) as UsageLevel
      const dbBlockUntil = ((blockRes.data ?? []) as { blocked_until?: string }[])
        .reduce((max, b) => Math.max(max, b.blocked_until ? Date.parse(b.blocked_until) || 0 : 0), 0)
      dbError = ''
      return {
        day, month, persisted: true, dbError: '', userCalls, userLimit: USER_DAILY,
        userRemaining: USER_DAILY > 0 ? Math.max(0, USER_DAILY - userCalls) : null,
        minuteCalls: ((minuteRes.data ?? []) as DbUsageRow[]).reduce((n, r) => n + Number(r.calls ?? 0), 0), minuteLimit: USER_MINUTE,
        globalCalls, globalLimit: GLOBAL_DAILY,
        globalRemaining: GLOBAL_DAILY > 0 ? Math.max(0, GLOBAL_DAILY - globalCalls) : null,
        globalMonthlyCalls, globalMonthlyLimit: GLOBAL_MONTHLY,
        globalMonthlyRemaining: GLOBAL_MONTHLY > 0 ? Math.max(0, GLOBAL_MONTHLY - globalMonthlyCalls) : null,
        level, blockedUntil: Math.max(maxBlockedUntil(), dbBlockUntil), apis, features: featureCounts(recent), recent,
        deduped: localDeduped, dbServed: local.dbServed ?? 0,
        blocked: apis.reduce((n, a) => n + a.blocked, 0),
        errors: apis.reduce((n, a) => n + a.errors, 0),
      }
    } catch (e) {
      dbError = (e as Error).message.slice(0, 200)
    }
  }

  // 로컬 폴백 스냅샷: 전체(모든 사용자) 수치는 알 수 없으므로 null 로 표시한다.
  const apis: UsageApiRow[] = (Object.keys(API_LABEL) as GoogleApi[]).map(api => {
    const row = local.apis[api]
    const calls = row?.calls ?? 0
    const minuteCalls = row?.minuteCalls ?? 0
    const limit = API_DAILY[api]
    return {
      api, label: API_LABEL[api], calls, limit,
      remaining: limit > 0 ? Math.max(0, limit - calls) : null,
      minuteCalls, minuteLimit: API_MINUTE,
      monthlyCalls: 0, monthlyLimit: API_MONTHLY[api],
      blocked: row?.blocked ?? 0, errors: row?.errors ?? 0, deduped: row?.deduped ?? 0,
      level: Math.max(usageLevel(calls, limit), usageLevel(minuteCalls, API_MINUTE)) as UsageLevel,
    }
  })
  const userCalls = apis.reduce((n, a) => n + a.calls, 0)
  const recent: UsageEvent[] = local.events.slice(-30).reverse().map(e => ({
    api: e.api, feature: e.feature, outcome: e.outcome, durationMs: e.ms, at: new Date(e.at).toISOString(),
  }))
  return {
    day, month, persisted: false, dbError, userCalls, userLimit: USER_DAILY,
    userRemaining: USER_DAILY > 0 ? Math.max(0, USER_DAILY - userCalls) : null,
    minuteCalls: Object.values(local.apis).reduce((n, a) => n + a.minuteCalls, 0), minuteLimit: USER_MINUTE,
    globalCalls: null, globalLimit: GLOBAL_DAILY, globalRemaining: null,
    globalMonthlyCalls: null, globalMonthlyLimit: GLOBAL_MONTHLY, globalMonthlyRemaining: null,
    level: Math.max(...apis.map(a => a.level), usageLevel(userCalls, USER_DAILY)) as UsageLevel,
    blockedUntil: maxBlockedUntil(), apis, features: featureCounts(recent), recent, deduped: localDeduped,
    dbServed: local.dbServed ?? 0, blocked: apis.reduce((n, a) => n + a.blocked, 0), errors: apis.reduce((n, a) => n + a.errors, 0),
  }
}
