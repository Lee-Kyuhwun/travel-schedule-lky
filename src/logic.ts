/**
 * @file logic.ts — 순수 도메인 로직과 데이터 모델 (여행·일차·숙소·항공·가계부·쇼핑·보관함)
 *
 * 역할: 화면(DOM)에 의존하지 않는 계산만 모아 둔 모듈. 그래서 브라우저 없이 `node --test` 로 바로 검증한다.
 * 의존성: 없음(다른 모듈을 import 하지 않는다). 이 파일이 프로젝트의 "도메인 계층" 최하단이다.
 * 데이터 흐름: UI(Editor/Sheet/App) → 이 파일의 함수 → 결과를 상태(AppState)에 반영 → DB 저장(src/lib/db.ts).
 * Java 대응: 엔티티/DTO(record) + 도메인 서비스의 정적 유틸 모음. JPA 엔티티가 아니라 "화면과 DB 사이의 순수 모델"이다.
 * 학습 문법: type 별칭, 문자열 리터럴 유니온(=`Cat`), 제네릭 없는 배열 타입, 판별 유니온(`Item`), 구조 분해, map/filter/find/some/reduce, 구조적 타이핑.
 */

// 순수 데이터 모델 + 로직. DOM 의존이 없어 `node --test`로 바로 실행 가능.

// LatLng: 위경도 값 객체 (Java record LatLng(double lat, double lng))
export type LatLng = { lat: number; lng: number }
// Bounds: 지도 화면의 사각 범위 DTO
export type Bounds = { north: number; south: number; east: number; west: number }
/** 지도가 현재 보여주는 영역. 주변 검색은 중심 + 반경을 사용. */
// View: 현재 지도 상태(중심 + 반경 + 범위) DTO
export type View = { center: LatLng; radius: number; bounds: Bounds }


// 사올 것 (쇼핑) 항목: 나중에 수량을 붙일 수 잇게 분리 
// 타입선언 (컴파일 후 사라짐)
export type ShopPriceMode = 'included' | 'excluded'
export type ShopItem = {
  // id: 행 식별자, text: 품목 이름, done: 담았는지(샀는지) 여부
  id: string; text: string; done: boolean; qty?: number
  // image: data URL(사용자 사진), https URL, 또는 앱이 소유한 /convini/*.jpg 경로. 없으면 아이콘
  image?: string
  /** 1엔 단위 정수. priceMode 가 없으면 세금 포함가로 본다. */
  price?: number
  /** included = 세금 포함가, excluded = 세금 제외가 */
  priceMode?: ShopPriceMode
  /** 소비세율(%). 10·8 또는 직접 입력. 없으면 10%로 계산한다. */
  taxRate?: number
  /** true = 면세 가능, false = 면세 제외, 없으면 미확인(예상 계산) */
  taxFree?: boolean
  /** 통합 면세 카운터 이름. 같은 카운터·같은 날짜면 매장이 달라도 합산한다. */
  taxFreeCounter?: string
  /** 구매 예정 매장. 같은 매장·같은 날짜끼리 ¥5,000 기준을 판정한다. */
  store?: string
  /** 구매 날짜(YYYY-MM-DD). 없으면 같은 날짜 여부를 확인할 수 없어 예상으로 표시한다. */
  purchasedOn?: string
  /** 색상·사이즈·품번·요청 사항 등 자유 메모 */
  memo?: string
  /** 상품 정보를 확인한 원본 페이지(https). 편의점 도감에서 자동 입력한다. */
  sourceUrl?: string
  /** 원본 페이지 표시 이름. 예: 세븐일레븐 공식 상품 페이지 */
  sourceLabel?: string
  /** 현지에서 먹을 상품(eat)인지 한국에 가져올 상품(bring)인지. 미지정 가능. */
  useFor?: 'eat' | 'bring'
  /** 환급 대행 수수료(세액 기준 %). 없으면 0으로 계산한다. */
  refundFeePct?: number
}

/** 일본 면세 기준: 동일 매장·동일 날짜의 세금 제외 합계 ¥5,000 이상. */
export const TAX_FREE_MIN = 5000

/** 한 쇼핑 항목의 금액. 모든 값은 1엔 단위 정수다. */
export type ShopAmount = {
  /** 세금 포함 판매가 × 수량 */
  gross: number
  /** 세금 제외가 × 수량 */
  net: number
  /** 소비세 상당액 × 수량 */
  tax: number
  /** 환급 수수료(세액 기준) */
  fee: number
  /** 수수료를 뺀 실수령 환급액 */
  refund: number
}

// qty: 1~999 정수. 잘못된 값은 1로 본다.
const shopQty = (v: number | undefined) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(Math.round(v), 1), 999) : 1

// rate: 0~100 사이로 제한. 없거나 잘못되면 10%.
const shopRate = (v: number | undefined) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(v, 0), 100) : 10

/**
 * 세금 포함가에서 세액을 역산한다 (세금 포함가 × 100/(100+세율)).
 * 세금 포함가에서 10%를 그대로 빼면 안 된다. 1엔 미만은 버려 gross = net + tax 를 유지한다.
 * 세금 제외가를 입력하면 세액 = 세전가 × 세율/100 을 버림해 gross 를 만든다.
 */
export function shopAmount(item: ShopItem): ShopAmount | null {
  // 가격이 없거나 잘못된 값이면 금액 계산에서 제외한다 (목록에는 남는다).
  if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0) return null
  const unit = Math.round(item.price)
  const qty = shopQty(item.qty)
  const rate = shopRate(item.taxRate)
  // 세금 제외가 입력: 세액을 먼저 버림한 뒤 포함가를 만든다.
  const netUnit = item.priceMode === 'excluded' ? unit : Math.floor((unit * 100) / (100 + rate))
  const grossUnit = item.priceMode === 'excluded' ? unit + Math.floor((unit * rate) / 100) : unit
  const gross = grossUnit * qty
  const net = netUnit * qty
  const tax = gross - net
  const feePct = typeof item.refundFeePct === 'number' && Number.isFinite(item.refundFeePct)
    ? Math.min(Math.max(item.refundFeePct, 0), 100) : 0
  // 수수료도 1엔 미만을 버려 실제 환급보다 커지지 않게 한다.
  const fee = Math.floor((tax * feePct) / 100)
  return { gross, net, tax, fee, refund: tax - fee }
}

/** 매장·날짜 묶음의 면세 판정 상태. unknown 은 매장/날짜/가격 정보가 부족한 경우. */
export type ShopGroupStatus = 'met' | 'short' | 'unknown' | 'ineligible'

/** 같은 매장·같은 날짜(또는 같은 통합 카운터)의 쇼핑 묶음. */
export type ShopGroup = {
  key: string
  label: string
  storeNames: string[]
  counter?: string
  date?: string
  items: ShopItem[]
  gross: number
  net: number
  /** 면세 대상(면세 제외가 아닌) 항목의 세액 합계. 기준 미달이어도 잠재 환급액으로 쓴다. */
  tax: number
  fee: number
  /** 기준 충족 시에만 계산한 실수령 환급액. 미달·미확인이면 0. */
  refund: number
  /** 면세 판정에 쓰는 세전 합계 (면세 제외 상품은 빼고 계산) */
  eligibleNet: number
  shortfall: number
  status: ShopGroupStatus
  /** 매장과 날짜가 모두 확인되어 실제 기준을 적용할 수 있는지 */
  canClaim: boolean
  /** 면세 가능 여부가 미확인이라 예상치인지 */
  estimated: boolean
  excludedCount: number
  /** 가격이 입력된 항목 수. 0이면 면세 제외가 아니라 가격 미입력이다. */
  pricedCount: number
}

/** 쇼핑 전체 예산 요약. 파생 금액은 저장하지 않고 매번 원본에서 계산한다. */
export type ShopSummary = {
  qty: number
  kinds: number
  gross: number
  net: number
  /** 기준을 충족한 묶음의 세액 합계 (수수료 차감 전) */
  tax: number
  fee: number
  /** 수수료를 뺀 실수령 환급액 */
  refund: number
  afterRefund: number
  done: number
  planned: number
  /** 매장·날짜가 확인되지 않아 아직 합산하지 않은 잠재 환급액 */
  pendingTax: number
  /** 미확인 묶음의 잠재 환급액에서 수수료를 뺀 실수령 예상 */
  pendingRefund: number
  groups: ShopGroup[]
  estimated: boolean
}

