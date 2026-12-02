/**
 * @file money.ts — 금액 표시 형식 (순수 함수)
 *
 * 역할: 가계부·사올 것·여행 기록 화면이 같은 규칙으로 금액을 보여주게 한다.
 * 의존성: Intl 내장. DB·API 호출 없음.
 * Java 대응: NumberFormat 유틸(DecimalFormat). 화면마다 형식을 새로 만들지 않는다.
 */

/** 금액을 통화 형식 문자열로 변환한다. 지원하지 않는 통화는 숫자 + 코드로 대체한다. */
export const money = (n: number, currency: string) => {
  try { return new Intl.NumberFormat('ko-KR', { style: 'currency', currency }).format(n) } catch { return `${n.toLocaleString('ko-KR')} ${currency}` }
}

/** 1엔 단위 금액 표시. Intl 의 JPY 표기는 'JP¥'라서 여행 화면에서는 ¥로 통일한다. */
export const yen = (n: number) => `¥${Math.round(n).toLocaleString('ko-KR')}`
