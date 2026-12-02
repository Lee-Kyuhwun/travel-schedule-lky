/**
 * @file broadcastGuide.ts — 방송·유튜브에서 실제 방문한 오사카·교토·나라 맛집
 *
 * 데이터 원칙:
 *  - 방송사·채널의 공식 회차 페이지나 원본 영상에서 상호·방문(또는 시식)이 확인된 곳만 넣는다.
 *  - 블로그·커뮤니티에 이름만 언급된 곳, 폐업·이전이 확인된 곳은 넣지 않는다.
 *  - 광고·협찬 표기가 확인되지 않으면 'unknown'으로 남기고, 단순 추천과 실제 방문을 구분한다.
 *  - 좌표는 일본 국토지리원(GSI) 주소 검색으로 확인한 지번/블록 좌표다. 정확도는 카드에 표시한다.
 *  - 로고·방송 화면·출연자 사진은 사용하지 않는다. 원본은 링크로만 연결한다.
 *
 * 이 파일은 정적 편집 데이터다. API·DB 호출이 없어 Google 한도가 막혀도 읽을 수 있고,
 * 기존 Spot 카드·상세·저장·일정·지도 경로를 그대로 재사용한다.
 */

import type { BroadcastInfo, Kind, Spot } from './curation.ts'

export type BroadcastProgram = {
  id: string
  label: string
  full: string
  publisher: string
  channel: 'tv' | 'youtube'
  note: string
}

export const BROADCAST_CHECKED_AT = '2026-12-01'

export const BROADCAST_PROGRAMS: readonly BroadcastProgram[] = [
  {
    id: 'ossampo', label: '오사카 오쌍뽀', full: 'TV Osaka 《大阪おっさんぽ》', publisher: 'TV Osaka', channel: 'tv',
    note: 'TV Osaka 공식 회차 페이지에서 가게·주소·방문 장면을 확인했어요.',
  },
  {
    id: 'otonatabi', label: '오토나타비', full: 'TV Osaka 《おとな旅あるき旅》', publisher: 'TV Osaka', channel: 'tv',
    note: 'TV Osaka 공식 회차 페이지의 가게 지도와 소개를 확인했어요.',
  },
  {
    id: 'kodoku', label: '고독한 미식가', full: 'TV Tokyo 《孤独のグルメ》', publisher: 'TV Tokyo', channel: 'tv',
    note: 'TV Tokyo 공식 회차 페이지에서 실제 방문 가게와 주문 메뉴를 확인했어요.',
  },
  {
    id: 'osakasa', label: '오사카에 사는 사람들', full: 'YouTube 《오사카에사는사람들TV》', publisher: 'osaka544 TV', channel: 'youtube',
    note: '채널 원본 영상의 제목·설명·챕터에서 가게와 방문 장면을 확인했어요.',
  },
  {
    id: 'sung', label: '성시경의 먹을텐데', full: 'YouTube 《성시경의 먹을텐데》', publisher: '성시경 SUNG SI KYUNG', channel: 'youtube',
    note: '원본 영상에서 마츠다 부장과 함께 먹는 장면을 확인했어요.',
  },
  {
    id: 'baek', label: '출장 중 배고파', full: 'YouTube 《출장 중 배고파》', publisher: '백종원', channel: 'youtube',
    note: '2026년 공개된 백종원 채널의 일본 출장 콘텐츠예요. 스트리트 푸드 파이터와는 다른 시리즈예요.',
  },
]

type Raw = {
  id: string
  city: 'osaka' | 'kyoto' | 'nara'
  kind: Kind
  ko: string
  ja: string
  area: string
  tag: string
  intro: string
  address: string
  lat: number
  lng: number
  coord: 'exact' | 'block' | 'secondary'
  program: string
  episode: string
  airedAt: string
  url: string
  timestamp?: string
  visit: 'meal' | 'visit'
  status: string
  officialUrl?: string
  price?: string
}

const ok = '방송사 페이지에 폐업·이전 안내 없음 (2026-12-01 확인)'

