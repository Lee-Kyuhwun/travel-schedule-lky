/**
 * @file japanThemes.ts — 일본 음식·쇼핑 테마 가이드의 정적 데이터와 순수 매칭 함수
 *
 * 역할: 오사카·교토·나라의 음식 종류별 해설과 지역별 쇼핑 상권을 공식 출처와 함께 제공하고,
 *       기존 `SPOTS`·`discovery_places` 추천 항목을 음식/쇼핑 테마에 연결한다.
 * 데이터 원칙:
 *  - 확인한 사실만 쓴다. 가격은 공식 페이지에서 확인한 예시만 적고, 일반 가격대를 추정하지 않는다.
 *  - 매장 재고·현재 판매 여부·인기 순위는 만들지 않는다.
 *  - 같은 장소는 key 또는 정규화한 이름으로 한 번만 보여준다.
 *  - 트리플의 화면·문구·사진은 복제하지 않고, 주제-지역-장소로 이어지는 정보 구조만 참고했다.
 * 의존성: `curation.ts`의 `Spot`·`Kind` 타입만 쓴다. 외부 API·DB 호출은 없다.
 * Java 대응: 불변 카탈로그(enum + static List) + 중복 제거 Service.
 */

import type { Kind, Spot } from './curation.ts'
import { distanceMeters } from './lib/nearbyAlternatives.ts'

export const THEME_CHECKED_AT = '2026-12-01'

export type GuideLink = { label: string; url: string }
export type FoodGroupId = 'all' | 'teppan' | 'meat' | 'noodle' | 'rice' | 'sweet' | 'local'
export type FoodTheme = {
  id: string
  group: Exclude<FoodGroupId, 'all'>
  ko: string
  ja: string
  kicker: string
  summary: string
  what: string
  subtypes: { ko: string; ja: string; note: string }[]
  order: string[]
  /** 공식 출처에서 확인한 가격 예시. 확인하지 못하면 필드 자체를 만들지 않는다. */
  price?: { text: string; note: string; source: GuideLink }
  /** 검색어와 기존 장소 매칭에 쓰는 표기. */
  terms: string[]
  kinds: Kind[]
  /** 정적 큐레이션에서 직접 연결할 장소 key. */
  spotKeys: string[]
  searchText: string
  sources: GuideLink[]
}

export const FOOD_GROUPS: { id: FoodGroupId; label: string; note: string }[] = [
  { id: 'all', label: '전체', note: '오사카·교토·나라에서 자주 찾는 음식' },
  { id: 'teppan', label: '철판·길거리', note: '오코노미야키·네기야키·타코야키' },
  { id: 'meat', label: '고기·튀김', note: '쿠시카츠·야키니쿠·야키토리' },
  { id: 'noodle', label: '면', note: '라멘·츠케멘·우동·소바' },
  { id: 'rice', label: '밥·초밥', note: '돈카츠·스시·덴푸라·카레' },
  { id: 'sweet', label: '차·디저트', note: '말차·푸딩·일본식 디저트' },
  { id: 'local', label: '지역 전통', note: '오사카·교토·나라의 향토 음식' },
]

const OSAKA_OKONOMIYAKI: GuideLink = { label: '오사카 관광국 — 오코노미야키', url: 'https://osaka-info.jp/en/gourmet/gastronomy-okonomiyaki' }
const OSAKA_TAKOYAKI: GuideLink = { label: '오사카 관광국 — 타코야키', url: 'https://osaka-info.jp/en/gourmet/gastronomy-takoyaki' }
const OSAKA_KUSHIKATSU: GuideLink = { label: '오사카 관광국 — 쿠시카츠', url: 'https://osaka-info.jp/en/gourmet/gastronomy-kushikatsu' }
const OSAKA_YAKINIKU: GuideLink = { label: '오사카 관광국 — 야키니쿠', url: 'https://osaka-info.jp/en/gourmet/gastronomy-yakinikuhoru/' }
const OSAKA_RAMEN: GuideLink = { label: '오사카 관광국 — 라멘', url: 'https://osaka-info.jp/en/gourmet/gastronomy-ramen' }
const OSAKA_UDON: GuideLink = { label: '오사카 관광국 — 우동', url: 'https://osaka-info.jp/en/gourmet/gastronomy-udonsuki/' }
const OSAKA_SUSHI: GuideLink = { label: '오사카 관광국 — 오사카 스시', url: 'https://osaka-info.jp/en/gourmet/gastronomy-osakasushi' }
const OSAKA_CURRY: GuideLink = { label: '오사카 관광국 — 카레', url: 'https://osaka-info.jp/en/gourmet/gastronomy-curry/' }
const KYOTO_FOOD: GuideLink = { label: '교토시 공식 여행 가이드 — 음식', url: 'https://kyoto.travel/en/food-and-drink' }
const KYOTO_SOBA: GuideLink = { label: '교토시 공식 — 혼케 오와리야', url: 'https://kyoto.travel/en/restaurants/63.html' }
const KYOTO_FUSHIMI: GuideLink = { label: '교토시 공식 — 후시미의 겨울', url: 'https://kyoto.travel/en/hidden-gems/hidden-gems-of-kyoto-fushimi-in-winter' }
const KYOTO_NIGHT: GuideLink = { label: '교토시 공식 — 밤의 이자카야', url: 'https://kyoto.travel/en/travel-inspiration/kyoto-nightlife-local-bars-and-nighttime-strolls-to-enjoy' }
const KYOTO_FRANCOIS: GuideLink = { label: '교토시 공식 — 프랑수아', url: 'https://kyoto.travel/en/travel-inspiration/francois-kissashitsu' }
const NARA_GOURMET: GuideLink = { label: '나라시 관광협회 — 향토 음식', url: 'https://narashikanko.or.jp/en/feature/gourmet' }
const NARA_TASTE: GuideLink = { label: 'Visit Nara — 나라의 맛', url: 'https://www.visitnara.jp/lists-and-stories/story/flavors-of-nara-discover-the-regions-unique-cuisine' }
const JP_WIKI = (title: string): GuideLink => ({ label: '일본 위키백과 — ' + title, url: 'https://ja.wikipedia.org/wiki/' + encodeURIComponent(title) })

