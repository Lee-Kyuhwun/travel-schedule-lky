/**
 * @file awards.ts — 미쉐린·타베로그 선정 표시와 필터 규칙 (순수 함수)
 *
 * 왜 필요한가: DB 의 `discovery_evidence.source_label` 은 미쉐린 536곳 모두
 * '미쉐린 가이드 2026' 으로 같고, 빕 구르망/스타/셀렉티드 구분은 `claim` 문장에만 있다.
 * 화면에서 등급별로 필터링하려면 이 문장을 한 곳에서만 해석해야 한다.
 *
 * 원칙:
 *  - 확인된 근거 문장에 있는 연도·등급만 사용한다. 평점이나 추측으로 등급을 만들지 않는다.
 *  - 최신 발표 연도를 확인하지 못한 선정은 '현재 선정'으로 표시하지 않는다.
 *  - 공식 목록의 전문을 복제하지 않는다. 화면에는 근거 링크와 사실 정보만 둔다.
 */

export type AwardKind = 'michelin_bib' | 'michelin_star' | 'michelin_selected' | 'tabelog_hyakumeiten' | 'tabelog_award'

/** 화면 필터 5개. 미쉐린 셀렉티드는 별도 필터 없이 '전체'에서만 보인다. */
export type AwardFilter = 'all' | 'michelin_bib' | 'michelin_star' | 'tabelog_hyakumeiten' | 'tabelog_award'

export type AwardStatus = 'current' | 'past' | 'unconfirmed'

export type AwardInfo = {
  kind: AwardKind
  filter: AwardFilter | null
  /** 예: 2026 미쉐린 빕 구르망, 2025 타베로그 라멘 WEST 백명점 */
  label: string
  year: number | null
  status: AwardStatus
  category?: string
  rank?: string
  price?: string
}

export type AwardSource = {
  label: string
  url: string
  kind?: string
  claim?: string | null
  publishedAt?: string
}

export const AWARD_FILTERS: readonly { id: AwardFilter; label: string }[] = [
  { id: 'all', label: '전체' },
  { id: 'michelin_bib', label: '미쉐린 빕 구르망' },
  { id: 'michelin_star', label: '미쉐린 스타' },
  { id: 'tabelog_hyakumeiten', label: '타베로그 백명점' },
  { id: 'tabelog_award', label: 'Tabelog Award' },
]

/**
 * 공식 페이지에서 확인한 최신 발표 연도 (2026-11-29 확인).
 * - 미쉐린 가이드 교토·오사카/나라 2026: 2026
 * - 타베로그 백명점: 라멘 2025.12.02, 오코노미야키 2025.09.02, 찻집 2026.06.23
 * - The Tabelog Award 2026: 2026
 * 새 발표가 나오면 이 값만 갱신한다. 데이터의 연도와 다르면 '지난 선정'으로 표시된다.
 */
export const AWARD_CURRENT_YEARS = {
  michelin: 2026,
  tabelogAward: 2026,
  tabelogHyakumeiten: {
    라멘: 2025,
    오코노미야키: 2025,
    찻집: 2026,
  } satisfies Record<string, number>,
} as const

const MICHELIN_KIND_LABEL: Record<'michelin_bib' | 'michelin_star' | 'michelin_selected', string> = {
  michelin_bib: '빕 구르망',
  michelin_star: '스타',
  michelin_selected: '셀렉티드',
}

const FILTER_OF_KIND: Record<AwardKind, AwardFilter | null> = {
  michelin_bib: 'michelin_bib',
  michelin_star: 'michelin_star',
  michelin_selected: null,
  tabelog_hyakumeiten: 'tabelog_hyakumeiten',
  tabelog_award: 'tabelog_award',
}

const TABELOG_CATEGORIES = [
  '라멘', '오코노미야키', '찻집', '카페', '스시', '야키니쿠', '돈카츠', '우동', '소바',
  '야키토리', '덴푸라', '카레', '이자카야', '디저트', '베이커리', '일본 요리',
] as const

const yearOf = (value: string): number | null => {
  const match = value.match(/(?:19|20)\d{2}/)
  return match ? Number(match[0]) : null
}

const priceOf = (value: string): string | undefined => value.match(/[¥￥]{1,4}/)?.[0]

const has = (value: string, pattern: RegExp) => pattern.test(value)

/**
 * 근거 한 줄을 선정 정보로 바꾼다. 선정 근거가 아니면 null.
 * `kind === 'award'` 이거나 문장/URL 에 미쉐린·타베로그 표기가 있을 때만 해석한다.
 */
