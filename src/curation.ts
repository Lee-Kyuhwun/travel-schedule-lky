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

import { NEW_DISCOVERY_SPOTS } from './discoveryEvidence.ts'
import { CITIES, type City } from './cities.ts'
import { distance, type PlaceInfo } from './logic.ts'
import type { AwardInfo } from './awards.ts'

/** 장소 종류 (여행 홈 카테고리와 대응) */
export type Kind = 'food' | 'cafe' | 'dessert' | 'sight' | 'shopping'

/** 출처: 표시 이름 + 확인 가능한 URL. */
export type Source = { label: string; url: string }

/**
 * 화면에 보여줄 근거 한 줄. 정적 편집 데이터는 discoveryEvidence.ts 를 쓰고,
 * DB 에서 온 장소는 이 값을 Spot 에 직접 붙여 같은 카드·상세 컴포넌트를 재사용한다.
 */
export type SpotEvidenceSource = {
  label: string
  url: string
  publisher?: string
  kind?: 'official' | 'editorial' | 'social' | 'award' | 'open'
  publishedAt?: string
  checkedAt?: string
  claim?: string
}

/** 추천 카드·상세가 쓰는 근거 묶음. */
export type SpotEvidenceView = {
  checkedAt?: string
  price?: string
  reason?: string
  /** 공개 타베로그 상세 URL(표시용 링크). 점수·리뷰는 저장하지 않는다. */
  tabelog?: string
  sources: readonly SpotEvidenceSource[]
}

/** 편집 데이터 확인일. 화면과 위키가 같은 날짜를 쓰도록 한 곳에 둔다. */
export const CURATION_CHECKED_AT = '2026-11-28'

/**
 * 방송·유튜브에서 실제로 방문한 장소의 표시용 근거.
 * 방송 출연과 단순 추천을 구분하고, 확인하지 못한 광고·협찬 여부를 'unknown'으로 남긴다.
 */
export type BroadcastInfo = {
  programId: string
  program: string
  episode: string
  airedAt: string
  sourceUrl: string
  /** 원본 영상에 공개된 타임스탬프. 없으면 넣지 않는다. */
  timestamp?: string
  visit: 'meal' | 'visit'
  adDisclosure: 'unknown' | 'none' | 'ad'
  status: string
  checkedAt: string
  address: string
  /** exact: 지번 좌표, block: 시장·건물 블록 단위, secondary: 2차 자료에서 확인 */
  coordPrecision: 'exact' | 'block' | 'secondary'
  /** 방송 페이지에 적힌 방송 당시 가격. 현재 가격과 구분해 표시한다. */
  priceNote?: string
}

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
  /** 공개 보도로 확인한 오픈 날짜(YYYY-MM-DD). 모르면 넣지 않는다. */
  openedAt?: string
  /** 가게가 직접 운영하는 공개 채널(공식 Instagram 등). 수치·게시물은 복제하지 않고 링크만 둔다. */
  social?: Source
  /** DB 수집 장소의 근거. 정적 편집 장소는 discoveryEvidence.ts 를 그대로 쓴다. */
  evidence?: SpotEvidenceView
  /** 공개 선정 명단에서 확인한 등급·연도(미쉐린·타베로그). */
  award?: AwardInfo
  /** 한 장소가 여러 선정 이력을 가질 때 모두 보존한다. */
  awards?: AwardInfo[]
  /** 방송·유튜브 원문과 실제 방문 근거. 없으면 일반 추천이다. */
  broadcast?: BroadcastInfo
}

/** 여행지 대표 음식. 누르면 그 음식으로 도시 안을 검색한다. */
export type Dish = { name: string; ja: string; intro: string; wiki: string; kind?: string }

/** 테마 코스: 같은 도시의 추천 장소 key 를 방문 순서대로. */
export type Course = { id: string; city: string; title: string; intro: string; stops: string[] }

/** 도시 가이드: 지역 소개와 이동 팁. */
export type CityGuide = {
  city: string
  areas: { name: string; intro: string }[]
  tips: string[]
  dishes: Dish[]
  official: Source
  /** 공항에서 시내로 오는 방법. 확인한 노선과 소요 시간만 적는다(가격·운행 시각은 변동이 커 넣지 않음). */
  airport?: { from: string; ways: { name: string; detail: string }[] }
}

/**
 * 일본 전역 공통 긴급 연락처. 2026-12-01 주오사카 대한민국 총영사관·JNTO 공식 페이지에서 확인했다.
 * 번호는 공식 공개 값이며, 영업시간·가격처럼 자주 바뀌는 데이터가 아니므로 정적 상수로 둔다.
 * 여행 도구의 긴급·안전 정보(src/jpSafety.ts)도 이 목록을 전화번호 단일 소스로 쓴다.
 */
