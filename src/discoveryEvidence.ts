/** 여행 홈 편집 근거. 공개 문서의 사실과 원본 링크를 선별하고 소개는 직접 쓴다. */
import type { Spot } from './curation.ts'

export type DiscoverySource = {
  label: string
  url: string
  /** 같은 발행처의 보도자료, 채널, 번역본은 독립 출처 하나로 취급한다. */
  publisher: string
  kind: 'official' | 'editorial' | 'social' | 'award'
  publishedAt?: string
  topic?: 'opening' | 'mention' | 'queue' | 'local' | 'shopping' | 'korean'
}

type DiscoveryEvidence = {
  checkedAt: string
  sources: readonly DiscoverySource[]
  price?: string
  tabelog?: string
  season?: '봄' | '여름' | '가을' | '겨울'
  reason?: string
}

const checkedAt = '2026-11-28'
const osakaGourmet = 'https://osaka-info.jp/en/discover-kansai/osaka-gourmet/'
const kyotoHidden = 'https://kyoto.travel/en/itineraries/6-hidden-spots-to-visit-in-the-saga-arashiyama-area/'
const kyotoVegan = 'https://kyoto.travel/en/travel-inspiration/kyoto-vegan-food/'
const naraGuide = 'https://www.visitnara.jp/venues/'

