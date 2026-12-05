type Searchable = { city: string; nameKr: string; nameJp: string; category: string; subCategory: string; area: string }

export type GourmetRestaurant = Searchable & {
  id: string; tabelogUrl: string; tabelogScore: number; tabelogReviews?: number; checkedAt: string
  photoUrl?: string; officialUrl?: string; priceLunch?: string; priceDinner?: string; hours?: string
  closedDays?: string; reservation?: string; payment?: string; addressJp?: string; nearestStation?: string
  signatureMenus?: { nameKr?: string; name?: string; priceJpy?: number | null }[]
  awards?: { type: string; year: number; category?: string | null }[]
  snsSources?: { url: string }[]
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
  const optional = ['priceLunch', 'priceDinner', 'hours', 'closedDays', 'reservation', 'payment', 'addressJp', 'nearestStation']
  if (!required.every(key => typeof value[key] === 'string') || !optional.every(key => value[key] === undefined || typeof value[key] === 'string')) return false
  if (!['osaka', 'kyoto', 'nara'].includes(String(value.city)) || typeof value.tabelogScore !== 'number' || !Number.isFinite(value.tabelogScore)) return false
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

const firstYen = (place: GourmetRestaurant) => Number((place.priceLunch || place.priceDinner || '').replace(/[,，]/g, '').match(/\d+/)?.[0] ?? NaN)
const TOURIST_AREA = /난바|도톤보리|우메다|신사이바시|기온|가와라마치|교토역|나라공원|나라마치|긴테쓰나라/
const LOCAL_TABLE: Record<string, string[]> = { osaka: ['분식', '쿠시카츠', '튀김', '면류'], kyoto: ['일본요리', '소바', '우동', '덴푸라', '장어'], nara: ['일본요리', '소바', '우동', '정식'] }
const byReviews = (a: GourmetRestaurant, b: GourmetRestaurant) => (b.tabelogReviews ?? 0) - (a.tabelogReviews ?? 0)
const byScore = (a: GourmetRestaurant, b: GourmetRestaurant) => b.tabelogScore - a.tabelogScore

/** 맛집 탭(현지인·한국인·줄 서는…)에 첨부 맛집을 채우는 규칙. 패키지에 탭 분류가 없어 필드로 근사한다. */
export const GOURMET_TABS: Record<string, { criteria: string; pick: (place: GourmetRestaurant) => boolean; sort: typeof byScore }> = {
  local: { criteria: '리뷰 1,000개 미만 · 타베로그 3.6점 이상', pick: p => (p.tabelogReviews ?? 0) < 1000 && p.tabelogScore >= 3.6, sort: byScore },
  korean: { criteria: '번화가·관광 동선에 있는 리뷰 많은 곳', pick: p => TOURIST_AREA.test(p.area) || !!p.snsSources?.length, sort: byReviews },
  queue: { criteria: '예약 불가 · 리뷰 많은 순', pick: p => /불가/.test(p.reservation ?? ''), sort: byReviews },
  award: { criteria: '타베로그 어워드·백명점 선정 이력 많은 순', pick: p => !!p.awards?.length, sort: (a, b) => (b.awards?.length ?? 0) - (a.awards?.length ?? 0) || byScore(a, b) },
  budget: { criteria: '한 끼 최저 가격대 ¥1,000 이하부터', pick: p => firstYen(p) <= 1000, sort: byScore },
  table: { criteria: '지역 대표 음식 종류', pick: p => (LOCAL_TABLE[p.city] ?? []).includes(p.category), sort: byScore },
}

export function gourmetForTab(items: readonly GourmetRestaurant[], city: string, tab: string, limit = 20): GourmetRestaurant[] {
  const rule = GOURMET_TABS[tab]
  return rule ? items.filter(p => p.city === city && rule.pick(p)).sort(rule.sort).slice(0, limit) : []
}