export const JP_EMERGENCY: {
  checkedAt: string
  items: { label: string; value: string; note?: string }[]
  sources: Source[]
} = {
  checkedAt: '2026-12-01',
  items: [
    { label: '경찰', value: '110', note: '분실·도난·사고 신고' },
    { label: '화재·구급', value: '119', note: '24시간 한국어 통역 무료' },
    { label: '해상 구조', value: '118', note: '바다·항만 사고' },
    { label: 'JNTO 관광 안내(24시간)', value: '050-3816-2787', note: '24시간·365일 · 한국어 상담 · 해외 발신 +81-50-3816-2787' },
    { label: '주오사카 대한민국 총영사관', value: '+81-6-4256-2345', note: '민원 평일 09:00~16:00' },
    { label: '영사안전콜센터(24시간)', value: '+82-2-3210-0404', note: '유료' },
    { label: '영사 긴급(근무시간 외)', value: '+81-90-3050-0746', note: '사건·사고만' },
  ],
  sources: [
    { label: '주오사카 대한민국 총영사관', url: 'https://overseas.mofa.go.kr/jp-osaka-ko/index.do' },
    { label: 'JNTO 일본 관광 안내', url: 'https://www.jnto.go.jp/' },
  ],
}

/**
 * 여행 홈의 편집 섹션. 같은 장소가 서로 다른 근거를 충족하면 필요한 섹션에 보인다.
 * layout 은 콘텐츠 성격에 맞춘 표현 방식이며, 트렌드 수치가 아니라 공개 근거의 종류를 설명한다.
 */
export type EditorialMode = 'opening' | 'recent' | 'social' | 'local' | 'queue' | 'award' | 'budget' | 'korean' | 'season' | 'editorial'

export type EditorialSection = {
  id: string
  city: string
  title: string
  deck: string
  layout: 'feature' | 'rank' | 'rail' | 'grid' | 'social'
  mode: EditorialMode
  keys: string[]
}

const W = (title: string): Source => ({ label: '위키백과', url: 'https://ko.wikipedia.org/wiki/' + encodeURIComponent(title.replace(/ /g, '_')) })
const site = (url: string): Source => ({ label: '공식 사이트', url })

