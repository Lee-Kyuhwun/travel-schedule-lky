/**
 * @file TripRecordSection.tsx — 여행이 끝난 뒤 보는 '여행 기록' 요약 (읽기 전용)
 *
 * 역할: 여행 기간·일차별 등록 일정·경비·구매 완료 상품·메모를 한 카드에 모아 보여준다.
 *       방문 완료·여행 사진은 저장된 값이 없으므로 '기록 없음'으로 밝히고 방문했다고 추정하지 않는다.
 * 의존성: `tripRecord`(순수 요약), `ui`(SectionTitle), `lib/money`(금액 형식), `logic`(fmtDay). API·DB 호출 없음.
 * 데이터 흐름: TripHome → tripRecord(trip, status, state.vault) → 이 컴포넌트(렌더만). 화면 이동은 위 패널이 맡는다.
 * 재사용: 기존 카드(`th-status-card`)·디자인 토큰·`SectionTitle`·계산 함수만 쓴다. 새 저장소·새 내비 없음.
 * 학습 문법: 리스트 map, 조건부 렌더, 구조 분해 props, 접근성(dl/dt/dd·aria-label).
 */

import { fmtDay } from './logic'
import { money, yen } from './lib/money'
import { SectionTitle } from './ui'
import type { TripRecord } from './tripRecord'

export function TripRecordSection({ record }: { record: TripRecord }) {
  return (
    <section className="th-record" aria-label="여행 기록 요약">
      <div className="th-status-card">
        <SectionTitle title="여행 기록" note="여행 뒤 등록한 일정·경비·사올 것을 한눈에 봐요." />
        <dl className="th-record-rows">
          <div><dt>여행 기간</dt><dd>{record.period} · {record.totalDays}일</dd></div>
          <div><dt>등록한 일정</dt><dd>{record.scheduled}곳 · 서로 다른 장소 {record.distinct}곳</dd></div>

          {record.days.length > 0 && (
            <div className="th-record-days">
              <dt>일차별 일정</dt>
              <dd>
                <ul>
                  {record.days.map(day => (
                    <li key={day.index}>
                      <b>{day.index + 1}일차</b>
                      <span>{fmtDay(day.date)}</span>
                      <span>{[day.places ? `${day.places}곳` : '', day.memos ? `메모 ${day.memos}개` : ''].filter(Boolean).join(' · ')}</span>
                      {day.names.length > 0 && (
                        <em>{day.names.slice(0, 3).join(' · ')}{day.names.length > 3 ? ` 외 ${day.names.length - 3}곳` : ''}</em>
                      )}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}

          <div>
            <dt>여행 경비</dt>
            <dd>{record.expenseCount ? `${record.expenseCount}건 · ${record.expenses.map(e => money(e.amount, e.currency)).join(' · ')}` : '기록 없음'}</dd>
          </div>
          <div>
            <dt>사올 것</dt>
            <dd>{record.shoppingTotal ? `${record.shoppingDone}/${record.shoppingTotal}개 구매${record.purchased ? ` · ${yen(record.purchased)}` : ''}` : '기록 없음'}</dd>
          </div>
          <div><dt>여행 메모</dt><dd>{record.memos ? `${record.memos}개` : '기록 없음'}</dd></div>
          {/* 방문 완료·사진은 저장하는 값이 없다. 빈 값을 방문으로 추정하지 않고 '기록 없음'으로 밝힌다. */}
          <div><dt>실제 방문</dt><dd className="muted">기록 없음</dd></div>
          <div><dt>여행 사진</dt><dd className="muted">기록 없음</dd></div>

          {(record.savedOnly > 0 || record.shoppingLeft > 0) && (
            <div>
              <dt>다음 여행 참고</dt>
              <dd>{[record.savedOnly ? `보관함 ${record.savedOnly}곳` : '', record.shoppingLeft ? `사지 않은 사올 것 ${record.shoppingLeft}개` : ''].filter(Boolean).join(' · ')}</dd>
            </div>
          )}
        </dl>
        <p className="hint">방문 완료와 여행 사진은 저장하지 않아 집계하지 않았어요. 위 일정은 등록한 순서 그대로예요.</p>
      </div>
    </section>
  )
}
