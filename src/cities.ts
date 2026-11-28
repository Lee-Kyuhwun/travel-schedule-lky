/**
 * @file cities.ts — 여행 탐색용 도시 카탈로그와 계절 계산
 *
 * 역할: 도시 17곳의 좌표·소개·여행 적기(월)·태그를 제공하고, "지금/계절" 추천과 주변 검색 View 를 만든다.
 * 의존성: 없음(순수 데이터 + 함수). 장소 목록 자체는 `places.ts` 가 Google 에서 실시간으로 가져온다.
 * 데이터 흐름: ExploreHome → goodNow()/inSeason() → CityCard → CityPage → cityView() → searchNearby().
 * Java 대응: enum/설정 데이터 + 정적 팩토리. 평점·리뷰 같은 평가 값은 넣지 않는다(임의 생성 금지).
 * 학습 문법: type 별칭, `as const` 없는 리터럴 유니온, 배열 find/filter/some, 구조 분해.
 */

// 여행 도시 카탈로그.
// 평점·리뷰 같은 사용자 평가 데이터는 넣지 않는다(임의 생성 금지). 도시 소개와 여행 적기(월)만 사람이 고른 편집 값이다.
// 장소 목록은 이 좌표를 중심으로 Google Places 에서 실시간으로 가져온다.

export type City = {
  // URL 해시에 쓰는 짧은 id (#/city/osaka)
  id: string
  // 한국어 도시명
  name: string
  // 국가명 (여행 만들기 폼에 그대로 넣을 수 있게 한국어)
  country: string
  // 국가 코드 (Google Places country 판단·통화 표시에 사용)
  code: string
  lat: number
  lng: number
  // 한 줄 소개 (편집 값)
  blurb: string
  // 여행하기 좋은 달 (1~12)
  bestMonths: number[]
  // 검색·필터용 태그
  tags: string[]
  // 대표 사진용 한국어 위키백과 문서명 (도시 이름이 동음이의 문서일 때만. 예: '나라' → '나라시')
  wiki?: string
}