export const GUIDES: CityGuide[] = [
  {
    city: 'osaka',
    official: { label: 'Osaka Info (오사카 관광국)', url: 'https://osaka-info.jp/' },
    airport: {
      from: '간사이 국제공항(KIX)',
      ways: [
        { name: '난카이 전철', detail: '난바까지 공항급행 약 45분, 특급 라피트 약 38분.' },
        { name: 'JR 하루카', detail: '신오사카·오사카역 방면 특급. 난바로는 가지 않는다.' },
      ],
    },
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
      { name: '다코야키', ja: 'たこ焼き', intro: '문어를 넣고 둥글게 구운 오사카 대표 길거리 음식', wiki: '다코야키', kind: 'takoyaki' },
      { name: '오코노미야키', ja: 'お好み焼き', intro: '양배추 반죽을 철판에 구워 소스와 마요네즈로 마무리', wiki: '오코노미야키', kind: 'okonomiyaki' },
      { name: '쿠시카츠', ja: '串カツ', intro: '꼬치에 끼운 재료를 튀겨 소스에 한 번만 찍어 먹는다', wiki: '쿠시카츠', kind: 'kushikatsu' },
      { name: '규카츠', ja: '牛カツ', intro: '겉만 튀긴 소고기 커틀릿을 작은 화로에 직접 익혀 먹는다', wiki: '규카츠', kind: 'gyukatsu' },
      { name: '돈코쓰 라멘', ja: '豚骨ラーメン', intro: '돼지뼈를 오래 끓인 진한 국물의 라멘', wiki: '돈코쓰 라멘', kind: 'ramen' },
      { name: '우동', ja: 'うどん', intro: '밀가루 면을 따뜻한 국물이나 차가운 소스와 함께 먹는 음식', wiki: '우동', kind: 'udon' },
      { name: '카레', ja: 'カレー', intro: '밥과 함께 먹는 일본식 카레', wiki: '일본식 카레', kind: 'curry' },
      { name: '화과자·디저트', ja: '和菓子', intro: '떡과 팥 등을 이용한 일본식 디저트', wiki: '와가시', kind: 'dessert' },
    ],
  },
  {
    city: 'kyoto',
    official: { label: 'Kyoto City Official Travel Guide', url: 'https://ja.kyoto.travel/' },
    airport: {
      from: '간사이 국제공항(KIX)',
      ways: [
        { name: 'JR 하루카', detail: '교토역까지 직통 약 75~80분.' },
        { name: '공항 리무진 버스', detail: '교토역 방면으로 운행한다. 짐이 많을 때 편하다.' },
      ],
    },
    areas: [
      { name: '히가시야마', intro: '기요미즈데라에서 기온까지 이어지는 돌계단과 찻집 골목.' },
      { name: '가와라마치', intro: '니시키 시장과 상점가가 있는 시내 중심. 버스·전철 환승이 쉽다.' },
      { name: '기타야마', intro: '킨카쿠지 등 북쪽 사찰. 버스로 이동한다.' },
      { name: '아라시야마', intro: '대나무 숲과 강변. 반나절 이상 잡는 편이 좋다.' },
      { name: '후시미', intro: '붉은 도리이가 이어지는 신사. 이른 아침이 한산하다.' },
      { name: '교토역', intro: '열차를 타고 내리는 길에 라멘 한 그릇과 역 주변 상점을 들르기 좋다.' },
      { name: '시조·오미야', intro: '교토역 서쪽의 생활 골목. 아침 식사와 로컬 가게가 조용히 이어진다.' },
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
    airport: {
      from: '간사이 국제공항(KIX)',
      ways: [
        { name: '난바 경유', detail: '난바에서 긴테쓰 나라선으로 갈아타 나라역까지 약 40분.' },
        { name: '공항 리무진 버스', detail: '나라 방면 직행 버스가 운행한다.' },
      ],
    },
    areas: [
      { name: '나라 공원', intro: '사슴이 다니는 공원 안에 도다이지·가스가타이샤·고후쿠지가 모여 있다.' },
      { name: '나라마치', intro: '옛 상가 건물이 남은 골목. 카페와 기념품 가게가 많다.' },
      { name: '오미야', intro: 'JR 나라역에서 신오미야역으로 이어지는 생활 상권.' },
    ],
    tips: [
      '오사카 난바에서 긴테쓰 나라역까지 약 40분. 역에서 나라 공원까지 걸어서 5~10분이다.',
      '사슴 센베는 공원 안 노점에서 판다. 종이·비닐은 사슴이 먹지 않게 가방에 넣어 둔다.',
    ],
    dishes: [
      { name: '감잎 초밥', ja: '柿の葉寿司', intro: '고등어 또는 연어 초밥을 감잎에 싸서 향을 입힌 나라의 향토 음식', wiki: '스시' },
      { name: '가마메시', ja: '釜めし', intro: '작은 솥에 쌀과 제철 재료를 함께 익혀 내는 솥밥', wiki: '솥밥' },
      { name: '쑥 모치', ja: 'よもぎ餅', intro: '쑥을 넣은 떡에 단팥을 넣고 콩가루를 묻힌 간식', wiki: '모치' },
    ],
  },
]

