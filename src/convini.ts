/**
 * @file convini.ts — 일본 편의점 도감의 편집 데이터와 순수 검색·정렬·쇼핑 변환 로직
 *
 * 역할: 공식 상품 페이지에서 확인한 상품명·가격·판매 지역·출시일만 정적으로 큐레이션하고,
 *       화면은 이 모듈의 필터/정렬 함수와 `ShopItem` 변환 함수만 쓴다.
 * 데이터 원칙: 영맛살 API는 이용 조건이 확인되지 않아 호출·복제하지 않는다. 공식 페이지의 사실 정보만
 *             수동으로 옮기고, 설명·추천 이유는 새로 썼다. 사진은 Wikimedia Commons에서 라이선스가
 *             확인된 파일만 사용한다. 매장 재고·실시간 판매 여부·인기 순위는 확인되지 않아 넣지 않는다.
 * 의존성: `logic.ts`의 `ShopItem`·`uid`.
 * Java 대응: enum(브랜드/카테고리) + 불변 카탈로그(List<Product>) + 검색 서비스.
 */

import { uid, type ShopItem } from './logic.ts'

export type ConviniBrand = 'seven' | 'family' | 'lawson' | 'ministop' | 'other'
export type ConviniCategory =
  | 'snack' | 'dessert' | 'ice' | 'drink' | 'noodle' | 'rice'
  | 'bread' | 'hot' | 'alcohol' | 'daily' | 'character'
export type ConviniTheme = 'essential' | 'sns' | 'new' | 'limited' | 'gift'
export type ConviniStorage = 'ambient' | 'chilled' | 'frozen' | 'hot'
export type ConviniSale = 'on_sale' | 'upcoming'
export type ShopUse = 'eat' | 'bring'

/** 상품 하나. 가격은 공식 표시가(세금 포함)를 1엔 정수로 반올림한 값이다. */
export type ConviniProduct = {
  id: string
  ko: string
  ja: string
  brand: ConviniBrand
  category: ConviniCategory
  price?: number
  taxRate?: number
  releaseDate?: string
  releaseLabel?: string
  area?: string
  limited?: boolean
  limitedNote?: string
  storage: ConviniStorage
  sale: ConviniSale
  description: string
  reason: string
  sourceUrl: string
  sourceLabel: string
  checkedAt: string
  themes: ConviniTheme[]
  bringHome?: boolean
  photo?: string
  photoCredit?: string
  photoNote?: string
  /** 공식 인기 순위가 확인된 경우에만 채운다. 현재 카탈로그에는 없다. */
  popularRank?: number
}

export const CONVINI_CHECKED_AT = '2026-11-28'

export const CONVINI_BRANDS: { id: ConviniBrand; label: string; short: string }[] = [
  { id: 'seven', label: '세븐일레븐', short: '세븐' },
  { id: 'family', label: '패밀리마트', short: '패밀리' },
  { id: 'lawson', label: '로손', short: '로손' },
  { id: 'ministop', label: '미니스톱', short: '미니스톱' },
  { id: 'other', label: '기타 편의점', short: '기타' },
]

export const CONVINI_CATEGORIES: { id: ConviniCategory; label: string }[] = [
  { id: 'snack', label: '과자·초콜릿' },
  { id: 'dessert', label: '디저트·푸딩' },
  { id: 'ice', label: '아이스크림' },
  { id: 'drink', label: '음료' },
  { id: 'noodle', label: '컵라면' },
  { id: 'rice', label: '오니기리·도시락' },
  { id: 'bread', label: '샌드위치·빵' },
  { id: 'hot', label: '핫스낵' },
  { id: 'alcohol', label: '주류' },
  { id: 'daily', label: '생활용품' },
  { id: 'character', label: '캐릭터·한정판' },
]

export const CONVINI_THEMES: { id: ConviniTheme; label: string; note: string }[] = [
  { id: 'essential', label: '필수 구매템', note: '처음 가도 부담 없이 고를 수 있는 대표 상품' },
  { id: 'sns', label: 'SNS 픽', note: '인기 순위가 아니라 공개된 상품 구성으로 고른 에디터 픽' },
  { id: 'new', label: '이번 주 신상품', note: '공식 신상품 페이지에서 확인한 출시·출시 예정 상품' },
  { id: 'limited', label: '한정·지역 한정', note: '공식 페이지에 판매 지역 제한이 적힌 상품' },
  { id: 'gift', label: '한국에 사 올 것', note: '상온 보관 포장 상품만 골랐어요. 반입 규정은 별도 확인' },
]

