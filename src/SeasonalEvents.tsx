/**
 * @file SeasonalEvents.tsx — 여행 날짜에 맞춘 행사·축제·전시 목록
 *
 * 역할: 여행 기간과 겹치는 행사를 먼저 보여주고, 끝난 행사는 빼고, 일정 미정·다음 해 미발표는
 *       확정처럼 보이지 않게 따로 묶는다. 카드에서 지도 확인·일정 추가·공식 안내 이동을 제공한다.
 * 의존성: `events.ts`(정적 데이터·날짜 판정), `cities.ts`(도시), React만. 외부 API 호출 없음.
 * 데이터 흐름: TripHome 이 도시·여행 기간·오늘·일차 목록과 지도/추가 콜백을 넘긴다.
 * Java 대응: DTO 목록을 조건별로 나눠 그리는 뷰 컴포넌트. 판정 로직은 events.ts 의 static 메서드.
 * 학습 문법: 구조 분해 props, 배열 map/filter, 조건부 렌더, 접근성 속성(aria-label).
 */

import { CITIES } from './cities'
import {
  EVENT_CATEGORY_LABEL, EVENT_CHECKED_AT, EVENT_RESERVATION_LABEL, KANSAI_EVENTS,
  canAddToTrip, eventDayIndex, eventPhase, selectEvents, yearNotice, type KansaiEvent,
} from './events'
import { freshnessSuffix } from './freshness'

type Props = {
  cityId: string
  tripStart: string
  tripEnd: string
  today: string
  dayCount: number
  onMap: (event: KansaiEvent) => void
  onAdd: (event: KansaiEvent, day: number) => void
}

const stateLabel = (event: KansaiEvent, today: string, matched: boolean, tripYear: number): string => {
  if (event.status === 'cancelled') return '취소'
  if (event.status === 'tba') return '일정 미정'
  if (event.status === 'changed') return '일정 변경'
  if (event.annual && event.year < tripYear) return '일정 미발표'
  if (matched) return '여행 기간'
  return eventPhase(event, today) === 'ongoing' ? '진행 중' : '예정'
}

export function SeasonalEvents({ cityId, tripStart, tripEnd, today, dayCount, onMap, onAdd }: Props) {
  const city = CITIES.find(item => item.id === cityId)
  const events = KANSAI_EVENTS.filter(event => event.city === cityId)
  const { matched, other, pending } = selectEvents(events, tripStart, tripEnd, today)
  const tripYear = Number(tripStart.slice(0, 4))
  const total = Math.max(dayCount, 1)

  const card = (event: KansaiEvent, isMatched: boolean) => {
    const dayIndex = eventDayIndex(event, tripStart, tripEnd, total)
    const dayText = `${dayIndex + 1}일차`
    const notice = yearNotice(event, tripYear)
    const addable = canAddToTrip(event, tripStart)
    const fresh = freshnessSuffix({
      kind: 'event', checkedAt: event.checkedAt, sourceKind: 'official', sourceUrl: event.official.url,
      validFrom: event.start ?? null, validUntil: event.end ?? null, today,
    })
    return (
      <article className="ev-card" key={event.id} aria-label={`${event.name} 행사`}>
        <div className="ev-top">
          <span className="ev-tag">{EVENT_CATEGORY_LABEL[event.category]}</span>
          <span className="ev-state">{stateLabel(event, today, isMatched, tripYear)}</span>
        </div>
        <h4>{event.name}</h4>
        {event.nameJa && <p className="ev-ja">{event.nameJa}</p>}
        <dl className="ev-meta">
          <div><dt>기간</dt><dd>{event.periodText}</dd></div>
          <div><dt>장소</dt><dd>{event.venue}</dd></div>
          <div><dt>입장료</dt><dd>{event.admission}</dd></div>
          <div><dt>운영</dt><dd>{event.hours}</dd></div>
          <div><dt>예약</dt><dd>{EVENT_RESERVATION_LABEL[event.reservation]}</dd></div>
        </dl>
        {notice && <p className="ev-note">{notice}</p>}
        {event.note && <p className="ev-note">{event.note}</p>}
        <div className="ev-actions">
          {addable && (
            <button type="button" className="btn" aria-label={`${event.name} ${dayText}에 추가`} onClick={() => onAdd(event, dayIndex)}>
              {dayText}에 추가
            </button>
          )}
          <button type="button" className="btn" aria-label={`${event.name} 지도에서 보기`} onClick={() => onMap(event)}>지도에서 보기</button>
          <a className="btn" href={event.official.url} target="_blank" rel="noreferrer">{event.official.label}</a>
        </div>
        <p className="ev-src">정보 확인일 {event.checkedAt}{fresh}</p>
      </article>
    )
  }

  return (
    <section className="th-section ev-section" aria-label={`${city?.name ?? ''} 행사`}>
      <div className="th-head">
        <h2>여행 날짜에 맞는 행사</h2>
        <span className="hint">{tripStart} ~ {tripEnd}</span>
      </div>
      <p className="hint">
        공식 발표에서 확인한 행사만 담았어요. 여행 기간과 겹치는 행사를 먼저 보여주고, 끝난 행사는 빼요.
        확인일 {EVENT_CHECKED_AT}{freshnessSuffix({ kind: 'event', checkedAt: EVENT_CHECKED_AT, sourceKind: 'official', today })}. 취소·일정 변경은 주최 측 공지로 다시 확인하세요.
      </p>

      {matched.length > 0 && (
        <>
          <h3>여행 기간에 열리는 행사 <span className="hint">{matched.length}</span></h3>
          <div className="ev-list">{matched.map(event => card(event, true))}</div>
        </>
      )}

      {other.length > 0 && (
        <>
          <h3>여행 기간 밖에서 아직 열리는 행사 <span className="hint">{other.length}</span></h3>
          <p className="hint">여행 날짜와 겹치지 않아 일정에는 넣지 않았어요. 날짜를 바꾼다면 참고하세요.</p>
          <div className="ev-list">{other.map(event => card(event, false))}</div>
        </>
      )}

      {pending.length > 0 && (
        <>
          <h3>일정 미정·확인 필요 <span className="hint">{pending.length}</span></h3>
          <p className="hint">공식 일정이 확정되지 않은 행사예요. 확정된 일정으로 표시하지 않았어요.</p>
          <div className="ev-list">{pending.map(event => card(event, false))}</div>
        </>
      )}

      {!matched.length && !other.length && !pending.length && (
        <p className="empty">이 도시에서 확인된 기간 한정 행사가 아직 없어요.</p>
      )}
    </section>
  )
}
