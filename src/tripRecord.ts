/**
 * @file tripRecord.ts — 여행 종료 후 '여행 기록' 요약 (순수 함수)
 *
 * 역할: 기존 여행 데이터(일차별 일정·가계부·사올 것·보관함)만 읽어 기록 요약을 만든다.
 *       여행이 끝난 뒤(after)에만 요약을 만들고, 여행 전·중 화면과 일정 관리에는 관여하지 않는다.
 * 의존성: `logic`(Trip 타입·날짜 계산), `tripPhase`(TripStatus). DB·API·geolocation 호출 없음.
 * 원칙:
 *  - 등록한 일정과 실제 방문을 섞지 않는다. 이 앱은 방문 완료를 저장하지 않으므로 `visited` 는 null.
 *  - 여행 사진도 저장하지 않으므로 `photos` 는 null. 추정해서 채우지 않는다.
 *  - 여행 기록을 새 테이블·새 상태로 복제하지 않는다. 읽어서 계산한 값만 화면에 넘긴다.
 * Java 대응: DTO(record) + 순수 계산 서비스. 새 JPA 엔티티를 만들지 않는다.
 * 학습 문법: 판별 유니온 narrow, for..of 순회, Map 집계, Set 중복 제거, 옵셔널 체이닝, 구조 분해.
 */

import { addDays, dayCount, fmtPeriod, type PlaceRef, type Trip } from './logic.ts'
import type { TripStatus } from './tripPhase.ts'

/** 일차별 등록 일정 (장소와 메모를 따로 센다) */
export type RecordDay = {
  /** 0부터 시작하는 일차 인덱스 (출발일=0) */
  index: number
  /** 그 일차 날짜(YYYY-MM-DD) */
  date: string
  /** 일차에 등록한 장소 항목 수 (같은 장소를 두 번 넣으면 두 번) */
  places: number
  /** 일차에 등록한 메모 항목 수 */
  memos: number
  /** 일차에 등록한 장소 이름(사용자가 입력한 별칭). 별칭이 없는 항목은 세지 않는다 */
  names: string[]
}

/** 통화별 경비 합계 */
export type RecordExpense = { currency: string; amount: number }

export type TripRecord = {
  /** 여행 기간 표시 (예: 2026.12.01 - 12.03) */
  period: string
  /** 날짜 기준 여행 일수 (양 끝 포함) */
  totalDays: number
  /** 일차별 등록 일정 (등록이 있는 일차만, 날짜 순) */
  days: RecordDay[]
  /** 일정에 등록한 장소 항목 수 (중복 포함) */
  scheduled: number
  /** 일정에 등록한 서로 다른 장소 수 (Place ID 기준) */
  distinct: number
  /** 실제 방문 완료한 장소: 저장된 값이 없어 항상 null (방문 추정 금지) */
  visited: null
  /** 통화별 경비 합계 (통화 코드 오름차순) */
  expenses: RecordExpense[]
  /** 경비 항목 수 */
  expenseCount: number
  /** 구매 완료한 사올 것 수 */
  shoppingDone: number
  /** 사올 것 전체 수 */
  shoppingTotal: number
  /** 구매 완료 상품의 전체 금액 합계(JPY). 가격을 입력하지 않은 상품은 더하지 않는다 */
  purchased: number
  /** 여행 메모 수 (일정 메모 + 장소 메모, 빈 메모 제외) */
  memos: number
  /** 여행 사진: 저장된 값이 없어 항상 null (추정 금지) */
  photos: null
  /** 일정에 넣지 않고 보관함에만 둔 장소 수 — 다음 여행 후보 */
  savedOnly: number
  /** 사지 않은 사올 것 수 — 다음 여행 후보 */
  shoppingLeft: number
}

/** 일차 배열에서 장소·메모를 세고 날짜를 붙인다. 등록이 없는 일차는 숨긴다. */
function recordDays(trip: Trip): RecordDay[] {
  const out: RecordDay[] = []
  trip.days.forEach((items, index) => {
    const names: string[] = []
    let places = 0
    let memos = 0
    for (const item of items) {
      // 판별 유니온: kind 로 메모와 장소를 구분한다 (instanceof 대신 판별자 사용)
      if (item.kind === 'memo') {
        if (item.text.trim()) memos++
        continue
      }
      places++
      if (item.alias?.trim()) names.push(item.alias.trim())
    }
    if (!places && !memos) return
    out.push({ index, date: addDays(trip.start, index), places, memos, names })
  })
  return out
}

/**
 * 여행 기록 요약. 여행 후(after)가 아니면 null — 여행 전·중 화면은 이 값을 쓰지 않는다.
 * `vault` 는 일정에 넣지 않고 보관함에만 둔 장소를 세기 위해 받는다(다음 여행 후보).
 */
export function tripRecord(trip: Trip, status: TripStatus, vault: PlaceRef[]): TripRecord | null {
  if (status.phase !== 'after') return null

  // 등록한 장소 항목 수와 서로 다른 Place ID, 메모 수를 한 번의 순회로 센다.
  const ids = new Set<string>()
  let scheduled = 0
  let memos = 0
  for (const items of trip.days) {
    for (const item of items) {
      if (item.kind === 'memo') {
        if (item.text.trim()) memos++
        continue
      }
      scheduled++
      ids.add(item.placeId)
      if (item.memo?.trim()) memos++
    }
  }

  // 가계부는 기존 항목을 통화별로 더한다. 환율 계산·통화 변환은 하지 않는다.
  const totals = new Map<string, number>()
  for (const expense of trip.expenses) totals.set(expense.currency, (totals.get(expense.currency) ?? 0) + expense.amount)
  const expenses = [...totals]
    .map(([currency, amount]) => ({ currency, amount }))
    .sort((a, b) => a.currency.localeCompare(b.currency))

  // 사올 것: 구매 완료만 세고, 가격이 없는 상품은 0을 더한다(금액을 추정하지 않는다).
  const done = trip.shopping.filter(item => item.done)
  const purchased = done.reduce((sum, item) =>
    sum + (typeof item.price === 'number' && Number.isFinite(item.price) ? Math.max(0, Math.round(item.price)) : 0), 0)

  return {
    period: fmtPeriod(trip.start, trip.end),
    totalDays: dayCount(trip.start, trip.end),
    days: recordDays(trip),
    scheduled,
    distinct: ids.size,
    visited: null,
    expenses,
    expenseCount: trip.expenses.length,
    shoppingDone: done.length,
    shoppingTotal: trip.shopping.length,
    purchased,
    memos,
    photos: null,
    savedOnly: vault.filter(ref => !ids.has(ref.placeId)).length,
    shoppingLeft: trip.shopping.length - done.length,
  }
}