export const BRAND_LABEL: Record<ConviniBrand, string> = {
  seven: '세븐일레븐', family: '패밀리마트', lawson: '로손', ministop: '미니스톱', other: '기타 편의점',
}
export const STORAGE_LABEL: Record<ConviniStorage, string> = {
  ambient: '상온', chilled: '냉장', frozen: '냉동', hot: '따뜻하게 진열',
}
export const SALE_LABEL: Record<ConviniSale, string> = {
  on_sale: '공식 페이지에 판매 상품으로 표시', upcoming: '출시 예정',
}
export const USE_FOR_LABEL: Record<ShopUse, string> = { eat: '현지에서 먹기', bring: '한국에 가져오기' }

export const brandOf = (id: ConviniBrand) => CONVINI_BRANDS.find(b => b.id === id)
export const categoryOf = (id: ConviniCategory) => CONVINI_CATEGORIES.find(c => c.id === id)

/** 세금 포함 표시가에서 세전가를 역산한다. 상품 카드의 참고 표시에만 쓴다. */
export function netProductPrice(p: ConviniProduct): number | null {
  if (p.price == null) return null
  const rate = p.taxRate ?? 8
  return Math.floor((p.price * 100) / (100 + rate))
}

export function releaseText(p: ConviniProduct): string {
  if (p.releaseDate) return p.releaseDate.replaceAll('-', '.')
  if (p.releaseLabel) return p.releaseLabel
  return '공식 페이지에 출시일 표기 없음'
}

/**
 * 공식 상품 페이지에서 확인한 편집 카탈로그.
 * 가격은 세금 포함 표시가를 반올림했고, 7-Eleven의 213.84円 같은 값은 214로 표시한다.
 */
