/**
 * @file freshness.ts — 여행 콘텐츠 공통 최신성·만료 판정 (순수 함수)
 *
 * 역할: discovery 근거, 행사, 영업시간, 교통, SNS, 선정, 쇼핑, 일반 가이드, 입국·안전
 *       콘텐츠에 서로 다른 검토 주기와 유효 기간을 적용한다.
 * 원칙:
 *  - URL 이 HTTP 200 을 반환했다는 사실은 최신성 근거가 아니다. 실제 확인일(checkedAt)이
 *    없거나 미래 날짜면 `unverified` 로 두고 현재 정보로 표시하지 않는다.
 *  - 검증 실패는 DB 행을 지우는 이유가 아니다. 마지막 정상 확인일을 유지하되, 유효 기간이
 *    지나면 `expired` 로 판정해 추천 피드에서 제외한다.
 *  - 원본 게시일(publishedAt), 마지막 확인일(checkedAt), 마지막 수집 성공일(collectedAt),
 *    정보 적용 기간(validFrom~validUntil), 다음 갱신일(nextReviewAt), 만료일(expiresAt)을
 *    서로 다른 값으로 다룬다. 하나의 날짜를 다른 의미로 재사용하지 않는다.
 *  - 모든 콘텐츠에 같은 TTL 을 쓰지 않는다. 공식 발표 주기와 변동성이 다른 8개 정책을 둔다.
 * 의존성: 없음(React·DB·API 호출 없음). 수집 스케줄러와 discovery_sources 는 그대로 재사용한다.
 * Java 대응: enum 별 정책 테이블 + 날짜 비교 서비스. DB 엔티티를 만들지 않는 도메인 규칙이다.
 * 학습 문법: 리터럴 유니온, `satisfies` 로 키 누락을 컴파일 시점에 검사, UTC 일 단위 비교.
 */

export type FreshnessKind =
  | 'event'
  | 'placeDetails'
  | 'transport'
  | 'snsTrend'
  | 'award'
  | 'shopping'
  | 'generalGuide'
  | 'entrySafety'

/**
 * `automatic`: 기존 GitHub Actions·수집기가 갱신할 수 있다.
 * `manual`: 공식 페이지를 사람이 확인해야 한다(자동 크롤링·복제 권한 없음).
 */
export type FreshnessAutomation = 'automatic' | 'manual'

export type FreshnessPolicy = {
  label: string
  /** 마지막 확인 후 이 기간이 지나면 화면에 '갱신 검토 필요'를 붙인다. */
  reviewAfterDays: number
  /** 마지막 확인 후 이 기간이 지나면 현재 추천·현재 정보로 쓰지 않는다. */
  expireAfterDays: number
  automation: FreshnessAutomation
  /** 공식 발표·원문만 확인해야 하는 콘텐츠. */
  officialOnly: boolean
  /** 정책을 정한 근거와 운영 방식. */
  rationale: string
}

/**
 * 값은 법적 보증이 아니라 운영 검토 기준이다. 공식 페이지가 바뀌면 정책도 함께 바꾼다.
 * - 행사: 주최 측 일정 공개·변경 시 갱신. 날짜가 있는 행사는 validUntil 이 만료를 결정한다.
 * - 영업시간·폐업: 분기별 변동이 잦아 30일 검토, 90일 뒤 현재 정보로 쓰지 않는다.
 * - 교통: 운임·패스 개정과 계절 운행이 있어 30일 검토, 60일 뒤 만료한다.
 * - SNS: 주간 수집기는 자동이지만 트렌드 주장은 빠르게 식는다. 120일은 기존 '최근 소개' 범위다.
 * - 선정: 미쉐린·타베로그는 연 1회 발표라 30일 검토, 365일 만료. 연도 불일치는 awards.ts 가 별도로 막는다.
 * - 쇼핑: 상품·가격·판매 상태가 자주 바뀌므로 14일 검토, 45일 뒤 만료한다.
 * - 일반 가이드: 장소 소개는 상대적으로 오래가지만 180일마다 검토한다.
 * - 입국·안전: 제도·재난 정보는 14일 검토, 30일 뒤 만료한다. 공식 출처만 인정한다.
 */