export const FOOD_THEMES: FoodTheme[] = [
  {
    id: 'okonomiyaki', group: 'teppan', ko: '오코노미야키·네기야키', ja: 'お好み焼き・ねぎ焼き',
    kicker: '오사카 철판의 기본',
    summary: '양배추 반죽을 철판에 둥글게 구워 소스와 마요네즈로 마무리하는 오사카의 대표 음식.',
    what: '밀가루를 다시마 육수에 풀고 다진 양배추를 넣어 철판에 굽습니다. 가게가 직접 구워 주는 곳이 많고, 완성된 위에 소스·마요네즈·가쓰오부시를 올립니다.',
    subtypes: [
      { ko: '오코노미야키', ja: 'お好み焼き', note: '돼지고기·해산물 등 원하는 재료를 넣는 기본형' },
      { ko: '네기야키', ja: 'ねぎ焼き', note: '양배추 대신 파를 많이 넣어 얇고 바삭하게 굽고 간장·레몬을 곁들이는 오사카 발상형' },
      { ko: '모단야키', ja: 'モダン焼き', note: '오코노미야키와 야키소바를 함께 구긴 형태' },
      { ko: '돈페이야키', ja: 'どんぺい焼き', note: '밀가루 반죽 대신 돼지고기와 달걀을 겹쳐 구운 형태' },
    ],
    order: [
      '가게가 구워 주면 다 익은 뒤 헤라(테코)로 잘라 앞접시에 덜어 먹습니다.',
      '소스·마요네즈·가쓰오부시는 테이블에서 취향껏 더합니다.',
      '네기야키는 소스 대신 간장과 레몬을 곁들이는 가게가 많습니다.',
    ],
    price: {
      text: '네기야키 야마모토 공개 메뉴 ¥1,170~¥2,090',
      note: '네기야키 전문점 한 곳의 공개 가격입니다. 일반 오코노미야키 가격대는 공식 출처에서 확인하지 못했어요.',
      source: { label: '네기야키 야마모토 메뉴', url: 'https://www.negiyaki-yamamoto.com/tenpo/' },
    },
    terms: ['お好み焼', 'オコノミヤキ', '오코노미야키', 'okonomiyaki', 'ねぎ焼', '네기야키', 'negiyaki'],
    kinds: ['food'], spotKeys: ['osaka:mizuno', 'osaka:fukutaro'],
    searchText: 'お好み焼き ねぎ焼き',
    sources: [OSAKA_OKONOMIYAKI, { label: '네기야키 야마모토', url: 'https://www.negiyaki-yamamoto.com/tenpo/' }],
  },
  {
    id: 'takoyaki', group: 'teppan', ko: '타코야키', ja: 'たこ焼き',
    kicker: '도톤보리의 간식',
    summary: '문어 조각을 넣은 묽은 반죽을 둥근 철판에서 굴려 굽는 오사카 길거리 음식.',
    what: '밀가루 반죽에 다진 문어·파·생강을 넣고 둥근 홈이 파인 철판에서 계속 굴려 공 모양으로 익힙니다. 겉은 바삭하고 속은 부드러운 상태로 먹습니다.',
    subtypes: [
      { ko: '소스 타코야키', ja: 'ソースたこ焼き', note: '단맛 나는 소스와 마요네즈, 가쓰오부시를 올리는 기본형' },
      { ko: '소금·간장', ja: '塩・醤油', note: '소스 대신 소금이나 간장으로 간을 하는 가게도 있다' },
      { ko: '네기마요', ja: 'ねぎマヨ', note: '다진 파와 마요네즈를 듬뿍 올린 형태' },
    ],
    order: [
      '보통 6~10개 단위로 주문합니다. 먹을 인원과 개수를 먼저 확인하세요.',
      '갓 구운 것은 매우 뜨거우니 앞접시에 덜어 조금 식힌 뒤 먹습니다.',
      '가게 앞에서 먹는 경우와 포장해 가는 경우의 주문 방식이 다를 수 있습니다.',
    ],
    terms: ['たこ焼', 'タコ焼', '타코야키', 'takoyaki', '다코야키'],
    kinds: ['food'], spotKeys: ['osaka:kukuru', 'osaka:kogaryu'],
    searchText: 'たこ焼き',
    sources: [OSAKA_TAKOYAKI],
  },
  {
    id: 'kushikatsu', group: 'meat', ko: '쿠시카츠', ja: '串カツ',
    kicker: '신세카이의 꼬치 튀김',
    summary: '고기·채소를 꼬치에 꿰어 튀겨 공용 소스에 한 번만 찍어 먹는 오사카 음식.',
    what: '소고기·새우·아스파라거스·달걀·치즈 등 다양한 재료를 꼬치에 꿰어 밀가루와 빵가루 옷을 입혀 튀깁니다. 신세카이의 쿠시카츠 골목이 대표적입니다.',
    subtypes: [
      { ko: '쿠시카츠', ja: '串カツ', note: '고기·채소를 꼬치째 튀긴 기본형' },
      { ko: '쿠시아게', ja: '串揚げ', note: '재료와 튀김옷에 따라 부르는 이름이 가게마다 다르다' },
      { ko: '도테야키', ja: 'どて焼き', note: '소고기 곱창을 된장 국물에 오래 졸인 곁들임 메뉴' },
    ],
    order: [
      '공용 소스 통에는 한 번만 찍습니다. 두 번 찍는 것은 금지되어 있습니다.',
      '양배추는 무료로 리필되는 경우가 많고, 소스에 찍지 않고 그대로 먹습니다.',
      '먹고 싶은 꼬치를 하나씩 주문하거나 정해진 세트를 고릅니다.',
    ],
    terms: ['串カツ', '串かつ', '串揚げ', '쿠시카츠', 'kushikatsu'],
    kinds: ['food'], spotKeys: ['osaka:daruma'],
    searchText: '串カツ',
    sources: [OSAKA_KUSHIKATSU],
  },
  {
    id: 'yakiniku', group: 'meat', ko: '야키니쿠', ja: '焼肉',
    kicker: '불판 위의 한 끼',
    summary: '소고기와 내장을 불판에 구워 소스에 찍어 먹는 일본식 구이 요리.',
    what: '얇게 썬 소고기·내장·채소를 테이블 불판에 직접 구워 먹습니다. 오사카 쓰루하시는 간사이 최대의 코리아타운으로 야키니쿠·호르몬몬가게가 모여 있습니다.',
    subtypes: [
      { ko: '야키니쿠', ja: '焼肉', note: '소고기·돼지고기·닭고기를 불판에 구워 먹는 기본형' },
      { ko: '호르몬', ja: 'ホルモン', note: '내장 부위를 구워 먹는 형태. 가게마다 부위와 손질이 다르다' },
      { ko: '츠케다레', ja: 'つけだれ', note: '고기를 구운 뒤 간장 베이스 소스에 찍어 먹는 간사이식 스타일' },
    ],
    order: [
      '인원과 부위를 말하고, 가게가 추천하는 구이 순서를 따르면 좋습니다.',
      '고기는 불판 가운데가 아니라 가장자리에서 천천히 익히면 타지 않습니다.',
      '부위별로 소스·소금 중 무엇이 맞는지 직원에게 물어보세요.',
    ],
    terms: ['焼肉', 'ホルモン', '야키니쿠', 'yakiniku', '호르몬'],
    kinds: ['food'], spotKeys: ['kyoto:kojima-kawaramachi'],
    searchText: '焼肉',
    sources: [OSAKA_YAKINIKU],
  },
  {
    id: 'yakitori', group: 'meat', ko: '야키토리', ja: '焼き鳥',
    kicker: '저녁 골목의 꼬치',
    summary: '닭고기와 채소를 꼬치에 꿰어 숯불에 구운 뒤 소금이나 타레로 먹는 음식.',
    what: '닭다리·닭날개·닭껍질·츠쿠네 등을 꼬치에 꿰어 숯불에 굽습니다. 이자카야에서는 안주로, 전문점에서는 꼬치를 하나씩 주문해 먹습니다.',
    subtypes: [
      { ko: '시오', ja: '塩', note: '소금으로 간을 해 재료의 맛을 살리는 방식' },
      { ko: '타레', ja: 'たれ', note: '간장·미림 베이스의 단맛 나는 소스를 발라 굽는 방식' },
      { ko: '츠쿠네', ja: 'つくね', note: '닭고기 다진 것을 뭉쳐 꼬치에 꿴 형태' },
      { ko: '야키토리 전문점', ja: '焼き鳥屋', note: '코스로 여러 부위를 조금씩 내는 가게도 있다' },
    ],
    order: [
      '소금(시오)과 타레 중 무엇으로 구울지 고를 수 있습니다.',
      '전문점은 꼬치를 하나씩 주문하고, 이자카야는 몇 개 세트로 내는 경우가 많습니다.',
      '이자카야에서 주문하지 않은 기본 안주(오토시)가 나오면 요금이 붙을 수 있습니다.',
    ],
    price: {
      text: '이자카야 기본 안주(오토시) 1인 ¥300~¥500',
      note: '교토시 공식 야간 가이드에 적힌 범위입니다. 꼬치 가격은 가게마다 달라 공식 출처에서 확인하지 못했어요.',
      source: KYOTO_NIGHT,
    },
    terms: ['焼き鳥', '焼鳥', 'やきとり', '야키토리', 'yakitori', 'つくね'],
    kinds: ['food'], spotKeys: [],
    searchText: '焼き鳥',
    sources: [KYOTO_NIGHT, JP_WIKI('焼き鳥')],
  },
  {
    id: 'ramen', group: 'noodle', ko: '라멘', ja: 'ラーメン',
    kicker: '한 그릇의 지역차',
    summary: '육수·간장·된장 등으로 만든 국물에 밀면을 넣은 일본의 대표 면 요리.',
    what: '돼지뼈·닭뼈·해산물·가쓰오부시 등으로 낸 국물에 밀면을 넣습니다. 오사카는 해산물·니보시 계열과 진한 라멘이, 교토는 담백한 계열이 함께 있습니다.',
    subtypes: [
      { ko: '돈코쓰', ja: '豚骨', note: '돼지뼈를 오래 끓인 진하고 뽀얀 국물' },
      { ko: '쇼유', ja: '醤油', note: '간장 베이스의 맑은 국물' },
      { ko: '미소', ja: '味噌', note: '된장을 풀어 넣은 구수한 국물' },
      { ko: '니보시', ja: '煮干し', note: '말린 멸치로 낸 해산물 향의 국물' },
    ],
    order: [
      '식권기가 있으면 메뉴를 고르고 식권을 직원에게 건넵니다.',
      '면의 익힘 정도(가타·후쓰)와 기름·간의 양은 주문할 때 조절할 수 있습니다.',
      '국물을 다 마시지 않아도 됩니다. 가게에 따라 스프를 남기는 것이 자연스럽습니다.',
    ],
    price: {
      text: '교토 후시미·모모야마 지역 대부분 1,000엔 미만',
      note: '교토시 공식 기사에 소개된 지역 라멘 가게의 메뉴 범위입니다. 모든 가게에 적용되는 가격은 아닙니다.',
      source: KYOTO_FUSHIMI,
    },
    terms: ['ラーメン', 'らーめん', '拉麺', '라멘', 'ramen', '中華そば'],
    kinds: ['food'], spotKeys: ['osaka:ichiran-annex', 'kyoto:daiichi-asahi'],
    searchText: 'ラーメン',
    sources: [OSAKA_RAMEN, KYOTO_FUSHIMI],
  },
  {
    id: 'tsukemen', group: 'noodle', ko: '츠케멘', ja: 'つけ麺',
    kicker: '찍어 먹는 라멘',
    summary: '면과 국물을 따로 내고, 면을 진한 국물에 찍어 먹는 라멘의 한 형태.',
    what: '삶은 면을 찬물에 식혀 따로 담고, 농축한 돼지뼈·해산물 국물을 별도 그릇에 냅니다. 면을 국물에 찍어 먹고, 마지막에 국물을 더해 마시는 가게도 있습니다.',
    subtypes: [
      { ko: '츠케멘', ja: 'つけ麺', note: '면과 국물을 분리해 내는 기본형' },
      { ko: '아쓰모리', ja: '熱盛り', note: '면을 차게 식히지 않고 따뜻하게 내는 방식' },
      { ko: '스프와리', ja: 'スープ割り', note: '남은 찍는 국물에 육수를 더해 마시는 마무리' },
    ],
    order: [
      '보통 차가운 면이 나옵니다. 따뜻한 면을 원하면 아쓰모리를 요청하세요.',
      '면을 한 번에 다 넣지 말고 먹을 만큼만 국물에 찍습니다.',
      '스프와리가 가능한지 마지막에 물어보면 좋습니다.',
    ],
    terms: ['つけ麺', '츠케멘', 'tsukemen', 'つけめん'],
    kinds: ['food'], spotKeys: [],
    searchText: 'つけ麺',
    sources: [OSAKA_RAMEN, JP_WIKI('つけ麺')],
  },
  {
    id: 'udon', group: 'noodle', ko: '우동', ja: 'うどん',
    kicker: '부드러운 간사이 국물',
    summary: '밀가루 면을 다시마·가쓰오 육수의 맑은 국물에 넣어 먹는 면 요리.',
    what: '오사카에서는 부드러운 면과 옅은 간사이식 국물을 선호합니다. 유부를 얹은 키츠네 우동은 오사카 센바에서 시작된 형태로 소개됩니다.',
    subtypes: [
      { ko: '키츠네 우동', ja: 'きつねうどん', note: '달게 조린 유부를 얹은 우동' },
      { ko: '카케 우동', ja: 'かけうどん', note: '국물과 면만 담백하게 낸 기본형' },
      { ko: '우동스키', ja: 'うどんすき', note: '전골에 우동을 넣어 먹는 오사카식 형태' },
    ],
    order: [
      '따뜻한 우동과 차가운 우동(자루) 중 무엇을 원하는지 먼저 고릅니다.',
      '키츠네·카케 등 기본 메뉴에 좋아하는 토핑을 더합니다.',
      '국물이 진하면 가게에 뜨거운 물을 요청해 조절할 수 있습니다.',
    ],
    terms: ['うどん', '饂飩', '우동', 'udon', 'きつねうどん'],
    kinds: ['food'], spotKeys: [],
    searchText: 'うどん',
    sources: [OSAKA_UDON, KYOTO_FOOD],
  },
  {
    id: 'soba', group: 'noodle', ko: '소바', ja: '蕎麦',
    kicker: '메밀의 향',
    summary: '메밀가루로 만든 가는 면을 찍는 국물이나 따뜻한 국물과 함께 먹는 면 요리.',
    what: '간사이는 우동이 중심이지만 교토에는 메밀 전문점이 많습니다. 청어를 달게 조려 얹은 니신소바는 교토에서 시작된 대표 메뉴로 소개됩니다.',
    subtypes: [
      { ko: '자루소바', ja: 'ざるそば', note: '찬 면을 별도 국물에 찍어 먹는 기본형' },
      { ko: '니신소바', ja: 'にしんそば', note: '달게 조린 청어를 얹은 교토 발상 소바' },
      { ko: '카케소바', ja: 'かけそば', note: '따뜻한 국물에 면을 넣은 형태' },
    ],
    order: [
      '찬 소바는 면을 국물에 반쯤만 찍어 먹습니다.',
      '메밀 향을 위해 처음 두입은 소금이나 국물 없이 먹는 가게도 있습니다.',
      '따뜻한 소바와 찬 소바 중 먼저 고르고, 토핑을 더합니다.',
    ],
    price: {
      text: '혼케 오와리야 호라이 소바 ¥2,160(세금 포함)',
      note: '교토시 공식 음식점 소개에 적힌 한 그릇 가격입니다. 다른 가게의 가격은 확인하지 못했어요.',
      source: KYOTO_SOBA,
    },
    terms: ['蕎麦', 'そば', '소바', 'soba', 'にしんそば', 'ざるそば'],
    kinds: ['food'], spotKeys: [],
    searchText: '蕎麦',
    sources: [KYOTO_FOOD, KYOTO_SOBA],
  },
  {
    id: 'tonkatsu', group: 'rice', ko: '돈카츠', ja: 'とんかつ',
    kicker: '바삭한 돼지고기 커틀릿',
    summary: '두툼한 돼지고기에 빵가루 옷을 입혀 튀긴 뒤 밥과 함께 먹는 일본식 커틀릿.',
    what: '돼지고기 안심·등심에 소금·후추로 간을 하고 밀가루·달걀·빵가루를 입혀 튀깁니다. 밥·양배추·된장국과 함께 정식으로 내는 가게가 많습니다.',
    subtypes: [
      { ko: '로스카츠', ja: 'ロースかつ', note: '지방이 있는 등심 부위를 튀긴 형태' },
      { ko: '히레카츠', ja: 'ヒレかつ', note: '살코기 안심 부위를 튀긴 형태' },
      { ko: '카츠동', ja: 'カツ丼', note: '튀긴 돈카츠를 달걀과 함께 밥 위에 올린 덮밥' },
    ],
    order: [
      '로스(등심)와 히레(안심) 중 지방 취향에 맞게 고릅니다.',
      '소스는 테이블에서 직접 붓고, 가게에 따라 소금·레몬을 함께 줍니다.',
      '밥과 양배추 리필 여부는 가게마다 다르니 먼저 확인하세요.',
    ],
    terms: ['とんかつ', 'トンカツ', '豚カツ', '돈카츠', 'tonkatsu', 'カツ丼'],
    kinds: ['food'], spotKeys: [],
    searchText: 'とんかつ',
    sources: [KYOTO_FOOD, JP_WIKI('とんかつ')],
  },
  {
    id: 'sushi', group: 'rice', ko: '스시', ja: '寿司',
    kicker: '밥과 생선의 균형',
    summary: '식초를 섞은 밥에 생선·해산물을 올린 초밥. 오사카에는 상자에 눌러 만드는 하코즈시가 있다.',
    what: '오사카의 대표 스시는 나무 틀에 눌러 만드는 하코즈시·오시즈시입니다. 고등어를 다시마에 싸서 만든 바테라, 새우·도미를 올린 압착 초밥이 있습니다.',
    subtypes: [
      { ko: '니기리', ja: '握り', note: '한입 크기의 밥 위에 생선을 올린 기본형' },
      { ko: '하코즈시', ja: '箱寿司', note: '틀에 눌러 네모나게 자른 오사카식 압착 초밥' },
      { ko: '바테라', ja: 'バッテラ', note: '고등어를 다시마에 싸서 만든 오사카의 대표 압착 초밥' },
      { ko: '마키', ja: '巻き', note: '김과 밥으로 재료를 말아 자른 형태' },
    ],
    order: [
      '카운터에서는 먹고 싶은 재료를 하나씩 주문합니다.',
      '회전 초밥은 접시를 받아 먹고, 마지막에 접시 수나 금액으로 계산합니다.',
      '하코즈시·바테라는 간장을 찍지 않고 그대로 먹는 형태로 소개됩니다.',
    ],
    terms: ['寿司', '鮨', 'すし', '스시', 'sushi', '箱寿司', 'バッテラ'],
    kinds: ['food'], spotKeys: ['nara:hiraso'],
    searchText: '寿司',
    sources: [OSAKA_SUSHI, KYOTO_FOOD],
  },
  {
    id: 'tempura', group: 'rice', ko: '덴푸라', ja: '天ぷら',
    kicker: '가볍게 튀긴 계절 재료',
    summary: '새우·생선·채소에 얇은 튀김옷을 입혀 바삭하게 튀긴 요리.',
    what: '교토에서는 덴푸라 전문점과 니시키 시장의 하모(붕장어) 튀김처럼 계절 재료를 즐기는 방식이 소개됩니다. 전문점에서는 튀긴 순서대로 하나씩 내는 코스도 있습니다.',
    subtypes: [
      { ko: '에비텐', ja: '海老天', note: '새우를 튀긴 대표 메뉴' },
      { ko: '야사이텐', ja: '野菜天', note: '가지·호박·고구마 등 채소 튀김' },
      { ko: '텐동', ja: '天丼', note: '튀김을 밥 위에 올리고 소스를 뿌린 덮밥' },
      { ko: '하모텐', ja: '鱧天', note: '교토 여름철 붕장어 튀김' },
    ],
    order: [
      '전문점은 코스로 주문하면 튀긴 순서대로 하나씩 나옵니다.',
      '소금·덴쓰유 중 취향에 맞게 찍어 먹습니다.',
      '니시키 시장처럼 노점이 많은 곳은 그 자리에서 먹는지 포장인지 먼저 확인하세요.',
    ],
    terms: ['天ぷら', '天麩羅', '덴푸라', 'tempura', '天丼', '鱧天'],
    kinds: ['food'], spotKeys: [],
    searchText: '天ぷら',
    sources: [KYOTO_FOOD, JP_WIKI('天ぷら')],
  },
  {
    id: 'curry', group: 'rice', ko: '일본식 카레', ja: 'カレーライス',
    kicker: '오사카의 카레 문화',
    summary: '밥에 걸쭉한 카레를 곁들인 일본식 카레. 오사카에는 독특한 카레 가게가 많다.',
    what: '메이지 시대에 전해진 인도 카레가 일본식 카레라이스로 자리 잡았습니다. 오사카에는 달고 나서 매운 옛날식 카레와 밀가루를 쓰지 않는 스파이스 카레가 함께 있습니다.',
    subtypes: [
      { ko: '카레라이스', ja: 'カレーライス', note: '밥에 카레를 걸쭉하게 끼얹은 기본형' },
      { ko: '카레우동', ja: 'カレーうどん', note: '카레 국물에 우동을 넣은 형태' },
      { ko: '드라이 카레', ja: 'ドライカレー', note: '국물 없이 볶아 낸 카레' },
      { ko: '스파이스 카레', ja: 'スパイスカレー', note: '밀가루를 적게 쓰고 향신료를 살린 새로운 형태' },
    ],
    order: [
      '카레의 매운 정도와 토핑(돈카츠·삶은 달걀·치즈)을 고릅니다.',
      '밥과 카레의 비율, 추가 소스는 가게마다 다릅니다.',
      '카레우동은 국물이 튀기 쉬우니 앞치마가 있는지 확인하세요.',
    ],
    terms: ['カレー', '카레', 'curry', 'カレーライス', 'カレーうどん'],
    kinds: ['food'], spotKeys: [],
    searchText: 'カレー',
    sources: [OSAKA_CURRY],
  },
  {
    id: 'matcha', group: 'sweet', ko: '말차', ja: '抹茶',
    kicker: '우지의 쓴맛과 향',
    summary: '가루로 만든 녹차를 물에 풀어 마시거나 아이스크림·파르페·화과자에 활용한 디저트.',
    what: '교토 우지 지역은 일본 차 재배의 중심지로 소개됩니다. 말차는 진한 농도의 차부터 우유·설탕을 더한 디저트까지 폭이 넓습니다.',
    subtypes: [
      { ko: '말차', ja: '抹茶', note: '가루를 체에 쳐 뜨거운 물에 풀어 마시는 기본형' },
      { ko: '말차 소프트', ja: '抹茶ソフト', note: '말차를 넣은 소프트아이스크림' },
      { ko: '말차 파르페', ja: '抹茶パフェ', note: '말차 아이스크림·젤리·시리얼을 층층이 담은 디저트' },
      { ko: '말차 화과자', ja: '抹茶菓子', note: '말차와 함께 내는 계절 생과자' },
    ],
    order: [
      '차를 마실 때는 진한 농도(코이차)와 연한 농도(우스차) 중 고를 수 있습니다.',
      '디저트는 말차의 쓴맛을 우유·단팥이 얼마나 가리는지 메뉴 설명을 보고 고르세요.',
      '차 전문점에서는 시음이나 포장 상담을 먼저 요청해도 됩니다.',
    ],
    terms: ['抹茶', '말차', 'matcha', '宇治茶', '抹茶スイーツ'],
    kinds: ['cafe', 'dessert', 'food'], spotKeys: ['kyoto:tsujiri', 'kyoto:ippodo'],
    searchText: '抹茶',
    sources: [KYOTO_FOOD, { label: '교토시 공식 — 교가시', url: 'https://kyoto.travel/en/travel-inspiration/enjoying-kyogashi-the-traditional-sweets-of-kyoto' }],
  },
  {
    id: 'pudding', group: 'sweet', ko: '푸딩', ja: 'プリン',
    kicker: '찻집의 단단한 푸딩',
    summary: '달걀·우유·설탕을 굳혀 만든 일본식 커스터드 푸딩. 단단한 식감과 캐러멜이 특징이다.',
    what: '교토의 오래된 찻집에서는 단단하게 굳힌 커스터드 푸딩을 커피·홍차와 함께 냅니다. 프랑수아는 1934년 문을 연 교토의 대표 찻집으로 소개됩니다.',
    subtypes: [
      { ko: '커스터드 푸딩', ja: 'カスタードプリン', note: '달걀·우유·설탕으로 만든 기본형' },
      { ko: '단단한 푸딩', ja: '固めプリン', note: '식감이 단단하고 캐러멜 쓴맛이 강한 찻집 스타일' },
      { ko: '푸딩 파르페', ja: 'プリンアラモード', note: '푸딩에 과일·아이스크림을 곁들인 디저트' },
    ],
    order: [
      '찻집에서는 음료와 디저트 세트로 주문하는 경우가 많습니다.',
      '푸딩의 단단함과 캐러멜 양은 가게마다 달라 메뉴 설명을 확인하세요.',
      '인기 찻집은 대기 시간이 길 수 있어 영업시간을 먼저 확인하는 편이 좋습니다.',
    ],
    terms: ['プリン', '푸딩', 'pudding', 'カスタード'],
    kinds: ['cafe', 'dessert'], spotKeys: ['kyoto:francois'],
    searchText: 'プリン 喫茶店',
    sources: [KYOTO_FRANCOIS],
  },
  {
    id: 'japanese-dessert', group: 'sweet', ko: '일본식 디저트', ja: '和スイーツ',
    kicker: '떡·팥·말차의 조합',
    summary: '다이후쿠·타이야키·도라야키·와라비모치처럼 떡과 팥을 중심으로 한 일본식 간식.',
    what: '찹쌀떡·밀가루 반죽에 단팥을 넣거나, 말차·콩가루·흑설탕 시럽을 곁들입니다. 지역마다 이름과 모양이 다릅니다.',
    subtypes: [
      { ko: '다이후쿠', ja: '大福', note: '찹쌀떡으로 단팥을 감싼 간식' },
      { ko: '타이야키', ja: 'たい焼き', note: '붕어 모양 틀에 반죽과 단팥을 넣어 구운 간식' },
      { ko: '도라야키', ja: 'どら焼き', note: '팬케이크 두 장 사이에 단팥을 넣은 간식' },
      { ko: '와라비모치', ja: 'わらび餅', note: '와라비 녹말을 굳혀 콩가루·흑설탕 시럽을 곁들인 디저트' },
    ],
    order: [
      '가게 앞에서 바로 먹는지, 포장해 가는지 먼저 확인합니다.',
      '팥의 단맛과 떡의 식감이 가게마다 달라 작은 크기부터 골라 보세요.',
      '여름에는 차가운 디저트, 겨울에는 따뜻한 타이야키가 잘 어울립니다.',
    ],
    terms: ['大福', 'たい焼き', 'どら焼き', 'わらび餅', '和菓子', '다이후쿠', '타이야키', '도라야키'],
    kinds: ['dessert', 'cafe'], spotKeys: ['nara:nakatanidou'],
    searchText: '和菓子 たい焼き',
    sources: [KYOTO_FOOD, NARA_GOURMET],
  },
  {
    id: 'osaka-local', group: 'local', ko: '오사카 향토 음식', ja: '大阪の郷土料理',
    kicker: '상자 초밥과 유부 우동',
    summary: '오사카에서 시작되었거나 오사카식으로 발전한 하코즈시·바테라·키츠네 우동 같은 향토 음식.',
    what: '오사카는 상인 도시로 발전하며 보관과 이동이 쉬운 음식이 발달했습니다. 나무 틀에 눌러 만든 하코즈시와 다시마에 싼 바테라, 달게 조린 유부를 얹은 키츠네 우동이 대표적입니다.',
    subtypes: [
      { ko: '하코즈시', ja: '箱寿司', note: '틀에 눌러 네모로 자른 오사카식 압착 초밥' },
      { ko: '바테라', ja: 'バッテラ', note: '고등어와 다시마를 쓴 압착 초밥' },
      { ko: '키츠네 우동', ja: 'きつねうどん', note: '달게 조린 유부를 얹은 우동' },
      { ko: '오사카 야사이', ja: '大阪野菜', note: '전통 채소를 사용한 반찬과 요리' },
    ],
    order: [
      '하코즈시·바테라는 간장을 찍지 않고 그대로 먹는 형태가 많습니다.',
      '우동은 따뜻한 국물과 찬 메뉴 중 골라 토핑을 더합니다.',
      '시장·백화점 식품관에서는 포장 단위와 보관 방법을 확인하세요.',
    ],
    terms: ['箱寿司', 'バッテラ', '하코즈시', '바테라', 'きつねうどん', '키츠네 우동', '大阪野菜'],
    kinds: ['food', 'shopping'], spotKeys: ['osaka:kuromon'],
    searchText: '箱寿司 バッテラ',
    sources: [OSAKA_SUSHI, OSAKA_UDON],
  },
  {
    id: 'kyoto-local', group: 'local', ko: '교토 향토 음식', ja: '京の郷土料理',
    kicker: '오반자이와 유도후',
    summary: '교토의 집밥 오반자이, 유도후·유바, 니신소바, 교가시처럼 교토에서 발전한 음식.',
    what: '교토의 향토 음식은 채소·두부·말린 생선을 오래 활용한 것이 특징입니다. 오반자이는 집에서 먹던 반찬을 한 상에 차린 것이고, 유도후는 다시마 국물에 두부를 데쳐 먹습니다.',
    subtypes: [
      { ko: '오반자이', ja: 'おばんざい', note: '교토의 집밥 반찬을 조금씩 모은 상차림' },
      { ko: '유도후', ja: '湯豆腐', note: '다시마 국물에 두부를 데쳐 먹는 담백한 요리' },
      { ko: '유바', ja: '湯葉', note: '두유를 가열해 표면에 생긴 막을 걷어 낸 음식' },
      { ko: '니신소바', ja: 'にしんそば', note: '달게 조린 청어를 얹은 교토 발상 소바' },
      { ko: '교가시', ja: '京菓子', note: '계절과 차 시음에 맞춘 교토의 과자' },
    ],
    order: [
      '오반자이는 몇 가지 반찬을 조금씩 고르는 형태입니다. 밥·국과 함께 주문하세요.',
      '유도후는 끓는 국물에서 두부를 건져 간장·파·가쓰오부시를 곁들입니다.',
      '교가시는 말차와 함께 내는 경우가 많아 차의 농도를 먼저 고릅니다.',
    ],
    terms: ['おばんざい', '오반자이', '湯豆腐', '유도후', '湯葉', '유바', 'にしんそば', '니신소바', '京菓子', '교가시'],
    kinds: ['food', 'cafe', 'dessert'], spotKeys: ['kyoto:nishiki', 'kyoto:ippodo', 'kyoto:tsujiri'],
    searchText: 'おばんざい 湯豆腐',
    sources: [KYOTO_FOOD, { label: '교토시 공식 — 교가시', url: 'https://kyoto.travel/en/travel-inspiration/enjoying-kyogashi-the-traditional-sweets-of-kyoto' }],
  },
  {
    id: 'nara-local', group: 'local', ko: '나라 향토 음식', ja: '奈良の郷土料理',
    kicker: '감잎과 차죽',
    summary: '감잎 초밥·나라즈케·차죽·미와 소면처럼 나라 지역에서 이어 온 향토 음식.',
    what: '바다에서 먼 나라에서는 생선을 오래 보관하는 방법이 발달했습니다. 고등어·연어 초밥을 감잎에 싸는 감잎 초밥, 술지게미에 절이는 나라즈케, 호지차로 끓인 차죽이 대표적입니다.',
    subtypes: [
      { ko: '감잎 초밥', ja: '柿の葉寿司', note: '초밥을 감잎에 싸서 향과 보관성을 더한 향토 음식' },
      { ko: '나라즈케', ja: '奈良漬け', note: '오이·수박 등을 술지게미에 오래 절인 반찬' },
      { ko: '차죽', ja: '茶粥', note: '호지차로 쌀을 끓인 나라의 죽' },
      { ko: '미와 소면', ja: '三輪そうめん', note: '미와 지역에서 만드는 가는 밀면' },
      { ko: '쿠즈모치', ja: '葛餅', note: '요시노 쿠즈를 쓴 떡' },
    ],
    order: [
      '감잎 초밥은 감잎을 벗기고 먹습니다. 포장은 보관 시간을 확인하세요.',
      '나라즈케는 짠맛이 강하니 밥이나 차와 함께 조금씩 먹습니다.',
      '차죽은 아침 식사나 담백한 한 끼로 주문할 수 있습니다.',
    ],
    terms: ['柿の葉寿司', '감잎 초밥', '가키노하즈시', '奈良漬', '나라즈케', '茶粥', '차죽', '三輪そうめん', '미와 소면', '葛餅'],
    kinds: ['food', 'dessert', 'shopping'], spotKeys: ['nara:hiraso', 'nara:nakatanidou'],
    searchText: '柿の葉寿司 奈良',
    sources: [NARA_GOURMET, NARA_TASTE],
  },
]