// 매장/카운터 이름 비교용 정규화 (대소문자·앞뒤 공백 무시)
const shopKey = (s: string) => s.trim().toLocaleLowerCase()

/**
 * 쇼핑 목록을 매장·날짜별로 묶고 ¥5,000 기준을 판정한다.
 * - 통합 면세 카운터가 있으면 매장이 달라도 같은 카운터·같은 날짜끼리 합산한다.
 * - 매장이나 날짜가 없으면 실제 환급으로 단정하지 않고 unknown(예상·확인 필요)으로 둔다.
 * - 여러 매장 금액을 임의로 합산하지 않는다.
 */
export function shopGroups(list: ShopItem[]): ShopGroup[] {
  const map = new Map<string, ShopItem[]>()
  for (const item of list) {
    const counter = item.taxFreeCounter?.trim()
    const store = item.store?.trim()
    const date = item.purchasedOn
    // 카운터 > 매장 > 매장 미지정 순으로 묶는다. 날짜가 다르면 항상 별도 묶음.
    const key = counter
      ? `counter:${shopKey(counter)}|${date ?? ''}`
      : store ? `store:${shopKey(store)}|${date ?? ''}` : `none|${date ?? ''}`
    const rows = map.get(key)
    if (rows) rows.push(item)
    else map.set(key, [item])
  }

  const groups: ShopGroup[] = []
  for (const [key, items] of map) {
    const counter = items.find(x => x.taxFreeCounter?.trim())?.taxFreeCounter?.trim()
    const storeNames = [...new Set(items.map(x => x.store?.trim()).filter((x): x is string => !!x))]
    const date = items.find(x => x.purchasedOn)?.purchasedOn
    // 가격이 있는 항목만 금액을 더한다. 면세 제외 상품은 기준 합계에서 뺀다.
    const amounts = items.map(x => ({ item: x, amount: shopAmount(x) })).filter((x): x is { item: ShopItem; amount: ShopAmount } => !!x.amount)
    const eligible = amounts.filter(x => x.item.taxFree !== false)
    const gross = amounts.reduce((s, x) => s + x.amount.gross, 0)
    const net = amounts.reduce((s, x) => s + x.amount.net, 0)
    const eligibleNet = eligible.reduce((s, x) => s + x.amount.net, 0)
    const tax = eligible.reduce((s, x) => s + x.amount.tax, 0)
    const fee = eligible.reduce((s, x) => s + x.amount.fee, 0)
    const hasStore = !!counter || storeNames.length > 0
    const hasEligible = eligible.length > 0
    const status: ShopGroupStatus = !hasEligible ? 'ineligible'
      : !hasStore || !date ? 'unknown'
        : eligibleNet >= TAX_FREE_MIN ? 'met' : 'short'
    const canClaim = status === 'met'
    groups.push({
      key, label: counter ? `통합 면세 카운터 · ${counter}` : storeNames[0] ?? '매장 미지정',
      storeNames, ...(counter ? { counter } : {}), ...(date ? { date } : {}), items,
      gross, net, tax, fee, refund: canClaim ? tax - fee : 0,
      eligibleNet, shortfall: hasEligible ? Math.max(0, TAX_FREE_MIN - eligibleNet) : 0,
      status, canClaim, estimated: eligible.some(x => x.item.taxFree === undefined),
      excludedCount: items.filter(x => x.taxFree === false).length, pricedCount: amounts.length,
    })
  }

  // 매장 묶음 → 통합 카운터 → 매장 미지정, 같은 순위에서는 이름·날짜순.
  const rank = (g: ShopGroup) => g.key.startsWith('none|') ? 2 : g.counter ? 1 : 0
  return groups.sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label, 'ko') || (a.date ?? '').localeCompare(b.date ?? ''))
}

/** 전체 수량·결제·환급·완료/예정 금액을 한 번에 계산한다. */
export function shopSummary(list: ShopItem[]): ShopSummary {
  const groups = shopGroups(list)
  const gross = groups.reduce((s, g) => s + g.gross, 0)
  const net = groups.reduce((s, g) => s + g.net, 0)
  const met = groups.filter(g => g.status === 'met')
  const tax = met.reduce((s, g) => s + g.tax, 0)
  const fee = met.reduce((s, g) => s + g.fee, 0)
  const refund = met.reduce((s, g) => s + g.refund, 0)
  // 매장/날짜 미확인 묶음은 합산하지 않고 "확인 필요"로만 보여준다.
  const unknown = groups.filter(g => g.status === 'unknown')
  const pendingTax = unknown.reduce((s, g) => s + g.tax, 0)
  const pendingRefund = unknown.reduce((s, g) => s + g.tax - g.fee, 0)
  const done = list.reduce((s, x) => s + (x.done ? shopAmount(x)?.gross ?? 0 : 0), 0)
  return {
    qty: list.reduce((s, x) => s + shopQty(x.qty), 0), kinds: list.length, gross, net, tax, fee, refund,
    afterRefund: gross - refund, done, planned: gross - done, pendingTax, pendingRefund, groups,
    estimated: met.some(g => g.estimated),
  }
}

// Cat: 문자열 유니온 타입 = Java enum (이 8개 값만 허용)
export type Cat = 'restaurant' | 'cafe' | 'bar' | 'bakery' | 'shopping' | 'supermarket' | 'sight' | 'lodging' | 'airport'
/**
 * 음식 종류(아이콘 분류). Cat 과 별개로, restaurant 안에서 라멘·초밥·버거를 나눈다.
 * Google 이 주는 세부 타입(ramen_restaurant, sushi_restaurant …)에서 판정한다.
 */
export type Cuisine = 'ramen' | 'sushi' | 'rice' | 'burger' | 'pizza' | 'fish' | 'bbq' | 'dessert' | 'coffee' | 'beer' | 'bread' | 'other'
/**
 * `types`는 Google Places(New) 장소 유형; `food` 카테고리는 평점순 정렬 + 일본에서는 타베로그 링크 제공.
 * `hidden` 카테고리는 지도에 칩이 없음: 숙소는 전용 탭에서, 공항은 이름 검색으로 추가.
 */
// CATS: 카테고리 설정 상수 목록 (List<CatConfig> 상수, "?"는 선택 필드 = nullable)
export const CATS: { id: Cat; label: string; find: string; types: string[]; food: boolean; hidden?: true }[] = [
  // 음식점 카테고리 정의 (객체 리터럴 = 생성자 없이 만든 DTO 인스턴스)
  { id: 'restaurant', label: '음식점', find: '맛집', types: ['restaurant'], food: true },
  // 카페 카테고리 정의
  { id: 'cafe', label: '카페', find: '카페', types: ['cafe', 'coffee_shop'], food: true },
  // 술집 카테고리 정의
  { id: 'bar', label: '술집', find: '술집', types: ['bar', 'pub'], food: true },
  // 빵집 카테고리 정의 (빵·페이스트리 계열 매장까지 함께 조회)
  { id: 'bakery', label: '빵집', find: '빵집', types: ['bakery', 'bagel_shop', 'donut_shop', 'pastry_shop', 'cake_shop', 'confectionery'], food: true },
  // 쇼핑 카테고리 정의: 백화점·몰만이 아니라 옷·신발·전자제품 같은 개별 상점도 포함 (food=false)
  { id: 'shopping', label: '쇼핑', find: '쇼핑', types: ['department_store', 'shopping_mall', 'market', 'clothing_store', 'shoe_store', 'sportswear_store', 'sporting_goods_store', 'electronics_store', 'book_store', 'cosmetics_store', 'gift_shop', 'toy_store', 'home_goods_store', 'furniture_store', 'jewelry_store', 'discount_store', 'store'], food: false },
  // 마트 카테고리 정의 (슈퍼마켓·편의점, food=false)
  { id: 'supermarket', label: '마트', find: '마트', types: ['supermarket', 'grocery_store', 'discount_supermarket', 'hypermarket', 'convenience_store'], food: false },
  // 관광 카테고리 정의
  { id: 'sight', label: '관광', find: '관광지', types: ['tourist_attraction'], food: false },
  // 숙소 카테고리 정의 (hidden: 지도 칩 숨김)
  { id: 'lodging', label: '숙소', find: '숙소', types: ['lodging'], food: false, hidden: true },
  // 공항 카테고리 정의
  { id: 'airport', label: '공항', find: '공항', types: ['airport'], food: false, hidden: true },
]
// catOf: id로 카테고리 조회. 화살표 함수=람다, find=Stream.filter().findFirst(), 없으면 undefined(=null)
export const catOf = (id?: Cat) => CATS.find(c => c.id === id)