export const SPOTS: Spot[] = [
  ...NEW_DISCOVERY_SPOTS,
  // ── 오사카 ──
  { key: 'osaka:kukuru', city: 'osaka', kind: 'food', ko: '다코야키 쿠쿠루 도톤보리 본점', ja: 'たこ家道頓堀くくる 本店', area: '미나미', tag: '다코야키', intro: '큼직한 문어가 들어간 다코야키. 도톤보리 한가운데라 지나가며 들르기 좋다.', lat: 34.6687, lng: 135.5040, source: site('https://dotonbori-kukuru.com/') },
  { key: 'osaka:mizuno', city: 'osaka', kind: 'food', ko: '미즈노', ja: '美津の', area: '미나미', tag: '오코노미야키', intro: '도톤보리 골목의 오래된 오코노미야키 가게. 마를 갈아 넣은 반죽이 특징이다.', lat: 34.6684, lng: 135.5025, source: site('https://www.mizuno-osaka.com/') },
  { key: 'osaka:ichiran-annex', city: 'osaka', kind: 'food', ko: '이치란 도톤보리 별관', ja: '一蘭 道頓堀店 別館', area: '미나미', tag: '돈코쓰 라멘', intro: '도톤보리 1초메의 별관에서 육수의 농도와 매운맛을 골라 먹는 돈코쓰 라멘.', lat: 34.668435, lng: 135.503224, source: site('https://ichiran.com/shop/kinki/dotonbori-south/') },
  { key: 'osaka:motomura', city: 'osaka', kind: 'food', ko: '규카츠 모토무라 난바점', ja: '牛かつ もと村 なんば店', area: '미나미', tag: '규카츠', intro: '겉만 바삭하게 튀긴 소고기를 1인 화로에 원하는 만큼 익혀 먹는다.', lat: 34.6652, lng: 135.5010, source: site('https://www.gyukatsu-motomura.com/') },
  { key: 'osaka:551', city: 'osaka', kind: 'food', ko: '551 호라이 본점', ja: '551蓬莱 本店', area: '미나미', tag: '부타만(고기 찐빵)', intro: '돼지고기와 양파를 넣어 찐 부타만. 포장해 가기 좋은 오사카 간식이다.', lat: 34.6661, lng: 135.5017, source: site('https://www.551horai.co.jp/') },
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
  { key: 'osaka:nonji-tenma', city: 'osaka', kind: 'food', ko: '노지 덴만점', ja: 'お好み焼き・鉄板焼き のんじ 天満店', area: '키타', tag: '오코노미야키·철판요리', intro: '40년 넘게 이어온 오코노미야키 가게에서 시작한 새 브랜드. 2026년 11월 9일 텐진바시스지 상점가에 문을 열었다.', lat: 34.7068, lng: 135.5120, source: { label: '주간 오사카 니치니치 신문', url: 'https://weekly-osakanichi2.net/archives/60513' }, openedAt: '2026-11-09', social: { label: '공식 Instagram', url: 'https://www.instagram.com/okonomiyaki.nonji/' } },
  { key: 'osaka:aoi-napoli-ombra', city: 'osaka', kind: 'food', ko: '아오이 나폴리 옴브라', ja: 'AOI NAPOLI OMBRA', area: '키타', tag: '화덕 피자·이탈리안', intro: '우메키타 공원 ‘우메키타노 모리’ 안에 2026년 11월 20일 문을 연 화덕 피자 전문점. 공원을 바라보는 2층 좌석이 있다.', lat: 34.7058, lng: 135.4928, source: { label: '주간 오사카 니치니치 신문', url: 'https://weekly-osakanichi2.net/archives/59857' }, openedAt: '2026-11-20' },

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
  { key: 'kyoto:ippodo', city: 'kyoto', kind: 'cafe', ko: '잇포도 차호 교토 본점', ja: '一保堂茶舗 京都本店', area: '가와라마치', tag: '일본차·찻집', intro: '교토 녹차 전문점. 매장 안 찻집에서 직접 우린 차와 화과자를 맛볼 수 있다.', lat: 35.0130, lng: 135.7672, source: site('https://www.ippodo-tea.co.jp/') },
  { key: 'kyoto:tsujiri', city: 'kyoto', kind: 'dessert', ko: '기온 쓰지리 본점', ja: '祇園辻利 祇園本店', area: '히가시야마', tag: '말차 디저트', intro: '우지 차 전문점의 말차 소프트아이스크림·파르페. 기온 산책 중간에 들르기 좋다.', lat: 35.0038, lng: 135.7745, source: site('https://www.giontsujiri.co.jp/') },
  { key: 'kyoto:arabica', city: 'kyoto', kind: 'cafe', ko: '% 아라비카 교토 아라시야마', ja: '% ARABICA 京都嵐山', area: '아라시야마', tag: '스페셜티 커피', intro: '강변을 바라보는 작은 커피 스탠드. 아라시야마 산책 시작점으로 많이 찾는다.', lat: 35.0135, lng: 135.6770, source: site('https://arabica.com/en/') },
  { key: 'kyoto:arashiyama', city: 'kyoto', kind: 'sight', ko: '아라시야마 대나무 숲길', ja: '嵐山 竹林の小径', area: '아라시야마', tag: '산책로', intro: '키 큰 대나무 사이로 난 산책길. 이른 아침에 가야 사진 찍기 좋다.', lat: 35.0170, lng: 135.6713, source: W('아라시야마') },
  { key: 'kyoto:ichinoden-gion', city: 'kyoto', kind: 'food', ko: '교토 이치노덴 기온 하나레', ja: '京都一の傳 祇園ハナレ', area: '히가시야마', tag: '사이쿄즈케 정식', intro: '1927년에 문을 연 사이쿄즈케 전문점이 2026년 5월 1일 기온의 마치야에 연 별채. 은대구 사이쿄즈케 정식을 중심으로 낸다.', lat: 34.9988, lng: 135.7755, source: { label: 'Leaf KYOTO', url: 'https://www.leafkyoto.net/store/260613-kyoto-ichinoden' }, openedAt: '2026-05-01' },
  { key: 'kyoto:samjo', city: 'kyoto', kind: 'food', ko: '삼조 교토', ja: 'Samjo Kyoto', area: '시조·오미야', tag: '한식 브런치', intro: '와규 육수와 한식 가정식을 아침에 내는 브런치 전문점. 2026년 9월 14일 교토에 첫 간사이 매장을 열었다.', lat: 34.9905, lng: 135.7520, source: { label: 'Leaf KYOTO', url: 'https://www.leafkyoto.net/en/store/260908-kyoto-samjo' }, openedAt: '2026-09-14' },
  { key: 'kyoto:kojima-kawaramachi', city: 'kyoto', kind: 'food', ko: '야키니쿠 코지마 하나레 교토 가와라마치', ja: '焼肉こじま 離れ 京都河原町', area: '가와라마치', tag: '야키니쿠·함박', intro: '1978년 오사카 하비키노에서 시작한 야키니쿠 가게의 교토 첫 매장. 2026년 11월 21일 시조카라스마 근처에 문을 열었다.', lat: 35.0032, lng: 135.7595, source: { label: '야키니쿠 코지마 개점 발표', url: 'https://prtimes.jp/main/html/rd/p/000000079.000172503.html' }, openedAt: '2026-11-21' },

  // ── 나라 ──
  { key: 'nara:park', city: 'nara', kind: 'sight', ko: '나라 공원', ja: '奈良公園', area: '나라 공원', tag: '공원·사슴', intro: '사슴이 자유롭게 다니는 넓은 공원. 주요 사찰이 모두 걸어갈 거리에 있다.', lat: 34.6851, lng: 135.8430, source: W('나라 공원'), wiki: '나라 공원' },
  { key: 'nara:todaiji', city: 'nara', kind: 'sight', ko: '도다이지', ja: '東大寺', area: '나라 공원', tag: '사찰·대불', intro: '거대한 목조 대불전 안에 청동 대불이 앉아 있다.', lat: 34.6890, lng: 135.8398, source: site('https://www.todaiji.or.jp/'), wiki: '도다이지' },
  { key: 'nara:kasuga', city: 'nara', kind: 'sight', ko: '가스가타이샤', ja: '春日大社', area: '나라 공원', tag: '신사·등롱', intro: '참배길을 따라 돌등롱이 늘어선 신사. 숲길이 조용하다.', lat: 34.6813, lng: 135.8484, source: site('https://www.kasugataisha.or.jp/'), wiki: '가스가타이샤' },
  { key: 'nara:kofukuji', city: 'nara', kind: 'sight', ko: '고후쿠지', ja: '興福寺', area: '나라 공원', tag: '사찰·오층탑', intro: '역에서 가장 가까운 사찰. 오층탑과 국보관 불상을 볼 수 있다.', lat: 34.6830, lng: 135.8318, source: W('고후쿠지'), wiki: '고후쿠지' },
  { key: 'nara:nakatanidou', city: 'nara', kind: 'dessert', ko: '나카타니도', ja: '中谷堂', area: '나라마치', tag: '쑥떡(요모기모치)', intro: '빠르게 떡을 치는 모습으로 알려진 쑥떡 가게. 갓 만든 떡이 따뜻하다.', lat: 34.6815, lng: 135.8287, source: site('https://nakatanidou.jp/') },
]

