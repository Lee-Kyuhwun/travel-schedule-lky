/**
 * @file flight.ts — 편명으로 항공사 이름 찾기, 공항 시간대로 비행 시간 계산
 *
 * 역할: API 호출 없이 표에서 항공사/공항을 찾고, 서머타임까지 반영해 실제 비행 시간을 계산한다.
 * 의존성: 없음(순수 함수). 테스트는 `flight.test.ts`.
 * 데이터 흐름: 폼 입력 → airlineName(편명) / flightDuration(Flight) → 목록·예약 줄 표시.
 * Java 대응: static 유틸 클래스 + enum 성격의 상수 Map. java.time.ZonedDateTime 계산을 Intl.DateTimeFormat 으로 대신한다.
 * 학습 문법: Record<string,string>, 정규식, Date/UTC, Intl.DateTimeFormat, 옵셔널 프로퍼티.
 */

// 편명·공항 코드로 화면에 보여줄 항공사 이름과 비행 시간을 계산한다.
// 저장 모델은 그대로 두고(편명/공항/날짜/시각만 저장) 표시용으로만 쓴다.
import type { Flight } from './logic'

// ---- 항공사: 편명 앞 2자리(IATA 코드) → 항공사 이름 ----
// 목록에 없으면 편명만 표시한다.
const AIRLINES: Record<string, string> = {
  // 한국
  KE: '대한항공', OZ: '아시아나항공', '7C': '제주항공', LJ: '진에어', TW: '티웨이항공',
  BX: '에어부산', RS: '에어서울', ZE: '이스타항공', YP: '에어프레미아', RF: '에어로케이',
  // 일본
  NH: '전일본공수(ANA)', JL: '일본항공(JAL)', MM: '피치항공', GK: '젯스타 재팬', BC: '스카이마크',
  '6J': '솔라시드 에어', IJ: '스프링 재팬',
  // 중국·대만·홍콩
  MU: '중국동방항공', CA: '중국국제항공', CZ: '중국남방항공', HU: '하이난항공', '3U': '쓰촨항공',
  MF: '샤먼항공', FM: '상하이항공', ZH: '선전항공', HO: '준야오항공', '9C': '춘추항공', GS: '티엔진항공',
  CX: '캐세이퍼시픽', HX: '홍콩항공', UO: '홍콩익스프레스',
  BR: '에바항공', CI: '중화항공', IT: '타이거에어 타이완', JX: '스타럭스',
  // 동남아·남아시아
  TG: '타이항공', PG: '방콕항공', FD: '타이 에어아시아',
  SQ: '싱가포르항공', TR: '스쿠트', MH: '말레이시아항공', AK: '에어아시아', D7: '에어아시아 X',
  VN: '베트남항공', VJ: '비엣젯항공', PR: '필리핀항공', '5J': '세부퍼시픽',
  GA: '가루다 인도네시아', QZ: '에어아시아 인도네시아', AI: '에어인디아',
  // 중동
  EK: '에미레이트항공', QR: '카타르항공', EY: '에티하드항공', TK: '터키항공', SV: '사우디아항공',
  // 미주·유럽·오세아니아
  UA: '유나이티드항공', DL: '델타항공', AA: '아메리칸항공', AC: '에어캐나다', HA: '하와이안항공', AS: '알래스카항공',
  AF: '에어프랑스', KL: 'KLM', LH: '루프트한자', BA: '영국항공', LX: '스위스국제항공', OS: '오스트리아항공',
  SK: '북유럽항공(SAS)', AY: '핀에어', AZ: 'ITA항공', IB: '이베리아항공', SU: '아에로플로트',
  QF: '콴타스', JQ: '젯스타', NZ: '뉴질랜드항공', VA: '버진오스트레일리아',
}

/** 편명 접두어로 항공사 이름을 찾는다. 모르는 편명이면 undefined. */
export const airlineName = (no: string): string | undefined =>
  AIRLINES[no.replace(/\s/g, '').slice(0, 2).toUpperCase()]