const RAW: Raw[] = [
  {
    id: 'osaka:broadcast-yamachan', city: 'osaka', kind: 'food', ko: '아베노 타코야키 야마짱 본점', ja: 'あべのたこやきやまちゃん 本店',
    area: '아베노', tag: '타코야키', address: '大阪府大阪市阿倍野区阿倍野筋1-2-34', lat: 34.645374, lng: 135.514191, coord: 'exact',
    intro: '덴노지 상점가의 타코야키 가게. 2025년 2월 1일 방송에서 방문해 타코야키를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#13 · 덴노지', airedAt: '2025-02-01', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2161190_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-hachimalu', city: 'osaka', kind: 'food', ko: '오뎅노 하치마루', ja: 'おでんのハチマル',
    area: '니혼바시', tag: '오뎅', address: '大阪府大阪市中央区日本橋1-23-33', lat: 34.665421, lng: 135.507843, coord: 'exact',
    intro: '난바의 오뎅 전문점. 2025년 5월 10일 방송에서 오뎅을 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#24 · 난바', airedAt: '2025-05-10', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2166510_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-peron', city: 'osaka', kind: 'food', ko: '페페론치노 전문점 페론 모리노미야점', ja: 'ペペロンチーノ専門店 ぺろん 森ノ宮店',
    area: '모리노미야', tag: '페페론치노', address: '大阪府大阪市東成区中道1-2-38', lat: 34.680584, lng: 135.534378, coord: 'exact',
    intro: '모리노미야의 페페론치노 전문점. 2025년 11월 15일 방송에서 페페론치노를 먹는 장면이 확인됐다.',
    program: 'ossampo', episode: '2025-11-15 방송 · 모리노미야', airedAt: '2025-11-15', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2180646_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-bolelo', city: 'osaka', kind: 'food', ko: '볼레로', ja: 'Bolelo',
    area: '톤다바야시', tag: '오믈라이스', address: '大阪府富田林市富田林町22-28', lat: 34.500698, lng: 135.603363, coord: 'exact',
    intro: '톤다바야시의 오믈라이스 가게. 2026년 3월 28일 방송에서 오믈라이스를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '2026-03-28 방송 · 톤다바야시', airedAt: '2026-03-28', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2188222_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-sabi', city: 'osaka', kind: 'food', ko: '사비 와비사비', ja: 'SABI 和備佐備',
    area: '톤다바야시', tag: '가마솥 밥·흑모와규', address: '大阪府富田林市佐備250', lat: 34.479549, lng: 135.60527, coord: 'exact',
    intro: '톤다바야시의 화덕 요리집. 2026년 3월 28일 방송에서 가마솥 밥과 흑모와규 스테이크를 다뤘다.',
    program: 'ossampo', episode: '2026-03-28 방송 · 톤다바야시', airedAt: '2026-03-28', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2188222_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-takumi', city: 'osaka', kind: 'food', ko: '스낵 야키니쿠 타쿠미', ja: 'スナック焼肉 匠',
    area: '니시나카지마', tag: '야키니쿠', address: '大阪府大阪市淀川区西中島4-9-33', lat: 34.725983, lng: 135.496017, coord: 'exact',
    intro: '니시나카지마의 스낵형 야키니쿠 가게. 2025년 4월 19일 방송에서 야키니쿠를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '2025-04-19 방송 · 니시나카지마', airedAt: '2025-04-19', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2165322_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-sushimasu', city: 'osaka', kind: 'food', ko: '스시마스 다마데혼도리점', ja: '鮨桝 玉出本通店',
    area: '다마데', tag: '야키사바 스시', address: '大阪府大阪市西成区玉出中1-13-10', lat: 34.626369, lng: 135.492142, coord: 'exact',
    intro: '다마데혼도리 상점가의 스시집. 2025년 11월 8일 방송에서 야키사바 스시를 시식하는 장면이 확인된다.',
    program: 'ossampo', episode: '2025-11-08 방송 · 다마데', airedAt: '2025-11-08', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2180261_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-azuma', city: 'osaka', kind: 'food', ko: '아즈마', ja: '吾妻',
    area: '이케다', tag: '사사메 우동', address: '大阪府池田市西本町6-17', lat: 34.826332, lng: 135.423935, coord: 'exact',
    intro: '이케다의 우동 노포. 2026년 7월 4일 방송에서 사사메 우동을 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '2026-07-04 방송 · 이케다', airedAt: '2026-07-04', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2193768_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-imazato', city: 'osaka', kind: 'food', ko: '크래프트 비어 카페 이마자토', ja: 'Craft Beer Cafe Imazato',
    area: '이마자토', tag: '크래프트 맥주·피자', address: '大阪府大阪市東成区大今里1-31-23', lat: 34.670876, lng: 135.546799, coord: 'exact',
    intro: '이마자토의 크래프트 맥주·피자 가게. 2026년 2월 14일 방송에서 맥주와 피자를 즐기는 장면이 확인된다.',
    program: 'ossampo', episode: '2026-02-14 방송 · 이마자토', airedAt: '2026-02-14', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2186164_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-hasegawa', city: 'osaka', kind: 'food', ko: '야키소바 하세가와', ja: '焼そば 長谷川',
    area: '나카모토', tag: '야키소바', address: '大阪府大阪市東成区中本5-26-6', lat: 34.676796, lng: 135.543884, coord: 'exact',
    intro: '나카모토의 야키소바 가게. 2026년 2월 14일 방송에서 방문해 야키소바를 다룬 장면이 확인된다.',
    program: 'ossampo', episode: '2026-02-14 방송 · 이마자토', airedAt: '2026-02-14', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2186164_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-kihachisu', city: 'osaka', kind: 'dessert', ko: '기하치스 소혼포 본점', ja: '喜八洲総本舗 本店',
    area: '쥬소', tag: '미타라시 당고', address: '大阪府大阪市淀川区十三本町1-4-2', lat: 34.719776, lng: 135.481827, coord: 'exact',
    intro: '쥬소의 미타라시 당고 노포. 방송 페이지에 당고 상품 정보와 먹는 장면이 함께 적혀 있다.',
    program: 'ossampo', episode: '#1 · 쥬소', airedAt: '2024-10-05', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2153974_15452.html', visit: 'meal', status: ok,
    price: '미타라시 당고 1개 ¥120 (2024-10-05 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'osaka:broadcast-sole', city: 'osaka', kind: 'dessert', ko: '솔레 드 코농', ja: 'SOLE de conon',
    area: '쥬소', tag: '케이크·디저트', address: '大阪府大阪市淀川区十三本町1-2-9', lat: 34.720303, lng: 135.481842, coord: 'exact',
    intro: '쥬소의 케이크·디저트 숍. 2024년 10월 5일 방송에서 케이크를 골라 매장에서 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#1 · 쥬소', airedAt: '2024-10-05', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2153974_15452.html', visit: 'meal', status: ok,
    price: '바스치 ¥580·고르곤 ¥600 (2024-10-05 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'osaka:broadcast-ankonohi', city: 'osaka', kind: 'cafe', ko: '킷사 안코노히', ja: '喫茶あんこの日',
    area: '나카쓰', tag: '팥 디저트·찻집', address: '大阪府大阪市北区中津3-23-3', lat: 34.712067, lng: 135.492493, coord: 'exact',
    intro: '나카쓰의 팥 디저트 찻집. 2024년 10월 12일 방송에서 시라타마와 앙코ffee 젤리 파르페를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#2 · 나카쓰', airedAt: '2024-10-12', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2154033_15452.html', visit: 'meal', status: ok,
    price: '모치모치 시라타마 ¥630·앙코ffee 젤리 파르페 ¥880 (2024-10-12 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'osaka:broadcast-goody', city: 'osaka', kind: 'shopping', ko: '구디 나카쓰점', ja: 'goody中津店',
    area: '나카쓰', tag: '식료품점·이트인', address: '大阪府大阪市北区中津1-17-12', lat: 34.712406, lng: 135.496765, coord: 'exact',
    intro: '나카쓰의 식료품점 겸 이트인. 2024년 10월 12일 방송에서 산 재료를 매장에서 조리해 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#2 · 나카쓰', airedAt: '2024-10-12', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2154033_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-yottette', city: 'osaka', kind: 'shopping', ko: '산초쿠 이치바 욧테테 덴시바점', ja: '産直市場よってって てんしば店',
    area: '덴시바', tag: '산지 직송 시장', address: '大阪府大阪市天王寺区茶臼山町5-55', lat: 34.647995, lng: 135.512909, coord: 'exact',
    intro: '덴시바 공원 안의 산지 직송 시장. 2025년 2월 1일 방송에서 방문했지만 시식 장면은 방송 페이지에 명시되지 않았다.',
    program: 'ossampo', episode: '#13 · 덴노지', airedAt: '2025-02-01', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2161190_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-aiaimochi', city: 'osaka', kind: 'dessert', ko: '아이아이모치', ja: '相合餅',
    area: '센니치마에', tag: '떡·단팥 디저트', address: '大阪府大阪市中央区千日前1-7-3', lat: 34.668076, lng: 135.504211, coord: 'exact',
    intro: '센니치마에의 떡·단팥 디저트집. 2025년 5월 10일 방송에서 방문했지만 먹은 품목은 방송 페이지에 명시되지 않았다.',
    program: 'ossampo', episode: '#24 · 난바', airedAt: '2025-05-10', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2166510_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-afu', city: 'osaka', kind: 'food', ko: '오쿠조 아트 키친 아후', ja: '屋上のアートキッチン 会ふ afu',
    area: '신사이바시', tag: '옥상 요리·모임', address: '大阪府大阪市中央区西心斎橋1-8-9', lat: 34.672775, lng: 135.498215, coord: 'exact',
    intro: '신사이바시의 옥상 요리 공간. 2025년 5월 10일 방송에서 직접 만든 요리를 함께 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#24 · 난바', airedAt: '2025-05-10', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2166510_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-korokke', city: 'osaka', kind: 'food', ko: '바아짱 고롯케', ja: 'ばあちゃんコロッケ',
    area: '미나미이치오카', tag: '고로케', address: '大阪府大阪市港区南市岡3-3-24', lat: 34.665371, lng: 135.465866, coord: 'exact',
    intro: '미나미이치오카의 고로케 가게. 2025년 5월 31일 방송에서 방문했지만 시식 장면은 명시되지 않았다.',
    program: 'ossampo', episode: '#25 · 벤텐초', airedAt: '2025-05-31', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2167839_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-kinuya', city: 'osaka', kind: 'food', ko: '데우치 우동 기누야 식당', ja: '手打うどん きぬや食堂',
    area: '미나미이치오카', tag: '수타 우동', address: '大阪府大阪市港区南市岡3-11-22', lat: 34.664879, lng: 135.464752, coord: 'exact',
    intro: '미나미이치오카의 수타 우동 식당. 2025년 5월 31일 방송에서 우동을 다뤘지만 먹는 장면은 명시되지 않았다.',
    program: 'ossampo', episode: '#25 · 벤텐초', airedAt: '2025-05-31', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2167839_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-morimorisha', city: 'osaka', kind: 'dessert', ko: '모리모리샤', ja: '森森舎',
    area: '데쓰야마', tag: '빙수·아트 디저트', address: '大阪府大阪市住吉区万代東1-3-14', lat: 34.621323, lng: 135.506683, coord: 'exact',
    intro: '데쓰야마의 빙수·아트 디저트 가게. 2025년 6월 7일 방송에서 빙수를 먹고 감탄한 장면이 확인된다.',
    program: 'ossampo', episode: '#26 · 데쓰야마', airedAt: '2025-06-07', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2169420_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-obanbaa', city: 'osaka', kind: 'food', ko: '오반바아', ja: 'おばんばぁ',
    area: '나가이', tag: '오반자이', address: '大阪府大阪市住吉区長居西1-11-31', lat: 34.613922, lng: 135.509399, coord: 'exact',
    intro: '나가이의 오반자이 가게. 2025년 6월 7일 방송에서 수제 오반자이를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#26 · 데쓰야마', airedAt: '2025-06-07', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2169420_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-timeout', city: 'osaka', kind: 'food', ko: '타임아웃 마켓 오사카', ja: 'タイムアウトマーケット大阪',
    area: '우메키타', tag: '푸드홀', address: '大阪府大阪市北区大深町5-54', lat: 34.704762, lng: 135.49437, coord: 'exact',
    intro: '우메키타의 푸드홀. 2025년 7월 5일 방송에서 간사이 유명점 음식을 먹으며 즐기는 장면이 확인된다.',
    program: 'ossampo', episode: '#29 · 우메키타', airedAt: '2025-07-05', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2171085_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-jtrrd', city: 'osaka', kind: 'cafe', ko: '제이티알알디', ja: 'JTRRD',
    area: '덴마', tag: '아트 스무디·디저트', address: '大阪府大阪市北区天満3-4-5', lat: 34.692745, lng: 135.515335, coord: 'exact',
    intro: '덴마의 아트 스무디·디저트 가게. 2025년 7월 12일 방송에서 스무디와 디저트를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#30 · 미나미모리마치', airedAt: '2025-07-12', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2171512_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-warayakibu', city: 'osaka', kind: 'food', ko: '와라야키부 미나미모리마치점', ja: 'わら焼き部 南森町店',
    area: '미나미모리마치', tag: '볏짚구이', address: '大阪府大阪市北区天神橋3-3-22', lat: 34.700058, lng: 135.511536, coord: 'exact',
    intro: '미나미모리마치의 볏짚구이 전문점. 2025년 7월 12일 방송에서 볏짚구이를 다룬 장면이 확인된다.',
    program: 'ossampo', episode: '#30 · 미나미모리마치', airedAt: '2025-07-12', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2171512_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-suppondo', city: 'osaka', kind: 'food', ko: '슷폰도 한큐 산반가이점', ja: '金沢治与門窯スッポン堂 阪急三番街店',
    area: '우메다', tag: '슷폰 드링크', address: '大阪府大阪市北区芝田1-1-3', lat: 34.70414, lng: 135.499008, coord: 'exact',
    intro: '한큐 산반가이의 슷폰 드링크 전문점. 2025년 8월 16일 방송에서 슷폰 드링크를 마시는 장면이 확인된다.',
    program: 'ossampo', episode: '#33 · 한큐 산반가이', airedAt: '2025-08-16', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2174275_15452.html', visit: 'meal', status: ok,
    price: '슷폰 드링크 ¥2,000 (2025-08-16 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'osaka:broadcast-silkcream', city: 'osaka', kind: 'dessert', ko: '시루크레무 한큐 산반가이점', ja: 'シルクレーム 阪急三番街店',
    area: '우메다', tag: '소프트크림', address: '大阪府大阪市北区芝田1-1-3', lat: 34.70414, lng: 135.499008, coord: 'exact',
    intro: '한큐 산반가이의 소프트크림 가게. 2025년 8월 16일 방송에서 소프트크림을 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#33 · 한큐 산반가이', airedAt: '2025-08-16', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2174275_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-manmaru', city: 'osaka', kind: 'food', ko: '다시토 타마고 만마루', ja: 'だしとたまご まんまる',
    area: '에비스니시', tag: '다시마키·이자카야', address: '大阪府大阪市浪速区恵美須西3-4-15', lat: 34.65163, lng: 135.503189, coord: 'exact',
    intro: '에비스니시의 다시마키·이자카야. 2026년 1월 17일 방송에서 방문했지만 먹은 품목은 명시되지 않았다.',
    program: 'ossampo', episode: '#48 · 덴노지 주변', airedAt: '2026-01-17', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2184153_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-magurodonya', city: 'osaka', kind: 'food', ko: '마구로 돈야', ja: 'まぐろ問屋',
    area: '덴노지', tag: '참치', address: '大阪府大阪市阿倍野区天王寺町北3-1-3', lat: 34.646309, lng: 135.526489, coord: 'exact',
    intro: '덴노지키타의 참치 전문점. 2026년 2월 21일 방송에서 참치를 다뤘지만 먹는 장면은 명시되지 않았다.',
    program: 'ossampo', episode: '#52 · 데라다초', airedAt: '2026-02-21', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2186553_15452.html', visit: 'visit', status: ok,
  },
  {
    id: 'osaka:broadcast-crepeendo', city: 'osaka', kind: 'dessert', ko: '크레프 엔도', ja: 'クレープえんどう',
    area: '덴노지', tag: '즈ンダ 크레페', address: '大阪府大阪市阿倍野区天王寺町北2-5-1', lat: 34.647045, lng: 135.522751, coord: 'exact',
    intro: '덴노지키타의 크레페 가게. 2026년 2월 21일 방송에서 즈ンダ 크레페를 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#52 · 데라다초', airedAt: '2026-02-21', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2186553_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-sakamoto', city: 'osaka', kind: 'food', ko: '사케도코로 사카모토', ja: '酒処さかもと',
    area: '덴노지', tag: '1인 나베', address: '大阪府大阪市阿倍野区天王寺町北1-1-5', lat: 34.646702, lng: 135.522644, coord: 'exact',
    intro: '덴노지키타의 사케도코로. 2026년 2월 21일 방송에서 1인용 나베를 먹으며 이야기하는 장면이 확인된다.',
    program: 'ossampo', episode: '#52 · 데라다초', airedAt: '2026-02-21', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2186553_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'osaka:broadcast-obanzai-suzu', city: 'osaka', kind: 'food', ko: '오반자이 스즈', ja: 'おばんざい鈴',
    area: '덴마바시', tag: '오반자이 점심', address: '大阪府大阪市北区天神橋1-18-9', lat: 34.694954, lng: 135.511887, coord: 'exact',
    intro: '덴마바시의 오반자이 점심집. 2026년 7월 18일 방송에서 오반자이 점심을 먹는 장면이 확인된다.',
    program: 'ossampo', episode: '#69 · 덴마바시', airedAt: '2026-07-18', url: 'https://www.tv-osaka.co.jp/ip4/ossampo/2194535_15452.html', visit: 'meal', status: ok,
  },
  {
    id: 'kyoto:broadcast-asakura', city: 'kyoto', kind: 'food', ko: '가쿠우치 아사쿠라', ja: '角打ち あさくら',
    area: '니시진', tag: '규스지 니코미·맥주', address: '京都府京都市上京区東天秤町141-3', lat: 35.021072, lng: 135.748566, coord: 'exact',
    intro: '교토 니시진의 가쿠우치. 2026년 8월 8일 방송에서 규스지 니코미와 크래프트 맥주를 다뤘다.',
    program: 'otonatabi', episode: '제844회 · 여름의 교토 2', airedAt: '2026-08-08', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2195700_6111.html', visit: 'meal', status: ok,
    price: '규스지 니코미 ¥550·AJISAI 크래프트 맥주 ¥650~ (2026-08-08 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'kyoto:broadcast-toyokeya', city: 'kyoto', kind: 'food', ko: '도요케야 야마모토', ja: 'とようけ屋 山本',
    area: '키타노', tag: '카라시 도후', address: '京都府京都市上京区七本松通一条上る滝ケ鼻町429-5', lat: 35.026821, lng: 135.73877, coord: 'exact',
    intro: '교토 기타노의 유부·도후 전문점. 2026년 8월 8일 방송에서 여름 한정 카라시 도후를 시식하는 장면이 확인된다.',
    program: 'otonatabi', episode: '제844회 · 여름의 교토 2', airedAt: '2026-08-08', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2195700_6111.html', visit: 'meal', status: ok,
    price: '카라시 도후(대) ¥238 (2026-08-08 방송 페이지 · 여름 한정 · 현재 가격 미확인)',
  },
  {
    id: 'kyoto:broadcast-enen', city: 'kyoto', kind: 'food', ko: '주고쿠사이 엔엔', ja: '中国菜 燕燕',
    area: '데라마치', tag: '사천풍 찐 닭·약선 훠궈', address: '京都府京都市上京区今出川通寺町西入ル大原口町211', lat: 35.029015, lng: 135.767288, coord: 'block',
    intro: '교토 데라마치의 중국 가정식. 2026년 8월 8일 방송에서 사천풍 찐 닭과 약선 훠궈 라멘을 먹는 장면이 확인된다.',
    program: 'otonatabi', episode: '제844회 · 여름의 교토 2', airedAt: '2026-08-08', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2195700_6111.html', visit: 'meal', status: ok,
    price: '사천풍 찐 닭 ¥1,150·약선 훠궈 라멘 ¥1,350 (2026-08-08 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'nara:broadcast-kuriya', city: 'nara', kind: 'food', ko: '와인토 니혼슈 쿠리야', ja: '和いんと日本酒 kuriya',
    area: '나라마치', tag: '우다규 도테야키', address: '奈良県奈良市東向南町1', lat: 34.682663, lng: 135.828918, coord: 'exact',
    intro: '나라마치의 일본주·와인 가게. 2025년 11월 1일 방송에서 우다규 도테야키와 규스지 도테야키 꼬치를 다뤘다.',
    program: 'otonatabi', episode: '제806회 · 나라', airedAt: '2025-11-01', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2178681_6111.html', visit: 'meal', status: ok,
    price: '규스지 도테야키 꼬치 ¥350 (2025-11-01 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'nara:broadcast-sarumame', city: 'nara', kind: 'food', ko: '사루마메 카레', ja: 'サルマメ咖喱',
    area: '호렌초', tag: '스파이스 카레', address: '奈良県奈良市法蓮町1232', lat: 34.692081, lng: 135.827469, coord: 'exact',
    intro: '나라 호렌초의 스파이스 카레 가게. 2025년 11월 1일 방송에서 3종 아이가케를 먹는 장면이 확인된다.',
    program: 'otonatabi', episode: '제806회 · 나라', airedAt: '2025-11-01', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2178681_6111.html', visit: 'meal', status: ok,
    price: '3종 아이가케 ¥1,400 (2025-11-01 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'nara:broadcast-tsuruya', city: 'nara', kind: 'food', ko: '쓰루야', ja: 'つるや',
    area: '나라마치', tag: '차슈 소바·와규 아츠모리', address: '奈良県奈良市今御門町26-2', lat: 34.680523, lng: 135.830322, coord: 'exact',
    intro: '나라마치의 소바집. 2026년 1월 31일 방송에서 차슈 소바와 와규 아츠모리를 다뤘다.',
    program: 'otonatabi', episode: '제817회 · 나라', airedAt: '2026-01-31', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2184947_6111.html', visit: 'meal', status: ok,
    price: '차슈 소바 ¥1,700·와규 아츠모리 ¥1,800 (2026-01-31 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'nara:broadcast-tamayura', city: 'nara', kind: 'food', ko: '와젠 타마유라', ja: '平宗 別館 倭膳 たまゆら',
    area: '시치조', tag: '가키노하즈시 체험·야키사바', address: '奈良県奈良市七条東町4-25', lat: 34.661633, lng: 135.788437, coord: 'exact',
    intro: '나라 시치조의 가키노하즈시 체험·식당. 2025년 11월 1일 방송에서 가키노하즈시 만들기와 야키사바를 다뤘다.',
    program: 'otonatabi', episode: '제806회 · 나라', airedAt: '2025-11-01', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2178681_6111.html', visit: 'meal', status: ok,
    price: '가키노하즈시 체험 ¥2,200·야키사바 ¥1,500 (2025-11-01 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'nara:broadcast-tacosslave', city: 'nara', kind: 'food', ko: '타코스 슬레이브', ja: 'TACOS SLAVE',
    area: '츠바이이치', tag: '카르니타스 타코스', address: '奈良市椿井町 椿井市場', lat: 34.680679, lng: 135.82756, coord: 'block',
    intro: '나라 츠바이이치 시장의 타코스 노점. 2026년 5월 30일 방송에서 카르니타스 타코스를 다뤘다.',
    program: 'otonatabi', episode: '제834회 · 나라', airedAt: '2026-05-30', url: 'https://www.tv-osaka.co.jp/ip4/tabi/onair/2191818_6111.html', visit: 'meal', status: ok,
    price: '카르니타스 3P ¥1,300 (2026-05-30 방송 페이지 · 현재 가격 미확인)',
  },
  {
    id: 'osaka:broadcast-amakaraya', city: 'osaka', kind: 'food', ko: '아마카라야 미쇼엔', ja: '甘辛や 美章園',
    area: '비쇼엔', tag: '돼지타마 정식·야키소바', address: '大阪府大阪市阿倍野区美章園3-2-4', lat: 34.638222, lng: 135.52243, coord: 'exact',
    intro: '비쇼엔의 오코노미야키 노포. 고독한 미식가 시즌6 1화에서 돼지타마 정식과 디럭스 야키소바를 먹었다.',
    program: 'kodoku', episode: '시즌 6 제1화', airedAt: '2017-04-07', url: 'https://www.tv-tokyo.co.jp/kodokunogurume/60101.html', visit: 'meal',
    status: '공식 Instagram 운영 · 방문 전 영업시간 확인', officialUrl: 'https://www.instagram.com/bishoen_amakaraya',
  },
  {
    id: 'osaka:broadcast-takeda', city: 'osaka', kind: 'food', ko: '쿠시카츠·도테야키 타케다', ja: '串かつ・どて焼 武田',
    area: '히라노', tag: '쿠시카츠·도테야키', address: '大阪府大阪市平野区平野本町1-5', lat: 34.624981, lng: 135.551682, coord: 'exact',
    intro: '히라노의 쿠시카츠·도테야키 노점. 같은 회차에서 도테야키와 쿠시카츠를 먹는 장면이 확인된다.',
    program: 'kodoku', episode: '시즌 6 제1화', airedAt: '2017-04-07', url: 'https://www.tv-tokyo.co.jp/kodokunogurume/60101.html', visit: 'meal',
    status: '현재 영업시간 안내가 엇갈림 · 방문 전 전화 확인', officialUrl: 'https://tabelog.com/osaka/A2701/A270405/27057915',
  },
  {
    id: 'kyoto:broadcast-toretore', city: 'kyoto', kind: 'food', ko: '마이즈루코 토레토레 센터', ja: '舞鶴港 とれとれセンター',
    area: '마이즈루', tag: '마이즈루 게·해산물', address: '京都府舞鶴市字下福井905', lat: 35.450169, lng: 135.31488, coord: 'exact',
    intro: '마이즈루항의 해산물 시장. 2021년 대晦日 스페셜에서 마이즈루 게 사시미를 먹는 장면이 확인된다.',
    program: 'kodoku', episode: '2021 대晦日 스페셜', airedAt: '2021-12-31', url: 'https://www.tv-tokyo.co.jp/kodokunogurume/sp065.html', visit: 'meal',
    status: '공식 사이트에서 시설 운영 확인', officialUrl: 'https://toretore.org/',
  },
  {
    id: 'osaka:broadcast-mugitori', city: 'osaka', kind: 'food', ko: '무기×토리 센바 본점', ja: '麦×鶏 船場本店',
    area: '센바', tag: '토리파이탄·우니 츠케멘', address: '大阪府大阪市中央区南船場3-1-16', lat: 34.677975, lng: 135.502441, coord: 'exact',
    intro: '센바의 닭백탕 라멘집. 오사사 원본 영상에서 토리파이탄과 우니 츠케멘을 먹는 장면이 확인된다.',
    program: 'osakasa', episode: '2022-04-05 공개', airedAt: '2022-04-05', url: 'https://www.youtube.com/watch?v=ZTTR1QadLYc', timestamp: '2:32 · 3:12 · 7:21', visit: 'meal',
    status: '가게 공식 도메인 만료 · 현재 영업 여부 미확인', officialUrl: 'https://www.navitime.co.jp/poi?spot=01125-118988r',
  },
  {
    id: 'osaka:broadcast-heijoen', city: 'osaka', kind: 'food', ko: '헤이조엔', ja: '平城苑',
    area: '스이타', tag: '야키니쿠', address: '大阪府吹田市豊津町9-44', lat: 34.759003, lng: 135.49614, coord: 'secondary',
    intro: '스이타의 야키니쿠집. 오사사 원본 영상에서 우설·소금 하라미·호르몬·생갈비를 먹는 장면이 확인된다.',
    program: 'osakasa', episode: '2022-02-11 공개', airedAt: '2022-02-11', url: 'https://www.youtube.com/watch?v=W_2_52v5Or0', timestamp: '5:55 · 6:46 · 8:44', visit: 'meal',
    status: '원본 영상 공개 · 주소는 2차 자료에서 확인', officialUrl: 'https://www.waug.com/ko/magazines/552',
  },
  {
    id: 'osaka:broadcast-guri', city: 'osaka', kind: 'food', ko: '신후카에 구리', ja: '新深江 ぐり',
    area: '신후카에', tag: '볏짚구이·활오징어', address: '大阪府大阪市東成区深江南1-12-9', lat: 34.669376, lng: 135.556885, coord: 'secondary',
    intro: '신후카에의 해산물 이자카야. 오사사 원본 영상에서 볏짚구이와 활오징어 사시미를 먹는 장면이 확인된다.',
    program: 'osakasa', episode: '2023-05-25 공개', airedAt: '2023-05-25', url: 'https://www.youtube.com/watch?v=gr7J3_eswxU', visit: 'meal',
    status: '원본 영상 공개 · 주소는 2차 자료에서 확인',
  },
  {
    id: 'osaka:broadcast-himawari', city: 'osaka', kind: 'food', ko: '히마와리', ja: 'ひまわり',
    area: '신사이바시', tag: '오코노미야키·철판 요리', address: '大阪府大阪市中央区東心斎橋1-19-5', lat: 34.674358, lng: 135.503265, coord: 'exact',
    intro: '신사이바시의 철판 요리집. 성시경의 먹을텐데 오사카 특집에서 족발구이·우설조림·칠리새우를 먹었다.',
    program: 'sung', episode: '오사카 특집 1편', airedAt: '2022-10-14', url: 'https://www.youtube.com/watch?v=EMR0Aot9yUI', visit: 'meal',
    status: '타베로그 예약 페이지 운영 · 방문 전 예약 권장', officialUrl: 'https://tabelog.com/osaka/A2701/A270201/27083055/',
  },
  {
    id: 'osaka:broadcast-takoume', city: 'osaka', kind: 'food', ko: '타코우메 본점', ja: 'たこ梅 本店',
    area: '도톤보리', tag: '고래혀·고래힘줄 오뎅', address: '大阪府大阪市中央区道頓堀1-1-8', lat: 34.668831, lng: 135.505295, coord: 'exact',
    intro: '도톤보리의 오뎅 노포. 먹을텐데 오사카 특집 2편에서 고래혀 사에즈리와 고래힘줄 오뎅을 먹었다.',
    program: 'sung', episode: '오사카 특집 2편', airedAt: '2022-10-15', url: 'https://www.youtube.com/watch?v=kSoZA3FPOQs', visit: 'meal',
    status: '공식 사이트 운영 확인', officialUrl: 'https://www.takoume.jp/',
  },
  {
    id: 'osaka:broadcast-motsutenmaya', city: 'osaka', kind: 'food', ko: '모쓰노 텐마야', ja: '炭火焼肉・ホルモン モツの天満屋',
    area: '덴마', tag: '야키니쿠·호르몬', address: '大阪府大阪市北区天神橋5-7-5', lat: 34.706627, lng: 135.511002, coord: 'exact',
    intro: '덴마의 야키니쿠·호르몬집. 출장 중 배고파 일본 1편에서 두꺼운 우설과 솥밥을 먹는 장면이 확인된다.',
    program: 'baek', episode: '일본 1 · EP02', airedAt: '2026-09-02', url: 'https://www.youtube.com/watch?v=ELSlTWKFPj0', timestamp: '2:41 · 3:21 · 6:23', visit: 'meal',
    status: '2026년 촬영·게시 · 폐업 안내 미확인', officialUrl: 'https://tabelog.com/osaka/A2701/A270103/27138785',
  },
  {
    id: 'osaka:broadcast-tontontei', city: 'osaka', kind: 'food', ko: '톤톤테이', ja: '豚々亭',
    area: '우메다', tag: '톤테키 정식', address: '大阪府大阪市北区梅田1-2-2', lat: 34.698402, lng: 135.498413, coord: 'exact',
    intro: '우메다의 톤테키 전문점. 출장 중 배고파 일본 3편에서 300g 톤테키 정식을 먹는 장면이 확인된다.',
    program: 'baek', episode: '일본 3 · EP08', airedAt: '2026-10-28', url: 'https://www.youtube.com/watch?v=9a0n0ZWrLRI', timestamp: '2:18 · 3:29', visit: 'meal',
    status: '2026년 촬영·게시 · 폐업 안내 미확인', officialUrl: 'https://www.ron-corp.com/tontontei',
  },
  {
    id: 'osaka:broadcast-ittoku', city: 'osaka', kind: 'food', ko: '신세카이 쿠시카츠 잇토쿠 소혼텐', ja: '新世界串カツいっとく 総本店',
    area: '신세카이', tag: '쿠시카츠·도테야키', address: '大阪府大阪市浪速区恵美須東3-5-15', lat: 34.651012, lng: 135.506088, coord: 'exact',
    intro: '신세카이의 쿠시카츠집. 출장 중 배고파 일본 4편에서 쿠시카츠와 도테야키를 먹는 장면이 확인된다.',
    program: 'baek', episode: '일본 4 · EP12', airedAt: '2026-11-25', url: 'https://www.youtube.com/watch?v=v-ItmHiyksI', timestamp: '0:56 · 2:30', visit: 'meal',
    status: '2026년 촬영·게시 · 폐업 안내 미확인', officialUrl: 'https://ittoku94.co.jp/store/souhonten',
  },
]