export const COURSES: Course[] = [
  { id: 'osaka-minami-food', city: 'osaka', title: '미나미 먹거리 한 바퀴', intro: '시장에서 시작해 도톤보리 간식과 오코노미야키로 마무리', stops: ['osaka:kuromon', 'osaka:551', 'osaka:kukuru', 'osaka:mizuno', 'osaka:rikuro'] },
  { id: 'osaka-first-day', city: 'osaka', title: '처음 오사카 하루 코스', intro: '성 산책 → 우메다 전망대 → 도톤보리 야경', stops: ['osaka:castle', 'osaka:sky', 'osaka:dotonbori', 'osaka:ichiran-annex'] },
  { id: 'osaka-retro', city: 'osaka', title: '신세카이 레트로 반나절', intro: '쓰텐카쿠와 쿠시카츠, 하루카스 전망대', stops: ['osaka:shinsekai', 'osaka:daruma', 'osaka:harukas'] },
  { id: 'kyoto-higashiyama', city: 'kyoto', title: '히가시야마 사찰과 골목', intro: '기요미즈데라에서 돌계단 골목을 지나 기온까지', stops: ['kyoto:kiyomizu', 'kyoto:sannenzaka', 'kyoto:tsujiri', 'kyoto:gion', 'kyoto:heian'] },
  { id: 'kyoto-arashiyama', city: 'kyoto', title: '아라시야마 반나절', intro: '강가에서 커피를 마시고 대나무길을 지나 오타기까지', stops: ['kyoto:arabica', 'kyoto:arashiyama', 'kyoto:otagi'] },
  { id: 'kyoto-classic', city: 'kyoto', title: '교토 명소 하루', intro: '이른 아침 후시미 이나리 → 시장 점심 → 금각사', stops: ['kyoto:inari', 'kyoto:nishiki', 'kyoto:kinkakuji'] },
  { id: 'nara-deer', city: 'nara', title: '사슴과 대불, 나라 당일치기', intro: '고후쿠지에서 공원을 지나 대불과 신사, 쑥떡으로 마무리', stops: ['nara:kofukuji', 'nara:park', 'nara:todaiji', 'nara:kasuga', 'nara:nakatanidou'] },
  { id: 'osaka-kita-discover', city: 'osaka', title: '우메다에서 나카자키초까지', intro: '우메다의 새 화덕 피자집과 나카자키초의 오래된 카페', stops: ['osaka:aoi-napoli-ombra', 'osaka:rikuro-umeda', 'osaka:taiyo-no-tou'] },
  { id: 'nara-naramachi', city: 'nara', title: '나라마치 한나절', intro: '감잎 초밥과 오래된 사찰, 사케 상점까지', stops: ['nara:hiraso', 'nara:gangoji', 'nara:harushika', 'nara:mochiidono'] },
]