/** 같은 이름의 장소를 두 번 보여주지 않기 위한 비교용 이름. */
const nameKey = (spot: Pick<Spot, 'ko' | 'ja'>) =>
  [spot.ko, spot.ja].map(value => value.toLocaleLowerCase().replace(/[\s\-·・()（）]/g, '')).filter(Boolean)

const validCoord = (spot: Pick<Spot, 'lat' | 'lng'>) =>
  Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && Math.abs(spot.lat) <= 90 && Math.abs(spot.lng) <= 180

/**
 * 수집 피드의 긴 이름과 큐레이션 이름이 같은 가게를 가리키는지 판단한다.
 * 이름이 서로 포함하면서 80m 안에 있을 때만 중복으로 본다. 같은 이름의 다른 지점은 거리로 남긴다.
 */
const samePlace = (a: Spot, b: Spot) => {
  if (a.key === b.key) return true
  if (!validCoord(a) || !validCoord(b) || distanceMeters(a, b) > 80) return false
  const aNames = nameKey(a)
  const bNames = nameKey(b)
  return aNames.some(aName => bNames.some(bName =>
    aName === bName || (aName.length >= 6 && bName.length >= 6 && (aName.includes(bName) || bName.includes(aName)))))
}

const sourceRank = (spot: Spot) => spot.award ? 3 : spot.evidence ? 1 : 0