const programOf = (id: string) => BROADCAST_PROGRAMS.find(program => program.id === id) ?? BROADCAST_PROGRAMS[0]

const toSpot = (row: Raw): Spot & { broadcast: BroadcastInfo } => {
  const program = programOf(row.program)
  const broadcast: BroadcastInfo = {
    programId: program.id,
    program: program.full,
    episode: row.episode,
    airedAt: row.airedAt,
    sourceUrl: row.url,
    ...(row.timestamp ? { timestamp: row.timestamp } : {}),
    visit: row.visit,
    adDisclosure: 'unknown',
    status: row.status,
    checkedAt: BROADCAST_CHECKED_AT,
    address: row.address,
    coordPrecision: row.coord,
    ...(row.price ? { priceNote: row.price } : {}),
  }
  const sources = [
    {
      label: `${program.label} · ${row.episode}`,
      url: row.url,
      publisher: program.publisher,
      kind: program.channel === 'youtube' ? 'social' as const : 'editorial' as const,
      publishedAt: row.airedAt,
      checkedAt: BROADCAST_CHECKED_AT,
      claim: row.visit === 'meal' ? '방송·영상에서 실제 식사 장면 확인' : '방송·영상에서 방문 장면 확인(시식 장면은 미확인)',
    },
    ...(row.officialUrl ? [{
      label: '가게·주소 교차 확인',
      url: row.officialUrl,
      publisher: '가게 공식/공개 매장 정보',
      kind: 'official' as const,
      checkedAt: BROADCAST_CHECKED_AT,
      claim: '상호·주소·예약/운영 정보 교차 확인',
    }] : []),
  ]
  return {
    key: row.id,
    city: row.city,
    kind: row.kind,
    ko: row.ko,
    ja: row.ja,
    area: row.area,
    tag: row.tag,
    intro: row.intro,
    lat: row.lat,
    lng: row.lng,
    source: row.officialUrl
      ? { label: '가게·주소 교차 확인', url: row.officialUrl }
      : { label: `${program.label} 방송 회차`, url: row.url },
    evidence: {
      checkedAt: BROADCAST_CHECKED_AT,
      reason: `${program.label} · ${row.airedAt}${row.timestamp ? ' · ' + row.timestamp : ''} · ${row.visit === 'meal' ? '직접 시식' : '방문 확인'}`,
      sources,
    },
    broadcast,
  }
}

