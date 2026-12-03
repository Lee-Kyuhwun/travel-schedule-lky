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