// ---- 비행 시간: 공항의 IANA 시간대를 이용해 현지 시각 → UTC로 바꿔 계산 ----
// 목록에 없는 공항은 시간대를 알 수 없으므로 소요 시간을 표시하지 않는다.
const AIRPORT_TZ: Record<string, string> = {
  // 한국
  ICN: 'Asia/Seoul', GMP: 'Asia/Seoul', PUS: 'Asia/Seoul', CJU: 'Asia/Seoul', TAE: 'Asia/Seoul',
  CJJ: 'Asia/Seoul', RSU: 'Asia/Seoul', KUV: 'Asia/Seoul', USN: 'Asia/Seoul', KWJ: 'Asia/Seoul', YNY: 'Asia/Seoul',
  // 일본
  NRT: 'Asia/Tokyo', HND: 'Asia/Tokyo', KIX: 'Asia/Tokyo', ITM: 'Asia/Tokyo', NGO: 'Asia/Tokyo',
  FUK: 'Asia/Tokyo', CTS: 'Asia/Tokyo', OKA: 'Asia/Tokyo', KOJ: 'Asia/Tokyo', KMQ: 'Asia/Tokyo',
  HIJ: 'Asia/Tokyo', SDJ: 'Asia/Tokyo', NGS: 'Asia/Tokyo', OKJ: 'Asia/Tokyo', TAK: 'Asia/Tokyo',
  AOJ: 'Asia/Tokyo', MYJ: 'Asia/Tokyo', HKD: 'Asia/Tokyo', MMJ: 'Asia/Tokyo',
  // 중국·대만·홍콩·마카오
  PVG: 'Asia/Shanghai', SHA: 'Asia/Shanghai', PEK: 'Asia/Shanghai', PKX: 'Asia/Shanghai',
  CAN: 'Asia/Shanghai', SZX: 'Asia/Shanghai', CTU: 'Asia/Shanghai', XIY: 'Asia/Shanghai',
  HGH: 'Asia/Shanghai', NKG: 'Asia/Shanghai', TAO: 'Asia/Shanghai', DLC: 'Asia/Shanghai',
  TSN: 'Asia/Shanghai', CKG: 'Asia/Shanghai', WUH: 'Asia/Shanghai', CSX: 'Asia/Shanghai',
  XMN: 'Asia/Shanghai', KMG: 'Asia/Shanghai', HAK: 'Asia/Shanghai', SYX: 'Asia/Shanghai',
  TPE: 'Asia/Taipei', TSA: 'Asia/Taipei', KHH: 'Asia/Taipei',
  HKG: 'Asia/Hong_Kong', MFM: 'Asia/Macau',
  // 동남아·남아시아
  BKK: 'Asia/Bangkok', DMK: 'Asia/Bangkok', CNX: 'Asia/Bangkok', HKT: 'Asia/Bangkok',
  PNH: 'Asia/Phnom_Penh', REP: 'Asia/Phnom_Penh',
  SGN: 'Asia/Ho_Chi_Minh', HAN: 'Asia/Ho_Chi_Minh', DAD: 'Asia/Ho_Chi_Minh', CXR: 'Asia/Ho_Chi_Minh',
  SIN: 'Asia/Singapore', KUL: 'Asia/Kuala_Lumpur', PEN: 'Asia/Kuala_Lumpur', BKI: 'Asia/Kuala_Lumpur',
  CGK: 'Asia/Jakarta', DPS: 'Asia/Makassar', MNL: 'Asia/Manila', CEB: 'Asia/Manila',
  RGN: 'Asia/Yangon', VTE: 'Asia/Vientiane', DEL: 'Asia/Kolkata', BOM: 'Asia/Kolkata',
  // 중동
  DXB: 'Asia/Dubai', AUH: 'Asia/Dubai', DOH: 'Asia/Qatar', IST: 'Europe/Istanbul',
  // 태평양·미주
  GUM: 'Pacific/Guam', SPN: 'Pacific/Saipan', HNL: 'Pacific/Honolulu',
  LAX: 'America/Los_Angeles', SFO: 'America/Los_Angeles', SEA: 'America/Los_Angeles',
  SAN: 'America/Los_Angeles', LAS: 'America/Los_Angeles',
  JFK: 'America/New_York', EWR: 'America/New_York', BOS: 'America/New_York',
  IAD: 'America/New_York', ATL: 'America/New_York', MIA: 'America/New_York',
  ORD: 'America/Chicago', DFW: 'America/Chicago', IAH: 'America/Chicago',
  YVR: 'America/Vancouver', YYZ: 'America/Toronto',
  // 유럽
  LHR: 'Europe/London', CDG: 'Europe/Paris', FRA: 'Europe/Berlin', MUC: 'Europe/Berlin',
  AMS: 'Europe/Amsterdam', FCO: 'Europe/Rome', MAD: 'Europe/Madrid', BCN: 'Europe/Madrid',
  ZRH: 'Europe/Zurich', VIE: 'Europe/Vienna', PRG: 'Europe/Prague', HEL: 'Europe/Helsinki',
  CPH: 'Europe/Copenhagen', ARN: 'Europe/Stockholm', OSL: 'Europe/Oslo',
  // 오세아니아·중앙아시아
  SYD: 'Australia/Sydney', MEL: 'Australia/Melbourne', BNE: 'Australia/Brisbane',
  PER: 'Australia/Perth', AKL: 'Pacific/Auckland',
  VVO: 'Asia/Vladivostok', KHV: 'Asia/Vladivostok', UUS: 'Asia/Sakhalin',
  TAS: 'Asia/Tashkent', ALA: 'Asia/Almaty',
}

