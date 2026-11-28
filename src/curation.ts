/**
 * @file curation.ts — 여행 홈의 편집 추천 데이터(오사카·교토·나라)와 순수 함수
 *
 * 역할: 여행 홈에 보여줄 대표 음식·추천 장소·테마 코스·지역 가이드를 담는다. 화면 진입 시 외부 API를 부르지 않는다.
 * 의존성: `cities.ts`(도시 id·좌표). Google 장소 연결은 `lib/curatedPlace.ts` 가 사용자가 카드를 누를 때만 한다.
 * 데이터 원칙:
 *  - 소개 문구는 PINLOG 가 직접 쓴 짧은 설명이다. 타 서비스 리뷰·순위를 옮기지 않는다.
 *  - `source` 는 장소가 실제로 있는지 확인할 수 있는 공식 사이트 또는 한국어 위키백과 문서다(2026-11-28 응답 확인).
 *  - 평점·리뷰 수·SNS 인기도는 넣지 않는다. 평점은 Google 에서 실시간으로만 보여준다.
 *  - `wiki` 는 대표 이미지가 있는 것을 확인한 한국어 위키백과 문서명이다. 없으면 사진을 숨긴다(주변 사진으로 대체하지 않음).
 *  - 좌표는 검색 기준점일 뿐이다. 일정에는 Google place_id 를 저장하고 지도도 Google 좌표를 쓴다.
 * Java 대응: 읽기 전용 설정 데이터(enum/정적 테이블) + static 유틸 메서드.
 * 학습 문법: 리터럴 유니온 타입, as const, Array.filter/map/sort, Date 계산.
 */

import { CITIES, type City } from './cities.ts'
import { distance, type PlaceInfo } from './logic.ts'

/** 장소 종류 (여행 홈 카테고리와 대응) */
export type Kind = 'food' | 'cafe' | 'dessert' | 'sight' | 'shopping'

/** 출처: 표시 이름 + 확인 가능한 URL. */
export type Source = { label: string; url: string }

/** 편집 추천 장소 한 곳. */
export type Spot = {
  /** `도시:슬러그` (Supabase place_id 캐시 키로도 쓴다) */
  key: string
  city: string
  kind: Kind
  /** 한국어 이름 (PINLOG 표기. 일정 이름 기본값으로 쓴다 — Google 이름이 아니므로 저장 가능) */
  ko: string
  /** 일본어 원문 (Google 검색어로도 쓴다) */
  ja: string
  /** 지역 이름 (CityGuide.areas 의 name 과 같아야 한다) */
  area: string
  /** 세부 카테고리 또는 대표 메뉴 */
  tag: string
  /** 한두 문장 소개 (직접 작성) */
  intro: string
  lat: number
  lng: number
  source: Source
  /** 대표 이미지가 있는 한국어 위키백과 문서명 (없으면 사진 숨김) */
  wiki?: string
}

/** 여행지 대표 음식. 누르면 그 음식으로 도시 안을 검색한다. */
export type Dish = { name: string; ja: string; intro: string; wiki: string }

/** 테마 코스: 같은 도시의 추천 장소 key 를 방문 순서대로. */
export type Course = { id: string; city: string; title: string; intro: string; stops: string[] }

/** 도시 가이드: 지역 소개와 이동 팁. */
export type CityGuide = {
  city: string
  areas: { name: string; intro: string }[]
  tips: string[]
  dishes: Dish[]
  official: Source
}