export const CITIES: City[] = [
  { id: 'osaka', name: '오사카', country: '일본', code: 'JP', lat: 34.6937, lng: 135.5023, blurb: '도톤보리 야경과 먹거리, 하루면 닿는 교토·나라', bestMonths: [3, 4, 5, 9, 10, 11], tags: ['맛집', '야경', '쇼핑'] },
  { id: 'kyoto', name: '교토', country: '일본', code: 'JP', lat: 35.0116, lng: 135.7681, blurb: '천 년 고도, 사찰과 골목의 계절', bestMonths: [3, 4, 5, 10, 11], tags: ['관광', '산책', '카페'] },
  { id: 'nara', name: '나라', country: '일본', code: 'JP', lat: 34.6851, lng: 135.8049, blurb: '사슴이 걷는 공원과 천삼백 년 된 대불', bestMonths: [3, 4, 5, 10, 11], tags: ['관광', '사찰', '당일치기'], wiki: '나라시' },
  { id: 'tokyo', name: '도쿄', country: '일본', code: 'JP', lat: 35.6812, lng: 139.7671, blurb: '무엇이든 있는 도시, 동네마다 다른 표정', bestMonths: [3, 4, 5, 10, 11, 12], tags: ['쇼핑', '맛집', '전시'] },
  { id: 'fukuoka', name: '후쿠오카', country: '일본', code: 'JP', lat: 33.5904, lng: 130.4017, blurb: '하카타 라멘과 야타이, 짧은 비행', bestMonths: [3, 4, 5, 9, 10, 11], tags: ['맛집', '야시장'] },
  { id: 'sapporo', name: '삿포로', country: '일본', code: 'JP', lat: 43.0618, lng: 141.3545, blurb: '겨울 설경과 해산물, 여름은 서늘하다', bestMonths: [1, 2, 6, 7, 8, 12], tags: ['겨울', '해산물'] },
  { id: 'seoul', name: '서울', country: '대한민국', code: 'KR', lat: 37.5665, lng: 126.978, blurb: '고궁과 골목, 밤늦게까지 이어지는 거리', bestMonths: [4, 5, 9, 10, 11], tags: ['도시', '카페'] },
  { id: 'busan', name: '부산', country: '대한민국', code: 'KR', lat: 35.1796, lng: 129.0756, blurb: '바다와 시장, 해운대의 밤', bestMonths: [5, 6, 7, 8, 9, 10], tags: ['바다', '시장'] },
  { id: 'jeju', name: '제주', country: '대한민국', code: 'KR', lat: 33.4996, lng: 126.5312, blurb: '오름과 바다, 드라이브로 하루가 간다', bestMonths: [4, 5, 6, 9, 10], tags: ['자연', '드라이브'] },
  { id: 'bangkok', name: '방콕', country: '태국', code: 'TH', lat: 13.7563, lng: 100.5018, blurb: '사원과 야시장, 새벽까지 이어지는 식당', bestMonths: [11, 12, 1, 2], tags: ['맛집', '야시장', '온천'] },
  { id: 'danang', name: '다낭', country: '베트남', code: 'VN', lat: 16.0544, lng: 108.2022, blurb: '긴 해변과 호이안의 등불', bestMonths: [2, 3, 4, 5, 6, 7, 8], tags: ['바다', '리조트'] },
  { id: 'hanoi', name: '하노이', country: '베트남', code: 'VN', lat: 21.0278, lng: 105.8342, blurb: '쌀국수와 커피, 오래된 거리의 리듬', bestMonths: [3, 4, 10, 11], tags: ['맛집', '카페'] },
  { id: 'taipei', name: '타이베이', country: '대만', code: 'TW', lat: 25.033, lng: 121.5654, blurb: '야시장과 온천, 한 시간 반 거리', bestMonths: [3, 4, 5, 10, 11, 12], tags: ['야시장', '온천'] },
  { id: 'hongkong', name: '홍콩', country: '홍콩', code: 'HK', lat: 22.3193, lng: 114.1694, blurb: '빌딩 숲과 섬, 딤섬과 야경', bestMonths: [10, 11, 12, 1, 2, 3], tags: ['야경', '맛집'] },
  { id: 'singapore', name: '싱가포르', country: '싱가포르', code: 'SG', lat: 1.3521, lng: 103.8198, blurb: '한 도시에 모인 다양한 문화와 정원', bestMonths: [2, 3, 4, 7, 8, 9], tags: ['도시', '가족'] },
  { id: 'paris', name: '파리', country: '프랑스', code: 'FR', lat: 48.8566, lng: 2.3522, blurb: '미술관과 강변, 걷는 도시', bestMonths: [4, 5, 6, 9, 10], tags: ['미술', '산책'] },
  { id: 'barcelona', name: '바르셀로나', country: '스페인', code: 'ES', lat: 41.3874, lng: 2.1686, blurb: '건축과 해변, 늦은 저녁', bestMonths: [4, 5, 6, 9, 10], tags: ['건축', '바다'] },
]

/** id 로 도시 찾기 (없으면 undefined). */
export const cityOf = (id: string) => CITIES.find(c => c.id === id)

/** 계절(봄/여름/가을/겨울) → 달 목록. */
export const SEASONS: { id: 'spring' | 'summer' | 'autumn' | 'winter'; label: string; months: number[] }[] = [
  { id: 'spring', label: '봄', months: [3, 4, 5] },
  { id: 'summer', label: '여름', months: [6, 7, 8] },
  { id: 'autumn', label: '가을', months: [9, 10, 11] },
  { id: 'winter', label: '겨울', months: [12, 1, 2] },
]

/** 지금 달에 여행하기 좋은 도시 (bestMonths 에 현재 달이 들어 있는 곳). */
export function goodNow(month: number) {
  return CITIES.filter(c => c.bestMonths.includes(month))
}

/** 특정 계절에 추천하는 도시. */
export function inSeason(id: 'spring' | 'summer' | 'autumn' | 'winter') {
  const s = SEASONS.find(x => x.id === id)!
  return CITIES.filter(c => c.bestMonths.some(m => s.months.includes(m)))
}

/** 지금이 무슨 계절인지 (한국 기준 달). */
export function seasonOf(month: number) {
  return SEASONS.find(s => s.months.includes(month)) ?? SEASONS[0]
}

/** 도시 중심 주변 검색용 View (반경 4km, 주변 검색 API 제한 안). */
export function cityView(c: City) {
  const d = 0.036 // 위도 4km 정도
  return {
    center: { lat: c.lat, lng: c.lng },
    radius: 4000,
    bounds: { north: c.lat + d, south: c.lat - d, east: c.lng + d * 1.4, west: c.lng - d * 1.4 },
  }
}
