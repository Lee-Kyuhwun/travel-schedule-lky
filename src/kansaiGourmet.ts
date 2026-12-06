type Searchable = { city: string; nameKr: string; nameJp: string; category: string; subCategory: string; area: string }

export type GourmetRestaurant = Searchable & {
  id: string; tabelogUrl: string; tabelogScore: number; tabelogReviews?: number; checkedAt: string
  photoUrl?: string; officialUrl?: string; priceLunch?: string; priceDinner?: string; hours?: string
  closedDays?: string; reservation?: string; payment?: string; addressJp?: string; nearestStation?: string
  signatureMenus?: { nameKr?: string; name?: string; priceJpy?: number | null }[]
  awards?: { type: string; year: number; category?: string | null }[]
  snsSources?: { url: string }[]
  // 원본 패키지의 분류: 현지인 추천·숨은 맛집·SNS 인기·가격 등급·추천 이유·장단점
  localRecommended?: boolean; hiddenGem?: boolean; snsPopular?: boolean; priceTier?: string; why?: string; prosCons?: string
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const url = (value: unknown) => {
  if (typeof value !== 'string') return false
  try { return ['http:', 'https:'].includes(new URL(value).protocol) } catch { return false }
}

/** DB JSON은 외부 입력이므로 렌더링과 링크 사용 전에 필요한 필드를 검증한다. */
export function isGourmetRestaurant(value: unknown): value is GourmetRestaurant {
  if (!record(value)) return false
  const required = ['id', 'city', 'nameKr', 'nameJp', 'category', 'subCategory', 'area', 'checkedAt']
  const optional = ['priceLunch', 'priceDinner', 'hours', 'closedDays', 'reservation', 'payment', 'addressJp', 'nearestStation', 'priceTier', 'why', 'prosCons']
  if (!required.every(key => typeof value[key] === 'string') || !optional.every(key => value[key] === undefined || typeof value[key] === 'string')) return false
  if (!['osaka', 'kyoto', 'nara'].includes(String(value.city)) || typeof value.tabelogScore !== 'number' || !Number.isFinite(value.tabelogScore)) return false
  if (!['localRecommended', 'hiddenGem', 'snsPopular'].every(key => value[key] === undefined || typeof value[key] === 'boolean')) return false
  if (value.tabelogReviews !== undefined && (typeof value.tabelogReviews !== 'number' || !Number.isFinite(value.tabelogReviews))) return false
  if (typeof value.tabelogUrl !== 'string' || !/^https:\/\/tabelog\.com\//.test(value.tabelogUrl)) return false
  if (!['photoUrl', 'officialUrl'].every(key => value[key] === undefined || url(value[key]))) return false
  if (value.signatureMenus !== undefined && (!Array.isArray(value.signatureMenus) || !value.signatureMenus.every(menu => record(menu) && (typeof menu.nameKr === 'string' || typeof menu.name === 'string') && (menu.priceJpy == null || typeof menu.priceJpy === 'number')))) return false
  if (value.awards !== undefined && (!Array.isArray(value.awards) || !value.awards.every(award => record(award) && typeof award.type === 'string' && typeof award.year === 'number' && (award.category == null || typeof award.category === 'string')))) return false
  return value.snsSources === undefined || (Array.isArray(value.snsSources) && value.snsSources.every(source => record(source) && url(source.url)))
}

export function filterGourmet<T extends Searchable>(items: readonly T[], city: string, category: string, query: string): T[] {
  const term = query.trim().normalize('NFKC').toLocaleLowerCase()
  return items.filter(item => item.city === city
    && (!category || `${item.category} ${item.subCategory}`.includes(category))
    && (!term || [item.nameKr, item.nameJp, item.area, item.category, item.subCategory]
      .some(value => value.normalize('NFKC').toLocaleLowerCase().includes(term))))
}

const LOCAL_TABLE: Record<string, string[]> = { osaka: ['분식', '쿠시카츠', '튀김', '면류'], kyoto: ['일본요리', '소바', '우동', '덴푸라', '장어'], nara: ['일본요리', '소바', '우동', '정식'] }
const byReviews = (a: GourmetRestaurant, b: GourmetRestaurant) => (b.tabelogReviews ?? 0) - (a.tabelogReviews ?? 0)
const byScore = (a: GourmetRestaurant, b: GourmetRestaurant) => b.tabelogScore - a.tabelogScore
// 장단점 문구의 '단점' 부분에 대기·줄 언급이 있으면 줄 서는 맛집이다.
const waits = (p: GourmetRestaurant) => /대기|줄|웨이팅|행렬/.test(p.prosCons?.split('단점')[1] ?? '')

/** 맛집 탭을 원본 패키지의 분류 필드로 채운다. 한국인 여행객 탭은 이 자료에 분류가 없어 탐닉 자료로 따로 채운다. */
export const GOURMET_TABS: Record<string, { label: string; criteria: string; pick: (place: GourmetRestaurant) => boolean; sort: typeof byScore }> = {
  local: { label: '현지인 추천', criteria: '패키지 분류 · 현지인 추천(localRecommended)', pick: p => p.localRecommended === true, sort: byScore },
  queue: { label: '줄 서는 맛집', criteria: '패키지 장단점에 대기·줄 언급', pick: waits, sort: byReviews },
  award: { label: '미쉐린·타베로그 선정', criteria: '타베로그 어워드·백명점 선정 이력 많은 순', pick: p => !!p.awards?.length, sort: (a, b) => (b.awards?.length ?? 0) - (a.awards?.length ?? 0) || byScore(a, b) },
  budget: { label: '가성비', criteria: '패키지 가격 등급 · 초가성비(¥1,000 이하)·가성비(¥2,000 이하)', pick: p => p.priceTier === '초가성비' || p.priceTier === '가성비', sort: byScore },
  table: { label: '식 한 끼', criteria: '지역 대표 음식 종류', pick: p => (LOCAL_TABLE[p.city] ?? []).includes(p.category), sort: byScore },
}

export function gourmetForTab(items: readonly GourmetRestaurant[], city: string, tab: string, limit = Infinity): GourmetRestaurant[] {
  const rule = GOURMET_TABS[tab]
  return rule ? items.filter(p => p.city === city && rule.pick(p)).sort(rule.sort).slice(0, limit) : []
}