export const CONVINI_PRODUCTS: ConviniProduct[] = [
  {
    id: 'seven-mentaiko-onigiri',
    ko: '명란마요 손말이 오니기리',
    ja: '手巻おにぎり 明太子マヨネーズ',
    brand: 'seven',
    category: 'rice',
    price: 214,
    taxRate: 8,
    releaseDate: '2026-11-24',
    area: '간사이',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['essential', 'new'],
    description: '김에 싼 밥과 명란마요 속을 간편하게 먹는 7-Eleven 대표 오니기리예요.',
    reason: '간사이 신상품 중 첫 끼로 부담이 적고, 이동 중에 먹기 좋아요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/041159/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
    photo: '/convini/seven-onigiri.jpg',
    photoCredit: '사진: Corpse Reviver / Wikimedia Commons / CC BY-SA 3.0',
    photoNote: '7-Eleven 오니기리 대표 사진이며 이 상품의 실물 사진은 아니에요.',
  },
  {
    id: 'seven-tarako-butter',
    ko: '큰 타라코 버터간장 오니기리',
    ja: 'おおきなおむすび たらこバター醤油',
    brand: 'seven',
    category: 'rice',
    price: 289,
    taxRate: 8,
    releaseDate: '2026-11-24',
    area: '간사이 포함 15개 지역',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['essential', 'new'],
    description: '큰 주먹밥에 타라코와 버터간장 풍미를 더한 상품이에요.',
    reason: '한 개로 든든하고, 일본 편의점 특유의 버터간장 조합을 맛보기 좋아요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/042181/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-salmon-harasu',
    ko: '야마가타 츠야히메 연어 하라스 구이 오니기리',
    ja: '山形県産つや姫おむすび 鮭ハラスの照焼',
    brand: 'seven',
    category: 'rice',
    price: 289,
    taxRate: 8,
    releaseDate: '2026-11-24',
    area: '간사이',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['new'],
    description: '야마가타산 쌀 츠야히메에 연어 하라스 조림을 올린 오니기리예요.',
    reason: '쌀과 생선을 함께 맛보는 간사이 신상품이라 한 끼 후보로 좋아요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/042260/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-chicken-katsu-bento',
    ko: '치킨카츠 & 고로케 도시락',
    ja: 'チキンカツ＆コロッケ弁当',
    brand: 'seven',
    category: 'rice',
    price: 646,
    taxRate: 8,
    releaseDate: '2026-11-24',
    area: '간사이',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['essential', 'new'],
    description: '치킨카츠와 고로케를 함께 담은 든든한 도시락이에요.',
    reason: '기차나 숙소에서 한 끼를 해결할 때 가격과 구성이 명확해요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/042258/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-tonkatsu-sand',
    ko: '삼원돈 카츠 샌드',
    ja: '三元豚とんかつサンド',
    brand: 'seven',
    category: 'bread',
    price: 508,
    taxRate: 8,
    releaseDate: '2026-11-25',
    area: '간사이',
    limited: true,
    limitedNote: '간사이 판매',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['new', 'limited'],
    description: '삼원돈 돈카츠를 빵 사이에 넣은 냉장 샌드위치예요.',
    reason: '간사이에서만 확인된 신상품이라 이동 중 식사로 차별화된 선택이에요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/054170/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-tamago-roll',
    ko: '진한 달걀샐러드 롤',
    ja: 'コク旨たまごサラダロール',
    brand: 'seven',
    category: 'bread',
    price: 149,
    taxRate: 8,
    releaseDate: '2026-11-28',
    area: '간사이 포함 전국',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['essential', 'new'],
    description: '진한 달걀샐러드를 말아 넣은 작은 롤 샌드위치예요.',
    reason: '가볍게 출발하는 아침이나 간식으로 부담이 적어요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/054158/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-wakayama-ramen',
    ko: '쇼유 돈코츠 와카야마 중화소바',
    ja: '醤油豚骨味の和歌山中華そば',
    brand: 'seven',
    category: 'noodle',
    price: 594,
    taxRate: 8,
    releaseDate: '2026-11-25',
    area: '간사이',
    limited: true,
    limitedNote: '간사이 판매',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['new', 'limited'],
    description: '간사이 지역의 와카야마 라멘을 컵면으로 즐기는 상품이에요.',
    reason: '호텔에서 뜨거운 국물이 필요할 때 간사이 특유의 돈코츠 쇼유를 맛볼 수 있어요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/092087/kinki/',
    sourceLabel: '세븐일레븐 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-nanachiki',
    ko: '나나치킨',
    ja: 'ななチキ',
    brand: 'seven',
    category: 'hot',
    price: 251,
    taxRate: 8,
    area: '전국',
    storage: 'hot',
    sale: 'on_sale',
    themes: ['essential'],
    description: '7-Eleven에서 꾸준히 판매하는 대표 핫스낵이에요.',
    reason: '계산대에서 바로 집어 먹기 좋고, 이동 중 간식으로 실패가 적어요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/hotsnack/',
    sourceLabel: '세븐일레븐 공식 핫스낵 목록',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-cafe-latte',
    ko: '세븐카페 아이스 카페라떼 R',
    ja: 'セブンカフェ アイスカフェラテＲ',
    brand: 'seven',
    category: 'drink',
    price: 270,
    taxRate: 8,
    area: '전국',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['essential'],
    description: '세븐일레븐 매장에서 바로 마시는 아이스 카페라떼예요.',
    reason: '아침 이동 전에 커피를 마시고 싶을 때 편의점에서 바로 해결할 수 있어요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/sevencafe/',
    sourceLabel: '세븐일레븐 공식 세븐카페 목록',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-sweet-potato',
    ko: '로열 황금색 스위트포테이토',
    ja: 'ロイヤル 黄金色スイートポテト',
    brand: 'seven',
    category: 'dessert',
    price: 214,
    taxRate: 8,
    releaseDate: '2026-11-26',
    area: '간사이 포함 6개 지역',
    limited: true,
    limitedNote: '일부 지역 판매',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['new', 'sns'],
    description: '고구마의 단맛을 살린 황금색 스위트포테이토예요.',
    reason: '가을·겨울 간사이 여행에서 따뜻한 디저트 대신 고르기 좋은 냉장 과자예요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/item/115718/',
    sourceLabel: '세븐일레븐 공식 스위츠 목록',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'seven-matcha-haggen',
    ko: '하겐다즈 스페셜리테 자포네 말차 쇼콜라 타르트',
    ja: 'ハーゲンダッツ スペシャリテジャポネ 抹茶ショコラタルト',
    brand: 'seven',
    category: 'ice',
    price: 475,
    taxRate: 8,
    releaseDate: '2026-11-24',
    area: '전국',
    storage: 'frozen',
    sale: 'on_sale',
    themes: ['new', 'sns'],
    description: '말차 아이스크림과 초콜릿 타르트를 겹친 프리미엄 컵 아이스크림이에요.',
    reason: '일본 말차 디저트를 먹고 싶은 날, 편의점에서 바로 살 수 있는 선택이에요.',
    sourceUrl: 'https://www.sej.co.jp/products/a/ice_cream/',
    sourceLabel: '세븐일레븐 공식 아이스크림 목록',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'lawson-godiva-doramocchi',
    ko: '우치카페 × 고디바 도라모치 더블 쇼콜라',
    ja: 'Uchi Café×ゴディバ どらもっち ダブルショコラ',
    brand: 'lawson',
    category: 'dessert',
    price: 400,
    taxRate: 8,
    releaseDate: '2026-12-01',
    area: '전국',
    storage: 'chilled',
    sale: 'upcoming',
    themes: ['new', 'sns'],
    description: '고디바와 협업한 도라야키 반죽에 초콜릿 크림을 넣은 디저트예요.',
    reason: '12월 1일 출시 예정인 로손 대표 콜라보 디저트라 일정 전에 확인할 가치가 있어요.',
    sourceUrl: 'https://www.lawson.co.jp/recommend/original/detail/1535009_1996.html',
    sourceLabel: '로손 공식 신상품',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'lawson-milk-tea-roll',
    ko: '프리미엄 롤케이크 녹아내리는 2층 밀크티',
    ja: 'プレミアムロールケーキ とろける2層のミルクティー',
    brand: 'lawson',
    category: 'dessert',
    price: 248,
    taxRate: 8,
    releaseDate: '2026-12-01',
    area: '전국',
    storage: 'chilled',
    sale: 'upcoming',
    themes: ['new'],
    description: '밀크티 크림을 두 층으로 넣은 로손 프리미엄 롤케이크예요.',
    reason: '출시 예정일이 명확해 여행 날짜와 맞으면 가장 먼저 확인할 디저트예요.',
    sourceUrl: 'https://www.lawson.co.jp/recommend/original/detail/1535007_1996.html',
    sourceLabel: '로손 공식 신상품',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'lawson-mochipuyo-choco',
    ko: '모치푸요 생초콜릿',
    ja: 'もちぷよ(生チョコ)',
    brand: 'lawson',
    category: 'bread',
    price: 157,
    taxRate: 8,
    releaseDate: '2026-12-01',
    area: '전국',
    storage: 'ambient',
    sale: 'upcoming',
    themes: ['new'],
    description: '쫀득한 모치모치 빵에 생초콜릿을 넣은 로손 베이커리 상품이에요.',
    reason: '작고 가벼워 이동 중 간식으로 나눠 먹기 좋아요.',
    sourceUrl: 'https://www.lawson.co.jp/recommend/original/detail/1535006_1996.html',
    sourceLabel: '로손 공식 신상품',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'lawson-karaagekun-gold',
    ko: '가라아게군 황금치킨맛',
    ja: 'からあげクン 黄金チキン味',
    brand: 'lawson',
    category: 'hot',
    price: 298,
    taxRate: 8,
    releaseDate: '2026-12-01',
    area: '전국',
    storage: 'hot',
    sale: 'upcoming',
    themes: ['essential', 'new'],
    description: '로손의 대표 핫스낵 가라아게군의 황금치킨맛이에요.',
    reason: '로손에 들어가면 가장 먼저 보게 되는 간판 상품이라 한 번은 비교해 볼 만해요.',
    sourceUrl: 'https://www.lawson.co.jp/recommend/original/detail/1535003_1996.html',
    sourceLabel: '로손 공식 신상품',
    checkedAt: CONVINI_CHECKED_AT,
    photo: '/convini/karaagekun.jpg',
    photoCredit: '사진: Corpse Reviver / Wikimedia Commons / CC BY-SA 3.0',
    photoNote: '기존 가라아게군 패키지 사진이며 이번 황금치킨맛 실물은 아니에요.',
  },
  {
    id: 'family-famichiki',
    ko: '파미치키',
    ja: 'ファミチキ',
    brand: 'family',
    category: 'hot',
    price: 248,
    taxRate: 8,
    area: '전국',
    storage: 'hot',
    sale: 'on_sale',
    themes: ['essential'],
    description: '패밀리마트의 대표 치킨 핫스낵이에요.',
    reason: '일본 편의점 핫스낵을 처음 비교한다면 가장 먼저 먹어 볼 기준점이에요.',
    sourceUrl: 'https://www.family.co.jp/goods/friedfoods/0253116.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
    photo: '/convini/famichiki.jpg',
    photoCredit: '사진: 毒島みるく / Wikimedia Commons / CC0',
  },
  {
    id: 'family-famichiki-red',
    ko: '파미치키 레드',
    ja: 'ファミチキ（レッド）',
    brand: 'family',
    category: 'hot',
    price: 258,
    taxRate: 8,
    area: '전국',
    storage: 'hot',
    sale: 'on_sale',
    themes: ['essential'],
    description: '매콤한 레드 시즈닝을 입힌 파미치키예요.',
    reason: '기본 파미치키와 맛을 비교해 보면 패밀리마트 핫스낵의 선택 폭이 넓어져요.',
    sourceUrl: 'https://www.family.co.jp/goods/friedfoods/0250924.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-kansai-bibim-chicken',
    ko: '간사이 한정 비빔 양념 & 허니머스터드 치킨',
    ja: '【関西】韓国料理bibim\u0027監修 ヤンニョム&ハニーマスタードチキン',
    brand: 'family',
    category: 'hot',
    price: 338,
    taxRate: 8,
    area: '간사이',
    limited: true,
    limitedNote: '간사이 한정',
    storage: 'hot',
    sale: 'on_sale',
    themes: ['new', 'limited'],
    description: '간사이 한정으로 판매하는 양념치킨과 허니머스터드 소스 조합이에요.',
    reason: '오사카·교토·나라 일정에서만 만날 수 있는 지역 한정 핫스낵이에요.',
    sourceUrl: 'https://www.family.co.jp/goods/friedfoods/1136135.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-kansai-doria',
    ko: '영국야 감수 시푸드 도리아',
    ja: '【関西】英國屋監修 シーフードドリア',
    brand: 'family',
    category: 'rice',
    price: 598,
    taxRate: 8,
    area: '간사이',
    limited: true,
    limitedNote: '간사이 한정',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['new', 'limited'],
    description: '간사이 지역에서 판매하는 시푸드 도리아예요.',
    reason: '호텔에서 한 끼를 간단히 해결하면서 지역 한정 메뉴를 먹고 싶을 때 좋아요.',
    sourceUrl: 'https://www.family.co.jp/goods/obento/0736343.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-slime-man',
    ko: '슬라임 만두 (데리야끼맛)',
    ja: 'スライムまん（てりやき味）',
    brand: 'family',
    category: 'character',
    price: 258,
    taxRate: 8,
    area: '전국',
    storage: 'hot',
    sale: 'on_sale',
    themes: ['sns'],
    description: '슬라임 모양의 데리야끼맛 찐만두예요.',
    reason: '사진으로 남기기 좋은 캐릭터 핫스낵이라 아이와 함께라면 특히 눈에 띄어요.',
    sourceUrl: 'https://www.family.co.jp/goods/chinese/0240680.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-strawberry-stick',
    ko: '딸기와 밀크 스틱케이크',
    ja: 'いちごとミルクのスティックケーキ',
    brand: 'family',
    category: 'dessert',
    price: 165,
    taxRate: 8,
    area: '전국',
    storage: 'chilled',
    sale: 'on_sale',
    themes: ['new', 'sns'],
    description: '딸기와 밀크 크림을 층층이 쌓은 스틱형 케이크예요.',
    reason: '한 손에 들고 먹기 좋고, 짧은 휴식에 달콤한 것을 보충하기 좋아요.',
    sourceUrl: 'https://www.family.co.jp/goods/dessert/1954838.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-godiva-gateau',
    ko: '고디바 가토 쇼콜라 (아이스)',
    ja: 'ゴディバ ガトーショコラ',
    brand: 'family',
    category: 'ice',
    price: 399,
    taxRate: 8,
    area: '전국',
    storage: 'frozen',
    sale: 'on_sale',
    themes: ['new', 'sns'],
    description: '고디바 협업 초콜릿 아이스크림 케이크예요.',
    reason: '달콤한 초콜릿 디저트를 찾을 때 패밀리마트에서 바로 고를 수 있어요.',
    sourceUrl: 'https://www.family.co.jp/goods/ice/3431030.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-sanrio-pugyumi',
    ko: '산리오 캐릭터즈 푸규미',
    ja: 'サンリオキャラクターズ ぷぎゅみ',
    brand: 'family',
    category: 'character',
    price: 226,
    taxRate: 10,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: ['sns', 'gift'],
    bringHome: true,
    description: '산리오 캐릭터를 작게 눌러 만든 미니 굿즈예요.',
    reason: '가볍고 상온 보관이 가능해 한국에 돌아갈 때 작은 기념품으로 챙기기 좋아요.',
    sourceUrl: 'https://www.family.co.jp/goods/goods/4750208.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-choco-cake',
    ko: '촉촉한 가토 쇼콜라풍 초콜릿',
    ja: 'しっとり食感のガトーショコラ風チョコ',
    brand: 'family',
    category: 'snack',
    price: 178,
    taxRate: 8,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: ['gift'],
    bringHome: true,
    description: '촉촉한 식감을 살린 가토 쇼콜라풍 초콜릿 과자예요.',
    reason: '상온 보관 포장 과자라 여행 가방에 넣어 한국에서 나눠 먹기 좋아요.',
    sourceUrl: 'https://www.family.co.jp/goods/sweets/4821809.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-butter-cookie',
    ko: '사치스러운 버터 쿠키',
    ja: '贅沢バタークッキー',
    brand: 'family',
    category: 'snack',
    price: 358,
    taxRate: 8,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: ['gift'],
    bringHome: true,
    description: '버터 풍미를 살린 쿠키 과자예요.',
    reason: '포장되어 있고 상온에서 들고 다닐 수 있어 기념품 후보로 적합해요.',
    sourceUrl: 'https://www.family.co.jp/goods/sweets/4824022.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-assort-cookie',
    ko: '6종 맛 비스킷 & 케이크 어소트',
    ja: '6種類のおいしさビスケット&ケーキアソート',
    brand: 'family',
    category: 'snack',
    price: 388,
    taxRate: 8,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: ['gift'],
    bringHome: true,
    description: '여러 가지 비스킷과 케이크를 한 상자에 담은 어소트 과자예요.',
    reason: '여러 명에게 나눠 주기 좋은 상온 포장 간식이에요.',
    sourceUrl: 'https://www.family.co.jp/goods/sweets/4820352.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-cup-noodle',
    ko: '준렌 감수 향미 정유 라멘',
    ja: '純連監修 香味正油ラーメン',
    brand: 'family',
    category: 'noodle',
    price: 288,
    taxRate: 8,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: ['gift'],
    bringHome: true,
    description: '삿포로 라멘 명점 준렌이 감수한 컵라면이에요.',
    reason: '상온 보관이 가능하고 한국에서 일본 라멘을 다시 즐길 수 있어요.',
    sourceUrl: 'https://www.family.co.jp/goods/cupmen/3814666.html',
    sourceLabel: '패밀리마트 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-sponge',
    ko: '키친 스펀지 하드',
    ja: 'キッチンスポンジハード',
    brand: 'family',
    category: 'daily',
    price: 110,
    taxRate: 10,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: [],
    description: '패밀리마트에서 파는 단단한 키친 스펀지예요.',
    reason: '여행 중 숙소에서 설거지가 필요할 때 바로 살 수 있는 생활용품이에요.',
    sourceUrl: 'https://www.family.co.jp/goods/dailygoods/7120275.html',
    sourceLabel: '패밀리마트 공식 생활용품',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'family-grape-punch',
    ko: '산토리 그레이프 펀치 500ml',
    ja: 'サントリー グレープパンチ 500ml',
    brand: 'family',
    category: 'alcohol',
    price: 257,
    taxRate: 10,
    area: '전국',
    storage: 'ambient',
    sale: 'on_sale',
    themes: [],
    description: '포도 맛이 나는 알코올 음료예요.',
    reason: '숙소에서 가볍게 마실 주류를 찾을 때 편의점에서 바로 고를 수 있어요.',
    sourceUrl: 'https://www.family.co.jp/goods/alcohol/5631094.html',
    sourceLabel: '패밀리마트 공식 주류',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'ministop-strawberry-soft',
    ko: '고호비 소프트 진한 딸기',
    ja: 'ごほうびソフト-濃い苺-',
    brand: 'ministop',
    category: 'ice',
    price: 572,
    taxRate: 8,
    releaseDate: '2026-11-13',
    area: '공식 페이지에 지역 표기 없음',
    storage: 'frozen',
    sale: 'on_sale',
    themes: ['sns'],
    description: '진한 딸기 맛을 살린 미니스톱 소프트크림이에요.',
    reason: '매장에서 바로 먹는 소프트크림이라 이동 중 휴식에 잘 맞아요.',
    sourceUrl: 'https://www.ministop.co.jp/syohin/sweets/softcream/gohoubisoft-koiichigo/',
    sourceLabel: '미니스톱 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'ministop-kinako-soft',
    ko: '흑당 콩가루 모찌 소프트',
    ja: '黒糖きな粉もちソフト',
    brand: 'ministop',
    category: 'ice',
    price: 594,
    taxRate: 8,
    releaseDate: '2026-10-23',
    area: '공식 페이지에 지역 표기 없음',
    storage: 'frozen',
    sale: 'on_sale',
    themes: ['sns'],
    description: '흑당과 콩가루, 모찌를 올린 미니스톱 소프트크림이에요.',
    reason: '일본식 디저트 조합을 매장에서 바로 맛볼 수 있는 시즌 상품이에요.',
    sourceUrl: 'https://www.ministop.co.jp/syohin/sweets/softcream/kinakomochisoft/',
    sourceLabel: '미니스톱 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
  },
  {
    id: 'other-yukimi',
    ko: '유키미 다이후쿠',
    ja: '雪見だいふく',
    brand: 'other',
    category: 'ice',
    price: 226,
    taxRate: 8,
    releaseLabel: '2026년 11월 하순부터 순차 발매',
    area: '전국',
    storage: 'frozen',
    sale: 'on_sale',
    themes: ['essential', 'sns'],
    description: '차가운 바닐라 아이스크림을 쫀득한 찹쌀떡으로 감싼 아이스크림이에요.',
    reason: '일본 편의점에서 오래 사랑받은 대표 아이스크림이라 한 번은 먹어 볼 만해요.',
    sourceUrl: 'https://www.lotte.co.jp/products/catalogue/ice/03/detail01.html',
    sourceLabel: '롯데 공식 상품 페이지',
    checkedAt: CONVINI_CHECKED_AT,
    photo: '/convini/yukimi.jpg',
    photoCredit: '사진: Ocdp / Wikimedia Commons / CC0',
    photoNote: '대표 패키지 사진이며 2026년 45주년 리뉴얼 실물과 다를 수 있어요.',
  },
  {
    id: 'other-pino',
    ko: '피노',
    ja: 'ピノ',
    brand: 'other',
    category: 'ice',
    area: '전국',
    storage: 'frozen',
    sale: 'on_sale',
    themes: ['essential'],
    description: '초콜릿 코팅 아이스크림을 한입 크기로 즐기는 모리나가의 대표 상품이에요.',
    reason: '편의점에서 쉽게 찾을 수 있고 나눠 먹기 좋은 작은 아이스크림이에요.',
    sourceUrl: 'https://pinoice.com/',
    sourceLabel: '모리나가 피노 공식 브랜드 사이트',
    checkedAt: CONVINI_CHECKED_AT,
    photo: '/convini/pino.jpg',
    photoCredit: '사진: 毒島みるく / Wikimedia Commons / CC0',
    photoNote: '대표 패키지 사진이며 현재 판매 패키지와 다를 수 있어요.',
  },
]

