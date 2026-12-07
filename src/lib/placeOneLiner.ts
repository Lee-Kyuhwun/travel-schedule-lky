/**
 * @file placeOneLiner.ts — 목록 행 이름 아래 한 줄 설명(트리플식)을 기존 추천 글에서 뽑는다.
 *
 * 새 사실을 만들지 않는다: 큐레이션 글(`why`·`intro`)의 문장만 고르고, 행에 이미 칩으로 보이는
 * 점수·리뷰 수·수상·랭킹과 줄·영업시간 같은 운영 정보 조각은 뺀다. 남는 설명이 없으면 null(줄을 그리지 않음).
 * OpenStreetMap 자동 소개("…의 음식점 음식점. OpenStreetMap에 … 등록된 장소.")는 카테고리·지역의 반복이라 설명으로 치지 않는다.
 */

// 문장 끝(. 。 ! ? 뒤 공백)에서만 나눈다. 소수점(4.03)·시각(11:45)은 뒤에 공백이 없어 잘리지 않는다.
const sentences = (text: string) => text.split(/(?<=[.。!?])\s+/u).map(s => s.trim()).filter(Boolean)

// 행에 이미 보이는 수치·평가, 또는 설명이 아닌 운영 정보 조각
const NOISE = [
  /\d(?:\.\d+)?\s*점/u, // 3.85점
  /리뷰\s*[\d,]+/u, /[\d,]+\s*건/u, // 리뷰 1,903건
  /(?:구글|Google|타베로그|食べログ)\s*\d/iu, // 구글 4.4(5,400)
  /백명점|百名店|선정|수상|랭킹|순위|\d+\s*위|브론즈|실버|골드|미쉐린|빕\s*구르망|어워드|award/iu,
  /\d{1,2}:\d{2}/u, /정리권|대기|웨이팅|줄을\s*서|휴무|정기휴일|예약\s*(?:필수|불가|권장)|영업\s*시작|품절|조기\s*마감/u,
  /OpenStreetMap|등록된 장소/u,
]
// 값만 있는 가격·거리 조각("저녁 ¥6,000～¥7,999", "1,000~2,000엔", "西長堀駅 322m")
const priceOnly = (part: string) => /[\d]/u.test(part) && part.replace(/점심|저녁|런치|디너|이하|이상|[~～\-¥￥엔円,\d\s]/gu, '').length === 0
const distance = /(?:역|駅)\s*[\d,]+\s*m/u
const noisy = (part: string) => priceOnly(part) || distance.test(part) || NOISE.some(re => re.test(part))

const clip = (text: string, max: number) => text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text

/**
 * 추천 글에서 한 줄 설명을 고른다. 글에 설명 문장이 없으면(점수·가격만 있는 양식 문장) 장단점의 '장점'에서
 * 점수 반복이 아닌 조각만 모은다("역에서 도보권 · 점심 1,500엔 이하 가성비"). 둘 다 없으면 null.
 */
export function placeOneLiner(text: string | undefined | null, prosCons?: string | null, max = 80): string | null {
  // OSM 자동 소개 전체를 설명이 없는 글로 본다(첫 문장 "키타의 라멘 음식점"도 지역·카테고리 반복뿐).
  const body = /OpenStreetMap에\s.*등록된 장소/u.test(text ?? '') ? '' : (text ?? '')
  for (const sentence of sentences(body.replace(/\s+/gu, ' '))) {
    // 쉼표로 이어진 조각 중 수치·운영 조각만 덜어 낸다("3.82점·리뷰 4,025건, 화과자 … 떡집" → "화과자 … 떡집").
    const kept = sentence.replace(/[.。]$/u, '').split(/,\s+|、/u).filter(part => !noisy(part)).join(', ').trim()
    // 너무 짧거나 "라멘 맛집"처럼 카테고리만 되풀이하는 문장은 설명이 되지 못한다.
    if (kept.length < 6 || (kept.length < 10 && /맛집$/u.test(kept))) continue
    return clip(kept, max)
  }
  const pros = (prosCons ?? '').split('/')[0].replace(/^\s*장점\s*[:：]\s*/u, '')
    .split(/,\s+/u).map(p => p.trim()).filter(p => p && !noisy(p) && !/상위권|신뢰도|미확인|평점/u.test(p))
  return pros.length ? clip(pros.join(' · '), max) : null
}

// 받침이 있으면 '을', 없으면 '를'. 한글이 아닌 끝(영문·숫자)은 '를'로 둔다.
const objectJosa = (word: string) => {
  const code = word.replace(/\s*[(（][^)）]*[)）]\s*$/u, '').trim().slice(-1).charCodeAt(0) - 0xac00
  return code >= 0 && code < 11172 && code % 28 !== 0 ? '을' : '를'
}

/**
 * 추천 글에 설명 문장이 없는 맛집용: 데이터에 있는 대표 메뉴와 세부 분류만으로 트리플식 문장을 만든다
 * ("기슈오리 소바를 맛볼 수 있는 라멘 맛집"). 메뉴가 없으면 null — 분류·지역만 되풀이하는 문장은 만들지 않는다.
 */
export function menuOneLiner(menu: string | undefined | null, kind: string | undefined | null, max = 80): string | null {
  const name = (menu ?? '').trim()
  if (!name || !kind?.trim()) return null
  return clip(`${name}${objectJosa(name)} 맛볼 수 있는 ${kind.trim()} 맛집`, max)
}