/** 음식 테마에 맞는 기존 장소를 고르고, key·이름이 같은 중복을 제거한다. */
export function foodSpotsFor(theme: FoodTheme, spots: readonly Spot[], limit = 4): Spot[] {
  const linked = new Set(theme.spotKeys)
  const matched = spots.filter(spot => {
    if (linked.has(spot.key)) return true
    if (!theme.kinds.includes(spot.kind)) return false
    const haystack = [spot.ko, spot.ja, spot.tag, spot.intro].join(' ').toLocaleLowerCase()
    return theme.terms.some(term => haystack.includes(term.toLocaleLowerCase()))
  })
  const ranked = matched
    .map(spot => ({ spot, rank: (linked.has(spot.key) ? 4 : 0) + sourceRank(spot) }))
    .sort((a, b) => b.rank - a.rank || a.spot.ko.localeCompare(b.spot.ko, 'ko'))
  const found: Spot[] = []
  for (const { spot } of ranked) {
    if (found.some(kept => samePlace(spot, kept))) continue
    found.push(spot)
    if (found.length >= limit) break
  }
  return found
}

export type ShoppingCategoryId =
  | 'fashion' | 'vintage' | 'daily' | 'drug' | 'department' | 'character' | 'souvenir' | 'convini'

export type ShoppingCategory = {
  id: ShoppingCategoryId
  ko: string
  ja: string
  kicker: string
  intro: string
  lookFor: string[]
  watch: string
  areaIds: string[]
  links: GuideLink[]
}