export const NEW_DISCOVERY_SPOTS = [
  { key: 'osaka:imai', city: 'osaka', kind: 'food', ko: '도톤보리 이마이 본점', ja: '道頓堀 今井 本店', area: '미나미', tag: '기쓰네 우동', intro: '맑은 다시 국물 위에 달짝지근한 유부를 얹는다. 도톤보리에서 오사카식 우동을 맛보기 좋은 노포다.', lat: 34.668606, lng: 135.502703, source: { label: '이마이 공식 메뉴', url: 'https://www.d-imai.com/shops/honten/' } },
  { key: 'osaka:kogaryu', city: 'osaka', kind: 'food', ko: '코가류 아메리카무라 본점', ja: '甲賀流 アメリカ村 本店', area: '미나미', tag: '소스 마요 다코야키', intro: '아메리카무라 삼각공원 앞에서 다코야키에 마요네즈를 가늘게 뿌려 낸다.', lat: 34.672212, lng: 135.497729, source: { label: '코가류 공식 매장', url: 'https://kougaryu.jp/shop/' } },
  { key: 'osaka:rikuro-umeda', city: 'osaka', kind: 'dessert', ko: '리쿠로오지상 그랑프론트 오사카점', ja: 'りくろーおじさんの店 グランフロント大阪店', area: '키타', tag: '갓 구운 치즈케이크', intro: '그랑프론트 오사카 남관 지하의 카페 겸 매장. 갓 구운 수플레 치즈케이크를 자리에서 맛볼 수 있다.', lat: 34.70488, lng: 135.4923, openedAt: '2026-09-24', source: { label: '리쿠로오지상 공식 매장', url: 'https://www.rikuro.co.jp/shoplist/6197.html' } },
  { key: 'osaka:fukutaro', city: 'osaka', kind: 'food', ko: '후쿠타로 본점', ja: '福太郎 本店', area: '미나미', tag: '떡·치즈 네기야키', intro: '잘게 썬 파를 넣은 네기야키가 대표 메뉴다. 떡과 치즈를 더하면 고소하고 쫄깃하다.', lat: 34.665592, lng: 135.504538, source: { label: '후쿠타로 공식 메뉴', url: 'https://2951.jp/en/menu.html' } },
  { key: 'osaka:taiyo-no-tou', city: 'osaka', kind: 'cafe', ko: '카페 다이요노토 본점', ja: 'cafe太陽ノ塔 本店', area: '키타', tag: '레트로 카페·푸딩', intro: '나카자키초 골목의 오래된 집을 꾸민 카페. 단단한 일본식 푸딩과 스콘을 곁들일 수 있다.', lat: 34.70818, lng: 135.50421, source: { label: '다이요노토 공식 매장', url: 'https://taiyounotou.com/shops/honten/' } },
  { key: 'osaka:hozenji', city: 'osaka', kind: 'sight', ko: '호젠지 요코초', ja: '法善寺横丁', area: '미나미', tag: '돌길·골목 산책', intro: '도톤보리에서 한 골목만 들어가면 석판이 깔린 좁은 길과 작은 절, 전통 식당이 이어진다.', lat: 34.667941, lng: 135.502491, source: { label: '오사카 관광국', url: 'https://osaka-info.jp/spot/hozenji-yokocho/' } },

  { key: 'kyoto:otagi', city: 'kyoto', kind: 'sight', ko: '오타기 넨부쓰지', ja: '愛宕念仏寺', area: '아라시야마', tag: '산사·석불', intro: '사가 토리이모토 옛길 끝에 자리한 사찰. 저마다 표정이 다른 나한 석상 약 1,200기가 숲과 어우러진다.', lat: 35.031375, lng: 135.661122, source: { label: '교토시 관광 공식 코스', url: kyotoHidden } },
  { key: 'kyoto:eikando', city: 'kyoto', kind: 'sight', ko: '에이칸도 젠린지', ja: '永観堂 禅林寺', area: '히가시야마', tag: '사찰·가을 단풍', intro: '철학의 길 남쪽의 절. 가을에는 연못과 다리를 둘러싼 단풍을 보며 걷기 좋다.', lat: 35.014525, lng: 135.795292, source: { label: '교토시 공식 관광 가이드', url: 'https://kyoto.travel/en/destinations/eikando-temple-zenrinji-temple/' } },
  { key: 'kyoto:daiichi-asahi', city: 'kyoto', kind: 'food', ko: '혼케 다이이치 아사히 본점', ja: '本家 第一旭 本店', area: '교토역', tag: '쇼유 라멘', intro: '교토역에서 도보 4분. 간장 국물에 차슈와 향긋한 구조네기 파를 듬뿍 올린 교토식 라멘을 낸다.', lat: 34.986671, lng: 135.762507, source: { label: '다이이치 아사히 공식 메뉴', url: 'https://www.honke-daiichiasahi.com/shop.html' } },
  { key: 'kyoto:francois', city: 'kyoto', kind: 'cafe', ko: '프랑수아 킷사시쓰', ja: 'フランソア喫茶室', area: '가와라마치', tag: '커스터드 푸딩·클래식 카페', intro: '1934년에 문을 연 다카세가와 운하 옆 찻집. 붉은 벨벳 의자에 앉아 커피와 단단한 커스터드 푸딩을 맛볼 수 있다.', lat: 35.003364, lng: 135.770191, source: { label: '교토시 공식 관광 기사', url: 'https://kyoto.travel/en/travel-inspiration/francois-kissashitsu/' } },
  { key: 'kyoto:sunny-george', city: 'kyoto', kind: 'cafe', ko: '써니 조지', ja: 'SUNNY GEORGE', area: '가와라마치', tag: '카다멈 롤·스페셜티 커피', intro: '교토시청 뒤편 골목의 식물성 카페. 노란 에스프레소 머신 앞에서 누룩 반죽으로 구운 시나몬 롤과 커피를 낸다.', lat: 35.013466, lng: 135.765865, source: { label: '교토시 공식 관광 기사', url: kyotoVegan } },

  { key: 'nara:awa', city: 'nara', kind: 'food', ko: '아와 나라마치점', ja: '粟 ならまち店', area: '나라마치', tag: '야마토 채소 가이세키', intro: '복원한 마치야에서 나라의 야마토 채소와 잡곡을 여러 작은 접시에 차려 낸다.', lat: 34.678613, lng: 135.830651, source: { label: '나라현 공식 관광 가이드', url: naraGuide + 'D00169/' } },
  { key: 'nara:hiraso', city: 'nara', kind: 'food', ko: '히라소 나라점', ja: '平宗 奈良店', area: '나라마치', tag: '감잎 초밥', intro: '사루사와 연못 남쪽의 감잎 초밥 전문점. 감잎을 벗기면 생선과 식초밥에 밴 은은한 향을 느낄 수 있다.', lat: 34.680116, lng: 135.830462, source: { label: '나라시 공식 관광 가이드', url: 'https://www.naracity-guide.com/spots/138' } },
  { key: 'nara:shizuka', city: 'nara', kind: 'food', ko: '시즈카 나라공원점', ja: '志津香 公園店', area: '나라 공원', tag: '가마메시 솥밥', intro: '닭고기나 해산물을 올린 일본식 솥밥. 주문 후 지어 바닥의 바삭한 누룽지까지 맛볼 수 있다.', lat: 34.684343, lng: 135.836945, source: { label: '나라현 공식 관광 가이드', url: naraGuide + 'D00206/' } },
  { key: 'nara:harushika', city: 'nara', kind: 'shopping', ko: '하루시카 이마니시 세이베이 상점', ja: '春鹿酒造 今西清兵衛商店', area: '나라마치', tag: '사케 시음·기념품', intro: '1884년 시작한 나라 양조장의 매장. 사케를 비교해 시음하고 마음에 드는 병을 고를 수 있다.', lat: 34.677135, lng: 135.834292, source: { label: '나라현 공식 관광 가이드', url: naraGuide + 'A00617/' } },
  { key: 'nara:isuien', city: 'nara', kind: 'sight', ko: '이스이엔', ja: '依水園', area: '나라 공원', tag: '정원·가을 단풍', intro: '에도와 메이지 시대에 각각 조성한 두 정원을 한 번에 둘러본다. 도다이지 남대문과 뒤편 산이 정원 풍경에 들어온다.', lat: 34.685646, lng: 135.837674, source: { label: '이스이엔 공식 계절 안내', url: 'https://www.isuien.or.jp/garden' } },
  { key: 'nara:gangoji', city: 'nara', kind: 'sight', ko: '간고지', ja: '元興寺', area: '나라마치', tag: '사찰·세계유산', intro: '아스카에서 8세기 나라로 옮겨온 사찰. 나라마치 골목을 걷다 조용히 들르기 좋다.', lat: 34.677803, lng: 135.831356, source: { label: '나라현 나라마치 가이드', url: 'https://www.visitnara.jp/destinations/area/naramachi/' } },
  { key: 'nara:mochiidono', city: 'nara', kind: 'shopping', ko: '모치이도노 상점가', ja: 'もちいどのセンター街', area: '나라마치', tag: '상점가·생활잡화', intro: '긴테쓰 나라역에서 나라마치로 이어지는 아케이드. 노포 사이로 수공예와 생활잡화 가게들이 이어진다.', lat: 34.6811, lng: 135.8296, source: { label: '모치이도노 상점가 공식', url: 'https://www.mochiidono.com/' } },
  { key: 'nara:aoyama-malatang', city: 'nara', kind: 'food', ko: '아오야마 마라탕 나라 오미야점', ja: '青山麻辣湯 奈良大宮店', area: '오미야', tag: '마라탕', intro: 'JR 나라역 근처에 문을 연 마라탕 전문점. 진열대에서 원하는 재료를 직접 골라 무게로 주문한다.', lat: 34.682345, lng: 135.816127, openedAt: '2026-11-22', source: { label: '간사이 뉴오픈 정보', url: 'https://kansai-kaiten.com/aoyamamalatang-naraomiya2611/' } },
  { key: 'nara:kashiya', city: 'nara', kind: 'cafe', ko: '가시야', ja: '樫舎', area: '나라마치', tag: '화과자·말차 빙수', intro: '에도 시대 가옥에서 계절 화과자를 낸다. 늦봄부터 여름까지는 팥을 곁들인 말차 빙수를 찾는 손님이 모인다.', lat: 34.678577, lng: 135.830568, source: { label: '나라현 공식 관광 가이드', url: naraGuide + 'S01090/' } },
] satisfies Spot[]

