/**
 * @file jpSafety.ts — 일본 여행 긴급·안전 정보 (정적 데이터)
 *
 * 역할: 경찰·소방·영사 연락처, 총영사관 안내, 여권 분실 대응, 지진·재난 대응, 외국인 의료기관,
 *       관광객 지원 서비스, 공식 링크를 한곳에 모은다. 여행 도구 화면이 이 값을 렌더만 한다.
 * 의존성: `curation.ts` 의 JP_EMERGENCY(전화번호 단일 소스). API·geolocation·AI 번역 없음.
 * 원칙: 공식 페이지에서 확인한 값만 쓰고 확인일(checkedAt)을 표시한다. 운영시간·수수료·제도는 바뀔 수
 *       있으므로 '방문 전 공식 링크에서 다시 확인'을 함께 둔다. 모든 값이 번들에 있어 네트워크 없이 읽힌다.
 * Java 대응: 화면에 뿌리는 설정 데이터(DTO 목록). 렌더링은 JpSafetyGuide.tsx 가 맡는다.
 * 학습 문법: readonly 데이터, map 파생, 옵셔널 필드, 문자열 정규화.
 */

import { JP_EMERGENCY } from './curation.ts'

/** 공식 페이지에서 확인한 날. 값이 바뀌면 이 날짜와 링크를 함께 갱신한다. */
export const JP_SAFETY_CHECKED_AT = '2026-12-01'

export type SafetyStep = { title: string; detail: string }
export type SafetyLink = { label: string; url: string; note?: string }

/** 긴급 전화. 번호·설명은 JP_EMERGENCY 한 곳에서만 고치고, 여기서 tel 링크만 만든다. */
export const JP_SAFETY_PHONES = JP_EMERGENCY.items.map(item => ({
  ...item,
  tel: 'tel:' + item.value.replace(/[^+\d]/g, ''),
}))

/** 주오사카 대한민국 총영사관. 관할·운영시간·연락 방법은 공식 페이지에서 확인했다. */
export const JP_CONSULATE = {
  name: '주오사카 대한민국 총영사관',
  jurisdiction: '간사이 2부 3현 — 오사카부·교토부·시가현·나라현·와카야마현',
  address: '〒542-0086 大阪府大阪市中央区西心斎橋2丁目3-4',
  addressKo: '오사카부 오사카시 주오구 니시신사이바시 2초메 3-4',
  access: 'Osaka Metro 미도스지·센니치마에선 난바역 25번 출구 도보 10분 · 신사이바시역 7번 출구 도보 12분',
  hours: [
    '가족관계·여권·재외국민: 평일 09:00~16:00',
    '공증·영사확인: 평일 09:00~11:00, 13:00~15:00',
    '비자: 신청 평일 09:00~11:30 · 교부 평일 14:00~16:00',
  ],
  emails: [
    { label: '대표', value: 'osaka@mofa.go.kr' },
    { label: '여권·병역·공증', value: 'osakapassport@korea.kr' },
    { label: '가족관계등록·재외국민', value: 'osakakazoku@korea.kr' },
  ],
  note: '대표전화는 평일 09:00~17:30, 민원 업무는 09:00~16:00이에요. 휴관일·순회영사 일정은 공식 페이지에서 확인하세요.',
  source: { label: '주오사카 대한민국 총영사관 연락처·오시는 길', url: 'https://osaka.mofa.go.kr/jp-osaka-ko/wpge/m_792/contents.do' },
}