/** 공식 인기 순위가 확인된 상품이 하나라도 있는지. 없으면 UI에서 인기순을 숨긴다. */
export const hasPopularRanking = () => CONVINI_PRODUCTS.some(p => typeof p.popularRank === 'number')

export type ConviniFilter = {
  query?: string
  brand?: ConviniBrand | 'all'
  category?: ConviniCategory | 'all'
  limited?: boolean
  theme?: ConviniTheme | 'all'
  sort?: ConviniSort
}
export type ConviniSort = 'new' | 'price-asc' | 'price-desc' | 'name' | 'popular'

const norm = (s: string) => s.toLocaleLowerCase().replace(/\s+/g, '')

/** 상품명(한국어·일본어)과 브랜드·카테고리 이름으로 찾는다. */
export function matchesQuery(p: ConviniProduct, query: string): boolean {
  const q = norm(query)
  if (!q) return true
  return [p.ko, p.ja, BRAND_LABEL[p.brand], categoryOf(p.category)?.label ?? '']
    .some(s => norm(s).includes(q))
}

/** 카탈로그를 복사해 필터·정렬한다. 원본 배열은 바꾸지 않는다. */
export function filterProducts(filter: ConviniFilter = {}): ConviniProduct[] {
  const brand = filter.brand ?? 'all'
  const category = filter.category ?? 'all'
  const theme = filter.theme ?? 'all'
  const rows = CONVINI_PRODUCTS.filter(p =>
    (brand === 'all' || p.brand === brand) &&
    (category === 'all' || p.category === category) &&
    (!filter.limited || p.limited === true) &&
    (theme === 'all' || p.themes.includes(theme)) &&
    matchesQuery(p, filter.query ?? ''),
  )
  return sortProducts(rows, filter.sort ?? 'new')
}