export const FRESHNESS_POLICIES = {
  event: {
    label: '행사·축제',
    reviewAfterDays: 14,
    expireAfterDays: 120,
    automation: 'manual',
    officialOnly: true,
    rationale: '주최 측 공식 일정·취소 공지. 날짜가 있으면 적용 기간이 우선한다.',
  },
  placeDetails: {
    label: '영업시간·폐업',
    reviewAfterDays: 30,
    expireAfterDays: 90,
    automation: 'manual',
    officialOnly: true,
    rationale: '공식 매장·시설 안내의 영업시간·휴무·폐업 표기.',
  },
  transport: {
    label: '교통 운임·패스',
    reviewAfterDays: 30,
    expireAfterDays: 60,
    automation: 'manual',
    officialOnly: true,
    rationale: '철도·버스·패스 공식 운임과 판매 기간. 개정·계절 운행을 반영한다.',
  },
  snsTrend: {
    label: 'SNS 트렌드',
    reviewAfterDays: 7,
    expireAfterDays: 120,
    automation: 'automatic',
    officialOnly: false,
    rationale: '주간 RSS·YouTube 수집. 트렌드 주장은 30일 반응, 최근 소개는 120일까지만 쓴다.',
  },
  award: {
    label: '미쉐린·타베로그 선정',
    reviewAfterDays: 30,
    expireAfterDays: 365,
    automation: 'manual',
    officialOnly: true,
    rationale: '연 1회 공식 선정 발표. 연도 불일치는 현재 선정으로 표시하지 않는다.',
  },
  shopping: {
    label: '쇼핑 상품·가격',
    reviewAfterDays: 14,
    expireAfterDays: 45,
    automation: 'manual',
    officialOnly: true,
    rationale: '공식 상품 페이지의 가격·판매 상태. 재고와 매장 판매 여부는 별도 확인 대상이다.',
  },
  generalGuide: {
    label: '일반 여행 가이드',
    reviewAfterDays: 180,
    expireAfterDays: 365,
    automation: 'manual',
    officialOnly: false,
    rationale: '관광지·지역 소개와 편집 추천. 폐업·운영 변경은 장소 상세 정책으로 다시 확인한다.',
  },
  entrySafety: {
    label: '입국·안전 정보',
    reviewAfterDays: 14,
    expireAfterDays: 30,
    automation: 'manual',
    officialOnly: true,
    rationale: '외무성·JNTO·세관·영사콜센터 등 공식 안내. 제도·재난 정보는 짧게 유지한다.',
  },
} as const satisfies Record<FreshnessKind, FreshnessPolicy>

export type FreshnessState = 'current' | 'review_due' | 'expired' | 'upcoming' | 'unverified'
export type VerificationState = 'verified' | 'failed'

export type FreshnessInput = {
  kind: FreshnessKind
  /** 원본 출처 URL. 존재 여부만 확인하며, 네트워크 상태를 최신성으로 해석하지 않는다. */
  sourceUrl?: string | null
  sourceKind?: 'official' | 'editorial' | 'social' | 'award' | 'open' | null
  /** 원본 게시일. SNS·기사처럼 발행일이 있는 콘텐츠에만 쓴다. */
  publishedAt?: string | null
  /** 사람이 실제 내용을 확인한 날. URL 응답 시각과 다르다. */
  checkedAt?: string | null
  /** 수집기가 마지막으로 성공한 날. 수동 검증 콘텐츠에는 없을 수 있다. */
  collectedAt?: string | null
  /** 정보가 적용되는 시작·종료일. 행사·패스·판매 기간에 쓴다. */
  validFrom?: string | null
  validUntil?: string | null
  /** 명시된 만료일. 없으면 정책과 checkedAt 으로 계산한다. */
  expiresAt?: string | null
  /** discovery_sources.next_attempt_at 같은 실제 스케줄. 없으면 정책으로 계산한다. */
  nextReviewAt?: string | null
  /** 최신 검증 시도가 실패했는지. 실패해도 마지막 정상 확인일은 유지한다. */
  verification?: VerificationState
  /** 테스트·서버에서 기준일을 고정할 때 쓴다. */
  today?: string
}

