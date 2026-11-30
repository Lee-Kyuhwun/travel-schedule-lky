/**
 * @file VectorMap.tsx — MapLibre GL JS + OpenFreeMap 벡터 지도
 *
 * 역할: OpenFreeMap Liberty 스타일(OpenMapTiles 스키마)을 그리면서 기존 FreeMap 의
 *       바깥 계약(`MapProps`, `.fm-pin`, `.fm-poi`, `onView`)을 그대로 유지한다.
 *       지도에 이미 그려진 POI 심볼을 클릭하면 queryRenderedFeatures 로 feature ID 를
 *       읽어 OSM type+id 를 복원하고 `onVectorPoi` 로 부모에 넘긴다.
 * 원칙:
 *  - 일정·숙소·검색 마커는 계속 DOM 레이어로 그려 POI 라벨보다 클릭 우선순위를 높인다.
 *  - 벡터 타일 POI 는 이름·좌표만 확보한다. DB/Provider 조회·등록은 부모/서버가 한다.
 *  - WebGL2 를 못 쓰면 기존 OSM 래스터 FreeMap 으로 폴백해 지도 자체가 사라지지 않게 한다.
 *  - 타일 오류는 console.error 로 흘리지 않고 배경 안내만 남긴다(E2E pageerror 계약).
 *
 * Java 대응: 지도 SDK 어댑터. MapProps 는 DTO, DOM 마커 렌더는 뷰 템플릿,
 * MapLibre Map 은 외부 라이브러리 래퍼다.
 */

'use client'

import { memo, useEffect, useMemo, useRef, useState } from 'react'
import {
  Map as MLMap,
  setWorkerUrl,
  type MapGeoJSONFeature,
  type MapLayerMouseEvent,
} from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { viewOf, type LatLng } from './logic'
import { layoutPoiLabels, markerBox } from './poiLayout'
import { poiLabelLimitForZoom } from './poiDisplay'
import { decodeOsmPoiFeatureId, type VectorPoi } from './poi'
import { Icon, iconOf } from './Cover'
import { FreeMap as RasterFreeMap } from './FreeMap'
import { ME_HTML, clusterHtml, pinHtml, rpinHtml, stayHtml, type MapProps, type Pin, type PoiPin, type RPin, type StayPin } from './MapView'

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty'
const NO_STAYS: StayPin[] = []
const NO_POIS: PoiPin[] = []
const OSAKA: LatLng = { lat: 34.75, lng: 135.6 }
const DEFAULT_ZOOM = 9

// MapLibre worker 는 번들러가 sibling module 을 찾지 못하는 문제를 피하려고 public 정적 파일을 쓴다.
// scripts/copy-maplibre-worker.mjs 가 predev/prebuild 에서 복사한다.
setWorkerUrl('/maplibre/maplibre-gl-worker.mjs')

