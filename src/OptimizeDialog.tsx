/**
 * @file OptimizeDialog.tsx — 하루 일정 동선 최적화 모달
 *
 * 역할: 세 가지 목적(최단 거리/최단 시간/추천 동선)과 이동수단·숙소 출발/복귀·장소 고정만
 *       입력받아 optimizer.ts의 순수 계산 결과를 미리보기로 보여준다.
 * 제외: 체류 시간, 예상 대기, 식사·휴식, 하루 여행 가능 시간, 영업시간, 체크인/아웃은
 *       이 화면과 엔진의 비용에 등장하지 않는다.
 * 적용: 사용자가 버튼을 누르기 전에는 Editor의 실제 일정 상태를 바꾸지 않는다.
 */

import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { Icon, I, CAT_ICON } from './Cover'
import { catOf, evenOut, fmtDist, spreadPoints, type Item, type LatLng, type PlaceInfo } from './logic'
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

/**
 * 기존 순서(점선)와 새 순서(실선)를 같은 축척의 작은 지도 그림으로 겹쳐 보여 준다.
 * 새 동선은 선이 그려지면서 번호 점이 방문 순서대로 나타난다. 모드·설정이 바뀌거나 '다시 보기'를 누르면 다시 재생한다.
 * 위경도를 직사각형 투영(경도에 cos(위도) 보정)으로만 그리므로 지도 타일·외부 API 를 쓰지 않는다.
 */