export type FreshnessResult = {
  kind: FreshnessKind
  state: FreshnessState
  /** 현재 또는 검토 필요 상태이며, 만료 전이라 화면에 보여도 되는지. */
  isCurrent: boolean
  isExpired: boolean
  needsReview: boolean
  sourceUrl: string | null
  publishedAt: string | null
  checkedAt: string | null
  collectedAt: string | null
  validFrom: string | null
  validUntil: string | null
  nextReviewAt: string | null
  expiresAt: string | null
  checkedAgeDays: number | null
  /** 화면에 덧붙일 짧은 문구. 정상이면 빈 문자열이다. */
  label: string
  reasons: string[]
}

const DAY_MS = 86_400_000

function dayMs(value: string | null | undefined): number | null {
  if (!value) return null
  const raw = value.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null
  const ms = Date.parse(raw + 'T00:00:00Z')
  return Number.isFinite(ms) ? ms : null
}

function dayIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

function addDays(value: string | null, days: number): string | null {
  const ms = dayMs(value)
  return ms == null ? null : dayIso(ms + days * DAY_MS)
}

function earliest(values: readonly (string | null)[]): string | null {
  return values.filter((value): value is string => Boolean(value)).sort()[0] ?? null
}

/**
 * 한 콘텐츠의 최신성 상태를 계산한다.
 * `review_due` 는 아직 유효하지만 확인일이 정책보다 오래된 상태라 화면에 갱신 검토를 붙인다.
 * `expired` 와 `unverified` 는 현재 정보로 쓰지 않는다. DB 행은 호출자가 삭제하지 않는다.
 */
export function assessFreshness(input: FreshnessInput): FreshnessResult {
  const policy = FRESHNESS_POLICIES[input.kind]
  const today = input.today?.slice(0, 10) ?? new Date().toISOString().slice(0, 10)
  const todayMs = dayMs(today)
  const checkedMs = dayMs(input.checkedAt)
  const publishedMs = dayMs(input.publishedAt)
  const collectedMs = dayMs(input.collectedAt)
  const validFromMs = dayMs(input.validFrom)
  const validUntilMs = dayMs(input.validUntil)
  const explicitExpiryMs = dayMs(input.expiresAt)
  const checkedAt = checkedMs == null ? null : dayIso(checkedMs)
  const publishedAt = publishedMs == null ? null : dayIso(publishedMs)
  const collectedAt = collectedMs == null ? null : dayIso(collectedMs)
  const validFrom = validFromMs == null ? null : dayIso(validFromMs)
  const validUntil = validUntilMs == null ? null : dayIso(validUntilMs)
  const reasons: string[] = []
  let checkedAgeDays: number | null = null
  let nextReviewAt: string | null = null
  let expiresAt: string | null = null

  // 적용 시작 전인 행사·판매 상품은 '현재 정보'가 아니라 예정 정보로 구분한다.
  if (validFromMs != null && todayMs != null && validFromMs > todayMs) {
    reasons.push('아직 적용 기간 전')
    return result('upcoming', false, false, false, '적용 전')
  }

  const explicitExpiry = explicitExpiryMs == null ? null : dayIso(explicitExpiryMs)
  const hardExpiry = earliest([explicitExpiry, validUntil])
  if (hardExpiry && todayMs != null && (dayMs(hardExpiry) ?? 0) < todayMs) {
    reasons.push(`적용 기간 종료 ${hardExpiry}`)
    return result('expired', false, true, false, '유효기간 지남')
  }

  if (checkedMs == null || todayMs == null) {
    reasons.push('확인일 없음')
    return result('unverified', false, false, true, '확인일 없음')
  }
  if (checkedMs > todayMs) {
    reasons.push('확인일이 미래')
    return result('unverified', false, false, true, '확인일 확인 필요')
  }

  checkedAgeDays = Math.floor((todayMs - checkedMs) / DAY_MS)
  if (checkedAgeDays > policy.expireAfterDays) {
    reasons.push(`마지막 확인 후 ${checkedAgeDays}일 경과`)
    return result('expired', false, true, false, '유효기간 지남')
  }

  // 공식 출처가 필수인데 편집·SNS 글만 있으면 현재 정보로 승격하지 않는다.
  if (policy.officialOnly && input.sourceKind && input.sourceKind !== 'official' && input.sourceKind !== 'award') {
    reasons.push('공식 출처 확인 필요')
    return result('unverified', false, false, true, '공식 출처 확인 필요')
  }

  const derivedReview = addDays(checkedAt, policy.reviewAfterDays)
  const explicitReview = input.nextReviewAt?.slice(0, 10) ?? null
  nextReviewAt = explicitReview && dayMs(explicitReview) != null ? explicitReview : derivedReview
  const derivedExpiry = addDays(checkedAt, policy.expireAfterDays)
  expiresAt = earliest([explicitExpiry, validUntil, derivedExpiry])

  if (input.verification === 'failed') reasons.push('최근 검증 실패 · 마지막 정상 확인일 유지')
  const reviewMs = dayMs(nextReviewAt)
  if (reviewMs != null && reviewMs <= todayMs) {
    reasons.push(`갱신 예정 ${nextReviewAt}`)
    return result('review_due', true, false, true, input.verification === 'failed' ? '갱신 실패 · 확인일 경과' : '갱신 검토 필요')
  }

  return result(
    'current',
    true,
    false,
    input.verification === 'failed',
    input.verification === 'failed' ? '갱신 실패 · 마지막 정상 확인' : '',
  )

  function result(
    state: FreshnessState,
    isCurrent: boolean,
    isExpired: boolean,
    needsReview: boolean,
    label: string,
  ): FreshnessResult {
    return {
      kind: input.kind,
      state,
      isCurrent,
      isExpired,
      needsReview,
      sourceUrl: input.sourceUrl ?? null,
      publishedAt,
      checkedAt,
      collectedAt,
      validFrom,
      validUntil,
      nextReviewAt,
      expiresAt,
      checkedAgeDays,
      label,
      reasons,
    }
  }
}