export function awardOfSource(source: AwardSource): AwardInfo | null {
  const text = [source.label, source.claim].filter(Boolean).join(' ').trim()
  const url = source.url
  const michelin = source.kind === 'award' && (has(text, /미쉐린|미슐랭|michelin/i) || has(url, /michelin/i))
  const tabelog = source.kind === 'award' && (has(text, /타베로그|tabelog/i) || has(url, /tabelog/i))
  if (!michelin && !tabelog) return null

  const year = yearOf(text) ?? yearOf(source.publishedAt ?? '') ?? yearOf(url)
  const price = priceOf(text)

  if (michelin) {
    const bib = has(text, /빕\s*구르망|bib\s*gourmand/i)
    const star = text.match(/([123])\s*스타/) ?? text.match(/([123])\s*star/i)
    const selected = has(text, /셀렉티드|selected/i)
    const kind: 'michelin_bib' | 'michelin_star' | 'michelin_selected' | null =
      bib ? 'michelin_bib' : star ? 'michelin_star' : selected ? 'michelin_selected' : null
    // '미쉐린 가이드에 실렸다'는 언급만 있고 등급이 없으면 셀렉티드로 추정하지 않는다.
    if (!kind) return null
    const rank = bib ? '빕 구르망' : star ? `${star[1]}스타` : '셀렉티드'
    const current = year !== null && year === AWARD_CURRENT_YEARS.michelin
    return {
      kind,
      filter: FILTER_OF_KIND[kind],
      label: `${year ?? ''} 미쉐린 ${MICHELIN_KIND_LABEL[kind] === '스타' ? rank : MICHELIN_KIND_LABEL[kind]}`.trim(),
      year,
      status: current ? 'current' : year === null ? 'unconfirmed' : 'past',
      rank,
      ...(price ? { price } : {}),
    }
  }

  if (has(text, /백명점|百名店|hyakumeiten/i)) {
    const category = TABELOG_CATEGORIES.find(item => text.includes(item))
    const area = text.match(/\b(WEST|EAST|TOKYO|HOKKAIDO|KANAGAWA|AICHI|OSAKA)\b/)?.[1]
    const latest = category ? AWARD_CURRENT_YEARS.tabelogHyakumeiten[category as keyof typeof AWARD_CURRENT_YEARS.tabelogHyakumeiten] : undefined
    const status: AwardStatus = year === null || latest === undefined ? 'unconfirmed' : year === latest ? 'current' : 'past'
    const label = [year, '타베로그', category, area, '백명점'].filter(Boolean).join(' ')
    return {
      kind: 'tabelog_hyakumeiten',
      filter: 'tabelog_hyakumeiten',
      label,
      year,
      status,
      ...(category ? { category } : {}),
      rank: '백명점',
      ...(price ? { price } : {}),
    }
  }

  if (has(text, /tabelog\s*award|the\s*tabelog\s*award|타베로그\s*award/i)) {
    const rank = text.match(/\b(Gold|Silver|Bronze)\b/i)?.[1]
    const normalizedRank = rank ? rank[0].toUpperCase() + rank.slice(1).toLowerCase() : undefined
    const status: AwardStatus = year === null ? 'unconfirmed' : year === AWARD_CURRENT_YEARS.tabelogAward ? 'current' : 'past'
    return {
      kind: 'tabelog_award',
      filter: 'tabelog_award',
      label: [year, 'Tabelog Award', normalizedRank].filter(Boolean).join(' '),
      year,
      status,
      ...(normalizedRank ? { rank: normalizedRank } : {}),
      ...(price ? { price } : {}),
    }
  }

  return null
}

/** 한 장소에 미쉐린·타베로그 선정이 함께 있을 수 있으므로 배열로 돌려준다. */
export function awardsOfSources(sources: readonly AwardSource[]): AwardInfo[] {
  const found = sources.flatMap(source => {
    const award = awardOfSource(source)
    return award ? [award] : []
  })
  const unique = new Map<string, AwardInfo>()
  for (const award of found) {
    const key = `${award.kind}:${award.year ?? ''}:${award.label}`
    if (!unique.has(key)) unique.set(key, award)
  }
  return [...unique.values()].sort((a, b) =>
    Number(b.status === 'current') - Number(a.status === 'current') ||
    (b.year ?? 0) - (a.year ?? 0) ||
    a.label.localeCompare(b.label))
}

export const primaryAward = (awards: readonly AwardInfo[]): AwardInfo | undefined => awards[0]

/** 카드에 보여줄 한 줄. 최신 선정이 아니면 현재 선정처럼 보이지 않게 덧붙인다. */
export function awardReason(awards: readonly AwardInfo[]): string | undefined {
  const first = primaryAward(awards)
  if (!first) return undefined
  if (first.status === 'past') return `${first.label} · 지난 선정`
  if (first.status === 'unconfirmed') return `${first.label} · 최신 선정 미확인`
  return first.label
}

export function awardMatches(awards: readonly AwardInfo[], filter: AwardFilter): boolean {
  if (filter === 'all') return true
  return awards.some(award => award.filter === filter)
}

/** 필터를 적용할 때 쓰는 값. 근거가 없는 선정은 어느 등급 필터에도 넣지 않는다. */
export function awardFilterOfKind(kind: AwardKind): AwardFilter | null {
  return FILTER_OF_KIND[kind]
}

/** 공식 목록 링크. 복제한 명단 대신 원문으로 보낸다. */
export function awardSourceUrl(filter: AwardFilter, city: string): string {
  const region = `${city}-region`
  switch (filter) {
    case 'michelin_bib': return `https://guide.michelin.com/en/jp/${region}/restaurants/bib-gourmand`
    case 'michelin_star': return `https://guide.michelin.com/en/jp/${region}/restaurants`
    case 'tabelog_hyakumeiten': return 'https://award.tabelog.com/hyakumeiten'
    case 'tabelog_award': return 'https://award.tabelog.com/en/restaurants'
    default: return `https://guide.michelin.com/en/jp/${region}/restaurants`
  }
}