/**
 * 런타임 전용 장소 데이터. 저장/내보내기 금지: Google 콘텐츠(이름, 주소,
 * 평점, 좌표)는 여행을 열 때마다 place ID로 다시 조회.
 */
// PlaceInfo: 런타임에만 존재하는 장소 DTO (DB에 저장 안 함)
export type PlaceInfo = {
  // id/이름/주소/좌표 (필수 필드)
  id: string; name: string; address: string; lat: number; lng: number
  // cat/rating/ratingCount는 "?" 선택 필드 = null 가능
  cat?: Cat; rating?: number; ratingCount?: number
  // cuisine: 음식점·카페·술집·빵집일 때만 채우는 세부 음식 종류 (아이콘 선택에 쓴다)
  cuisine?: Cuisine
  /** Google types·이름에서 확인된 음식 종류의 한국어 표시. 확인 불가면 넣지 않는다. */
  cuisineLabel?: string
  // source는 문자열 리터럴 타입 (항상 "google"만 가능)
  source: 'google'; country?: string; area?: string
  /** true면 DB·자체 추천의 이름/좌표만으로 만든 최소 정보. 평점·사진은 아직 조회하지 않았다. */
  minimal?: true
  // gist: 구글 Gemini 후기 요약 (지도 카드와 목록 카드에서 함께 보여준다)
  gist?: { text: string; note?: string }
  /** 검색 시점의 현재 영업 여부. Google 콘텐츠라 DB에 저장하지 않고 런타임 검색 캐시에만 둔다. */
  openNow?: boolean
  /** Google 영업 상태: 'closed' 폐업, 'temp' 임시 휴업. 정상 영업이면 생략. 런타임 전용. */
  status?: 'closed' | 'temp'
  /** Google 장소 타입(예: ramen_restaurant). 음식 종류 일치 판정용, 런타임 전용. */
  types?: string[]
  /** 이 장소의 검증된 타베로그 페이지를 알 때만 설정. */
  // tabelogUrl: 검증된 타베로그 URL이 있을 때만 채움
  tabelogUrl?: string
}

/**
 * Google currentOpeningHours.periods 중 지금 열려 있는지 계산한다.
 * openNow 필드가 JS SDK 타입에 없어 periods·UTC 오프셋으로 로컬 계산한다.
 * periods/offset 이 없으면 영업 여부를 알 수 없으므로 undefined 를 반환한다.
 */
export type OpenPeriod = {
  open: { day: number; hour: number; minute: number }
  close: { day: number; hour: number; minute: number } | null
}
export function isOpenNow(periods: OpenPeriod[] | null | undefined, utcOffsetMinutes: number | null | undefined, now = Date.now()): boolean | undefined {
  if (!periods?.length || utcOffsetMinutes == null || !Number.isFinite(utcOffsetMinutes)) return undefined
  // 장소 현지 시각(UTC 오프셋 적용)의 요일과 분
  const local = new Date(now + utcOffsetMinutes * 60_000)
  const weekMinute = local.getUTCDay() * 1440 + local.getUTCHours() * 60 + local.getUTCMinutes()
  const atMinute = (p: { day: number; hour: number; minute: number }) => p.day * 1440 + p.hour * 60 + p.minute
  for (const period of periods) {
    const open = atMinute(period.open)
    // close null은 24시간 영업으로 본다. close가 open보다 이르면 다음 주기로 넘어간다.
    let close = period.close ? atMinute(period.close) : open + 1440
    if (close <= open) close += 7 * 1440
    // 주간 경계(일요일 0시)를 넘는 구간도 잡기 위해 인접 주를 함께 검사한다.
    for (const shift of [-7 * 1440, 0, 7 * 1440]) {
      const t = weekMinute + shift
      if (t >= open && t < close) return true
    }
  }
  return false
}

// ---- 저장 모델: place ID + 사용자가 입력한 것만, 그 외 없음 ----
// PlaceRef: 장소 ID + 사용자 별칭(선택)만 저장하는 참조 DTO
export type PlaceRef = { placeId: string; alias?: string; note?: string }
// Collection: 보관함 장소를 묶는 사용자 정의 폴더 (placeIds 는 보관함에 있는 장소만)
export type Collection = { id: string; name: string; placeIds: string[] }
// Item: 유니온 타입 = sealed interface (place 또는 memo 중 하나)
export type Item =
  // kind가 "place"인 변형 (판별자 kind로 구분, instanceof 대신 사용)
  | { id: string; kind: 'place'; placeId: string; alias?: string; time?: string; stay?: number; memo?: string } // stay = 예상 체류 시간(분)
  // kind가 "memo"인 변형
  | { id: string; kind: 'memo'; text: string }
// Flight: 항공편 DTO (날짜/시각은 문자열로 보관)
export type Flight = { id: string; no: string; from: string; depDate: string; depTime: string; to: string; arrDate: string; arrTime: string }
// Stay: 숙소 DTO
// days: 이 숙소를 표시할 일차(0부터). 비어 있으면 체크인~체크아웃 범위로 계산한다(예전 데이터 호환).
export type Stay = { id: string; placeId: string; alias?: string; checkIn: string; checkOut: string; days?: number[] }
// Check: 준비물 체크리스트 항목 DTO
export type Check = { id: string; text: string; done: boolean }
// Expense: 가계부 항목 DTO
export type Expense = { id: string; date: string; title: string; amount: number; currency: string }
// Trip: 여행 DTO (Item[][] = List<List<Item>>, 일차별 일정)
export type Trip = {
  id: string; name: string; city: string; country?: string; start: string; end: string
  // days/flights/stays 등 하위 컬렉션 (T[] = List<T>)
  days: Item[][]; flights: Flight[]; stays: Stay[]; checklist: Check[]; expenses: Expense[]; shopping: ShopItem[]
}
// AppState: 앱 전체 저장 상태 (루트 DTO), version은 리터럴 2 고정
export type AppState = { version: 2; trips: Trip[]; vault: PlaceRef[]; collections: Collection[]; lastTripId?: string }

// DAY_COLORS: 일차별 색상 상수 배열 (static final List<String>)
// 일차 구분 색: 지도 핀·타임라인 데이터 시각화 전용 팔레트. design-tokens.css 의 파랑·틸·슬레이트 범위 안에서만 고른다.
export const DAY_COLORS = ['#1e40af', '#0369a1', '#0f766e', '#475569', '#1d4ed8', '#0e7490', '#334155']
// uid: 랜덤 8자리 id 생성 (36진수 문자열 변환 후 잘라냄, UUID 대용)
export const uid = (): string => crypto.randomUUID() // DB 기본키가 UUID 이므로 (Java 의 UUID.randomUUID())

