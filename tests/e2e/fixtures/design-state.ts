/**
 * 디자인 검증용 결정적 상태 fixture.
 *
 * 실제 앱의 AppState 모양 그대로 만들고, 장소 ID는 `src/discoveryPlaceIds.ts`에서 확인한
 * Google Place ID를 쓴다. 따라서 Google API나 로그인 DB 없이도 일정·지도·보관함이
 * 실제 저장 데이터와 같은 경로(편집 좌표 → PlaceSeed)로 렌더된다.
 *
 * 사진은 저장소가 소유한 `/convini/*.jpg`만 쓴다. 가격·사진이 없는 항목도 일부러 포함한다.
 */
import type { AppState } from '../../../src/logic.ts'

export const DESIGN_TRIP_ID = 'design-trip-osaka-5d'

type Seed = { key: string; placeId: string; ko: string; ja: string; alias?: string; memo?: string }

const SEEDS: Seed[] = [
  { key: 'kukuru', placeId: 'ChIJA5demxPnAGAR_GuuFfdBCJ4', ko: '다코야키 쿠쿠루 도톤보리 본점', ja: 'たこ家道頓堀くくる 本店', memo: '문어가 큼직해요. 바로 먹기' },
  { key: 'mizuno', placeId: 'ChIJp6r1whTnAGARQi9RHXsUEtA', ko: '미즈노', ja: '美津の', alias: '도톤보리에서 줄 서는 오코노미야키 미즈노 본점' },
  { key: 'ichiran', placeId: 'ChIJK7TL6RTnAGARYiifaSOuOFM', ko: '이치란 도톤보리 별관', ja: '一蘭 道頓堀店 別館', memo: '저녁 9시 이후' },
  { key: 'motomura', placeId: 'ChIJ6We8U2vnAGAR09c6QmvuGMc', ko: '규카츠 모토무라 난바점', ja: '牛かつ もと村 なんば店' },
  { key: '551', placeId: 'ChIJdZFNUxPnAGARewk2xIG6bR0', ko: '551 호라이 본점', ja: '551蓬莱 本店', memo: '부타만 포장' },
  { key: 'daruma', placeId: 'ChIJ5V4HCWDnAGARd6bIaaK91O4', ko: '쿠시카츠 다루마 신세카이 총본점', ja: '串かつだるま 新世界総本店' },
  { key: 'rikuro', placeId: 'ChIJK2A0qGznAGARxPHcddHFYYA', ko: '리쿠로오지상 난바 본점', ja: 'りくろーおじさんの店 なんば本店', alias: '갓 구운 수플레 치즈케이크 리쿠로오지상 난바 본점' },
  { key: 'castle', placeId: 'ChIJJ_AZutLgAGARwYqBzSs8DkM', ko: '오사카성 천수각', ja: '大阪城天守閣' },
  { key: 'dotonbori', placeId: 'ChIJE_y46Dy0BmARsIGmFpoexeM', ko: '도톤보리', ja: '道頓堀', memo: '해 질 무렵' },
  { key: 'shinsekai', placeId: 'ChIJ_0Lgd2DnAGARV0X03lbPy-U', ko: '신세카이·쓰텐카쿠', ja: '通天閣' },
  { key: 'harukas', placeId: 'ChIJ3eA7J_DdAGARil7_EwUaR_I', ko: '아베노 하루카스 300', ja: 'あべのハルカス300' },
  { key: 'sky', placeId: 'ChIJbbXqmojmAGARh-OQXHzkwEc', ko: '우메다 스카이 빌딩 공중정원', ja: '梅田スカイビル 空中庭園展望台' },
  { key: 'kaiyukan', placeId: 'ChIJzakNjPToAGARzCwIriDFg28', ko: '가이유칸', ja: '海遊館' },
  { key: 'kuromon', placeId: 'ChIJXSJB5UHnAGARQcEjvngsHaw', ko: '구로몬 시장', ja: '黒門市場' },
  { key: 'shinsaibashi', placeId: 'ChIJc7M3_BPnAGARI8OZlTnEXGI', ko: '신사이바시스지 상점가', ja: '心斎橋筋商店街' },
  { key: 'fukutaro', placeId: 'ChIJcQeDV2rnAGARs1a1-jZ5MQs', ko: '후쿠타로 본점', ja: '福太郎 本店' },
  { key: 'imai', placeId: 'ChIJBYsUkxTnAGARg1G8qmcdWf8', ko: '도톤보리 이마이 본점', ja: '道頓堀 今井 本店' },
  { key: 'hozenji', placeId: 'ChIJY4ZQxRTnAGAR0mjfWQwO7ho', ko: '호젠지 요코초', ja: '法善寺横丁' },
  { key: 'taiyo', placeId: 'ChIJD4lf_ZXmAGARUQaNS6ytpec', ko: '카페 다이요노토 본점', ja: 'cafe太陽ノ塔 本店', alias: '나카자키초 레트로 골목의 카페 다이요노토 본점' },
  { key: 'rikuro-umeda', placeId: 'ChIJu3t5zu3nAGARZNAbM8iT9pA', ko: '리쿠로오지상 그랑프론트 오사카점', ja: 'りくろーおじさんの店 グランフロント大阪店' },
]