export function sortProducts(rows: ConviniProduct[], sort: ConviniSort): ConviniProduct[] {
  const out = [...rows]
  const rank = (p: ConviniProduct) => p.popularRank ?? Number.MAX_SAFE_INTEGER
  if (sort === 'price-asc' || sort === 'price-desc') {
    const dir = sort === 'price-asc' ? 1 : -1
    return out.sort((a, b) => {
      if (a.price == null && b.price == null) return a.ko.localeCompare(b.ko, 'ko')
      if (a.price == null) return 1
      if (b.price == null) return -1
      return (a.price - b.price) * dir || a.ko.localeCompare(b.ko, 'ko')
    })
  }
  if (sort === 'name') return out.sort((a, b) => a.ko.localeCompare(b.ko, 'ko'))
  if (sort === 'popular') return out.sort((a, b) => rank(a) - rank(b) || a.ko.localeCompare(b.ko, 'ko'))
  return out.sort((a, b) => {
    const da = a.releaseDate ?? ''
    const db = b.releaseDate ?? ''
    return db.localeCompare(da) || a.ko.localeCompare(b.ko, 'ko')
  })
}

export function productsForTheme(theme: ConviniTheme, limit?: number): ConviniProduct[] {
  const rows = filterProducts({ theme, sort: 'new' })
  return limit == null ? rows : rows.slice(0, limit)
}