/**
 * 맛집 음식 종류(검색어·일치 판정). words 는 한·일·영 표기, types 는 Google 장소 타입(공식 타입이 있는 종류만).
 * 일치 판정: 이름·장르·소개·Google 타입 중 하나에 근거가 있어야 '일치'로 본다(ranking.ts matchesKind).
 */
export const FOOD_KINDS = [
  { id: 'ramen', label: '라멘', ja: 'ラーメン', words: ['ラーメン', 'らーめん', '拉麺', 'ramen', '라멘', '라면', '츠케멘', 'つけ麺'], types: ['ramen_restaurant'] },
  { id: 'sushi', label: '스시', ja: '寿司', words: ['寿司', '鮨', 'すし', 'スシ', 'sushi', '스시', '초밥'], types: ['sushi_restaurant'] },
  { id: 'gyukatsu', label: '규카츠', ja: '牛カツ', words: ['牛カツ', '牛かつ', 'gyukatsu', 'gyu-katsu', '규카츠', '규카쓰'] },
  { id: 'tonkatsu', label: '돈카츠', ja: 'とんかつ', words: ['とんかつ', 'トンカツ', '豚カツ', 'tonkatsu', '돈카츠', '돈가스', '돈까스'], types: ['tonkatsu_restaurant'] },
  { id: 'kushikatsu', label: '쿠시카츠', ja: '串カツ', words: ['串カツ', '串かつ', '串揚げ', 'kushikatsu', '쿠시카츠', '쿠시카쓰', '구시카쓰'] },
  { id: 'okonomiyaki', label: '오코노미야키', ja: 'お好み焼き', words: ['お好み焼', 'okonomiyaki', '오코노미야키', '오코노미야끼'] },
  { id: 'takoyaki', label: '다코야키', ja: 'たこ焼き', words: ['たこ焼', 'タコ焼', 'takoyaki', '다코야키', '타코야키', '타코야끼'] },
  { id: 'yakiniku', label: '야키니쿠', ja: '焼肉', words: ['焼肉', 'yakiniku', '야키니쿠', '야끼니꾸'], types: ['yakiniku_restaurant'] },
  // 'そば'는 '근처'라는 일반어와 겹쳐 오탐이 나므로 넣지 않는다(蕎麦·そば処 로 판정)
  { id: 'udon', label: '우동·소바', ja: 'うどん', words: ['うどん', '饂飩', '蕎麦', 'そば処', 'udon', 'soba', '우동', '소바'] },
] as const
export type FoodKindId = (typeof FOOD_KINDS)[number]['id']
export const foodKindOf = (id?: string) => FOOD_KINDS.find(k => k.id === id)

