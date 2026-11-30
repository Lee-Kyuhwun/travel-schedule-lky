/**
 * @file FreeMap.tsx — Google SDK 없이 저장 핀을 그리는 OSM 래스터 지도
 *
 * 역할: Web Mercator 투영으로 OSM 타일을 그리고, 일정·숙소·탐색 결과 마커와 일차별 점선을 그린다.
 *       Google Places 한도·키·스크립트 장애와 무관하게 좌표가 있는 저장 장소는 항상 표시한다.
 * 의존성: `MapView.tsx`의 props/핀 HTML, `logic.ts`의 viewOf. 지도 SDK 의존성은 없다.
 * 데이터 흐름: props → 투영 → 타일/마커 DOM → 드래그·휠·클릭 → 부모 콜백. GoogleMap 과 같은 계약.
 * Java 대응: 지도 SDK 를 대체하는 경량 뷰. `useRef` 는 드래그 상태 필드, `useMemo` 는 파생 계산이다.
 * 타일 장애와 Places 한도는 별개다. 배경 타일이 실패해도 마커 레이어는 그대로 남긴다.
 */

import { memo, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { viewOf, type LatLng } from './logic'
import { layoutPoiLabels, markerBox } from './poiLayout'
import { Icon, iconOf } from './Cover'
import { ME_HTML, clusterHtml, pinHtml, rpinHtml, stayHtml, type MapProps, type Pin, type PoiPin, type RPin, type StayPin } from './MapView'

const TILE = 256
const NO_STAYS: StayPin[] = []
const NO_POIS: PoiPin[] = []
const OSAKA: LatLng = { lat: 34.75, lng: 135.6 }

/** Web Mercator: 위경도 → 전 세계 픽셀 좌표. 지도 타일 번호 계산의 기준이다. */
export function project(p: LatLng, zoom: number): { x: number; y: number } {
  const scale = TILE * 2 ** zoom
  const sin = Math.sin((p.lat * Math.PI) / 180)
  return {
    x: ((p.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  }
}

/** 전 세계 픽셀 좌표 → 위경도. 드래그한 중심을 다시 좌표로 바꿀 때 쓴다. */
export function unproject(x: number, y: number, zoom: number): LatLng {
  const scale = TILE * 2 ** zoom
  const lng = (x / scale) * 360 - 180
  const n = Math.PI - (2 * Math.PI * y) / scale
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng }
}

/** 여러 좌표가 화면에 들어오는 중심·줌. 핀 하나면 확대하고, 없으면 기존 중심을 유지한다. */
export function fitView(points: LatLng[], width: number, height: number, fallback: LatLng, fallbackZoom: number): { center: LatLng; zoom: number } {
  if (!points.length || !width || !height) return { center: fallback, zoom: fallbackZoom }
  if (points.length === 1) return { center: points[0], zoom: 15 }
  const lats = points.map(p => p.lat)
  const lngs = points.map(p => p.lng)
  const center = { lat: (Math.min(...lats) + Math.max(...lats)) / 2, lng: (Math.min(...lngs) + Math.max(...lngs)) / 2 }
  // 여백을 뺀 영역에 경계가 들어가는 최대 줌을 구한다.
  let zoom = 18
  for (const lng of lngs) {
    const px = Math.abs(project({ lat: center.lat, lng }, 18).x - project(center, 18).x)
    if (px > 0) zoom = Math.min(zoom, Math.log2((width * 0.8) / px) + 18)
  }
  for (const lat of lats) {
    const py = Math.abs(project({ lat, lng: center.lng }, 18).y - project(center, 18).y)
    if (py > 0) zoom = Math.min(zoom, Math.log2((height * 0.65) / py) + 18)
  }
  return { center, zoom: Math.min(Math.max(Math.floor(zoom), 3), 16) }
}

type Pt = { x: number; y: number }

function MapCanvas(props: MapProps) {
  const host = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [center, setCenter] = useState<LatLng>(OSAKA)
  const [zoom, setZoom] = useState(9)
  const [tileError, setTileError] = useState(false)
  const drag = useRef<{ x: number; y: number; center: LatLng } | null>(null)
  const tileStats = useRef({ ok: 0, fail: 0 })
  const latest = useRef(props)
  latest.current = props

  // 컨테이너 크기(폴더블 접기·펼치기, 시트 열기)를 관찰한다. 중심·줌은 유지한다.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  // React 의 wheel 은 passive 로 붙어 preventDefault 가 무시될 수 있다. 지도에서만 직접 막는다.
  useEffect(() => {
    const el = host.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      tileStats.current = { ok: 0, fail: 0 }
      setTileError(false)
      setZoom(z => Math.min(18, Math.max(3, z + (e.deltaY < 0 ? 1 : -1))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])

  const { pins, results, selectedId, selectedResultId, fitKey, focus, me, cluster } = props
  const stays = props.stays ?? NO_STAYS
  const pois = props.pois ?? NO_POIS
  const selectedPoiKey = props.selectedPoiKey ?? null
  const ready = size.w > 0 && size.h > 0
  const stayKey = stays.map(s => `${s.lat},${s.lng}`).join('|')

  // 일정/숙소 추가·여행/일차 변경 때만 맞춘다. 크기 변경(접기)은 카메라를 유지한다.
  useEffect(() => {
    if (!ready) return
    const v = fitView([...pins, ...stays], size.w, size.h, center, zoom)
    setCenter(v.center)
    setZoom(v.zoom)
  }, [ready, fitKey, pins.length, stayKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // 검색·내 위치 등 명시적 카메라 요청.
  useEffect(() => {
    if (!ready || !focus) return
    const v = fitView(focus.points, size.w, size.h, center, zoom)
    setCenter(v.center)
    setZoom(v.zoom)
  }, [ready, focus?.key]) // eslint-disable-line react-hooks/exhaustive-deps

  // 투영 결과는 중심·줌·크기가 바뀔 때만 다시 계산한다.
  const layout = useMemo(() => {
    const topLeft = {
      x: project(center, zoom).x - size.w / 2,
      y: project(center, zoom).y - size.h / 2,
    }
    const screen = (p: LatLng): Pt => {
      const q = project(p, zoom)
      return { x: q.x - topLeft.x, y: q.y - topLeft.y }
    }
    const n = 2 ** zoom
    const tiles: { key: string; url: string; left: number; top: number }[] = []
    const x0 = Math.floor(topLeft.x / TILE)
    const x1 = Math.floor((topLeft.x + size.w) / TILE)
    const y0 = Math.floor(topLeft.y / TILE)
    const y1 = Math.floor((topLeft.y + size.h) / TILE)
    for (let y = y0; y <= y1; y += 1) {
      if (y < 0 || y >= n) continue
      for (let x = x0; x <= x1; x += 1) {
        const wrapped = ((x % n) + n) % n
        tiles.push({
          key: `${zoom}/${wrapped}/${y}@${x}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrapped}/${y}.png`,
          left: x * TILE - topLeft.x,
          top: y * TILE - topLeft.y,
        })
      }
    }
    return { screen, tiles }
  }, [center, zoom, size.w, size.h])

  // POI 라벨을 충돌 없이 배치한다. 일정·검색·숙소 마커 자리는 비워 두고,
  // 선택한 POI 를 가장 먼저 놓아 항상 클릭 가능하게 한다.
  const poiLabels = useMemo(() => {
    const selected = pois.find(p => p.key === selectedPoiKey)
    const ordered = selected ? [selected, ...pois.filter(p => p.key !== selected.key)] : pois
    const items = ordered.map(p => {
      const at = layout.screen(p)
      return { poi: p, key: p.key, name: p.name, x: at.x, y: at.y }
    })
    const obstacles = [...pins, ...results, ...stays].map(p => {
      const at = layout.screen(p)
      return markerBox(at.x, at.y)
    })
    return layoutPoiLabels(items, { w: size.w, h: size.h }, obstacles)
  }, [pois, selectedPoiKey, layout, pins, results, stays, size.w, size.h])

  // 보이는 영역을 부모에 알린다. 잦은 상태 갱신을 줄이려고 150ms 합친다.
  useEffect(() => {
    if (!ready) return
    const timer = window.setTimeout(() => {
      const a = unproject(project(center, zoom).x - size.w / 2, project(center, zoom).y - size.h / 2, zoom)
      const b = unproject(project(center, zoom).x + size.w / 2, project(center, zoom).y + size.h / 2, zoom)
      latest.current.onView(viewOf({ north: a.lat, south: b.lat, west: a.lng, east: b.lng }, center))
    }, 150)
    return () => window.clearTimeout(timer)
  }, [center, zoom, ready, size.w, size.h])

  // 선택 핀이 화면 밖이면 중심을 그쪽으로 옮긴다.
  useEffect(() => {
    const p = pins.find(x => x.id === selectedId) ?? results.find(x => x.id === selectedResultId)
    if (!p || !ready) return
    const q = layout.screen(p)
    if (q.x < 24 || q.x > size.w - 24 || q.y < 24 || q.y > size.h - 24) setCenter(p)
  }, [selectedId, selectedResultId, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, center }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const base = project(d.center, zoom)
    setCenter(unproject(base.x - (e.clientX - d.x), base.y - (e.clientY - d.y), zoom))
  }
  const endDrag = () => { drag.current = null }

  const marker = (id: string, p: LatLng, html: string, title: string, z: number, onClick: () => void) => {
    const at = layout.screen(p)
    return (
      <button key={id} type="button" className="fm-pin" style={{ left: at.x, top: at.y, zIndex: z }} title={title} aria-label={title}
        onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onClick() }}>
        <span dangerouslySetInnerHTML={{ __html: html }} />
      </button>
    )
  }

  // 일차별 점선: 핀과 같은 좌표를 이어 동선을 보여준다.
  const lines = useMemo(() => {
    const byDay = new Map<number, Pin[]>()
    pins.forEach(p => byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]))
    return [...byDay.values()].filter(list => list.length > 1).map(list => ({
      color: list[0].color,
      points: list.map(p => { const q = layout.screen(p); return `${q.x},${q.y}` }).join(' '),
    }))
  }, [pins, layout])

  // 결과 클러스터: Google 구현과 같은 칸 크기 규칙을 써서 확대하면 자연스럽게 풀린다.
  const clusters = useMemo(() => {
    if (!cluster || results.length < 2) return null
    const cell = 112.5 / 2 ** Math.max(zoom, 1)
    const groups = new Map<string, RPin[]>()
    results.forEach(r => {
      const key = `${Math.floor(r.lat / cell)}:${Math.floor(r.lng / cell)}`
      groups.set(key, [...(groups.get(key) ?? []), r])
    })
    return [...groups.values()]
  }, [cluster, results, zoom])

  const onTile = (ok: boolean) => {
    tileStats.current[ok ? 'ok' : 'fail'] += 1
    if (tileStats.current.ok > 0) setTileError(false)
    else if (tileStats.current.fail >= 3) setTileError(true)
  }

  return (
    <div className="map">
      <div ref={host} className="map-canvas freemap" role="application" aria-label="일정 지도"
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        <div className="freemap-tiles" aria-hidden="true">
          {layout.tiles.map(t => (
            <img key={t.key} src={t.url} alt="" draggable={false} loading="eager"
              style={{ left: t.left, top: t.top }} onLoad={() => onTile(true)} onError={() => onTile(false)} />
          ))}
        </div>
        <svg className="freemap-lines" width={size.w} height={size.h} aria-hidden="true">
          {lines.map((l, i) => <polyline key={i} points={l.points} fill="none" stroke={l.color} strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" opacity="0.85" />)}
        </svg>
        {/* 기본 POI 레이어: OSM 타일 픽셀 대신 DB 카탈로그를 클릭 가능한 라벨로 그린다.
            라벨은 충돌 없는 위치에만 그리고(최대 20개), 일정 핀(100+)보다 낮은 z 로 둔다. */}
        {poiLabels.map(({ item, left, top }) => {
          const on = item.poi.key === selectedPoiKey
          return (
            <span key={item.poi.key}>
              <span className="fm-poi-anchor" style={{ left: item.x, top: item.y }} aria-hidden="true" />
              <button type="button" className={`fm-poi${on ? ' on' : ''}`}
                style={{ left, top, zIndex: on ? 300 : 30 }}
                title={`지도 장소 · ${item.name}`} aria-label={`지도 장소 ${item.name}`} aria-pressed={on}
                onPointerDown={e => e.stopPropagation()}
                onClick={e => { e.stopPropagation(); latest.current.onPoi?.(item.poi.key) }}>
                <span className="fm-poi-ic"><Icon d={iconOf(item.poi)} size={12} /></span>
                <span className="fm-poi-name">{item.name}</span>
              </button>
            </span>
          )
        })}
        {clusters
          ? clusters.map((list, i) => {
            if (list.length === 1) {
              const r = list[0]
              return marker(r.id, r, rpinHtml(r, r.id === selectedResultId), r.name, r.id === selectedResultId ? 900 : 1, () => latest.current.onResult(r.id))
            }
            const c = { lat: list.reduce((s, p) => s + p.lat, 0) / list.length, lng: list.reduce((s, p) => s + p.lng, 0) / list.length }
            return marker(`cluster-${i}`, c, clusterHtml(list.length), `${list.length} 곳`, 700, () => { setCenter(c); setZoom(z => Math.min(z + 2, 18)) })
          })
          : results.map(r => marker(r.id, r, rpinHtml(r, r.id === selectedResultId), r.name, r.id === selectedResultId ? 900 : 1, () => latest.current.onResult(r.id)))}
        {stays.map(s => marker(`stay-${s.id}`, s, stayHtml(s.id === props.selectedStayId), `숙소 · ${s.name}`, s.id === props.selectedStayId ? 1100 : 600,
          () => latest.current.onStay?.(s.id)))}
        {pins.map(p => marker(`pin-${p.id}`, p, pinHtml(p, p.id === selectedId), `${p.day + 1}일차 ${p.n}. ${p.name}`, p.id === selectedId ? 1000 : 100,
          () => latest.current.onPin(p.id)))}
        {me && marker('me', me, ME_HTML, '내 위치', 50, () => {})}
        <div className="freemap-zoom" onPointerDown={e => e.stopPropagation()}>
          <button type="button" onClick={() => { tileStats.current = { ok: 0, fail: 0 }; setZoom(z => Math.min(18, z + 1)) }} aria-label="지도 확대">+</button>
          <button type="button" onClick={() => { tileStats.current = { ok: 0, fail: 0 }; setZoom(z => Math.max(3, z - 1)) }} aria-label="지도 축소">−</button>
        </div>
        <div className="freemap-attr">
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" onPointerDown={e => e.stopPropagation()}>© OpenStreetMap</a>
          <span>Google 없이 표시</span>
        </div>
      </div>
      {/* 타일 장애는 Places 한도와 별개다. 마커는 그대로 두고 배경만 실패했음을 알린다. */}
      {tileError && <p className="freemap-note" role="status">지도 배경을 불러오지 못했어요. 저장한 장소 마커는 그대로 표시됩니다.</p>}
    </div>
  )
}

export const FreeMap = memo(MapCanvas)