/** 여권 분실 대응. 접수 시간·서류·수수료는 총영사관 여권 업무 페이지에서 확인했다. */
export const JP_PASSPORT_LOSS: {
  steps: SafetyStep[]
  links: SafetyLink[]
  note: string
} = {
  steps: [
    { title: '1. 경찰에 분실 신고', detail: '가까운 경찰서·파출소에서 분실 신고를 하고 접수증(紛失届)을 받아 두세요. 입국 심사나 호텔에서 요구할 수 있어요.' },
    { title: '2. 총영사관에 긴급여권 신청', detail: '본인이 직접 신청해야 해요. 접수는 평일 09:00~16:00, 업무일 기준 1~2일 걸려요. 분실 신고한 여권은 다시 찾아도 쓸 수 없어요.' },
    { title: '3. 서류 준비', detail: '여권발급신청서·여권분실신고서·긴급여권발급신청사유서·경찰 접수증·신분증(전부 잃었으면 사본)·칼라사진 1매·수수료·귀국편 항공권 사본.' },
    { title: '4. 수수료·사진', detail: '긴급여권 6,240엔 · 사진 촬영 500엔(관내 촬영 가능). 수수료는 엔화 현금으로 준비하세요.' },
    { title: '5. 귀국', detail: '긴급여권(여행증명서)은 귀국용이라 다음 여행에 쓸 수 없어요. 귀국한 뒤 여권을 재발급받으세요.' },
  ],
  links: [
    { label: '주오사카 총영사관 여권 업무', url: 'https://osaka.mofa.go.kr/jp-osaka-ko/wpge/m_829/contents.do', note: '긴급여권·여행증명서 서류·수수료' },
    { label: '일본 해외여행 안전 길잡이 (총영사관)', url: 'https://www.mofa.go.kr/jp-osaka-ko/brd/m_26891/view.do?seq=1945328', note: '여권 분실·체포·범죄 피해·병원 안내' },
  ],
  note: '분실 신고 전에 여권을 충분히 찾아보세요. 분실 신고는 취소되지 않고, 분실 횟수에 따라 새 여권의 유효기간이 제한될 수 있어요.',
}

/** 지진·재난 대응. 대피 정보는 JNTO Safety tips·기상청·방재청 공식 안내를 따른다. */
export const JP_DISASTER = {
  steps: [
    { title: '흔들릴 때', detail: '책상 아래로 들어가 머리를 보호하고, 문을 열어 탈출로를 확보하세요. 창문·유리·떨어지는 물건에서 떨어지세요.' },
    { title: '흔들림이 멈춘 뒤', detail: '가스·전기를 끄고 엘리베이터 대신 계단으로 밖에 나가세요. 건물·담장·간판이 기울었으면 들어가지 마세요.' },
    { title: '바닷가라면', detail: '지진을 느끼면 바로 높은 곳으로 이동하세요. 지진해일(쓰나미)은 몇 분 만에 올 수 있어요.' },
    { title: '정보 확인', detail: '기상청 다국어 재해 정보와 Safety tips 앱 알림으로 경보·대피 정보를 확인하세요. 소문보다 공식 발표를 따르세요.' },
    { title: '대피', detail: '시·정의 피난 정보가 있으면 가까운 피난소로 이동하세요. 이동이 어려우면 119에 도움을 요청하세요.' },
  ] as SafetyStep[],
  links: [
    { label: 'JNTO Safety tips (한국어)', url: 'https://www.jnto.go.jp/safety-tips/kor/index.html', note: '기상경보·지진·지진해일·피난 정보' },
    { label: '기상청 다국어 재해 정보', url: 'https://data.jma.go.jp/multi/index.html?lang=kr', note: '기상경보·지진·지진해일' },
    { label: '일본 방재청 (구 내각부 방재정보)', url: 'https://www.bousai.go.jp/', note: '2026-11-02 방재청 발족' },
    { label: '국토교통성 방재 포털 (한국어)', url: 'https://www.mlit.go.jp/river/bousai/bousai-portal/ko/index.html', note: '태풍·호우·홍수·교통 상황' },
  ] as SafetyLink[],
  note: '재난 정보는 상황에 따라 자주 바뀌어요. 앱 알림과 공식 페이지의 최신 발표를 먼저 확인하세요.',
}

/** 외국인 의료기관. 119 한국어 통역은 24시간 무료이며, 병원별 통역 가능 언어는 전화로 확인한다. */
export const JP_MEDICAL = {
  steps: [
    { title: '긴급', detail: '의식·호흡이 이상하거나 큰 부상이면 119에 신고하세요. 한국어 통역 연결이 가능해요(24시간·무료).' },
    { title: '외국어 진료 기관 찾기', detail: 'JNTO 의료기관 검색에서 지역·언어·진료과를 골라 찾으세요. 진료 시간·통역 가능 언어는 기관마다 달라 전화로 확인하세요.' },
    { title: '오사카', detail: '오사카부 의료기관 정보시스템에서 진료과·언어로 찾을 수 있어요. 한국어 가능 병원 목록은 총영사관 공지를 확인하세요.' },
    { title: '비용', detail: '여행자 보험이 없으면 진료비가 비쌀 수 있어요. 보험사 연락처와 여권을 함께 챙기세요.' },
  ] as SafetyStep[],
  links: [
    { label: 'JNTO 의료기관 검색', url: 'https://www.jnto.go.jp/emergency/', note: '지역·언어·진료과 검색' },
    { label: '오사카부 의료기관 정보시스템', url: 'https://mfis.pref.osaka.jp/apqq/qq/men/pwtpmenult01.aspx', note: '오사카 진료과·언어 검색' },
    { label: '오사카부 다국어 의료 안내', url: 'https://mfis.pref.osaka.jp/omfo/', note: '다국어 안내' },
    { label: '재외국민 응급의료상담(119)', url: 'https://www.119.go.kr/Center119/Foreign.do', note: '24시간 응급의학 전문의 상담' },
  ] as SafetyLink[],
  note: '한국어 가능 병원은 방문 전에 전화로 확인하세요. 119 구급차 요청은 통역사가 받을 때까지 끊지 마세요.',
}