function RouteMotion({ before, after, start, roundTrip, play }: {
  before: LatLng[]; after: { p: LatLng; moved: boolean }[]; start: LatLng | null; roundTrip: boolean; play: string
}) {
  const W = 320, H = 170, PAD = 16
  // 축척은 장소들로만 맞춘다. 멀리 있는 숙소(공항 근처 등)까지 넣으면 장소가 한 점으로 뭉친다 → 숙소는 테두리에 붙여 방향만 보인다.
  const all = before
  const k = Math.cos((all.reduce((a, p) => a + p.lat, 0) / all.length) * Math.PI / 180)
  const xs = all.map(p => p.lng * k), ys = all.map(p => p.lat)
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const scale = Math.min((W - PAD * 2) / (x1 - x0 || 1e-9), (H - PAD * 2) / (y1 - y0 || 1e-9))
  // 가운데 정렬: 남는 폭·높이를 반으로 나눠 여백에 더한다
  const ox = (W - (x1 - x0) * scale) / 2, oy = (H - (y1 - y0) * scale) / 2
  const clamp = (v: number, max: number) => Math.min(max - 6, Math.max(6, v))
  const raw = (p: LatLng) => [clamp(ox + (p.lng * k - x0) * scale, W), clamp(H - oy - (p.lat - y0) * scale, H)] as const
  // 실제로 붙어 있는 장소도 번호가 겹치지 않게 점 사이를 최소 34px 벌린다 (지도가 아니라 순서를 읽는 그림이라 위치는 근사).
  // before·after·start 는 같은 좌표 객체를 공유하므로 객체를 키로 벌린 위치를 찾는다.
  const pts = start ? [...before, start] : before
  // 한쪽에 뭉친 장소를 순위로 그림 전체에 펼친 뒤(상대 방향 유지), 남은 겹침을 밀어낸다.
  const spread = spreadPoints(evenOut(pts.map(raw), W, H, PAD), 34, W, H, PAD)
  const pos = new Map(pts.map((p, i) => [p, spread[i]]))
  const xy = (p: LatLng) => pos.get(p) ?? raw(p)
  const line = (ps: LatLng[]) => ps.map(p => xy(p).join(',')).join(' ')
  const head = start ? [start] : []
  const tail = start && roundTrip ? [start] : []
  const n = after.length
  return (
    <figure className="opt-motion">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`기존 동선(점선)과 새 동선(실선) 비교, 장소 ${n}곳`}>
        <polyline className="opt-motion-before" points={line([...head, ...before, ...tail])} />
        <polyline key={play} className="opt-motion-after" pathLength={1} points={line([...head, ...after.map(a => a.p), ...tail])} />
        {start && <rect className="opt-motion-home" x={xy(start)[0] - 6} y={xy(start)[1] - 6} width={12} height={12} rx={3} />}
        {after.map((a, i) => {
          const [x, y] = xy(a.p)
          return (
            <g key={play + i} className={'opt-motion-dot' + (a.moved ? ' moved' : '')} style={{ animationDelay: `${(i + 1) / (n + 1) * 1.2}s` }}>
              <circle cx={x} cy={y} r={9} />
              <text x={x} y={y}>{i + 1}</text>
            </g>
          )
        })}
      </svg>
      <figcaption><span className="opt-key before" />기존 순서 <span className="opt-key after" />새 순서 <span className="opt-key moved" />순서가 바뀐 곳</figcaption>
    </figure>
  )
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
  // 애니메이션: 목록 행이 직전 순서 자리에서 새 자리로 미끄러진다. 처음에는 현재 일정 순서에서 출발한다.
  // 렌더 중 상태 조정(React 공식 패턴)으로 직전 순서를 기억한다 — ref 를 렌더 중에 바꾸지 않는다.
  const [replay, setReplay] = useState(0)

  // 세 기준을 모두 계산해 버튼마다 결과(거리·시간)를 보여 준다. 직선거리 추정에서는 가까운 순서가 곧 빠른 순서라
  // 세 결과가 같은 일정이 많아 "버튼이 동작하지 않는다"로 보였다 → 같으면 같다고 알린다. 계산은 순수 함수·ms 단위.
  const byMode = useMemo(() => {
    if (placeCount < 2) return null
    const start = fromLodging && lodging ? { lat: lodging.lat, lng: lodging.lng } : null
    const end = returnLodging && lodging ? { lat: lodging.lat, lng: lodging.lng } : null
    return MODES.map(m => optimizeItinerary({
      items,
      coord,
      info,
      name: nameOf,
      lockedIds: [...fixed],
      settings: {
        mode: m.id,
        transport,
        route: returnLodging && fromLodging ? 'roundTrip' : 'open',
        ...(start ? { start } : {}),
        ...(end ? { end } : {}),
        seed: 20261128,
      },
    }))
  }, [items, coord, info, nameOf, fixed, transport, fromLodging, returnLodging, lodging, placeCount])
  const result = byMode?.[MODES.findIndex(m => m.id === mode)] ?? null
  const keyOf = (r: NonNullable<typeof result>) => r.steps.map(s => s.itemId).join('|')
  const allSame = !!byMode && byMode.every(r => keyOf(r) === keyOf(byMode[0]))

  const ids = result?.steps.map(s => s.itemId) ?? []
  const orderKey = ids.join('|')
  const [anim, setAnim] = useState(() => ({ key: '', from: placeItems.map(it => it.id), shown: placeItems.map(it => it.id) }))
  if (result && orderKey !== anim.key) setAnim({ key: orderKey, from: anim.shown, shown: ids })
  const original = placeItems.map(it => it.id)
  const byId = new Map(placeItems.map(it => [it.id, coord(it)!]))
  // 순서가 바뀌거나 다시 보기를 누를 때만 재생한다 (같은 순서면 모드를 바꿔도 행이 움직이지 않는다)
  const play = `${orderKey}-${replay}`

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
              {MODES.map((m, i) => {
                const r = byMode?.[i]
                return (
                  <button key={m.id} type="button" className={'opt-mode' + (mode === m.id ? ' on' : '')} aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
                    <b>{m.label}</b><small>{m.desc}</small>
                    {r && <em className="opt-mode-result">{fmtDist(r.after.distanceMeters)} · {duration(r.after.travelMinutes)}</em>}
                  </button>
                )
              })}
            </div>
            {allSame && <p className="opt-same" role="status">이 일정은 세 기준의 최적 순서가 같아요. 가까운 순서가 곧 빠른 순서라서예요. 이동 수단이나 숙소 출발·고정을 바꾸면 달라질 수 있어요.</p>}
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
              <div className="opt-weights opt-note">
                <p className="hint opt-note-text">장소 카테고리는 추천 모드에서 <b>이동 비용이 같을 때만</b> 사용합니다.</p>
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

                <div className="opt-motion-head">
                  <b>동선 변화</b>
                  <button type="button" className="link" onClick={() => { setReplay(r => r + 1); setAnim(a => ({ ...a, from: original })) }}>다시 보기</button>
                </div>
                <RouteMotion
                  before={original.map(id => byId.get(id)!)}
                  after={ids.map((id, i) => ({ p: byId.get(id)!, moved: original.indexOf(id) !== i }))}
                  start={fromLodging && lodging ? lodging : null} roundTrip={fromLodging && returnLodging} play={play} />

                <ol className="opt-route">
                  {result.steps.map((s, i) => {
                    const incoming = s.legFromPrevious
                    const from = anim.from.indexOf(s.itemId)
                    const was = original.indexOf(s.itemId)
                    return (
                      <li key={s.itemId + play} className={from >= 0 && from !== i ? 'opt-moving' : undefined}
                        style={{ '--from': from >= 0 ? from - i : 0 } as CSSProperties}>
                        <span className={'opt-num' + (s.fixed ? ' fixed' : '')}>{i + 1}</span>
                        <span className="opt-route-main">
                          <b>{s.name}{was >= 0 && was !== i && <span className="opt-was"> · 기존 {was + 1}번</span>}</b>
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