export const DISCOVERY_EVIDENCE: Record<string, DiscoveryEvidence> = {
  'osaka:castle': {
    checkedAt, season: '봄', reason: '천수각 주변 오사카성 공원에서 벚꽃을 볼 수 있어요.',
    sources: [{ label: '오사카 관광국 공원 안내', url: 'https://osaka-info.jp/en/spot/osaka-castle-park/', publisher: '오사카 관광국', kind: 'official' }],
  },
  'kyoto:heian': {
    checkedAt, season: '봄', reason: '교토시 관광 안내에서 신궁 정원의 겹벚꽃을 소개해요.',
    sources: [{ label: '교토시 벚꽃 안내', url: 'https://ja.kyoto.travel/flower/sakura/single.php?flower_id=1108', publisher: '교토시 관광협회', kind: 'official' }],
  },
  'osaka:imai': {
    checkedAt, price: '기쓰네 우동 ¥930', reason: '공식 메뉴에서 오사카식 유부 우동의 가격을 확인했어요.',
    sources: [
      { label: '떠나고 오사카 여행 코스', url: 'https://tteonago.kr/course/osaka-2/', publisher: '떠나고', kind: 'editorial', topic: 'korean' },
      { label: '이마이 공식 메뉴', url: 'https://www.d-imai.com/shops/honten/', publisher: '도톤보리 이마이', kind: 'official' },
    ],
  },
  'osaka:kogaryu': {
    checkedAt, tabelog: 'https://tabelog.com/osaka/A2701/A270201/27001436/',
    reason: '오사카 관광국 신사이바시 안내에 소개된 삼각공원 앞 다코야키 가게예요.',
    sources: [
      { label: '오사카 관광국 신사이바시 안내', url: 'https://osaka-info.jp/experience/ja/osaka/spot/210', publisher: '오사카 관광국', kind: 'official', topic: 'local' },
      { label: '코가류 공식 매장', url: 'https://kougaryu.jp/shop/', publisher: '코가류', kind: 'official' },
    ],
  },
  'osaka:rikuro-umeda': {
    checkedAt, price: '치즈케이크 ¼조각 ¥480',
    reason: '현지 매체가 개장을 취재했고, 두 방문 영상에서 갓 구운 치즈케이크를 확인할 수 있어요.',
    sources: [
      { label: '리쿠로오지상 개점 발표', url: 'https://prtimes.jp/main/html/rd/p/000000008.000179773.html', publisher: '리쿠로', kind: 'official', publishedAt: '2026-09-16', topic: 'opening' },
      { label: '오픈 당일 현지 취재', url: 'https://www.lmaga.jp/news/2026/09/1102814/', publisher: 'Lmaga.jp', kind: 'editorial', publishedAt: '2026-09-24', topic: 'opening' },
      { label: '우메다 경제신문 매장·메뉴 소개', url: 'https://umeda.keizai.biz/headline/4685/', publisher: '우메다 경제신문', kind: 'editorial', publishedAt: '2026-09-16', topic: 'opening' },
      { label: '방문 영상 10월 5일', url: 'https://www.youtube.com/watch?v=3sqO942nROk', publisher: '今日もグルメびより', kind: 'social', publishedAt: '2026-10-05', topic: 'mention' },
      { label: '방문 영상 9월 25일', url: 'https://www.youtube.com/watch?v=drR07BLKQS8', publisher: '간사이 카페 방문 채널', kind: 'social', publishedAt: '2026-09-25', topic: 'mention' },
    ],
  },
  'osaka:fukutaro': {
    checkedAt, price: '떡·치즈 네기야키 ¥1,380', tabelog: 'https://tabelog.com/osaka/A2701/A270202/27002665/',
    reason: '오사카 관광국이 대기 줄과 네기야키를 소개했고, 타베로그도 2025 오코노미야키 백명점으로 선정했어요.',
    sources: [
      { label: '오사카 관광국 먹거리 안내', url: osakaGourmet, publisher: '오사카 관광국', kind: 'official', topic: 'queue' },
      { label: '2025 타베로그 오코노미야키 백명점', url: 'https://tabelog.com/osaka/A2701/A270202/27002665/', publisher: '타베로그', kind: 'award' },
      { label: 'Sunny in Japan 방문 영상', url: 'https://www.youtube.com/watch?v=3RzPxtncXw0&t=130s', publisher: 'Sunny in Japan', kind: 'social', publishedAt: '2026-08-26', topic: 'mention' },
      { label: '떠나고 오사카 여행 코스', url: 'https://tteonago.kr/course/osaka-2/', publisher: '떠나고', kind: 'editorial', topic: 'korean' },
      { label: '후쿠타로 공식 메뉴', url: 'https://2951.jp/en/menu.html', publisher: '후쿠타로', kind: 'official' },
    ],
  },
  'osaka:taiyo-no-tou': {
    checkedAt, tabelog: 'https://tabelog.com/osaka/A2701/A270101/27015668/', season: '겨울',
    reason: '나카자키초의 레트로 카페에서 겨울 한정 푸딩을 공지했어요.',
    sources: [
      { label: '겨울 푸딩 공식 공지', url: 'https://taiyounotou.com/holiday-menu_honten/', publisher: '다이요노토', kind: 'official', publishedAt: '2026-11-24' },
      { label: '나카자키초 동네 지도', url: 'https://www.uniqlo.com/jp/ja/contents/shinten/UMEDA/DISCOVER_UMEDA_MAP.pdf', publisher: '유니클로 재팬', kind: 'editorial', topic: 'local' },
    ],
  },
  'osaka:hozenji': {
    checkedAt, reason: '일본 관광청의 거리 해설과 오사카 관광국 산책 코스에서 소개해요.',
    sources: [
      { label: '오사카 관광국 미나미 산책', url: 'https://osaka-info.jp/en/special/kita-minami/course02/', publisher: '오사카 관광국', kind: 'official', topic: 'local' },
      { label: '일본 관광청 호젠지 요코초 해설', url: 'https://www.mlit.go.jp/tagengo-db/R4-00634.html', publisher: '일본 관광청', kind: 'official' },
    ],
  },
  'osaka:nonji-tenma': {
    checkedAt, price: '믹스 오코노미야키 ¥1,628', reason: '덴마 상점가에 문을 연 철판요리점이에요. 운영사 발표에서 돼지고기·오징어·새우를 넣은 믹스 오코노미야키를 확인했어요.',
    sources: [
      { label: '노지 운영사 개점 발표', url: 'https://prtimes.jp/main/html/rd/p/000000002.000159454.html', publisher: 'TO SURPASS', kind: 'official', publishedAt: '2026-11-10', topic: 'opening' },
      { label: '간사이 지역 개점 보도', url: 'https://weekly-osakanichi2.net/archives/60513', publisher: '주간 오사카 니치니치 신문', kind: 'editorial', topic: 'opening' },
    ],
  },
  'osaka:aoi-napoli-ombra': {
    checkedAt, price: '마르게리타 점심 ¥1,760', tabelog: 'https://tabelog.com/osaka/A2701/A270101/27159404/',
    reason: '우메키타노 모리 개장과 함께 문을 연 화덕 피자집이에요. 현지 매체가 매장과 점심 메뉴를 현장에서 취재했어요.',
    sources: [
      { label: '아오이 나폴리 옴브라 공식', url: 'https://ombra.aoinapoli.jp/en/', publisher: '바르니바비', kind: 'official', topic: 'opening' },
      { label: 'Lmaga.jp 레스토랑 현장 취재', url: 'https://www.lmaga.jp/news/2026/11/1122858/', publisher: 'Lmaga.jp', kind: 'editorial', publishedAt: '2026-11-22', topic: 'opening' },
    ],
  },

  'kyoto:nishiki': {
    checkedAt, reason: '교토시가 도심 먹거리와 쇼핑의 중심으로 소개하는 시장이에요.',
    sources: [
      { label: '교토시 공식 도심 가이드', url: 'https://kyoto.travel/en/areas/central/', publisher: '교토시 관광협회', kind: 'official', topic: 'shopping' },
      { label: '니시키 시장 공식', url: 'https://www.kyoto-nishiki.or.jp/', publisher: '니시키 시장', kind: 'official' },
    ],
  },
  'kyoto:otagi': {
    checkedAt, price: '관람 ¥500', reason: '교토시가 아라시야마의 덜 알려진 사찰 산책에서 추천해요.',
    sources: [
      { label: '교토시 공식 숨은 사찰 코스', url: kyotoHidden, publisher: '교토시 관광협회', kind: 'official', topic: 'local' },
      { label: '교토부 공식 관광 안내', url: 'https://www.kyoto-kankou.or.jp/info_search/744', publisher: '교토부 관광연맹', kind: 'official' },
    ],
  },
  'kyoto:eikando': {
    checkedAt, season: '가을', reason: '교토시 공식 단풍 달력에서 시기별 경과를 확인할 수 있어요.',
    sources: [
      { label: '2026 교토시 단풍 달력', url: 'https://kyoto.travel/en/seasonal-info/autumnleaves', publisher: '교토시 관광협회', kind: 'official' },
      { label: '에이칸도 공식', url: 'https://www.eikando.or.jp/', publisher: '에이칸도', kind: 'official' },
    ],
  },
  'kyoto:daiichi-asahi': {
    checkedAt, price: '기본 라멘 ¥980', tabelog: 'https://tabelog.com/kyoto/A2601/A260101/26000873/',
    reason: '타베로그 라멘 WEST 백명점 2025에 선정됐고, 기본 라멘은 공식 메뉴에서 1,000엔 미만이에요.',
    sources: [
      { label: '2025 타베로그 라멘 WEST 백명점', url: 'https://award.tabelog.com/hyakumeiten/ramen_west/2025', publisher: '타베로그', kind: 'award', publishedAt: '2025-12-02' },
      { label: '다이이치 아사히 공식 메뉴', url: 'https://www.honke-daiichiasahi.com/shop.html', publisher: '다이이치 아사히', kind: 'official' },
      { label: 'ABC TV 라멘집 현장 취재', url: 'https://abc-magazine.asahi.co.jp/post-68613/', publisher: 'ABC TV', kind: 'editorial', publishedAt: '2025-12-06', topic: 'queue' },
    ],
  },
  'kyoto:francois': {
    checkedAt, price: '푸딩 세트 ¥1,600', tabelog: 'https://tabelog.com/kyoto/A2601/A260201/26000900/',
    reason: '교토시 관광 기사가 푸딩과 문화재로 등록된 실내를 소개했고, 타베로그 2026 찻집 백명점에도 들었어요.',
    sources: [
      { label: '교토시 푸딩과 실내 소개', url: 'https://kyoto.travel/en/travel-inspiration/francois-kissashitsu/', publisher: '교토시 관광협회', kind: 'official', publishedAt: '2026-01-22', topic: 'local' },
      { label: '2026 타베로그 찻집 백명점', url: 'https://award.tabelog.com/hyakumeiten/kissaten', publisher: '타베로그', kind: 'award', publishedAt: '2026-06-23' },
      { label: '프랑수아 공식 메뉴', url: 'https://francosjp.com/menu/', publisher: '프랑수아 킷사시쓰', kind: 'official' },
      { label: '교토 카페 방문 영상 0:42', url: 'https://www.youtube.com/watch?v=mxAvZTOMbOE&t=42s', publisher: '大人な Chillax Life', kind: 'social', publishedAt: '2026-06-24', topic: 'mention' },
    ],
  },
  'kyoto:sunny-george': {
    checkedAt, tabelog: 'https://tabelog.com/en/kyoto/A2601/A260202/26043850/',
    reason: '교토시와 현지 매체가 누룩 반죽으로 만든 롤과 동네 카페를 직접 취재했어요.',
    sources: [
      { label: '교토시 비건 음식 가이드', url: kyotoVegan, publisher: '교토시 관광협회', kind: 'official', publishedAt: '2026-10-06', topic: 'local' },
      { label: 'KYOTOLIFE 카페 취재', url: 'https://www.life-info.co.jp/20260331_sunnygeorgecoffee/', publisher: 'KYOTOLIFE', kind: 'editorial', publishedAt: '2026-03-31', topic: 'mention' },
      { label: '써니 조지 공식', url: 'https://www.sunnygeorge.coffee/', publisher: '써니 조지', kind: 'official' },
    ],
  },
  'kyoto:ichinoden-gion': {
    checkedAt, tabelog: 'https://tabelog.com/kyoto/A2601/A260301/26044729/',
    reason: '가게 개점 발표와 현지 매체의 후속 취재에서 기온 별채를 확인했어요.',
    sources: [
      { label: '이치노덴 개점 보도자료', url: 'https://prtimes.jp/main/html/rd/p/000000034.000031603.html', publisher: '교토 이치노덴', kind: 'official', publishedAt: '2026-04-08', topic: 'opening' },
      { label: 'Leaf KYOTO 방문 기사', url: 'https://www.leafkyoto.net/store/260613-kyoto-ichinoden/', publisher: 'Leaf KYOTO', kind: 'editorial', publishedAt: '2026-07-03', topic: 'opening' },
    ],
  },
  'kyoto:samjo': {
    checkedAt, reason: '브런치 브랜드의 교토 출점 발표와 현지 방문 기사를 확인했어요.',
    sources: [
      { label: '삼조 교토 출점 보도자료', url: 'https://prtimes.jp/main/html/rd/p/000000046.000122221.html', publisher: 'Human Qreate', kind: 'official', topic: 'opening' },
      { label: '교토 1반치 방문 기사', url: 'https://www.kyoto-1banchi.com/samjo-kyoto/', publisher: '교토 1반치', kind: 'editorial', topic: 'opening' },
      { label: '삼조 교토 공식 Instagram', url: 'https://www.instagram.com/samjo._kyoto/', publisher: 'Human Qreate', kind: 'official' },
    ],
  },
  'kyoto:kojima-kawaramachi': {
    checkedAt, price: '와규 함박 달걀 세트 ¥1,518', tabelog: 'https://tabelog.com/kyoto/A2601/A260201/26046050/',
    reason: '운영사 발표와 간사이 현지 매체에서 11월 21일 교토 출점을 확인했어요.',
    sources: [
      { label: '야키니쿠 코지마 개점 발표', url: 'https://prtimes.jp/main/html/rd/p/000000079.000172503.html', publisher: '코지마', kind: 'official', publishedAt: '2026-11-19', topic: 'opening' },
      { label: 'Kobe Brighten 개점 안내', url: 'https://kobebrighten.com/ja/openings/yakiniku-kojima-hanare-kawaramachi-open/', publisher: 'Kobe Brighten', kind: 'editorial', topic: 'opening' },
    ],
  },

  'nara:nakatanidou': {
    checkedAt, price: '쑥떡 3개 ¥600', reason: '쑥떡을 빠르게 치는 모습이 영상에 담겼어요. 3개 가격은 가게 공식 메뉴를 확인했어요.',
    sources: [
      { label: '나카타니도 공식 상품', url: 'https://nakatanidou.jp/item/', publisher: '나카타니도', kind: 'official' },
      { label: '쑥떡 만드는 방문 영상', url: 'https://www.youtube.com/watch?v=8cVgYAu-R74', publisher: 'Sounds and Vistas', kind: 'social', publishedAt: '2026-04-04', topic: 'mention' },
      { label: '여행자 방문 기록', url: 'https://www.reddit.com/r/JapanTravelTips/comments/1x98ufh/nara_is_well_worth_a_visit/', publisher: 'JapanTravelTips 방문자', kind: 'social', publishedAt: '2026-10-18', topic: 'mention' },
      { label: 'Japan Ryokō 방문 기사', url: 'https://japanryoko.com/nara/nakatanidou-mochi/', publisher: 'Japan Ryokō', kind: 'editorial', publishedAt: '2026-10-25', topic: 'mention' },
    ],
  },
  'nara:awa': {
    checkedAt, tabelog: 'https://tabelog.com/en/nara/A2901/A290101/29001643/',
    reason: '나라현 관광국이 지역 농가와 협업하는 야마토 채소 식당으로 소개해요.',
    sources: [
      { label: '나라현 공식 향토 음식 가이드', url: 'https://www.visitnara.jp/lists-and-stories/list/eat-local-where-to-try-traditional-nara-cuisine/', publisher: '나라현 관광국', kind: 'official', topic: 'local' },
      { label: '아와 나라마치점 상세', url: naraGuide + 'D00169/', publisher: '나라현 관광국', kind: 'official' },
    ],
  },
  'nara:hiraso': {
    checkedAt, reason: '나라시가 소개하는 감잎 초밥 전문점이에요. 감잎 초밥은 일본 농림수산성이 기록한 나라 향토 음식이에요.',
    sources: [
      { label: '나라시 공식 매장 상세', url: 'https://www.naracity-guide.com/spots/138', publisher: '나라시', kind: 'official', topic: 'local' },
      { label: '일본 농림수산성 감잎 초밥 해설', url: 'https://www.maff.go.jp/e/policies/market/dento_syoku/menu/kakinoha_zusi.html', publisher: '일본 농림수산성', kind: 'official' },
    ],
  },
  'nara:shizuka': {
    checkedAt, tabelog: 'https://tabelog.com/en/nara/A2901/A290101/29000714/',
    reason: '나라현 공식 가이드에서 점심 대기와 한국어 메뉴를 안내해요.',
    sources: [
      { label: '나라현 공식 솥밥·대기 안내', url: naraGuide + 'D00206/', publisher: '나라현 관광국', kind: 'official', topic: 'queue' },
      { label: '트립스토어 나라 여행 가이드', url: 'https://www.tripstore.kr/blog/%EC%9D%BC%EB%B3%B8-%EB%82%98%EB%9D%BC-%EB%A7%9B%EC%A7%91-%EC%B6%94%EC%B2%9C-%EB%8B%B9%EC%9D%BC%EC%B9%98%EA%B8%B0', publisher: '트립스토어', kind: 'editorial', topic: 'korean' },
      { label: '시즈카 공식', url: 'https://www.kamameshi-shizuka.jp/', publisher: '시즈카', kind: 'official' },
    ],
  },
  'nara:harushika': {
    checkedAt, reason: '나라현 공식 가이드가 나라마치에서 시음하고 구매할 수 있는 양조장으로 소개해요.',
    sources: [
      { label: '나라현 공식 양조장 소개', url: naraGuide + 'A00617/', publisher: '나라현 관광국', kind: 'official', topic: 'shopping' },
      { label: '하루시카 공식', url: 'https://www.harushika.com/', publisher: '하루시카', kind: 'official' },
    ],
  },
  'nara:isuien': {
    checkedAt, season: '가을', reason: '정원 공식 사계절 안내에 11월 단풍이 소개돼요.',
    sources: [
      { label: '이스이엔 사계절 안내', url: 'https://www.isuien.or.jp/garden', publisher: '이스이엔', kind: 'official' },
      { label: '나라현 공식 정원 비교', url: 'https://www.visitnara.jp/lists-and-stories/story/great-gardens-of-nara/', publisher: '나라현 관광국', kind: 'official', topic: 'local' },
    ],
  },
  'nara:gangoji': {
    checkedAt, reason: '나라현이 나라마치 역사 산책의 중심으로 소개하는 세계유산 사찰이에요.',
    sources: [
      { label: '나라현 나라마치 가이드', url: 'https://www.visitnara.jp/destinations/area/naramachi/', publisher: '나라현 관광국', kind: 'official', topic: 'local' },
      { label: '유네스코 고도 나라의 문화재', url: 'https://whc.unesco.org/en/list/870/', publisher: 'UNESCO', kind: 'official' },
    ],
  },
  'nara:mochiidono': {
    checkedAt, reason: '상점가 조합이 공예와 생활잡화 가게를 개별 소개해요.',
    sources: [
      { label: '모치이도노 상점가 공식', url: 'https://www.mochiidono.com/', publisher: '모치이도노 상점가', kind: 'official', topic: 'shopping' },
    ],
  },
  'nara:aoyama-malatang': {
    checkedAt, tabelog: 'https://tabelog.com/nara/A2901/A290101/29015809/',
    reason: '나라 현지 매체 두 곳이 JR 나라역 인근의 개점과 재료 선택 방식을 보도했어요.',
    sources: [
      { label: '간사이 뉴오픈 개점 기사', url: 'https://kansai-kaiten.com/aoyamamalatang-naraomiya2611/', publisher: '간사이 뉴오픈 정보', kind: 'editorial', publishedAt: '2026-11-22', topic: 'opening' },
      { label: '고가이넷 나라 개점 취재', url: 'https://nara.goguynet.jp/2026/11/16/post-58764/', publisher: '고가이넷 나라', kind: 'editorial', publishedAt: '2026-11-16', topic: 'opening' },
      { label: '아오야마 공식 Instagram 개점 게시물', url: 'https://www.instagram.com/p/Dfjzb5kBzKS/', publisher: '아오야마 마라탕', kind: 'official', topic: 'opening' },
    ],
  },
  'nara:kashiya': {
    checkedAt, season: '여름', tabelog: 'https://tabelog.com/nara/A2901/A290101/29002296/',
    reason: '나라현 공식 가이드가 늦봄과 여름에 나오는 말차 빙수와 더운 날 대기 줄을 안내해요.',
    sources: [
      { label: '나라현 공식 빙수·대기 안내', url: naraGuide + 'S01090/', publisher: '나라현 관광국', kind: 'official', topic: 'queue' },
      { label: '가시야 공식', url: 'https://www.kasiya.jp/', publisher: '가시야', kind: 'official' },
    ],
  },
}