export type ShoppingBrand = { name: string; note: string; url: string }
export type ShoppingArea = {
  id: string
  ko: string
  ja: string
  city: 'osaka' | 'kyoto' | 'nara'
  station: string
  intro: string
  categories: ShoppingCategoryId[]
  spotKeys: string[]
  brands: ShoppingBrand[]
  sources: GuideLink[]
}

export const SHOPPING_CATEGORIES: ShoppingCategory[] = [
  {
    id: 'fashion', ko: '유니클로·GU 의류', ja: 'ユニクロ・GU',
    kicker: '매일 입는 기본옷',
    intro: '유니클로와 GU는 난바·신사이바시·우메다·교토 중심에 매장이 있습니다. 한국보다 저렴한 기본 아이템과 일본 한정 컬래버레이션을 찾는 여행자가 많습니다.',
    lookFor: ['유니클로 UT 그래픽 티셔츠', 'GU 기본 상의·팬츠', '계절 이너웨어·양말'],
    watch: '매장별 취급 상품과 재고는 확인하지 않았습니다. 방문 전 공식 매장 페이지에서 영업시간과 재고 조회 가능 여부를 확인하세요.',
    areaIds: ['shinsaibashi', 'umeda', 'kyoto'],
    links: [
      { label: '유니클로 매장 찾기', url: 'https://map.uniqlo.com/jp/ja/' },
      { label: 'GU 매장 찾기', url: 'https://map.gu-global.com/jp/ja/' },
    ],
  },
  {
    id: 'vintage', ko: '빈티지·셀렉트숍', ja: '古着・セレクトショップ',
    kicker: '한 벌뿐인 옷',
    intro: '오사카 아메리카무라와 오렌지 스트리트에는 빈티지 의류·셀렉트숍·가구 편집숍이 모여 있습니다. 덴노지 시텐노지에서는 월 2회 벼룩시장이 열린다고 소개됩니다.',
    lookFor: ['빈티지 데님·셔츠', '중고 의류·가방', '셀렉트숍 편집 상품'],
    watch: '빈티지 상품은 재고와 상태가 매번 달라 온라인으로 확인할 수 없습니다. 가게에서 상태·사이즈를 직접 확인하세요.',
    areaIds: ['shinsaibashi', 'tennoji'],
    links: [
      { label: '오사카 관광국 — 아메리카무라', url: 'https://osaka-info.jp/en/spot/america-mura-american-village' },
      { label: '오사카 관광국 — 오렌지 스트리트', url: 'https://osaka-info.jp/en/spot/tachibana-dori-orange-street' },
      { label: '오사카 관광국 — 시텐노지 벼룩시장', url: 'https://osaka-info.jp/en/spot/shitennoji-temple' },
    ],
  },
  {
    id: 'daily', ko: '일본 생활용품', ja: '生活用品・台所用品',
    kicker: '부엌과 집의 도구',
    intro: '오사카 센니치마에 도구야스지에는 식칼·식기·조리도구 가게가 이어집니다. 덴노지 Q’s Mall의 Hands와 교토 에비스가와도리에서도 생활잡화·식기를 볼 수 있습니다.',
    lookFor: ['식칼·조리도구', '그릇·젓가락 받침', '손수건·목욕용품'],
    watch: '식칼은 기내 반입과 위탁 수하물 규정이 다릅니다. 구매 전 항공사 규정을 확인하세요. 가격·재고는 확인하지 않았습니다.',
    areaIds: ['namba', 'tennoji', 'kyoto'],
    links: [
      { label: 'JNTO — 오사카 쇼핑', url: 'https://www.japan.travel/en/story/shopping-in-osaka-an-overview/' },
      { label: '오사카 관광국 — 아베노 Q’s Mall', url: 'https://osaka-info.jp/en/spot/abeno-qs-mall' },
      { label: '교토시 공식 — 에비스가와도리', url: 'https://kyoto.travel/en/travel-inspiration/ebisugawadori-street' },
    ],
  },
  {
    id: 'drug', ko: '드럭스토어', ja: 'ドラッグストア',
    kicker: '약·화장품·생활잡화',
    intro: '신사이바시와 교토 니시키 시장·교토 포르타에는 드럭스토어가 있습니다. 의약품·화장품·건강식품을 한 곳에서 볼 수 있습니다.',
    lookFor: ['상비약·밴드', '화장품·마스크팩', '건강식품·여행용품'],
    watch: '의약품 성분과 한국 반입 규정은 별도로 확인해야 합니다. 매장별 재고·할인·면세 가능 여부는 확인하지 않았습니다.',
    areaIds: ['shinsaibashi', 'kyoto', 'namba'],
    links: [
      { label: '오사카 관광국 — 코쿠민 드럭', url: 'https://osaka-info.jp/en/spot/kokumin' },
      { label: '교토 니시키 — 스기 약국', url: 'https://www.kyoto-nishiki.or.jp/en/stores/sugidrug/' },
      { label: '스기 약국 공식', url: 'https://www.sugi-net.jp/en' },
    ],
  },
  {
    id: 'department', ko: '백화점·쇼핑몰', ja: '百貨店・ショッピングモール',
    kicker: '한곳에서 해결',
    intro: '난바·우메다·덴노지·교토역에는 백화점과 대형 쇼핑몰이 역과 이어집니다. 지하 식품관(데파치카)은 간식·기념품을 고르기 좋습니다.',
    lookFor: ['백화점 지하 식품관', '패션·잡화 브랜드', '계절 팝업·한정 상품'],
    watch: '브랜드 입점과 영업시간은 바뀔 수 있습니다. 각 시설 공식 페이지에서 확인하세요. 상품 가격·재고는 확인하지 않았습니다.',
    areaIds: ['namba', 'shinsaibashi', 'umeda', 'tennoji', 'kyoto'],
    links: [
      { label: '오사카 관광국 — 백화점 지하 식품관', url: 'https://osaka-info.jp/en/gourmet/gastronomy-depachika/' },
      { label: '오사카 관광국 — 난바 파크스', url: 'https://osaka-info.jp/en/spot/namba-parks' },
      { label: '교토시 공식 — 시조·가와라마치', url: 'https://kyoto.travel/en/areas/central' },
    ],
  },
  {
    id: 'character', ko: '캐릭터·애니메이션', ja: 'キャラクター・アニメ',
    kicker: '굿즈와 피규어',
    intro: '덴덴타운은 서일본의 애니메이션·장난감 거리로 소개됩니다. 우메다·신사이바시·덴노지에는 캐릭터 숍과 애니메이트 매장이 있습니다.',
    lookFor: ['캐릭터 굿즈', '피규어·프라모델', '만화·애니메이션 관련 상품'],
    watch: '한정 상품·재고는 매장마다 다르고 온라인으로 확인되지 않습니다. 재판매 상품은 상태와 가격을 직접 확인하세요.',
    areaIds: ['namba', 'shinsaibashi', 'umeda', 'tennoji'],
    links: [
      { label: '오사카 관광국 — 애니메이션 코스', url: 'https://osaka-info.jp/en/modelcourse/course-research-anime' },
      { label: '애니메이트 덴노지', url: 'https://www.animate.co.jp/en/shop/tennoji/' },
      { label: '애니메이트 교토', url: 'https://www.animate.co.jp/en/shop/kyoto/' },
    ],
  },
  {
    id: 'souvenir', ko: '지역 기념품', ja: 'お土産・名産品',
    kicker: '집에 가져갈 맛',
    intro: '교토 니시키 시장의 쓰케모노·말차·화과자, 히가시야마의 공예품, 나라의 감잎 초밥·나라즈케가 대표적입니다. 나라시 관광협회는 기념품 목록을 공개하고 있습니다.',
    lookFor: ['쓰케모노·말차·화과자', '감잎 초밥·나라즈케', '부채·도자기·소품'],
    watch: '식품은 보관 기간과 반입 규정을 확인하세요. 가격과 매장 재고는 확인하지 않았습니다.',
    areaIds: ['kyoto', 'nara', 'namba'],
    links: [
      { label: '교토시 공식 — 기념품', url: 'https://kyoto.travel/en/travel-inspiration/kyoto-souvenirs-you-cant-leave-without' },
      { label: '나라시 관광협회 — 기념품', url: 'https://narashikanko.or.jp/en/feature/souvenir' },
      { label: '오사카 관광국 — 구로몬 시장', url: 'https://osaka-info.jp/en/spot/gastronomy-kuromon' },
    ],
  },
  {
    id: 'convini', ko: '편의점 상품', ja: 'コンビニ商品',
    kicker: '33개 공식 확인 상품',
    intro: 'PINLOG 편의점 도감은 세븐일레븐·패밀리마트·로손·미니스톱의 공식 상품 페이지에서 확인한 33개 상품을 정리했습니다. 기존 사올 것 리스트에 바로 담을 수 있습니다.',
    lookFor: ['공식 확인 상품 33개', '한정·지역 한정 상품', '상온 보관 가능한 기념품'],
    watch: '매장별 재고와 현재 판매 여부는 확인하지 않았습니다. 상품 상세의 공식 원본 링크에서 판매 상태를 확인하세요.',
    areaIds: [],
    links: [],
  },
]