// ---- 날짜 (ISO yyyy-mm-dd, UTC로 계산해 서머타임이 하루를 밀지 않음) ----
// D: ISO 날짜 문자열을 UTC 자정 Date로 변환 (LocalDate.parse 대용, 모듈 내부 전용=private)
const D = (iso: string) => new Date(iso + 'T00:00:00Z')
// isDate: 타입 가드 함수. 형식(정규식) + 유효 날짜 검사 후 true면 s를 string으로 간주
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(D(s).getTime())
// addDays: 날짜에 n일 더하기 (864e5 = 하루 밀리초, LocalDate.plusDays)
export const addDays = (iso: string, n: number) => new Date(D(iso).getTime() + n * 864e5).toISOString().slice(0, 10)
/** 양 끝 포함: 12.11 ~ 12.13은 3일. */
// dayCount: 시작~종료 일수 계산 (ChronoUnit.DAYS.between + 1)
export const dayCount = (start: string, end: string) => Math.round((D(end).getTime() - D(start).getTime()) / 864e5) + 1
// fmtDay: "월.일/요일" 포맷 (DateTimeFormatter 대용)
export const fmtDay = (iso: string) => {
  // UTC 기준 Date 객체 생성
  const d = D(iso)
  // 템플릿 리터럴(`${}`) = String.format, 문자열도 배열처럼 인덱스 접근 가능
  return `${d.getUTCMonth() + 1}.${d.getUTCDate()}/${'일월화수목금토'[d.getUTCDay()]}`
}
// fmtPeriod: 기간 문자열 포맷 ("-"를 "."로 치환, 같은 해면 종료일의 연도 생략)
export const fmtPeriod = (s: string, e: string) =>
  `${s.replaceAll('-', '.')} - ${(s.slice(0, 4) === e.slice(0, 4) ? e.slice(5) : e).replaceAll('-', '.')}`

// ---- distance ----
// distance: 하버사인 공식으로 두 좌표 간 거리(m) 계산 (일반 함수 선언)
export function distance(a: LatLng, b: LatLng) {
  // R=지구 반지름(m), r=도→라디안 변환 계수 (const = final)
  const R = 6371000, r = Math.PI / 180
  // 하버사인 중간값 h 계산 (** = Math.pow)
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2
  // 최종 거리 = 2R·asin(√h)
  return 2 * R * Math.asin(Math.sqrt(h))
}
// fmtDist: 거리를 "직선 750m"/"직선 2.4km"로 포맷
export function fmtDist(m: number) {
  // 10m 단위로 반올림
  const r = Math.round(m / 10) * 10
  // 1km 미만이면 m, 아니면 km(소수 1자리)로 표기
  return r < 1000 ? `직선 ${r}m` : `직선 ${(m / 1000).toFixed(1)}km`
}
/** 보이는 지도 안에 들어가는 검색 반경(짧은 변의 절반), Places API 제한 범위 내. */
// viewOf: 지도 범위로부터 검색 반경을 계산해 View 생성
export function viewOf(bounds: Bounds, center: LatLng): View {
  // 지도 세로 길이(m)
  const h = distance({ lat: bounds.south, lng: center.lng }, { lat: bounds.north, lng: center.lng })
  // 지도 가로 길이(m)
  const w = distance({ lat: center.lat, lng: bounds.west }, { lat: center.lat, lng: bounds.east })
  // 반경 = 짧은 변의 절반, 50m~50km로 clamp (Places API 제한)
  return { center, bounds, radius: Math.min(Math.max(Math.min(h, w) / 2, 50), 50000) }
}

/** 항목을 좌표로 변환(런타임 장소 캐시 사용); 메모/미조회 장소는 null. */
// Coord: Item → 좌표(없으면 null)로 바꾸는 함수 타입 = Function<Item, LatLng> (함수형 인터페이스)
export type Coord = (it: Item) => LatLng | null
// Leg: 이전 지점 → 현재 지점 구간 정보 DTO
export type Leg = { from: number; to: number; meters: number }
/** legs[i] = 직전 좌표 보유 장소(인덱스 `from`)에서 items[i]까지의 직선. 메모는 건너뜀. */
// legs: 각 항목마다 직전 좌표 항목까지의 구간 계산 (리턴 타입 Leg|null = Leg nullable)
export function legs(items: Item[], coord: Coord): (Leg | null)[] {
  // prev: 직전에 좌표가 있던 항목의 인덱스 (let = 재할당 가능한 변수)
  let prev = -1
  // items.map((it,i)=>...) = stream().map() (인덱스도 함께 받음)
  return items.map((it, i) => {
    // 현재 항목의 좌표 조회
    const c = coord(it)
    // 좌표 없으면(메모 등) 구간 없음 -> null
    if (!c) return null
    // 직전 지점이 있으면 구간 객체 생성 ("!"는 non-null 단언, 컴파일러에게 null 아님을 보증)
    const leg = prev >= 0 ? { from: prev, to: i, meters: distance(coord(items[prev])!, c) } : null
    // 현재 인덱스를 직전 지점으로 갱신
    prev = i
    // 구간(또는 null) 반환
    return leg
  })
}
// routeLength: 구간 거리 합계. reduce = Stream.reduce(0, 합산), l?.meters ?? 0 = null-safe + Optional.orElse(0)
export const routeLength = (items: Item[], coord: Coord) => legs(items, coord).reduce((s, l) => s + (l?.meters ?? 0), 0)

/**
 * 첫 장소에서 시작하는 최근접 이웃 방식 제안. 시간 지정 장소, 메모,
 * 미조회 장소는 제자리 유지. 바뀌는 게 없으면 null 반환.
 * ponytail: 탐욕적 최근접 이웃이라 최적은 아님; 하루 수십 곳이면 2-opt로 교체.
 */
// suggestOrder: 최근접 이웃 방식으로 방문 순서 제안, 변경 없으면 null
export function suggestOrder(items: Item[], coord: Coord): Item[] | null {
  // 좌표가 있는 첫 항목의 인덱스 (findIndex = indexOf 조건 버전, 없으면 -1)
  const first = items.findIndex(it => coord(it))
  // 좌표 있는 항목이 없으면 제안 불가
  if (first < 0) return null
  // free: 재배치 가능 여부 판정 람다 (첫 항목, 좌표없음, 시간 지정 장소는 제외; !! = boolean 변환)
  const free = (it: Item, i: number) => i !== first && !!coord(it) && !(it.kind === 'place' && it.time)
  // pool: 재배치 대상 항목들 (Stream.filter)
  const pool = items.filter(free)
  // cur: 현재 위치 (첫 항목 좌표에서 시작)
  let cur = coord(items[first])!
  // out: 슬롯을 순회하며 새 순서 구성
  const out = items.map((it, i) => {
    // 재배치 대상 슬롯이면
    if (free(it, i)) {
      // pool에서 현재 위치와 가장 가까운 항목의 인덱스(best)를 찾음
      let best = 0
      // 가장 가까운 항목을 pool에서 꺼내(splice=remove) 이 슬롯에 배치
      pool.forEach((p, k) => { if (distance(cur, coord(p)!) < distance(cur, coord(pool[best])!)) best = k })
      it = pool.splice(best, 1)[0]
    // 현재 위치 갱신 (좌표 없으면 유지, ?? = Optional.orElse)
    }
    // 배치된 항목 반환
    cur = coord(it) ?? cur
    return it
  // 하나라도 순서가 바뀌었으면(some=anyMatch) out 반환, 아니면 null
  })
  return out.some((it, i) => it.id !== items[i].id) ? out : null
}

/** Google Maps 길찾기 URL. 텍스트 + place ID를 함께 써서 같은 체인의 지점을 구분. */
// Stop: LatLng에 이름/placeId를 합친 타입 (교차 타입 = 상속/필드 합성)
export type Stop = LatLng & { name?: string; placeId?: string }
// dirUrl: 구글 지도 길찾기 URL 생성
export function dirUrl(a: Stop, b: Stop) {
  // part: 출발/도착 쿼리 문자열 조각 생성 헬퍼 (중첩 람다)
  const part = (key: 'origin' | 'destination', s: Stop) =>
    // 이름(없으면 좌표)을 URL 인코딩, placeId 있으면 추가 (URLEncoder.encode 대응)
    `&${key}=${encodeURIComponent(s.name ?? `${s.lat},${s.lng}`)}` + (s.placeId ? `&${key}_place_id=${encodeURIComponent(s.placeId)}` : '')
  // 기본 URL + 출발 + 도착 이어붙이기
  return 'https://www.google.com/maps/dir/?api=1' + part('origin', a) + part('destination', b)
}