/** 카테고리 칩. 숙소는 큐레이션 없이 Google 실시간 결과만 보여준다. */
export const HOME_CATS = [
  { id: 'all', label: '전체' },
  { id: 'guide', label: '가이드' },
  { id: 'areas', label: '지역·코스' },
  { id: 'themes', label: '음식·쇼핑' },
  { id: 'food', label: '맛집' },
  { id: 'cafe', label: '카페·디저트' },
  { id: 'sight', label: '관광' },
  { id: 'events', label: '행사' },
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

/**
 * 여행지별로 시작 섹션과 주제별 탐색 순서를 정한다.
 */
const shelf = (city: string, id: string, title: string, deck: string, layout: EditorialSection['layout'], mode: EditorialMode, keys: string): EditorialSection =>
  ({ city, id: city + '-' + id, title, deck, layout, mode, keys: keys.split(' ').map(key => city + ':' + key) })

export const EDITORIAL_SECTIONS: EditorialSection[] = [
  shelf('osaka', 'new', '오사카에 새로 생긴 맛', '오픈 날짜를 확인한 새 가게. 우메다와 덴마에서 골랐어요.', 'feature', 'opening', 'aoi-napoli-ombra nonji-tenma rikuro-umeda'),
  shelf('osaka', 'clips', '영상으로 먼저 맛보기', '우메다의 치즈케이크와 센니치마에의 철판 요리를 담은 방문 영상.', 'social', 'social', 'rikuro-umeda fukutaro'),
  shelf('osaka', 'recent', '요즘 공개 매체가 다룬 곳', '최근 120일에 독립 출처가 두 곳 이상 확인된 장소.', 'rail', 'recent', 'rikuro-umeda aoi-napoli-ombra'),
  shelf('osaka', 'table', '오사카식 한 끼', '오코노미야키, 쿠시카츠, 다코야키를 골라 먹는 순서.', 'rank', 'editorial', 'mizuno daruma kogaryu kukuru 551 motomura ichiran-annex'),
  shelf('osaka', 'local', '현지 매체와 관광 가이드의 추천', '공개 기사와 지역 가이드에서 소개한 가게.', 'rank', 'local', 'fukutaro kogaryu taiyo-no-tou'),
  shelf('osaka', 'korean', '한국어 여행 글에서 만난 가게', '한국어로 읽을 수 있는 여행 코스의 소개 장소.', 'rank', 'korean', 'imai fukutaro'),
  shelf('osaka', 'budget', '가격을 알고 가는 한 끼', '가게가 공개한 메뉴 가격을 확인했어요.', 'rank', 'budget', 'imai fukutaro'),
  shelf('osaka', 'queue', '대기 안내가 있는 맛집', '관광 가이드 또는 매장이 대기를 안내하는 곳.', 'rank', 'queue', 'fukutaro'),
  shelf('osaka', 'award', '타베로그가 선정한 맛집', '공개된 선정 명단의 연도와 원문을 볼 수 있어요.', 'rank', 'award', 'fukutaro'),
  shelf('osaka', 'sweet', '카페와 디저트로 잠깐 쉬기', '나카자키초의 오래된 카페와 갓 구운 치즈케이크.', 'rail', 'editorial', 'taiyo-no-tou rikuro'),
  shelf('osaka', 'walk', '큰길에서 한 블록 더', '호젠지 돌길부터 해 질 무렵의 전망대까지.', 'grid', 'editorial', 'hozenji dotonbori castle shinsekai sky harukas kaiyukan usj'),
  shelf('osaka', 'shopping', '시장과 아케이드 쇼핑', '해산물 시장, 지붕 있는 상점가, 피규어 거리.', 'rail', 'editorial', 'kuromon shinsaibashi denden'),
  shelf('osaka', 'season', '계절에 다시 가고 싶은 곳', '계절마다 달라지는 풍경을 가진 산책 장소.', 'rail', 'season', 'taiyo-no-tou castle'),

  shelf('kyoto', 'new', '교토에 새로 문을 연 곳', '오픈일을 확인한 가게에서 생선 요리와 브런치를 즐겨보세요.', 'feature', 'opening', 'ichinoden-gion samjo kojima-kawaramachi'),
  shelf('kyoto', 'local', '교토 여행 가이드의 식탁', '지역 가이드와 공개 매체가 소개한 식사와 카페.', 'rank', 'local', 'daiichi-asahi francois sunny-george'),
  shelf('kyoto', 'clips', '영상으로 보는 교토의 찻집', '공개 방문 영상에서 프랑수아의 분위기를 먼저 살펴보세요.', 'social', 'social', 'francois'),
  shelf('kyoto', 'recent', '요즘 공개 매체가 다룬 곳', '최근 120일에 독립 출처가 두 곳 이상 확인된 장소.', 'rail', 'recent', 'ichinoden-gion samjo kojima-kawaramachi'),
  shelf('kyoto', 'cafes', '커피, 푸딩, 말차 사이', '아라시야마 강변부터 기온과 도심 찻집까지.', 'rail', 'editorial', 'arabica francois tsujiri ippodo sunny-george'),
  shelf('kyoto', 'budget', '교토역에서 가격을 알고 먹기', '공식 메뉴가 있는 식사와 간식.', 'rank', 'budget', 'daiichi-asahi francois'),
  shelf('kyoto', 'award', '타베로그가 선정한 교토 한 끼', '라멘·카페 부문의 공개 선정 명단.', 'rank', 'award', 'daiichi-asahi francois'),
  shelf('kyoto', 'walk', '사찰과 골목을 따라', '오타기의 나한상부터 기온의 오래된 격자 창까지.', 'grid', 'editorial', 'otagi inari kiyomizu gion kinkakuji ginkakuji nijo heian arashiyama'),
  shelf('kyoto', 'shopping', '한 봉지씩 사서 돌아오기', '시장 먹거리와 히가시야마 기념품 골목.', 'rail', 'editorial', 'nishiki sannenzaka'),
  shelf('kyoto', 'season', '교토의 계절 산책', '단풍과 벚꽃을 볼 수 있는 정원과 사찰.', 'grid', 'season', 'eikando heian'),

  shelf('nara', 'new', '오미야에서 새로 맛보기', '공개 기사에서 오픈을 확인한 나라의 새 가게.', 'feature', 'opening', 'aoyama-malatang'),
  shelf('nara', 'clips', '떡을 치는 소리가 들리면', '나라마치의 쑥떡 가게를 찾아간 공개 영상.', 'social', 'social', 'nakatanidou'),
  shelf('nara', 'recent', '요즘 공개 매체가 다룬 곳', '최근 120일에 독립 출처가 두 곳 이상 확인된 장소.', 'rail', 'recent', 'aoyama-malatang nakatanidou'),
  shelf('nara', 'local', '나라에서 먹는 나라의 음식', '공식 관광 가이드에서 소개한 야마토 채소와 감잎 초밥.', 'rank', 'local', 'awa hiraso shizuka'),
  shelf('nara', 'korean', '한국어로 보는 나라 맛집', '한국어 여행 매체가 소개한 솥밥집.', 'rank', 'korean', 'shizuka'),
  shelf('nara', 'queue', '대기 안내를 보고 가는 솥밥집', '나라현 관광 가이드에서 대기를 안내한 식당.', 'rank', 'queue', 'shizuka'),
  shelf('nara', 'sweet', '쑥떡과 계절 화과자', '나라마치에 들렀다면 떡 한 조각이나 차 한 잔.', 'rail', 'editorial', 'nakatanidou kashiya'),
  shelf('nara', 'budget', '나라마치 간식값 확인하기', '매장이 공개한 쑥떡 가격.', 'rank', 'budget', 'nakatanidou'),
  shelf('nara', 'walk', '사슴 공원 너머로', '근처의 정원과 세계유산 사찰까지 이어 걷기.', 'grid', 'editorial', 'gangoji park todaiji kofukuji kasuga isuien'),
  shelf('nara', 'shopping', '나라마치에서 고르는 기념품', '현지 사케와 작은 상점, 공방을 찾아보세요.', 'rail', 'editorial', 'harushika mochiidono'),
  shelf('nara', 'season', '나라 공원 옆 계절 정원', '단풍이 드는 연못을 한 바퀴.', 'grid', 'season', 'isuien kashiya'),
]

export const editorialOf = (city: string) => EDITORIAL_SECTIONS.filter(s => s.city === city)

/** 섹션의 key 를 실제 장소로 바꾼다. 없는 key 는 테스트가 잡는다. */
export const editorialSpots = (section: EditorialSection) =>
  section.keys.map(spotOf).filter((s): s is Spot => Boolean(s))

export type NearbyPick = { spot: Spot; from: string; meters: number }
export type NearbyAnchor = Pick<Spot, 'lat' | 'lng'> & { name: string }

/** 이미 확보한 일정 좌표에서 1.6km 안의 추천을 직선거리로 정렬한다. */
export function nearbySpots(city: string, anchors: readonly NearbyAnchor[], exclude: ReadonlySet<string>): NearbyPick[] {
  if (!anchors.length) return []
  const found: NearbyPick[] = []
  for (const spot of SPOTS) {
    if (spot.city !== city || exclude.has(spot.key)) continue
    let nearest: NearbyPick | null = null
    for (const anchor of anchors) {
      const meters = distance(anchor, spot)
      if (meters <= 1600 && (!nearest || meters < nearest.meters)) nearest = { spot, from: anchor.name, meters }
    }
    if (nearest) found.push(nearest)
  }
  return found.sort((a, b) => a.meters - b.meters)
}