/** 관광객 지원 서비스. 전화번호·운영시간은 공식 페이지에서 확인했다. */
export const JP_TOURIST_SUPPORT: {
  name: string
  detail: string
  note?: string
  tel?: string
  source: SafetyLink
}[] = [
  {
    name: 'JNTO Japan Visitor Hotline',
    detail: '050-3816-2787 · 해외 발신 +81-50-3816-2787 · 24시간·365일',
    note: '영어·중국어·한국어 · 질병·재난 등 긴급 지원과 일반 관광 안내',
    tel: 'tel:+815038162787',
    source: { label: 'JNTO Japan Visitor Hotline', url: 'https://www.japan.travel/en/plan/hotline' },
  },
  {
    name: '간사이 국제공항 관광안내센터 (KIX)',
    detail: '제1터미널 1층 국제선 도착 로비 · 09:00~19:00 · 072-456-6160',
    note: '영어·중국어·한국어(한국어 스태프 근무 시간에 한함)',
    tel: 'tel:0724566160',
    source: { label: '오사카 관광국 KIX 관광안내센터', url: 'https://osaka-info.jp/spot/tourist-information-kix' },
  },
  {
    name: '오사카 관광국 콜센터',
    detail: '06-6131-4550 · 연중무휴 09:00~17:30',
    note: '오사카 관광 정보 안내',
    tel: 'tel:0661314550',
    source: { label: '오사카 관광국 Osaka Call Center', url: 'https://ofw-oer.com/call/' },
  },
]

/** 공식 재난·안전 정보 링크. 확인일 기준으로 열리는 페이지만 둔다. */
export const JP_SAFETY_LINKS: SafetyLink[] = [
  { label: 'JNTO Safety tips (한국어)', url: 'https://www.jnto.go.jp/safety-tips/kor/index.html', note: '기상경보·지진·지진해일·피난 정보' },
  { label: '기상청 다국어 재해 정보', url: 'https://data.jma.go.jp/multi/index.html?lang=kr', note: '기상경보·지진·지진해일' },
  { label: '일본 방재청 (구 내각부 방재정보)', url: 'https://www.bousai.go.jp/', note: '2026-11-02 방재청 발족' },
  { label: '국토교통성 방재 포털 (한국어)', url: 'https://www.mlit.go.jp/river/bousai/bousai-portal/ko/index.html', note: '태풍·호우·홍수·교통 상황' },
  { label: '주오사카 대한민국 총영사관', url: 'https://overseas.mofa.go.kr/jp-osaka-ko/index.do' },
  { label: '외교부 해외안전여행', url: 'https://www.0404.go.kr/', note: '여행 경보·영사콜센터' },
]

/** 확인에 쓴 공식 페이지. 확인일과 함께 화면 하단에 표시한다. */
export const JP_SAFETY_SOURCES: SafetyLink[] = [
  { label: '주오사카 대한민국 총영사관', url: 'https://osaka.mofa.go.kr/jp-osaka-ko/wpge/m_792/contents.do' },
  { label: '주오사카 총영사관 관할지역', url: 'https://www.mofa.go.kr/jp-osaka-ko/wpge/m_20881/contents.do' },
  { label: '주오사카 총영사관 업무 시간·휴관일', url: 'https://osaka.mofa.go.kr/jp-osaka-ko/brd/m_20878/view.do?seq=1344920' },
  { label: 'JNTO Japan Visitor Hotline', url: 'https://www.japan.travel/en/plan/hotline' },
  { label: 'JNTO Safety tips (한국어)', url: 'https://www.jnto.go.jp/safety-tips/kor/index.html' },
  { label: '오사카 관광국 KIX 관광안내센터', url: 'https://osaka-info.jp/spot/tourist-information-kix' },
]