const day = (index: number) => SEEDS.slice(index * 4, index * 4 + 4).map((seed, offset) => ({
  id: `design-item-${index}-${offset}`,
  kind: 'place' as const,
  placeId: seed.placeId,
  ...(seed.alias ? { alias: seed.alias } : {}),
  ...(seed.memo ? { memo: seed.memo } : {}),
  time: ['09:30', '12:10', '15:40', '19:00'][offset],
  stay: [60, 80, 45, 90][offset],
}))

const vaultSeeds = SEEDS.slice(0, 12)

export const DESIGN_STATE: AppState = {
  version: 2,
  lastTripId: DESIGN_TRIP_ID,
  trips: [{
    id: DESIGN_TRIP_ID,
    name: '오사카·교토·나라 미식과 야경을 천천히 도는 5일 가족 여행',
    city: '오사카 · 교토 · 나라',
    country: '일본',
    start: '2027-09-01',
    end: '2027-09-05',
    days: [
      day(0),
      [...day(1), { id: 'design-memo-1', kind: 'memo', text: '저녁은 도톤보리에서 자유롭게. 20:30까지 숙소 복귀.' }],
      day(2),
      [...day(3), { id: 'design-memo-3', kind: 'memo', text: '비 오면 가이유칸으로 순서를 바꾸기. 우산은 편의점에서.' }],
      day(4),
    ],
    flights: [{
      id: 'design-flight-1', no: 'MM21', from: '인천', depDate: '2027-09-01', depTime: '08:10', to: '간사이', arrDate: '2027-09-01', arrTime: '10:05',
    }],
    stays: [
      { id: 'design-stay-1', placeId: SEEDS[10].placeId, alias: '난바 시티 호텔 디럭스 트윈', checkIn: '2027-09-01', checkOut: '2027-09-05', days: [0, 1, 2, 3, 4] },
      { id: 'design-stay-2', placeId: SEEDS[11].placeId, alias: '우메다 스카이 뷰 룸', checkIn: '2027-09-04', checkOut: '2027-09-05', days: [3, 4] },
    ],
    checklist: [
      { id: 'design-check-1', text: '여권·항공권', done: true },
      { id: 'design-check-2', text: '유심 교체', done: false },
      { id: 'design-check-3', text: '편의점 회수용 에코백', done: false },
    ],
    expenses: [
      { id: 'design-expense-1', date: '2027-09-01', title: '공항철도', amount: 1210, currency: 'JPY' },
      { id: 'design-expense-2', date: '2027-09-02', title: '오사카 주유패스 2일', amount: 3600, currency: 'JPY' },
    ],
    shopping: [
      {
        id: 'design-shop-1', text: '세븐일레븐 유키미 다이후쿠', done: true, price: 151,
        image: '/convini/yukimi.jpg', memo: '냉동 코너 · 숙소 도착 후 10분',
        sourceUrl: 'https://www.sej.co.jp/products/a/thisweek/area/kinki/', sourceLabel: '세븐일레븐 공식 상품 페이지',
      },
      {
        id: 'design-shop-2', text: '패밀리마트 패미치키', done: false, price: 216,
        image: '/convini/famichiki.jpg', memo: '따뜻하게 데워 주세요',
        sourceUrl: 'https://www.family.co.jp/goods/newgoods.html', sourceLabel: '패밀리마트 공식 상품 페이지',
      },
      {
        id: 'design-shop-3', text: '로손 카라아게군', done: false, price: 248,
        image: '/convini/karaagekun.jpg', memo: '레몬 곁들임',
        sourceUrl: 'https://www.lawson.co.jp/recommend/new/', sourceLabel: '로손 공식 상품 페이지',
      },
      {
        id: 'design-shop-4', text: '세븐일레븐 참치마요 오니기리', done: true, price: 140,
        image: '/convini/seven-onigiri.jpg', memo: '아침 식사',
      },
      {
        id: 'design-shop-5', text: 'PINO 아이스크림', done: false, price: 173,
        image: '/convini/pino.jpg', memo: '호텔 냉동실에 넣기',
      },
      {
        id: 'design-shop-6', text: '치약·칫솔 여행 세트', done: false,
        memo: '가격 미확인 · 드러그스토어에서 확인',
      },
      {
        id: 'design-shop-7', text: '가족에게 보낼 유부 우동 봉지', done: false, price: 398,
        memo: '면이 부서지지 않게 가방 위쪽에',
      },
      {
        id: 'design-shop-8', text: '말차 사탕', done: false, price: 129,
        memo: '사진 없음 · 가격만 확인',
      },
    ],
  }],
  vault: vaultSeeds.map((seed, index) => ({
    placeId: seed.placeId,
    alias: index % 3 === 0 ? `${seed.ko} — 다음에 꼭 다시 방문` : seed.ko,
    note: index % 2 === 0 ? '일정에 넣을 후보' : undefined,
  })),
  collections: [
    { id: 'design-collection-1', name: '꼭 먹어볼 맛집', placeIds: vaultSeeds.slice(0, 6).map(seed => seed.placeId) },
    { id: 'design-collection-2', name: '야경·산책', placeIds: vaultSeeds.slice(7, 11).map(seed => seed.placeId) },
  ],
}

export const DESIGN_DISCOVERY = 'tests/e2e/fixtures/discovery-osaka.json'
export const DESIGN_POIS = 'tests/e2e/fixtures/nearby-pois.json'