export function brandCount(brand: ConviniBrand): number {
  return CONVINI_PRODUCTS.filter(p => p.brand === brand).length
}

/** 같은 상품이 이미 사올 것에 있는지. 원본 링크가 같거나, 이름+판매처가 같으면 중복으로 본다. */
export function isProductInShopping(list: ShopItem[], product: ConviniProduct): boolean {
  const store = BRAND_LABEL[product.brand]
  return list.some(x =>
    (!!x.sourceUrl && x.sourceUrl === product.sourceUrl) ||
    (x.text === product.ko && x.store === store),
  )
}

/** 상품을 기존 ShopItem 모델로 바꾼다. 사진은 앱이 소유한 로컬 경로라 네트워크 호출이 없다. */
export function shopItemOf(product: ConviniProduct, useFor: ShopUse): ShopItem {
  const item: ShopItem = {
    id: uid(),
    text: product.ko,
    done: false,
    qty: 1,
    store: BRAND_LABEL[product.brand],
    sourceUrl: product.sourceUrl,
    sourceLabel: product.sourceLabel,
    useFor,
  }
  if (product.price != null) {
    item.price = product.price
    item.priceMode = 'included'
    item.taxRate = product.taxRate ?? 8
  }
  if (product.photo) item.image = product.photo
  // 일본어 상품명은 현지 매장에서 검색할 때 유용하다. 사용자가 메모에서 자유롭게 고칠 수 있다.
  item.memo = `일본어: ${product.ja}`
  return item
}

/** 중복이 아니면 목록 끝에 추가하고 true. 이미 있으면 아무것도 하지 않고 false. */
export function appendProduct(trip: { shopping: ShopItem[] }, product: ConviniProduct, useFor: ShopUse): boolean {
  if (isProductInShopping(trip.shopping, product)) return false
  trip.shopping.push(shopItemOf(product, useFor))
  return true
}

export function defaultUseFor(product: ConviniProduct): ShopUse {
  return product.bringHome ? 'bring' : 'eat'
}

/** 상품 상세에서 보여줄 100엔당 원화 환율. 직접 입력값만 쓰고 외부 API는 부르지 않는다. */
export const FX_KEY = 'pinlog.fx.jpy100krw'
export function readFx(): string {
  try { return typeof window === 'undefined' ? '' : localStorage.getItem(FX_KEY) ?? '' } catch { return '' }
}
export function writeFx(v: string): void {
  try { localStorage.setItem(FX_KEY, v) } catch { /* 저장소 사용 불가 */ }
}
export function krwOf(jpy: number, fx: string): number | null {
  const rate = Number(fx)
  return Number.isFinite(rate) && rate > 0 ? Math.round((jpy * rate) / 100) : null
}