// ---- 탐색 결과 ----
/** 음식 카테고리: 평점 내림차순, 평가 수 내림차순, 평점 없음은 맨 뒤. 나머지는 제공자 순서 유지. */
// sortResults: 음식 카테고리만 평점 내림차순 → 평가 수 내림차순 정렬
export function sortResults(list: PlaceInfo[], cat: Cat): PlaceInfo[] {
  // 음식 카테고리가 아니면 원본 그대로 반환
  if (!catOf(cat)?.food) return list
  // [...list] = 복사본 생성 후 sort (원본 불변, new ArrayList<>(list))
  return [...list].sort((a, b) =>
    // Comparator.comparing().thenComparing() 대용: 평점 없음은 -1로 취급해 뒤로, || 로 동률이면 다음 기준
    (b.rating ?? -1) - (a.rating ?? -1) || (b.ratingCount ?? 0) - (a.ratingCount ?? 0))
}
/** 항상 출처(Google)를 표기. */
// ratingLabel: 평점 표시 문자열 ("평점 없음" 또는 "Google ★ 4.5 · 평가 N개")
export const ratingLabel = (p: PlaceInfo) =>
  // == null 은 null/undefined 모두 검사, 삼항연산자 사용, toLocaleString = 천단위 콤마
  p.rating == null ? '평점 없음' : `Google ★ ${p.rating.toFixed(1)} · 평가 ${(p.ratingCount ?? 0).toLocaleString('ko-KR')}개`
/** 장소의 일본어 이름·지역. 구글 상세에서 확인했을 때만 채워진다. */
export type NativeName = { name?: string; area?: string }
/**
 * 일본 음식점 전용: 검증된 페이지가 있으면 그것, 없으면 매장명 + 지역으로 타베로그 검색.
 * 타베로그 검색은 `vs=1` + 지역(`sa`) + 검색어(`sk`)가 모두 있어야 매장 단위로 걸러지고,
 * 이름·지역이 일본어여야 매장이 나온다 (한국어·로마자 이름은 0건이 되거나 전체 목록이 열린다).
 */
// tabelogLink: 일본 음식점일 때만 타베로그 링크 반환 (String|null)
export function tabelogLink(p: PlaceInfo, native?: NativeName): string | null {
  // 일본이 아니거나 음식 카테고리가 아니면 null
  if (p.country !== 'JP' || !catOf(p.cat)?.food) return null
  // 검증된 매장 URL이 있으면 그걸 우선 사용
  if (p.tabelogUrl) return p.tabelogUrl
  // 일본어 값이 있으면 그걸로, 없으면 가진 이름·지역으로 검색
  const name = native?.name ?? p.name
  const area = native?.area ?? p.area ?? ''
  return `https://tabelog.com/rstLst/?vs=1&sa=${encodeURIComponent(area)}&sk=${encodeURIComponent(name)}`
}
/** 장소 하나의 Google Maps 페이지: 이름 + place ID. */
// placeUrl: 구글 지도 장소 페이지 URL 생성
export const placeUrl = (p: PlaceInfo) =>
  // 기본 URL (문자열 이어붙이기)
  'https://www.google.com/maps/search/?api=1&query=' +
  // 이름과 place ID를 URL 인코딩해 쿼리에 추가
  `${encodeURIComponent(p.name)}&query_place_id=${encodeURIComponent(p.id)}`
/**
 * Google 장소 타입에서 음식 종류를 판정한다. 음식점이 아니면 undefined.
 * 예: ['ramen_restaurant','japanese_restaurant'] → 'ramen'
 */
export function cuisineOf(types: string[]): Cuisine | undefined {
  const has = (re: RegExp) => types.some(t => re.test(t))
  if (has(/ramen|noodle|udon|soba|tsukemen/)) return 'ramen'
  if (has(/sushi/)) return 'sushi'
  if (has(/dessert|ice_cream|candy|confectionery/)) return 'dessert'
  if (has(/bakery|bagel|donut|pastry|cake/)) return 'bread'
  if (has(/^(cafe|coffee_shop|tea_house|cat_cafe|dog_cafe)$/)) return 'coffee'
  if (has(/izakaya|^(bar|pub|wine_bar|cocktail_bar|sports_bar|beer_garden|brewpub|brewery)$/)) return 'beer'
  if (has(/burger|fast_food/)) return 'burger'
  if (has(/pizza|italian/)) return 'pizza'
  if (has(/seafood|fish/)) return 'fish'
  if (has(/barbecue|steak|grill|yakiniku|yakitori/)) return 'bbq'
  if (has(/japanese|korean|chinese|thai|vietnamese|indian|asian|dim_sum|hot_pot|tonkatsu/)) return 'rice'
  if (has(/restaurant|^food/)) return 'other'
  return undefined
}

/**
 * Google types에서 확인되는 음식 종류만 한국어로 바꾼다. 공식 타입은 고정 표로,
 * 그 밖의 세부 타입은 정확한 패턴으로만 읽고 포괄 타입은 표시하지 않는다.
 */
const FOOD_TYPE_LABELS: [string, string][] = [
  ['ramen_restaurant', '라멘'],
  ['sushi_restaurant', '스시'],
  ['tonkatsu_restaurant', '돈카츠'],
  ['yakiniku_restaurant', '야키니쿠'],
  ['yakitori_restaurant', '야키토리'],
  ['japanese_izakaya_restaurant', '이자카야'],
  ['japanese_curry_restaurant', '일본 카레'],
  ['hot_pot_restaurant', '냄비요리'],
  ['noodle_shop', '국수'],
  ['seafood_restaurant', '해산물'],
  ['steak_house', '스테이크'],
  ['barbecue_restaurant', '바비큐'],
  ['hamburger_restaurant', '버거'],
  ['pizza_restaurant', '피자'],
  ['italian_restaurant', '이탈리안'],
  ['chinese_noodle_restaurant', '중식 국수'],
  ['dim_sum_restaurant', '딤섬'],
  ['dessert_restaurant', '디저트'],
  ['dessert_shop', '디저트'],
  ['ice_cream_shop', '아이스크림'],
  ['cake_shop', '케이크'],
  ['donut_shop', '도넛'],
  ['bagel_shop', '베이글'],
  ['pastry_shop', '페이스트리'],
  ['bakery', '빵'],
  ['coffee_shop', '커피'],
  ['tea_house', '찻집'],
  ['cat_cafe', '고양이 카페'],
  ['dog_cafe', '애견 카페'],
  ['pub', '펍'],
  ['wine_bar', '와인바'],
  ['cocktail_bar', '칵테일바'],
  ['sports_bar', '스포츠바'],
  ['beer_garden', '비어가든'],
  ['brewpub', '브루펍'],
  ['korean_barbecue_restaurant', '한국식 고기구이'],
  ['korean_restaurant', '한식'],
  ['chinese_restaurant', '중식'],
  ['thai_restaurant', '태국 음식'],
  ['vietnamese_restaurant', '베트남 음식'],
  ['indian_restaurant', '인도 음식'],
  ['mexican_restaurant', '멕시칸'],
  ['french_restaurant', '프렌치'],
  ['spanish_restaurant', '스페인 음식'],
  ['sandwich_shop', '샌드위치'],
  ['soup_restaurant', '수프'],
  ['salad_shop', '샐러드'],
]

/**
 * 공식 목록에 없거나 나중에 추가될 수 있는 세부 타입도 정확히 일치할 때만 읽는다.
 * 이름 기반 추측과 달리 API가 준 타입 자체가 근거다.
 */
const FOOD_TYPE_PATTERN_LABELS: [RegExp, string][] = [
  [/^okonomiyaki(_restaurant)?$/, '오코노미야키'],
  [/^takoyaki(_restaurant)?$/, '타코야키'],
  [/^udon(_restaurant|_shop)?$/, '우동'],
  [/^soba(_restaurant|_shop)?$/, '소바'],
  [/^kaiten_sushi(_restaurant)?$/, '회전초밥'],
  [/^tsukemen(_restaurant)?$/, '츠케멘'],
  [/^tempura(_restaurant)?$/, '텐푸라'],
  [/^tendon(_restaurant)?$/, '텐동'],
  [/^shabu_shabu(_restaurant)?$/, '샤부샤부'],
  [/^sukiyaki(_restaurant)?$/, '스키야키'],
  [/^tonkotsu(_ramen)?(_restaurant)?$/, '돈코츠 라멘'],
  [/^gyukatsu(_restaurant)?$/, '규카츠'],
]