/** 기존 `checkedAt` 표시 문장 끝에 필요한 경우에만 붙이는 짧은 문구. */
export function freshnessSuffix(input: FreshnessInput): string {
  const label = assessFreshness(input).label
  return label ? ` · ${label}` : ''
}

const EVIDENCE_KIND: Readonly<Record<string, FreshnessKind>> = {
  local: 'generalGuide',
  korean: 'generalGuide',
  queue: 'generalGuide',
  table: 'generalGuide',
  award: 'award',
  // OSM 기반 가격대 근거는 source_kind='open' 이라 officialOnly 정책에 넣으면 전부 사라진다.
  // 상품 가격(shopping)이 아니라 장소의 공개 가격대이므로 일반 가이드 정책으로 검토한다.
  budget: 'generalGuide',
  sns: 'snsTrend',
  trending: 'snsTrend',
  new: 'snsTrend',
}

type EvidenceFreshnessShape = {
  category: string
  source_url: string
  source_kind?: string | null
  published_at?: string | null
  checked_at: string
  expires_at?: string | null
}

/**
 * discovery_evidence 한 행의 정책을 고른다. `table`·`budget` 은 OSM 공개 데이터(open)에서
 * 파생되므로 공식 출처만 인정하는 정책을 쓰면 근거가 통째로 사라진다. 장소의 공개 가격대는
 * 상품 가격(shopping)과 구분해 일반 가이드 정책으로 검토한다.
 */
export function freshnessForEvidence(row: EvidenceFreshnessShape, today?: string): FreshnessResult {
  const kind = EVIDENCE_KIND[row.category] ?? 'generalGuide'
  const sourceKind = row.source_kind === 'official' || row.source_kind === 'editorial' ||
    row.source_kind === 'social' || row.source_kind === 'award' || row.source_kind === 'open'
    ? row.source_kind : null
  return assessFreshness({
    kind,
    sourceUrl: row.source_url,
    sourceKind,
    publishedAt: row.published_at ?? null,
    checkedAt: row.checked_at,
    expiresAt: row.expires_at ?? null,
    today,
  })
}

/** 추천 피드에 현재 정보로 내려도 되는 근거인지. 만료 행은 DB에서 지우지 않는다. */
export function isCurrentEvidence(row: EvidenceFreshnessShape, today?: string): boolean {
  return freshnessForEvidence(row, today).isCurrent
}