const webgl2Available = () => {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

const property = (value: unknown, max: number): string | undefined => {
  if (typeof value === 'string') {
    const s = value.trim()
    return s && s.length <= max ? s : undefined
  }
  return undefined
}

/** feature id + 속성에서 안전한 VectorPoi 를 만든다. 식별 불가면 null(자동 등록 금지). */
function featureToVectorPoi(feature: MapGeoJSONFeature, fallback: { lat: number; lng: number }): VectorPoi | null {
  const decoded = decodeOsmPoiFeatureId(feature.id)
  if (!decoded) return null
  const props = feature.properties ?? {}
  const name = property(props['name:ko'], 120)
    ?? property(props['name:ja'], 120)
    ?? property(props.name, 120)
    ?? property(props['name:en'], 120)
  if (!name) return null
  const native = property(props['name:ja'], 120)
  const rawClass = property(props.class, 40) ?? property(props.subclass, 40)
  const rawTag = property(props.subclass, 60)
  // OpenMapTiles class → 앱의 MapPoi.kind. 모르는 class 는 빈 값으로 두고 상세 카드가 추정하지 않는다.
  const kind = rawClass === 'restaurant' || rawClass === 'fast_food' ? 'food'
    : rawClass === 'cafe' ? 'cafe'
      : rawClass === 'bar' || rawClass === 'pub' ? 'bar'
        : /shop|mall|department/.test(rawClass ?? '') ? 'shopping'
          : /attraction|museum|gallery|viewpoint|park|zoo|theme_park|historic/.test(rawClass ?? '') ? 'sight'
            : rawClass === 'lodging' || rawClass === 'hotel' ? 'lodging'
              : ''
  const tag = rawTag ?? rawClass
  const sourceUrl = `https://www.openstreetmap.org/${decoded.osmType}/${decoded.osmId}`
  return {
    osmType: decoded.osmType,
    osmId: decoded.osmId,
    name,
    ...(native && native !== name ? { native } : {}),
    lat: fallback.lat,
    lng: fallback.lng,
    ...(kind ? { kind } : {}),
    ...(tag ? { tag } : {}),
    sourceUrl,
  }
}

function MapCanvas(props: MapProps) {
  const host = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const [map, setMap] = useState<MLMap | null>(null)
  const [ready, setReady] = useState(false)
  const [fallback, setFallback] = useState(false)
  const [styleError, setStyleError] = useState(false)
  const [tick, setTick] = useState(0)
  const latest = useRef(props)
  latest.current = props
  const frame = useRef<number | null>(null)
  const viewTimer = useRef<number | null>(null)
  const poiLayers = useRef<string[]>([])

  useEffect(() => {
    const el = host.current
    if (!el) return
    if (!webgl2Available()) {
      setFallback(true)
      return
    }
    let disposed = false
    let instance: MLMap
    try {
      instance = new MLMap({
        container: el,
        style: STYLE_URL,
        center: [OSAKA.lng, OSAKA.lat],
        zoom: DEFAULT_ZOOM,
        attributionControl: false,
        fadeDuration: 0,
        // 한국어 라벨이 없으면 현지어/영문이 나온다. 타일 자체를 수정하지 않고 그대로 쓴다.
        locale: { 'NavigationControl.ZoomIn': '확대', 'NavigationControl.ZoomOut': '축소' },
      })
    } catch {
      setFallback(true)
      return
    }
    mapRef.current = instance
    // E2E·디버깅에서 실제 렌더된 벡터 feature 를 찾을 수 있게 인스턴스를 컨테이너에 붙인다.
    // 앱 로직은 이 속성을 읽지 않는다.
    ;(el as HTMLElement & { __pinlogMap?: MLMap }).__pinlogMap = instance
    setMap(instance)

    const bump = () => {
      if (frame.current !== null) return
      frame.current = window.requestAnimationFrame(() => {
        frame.current = null
        if (!disposed) setTick(t => t + 1)
      })
    }

    const notifyView = () => {
      if (viewTimer.current) window.clearTimeout(viewTimer.current)
      viewTimer.current = window.setTimeout(() => {
        // isStyleLoaded() 는 벡터 소스 타일이 남아 있으면 false 일 수 있다. 화면 Bounds 는
        // 스타일 로딩과 무관하게 유효하므로 여기서 막지 않는다(초기 POI 로딩 누락 방지).
        if (disposed || !mapRef.current) return
        const center = mapRef.current.getCenter()
        const b = mapRef.current.getBounds()
        const view = viewOf(
          { north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() },
          { lat: center.lat, lng: center.lng },
          mapRef.current.getZoom(),
        )
        latest.current.onView(view)
      }, 150)
    }

    const onLoad = () => {
      if (disposed) return
      setReady(true)
      setStyleError(false)
      const layers = instance.getStyle().layers ?? []
      poiLayers.current = layers
        .filter(layer => layer.type === 'symbol' && 'source-layer' in layer && layer['source-layer'] === 'poi')
        .map(layer => layer.id)
      if (!poiLayers.current.length) {
        // 스타일이 바뀌어 poi source-layer 이름이 달라져도 동작하도록 class 기반 후보를 추가한다.
        poiLayers.current = layers
          .filter(layer => layer.type === 'symbol' && /poi|place/i.test(layer.id))
          .map(layer => layer.id)
      }
      notifyView()
      bump()
    }

    const onClick = (event: MapLayerMouseEvent) => {
      const current = mapRef.current
      if (!current || !poiLayers.current.length) return
      const existing = poiLayers.current.filter(id => current.getLayer(id))
      if (!existing.length) return
      let features: MapGeoJSONFeature[] = []
      try {
        features = current.queryRenderedFeatures(event.point, { layers: existing })
      } catch {
        return
      }
      const feature = features.find(f => f.layer && (f.geometry?.type === 'Point' || f.geometry?.type === 'MultiPoint'))
      if (!feature) return
      const vector = featureToVectorPoi(feature, { lat: event.lngLat.lat, lng: event.lngLat.lng })
      if (vector) latest.current.onVectorPoi?.(vector)
    }

    const onError = () => {
      // MapLibre 는 리스너가 없으면 error 를 console.error 로 보낸다. 여기서 삼키고
      // 스타일 로딩 전 오류가 반복될 때만 배경 안내를 띄운다.
      if (!disposed && !instance.isStyleLoaded()) setStyleError(true)
    }

    instance.on('load', onLoad)
    instance.on('move', bump)
    instance.on('zoom', bump)
    instance.on('resize', bump)
    instance.on('moveend', notifyView)
    instance.on('click', onClick)
    instance.on('error', onError)

    return () => {
      disposed = true
      if (frame.current !== null) window.cancelAnimationFrame(frame.current)
      if (viewTimer.current) window.clearTimeout(viewTimer.current)
      instance.remove()
      delete (el as HTMLElement & { __pinlogMap?: MLMap }).__pinlogMap
      mapRef.current = null
    }
  }, [])

  // MapLibre 가 준비된 뒤에만 카메라를 맞춘다. 접기/펼치기(크기 변경)는 카메라를 유지한다.
  const { pins, results, selectedId, selectedResultId, fitKey, focus, me, cluster } = props
  const stays = props.stays ?? NO_STAYS
  const pois = props.pois ?? NO_POIS
  const selectedPoiKey = props.selectedPoiKey ?? null
  const stayKey = stays.map(s => `${s.lat},${s.lng}`).join('|')

  useEffect(() => {
    if (!map || !ready) return
    if (!pins.length && !stays.length) return
    if (pins.length + stays.length === 1) {
      const only = pins[0] ?? stays[0]
      map.jumpTo({ center: [only.lng, only.lat], zoom: 15 })
      return
    }
    const all = [...pins, ...stays]
    const b = all.reduce(
      (box, p) => ({
        west: Math.min(box.west, p.lng),
        east: Math.max(box.east, p.lng),
        south: Math.min(box.south, p.lat),
        north: Math.max(box.north, p.lat),
      }),
      { west: all[0].lng, east: all[0].lng, south: all[0].lat, north: all[0].lat },
    )
    map.fitBounds([[b.west, b.south], [b.east, b.north]], {
      padding: { top: 92, bottom: 58, left: 36, right: 36 },
      maxZoom: 16,
      duration: 0,
    })
  }, [map, ready, fitKey, pins, stays, stayKey]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!map || !ready || !focus) return
    if (focus.points.length === 1) {
      map.jumpTo({ center: [focus.points[0].lng, focus.points[0].lat], zoom: 15 })
    } else if (focus.points.length > 1) {
      const lngs = focus.points.map(p => p.lng)
      const lats = focus.points.map(p => p.lat)
      map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], {
        padding: { top: 92, bottom: 58, left: 36, right: 36 },
        maxZoom: 16,
        duration: 0,
      })
    }
  }, [map, ready, focus?.key]) // eslint-disable-line react-hooks/exhaustive-deps

  // 선택한 일정/검색 핀이 화면 밖이면 그쪽으로 중심만 옮긴다(확대는 유지).
  useEffect(() => {
    if (!map || !ready) return
    const p = pins.find(x => x.id === selectedId) ?? results.find(x => x.id === selectedResultId)
    if (!p) return
    const b = map.getBounds()
    if (!b.contains([p.lng, p.lat])) map.panTo([p.lng, p.lat])
  }, [map, ready, selectedId, selectedResultId]) // eslint-disable-line react-hooks/exhaustive-deps

  const screenOf = (p: LatLng) => {
    const current = mapRef.current
    if (!current) return { x: 0, y: 0 }
    const at = current.project([p.lng, p.lat])
    return { x: at.x, y: at.y }
  }

  const size = map ? { w: map.getContainer().clientWidth, h: map.getContainer().clientHeight } : { w: 0, h: 0 }
  const zoom = map?.getZoom() ?? DEFAULT_ZOOM
  // tick 은 지도 이동 프레임을 반영해 project 결과를 다시 그리게 한다.
  const layout = useMemo(() => ({ screen: screenOf }), [map, tick]) // eslint-disable-line react-hooks/exhaustive-deps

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
    return layoutPoiLabels(items, { w: size.w, h: size.h }, obstacles, poiLabelLimitForZoom(zoom))
  }, [pois, selectedPoiKey, layout, pins, results, stays, size.w, size.h, zoom])

  const lines = useMemo(() => {
    const byDay = new Map<number, Pin[]>()
    pins.forEach(p => byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]))
    return [...byDay.values()].filter(list => list.length > 1).map(list => ({
      color: list[0].color,
      points: list.map(p => { const q = layout.screen(p); return `${q.x},${q.y}` }).join(' '),
    }))
  }, [pins, layout])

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

  const marker = (id: string, p: LatLng, html: string, title: string, z: number, onClick: () => void) => {
    const at = layout.screen(p)
    return (
      <button key={id} type="button" className="fm-pin" style={{ left: at.x, top: at.y, zIndex: z }} title={title} aria-label={title}
        onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); onClick() }}>
        <span dangerouslySetInnerHTML={{ __html: html }} />
      </button>
    )
  }

  if (fallback) return <RasterFreeMap {...props} />

  return (
    <div className="map">
      <div ref={host} className="map-canvas freemap" role="application" aria-label="일정 지도">
        <svg className="freemap-lines" width={size.w} height={size.h} aria-hidden="true">
          {lines.map((l, i) => <polyline key={i} points={l.points} fill="none" stroke={l.color} strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" opacity="0.85" />)}
        </svg>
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
            return marker(`cluster-${i}`, c, clusterHtml(list.length), `${list.length} 곳`, 700, () => {
              map?.jumpTo({ center: [c.lng, c.lat], zoom: Math.min(zoom + 2, 18) })
            })
          })
          : results.map(r => marker(r.id, r, rpinHtml(r, r.id === selectedResultId), r.name, r.id === selectedResultId ? 900 : 1, () => latest.current.onResult(r.id)))}
        {stays.map(s => marker(`stay-${s.id}`, s, stayHtml(s.id === props.selectedStayId), `숙소 · ${s.name}`, s.id === props.selectedStayId ? 1100 : 600,
          () => latest.current.onStay?.(s.id)))}
        {pins.map(p => marker(`pin-${p.id}`, p, pinHtml(p, p.id === selectedId), `${p.day + 1}일차 ${p.n}. ${p.name}`, p.id === selectedId ? 1000 : 100,
          () => latest.current.onPin(p.id)))}
        {me && marker('me', me, ME_HTML, '내 위치', 50, () => {})}
        <div className="freemap-zoom">
          <button type="button" onClick={() => map?.zoomIn()} aria-label="지도 확대">+</button>
          <button type="button" onClick={() => map?.zoomOut()} aria-label="지도 축소">−</button>
        </div>
        <div className="freemap-attr">
          <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>
          <span>·</span>
          <a href="https://openmaptiles.org" target="_blank" rel="noreferrer">OpenMapTiles</a>
          <span>· © OpenStreetMap</span>
        </div>
      </div>
      {styleError && !ready && <p className="freemap-note" role="status">지도 배경을 불러오지 못했어요. 저장한 장소 마커는 그대로 표시됩니다.</p>}
    </div>
  )
}

export const VectorMap = memo(MapCanvas)