const W = (title: string): Source => ({ label: '위키백과', url: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')) })
const site = (url: string): Source => ({ label: '공식 사이트', url })

export const GUIDES: CityGuide[] = [
  {
    city: 'osaka',
    official: { label: 'Osaka Info (오사카 관광국)', url: 'https://osaka-info.jp/' },
    areas: [
      { name: '미나미', intro: '난바·도톤보리·신사이바시. 먹거리와 쇼핑이 몰린 밤의 중심.' },
      { name: '키타', intro: '우메다역 일대. 백화점과 전망대, 교토·고베 가는 열차의 출발점.' },
      { name: '신세카이·덴노지', intro: '쓰텐카쿠 아래 오래된 골목과 쿠시카츠 가게.' },
      { name: '오사카성', intro: '성과 넓은 공원. 오전 산책 코스로 좋다.' },
      { name: '베이 에어리어', intro: '수족관과 테마파크가 있는 항만 지역.' },
    ],
    tips: [
      '교토까지 JR 신쾌속으로 약 30분, 나라까지 긴테쓰 난바선으로 약 40분이다.',
      '미나미와 키타는 지하철 미도스지선으로 10분 남짓이라 숙소는 둘 중 하나에 두면 편하다.',
    ],
    dishes: [
      { name: '다코야키', ja: 'たこ焼き', intro: '문어를 넣고 둥글게 구운 오사카 대표 길거리 음식', wiki: '다코야키' },
      { name: '오코노미야키', ja: 'お好み焼き', intro: '양배추 반죽을 철판에 구워 소스와 마요네즈로 마무리', wiki: '오코노미야키' },
      { name: '쿠시카츠', ja: '串カツ', intro: '꼬치에 끼운 재료를 튀겨 소스에 한 번만 찍어 먹는다', wiki: '쿠시카츠' },
      { name: '규카츠', ja: '牛カツ', intro: '겉만 튀긴 소고기 커틀릿을 작은 화로에 직접 익혀 먹는다', wiki: '규카츠' },
      { name: '돈코쓰 라멘', ja: '豚骨ラーメン', intro: '돼지뼈를 오래 끓인 진한 국물의 라멘', wiki: '돈코쓰 라멘' },
    ],
  },
  {
    city: 'kyoto',
    official: { label: 'Kyoto City Official Travel Guide', url: 'https://ja.kyoto.travel/' },
    areas: [
      { name: '히가시야마', intro: '기요미즈데라에서 기온까지 이어지는 돌계단과 찻집 골목.' },
      { name: '가와라마치', intro: '니시키 시장과 상점가가 있는 시내 중심. 버스·전철 환승이 쉽다.' },
      { name: '기타야마', intro: '킨카쿠지 등 북쪽 사찰. 버스로 이동한다.' },
      { name: '아라시야마', intro: '대나무 숲과 강변. 반나절 이상 잡는 편이 좋다.' },
      { name: '후시미', intro: '붉은 도리이가 이어지는 신사. 이른 아침이 한산하다.' },
    ],
    tips: [
      '시내는 버스가 촘촘하지만 성수기에는 막히니 지하철·게이한·한큐 전철을 섞어 쓴다.',
      '인기 사찰은 개문 직후나 오후 늦게 가면 덜 붐빈다.',
    ],
    dishes: [
      { name: '유도후', ja: '湯豆腐', intro: '다시마 국물에 두부를 데워 먹는 사찰 근처의 담백한 요리', wiki: '유도후' },
      { name: '말차 디저트', ja: '抹茶スイーツ', intro: '우지 말차로 만든 파르페·아이스크림·떡', wiki: '말차' },
    ],
  },
  {
    city: 'nara',
    official: { label: 'Visit Nara (나라현 관광 공식)', url: 'https://www.visitnara.jp/' },
    areas: [
      { name: '나라 공원', intro: '사슴이 다니는 공원 안에 도다이지·가스가타이샤·고후쿠지가 모여 있다.' },
      { name: '나라마치', intro: '옛 상가 건물이 남은 골목. 카페와 기념품 가게가 많다.' },
    ],
    tips: [
      '오사카 난바에서 긴테쓰 나라역까지 약 40분. 역에서 나라 공원까지 걸어서 5~10분이다.',
      '사슴 센베는 공원 안 노점에서 판다. 종이·비닐은 사슴이 먹지 않게 가방에 넣어 둔다.',
    ],
    dishes: [],
  },
]

export const SPOTS: Spot[] = [
  // ── 오사카 ──
  { key: 'osaka:kukuru', city: 'osaka', kind: 'food', ko: '다코야키 쿠쿠루 도톤보리 본점', ja: 'たこ家道頓堀くくる 本店', area: '미나미', tag: '다코야키', intro: '큼직한 문어가 들어간 다코야키. 도톤보리 한가운데라 지나가며 들르기 좋다.', lat: 34.6687, lng: 135.5040, source: site('https://dotonbori-kukuru.com/') },
  { key: 'osaka:mizuno', city: 'osaka', kind: 'food', ko: '미즈노', ja: '美津の', area: '미나미', tag: '오코노미야키', intro: '도톤보리 골목의 오래된 오코노미야키 가게. 마를 갈아 넣은 반죽이 특징이다.', lat: 34.6684, lng: 135.5025, source: site('https://www.mizuno-osaka.com/') },
  { key: 'osaka:ichiran', city: 'osaka', kind: 'food', ko: '이치란 도톤보리점', ja: '一蘭 道頓堀店', area: '미나미', tag: '돈코쓰 라멘', intro: '칸막이 1인석에서 맛의 농도를 골라 먹는 돈코쓰 라멘 체인.', lat: 34.6688, lng: 135.5031, source: site('https://ichiran.com/') },
  { key: 'osaka:motomura', city: 'osaka', kind: 'food', ko: '규카츠 모토무라 난바점', ja: '牛かつ もと村 なんば店', area: '미나미', tag: '규카츠', intro: '겉만 바삭하게 튀긴 소고기를 1인 화로에 원하는 만큼 익혀 먹는다.', lat: 34.6652, lng: 135.5010, source: site('https://www.gyukatsu-motomura.com/') },
  { key: 'osaka:551', city: 'osaka', kind: 'food', ko: '551 호라이 본점', ja: '551蓬莱 本店', area: '미나미', tag: '부타만(고기 찐빵)', intro: '오사카 사람들이 선물로 사 가는 돼지고기 찐빵. 줄이 길어도 회전이 빠르다.', lat: 34.6661, lng: 135.5017, source: site('https://www.551horai.co.jp/') },
  { key: 'osaka:daruma', city: 'osaka', kind: 'food', ko: '쿠시카츠 다루마 신세카이 총본점', ja: '串かつだるま 新世界総本店', area: '신세카이·덴노지', tag: '쿠시카츠', intro: '신세카이에서 시작한 쿠시카츠 가게. 공용 소스는 한 번만 찍는 것이 규칙이다.', lat: 34.6519, lng: 135.5061, source: site('https://www.kushikatu-daruma.com/') },
  { key: 'osaka:rikuro', city: 'osaka', kind: 'dessert', ko: '리쿠로오지상 난바 본점', ja: 'りくろーおじさんの店 なんば本店', area: '미나미', tag: '치즈케이크', intro: '갓 구운 수플레 치즈케이크. 굽는 시간마다 종이 울린다.', lat: 34.6649, lng: 135.5016, source: site('https://www.rikuro.co.jp/') },
  { key: 'osaka:castle', city: 'osaka', kind: 'sight', ko: '오사카성 천수각', ja: '大阪城天守閣', area: '오사카성', tag: '성·공원', intro: '천수각 안은 역사 박물관, 꼭대기는 전망대다. 해자를 따라 공원을 한 바퀴 걷기 좋다.', lat: 34.6873, lng: 135.5259, source: site('https://www.osakacastle.net/'), wiki: '오사카성' },
  { key: 'osaka:dotonbori', city: 'osaka', kind: 'sight', ko: '도톤보리', ja: '道頓堀', area: '미나미', tag: '거리·야경', intro: '운하를 따라 간판이 빛나는 먹자거리. 해가 진 뒤가 가장 붐빈다.', lat: 34.6687, lng: 135.5013, source: W('도톤보리'), wiki: '도톤보리' },
  { key: 'osaka:shinsekai', city: 'osaka', kind: 'sight', ko: '신세카이·쓰텐카쿠', ja: '通天閣', area: '신세카이·덴노지', tag: '전망대·옛 거리', intro: '쓰텐카쿠 전망대 아래로 쇼와 시대 분위기의 상점가가 이어진다.', lat: 34.6525, lng: 135.5063, source: site('https://www.tsutenkaku.co.jp/'), wiki: '신세카이' },
  { key: 'osaka:harukas', city: 'osaka', kind: 'sight', ko: '아베노 하루카스 300', ja: 'あべのハルカス300', area: '신세카이·덴노지', tag: '전망대', intro: '300m 높이 전망대. 맑은 날에는 오사카만과 산 너머까지 보인다.', lat: 34.6458, lng: 135.5139, source: W('아베노하루카스'), wiki: '아베노하루카스' },
  { key: 'osaka:sky', city: 'osaka', kind: 'sight', ko: '우메다 스카이 빌딩 공중정원', ja: '梅田スカイビル 空中庭園展望台', area: '키타', tag: '전망대·야경', intro: '두 빌딩을 잇는 옥상 원형 전망대. 해 질 무렵 야경이 유명하다.', lat: 34.7053, lng: 135.4904, source: site('https://www.skybldg.co.jp/'), wiki: '우메다 스카이 빌딩' },
  { key: 'osaka:kaiyukan', city: 'osaka', kind: 'sight', ko: '가이유칸', ja: '海遊館', area: '베이 에어리어', tag: '수족관', intro: '고래상어가 사는 큰 수조를 나선형으로 내려가며 보는 수족관.', lat: 34.6545, lng: 135.4290, source: site('https://www.kaiyukan.com/'), wiki: '가이유칸' },
  { key: 'osaka:usj', city: 'osaka', kind: 'sight', ko: '유니버설 스튜디오 재팬', ja: 'ユニバーサル・スタジオ・ジャパン', area: '베이 에어리어', tag: '테마파크', intro: '하루를 통째로 쓰는 테마파크. 인기 구역은 입장 시간 지정권이 필요할 수 있다.', lat: 34.6654, lng: 135.4323, source: site('https://www.usj.co.jp/'), wiki: '유니버설 스튜디오 재팬' },
  { key: 'osaka:kuromon', city: 'osaka', kind: 'shopping', ko: '구로몬 시장', ja: '黒門市場', area: '미나미', tag: '시장·해산물', intro: '해산물·과일 노점이 늘어선 시장. 그 자리에서 구워 주는 가게가 많다.', lat: 34.6654, lng: 135.5066, source: W('구로몬 시장'), wiki: '구로몬 시장' },
  { key: 'osaka:shinsaibashi', city: 'osaka', kind: 'shopping', ko: '신사이바시스지 상점가', ja: '心斎橋筋商店街', area: '미나미', tag: '아케이드 쇼핑', intro: '지붕 덮인 긴 상점가. 드러그스토어와 브랜드 매장이 이어져 비 오는 날에도 걷기 좋다.', lat: 34.6726, lng: 135.5013, source: site('https://www.shinsaibashi.or.jp/'), wiki: '신사이바시스지' },
  { key: 'osaka:denden', city: 'osaka', kind: 'shopping', ko: '덴덴타운', ja: '日本橋でんでんタウン', area: '미나미', tag: '전자제품·서브컬처', intro: '전자제품·피규어·게임 가게가 모인 거리. 난바에서 걸어갈 수 있다.', lat: 34.6598, lng: 135.5063, source: W('덴덴타운'), wiki: '덴덴타운' },

  // ── 교토 ──
  { key: 'kyoto:inari', city: 'kyoto', kind: 'sight', ko: '후시미 이나리 대사', ja: '伏見稲荷大社', area: '후시미', tag: '신사·센본도리이', intro: '산을 따라 붉은 도리이 수천 개가 이어진다. 정상까지 왕복 2~3시간.', lat: 34.9671, lng: 135.7727, source: site('https://inari.jp/'), wiki: '후시미 이나리 대사' },
  { key: 'kyoto:kiyomizu', city: 'kyoto', kind: 'sight', ko: '기요미즈데라', ja: '清水寺', area: '히가시야마', tag: '사찰·전망', intro: '절벽 위 나무 무대에서 교토 시내를 내려다보는 사찰.', lat: 34.9949, lng: 135.7850, source: site('https://www.kiyomizudera.or.jp/'), wiki: '기요미즈데라' },
  { key: 'kyoto:sannenzaka', city: 'kyoto', kind: 'shopping', ko: '산넨자카·니넨자카', ja: '三年坂', area: '히가시야마', tag: '돌계단 골목·기념품', intro: '기요미즈데라에서 내려오는 돌계단 길. 기념품과 간식 가게가 모여 있다.', lat: 34.9965, lng: 135.7810, source: W('산넨자카'), wiki: '산넨자카' },
  { key: 'kyoto:gion', city: 'kyoto', kind: 'sight', ko: '기온', ja: '祇園', area: '히가시야마', tag: '전통 거리', intro: '나무 격자 찻집이 늘어선 거리. 사유지 촬영 금지 표지가 있는 골목은 지나가기만 한다.', lat: 35.0037, lng: 135.7752, source: W('기온 (교토시)'), wiki: '기온 (교토시)' },
  { key: 'kyoto:kinkakuji', city: 'kyoto', kind: 'sight', ko: '킨카쿠지(로쿠온지)', ja: '金閣寺', area: '기타야마', tag: '사찰·정원', intro: '금박을 입힌 누각이 연못에 비치는 사찰. 관람 동선이 한 방향이라 1시간이면 충분하다.', lat: 35.0394, lng: 135.7292, source: site('https://www.shokoku-ji.jp/kinkakuji/'), wiki: '로쿠온지' },
  { key: 'kyoto:ginkakuji', city: 'kyoto', kind: 'sight', ko: '긴카쿠지(지쇼지)', ja: '銀閣寺', area: '히가시야마', tag: '사찰·정원', intro: '모래 정원과 이끼 정원이 아름다운 사찰. 철학의 길 산책과 묶기 좋다.', lat: 35.0270, lng: 135.7982, source: site('https://www.shokoku-ji.jp/ginkakuji/'), wiki: '지쇼지' },
  { key: 'kyoto:nijo', city: 'kyoto', kind: 'sight', ko: '니조성', ja: '二条城', area: '가와라마치', tag: '성·세계유산', intro: '걸으면 새 소리가 나는 복도로 알려진 쇼군의 성.', lat: 35.0142, lng: 135.7482, source: W('니조성'), wiki: '니조성' },
  { key: 'kyoto:heian', city: 'kyoto', kind: 'sight', ko: '헤이안 신궁', ja: '平安神宮', area: '히가시야마', tag: '신사', intro: '거대한 붉은 도리이와 넓은 경내. 뒤편 정원은 벚꽃 철에 특히 붐빈다.', lat: 35.0160, lng: 135.7824, source: W('헤이안 신궁'), wiki: '헤이안 신궁' },
  { key: 'kyoto:nishiki', city: 'kyoto', kind: 'shopping', ko: '니시키 시장', ja: '錦市場', area: '가와라마치', tag: '시장·먹거리', intro: '좁고 긴 식재료 시장. 절임 반찬·두유 도넛 같은 간식을 맛보며 걷는다.', lat: 35.0050, lng: 135.7650, source: site('https://www.kyoto-nishiki.or.jp/'), wiki: '니시키 시장' },
  { key: 'kyoto:owariya', city: 'kyoto', kind: 'food', ko: '혼케 오와리야 본점', ja: '本家尾張屋 本店', area: '가와라마치', tag: '소바', intro: '오래된 소바 가게. 여러 층 찬합에 담긴 호라이 소바가 대표 메뉴다.', lat: 35.0117, lng: 135.7590, source: site('https://honke-owariya.co.jp/') },
  { key: 'kyoto:ippodo', city: 'kyoto', kind: 'cafe', ko: '잇포도 차호 교토 본점', ja: '一保堂茶舗 京都本店', area: '가와라마치', tag: '일본차·찻집', intro: '교토 녹차 전문점. 매장 안 찻집에서 직접 우린 차와 화과자를 맛볼 수 있다.', lat: 35.0130, lng: 135.7672, source: site('https://www.ippodo-tea.co.jp/') },
  { key: 'kyoto:tsujiri', city: 'kyoto', kind: 'dessert', ko: '기온 쓰지리 본점', ja: '祇園辻利 祇園本店', area: '히가시야마', tag: '말차 디저트', intro: '우지 차 전문점의 말차 소프트아이스크림·파르페. 기온 산책 중간에 들르기 좋다.', lat: 35.0038, lng: 135.7745, source: site('https://www.giontsujiri.co.jp/') },
  { key: 'kyoto:arabica', city: 'kyoto', kind: 'cafe', ko: '% 아라비카 교토 아라시야마', ja: '% ARABICA 京都嵐山', area: '아라시야마', tag: '스페셜티 커피', intro: '강변을 바라보는 작은 커피 스탠드. 아라시야마 산책 시작점으로 많이 찾는다.', lat: 35.0135, lng: 135.6770, source: site('https://arabica.com/en/') },
  { key: 'kyoto:arashiyama', city: 'kyoto', kind: 'sight', ko: '아라시야마 대나무 숲길', ja: '嵐山 竹林の小径', area: '아라시야마', tag: '산책로', intro: '키 큰 대나무 사이로 난 산책길. 이른 아침에 가야 사진 찍기 좋다.', lat: 35.0170, lng: 135.6713, source: W('아라시야마') },

  // ── 나라 ──
  { key: 'nara:park', city: 'nara', kind: 'sight', ko: '나라 공원', ja: '奈良公園', area: '나라 공원', tag: '공원·사슴', intro: '사슴이 자유롭게 다니는 넓은 공원. 주요 사찰이 모두 걸어갈 거리에 있다.', lat: 34.6851, lng: 135.8430, source: W('나라 공원'), wiki: '나라 공원' },
  { key: 'nara:todaiji', city: 'nara', kind: 'sight', ko: '도다이지', ja: '東大寺', area: '나라 공원', tag: '사찰·대불', intro: '거대한 목조 대불전 안에 청동 대불이 앉아 있다.', lat: 34.6890, lng: 135.8398, source: site('https://www.todaiji.or.jp/'), wiki: '도다이지' },
  { key: 'nara:kasuga', city: 'nara', kind: 'sight', ko: '가스가타이샤', ja: '春日大社', area: '나라 공원', tag: '신사·등롱', intro: '참배길을 따라 돌등롱이 늘어선 신사. 숲길이 조용하다.', lat: 34.6813, lng: 135.8484, source: site('https://www.kasugataisha.or.jp/'), wiki: '가스가타이샤' },
  { key: 'nara:kofukuji', city: 'nara', kind: 'sight', ko: '고후쿠지', ja: '興福寺', area: '나라 공원', tag: '사찰·오층탑', intro: '역에서 가장 가까운 사찰. 오층탑과 국보관 불상을 볼 수 있다.', lat: 34.6830, lng: 135.8318, source: W('고후쿠지'), wiki: '고후쿠지' },
  { key: 'nara:nakatanidou', city: 'nara', kind: 'dessert', ko: '나카타니도', ja: '中谷堂', area: '나라마치', tag: '쑥떡(요모기모치)', intro: '빠르게 떡을 치는 모습으로 알려진 쑥떡 가게. 갓 만든 떡이 따뜻하다.', lat: 34.6815, lng: 135.8287, source: site('https://nakatanidou.jp/') },
]

export const COURSES: Course[] = [
  { id: 'osaka-minami-food', city: 'osaka', title: '미나미 먹거리 한 바퀴', intro: '시장에서 시작해 도톤보리 간식과 오코노미야키로 마무리', stops: ['osaka:kuromon', 'osaka:551', 'osaka:kukuru', 'osaka:mizuno', 'osaka:rikuro'] },
  { id: 'osaka-first-day', city: 'osaka', title: '처음 오사카 하루 코스', intro: '성 산책 → 우메다 전망대 → 도톤보리 야경', stops: ['osaka:castle', 'osaka:sky', 'osaka:dotonbori', 'osaka:ichiran'] },
  { id: 'osaka-retro', city: 'osaka', title: '신세카이 레트로 반나절', intro: '쓰텐카쿠와 쿠시카츠, 하루카스 전망대', stops: ['osaka:shinsekai', 'osaka:daruma', 'osaka:harukas'] },
  { id: 'kyoto-higashiyama', city: 'kyoto', title: '히가시야마 사찰과 골목', intro: '기요미즈데라에서 돌계단 골목을 지나 기온까지', stops: ['kyoto:kiyomizu', 'kyoto:sannenzaka', 'kyoto:tsujiri', 'kyoto:gion', 'kyoto:heian'] },
  { id: 'kyoto-arashiyama', city: 'kyoto', title: '아라시야마 반나절', intro: '커피 한 잔 들고 강변과 대나무 숲길', stops: ['kyoto:arabica', 'kyoto:arashiyama'] },
  { id: 'kyoto-classic', city: 'kyoto', title: '교토 명소 하루', intro: '이른 아침 후시미 이나리 → 시장 점심 → 금각사', stops: ['kyoto:inari', 'kyoto:nishiki', 'kyoto:owariya', 'kyoto:kinkakuji'] },
  { id: 'nara-deer', city: 'nara', title: '사슴과 대불, 나라 당일치기', intro: '고후쿠지에서 공원을 지나 대불과 신사, 쑥떡으로 마무리', stops: ['nara:kofukuji', 'nara:park', 'nara:todaiji', 'nara:kasuga', 'nara:nakatanidou'] },
]

/** 카테고리 칩. 숙소는 큐레이션 없이 Google 실시간 결과만 보여준다. */
export const HOME_CATS = [
  { id: 'all', label: '전체' },
  { id: 'guide', label: '가이드' },
  { id: 'food', label: '맛집' },
  { id: 'cafe', label: '카페·디저트' },
  { id: 'sight', label: '관광' },
  { id: 'shopping', label: '쇼핑' },
  { id: 'lodging', label: '숙소' },
] as const
export type HomeCat = (typeof HOME_CATS)[number]['id']

export const spotOf = (key: string) => SPOTS.find(s => s.key === key)
export const guideOf = (city: string) => GUIDES.find(g => g.city === city)
export const spotsOf = (city: string, kinds?: readonly Kind[]) => SPOTS.filter(s => s.city === city && (!kinds || kinds.includes(s.kind)))
export const coursesOf = (city: string) => COURSES.filter(c => c.city === city)

/**
 * 여행의 도시 문자열(자유 입력)에서 카탈로그 도시를 입력 순서대로 찾는다.
 * 예: '오사카, 교토' → [오사카, 교토]. 구분자가 없어도 이름이 들어 있으면 찾는다.
 */
export function citiesOfTrip(text: string): City[] {
  const t = text ?? ''
  return CITIES
    .map(c => ({ c, at: t.indexOf(c.name) }))
    .filter(x => x.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(x => x.c)
}

/**
 * D-Day 표시. today/start/end 는 YYYY-MM-DD.
 * 출발 전 'D-3', 출발일 'D-Day', 여행 중 '여행 2일차', 끝나면 '여행 완료'.
 */
export function ddayLabel(today: string, start: string, end: string): string {
  const day = (s: string) => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5)
  const t = day(today), s = day(start), e = day(end)
  if ([t, s, e].some(Number.isNaN)) return ''
  if (t < s) return `D-${s - t}`
  if (t === s) return 'D-Day'
  if (t <= e) return `여행 ${t - s + 1}일차`
  return '여행 완료'
}

/** 오늘 날짜(로컬 시간) YYYY-MM-DD */
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Google 검색 결과를 추천 장소와 맞출 때 허용하는 최대 거리(m). 넘으면 다른 가게로 보고 연결하지 않는다. */
export const MATCH_MAX_M = 1500

/** 검색 결과 중 추천 좌표에서 가장 가까운 곳 (MATCH_MAX_M 안에 없으면 null). */
export function pickNearest(list: readonly PlaceInfo[], spot: Pick<Spot, 'lat' | 'lng'>, maxM = MATCH_MAX_M): PlaceInfo | null {
  let best: PlaceInfo | null = null, bestD = Infinity
  for (const p of list) {
    const d = distance(spot, p)
    if (d < bestD) { best = p; bestD = d }
  }
  return bestD <= maxM ? best : null
}
