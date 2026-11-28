/**
 * @file OptimizeDialog.tsx — 하루 일정 동선 최적화 모달
 *
 * 역할: 세 가지 목적(최단 거리/최단 시간/추천 동선)과 이동수단·숙소 출발/복귀·장소 고정만
 *       입력받아 optimizer.ts의 순수 계산 결과를 미리보기로 보여준다.
 * 제외: 체류 시간, 예상 대기, 식사·휴식, 하루 여행 가능 시간, 영업시간, 체크인/아웃은
 *       이 화면과 엔진의 비용에 등장하지 않는다.
 * 적용: 사용자가 버튼을 누르기 전에는 Editor의 실제 일정 상태를 바꾸지 않는다.
 */

import { useEffect, useMemo, useState } from 'react'
import { Icon, I, CAT_ICON } from './Cover'
import { catOf, fmtDist, type Item, type LatLng, type PlaceInfo } from './logic'
import { optimizeItinerary, type OptimizeMode, type TransportMode } from './optimizer'

type Props = {
  day: number
  date: string
  items: Item[]
  coord: (it: Item) => LatLng | null
  info: (it: Item) => PlaceInfo | null
  nameOf: (it: Item) => string
  lodging: { name: string; lat: number; lng: number } | null
  onClose: () => void
  onApply: (order: Item[], meta: { mode: OptimizeMode; changed: boolean }) => void
}

const MODES: { id: OptimizeMode; label: string; desc: string }[] = [
  { id: 'recommended', label: '추천 동선', desc: '이동 효율 우선, 음식 연속만 동점 보정' },
  { id: 'distance', label: '최단 거리', desc: '총 이동 거리 최소화' },
  { id: 'time', label: '최단 시간', desc: '총 이동 시간 최소화' },
]

const APPROX_LABEL = {
  'brute-force': '전수 탐색',
  'held-karp': 'Held-Karp DP',
  heuristic: '근사 탐색 (NN + 2-opt + SA)',
} as const

function duration(minutes: number) {
  const total = Math.round(minutes)
  const h = Math.floor(total / 60), m = total % 60
  return h ? `${h}시간${m ? ` ${m}분` : ''}` : `${m}분`
}

const pctLabel = (v: number | null) => (v == null ? '—' : `${v > 0 ? '−' : v < 0 ? '+' : ''}${Math.abs(v)}%`)

