/**
 * @file areaGuide.ts — 지역별 여행 가이드와 테마 추천 코스의 정적 데이터·순수 함수
 *
 * 역할: 오사카·교토·나라 17개 지역의 성격·여행 목적·대표 관광지·먹거리·쇼핑·주요 역·연계 지역을
 *       공식 관광 안내와 기존 카탈로그 근거로 정리하고, 8개 테마 코스를 기존 장소 key 로 구성한다.
 * 데이터 원칙:
 *  - 지역 설명은 기존 `GUIDES`·`SPOTS` 소개와 도시 공식 관광 페이지에서 확인한 범위만 쓴다.
 *  - 확인하지 않은 이동 시간(분)을 만들지 않는다. 코스의 `span` 은 권장 범위(추정)이며 실제 측정값이 아니다.
 *  - 카탈로그에 장소가 없는 지역은 빈 목록과 이유를 남긴다. 가상 장소를 만들지 않는다.
 *  - 코스는 기존 `SPOTS` key 만 참조한다. 새 장소·Place ID·DB 행을 추가하지 않는다.
 * 의존성: `curation.ts` 의 `Spot`·`spotOf` 만 쓴다. 외부 API·DB 호출은 없다.
 * Java 대응: 불변 카탈로그(static List) + key 참조 검증 Service.
 */

import { spotOf, type Spot } from './curation.ts'

export type GuideCity = 'osaka' | 'kyoto' | 'nara'
export type AreaSource = { label: string; url: string }

/** 화면에 그대로 보여줄 지역 가이드 한 곳. */
export type AreaGuide = {
  id: string
  city: GuideCity
  ko: string
  ja: string
  /** 주요 역·환승 지점. 이동 계획의 기준점으로만 쓴다. */
  stations: string[]
  /** 지역 성격 한 문단. */
  intro: string
  /** 여행 목적 태그. */
  purposes: string[]
  /** 대표 관광지·산책 지점(텍스트). */
  sights: string[]
  foods: string[]
  shopping: string[]
  /** 함께 묶기 좋은 인접 지역 id. */
  nearby: string[]
  /** 기존 카탈로그 장소 key. 없으면 빈 배열. */
  spotKeys: string[]
  sources: AreaSource[]
  checkedAt: string
}

/** 코스 정류장: 기존 장소 key + 그 장소에서 할 일 한 줄. */
export type CourseStop = { key: string; note: string }

export type ThemeCourse = {
  id: string
  city: GuideCity
  title: string
  kicker: string
  intro: string
  /** 권장 범위(반나절·하루). 실제 소요 시간을 측정한 값이 아니다. */
  span: string
  areaIds: string[]
  stops: CourseStop[]
  sources: AreaSource[]
  checkedAt: string
}

export const AREA_CHECKED_AT = '2026-12-01'

/**
 * 실제 경로·소요 시간을 확인하지 않았음을 화면과 테스트가 같은 문구로 쓴다.
 * 기존 동선 최적화의 체류시간 조건과는 무관하다(코스는 장소 목록만 넘긴다).
 */
export const COURSE_ESTIMATE_NOTE = '이동 시간은 추정치예요. 실제 경로와 소요 시간은 확인하지 않았어요.'

const OSAKA: AreaSource = { label: '오사카 관광국 — Osaka Info', url: 'https://osaka-info.jp/' }
const OSAKA_AMERICA: AreaSource = { label: '오사카 관광국 — 아메리카무라', url: 'https://osaka-info.jp/en/spot/america-mura-american-village' }
const OSAKA_SHINSAIBASHI: AreaSource = { label: '오사카 관광국 — 신사이바시스지', url: 'https://osaka-info.jp/en/spot/shinsaibashi-suji-shopping-street' }
const KYOTO: AreaSource = { label: '교토시 공식 여행 가이드', url: 'https://kyoto.travel/en' }
const KYOTO_FOOD: AreaSource = { label: '교토시 공식 — 음식', url: 'https://kyoto.travel/en/food-and-drink' }
const KYOTO_FUSHIMI: AreaSource = { label: '교토시 공식 — 후시미', url: 'https://kyoto.travel/en/hidden-gems/hidden-gems-of-kyoto-fushimi-in-winter' }
const NARA: AreaSource = { label: 'Visit Nara — 나라현 관광 공식', url: 'https://www.visitnara.jp/' }
const NARA_CITY: AreaSource = { label: '나라시 관광협회', url: 'https://narashikanko.or.jp/' }
const NARA_TASTE: AreaSource = { label: 'Visit Nara — 나라의 맛', url: 'https://www.visitnara.jp/lists-and-stories/story/flavors-of-nara-discover-the-regions-unique-cuisine' }

