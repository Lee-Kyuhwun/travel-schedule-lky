/**
 * @file LinkImport.tsx — Google 지도 공유 링크로 장소를 일정에 추가
 *
 * 역할: 링크 입력 → 서버 URL 힌트 → 기존 Place 캐시·API 확인 → 미리보기/후보 선택 → 일차 추가.
 * 의존성: mapsLinkClient.ts, PlaceDetail.tsx, logic.ts(거리·날짜·평점).
 * 데이터 흐름: resolveMapsLink → UiState → PlaceDetail(사진·영업시간) + 일차 선택 → add 콜백.
 * Java 대응: 폼 컨트롤러 + 결과 뷰. Google API는 직접 부르지 않고 places.ts 서비스에 위임한다.
 * 학습 문법: 판별 유니온 상태, async 이벤트 핸들러, 옵셔널 체이닝, 조건부 렌더, key.
 */

import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ParsedMapsLink } from './lib/mapsLink'
import { catOf, fmtDay, fmtDist, distance, hasRating, ratingLabel, type PlaceInfo, type Trip } from './logic'
import { resolveMapsLink } from './mapsLinkClient'
import { PlaceDetail } from './PlaceDetail'

type Ui =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'preview'; place: PlaceInfo; hint: ParsedMapsLink; meta?: string }
  | { kind: 'choose'; places: PlaceInfo[]; hint?: ParsedMapsLink; note?: string }
  | { kind: 'error'; message: string; hint?: ParsedMapsLink }

type Props = {
  trip: Trip
  /** 현재 선택된 일차. 링크를 열었을 때 기본값으로 쓴다. */
  day: number
  /** 실패 시 같은 화면의 기존 검색을 수동 폴백으로 쓴다. */
  search: (q: string) => Promise<PlaceInfo[]>
  /** 장소를 일정에 넣는다. alias 는 사용자가 입력한 경우에만 저장한다. */
  add: (place: PlaceInfo, day: number, alias?: string) => void
  /** 모바일 공유로 넘어온 링크. 있으면 자동 분석한다. */
  initialUrl?: string
  /** 공유 링크를 한 번 소비했음을 부모에게 알린다. */
  onInitialConsumed?: () => void
}

function dayLabel(trip: Trip, i: number): string {
  const date = new Date(trip.start + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + i)
  return `${i + 1}일차 · ${fmtDay(date.toISOString().slice(0, 10))}`
}

function candidateLine(p: PlaceInfo, center?: { lat: number; lng: number }): string {
  const bits = [catOf(p.cat)?.label, p.address].filter(Boolean)
  if (center && p.lat != null && p.lng != null) bits.push(`직선 ${fmtDist(distance(p, center))}`)
  return bits.join(' · ')
}