export const BROADCAST_SPOTS: readonly (Spot & { broadcast: BroadcastInfo })[] = RAW.map(toSpot)

export const broadcastSpotsOf = (city: string) => BROADCAST_SPOTS.filter(spot => spot.city === city)

export const broadcastCountOf = (programId: string, city?: string) =>
  BROADCAST_SPOTS.filter(spot => spot.broadcast.programId === programId && (!city || spot.city === city)).length

/** 프로그램별 확보 수 — 위키·화면 검증에 같은 숫자를 쓴다. */
export const BROADCAST_COUNTS = {
  total: BROADCAST_SPOTS.length,
  byProgram: Object.fromEntries(BROADCAST_PROGRAMS.map(program => [program.id, broadcastCountOf(program.id)])),
  byCity: {
    osaka: broadcastSpotsOf('osaka').length,
    kyoto: broadcastSpotsOf('kyoto').length,
    nara: broadcastSpotsOf('nara').length,
  },
  meal: BROADCAST_SPOTS.filter(spot => spot.broadcast.visit === 'meal').length,
  visitOnly: BROADCAST_SPOTS.filter(spot => spot.broadcast.visit === 'visit').length,
  exactCoord: BROADCAST_SPOTS.filter(spot => spot.broadcast.coordPrecision === 'exact').length,
  blockCoord: BROADCAST_SPOTS.filter(spot => spot.broadcast.coordPrecision === 'block').length,
  secondaryCoord: BROADCAST_SPOTS.filter(spot => spot.broadcast.coordPrecision === 'secondary').length,
} as const