export const SHOPPING_AREAS: ShoppingArea[] = [
  {
    id: 'namba', ko: '난바', ja: 'なんば', city: 'osaka',
    station: '난카이 난바역 · 오사카 메트로 난바역',
    intro: '난바 파크스·난바 워크·난바 CITY·다카시마야가 역 주변에 모여 있습니다. 구로몬 시장은 걸어서 이어지며, 식품·생활잡화·기념품을 함께 보기 좋습니다.',
    categories: ['department', 'daily', 'drug', 'souvenir', 'character'],
    spotKeys: ['osaka:kuromon', 'osaka:denden'],
    brands: [
      { name: '난바 파크스', note: '파크스 가든과 패션·잡화 매장이 있는 쇼핑몰', url: 'https://nambaparks.com/' },
      { name: '난바 워크', note: '난바역과 이어지는 지하 상점가', url: 'https://www.nambawalk.com/' },
      { name: '난바 CITY', note: '난카이 난바역 빌딩의 쇼핑몰', url: 'https://www.nambacity.com/' },
      { name: '다카시마야 오사카', note: '난바역과 이어지는 백화점, 지하 식품관', url: 'https://www.takashimaya.co.jp/osaka/' },
    ],
    sources: [
      { label: '오사카 관광국 — 난바 파크스', url: 'https://osaka-info.jp/en/spot/namba-parks' },
      { label: '오사카 관광국 — 난바 워크', url: 'https://osaka-info.jp/en/spot/namba-walk' },
      { label: '오사카 관광국 — 다카시마야', url: 'https://osaka-info.jp/en/spot/osaka-takashimaya' },
    ],
  },
  {
    id: 'shinsaibashi', ko: '신사이바시', ja: '心斎橋', city: 'osaka',
    station: '오사카 메트로 신사이바시역 · 난바역',
    intro: '신사이바시스지 상점가는 지붕이 있어 비 오는 날에도 걷기 좋습니다. 다이마루·PARCO 같은 백화점과 유니클로 대형점, 아메리카무라의 빈티지 숍이 가깝습니다.',
    categories: ['fashion', 'vintage', 'department', 'drug', 'character'],
    spotKeys: ['osaka:shinsaibashi', 'osaka:denden'],
    brands: [
      { name: '다이마루 신사이바시', note: '신사이바시의 백화점, 지하 식품관', url: 'https://www.daimaru.co.jp/shinsaibashi/' },
      { name: 'PARCO 신사이바시', note: '캐릭터·패션 매장이 있는 쇼핑몰', url: 'https://shinsaibashi.parco.jp/' },
      { name: '유니클로 신사이바시', note: '신사이바시스지의 대형점, B1~4층', url: 'https://map.uniqlo.com/jp/ja/detail/10101812' },
      { name: '아메리카무라·오렌지 스트리트', note: '빈티지·셀렉트숍·가구 편집숍 골목', url: 'https://osaka-info.jp/en/spot/america-mura-american-village' },
    ],
    sources: [
      { label: '오사카 관광국 — 신사이바시스지', url: 'https://osaka-info.jp/en/spot/shinsaibashi-suji-shopping-street' },
      { label: '오사카 관광국 — 아메리카무라', url: 'https://osaka-info.jp/en/spot/america-mura-american-village' },
      { label: '유니클로 신사이바시', url: 'https://map.uniqlo.com/jp/ja/detail/10101812' },
    ],
  },
  {
    id: 'umeda', ko: '우메다', ja: '梅田', city: 'osaka',
    station: '오사카 메트로 우메다역 · JR 오사카역',
    intro: '그랜드 프론트·한큐 우메다 본점·LUCUA·LINKS UMEDA가 오사카역과 우메다역 사이에 이어집니다. 유니클로 우메다와 GU LUCUA도 이 구역에 있습니다.',
    categories: ['fashion', 'department', 'daily', 'character'],
    spotKeys: ['osaka:sky'],
    brands: [
      { name: '그랜드 프론트 오사카', note: '오사카역 북쪽의 쇼핑·레스토랑 시설', url: 'https://www.grandfront-osaka.jp/' },
      { name: '한큐 우메다 본점', note: '오사카역과 이어지는 백화점', url: 'https://www.hankyu-dept.co.jp/honten/' },
      { name: 'LUCUA / LUCUA 1100', note: '오사카역 빌딩의 패션·잡화 쇼핑몰', url: 'https://www.lucua.jp/' },
      { name: 'GU LUCUA 1100', note: 'LUCUA 1100 지하 1층 GU 매장', url: 'https://www.lucua.jp/en/shopguide/id769_e.html' },
      { name: '유니클로 우메다', note: 'LINKS UMEDA 1~2층, 공식 매장 안내', url: 'https://map.uniqlo.com/jp/ja/detail/119006' },
    ],
    sources: [
      { label: '오사카 관광국 — 한큐 우메다', url: 'https://osaka-info.jp/en/spot/hankyu-umeda-main-store/' },
      { label: 'JNTO — 오사카 쇼핑', url: 'https://www.japan.travel/en/story/shopping-in-osaka-an-overview/' },
      { label: '그랜드 프론트 오사카', url: 'https://www.grandfront-osaka.jp/' },
    ],
  },
  {
    id: 'tennoji', ko: '덴노지', ja: '天王寺', city: 'osaka',
    station: 'JR 덴노지역 · 오사카 메트로 덴노지역',
    intro: '아베노 하루카스 긴테쓰 본점과 아베노 Q’s Mall이 역에 붙어 있습니다. Q’s Mall에는 대형 Hands가 있어 생활용품을 한 번에 보기 좋습니다.',
    categories: ['department', 'daily', 'character', 'vintage'],
    spotKeys: ['osaka:harukas'],
    brands: [
      { name: '아베노 하루카스 긴테쓰 본점', note: '하루카스의 백화점, 지하~14층', url: 'https://abenoharukas.d-kintetsu.co.jp/' },
      { name: '아베노 Q’s Mall', note: '패션·생활잡화·Hands가 있는 쇼핑몰', url: 'https://abenoqs.jp/' },
      { name: 'Hands 아베노 Q’s Mall', note: '생활용품·문구·취미용품 대형 매장', url: 'https://hands.net/shop/abeno/' },
      { name: '애니메이트 덴노지', note: '캐릭터·애니메이션 굿즈 매장', url: 'https://www.animate.co.jp/en/shop/tennoji/' },
    ],
    sources: [
      { label: '오사카 관광국 — 아베노 하루카스', url: 'https://osaka-info.jp/en/spot/abeno-harukas-kintetsu-main-store' },
      { label: '오사카 관광국 — 아베노 Q’s Mall', url: 'https://osaka-info.jp/en/spot/abeno-qs-mall' },
      { label: '애니메이트 덴노지', url: 'https://www.animate.co.jp/en/shop/tennoji/' },
    ],
  },
  {
    id: 'kyoto', ko: '교토', ja: '京都', city: 'kyoto',
    station: 'JR 교토역 · 한큐 교토 가와라마치역',
    intro: '교토역 빌딩의 이세탄·포르타, 가와라마치의 BAL·아반티, 니시키 시장과 히가시야마의 산넨자카가 대표 상권입니다. 기념품은 니시키·산넨자카·교토역에 모여 있습니다.',
    categories: ['fashion', 'department', 'daily', 'drug', 'character', 'souvenir'],
    spotKeys: ['kyoto:nishiki', 'kyoto:sannenzaka'],
    brands: [
      { name: 'JR 교토 이세탄', note: '교토역 빌딩의 백화점, 지하 식품관', url: 'https://www.isetan.mistore.jp/kyoto.html' },
      { name: '교토 포르타', note: '교토역 지하 상점가', url: 'https://www.porta.co.jp/' },
      { name: '교토 아반티', note: '교토역 남쪽의 쇼핑몰, 드럭스토어·캐릭터 숍', url: 'https://www.kyoto-avanti.com/' },
      { name: '교토 BAL', note: '가와라마치의 셀렉트숍·편집 매장', url: 'https://www.bal-kyoto.com/' },
      { name: '니시키 시장', note: '쓰케모노·말차·화과자·기념품', url: 'https://www.kyoto-nishiki.or.jp/' },
    ],
    sources: [
      { label: '교토시 공식 — 시조·가와라마치', url: 'https://kyoto.travel/en/areas/central' },
      { label: '교토시 공식 — 니시키 시장', url: 'https://kyoto.travel/en/destinations/kyoto-nishiki-food-market' },
      { label: '교토시 공식 — 기념품', url: 'https://kyoto.travel/en/travel-inspiration/kyoto-souvenirs-you-cant-leave-without' },
    ],
  },
  {
    id: 'nara', ko: '나라', ja: '奈良', city: 'nara',
    station: '긴테쓰 나라역 · JR 나라역',
    intro: '나라마치의 모치이도노 센터가이와 히가시무키 상점가, 나라 산조도리가 이어집니다. 감잎 초밥·나라즈케·사케를 살 수 있는 상점과 공방이 모여 있습니다.',
    categories: ['souvenir', 'daily', 'drug'],
    spotKeys: ['nara:mochiidono', 'nara:harushika'],
    brands: [
      { name: '모치이도노 센터가이', note: '긴테쓰 나라역에서 이어지는 아케이드', url: 'https://www.mochiidono.com/' },
      { name: '히가시무키 상점가', note: '나라역 앞의 쇼핑 아케이드', url: 'https://www.higashimuki.jp/' },
      { name: '나라 산조도리', note: '식당·카페·기념품 가게가 모인 거리', url: 'https://www.visitnara.jp/' },
      { name: '하루시카 이마니시 세이베이 상점', note: '나라 양조장의 사케 시음·매장', url: 'https://www.harushika.com/' },
    ],
    sources: [
      { label: '나라시 관광협회 — 기념품', url: 'https://narashikanko.or.jp/en/feature/souvenir' },
      { label: 'Visit Nara — 나라마치', url: 'https://www.visitnara.jp/' },
      { label: '모치이도노 상점가', url: 'https://www.mochiidono.com/' },
    ],
  },
]

export const shoppingAreaOf = (id: string) => SHOPPING_AREAS.find(area => area.id === id)
export const shoppingCategoryOf = (id: ShoppingCategoryId) => SHOPPING_CATEGORIES.find(category => category.id === id)

/** 상권의 기존 장소를 key 순서대로, 중복 없이 돌려준다. */
export function shoppingSpotsFor(area: ShoppingArea, spots: readonly Spot[]): Spot[] {
  const byKey = new Map(spots.map(spot => [spot.key, spot]))
  const seen = new Set<string>()
  const found: Spot[] = []
  for (const key of area.spotKeys) {
    if (seen.has(key)) continue
    const spot = byKey.get(key)
    if (!spot) continue
    seen.add(key)
    found.push(spot)
  }
  return found
}