export function LinkImport({ trip, day, search, add, initialUrl, onInitialConsumed }: Props) {
  const [input, setInput] = useState('')
  const [ui, setUi] = useState<Ui>({ kind: 'idle' })
  const [targetDay, setTargetDay] = useState(Math.min(day, trip.days.length - 1))
  const [alias, setAlias] = useState('')
  const [notice, setNotice] = useState('')
  const autoStarted = useRef<string | undefined>(undefined)

  // 일차 탭을 바꾸면 링크 추가의 기본 일차도 따라간다.
  useEffect(() => { setTargetDay(Math.min(day, trip.days.length - 1)) }, [day, trip.days.length])
  // 다른 장소를 고르면 이전 별칭·안내를 지운다.
  const selected = ui.kind === 'preview' ? ui.place : null
  useEffect(() => { setAlias(''); setNotice('') }, [selected?.id])

  const duplicateDay = selected
    ? trip.days.findIndex(items => items.some(i => i.kind === 'place' && i.placeId === selected.id))
    : -1
  const duplicateTarget = duplicateDay === targetDay

  async function analyzeText(text: string) {
    if (!text.trim()) return
    setUi({ kind: 'loading' })
    setNotice('')
    const r = await resolveMapsLink(text)
    if (r.status === 'resolved') {
      setUi({ kind: 'preview', place: r.place, hint: r.hint, meta: `${r.meta.ms}ms · API ${r.meta.apiCalls}회(추정)${r.meta.cache === 'hit' ? ' · 재사용' : ''}` })
    } else if (r.status === 'ambiguous') {
      const centerOnly = r.hint.lat == null || r.hint.lng == null
      setUi({
        kind: 'choose',
        places: r.candidates,
        hint: r.hint,
        note: centerOnly
          ? '링크에 실제 장소 좌표가 없어 자동 확정하지 않았어요. 주소를 확인하고 하나를 골라 주세요.'
          : '같은 이름의 다른 지점일 수 있어요. 주소를 확인하고 하나를 골라 주세요.',
      })
    } else {
      setUi({ kind: 'error', message: r.message, hint: r.hint })
    }
  }

  function analyze(e: FormEvent) {
    e.preventDefault()
    void analyzeText(input)
  }

  // 모바일 공유로 들어온 링크는 사용자가 다시 누르지 않아도 분석한다.
  useEffect(() => {
    if (!initialUrl) { autoStarted.current = undefined; return }
    if (autoStarted.current === initialUrl) return
    autoStarted.current = initialUrl
    setInput(initialUrl)
    void analyzeText(initialUrl)
    onInitialConsumed?.()
  }, [initialUrl, onInitialConsumed])

  async function manualSearch(q: string, hint?: ParsedMapsLink) {
    const text = q.trim()
    if (text.length < 2) return
    setUi({ kind: 'loading' })
    try {
      const list = await search(text)
      if (list.length) {
        setUi({ kind: 'choose', places: list.slice(0, 6), hint, note: `‘${text}’ 검색 결과예요. 장소를 골라 주세요.` })
      } else {
        setUi({ kind: 'error', message: '검색 결과가 없어요. 장소명이나 주소를 바꿔 검색해 보세요.', hint })
      }
    } catch (e) {
      setUi({ kind: 'error', message: e instanceof Error ? e.message : '검색하지 못했어요.', hint })
    }
  }

  function pick(place: PlaceInfo, hint?: ParsedMapsLink) {
    setUi({ kind: 'preview', place, hint: hint ?? { kind: 'place', sourceUrl: '', resolvedUrl: '' } })
  }

  function submitAdd() {
    if (!selected) return
    if (duplicateTarget) { setNotice('이미 이 일차에 같은 장소가 있어요.'); return }
    add(selected, targetDay, alias.trim() || undefined)
    setNotice(`${targetDay + 1}일차에 추가했어요.`)
  }

  return (
    <section className="link-import" aria-label="구글 지도 링크로 장소 추가">
      <form className="link-import-form" onSubmit={analyze}>
        <div className="link-import-title">
          <b>구글 지도 링크로 추가</b>
          <span className="hint">장소를 연 뒤 공유 → 링크 복사</span>
        </div>
        <div className="link-import-row">
          <input
            type="text"
            inputMode="url"
            value={input}
            onChange={e => setInput(e.target.value)}
            placeholder="https://maps.app.goo.gl/…"
            aria-label="구글 지도 공유 링크"
            autoComplete="off"
            spellCheck={false}
          />
          <button type="submit" className="btn primary" disabled={!input.trim() || ui.kind === 'loading'}>
            {ui.kind === 'loading' ? '분석 중…' : '링크 분석'}
          </button>
        </div>
        <p className="hint">지도 화면·검색 결과·길찾기 링크는 장소로 등록하지 않아요. 링크는 서버에서 확인합니다.</p>
      </form>

      {ui.kind === 'loading' && <p className="empty" role="status">공유 링크에서 장소를 확인하는 중…</p>}

      {ui.kind === 'error' && (
        <div className="link-import-error" role="alert">
          <p>{ui.message}</p>
          <div className="form-actions">
            {ui.hint?.name && (
              <button type="button" className="btn" onClick={() => void manualSearch(ui.hint!.name!, ui.hint)}>
                ‘{ui.hint.name}’으로 직접 검색
              </button>
            )}
            <button type="button" className="btn" onClick={() => { setUi({ kind: 'idle' }); setInput('') }}>다른 링크</button>
          </div>
          <p className="hint">자동 인식이 안 되면 위 검색창에서 장소명을 검색해 직접 추가할 수 있어요.</p>
        </div>
      )}

      {ui.kind === 'choose' && (
        <div className="link-import-choose">
          <p className="link-import-note">{ui.note ?? '장소를 골라 주세요.'}</p>
          <ul className="pick">
            {ui.places.map(p => (
              <li key={p.id}>
                <button type="button" className="pick-row" onClick={() => pick(p, ui.hint)}>
                  <b>{p.name}</b>
                  <small>{candidateLine(p, ui.hint?.lat != null && ui.hint.lng != null ? { lat: ui.hint.lat, lng: ui.hint.lng } : ui.hint?.center)}</small>
                  <small className={'rating' + (hasRating(p) ? '' : ' none')}>{ratingLabel(p)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {ui.kind === 'preview' && (
        <div className="link-import-preview">
          <PlaceDetail place={ui.place} />
          {duplicateDay >= 0 && duplicateDay !== targetDay && (
            <p className="hint">이 장소는 {duplicateDay + 1}일차에도 들어 있어요. 다른 일차에 또 넣을 수는 있지만 동선이 겹칠 수 있어요.</p>
          )}
          <div className="link-import-add">
            <label className="link-import-day">
              <span>추가할 일차</span>
              <select value={targetDay} onChange={e => setTargetDay(Number(e.target.value))} aria-label="추가할 일차">
                {trip.days.map((_, i) => <option key={i} value={i}>{dayLabel(trip, i)}</option>)}
              </select>
            </label>
            <label className="link-import-alias">
              <span>일정에 표시할 이름 (선택)</span>
              <input value={alias} onChange={e => setAlias(e.target.value)} maxLength={80} placeholder="비우면 Google 장소명" />
            </label>
            <button type="button" className="btn strong" disabled={duplicateTarget} onClick={submitAdd}>
              {duplicateTarget ? '이미 이 일차에 있음' : '일정에 추가'}
            </button>
          </div>
          {notice && <p className="link-import-ok" role="status">{notice}</p>}
          <div className="form-actions">
            {ui.hint?.sourceUrl && (
              <a className="link" href={ui.hint.sourceUrl} target="_blank" rel="noreferrer">Google Maps에서 보기</a>
            )}
            <button type="button" className="link" onClick={() => { setUi({ kind: 'idle' }); setInput('') }}>다른 링크 입력</button>
            {ui.meta && <span className="hint">확인 {ui.meta}</span>}
          </div>
        </div>
      )}
    </section>
  )
}