/**
 * 상호명에 명시된 음식만 보조 신호로 읽는다. 브랜드명이나 메뉴를 추측하지 않고,
 * お好み焼き·たこ焼き처럼 Google 타입이 없는 음식은 이름에 적힌 경우에만 표시한다.
 */
const FOOD_NAME_LABELS: [RegExp, string][] = [
  [/(돈코츠|豚骨|tonkotsu)/i, '돈코츠 라멘'],
  [/(츠케멘|つけ麺|tsukemen)/i, '츠케멘'],
  [/(회전초밥|回転寿司|回転ずし|kaiten)/i, '회전초밥'],
  [/(규카츠|牛カツ|牛かつ|gyukatsu)/i, '규카츠'],
  [/(돈카츠|돈가스|돈까스|とんかつ|トンカツ|豚カツ|tonkatsu)/i, '돈카츠'],
  [/(오코노미야키|お好み焼き|okonomiyaki)/i, '오코노미야키'],
  [/(타코야키|たこ焼き|takoyaki)/i, '타코야키'],
  [/(스키야키|すき焼き|sukiyaki)/i, '스키야키'],
  [/(샤부샤부|しゃぶしゃぶ|shabu)/i, '샤부샤부'],
  [/(텐동|天丼|tendon)/i, '텐동'],
  [/(텐푸라|天ぷら|tempura)/i, '텐푸라'],
  [/(우동|うどん|udon)/i, '우동'],
  [/(소바|蕎麦|そば|soba)/i, '소바'],
  [/(야키토리|焼き鳥|焼鳥|yakitori)/i, '야키토리'],
  [/(야키니쿠|焼肉|yakiniku)/i, '야키니쿠'],
  [/(이자카야|居酒屋|izakaya)/i, '이자카야'],
  [/(스시|초밥|寿司|すし|鮨|sushi)/i, '스시'],
  [/(라멘|라면|ラーメン|らーめん|ramen)/i, '라멘'],
  [/(우나기|うなぎ|鰻|unagi)/i, '장어'],
  [/(카레|カレー|curry)/i, '카레'],
  [/(규동|牛丼|gyudon)/i, '규동'],
  [/(가츠동|カツ丼|katsudon)/i, '가츠동'],
  [/(오야코동|親子丼|oyakodon)/i, '오야코동'],
]

/** 이름이 타입보다 더 구체적일 때만 상위 라벨을 대체한다 (예: 牛カツ → 규카츠). */
const LABEL_PARENT: Record<string, string[]> = {
  '돈코츠 라멘': ['라멘', '국수'],
  츠케멘: ['라멘', '국수'],
  회전초밥: ['스시'],
  규카츠: ['돈카츠'],
  오코노미야키: ['국수'],
  텐동: ['텐푸라', '국수'],
  우동: ['국수'],
  소바: ['국수'],
  샤부샤부: ['냄비요리'],
  스키야키: ['냄비요리'],
  가츠동: ['돈카츠'],
  장어: ['해산물'],
}

/**
 * 음식 종류의 한국어 표시. Google types가 우선이고, 이름은 타입보다 구체적일 때만
 * 상위 라벨을 바꾼다. 확인할 수 없으면 undefined라서 호출자가 해당 줄을 숨긴다.
 */
export function cuisineLabelOf(types: string[], name = ''): string | undefined {
  const typed = [
    ...FOOD_TYPE_LABELS.filter(([type]) => types.includes(type)).map(([, label]) => label),
    ...FOOD_TYPE_PATTERN_LABELS.filter(([re]) => types.some(type => re.test(type))).map(([, label]) => label),
  ]
  const named = FOOD_NAME_LABELS.find(([re]) => re.test(name))?.[1]
  // 이름이 타입보다 구체적이면(예: 돈카츠 타입 + 牛カツ 이름) 이름을 쓰고 상위 라벨을 뺀다.
  const parents = named ? LABEL_PARENT[named] ?? [] : []
  const upgraded = !!named && parents.some(label => typed.includes(label))
  const labels = named && upgraded
    ? [named, ...typed.filter(label => !parents.includes(label))]
    : typed.length ? typed : named ? [named] : []
  const unique = [...new Set(labels)]
  // 더 구체적인 라벨이 있으면 상위 라벨(라멘·스시·돈카츠·국수 등)을 뺀다.
  const withoutParents = unique.filter(label => !unique.some(other => other !== label && (LABEL_PARENT[other] ?? []).includes(label)))
  // 국수는 라멘·우동·소바 등 더 구체적인 라벨이 있으면 생략한다.
  const specific = withoutParents.filter(label => label !== '국수')
  const out = specific.length ? specific : withoutParents
  return out.length ? out.slice(0, 2).join('·') : undefined
}

/** Google 장소 유형을 우리 카테고리로 매핑. */
// catOfTypes: 구글 장소 타입 배열을 우리 카테고리로 매핑 (없으면 undefined)
export function catOfTypes(types: string[]): Cat | undefined {
  // has: 타입 중 정규식에 맞는 것이 있는지 검사 (some = anyMatch, RegExp = Pattern)
  const has = (re: RegExp) => types.some(t => re.test(t))
  // 공항
  if (has(/airport/)) return 'airport'
  // 빵집 (베이커리·베이글·도넛·페이스트리·케이크·제과점)
  if (has(/bakery|bagel_shop|donut_shop|pastry_shop|cake_shop|confectionery/)) return 'bakery'
  // 카페
  if (has(/^(cafe|coffee_shop|tea_house|cat_cafe|dog_cafe)$/)) return 'cafe'
  // 술집
  if (has(/izakaya|^(bar|pub|wine_bar|cocktail_bar|sports_bar|beer_garden|brewpub)$/)) return 'bar'
  // 음식점
  if (has(/restaurant|^food/)) return 'restaurant'
  // 숙소
  if (has(/lodging|hotel|hostel|ryokan|guest_house/)) return 'lodging'
  // 관광지
  if (has(/tourist_attraction|museum|park|shrine|temple|castle|landmark/)) return 'sight'
  // 마트 (슈퍼마켓·편의점). /store/ 보다 먼저 검사해야 쇼핑으로 새지 않는다
  if (has(/supermarket|grocery_store|convenience_store|food_store/)) return 'supermarket'
  // 쇼핑 (어디에도 안 맞으면 값 없이 종료 = undefined)
  if (has(/store|shopping|market/)) return 'shopping'
}
/** 보관함은 장소당 하나만 보관; 다시 저장하면 별칭만 갱신. */
// saveToVault: 보관함에 중복 없이 저장 (vault는 변경 대상 List, 참조로 전달)
export function saveToVault(vault: PlaceRef[], ref: PlaceRef) {
  // 같은 placeId 가진 항목 탐색
  const hit = vault.find(v => v.placeId === ref.placeId)
  // 없으면 추가 (push = add)
  if (!hit) vault.push(ref)
  // 있고 별칭이 주어졌으면 별칭만 갱신
  else if (ref.alias) hit.alias = ref.alias
}

/**
 * 숙소를 표시할 일차 목록.
 * ① 사용자가 고른 일차가 있으면 그것(중복·범위 밖 제거 후 오름차순),
 * ② 없으면 체크인~체크아웃 "숙박한 밤" 범위 — 체크아웃일 아침에는 그 숙소에서 나오므로 포함하지 않는다.
 *    체크인과 체크아웃이 같은 날이면 그날만 표시한다.
 */
