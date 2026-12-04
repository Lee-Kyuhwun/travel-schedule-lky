/**
 * @file TripStatusPanel.tsx — 여행 전·중·후 상태에 맞춘 '지금 필요한 바로가기' 패널
 *
 * 역할: 오늘(목적지 시간대) 기준 여행 상태와 요약(준비물 진행, 오늘 일정 수, 다음 장소, 사올 것 수)을 보여주고
 *       기존 화면으로 이동하는 바로가기만 제공한다. 새 페이지·새 콘텐츠를 만들지 않는다.
 * 의존성: `ui`(Button), `logic`(Trip 타입), `tripPhase`(TripStatus). API·geolocation 호출 없음.
 * 데이터 흐름: TripHome 이 tripStatus() 로 계산한 status 와 기존 콜백(onPlan/onMap/onTools/onShopping/onBack/pickCat)을 넘긴다.
 * 재사용: 기존 TripHome 섹션·카드·하단 내비는 그대로 두고, 이 패널은 위쪽에 요약과 바로가기만 더한다.
 * Java 대응: 상태별 뷰 조각(전략 패턴의 화면판). 데이터는 상위 컨트롤러가 주입한다.
 * 학습 문법: 리터럴 유니온 switch, 조건부 렌더, 구조 분해 props, JSX 배열.
 */

import type { Item, Trip } from './logic'
import type { TripStatus } from './tripPhase'
import { Button } from './ui'

export type TodayStop = {
  id: string
  label: string
  time?: string
  next?: boolean
  onOpen?: () => void
}

type Props = {
  trip: Trip
  status: TripStatus
  /** 상단 요약에서 장소 탐색(추가 시트)을 바로 연다. */
  onAddPlace?: () => void
  /** 여행 중일 때 다음 방문 장소 이름(없으면 버튼을 숨긴다) */
  nextName?: string
  /** 여행 중일 때 오늘 일정 타임라인 미니뷰용 장소 목록(생략 시 trip.days 에서 조립) */
  todayStops?: readonly TodayStop[]
  /** 다음 방문 장소를 지도에서 바로 열기 */
  onNext?: () => void
  onPlan: () => void
  onMap: () => void
  onTools: () => void
  onShopping: () => void
  onBack: () => void
  onGuide: () => void
  onFood: () => void
  onSight: () => void
  onShare?: () => void
}

const PHASE_META: Record<TripStatus['phase'], { chip: string; region: string }> = {
  before: { chip: '여행 전', region: '여행 준비' },
  during: { chip: '여행 중', region: '여행 중 안내' },
  after: { chip: '여행 후', region: '여행 기록' },
  unknown: { chip: '날짜 미정', region: '여행 상태' },
}