export function Optimizer({ day, date, items, coord, info, nameOf, lodging, onClose, onApply }: Props) {
  const [mode, setMode] = useState<OptimizeMode>('recommended')
  const [transport, setTransport] = useState<TransportMode>('mixed')
  const [fromLodging, setFromLodging] = useState(!!lodging)
  const [returnLodging, setReturnLodging] = useState(false)
  const [fixed, setFixed] = useState<Set<string>>(() => new Set())

  // 모달이 열린 동안 배경 스크롤을 막고 ESC로 닫는다.
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])

  const placeItems = items.filter(it => it.kind === 'place' && coord(it))
  const placeCount = placeItems.length

  const result = useMemo(() => {
    if (placeCount < 2) return null
    const start = fromLodging && lodging ? { lat: lodging.lat, lng: lodging.lng } : null
    const end = returnLodging && lodging ? { lat: lodging.lat, lng: lodging.lng } : null
    return optimizeItinerary({
      items,
      coord,
      info,
      name: nameOf,
      lockedIds: [...fixed],
      settings: {
        mode,
        transport,
        route: returnLodging && fromLodging ? 'roundTrip' : 'open',
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        seed: 20261128,
      },
    })
  }, [items, coord, info, nameOf, fixed, mode, transport, fromLodging, returnLodging, lodging, placeCount])

  const apply = () => {
    if (!result) return
    onApply(result.order, { mode, changed: result.changed })
  }

  const toggleFixed = (id: string, checked: boolean) => {
    setFixed(prev => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  return (
    <div className="opt-backdrop" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <section className="opt-panel" role="dialog" aria-modal="true" aria-labelledby="opt-title">
        <header className="opt-head">
          <span className="opt-mark"><Icon d={I.spark} size={22} /></span>
          <div>
            <h2 id="opt-title">동선 최적화</h2>
            <p>{day + 1}일차 · {date} · 장소 {placeCount}곳</p>
          </div>
          <button type="button" className="icon" aria-label="닫기" onClick={onClose}><Icon d={I.close} /></button>
        </header>

        <div className="opt-body">
          <div className="opt-settings">
            <div className="opt-modes" role="group" aria-label="최적화 모드">
              {MODES.map(m => (
                <button key={m.id} type="button" className={'opt-mode' + (mode === m.id ? ' on' : '')} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
                  <b>{m.label}</b><small>{m.desc}</small>
                </button>
              ))}
            </div>
            <p className="hint">체류·대기·식사·영업시간은 계산하지 않고, 장소 순서만 바꿉니다.</p>

            <div className="opt-grid">
              <label className="field">이동 수단
                <select value={transport} onChange={e => setTransport(e.target.value as TransportMode)}>
                  <option value="mixed">혼합 (가까우면 도보)</option>
                  <option value="walk">도보</option>
                  <option value="transit">지하철</option>
                  <option value="bus">버스</option>
                </select>
              </label>
              <div className="opt-weights" style={{ padding: '8px 10px' }}>
                <p className="hint" style={{ margin: 0 }}>장소 카테고리는 추천 모드에서 <b>이동 비용이 같을 때만</b> 사용합니다.</p>
              </div>
              <label className="opt-check">
                <input type="checkbox" checked={fromLodging} disabled={!lodging} onChange={e => {
                  setFromLodging(e.target.checked)
                  if (!e.target.checked) setReturnLodging(false)
                }} />
                <span>숙소에서 출발{lodging ? ` · ${lodging.name}` : ' (숙소 미등록)'}</span>
              </label>
              <label className="opt-check">
                <input type="checkbox" checked={returnLodging} disabled={!lodging || !fromLodging}
                  onChange={e => setReturnLodging(e.target.checked)} />
                <span>숙소로 복귀 (순환 경로){!fromLodging ? ' · 숙소 출발 필요' : ''}</span>
              </label>
            </div>

            <details className="opt-stops" open={placeCount <= 10 ? true : undefined}>
              <summary>장소 고정 <span>{placeCount}곳 · 체크한 장소는 현재 순서 유지</span></summary>
              <div className="opt-stop-list">
                {placeItems.map(it => {
                  if (it.kind !== 'place') return null
                  const p = info(it)
                  const timed = !!it.time
                  return (
                    <div className="opt-stop compact" key={it.id}>
                      <span className="opt-ico">{p?.cat ? <Icon d={CAT_ICON[p.cat]} size={15} /> : <Icon d={I.arrow} size={13} />}</span>
                      <span className="opt-name"><b>{nameOf(it)}</b><small>{p ? catOf(p.cat)?.label ?? '장소' : '장소 정보 없음'}{timed ? ` · ${it.time} 시간 고정` : ''}</small></span>
                      <label className="opt-fixed" title={timed ? '시간이 지정된 장소는 자동 고정됩니다' : '현재 순서를 고정합니다'}>
                        <input type="checkbox" checked={timed || fixed.has(it.id)} disabled={timed}
                          onChange={e => toggleFixed(it.id, e.target.checked)} />
                        고정
                      </label>
                    </div>
                  )
                })}
              </div>
            </details>
          </div>

          <div className="opt-preview">
            {!result ? (
              <p className="empty">좌표가 있는 장소가 2곳 이상 있어야 동선을 계산할 수 있어요.</p>
            ) : (
              <>
                <div className="opt-compare">
                  <div><span>이동 거리</span><b>{fmtDist(result.before.distanceMeters)} → {fmtDist(result.after.distanceMeters)}</b><em className={result.improvement.distancePct != null && result.improvement.distancePct > 0 ? 'good' : ''}>{pctLabel(result.improvement.distancePct)}</em></div>
                  <div><span>이동 시간</span><b>{duration(result.before.travelMinutes)} → {duration(result.after.travelMinutes)}</b><em className={result.improvement.travelPct != null && result.improvement.travelPct > 0 ? 'good' : ''}>{pctLabel(result.improvement.travelPct)}</em></div>
                  <div><span>계산</span><b>{APPROX_LABEL[result.algorithm]}</b><em>{result.exact ? '정확' : '근사'}</em></div>
                </div>

                <p className="opt-estimate">
                  {result.after.estimated
                    ? <>이동 거리·시간은 직선거리와 이동수단 보정으로 계산한 <b>추정값</b>이에요. 실제 경로·영업시간은 반영하지 않습니다.</>
                    : <>제공된 거리 행렬을 사용했어요. 출발지·도착지 방향별 값을 그대로 계산합니다.</>}
                </p>

                <ol className="opt-route">
                  {result.steps.map((s, i) => {
                    const incoming = s.legFromPrevious
                    return (
                      <li key={s.itemId}>
                        <span className={'opt-num' + (s.fixed ? ' fixed' : '')}>{i + 1}</span>
                        <span className="opt-route-main">
                          <b>{s.name}</b>
                          <small>
                            {incoming
                              ? `${fmtDist(incoming.distanceMeters)} · ${duration(incoming.durationMinutes)}${incoming.estimated ? ' 추정' : ' 제공'}`
                              : fromLodging ? '숙소에서 출발' : '여기서 시작'}
                          </small>
                        </span>
                        <span className={'opt-badge' + (incoming ? '' : ' warn')}>
                          {s.fixed ? '고정' : incoming ? (incoming.estimated ? '추정' : '경로') : '출발'}
                        </span>
                      </li>
                    )
                  })}
                </ol>
                {returnLodging && fromLodging && <p className="opt-meta">마지막 장소에서 숙소로 돌아오는 구간까지 계산했어요.</p>}
                {!result.changed && <p className="opt-estimate">{result.exact ? '현재 순서가 이미 최적해예요.' : '현재 순서에서 더 나은 근사해를 찾지 못했어요.'}</p>}

                {result.warnings.length > 0 && <ul className="opt-warn">{result.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
                <p className="opt-meta">
                  {result.evaluations.toLocaleString()}회 평가 · {result.durationMs}ms · {result.after.legs}개 구간 · 외부 API 호출 0회
                  {result.counts.missingCoordinates > 0 ? ` · 좌표 없음 ${result.counts.missingCoordinates}곳 제외` : ''}
                </p>
                {result.matrixStats.missingEdges > 0 && <p className="opt-hard">일부 구간의 경로 데이터가 없어 0으로 대체하지 않고 원래 순서를 유지했어요.</p>}
              </>
            )}
          </div>
        </div>

        <footer className="opt-foot">
          <span className="hint">적용 전에는 일정이 바뀌지 않아요.</span>
          <button type="button" className="btn" onClick={onClose}>취소</button>
          <button type="button" className="btn primary" disabled={!result} onClick={apply}>{result?.changed ? '이 순서 적용' : '현재 순서 적용'}</button>
        </footer>
      </section>
    </div>
  )
}