export function stayDayIndexes(tripDays: number, start: string, s: Stay): number[] {
  // 여행 일차 수가 없으면 표시할 수 없다
  if (tripDays <= 0) return []
  // 사용자가 고른 일차: 정수·범위 안만 남기고 중복 제거
  if (s.days?.length) {
    const out = [...new Set(s.days.filter(d => Number.isInteger(d) && d >= 0 && d < tripDays))].sort((a, b) => a - b)
    if (out.length) return out
  }
  // 체크인일 인덱스 (여행 시작일 기준)
  const from = Math.max(0, dayCount(start, s.checkIn) - 1)
  // 체크아웃일 인덱스. 밤 단위로 표시하므로 체크아웃일은 제외한다
  const to = Math.min(tripDays - 1, dayCount(start, s.checkOut) - 2)
  // 같은 날짜만 있는 경우(당일) 에는 체크인일만 표시
  if (to < from) return [Math.min(from, tripDays - 1)]
  // from..to 를 일차 인덱스 배열로
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

/**
 * 여러 일정 항목을 다른 일차의 끝으로 이동한 결과.
 * conflicts 가 비어 있지 않으면 호출자는 결과를 적용하지 않는다(같은 장소 중복 방지).
 */
export type MoveResult = { days: Item[][]; moved: Item[]; conflicts: Item[] }

/**
 * 기존 Item 객체를 그대로 옮긴다. alias·memo·time·stay·placeId 등 사용자 데이터는
 * 복사하거나 새로 만들지 않으므로 이동만으로 손실되지 않는다.
 * - 원래 일차에서 제거하고 대상 일차 맨 끝에 원래 순서대로 붙인다.
 * - 대상 일차에 같은 Place ID 가 이미 있으면 아무것도 옮기지 않고 conflicts 로 알린다.
 * - 이미 대상 일차에 있는 항목은 제자리에 두어 같은 일차로의 이동이 중복을 만들지 않게 한다.
 */
export function moveItemsToDay(days: Item[][], ids: string[], to: number): MoveResult {
  // 대상 일차가 범위를 벗어나거나 이동할 id 가 없으면 원본을 건드리지 않는다.
  const wanted = new Set(ids)
  if (!Number.isInteger(to) || to < 0 || to >= days.length || wanted.size === 0) {
    return { days: days.map(list => [...list]), moved: [], conflicts: [] }
  }

  // 원래 일차 순서대로 이동할 항목을 모은다. 같은 일차에 이미 있는 항목은 제외한다.
  const moving: Item[] = []
  days.forEach((list, day) => {
    if (day === to) return
    for (const item of list) if (wanted.has(item.id)) moving.push(item)
  })

  // 대상 일차에 이미 있는 Place ID 와 이동 항목끼리의 중복을 모두 검사한다.
  const targetPlaceIds = new Set(
    days[to].flatMap(item => (item.kind === 'place' ? [item.placeId] : [])),
  )
  const seen = new Set<string>()
  const conflicts = moving.filter(item => {
    if (item.kind !== 'place') return false
    const duplicate = targetPlaceIds.has(item.placeId) || seen.has(item.placeId)
    seen.add(item.placeId)
    return duplicate
  })
  if (conflicts.length) return { days: days.map(list => [...list]), moved: [], conflicts }

  const moveIds = new Set(moving.map(item => item.id))
  const next = days.map(list => list.filter(item => !moveIds.has(item.id)))
  next[to] = [...next[to], ...moving]
  return { days: next, moved: moving, conflicts: [] }
}

/** 일차 목록을 늘리거나 줄임; 삭제되는 일차의 항목은 `moveTo`일차 뒤에 추가. */
// resizeDays: 일차 수를 n으로 늘리거나 줄임 (moveTo = 기본값 있는 파라미터, 오버로딩 대용)
export function resizeDays(days: Item[][], n: number, moveTo = n - 1): Item[][] {
  // n개 일차 배열 생성 (기존 것 유지, 없으면 빈 배열; ?? = orElse)
  const out = Array.from({ length: n }, (_, i) => days[i] ?? [])
  // 잘려나간 일차의 항목들을 하나로 펼침 (flat = flatMap)
  const overflow = days.slice(n).flat()
  // 이동 대상 일차 인덱스를 0~n-1 범위로 보정
  const to = Math.min(Math.max(moveTo, 0), n - 1)
  // 넘친 항목이 있으면 대상 일차 뒤에 붙임 ([...a, ...b] = addAll)
  if (overflow.length) out[to] = [...out[to], ...overflow]
  // 새 일차 목록 반환
  return out
}

// ---- 가져오기/복원 검증: 한글 사유로 예외를 던지며 부분 데이터는 반환하지 않음 ----
// 모든 객체를 필드 단위로 재구성하므로 파일에 섞인 Google 필드는 저장되지 않고 버려짐.
// validateState: 외부 JSON(unknown = Object)을 검증해 AppState로 변환, 실패 시 예외
export function validateState(x: unknown): AppState {
  // fail: 메시지로 예외를 던지는 헬퍼 (never = 절대 정상 리턴 안 함)
  const fail = (m: string): never => { throw new Error(m) }
  // obj: 객체(Map)인지 검증, 아니면 fail
  const obj = (v: unknown, m: string) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : fail(m))
  // str: 문자열인지 검증
  const str = (v: unknown, m: string) => (typeof v === 'string' ? v : fail(m))
  // arr: 배열인지 검증
  const arr = (v: unknown, m: string) => (Array.isArray(v) ? (v as unknown[]) : fail(m))
  // date: 유효한 ISO 날짜인지 검증
  const date = (v: unknown, m: string) => (isDate(v) ? v : fail(m))
  // opt: 값이 있는 문자열 필드만 골라 객체로 만듦 (...keys = 가변인자 varargs)
  const opt = (o: Record<string, unknown>, ...keys: string[]) =>
    // filter 후 map으로 [키,값] 쌍을 만들어 Object.fromEntries = Collectors.toMap
    Object.fromEntries(keys.filter(k => typeof o[k] === 'string' && o[k]).map(k => [k, o[k] as string]))
  // ref: 보관함 항목 검증/변환
  const ref = (v: unknown): PlaceRef => {
    // 객체 형식 검증
    const o = obj(v, '보관함 항목 형식이 올바르지 않습니다')
    // placeId 필수, alias는 있을 때만 포함 (...opt = 맵 병합 putAll)
    return { placeId: str(o.placeId, '장소 ID 누락'), ...opt(o, 'alias', 'note') }
  }
  // item: 일정 항목 검증/변환 (kind에 따라 분기)
  const item = (v: unknown): Item => {
    // 객체 형식 검증
    const o = obj(v, '일정 항목 형식이 올바르지 않습니다')
    // id 필수 문자열
    const id = str(o.id, '일정 항목 id 누락')
    // memo 종류면 메모 항목 반환
    if (o.kind === 'memo') return { id, kind: 'memo', text: str(o.text, '메모 내용 누락') }
    // place도 아니면 예외
    if (o.kind !== 'place') fail('알 수 없는 일정 항목 종류')
    // place 항목 반환 (alias/time/memo 선택 필드만 복사)
    return { id, kind: 'place', placeId: str(o.placeId, '장소 ID 누락'), ...opt(o, 'alias', 'time', 'memo'), ...(typeof o.stay === 'number' && o.stay >= 1 && o.stay <= 1440 ? { stay: Math.round(o.stay) } : {}) }
  }
  // trip: 여행 한 건 검증/변환
  const trip = (v: unknown): Trip => {
    // 객체 형식 검증
    const o = obj(v, '여행 형식이 올바르지 않습니다')
    // 시작일/종료일 검증 (한 줄 다중 선언)
    const start = date(o.start, '여행 시작일 오류'), end = date(o.end, '여행 종료일 오류')
    // 일차 목록을 2중 map으로 검증 (List<List<Item>>)
    const days = arr(o.days, '일차 목록 누락').map(d => arr(d, '일차 형식 오류').map(item))
    // 종료<시작 이거나 일차 수가 기간과 다르면 예외 (ISO 문자열은 사전순 비교 = 날짜순)
    if (end < start || days.length !== dayCount(start, end)) fail('여행 기간과 일차 수가 맞지 않습니다')
    // 검증된 값으로 Trip 객체를 새로 구성 (알 수 없는 필드는 버려짐)
    return {
      // id/이름/도시/기간/일차 설정 (o.city ?? "" = 기본값)
      id: str(o.id, '여행 id 누락'), name: str(o.name, '여행 이름 누락'), city: str(o.city ?? '', '여행 도시 오류'), ...opt(o, 'country'), start, end, days,
      // 항공편 목록 검증 후 변환
      flights: arr(o.flights ?? [], '항공편 목록 오류').map(f => {
        // 항공편 객체 검증
        const p = obj(f, '항공편 형식 오류')
        // 항공편 필드 하나씩 검증해 Flight 생성
        return { id: str(p.id, '항공편 id 누락'), no: str(p.no, '편명 누락'), from: str(p.from, '출발 공항 누락'), depDate: date(p.depDate, '출발일 오류'), depTime: str(p.depTime, '출발 시각 오류'), to: str(p.to, '도착 공항 누락'), arrDate: date(p.arrDate, '도착일 오류'), arrTime: str(p.arrTime, '도착 시각 오류') }
      }),
      // 숙소 목록 검증 후 변환
      stays: arr(o.stays ?? [], '숙소 목록 오류').map(s => {
        // 숙소 객체 검증
        const p = obj(s, '숙소 형식 오류')
        // 숙소 필드 검증해 Stay 생성
        // 일차 목록은 0 이상의 정수만 남긴다 (여행 일차 수보다 큰 값은 표시할 때 걸러진다)
        const days = Array.isArray(p.days)
          ? [...new Set(p.days.filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 365))].sort((a, b) => a - b)
          : []
        return { id: str(p.id, '숙소 id 누락'), placeId: str(p.placeId, '숙소 장소 ID 누락'), ...opt(p, 'alias'), checkIn: date(p.checkIn, '체크인 날짜 오류'), checkOut: date(p.checkOut, '체크아웃 날짜 오류'), ...(days.length ? { days } : {}) }
      }),
      // 준비물 목록 검증 후 변환
      checklist: arr(o.checklist ?? [], '준비물 목록 오류').map(c => {
        // 준비물 객체 검증
        const p = obj(c, '준비물 형식 오류')
        // done은 !! 로 boolean 변환
        return { id: str(p.id, '준비물 id 누락'), text: str(p.text, '준비물 내용 누락'), done: !!p.done }
      }),
      // 가계부 목록 검증 후 변환
      expenses: arr(o.expenses ?? [], '가계부 목록 오류').map(e => {
        // 가계부 객체 검증
        const p = obj(e, '가계부 형식 오류')
        // 금액이 유한한 숫자가 아니면 예외
        if (typeof p.amount !== 'number' || !Number.isFinite(p.amount)) fail('가계부 금액 오류')
        // 가계부 필드 검증해 Expense 생성
        return { id: str(p.id, '가계부 id 누락'), date: date(p.date, '가계부 날짜 오류'), title: str(p.title, '가계부 내용 누락'), amount: p.amount as number, currency: str(p.currency, '통화 누락') }
      }),
      // 사올 것(쇼핑) 목록 검증
      shopping: arr(o.shopping ?? [], '쇼핑 목록 오류').map(s => {
        // 쇼핑 항목 객체 검증
        const p = obj(s, '쇼핑 항목 형식 오류')
        // 사진은 압축된 data URL, https URL, 앱이 소유한 /convini/*.jpg 만 400KB 이하로 허용한다.
        const image = typeof p.image === 'string' && p.image.length <= 400_000 &&
          /^(data:image\/(png|jpeg|webp);base64,|https:\/\/|\/convini\/[a-z0-9-]+\.(?:jpg|jpeg|png|webp)$)/.test(p.image) ? p.image : undefined
        // 선택 문자열: 앞뒤 공백을 지우고 최대 길이를 넘는 값은 버린다 (DB CHECK 와 같은 규칙).
        const text = (v: unknown, max: number) => {
          if (typeof v !== 'string') return undefined
          const s = v.trim()
          return s && s.length <= max ? s : undefined
        }
        // 가격: 1엔 단위 정수, 0 이상 1억엔 이하만 허용한다. 잘못된 값은 필드 자체를 버린다.
        const price = typeof p.price === 'number' && Number.isFinite(p.price) && p.price >= 0 && p.price <= 100_000_000
          ? Math.round(p.price) : undefined
        // 세율·수수료: 0~100 사이 소수 둘째 자리까지. 잘못된 값은 기본값(세율 10%, 수수료 0%)으로 계산된다.
        const pct = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100
          ? Math.round(v * 100) / 100 : undefined
        const taxRate = pct(p.taxRate)
        const refundFeePct = pct(p.refundFeePct)
        const taxFreeCounter = text(p.taxFreeCounter, 100)
        const store = text(p.store, 100)
        const memo = text(p.memo, 1000)
        const sourceLabel = text(p.sourceLabel, 100)
        // 원본 링크는 https만 허용한다. javascript: 같은 스킴이 목록 링크로 들어오지 않게 한다.
        const sourceUrl = typeof p.sourceUrl === 'string' && p.sourceUrl.length <= 1000 && /^https:\/\//.test(p.sourceUrl)
          ? p.sourceUrl : undefined
        return {
          id: str(p.id, '쇼핑 항목 id 누락'), text: str(p.text, '쇼핑 항목 내용 누락'), done: !!p.done,
          ...(typeof p.qty === 'number' && p.qty >= 1 && p.qty <= 999 ? { qty: Math.round(p.qty) } : {}),
          ...(image ? { image } : {}),
          ...(price !== undefined ? { price } : {}),
          ...(p.priceMode === 'included' || p.priceMode === 'excluded' ? { priceMode: p.priceMode } : {}),
          ...(taxRate !== undefined ? { taxRate } : {}),
          ...(typeof p.taxFree === 'boolean' ? { taxFree: p.taxFree } : {}),
          ...(taxFreeCounter ? { taxFreeCounter } : {}),
          ...(store ? { store } : {}),
          ...(isDate(p.purchasedOn) ? { purchasedOn: p.purchasedOn } : {}),
          ...(memo ? { memo } : {}),
          ...(sourceUrl ? { sourceUrl } : {}),
          ...(sourceLabel ? { sourceLabel } : {}),
          ...(p.useFor === 'eat' || p.useFor === 'bring' ? { useFor: p.useFor } : {}),
          ...(refundFeePct ? { refundFeePct } : {}),
        }
      }),
    }
  }
  // 최상위 객체 검증
  const o = obj(x, 'JSON 최상위가 객체가 아닙니다')
  // 백업 버전이 2가 아니면 예외
  if (o.version !== 2) fail('지원하지 않는 백업 버전입니다')
  // 보관함 결과 리스트 (중복 제거용)
  const vault: PlaceRef[] = []
  // 보관함 항목을 변환해 중복 없이 vault에 저장 (forEach = 반복문)
  arr(o.vault ?? [], '보관함 형식 오류').map(ref).forEach(r => saveToVault(vault, r))
  // 검증이 끝난 AppState 반환 (trips 변환 포함, lastTripId는 있을 때만)
  // 컬렉션: 보관함에 없는 장소 ID 는 버린다 (DB 의 FK 와 같은 규칙)
  const saved = new Set(vault.map(v => v.placeId))
  const collections: Collection[] = arr(o.collections ?? [], '컬렉션 형식 오류').map(c => {
    const p = obj(c, '컬렉션 형식 오류')
    const ids = arr(p.placeIds ?? [], '컬렉션 장소 형식 오류').filter((x): x is string => typeof x === 'string' && saved.has(x))
    return { id: str(p.id, '컬렉션 id 누락'), name: str(p.name, '컬렉션 이름 누락'), placeIds: [...new Set(ids)] }
  })
  return { version: 2, trips: arr(o.trips, 'trips 배열이 없습니다').map(trip), vault, collections, ...opt(o, 'lastTripId') }
}

/** 가져오기·이관용: 모든 id 를 새 UUID 로 바꾼다 (예전 짧은 id, 다른 계정의 행과의 충돌 방지). */
export function freshIds(s: AppState): AppState {
  // 원본을 건드리지 않도록 깊은 복사 (Java 의 방어적 복사)
  const d = structuredClone(s)
  // 옛 여행 id → 새 id 매핑 (lastTripId 를 따라 바꾸기 위해)
  const map = new Map<string, string>()
  for (const t of d.trips) {
    const id = uid()
    map.set(t.id, id)
    t.id = id
    // 여행에 딸린 모든 하위 항목에도 새 id 부여
    for (const x of [...t.days.flat(), ...t.flights, ...t.stays, ...t.checklist, ...t.expenses, ...t.shopping]) x.id = uid()
  }
  for (const c of d.collections) c.id = uid()
  const last = d.lastTripId && map.get(d.lastTripId)
  if (last) d.lastTripId = last
  else delete d.lastTripId
  return d
}