// offset: 주어진 유닉스 시각(ms)에서 tz 현지 시각과 UTC의 차이(ms). 서머타임도 반영된다.
function offset(ts: number, tz: string): number {
  // hourCycle h23: 자정을 24시가 아닌 0시로 내려준다
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ts))
  // 원하는 파트의 숫자 값 (없으면 NaN)
  const n = (t: string) => Number(parts.find(p => p.type === t)?.value)
  // tz 현지 시각을 UTC로 착각하고 만든 값 − 실제 UTC = 오프셋
  return Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second')) - Math.floor(ts / 1000) * 1000
}

// localToUtc: 공항 현지 날짜·시각을 유닉스 시각(ms)으로 바꾼다. 형식이 이상하면 null.
function localToUtc(date: string, time: string, tz: string): number | null {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  if (!y || !mo || !d || Number.isNaN(h) || Number.isNaN(mi)) return null
  const local = Date.UTC(y, mo - 1, d, h, mi)
  // 오프셋을 한 번 적용한 뒤 그 시각 기준으로 다시 보정하면 DST 경계에서도 어긋나지 않는다
  const first = local - offset(local, tz)
  return local - offset(first, tz)
}

/** 출발·도착 공항의 시간대를 반영한 비행 시간(분). 알 수 없으면 null. */
export function flightMinutes(f: Flight): number | null {
  const from = AIRPORT_TZ[f.from.trim().toUpperCase()], to = AIRPORT_TZ[f.to.trim().toUpperCase()]
  if (!from || !to) return null
  const dep = localToUtc(f.depDate, f.depTime, from), arr = localToUtc(f.arrDate, f.arrTime, to)
  if (dep == null || arr == null) return null
  const min = Math.round((arr - dep) / 60000)
  // 0 이하(잘못 입력)나 30시간 이상(날짜 실수)은 표시하지 않는다
  return min > 0 && min < 30 * 60 ? min : null
}

/** 비행 시간을 "1시간 45분" 형태로. 알 수 없으면 null. */
export function flightDuration(f: Flight): string | null {
  const min = flightMinutes(f)
  if (!min) return null
  const h = Math.floor(min / 60), m = min % 60
  return h ? (m ? `${h}시간 ${m}분` : `${h}시간`) : `${m}분`
}