export const AREA_GUIDES: AreaGuide[] = [
  // ── 오사카 ──
  {
    id: 'osaka-namba-dotonbori', city: 'osaka', ko: '난바·도톤보리', ja: '難波・道頓堀',
    stations: ['오사카 메트로 난바역', '난카이 난바역', '긴테쓰·한신 오사카난바역'],
    intro: '운하를 따라 간판이 늘어선 도톤보리가 중심입니다. 시장·간식·철판 요리가 한 블록 안에 모여 있어 오사카에 처음 도착한 날 저녁에 걷기 좋습니다.',
    purposes: ['첫날 저녁 산책', '길거리 음식', '야경', '시장 구경'],
    sights: ['도톤보리 운하와 글리코 간판', '호젠지 골목', '구로몬 시장 입구'],
    foods: ['타코야키', '오코노미야키', '규카츠', '돈코쓰 라멘', '551 부타만'],
    shopping: ['구로몬 시장 식료품', '신사이바시스지 상점가', '돈키호테·드러그스토어'],
    nearby: ['osaka-shinsaibashi-americamura', 'osaka-ttennoji-shinsekai'],
    spotKeys: ['osaka:kukuru', 'osaka:mizuno', 'osaka:ichiran-annex', 'osaka:motomura', 'osaka:551', 'osaka:rikuro', 'osaka:dotonbori', 'osaka:kuromon'],
    sources: [OSAKA, OSAKA_SHINSAIBASHI], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-shinsaibashi-americamura', city: 'osaka', ko: '신사이바시·아메리카무라', ja: '心斎橋・アメリカ村',
    stations: ['오사카 메트로 신사이바시역', '오사카 메트로 요쓰바시역', '난바역 도보'],
    intro: '지붕 있는 신사이바시스지 상점가와 젊은 옷가게·빈티지 숍이 모인 아메리카무라가 이어집니다. 비가 와도 걷기 편하고, 난바에서 도보로 연결됩니다.',
    purposes: ['쇼핑', '빈티지·셀렉트숍', '비 오는 날 산책', '카페'],
    sights: ['신사이바시스지 아케이드', '아메리카무라·오렌지 스트리트', '미나미 센니치마에 골목'],
    foods: ['오코노미야키', '카페 디저트', '길거리 간식'],
    shopping: ['신사이바시스지', '다이마루·PARCO', '아메리카무라 빈티지숍', '덴덴타운 전자·서브컬처'],
    nearby: ['osaka-namba-dotonbori', 'osaka-ttennoji-shinsekai'],
    spotKeys: ['osaka:shinsaibashi', 'osaka:denden', 'osaka:kogaryu'],
    sources: [OSAKA_SHINSAIBASHI, OSAKA_AMERICA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-umeda', city: 'osaka', ko: '우메다', ja: '梅田',
    stations: ['JR 오사카역', '한큐 오사카우메다역', '오사카 메트로 우메다·히가시우메다역'],
    intro: '백화점과 대형 상업시설, 전망대가 역 주변에 모인 오사카 북쪽의 중심입니다. 교토·고베 방면 열차가 여기서 출발해 숙소를 잡기에도 편합니다.',
    purposes: ['쇼핑', '전망대 야경', '카페', '교토·고베 이동 거점'],
    sights: ['우메다 스카이 빌딩 공중정원', '우메키타 공원', '나카노시마 강변 산책'],
    foods: ['화덕 피자', '오코노미야키·철판요리', '치즈케이크', '찻집 디저트'],
    shopping: ['한큐·한신 백화점', '루쿠아·그랜드 프론트', '우메다地下街'],
    nearby: ['osaka-kitahama-nakanoshima', 'osaka-namba-dotonbori'],
    spotKeys: ['osaka:sky', 'osaka:rikuro-umeda', 'osaka:aoi-napoli-ombra', 'osaka:nonji-tenma', 'osaka:taiyo-no-tou'],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-ttennoji-shinsekai', city: 'osaka', ko: '덴노지·신세카이', ja: '天王寺・新世界',
    stations: ['JR 덴노지역', '오사카 메트로 덴노지역', '오사카 메트로 동물원앞역'],
    intro: '쓰텐카쿠 아래 쇼와 시대 분위기의 골목과 쿠시카츠 가게, 아베노 하루카스 전망대가 마주 보는 지역입니다. 낮에는 시장과 전망대, 저녁에는 신세카이 골목이 중심입니다.',
    purposes: ['레트로 골목', '쿠시카츠', '전망대', '가족 여행'],
    sights: ['쓰텐카쿠 전망대', '신세카이 상점가', '아베노 하루카스 300', '덴노지 공원'],
    foods: ['쿠시카츠', '도테야키', '이자카야 안주'],
    shopping: ['아베노 하루카스 긴테쓰 본점', 'Q’s Mall', '신세카이 기념품 가게'],
    nearby: ['osaka-namba-dotonbori', 'osaka-shinsaibashi-americamura'],
    spotKeys: ['osaka:daruma', 'osaka:shinsekai', 'osaka:harukas'],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-kitahama-nakanoshima', city: 'osaka', ko: '기타하마·나카자키초', ja: '北浜・中之島',
    stations: ['오사카 메트로 기타하마역', '게이한 나니와바시역', '오사카 메트로 요도야바시역'],
    intro: '오래된 은행·상사 건물 사이로 강이 흐르는 업무 지구입니다. 나카자키초와 기타하마의 찻집·커피 전문점은 낮에 조용히 머물기 좋습니다.',
    purposes: ['카페·찻집', '건축 산책', '조용한 오전', '강변 산책'],
    sights: ['나카노시마 공원', '오사카시 중앙공회당 주변', '요도야바시 강변'],
    foods: ['찻집 푸딩·커피', '베이커리', '점심 정식'],
    shopping: ['기타하마 소규모 편집숍', '나카노시마 상점'],
    nearby: ['osaka-umeda', 'osaka-namba-dotonbori'],
    spotKeys: ['osaka:taiyo-no-tou'],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-castle', city: 'osaka', ko: '오사카성 주변', ja: '大阪城周辺',
    stations: ['JR 오사카조코엔역', '오사카 메트로 다니마치욘초메역', '게이한 조아마치역'],
    intro: '천수각과 넓은 공원, 해자를 따라 이어지는 산책로가 있는 지역입니다. 오전에 성과 공원을 걷고 점심 뒤 미나미로 이동하는 순서가 자연스럽습니다.',
    purposes: ['역사·성', '공원 산책', '가족 여행', '오전 코스'],
    sights: ['오사카성 천수각', '오사카성 공원', '니시노마루 정원'],
    foods: ['공원 주변 점심', '조아마치 상점가 간식'],
    shopping: ['조아마치 상점가', '성 공원 기념품점'],
    nearby: ['osaka-umeda', 'osaka-kitahama-nakanoshima'],
    spotKeys: ['osaka:castle'],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },

  // ── 교토 ──
  {
    id: 'kyoto-station', city: 'kyoto', ko: '교토역 주변', ja: '京都駅周辺',
    stations: ['JR 교토역', '긴테쓰 교토역', '교토시영 지하철 교토역'],
    intro: '신칸센·JR·지하철이 모이는 관문입니다. 역 안과 지하에 식당·상점이 많아 도착한 날이나 출발 전 짐을 맡긴 뒤 짧게 들르기 좋습니다.',
    purposes: ['도착·출발', '짐 보관', '비 오는 날', '라멘 한 그릇'],
    sights: ['교토타워 주변', '히가시혼간지', '시치조 대로'],
    foods: ['교토 라멘', '역 빌딩 식당가', '베이커리'],
    shopping: ['이세탄 교토', '포르타 지하가', '역 기념품점'],
    nearby: ['kyoto-gion-higashiyama', 'kyoto-kawaramachi-nishiki'],
    spotKeys: ['kyoto:daiichi-asahi'],
    sources: [KYOTO, KYOTO_FOOD], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-gion-higashiyama', city: 'kyoto', ko: '기온·히가시야마', ja: '祇園・東山',
    stations: ['게이한 기온시조역', '한큐 교토카와라마치역', '교토 버스 기요미즈미치 정류장'],
    intro: '기요미즈데라에서 산넨자카 돌계단을 내려와 기온의 격자 창 골목으로 이어지는 교토의 대표 산책 구간입니다. 아침 일찍 출발하면 사찰과 골목을 덜 붐빌 때 볼 수 있습니다.',
    purposes: ['사찰·전통 거리', '기념품', '사진 산책', '아침 코스'],
    sights: ['기요미즈데라', '산넨자카·니넨자카', '야사카 신사·기온 골목', '헤이안 신궁', '에이칸도·긴카쿠지'],
    foods: ['말차 디저트', '교가시', '유도후·오반자이'],
    shopping: ['산넨자카 기념품', '기온 화과자·차', '니시키 시장'],
    nearby: ['kyoto-kawaramachi-nishiki', 'kyoto-station'],
    spotKeys: ['kyoto:kiyomizu', 'kyoto:sannenzaka', 'kyoto:gion', 'kyoto:heian', 'kyoto:eikando', 'kyoto:ginkakuji', 'kyoto:tsujiri'],
    sources: [KYOTO], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-kawaramachi-nishiki', city: 'kyoto', ko: '가와라마치·니시키시장', ja: '河原町・錦市場',
    stations: ['한큐 교토카와라마치역', '게이한 기온시조역', '교토시영 지하철 시조역'],
    intro: '니시키 시장의 먹거리 골목과 가와라마치 상점가, 오래된 찻집이 모인 시내 중심입니다. 버스·전철 환승이 쉬워 히가시야마와 아라시야마 사이에서 쉬어 가기 좋습니다.',
    purposes: ['시장 먹거리', '찻집', '쇼핑', '환승·휴식'],
    sights: ['니시키 시장', '데라마치·신쿄고쿠 상점가', '가모강 가와라마치 강변'],
    foods: ['푸딩·커피', '말차', '니시키 시장 간식', '오반자이'],
    shopping: ['니시키 시장', '가와라마치 상점가', '이폐도·차 전문점'],
    nearby: ['kyoto-gion-higashiyama', 'kyoto-arashiyama'],
    spotKeys: ['kyoto:nishiki', 'kyoto:ippodo', 'kyoto:francois', 'kyoto:sunny-george', 'kyoto:kojima-kawaramachi', 'kyoto:nijo'],
    sources: [KYOTO, KYOTO_FOOD], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-arashiyama', city: 'kyoto', ko: '아라시야마', ja: '嵐山',
    stations: ['한큐 아라시야마역', 'JR 사가노선 사가아라시야마역', '란덴 아라시야마역'],
    intro: '강변과 대나무 숲, 오타기 절이 이어지는 교토 서쪽의 산책 지역입니다. 시내에서 이동 시간이 있어 반나절 이상 잡는 편이 좋습니다.',
    purposes: ['대나무 숲', '강변 산책', '커피', '반나절 코스'],
    sights: ['아라시야마 대나무 숲', '도게쓰교', '오타기 절', '덴류지 정원'],
    foods: ['강변 커피', '유바·두부 요리', '말차 디저트'],
    shopping: ['아라시야마 기념품', '차·화과자 상점'],
    nearby: ['kyoto-kawaramachi-nishiki', 'kyoto-gion-higashiyama'],
    spotKeys: ['kyoto:arabica', 'kyoto:arashiyama', 'kyoto:otagi'],
    sources: [KYOTO], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-fushimi-inari', city: 'kyoto', ko: '후시미 이나리', ja: '伏見稲荷',
    stations: ['JR 이나리역', '게이한 후시미이나리역', '교토시영 지하철 구이나바시역'],
    intro: '붉은 도리이가 산을 따라 이어지는 후시미 이나리 대사가 있는 지역입니다. 정상까지 오르면 왕복 2~3시간이 걸리므로, 짧게 보려면 오전 이른 시간에 입구 구간만 걷습니다.',
    purposes: ['신사·도리이', '이른 아침', '등산', '사진'],
    sights: ['센본도리이', '오쿠샤', '이나리산 전망'],
    foods: ['이나리즈시', '역 주변 간식'],
    shopping: ['참배길 기념품', '후시미 사케 상점'],
    nearby: ['kyoto-station', 'kyoto-kawaramachi-nishiki'],
    spotKeys: ['kyoto:inari'],
    sources: [KYOTO, KYOTO_FUSHIMI], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-uji', city: 'kyoto', ko: '우지', ja: '宇治',
    stations: ['JR 우지역', '게이한 우지역', '긴테쓰 오쿠보역'],
    intro: '우지강과 뵤도인, 우지가미 신사를 끼고 차 상점이 이어지는 교토 남쪽의 차 산지입니다. 시내에서 열차로 이동하며, 말차·녹차를 직접 사거나 시음하는 목적에 맞습니다.',
    purposes: ['말차·녹차', '세계유산', '강변 산책', '반나절 외곽'],
    sights: ['뵤도인', '우지가미 신사', '우지바시', '우지강 산책로'],
    foods: ['말차 디저트', '녹차 소바·우동', '차 카페'],
    shopping: ['우지 차 상점', '도자기·차 도구'],
    nearby: ['kyoto-fushimi-inari', 'kyoto-station'],
    // 카탈로그에 우지 현지 장소가 아직 없다. 교토 시내 말차 장소로 대신하지 않는다.
    spotKeys: [],
    sources: [KYOTO, KYOTO_FOOD], checkedAt: AREA_CHECKED_AT,
  },

  // ── 나라 ──
  {
    id: 'nara-park', city: 'nara', ko: '나라공원', ja: '奈良公園',
    stations: ['긴테쓰 나라역', 'JR 나라역', '나라 교통 버스 나라공원 정류장'],
    intro: '사슴이 다니는 넓은 공원 안에 도다이지·가스가타이샤·고후쿠지가 모여 있습니다. 역에서 걸어 들어가 하루 동안 사찰과 공원을 함께 보는 동선이 자연스럽습니다.',
    purposes: ['사슴', '사찰', '가족 여행', '하루 산책'],
    sights: ['나라공원 사슴', '이수이엔 정원', '고후쿠지', '도다이지', '가스가타이샤'],
    foods: ['가마메시', '감잎 초밥', '쑥떡'],
    shopping: ['공원 입구 기념품', '나라마치 상점'],
    nearby: ['nara-todaiji', 'nara-naramachi', 'nara-kasugataisha'],
    spotKeys: ['nara:park', 'nara:isuien', 'nara:shizuka'],
    sources: [NARA, NARA_CITY], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'nara-todaiji', city: 'nara', ko: '도다이지', ja: '東大寺',
    stations: ['긴테쓰 나라역 도보·버스', 'JR 나라역 도보·버스'],
    intro: '대불전의 큰 불상으로 알려진 사찰입니다. 나라공원 안쪽에 있어 공원 산책과 이어서 보기 좋고, 이른 아침에는 단체 관광객이 적습니다.',
    purposes: ['대불', '역사·사찰', '이른 아침', '공원과 함께'],
    sights: ['대불전', '남대문', '가스가야마 원시림 산책로'],
    foods: ['공원 주변 가마메시', '쑥떡'],
    shopping: ['참배길 기념품', '사슴 관련 공예품'],
    nearby: ['nara-park', 'nara-kasugataisha'],
    spotKeys: ['nara:todaiji'],
    sources: [NARA, NARA_CITY], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'nara-naramachi', city: 'nara', ko: '나라마치', ja: 'ならまち',
    stations: ['긴테쓰 나라역 도보 10분', 'JR 나라역 도보 15분'],
    intro: '옛 상가 건물이 남은 골목에 카페·기념품점·사케 상점이 이어지는 지역입니다. 공원과 달리 실내에서 쉬기 좋아 오후에 들르기 알맞습니다.',
    purposes: ['골목 산책', '카페', '기념품·사케', '비 오는 날'],
    sights: ['간고지', '나라마치 골목', '모치이도노 상점가'],
    foods: ['감잎 초밥', '쑥떡', '가마메시', '나라 사케'],
    shopping: ['모치이도노 상점가', '하루시카 사케', '기념품·공방'],
    nearby: ['nara-park', 'nara-kintetsu-station'],
    spotKeys: ['nara:awa', 'nara:hiraso', 'nara:harushika', 'nara:gangoji', 'nara:mochiidono', 'nara:kashiya', 'nara:nakatanidou'],
    sources: [NARA, NARA_TASTE], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'nara-kasugataisha', city: 'nara', ko: '가스가타이샤', ja: '春日大社',
    stations: ['긴테쓰 나라역 도보·버스', 'JR 나라역 버스'],
    intro: '등나무와 등롱이 이어지는 숲길 안의 신사입니다. 도다이지에서 가스가야마 원시림을 지나 걸어오는 길이 조용하고, 저녁에는 참배길이 일찍 어두워집니다.',
    purposes: ['신사', '숲길 산책', '등롱', '조용한 오후'],
    sights: ['가스가타이샤 본전', '만등롱 회랑', '가스가야마 원시림'],
    foods: ['공원 주변 간식', '나라마치 카페'],
    shopping: ['참배길 기념품', '사슴 공예품'],
    nearby: ['nara-todaiji', 'nara-park'],
    spotKeys: ['nara:kasuga'],
    sources: [NARA, NARA_CITY], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'nara-kintetsu-station', city: 'nara', ko: '긴테쓰나라역 주변', ja: '近鉄奈良駅周辺',
    stations: ['긴테쓰 나라역', 'JR 나라역', '나라 교통 버스 터미널'],
    intro: '오사카 난바에서 긴테쓰로 바로 닿는 나라의 관문입니다. 역 지하와 주변에 식당·상점이 있고, 공원과 나라마치가 모두 도보권이라 도착 직후 짐을 맡기고 걷기 좋습니다.',
    purposes: ['도착·출발', '짐 보관', '점심', '당일치기 거점'],
    sights: ['나라역 앞 광장', '히가시무키 상점가', '나라마치 입구'],
    foods: ['역 주변 점심', '카페', '쑥떡'],
    shopping: ['히가시무키 상점가', '모치이도노 상점가'],
    nearby: ['nara-naramachi', 'nara-park'],
    spotKeys: ['nara:mochiidono', 'nara:aoyama-malatang'],
    sources: [NARA], checkedAt: AREA_CHECKED_AT,
  },
]

export const THEME_COURSES: ThemeCourse[] = [
  {
    id: 'osaka-classic', city: 'osaka', title: '오사카 대표 관광 코스', kicker: '성 → 시장 → 도톤보리',
    intro: '오전에 오사카성과 공원을 걷고, 구로몬 시장에서 점심을 고른 뒤 도톤보리와 신세카이로 이어지는 기본 동선입니다.',
    span: '하루 · 도보·지하철 혼합(추정)',
    areaIds: ['osaka-castle', 'osaka-namba-dotonbori', 'osaka-ttennoji-shinsekai'],
    stops: [
      { key: 'osaka:castle', note: '천수각과 공원 산책' },
      { key: 'osaka:kuromon', note: '시장에서 점심·간식' },
      { key: 'osaka:dotonbori', note: '운하와 간판 구경' },
      { key: 'osaka:shinsekai', note: '쓰텐카쿠 아래 골목' },
      { key: 'osaka:harukas', note: '해 질 무렵 전망대' },
    ],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-namba-shopping', city: 'osaka', title: '난바·신사이바시 쇼핑 코스', kicker: '시장 → 아케이드 → 전자·서브컬처',
    intro: '구로몬 시장에서 시작해 신사이바시스지와 덴덴타운을 걷는 쇼핑 동선입니다. 중간에 551과 리쿠로에서 간식을 사 먹기 좋습니다.',
    span: '반나절~하루 · 도보 중심(추정)',
    areaIds: ['osaka-namba-dotonbori', 'osaka-shinsaibashi-americamura'],
    stops: [
      { key: 'osaka:kuromon', note: '식료품·간식 구경' },
      { key: 'osaka:shinsaibashi', note: '아케이드 쇼핑' },
      { key: 'osaka:551', note: '부타만 포장' },
      { key: 'osaka:denden', note: '전자·피규어 가게' },
      { key: 'osaka:rikuro', note: '치즈케이크 간식' },
    ],
    sources: [OSAKA_SHINSAIBASHI], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-umeda-shopping-cafe', city: 'osaka', title: '우메다 쇼핑 및 카페 코스', kicker: '백화점 → 공원 → 전망대',
    intro: '우메다역 주변 백화점과 상업시설을 보고, 우메키타 공원과 찻집에서 쉬었다가 스카이 빌딩 야경으로 마무리하는 코스입니다.',
    span: '반나절 · 도보 중심(추정)',
    areaIds: ['osaka-umeda', 'osaka-kitahama-nakanoshima'],
    stops: [
      { key: 'osaka:rikuro-umeda', note: '치즈케이크와 휴식' },
      { key: 'osaka:aoi-napoli-ombra', note: '공원 안 점심' },
      { key: 'osaka:taiyo-no-tou', note: '나카자키초 찻집' },
      { key: 'osaka:nonji-tenma', note: '텐진바시스지 저녁' },
      { key: 'osaka:sky', note: '해 질 무렵 전망대' },
    ],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'osaka-food', city: 'osaka', title: '오사카 먹거리 탐방', kicker: '시장 → 철판 → 꼬치',
    intro: '구로몬 시장에서 시작해 타코야키·오코노미야키·쿠시카츠를 순서대로 맛보는 코스입니다. 한 곳에서 많이 먹기보다 소량씩 나눠 먹는 것을 전제로 합니다.',
    span: '반나절 · 도보·지하철 혼합(추정)',
    areaIds: ['osaka-namba-dotonbori', 'osaka-ttennoji-shinsekai'],
    stops: [
      { key: 'osaka:kuromon', note: '시장 간식' },
      { key: 'osaka:551', note: '부타만 한 개' },
      { key: 'osaka:kukuru', note: '타코야키' },
      { key: 'osaka:mizuno', note: '오코노미야키' },
      { key: 'osaka:daruma', note: '신세카이 쿠시카츠' },
    ],
    sources: [OSAKA], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-traditional', city: 'kyoto', title: '교토 전통 거리 탐방', kicker: '기요미즈데라 → 산넨자카 → 기온',
    intro: '기요미즈데라에서 산넨자카 돌계단을 내려와 기온 골목과 니시키 시장을 지나는 교토 대표 산책 코스입니다. 사찰 입장 시간과 시장 영업 시간을 먼저 확인하세요.',
    span: '하루 · 도보·버스 혼합(추정)',
    areaIds: ['kyoto-gion-higashiyama', 'kyoto-kawaramachi-nishiki'],
    stops: [
      { key: 'kyoto:kiyomizu', note: '이른 아침 사찰' },
      { key: 'kyoto:sannenzaka', note: '돌계단 골목' },
      { key: 'kyoto:gion', note: '기온 골목 산책' },
      { key: 'kyoto:nishiki', note: '시장 먹거리' },
      { key: 'kyoto:heian', note: '정원과 신궁' },
    ],
    sources: [KYOTO], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'kyoto-matcha', city: 'kyoto', title: '교토 말차·디저트 코스', kicker: '말차 → 화과자 → 찻집 푸딩',
    intro: '가와라마치와 기온의 차 전문점·찻집을 이어 걷는 디저트 코스입니다. 말차의 진한 정도와 디저트 단맛은 가게에서 직접 고르세요.',
    span: '반나절 · 도보 중심(추정)',
    areaIds: ['kyoto-kawaramachi-nishiki', 'kyoto-gion-higashiyama'],
    stops: [
      { key: 'kyoto:tsujiri', note: '말차 디저트' },
      { key: 'kyoto:ippodo', note: '차 시음·구매' },
      { key: 'kyoto:francois', note: '푸딩과 커피' },
      { key: 'kyoto:nishiki', note: '교가시·간식' },
    ],
    sources: [KYOTO_FOOD], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'nara-daytrip', city: 'nara', title: '나라 당일치기 코스', kicker: '고후쿠지 → 공원 → 대불 → 신사',
    intro: '긴테쓰 나라역에서 걸어 고후쿠지와 나라공원, 도다이지, 가스가타이샤를 보고 나라마치 쑥떡으로 마무리하는 당일치기 동선입니다.',
    span: '하루 · 도보 중심(추정)',
    areaIds: ['nara-kintetsu-station', 'nara-park', 'nara-todaiji', 'nara-kasugataisha', 'nara-naramachi'],
    stops: [
      { key: 'nara:kofukuji', note: '오전 사찰' },
      { key: 'nara:park', note: '사슴과 공원 산책' },
      { key: 'nara:todaiji', note: '대불전' },
      { key: 'nara:kasuga', note: '숲길과 등롱' },
      { key: 'nara:nakatanidou', note: '쑥떡 간식' },
    ],
    sources: [NARA, NARA_CITY], checkedAt: AREA_CHECKED_AT,
  },
  {
    id: 'japan-vintage-shopping', city: 'osaka', title: '일본 빈티지 쇼핑 코스', kicker: '아메리카무라 → 덴덴타운 → 덴노지',
    intro: '아메리카무라와 신사이바시의 빈티지·셀렉트숍, 덴덴타운의 서브컬처 가게, 덴노지 주변을 잇는 오사카 빈티지 동선입니다. 상품 상태·재고는 매장에서 직접 확인해야 합니다.',
    span: '반나절~하루 · 도보·지하철 혼합(추정)',
    areaIds: ['osaka-shinsaibashi-americamura', 'osaka-ttennoji-shinsekai'],
    stops: [
      { key: 'osaka:shinsaibashi', note: '신사이바시 상점가' },
      { key: 'osaka:denden', note: '전자·피규어·빈티지' },
      { key: 'osaka:harukas', note: '덴노지 상업시설·전망대' },
    ],
    sources: [OSAKA_AMERICA, OSAKA_SHINSAIBASHI], checkedAt: AREA_CHECKED_AT,
  },
]

export const areaGuideOf = (id: string) => AREA_GUIDES.find(area => area.id === id)
export const areaGuidesOfCity = (city: string) => AREA_GUIDES.filter(area => area.city === city)
export const themeCourseOf = (id: string) => THEME_COURSES.find(course => course.id === id)
export const themeCoursesOfCity = (city: string) => THEME_COURSES.filter(course => course.city === city)

/** 지역의 기존 카탈로그 장소를 key 순서대로, 중복 없이 돌려준다. */
export function areaPlaces(area: AreaGuide): Spot[] {
  const seen = new Set<string>()
  return area.spotKeys.flatMap(key => {
    const spot = spotOf(key)
    if (!spot || seen.has(spot.key)) return []
    seen.add(spot.key)
    return [spot]
  })
}

/** 코스 정류장을 실제 Spot 과 연결한다. 없는 key 는 조용히 건너뛰고 테스트가 잡는다. */
export function courseStops(course: ThemeCourse): { spot: Spot; note: string }[] {
  return course.stops.flatMap(stop => {
    const spot = spotOf(stop.key)
    return spot ? [{ spot, note: stop.note }] : []
  })
}

/** 아직 일정에 없는 정류장 key 만 고른다. 사용자가 명시적으로 추가 버튼을 눌렀을 때 쓴다. */
export function selectableStops(course: ThemeCourse, planned: ReadonlySet<string>): string[] {
  return course.stops.map(stop => stop.key).filter(key => spotOf(key) && !planned.has(key))
}