export function TripStatusPanel({
  trip, status, nextName, todayStops, onNext, onPlan, onMap, onTools, onShopping, onBack, onGuide, onFood, onSight, onShare, onAddPlace,
}: Props) {
  const meta = PHASE_META[status.phase]
  const totalPlaces = trip.days.flatMap(day => day.filter(item => item.kind === 'place')).length
  const checkDone = trip.checklist.filter(item => item.done).length
  const checkTotal = trip.checklist.length
  const shopping = trip.shopping.length
  const day = status.dayIndex != null ? trip.days[status.dayIndex] : undefined
  const todayPlaceItems = (day ?? []).filter((item): item is Extract<Item, { kind: 'place' }> => item.kind === 'place')
  const todayPlaces = todayPlaceItems.length
  const stops: readonly TodayStop[] = todayStops ?? todayPlaceItems.map(item => {
    const label = item.alias || '장소'
    return { id: item.id, label, time: item.time, next: Boolean(nextName && label === nextName) }
  })

  let headline: string
  let sub: string
  if (status.phase === 'before') {
    headline = `출발까지 D-${status.daysUntil}`
    sub = [`일정 ${totalPlaces}곳`, checkTotal ? `준비물 ${checkDone}/${checkTotal}` : '', trip.flights.length ? `항공 ${trip.flights.length}` : '', trip.stays.length ? `숙소 ${trip.stays.length}` : '']
      .filter(Boolean).join(' · ') || '여행을 준비해 보세요.'
  } else if (status.phase === 'during') {
    headline = `여행 ${(status.dayIndex ?? 0) + 1}일차${status.totalDays ? ` / ${status.totalDays}일` : ''}`
    sub = [todayPlaces ? `오늘 일정 ${todayPlaces}곳` : '', nextName ? `다음: ${nextName}` : '']
      .filter(Boolean).join(' · ') || '일정 화면에서 오늘 갈 곳을 확인해 보세요.'
  } else if (status.phase === 'after') {
    headline = '여행을 마쳤어요'
    sub = [`일정 ${totalPlaces}곳`, shopping ? `사올 것 ${shopping}개` : ''].filter(Boolean).join(' · ')
  } else {
    headline = '여행 날짜를 정해 주세요'
    sub = '출발일과 종료일을 입력하면 준비·여행 중·기록 화면이 맞춰져요.'
  }

  return (
    <section className={'th-status' + (status.phase === 'during' ? ' is-during' : '')} aria-label={meta.region}>
      <div className="th-status-card">
        <div className="th-status-top">
          <span className="th-status-chip">{meta.chip}</span>
          {onShare && <button type="button" className="link th-status-share" onClick={onShare}>공유 링크 복사</button>}
        </div>
        <h2 className="th-status-headline">{headline}</h2>
        <p className="th-status-sub">{sub}</p>
        {status.phase === 'during' && (
          <div className="th-status-timeline" aria-label="오늘의 일정 요약">
            {stops.length > 0 ? (
              <ol className="th-status-stops">
                {stops.slice(0, 4).map((stop, idx) => (
                  <li key={stop.id} className={stop.next ? 'is-next' : undefined}>
                    <span className="th-stop-num">{idx + 1}</span>
                    {stop.time && <time className="th-stop-time">{stop.time}</time>}
                    {stop.onOpen
                      ? <button type="button" className="link th-stop-name" onClick={stop.onOpen}>{stop.label}</button>
                      : <span className="th-stop-name">{stop.label}</span>}
                    {stop.next && <span className="th-stop-badge">다음</span>}
                  </li>
                ))}
                {stops.length > 4 && <li className="th-stop-more">외 {stops.length - 4}곳</li>}
              </ol>
            ) : (
              <p className="th-status-empty">오늘 일정이 비어 있어요. 장소 탐색에서 담아보세요.</p>
            )}
          </div>
        )}
        <div className="th-status-links">
          {status.phase === 'before' && (
            <>
              {onAddPlace && <Button variant="strong" onClick={onAddPlace}>장소 추가</Button>}
              <Button onClick={onPlan}>일정</Button>
              <Button onClick={onTools}>준비물 체크</Button>
              <Button onClick={onGuide}>공항 이동·긴급 정보</Button>
              <Button onClick={onFood}>추천 맛집</Button>
              <Button onClick={onSight}>추천 관광</Button>
            </>
          )}
          {status.phase === 'during' && (
            <>
              {onAddPlace && <Button variant="strong" onClick={onAddPlace}>장소 추가</Button>}
              <Button onClick={onPlan}>일정</Button>
              <Button onClick={onMap}>지도 열기</Button>
              {onNext && nextName && <Button onClick={onNext}>다음 장소 지도</Button>}
              <Button onClick={onShopping}>사올 것 {shopping}</Button>
              <Button onClick={onGuide}>교통·긴급 정보</Button>
            </>
          )}
          {status.phase === 'after' && (
            <>
              <Button variant="strong" onClick={onPlan}>전체 일정 보기</Button>
              <Button onClick={onShopping}>사올 것 {shopping}</Button>
              <Button onClick={onTools}>여행 메모</Button>
              <Button onClick={onBack}>지난 여행 목록</Button>
            </>
          )}
          {status.phase === 'unknown' && (
            <>
              {onAddPlace && <Button variant="strong" onClick={onAddPlace}>장소 추가</Button>}
              <Button onClick={onPlan}>일정</Button>
              <Button onClick={onTools}>준비물 체크</Button>
              <Button onClick={onMap}>지도 열기</Button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
