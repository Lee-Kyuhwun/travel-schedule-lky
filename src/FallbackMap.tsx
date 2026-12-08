/**
 * @file FallbackMap.tsx — Google 지도를 쓸 수 없을 때만 띄우는 대체 지도(Leaflet + OpenStreetMap 타일)
 *
 * 역할: 저장된 좌표로 일정 번호 핀·일차별 점선 동선·숙소·검색 결과를 그린다. 지도 검색·장소 클릭 정보는 없다.
 * 의존성: leaflet(이 파일만 사용), `MapView.tsx`(핀 HTML·props 타입). GoogleMap 오류 상태에서 dynamic import 로만 불린다.
 * 데이터 흐름: GoogleMap props → 이 컴포넌트 → 핀 클릭 시 onPin/onStay/onResult 콜백.
 * Java 대응: 같은 인터페이스(MapProps)를 받는 두 번째 뷰 구현. Google 실패라는 조건에서만 생성된다.
 * 학습 문법: useRef 로 외부 라이브러리 객체 보관, useEffect 정리 함수로 지도 해제.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './FallbackMap.css'
import { pinHtml, rpinHtml, stayHtml, type MapProps, type Pin } from './MapView'
import { viewOf } from './logic'
import { popupShift } from './lib/mapFallback'

type Props = Pick<MapProps, 'pins' | 'results' | 'stays' | 'selectedId' | 'selectedResultId' | 'selectedStayId' | 'fitKey' | 'focus' | 'onPin' | 'onResult' | 'onStay' | 'onView' | 'popup'>

// 기존 핀 HTML 을 그대로 쓰는 마커 아이콘. 0×0 기준점에서 CSS(.pin-wrap > *)가 원을 좌표 중심에 맞춘다.
const icon = (html: string) => L.divIcon({ html, className: 'pin-wrap', iconSize: [0, 0] })

export default function FallbackMap(props: Props) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<L.Map | null>(null)
  const layer = useRef<L.LayerGroup | null>(null)
  const latest = useRef(props)
  latest.current = props

  // 지도 생성·해제. OSM 타일 정책상 출처 표기가 필수다.
  useEffect(() => {
    // 확대 버튼은 접근성 검사(target-size)에 걸려 끈다. 휠·핀치·더블클릭과 지도 포커스 후 +/- 키로 확대한다.
    const m = L.map(el.current!, { center: [34.75, 135.6], zoom: 9, zoomControl: false })
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    }).addTo(m)
    map.current = m
    layer.current = L.layerGroup().addTo(m)
    // Google 지도의 idle 과 같은 계약: 이동이 끝날 때마다 보이는 영역을 알린다. 부모는 저장만 하고
    // '이 지역 찾기'·카테고리 검색 때 이 영역으로 DB 를 조회한다(자동 재검색 없음 → 이동↔검색 루프 없음).
    m.on('moveend', () => {
      const b = m.getBounds(), c = m.getCenter()
      latest.current.onView(viewOf({ north: b.getNorth(), south: b.getSouth(), east: b.getEast(), west: b.getWest() }, { lat: c.lat, lng: c.lng }, m.getZoom()))
    })
    return () => { m.remove(); map.current = null; layer.current = null }
  }, [])

  const { pins, results, selectedId, selectedResultId, selectedStayId, fitKey, focus } = props
  const stays = props.stays
  // 마커·동선 다시 그리기
  useEffect(() => {
    const g = layer.current
    if (!g) return
    g.clearLayers()
    const add = (pos: L.LatLngExpression, html: string, title: string, z: number, onClick?: () => void) => {
      const mk = L.marker(pos, { icon: icon(html), title, alt: title, zIndexOffset: z, keyboard: !!onClick, interactive: !!onClick })
      if (onClick) mk.on('click', onClick)
      mk.addTo(g)
    }
    const byDay = new Map<number, Pin[]>()
    pins.forEach(p => byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]))
    byDay.forEach(list => L.polyline(list, { color: list[0].color, weight: 3, dashArray: '2 8', lineCap: 'round', interactive: false }).addTo(g))
    results.forEach(r => add([r.lat, r.lng], rpinHtml(r, r.id === selectedResultId), r.name, r.id === selectedResultId ? 900 : 1, () => latest.current.onResult(r.id)))
    const onStay = latest.current.onStay
    stays?.forEach(s => add([s.lat, s.lng], stayHtml(s.id === selectedStayId), `숙소 · ${s.name}`, s.id === selectedStayId ? 1100 : 600, onStay ? () => onStay(s.id) : undefined))
    pins.forEach(p => add([p.lat, p.lng], pinHtml(p, p.id === selectedId), `${p.day + 1}일차 ${p.n}. ${p.name}`, p.id === selectedId ? 1000 : 100, () => latest.current.onPin(p.id)))
  }, [pins, results, stays, selectedId, selectedResultId, selectedStayId])
  // 누른 마커를 지도 가운데로 옮긴다(Google 지도와 같은 동작). 애니메이션 없이 즉시 옮겨야
  // 뒤이은 카드 맞춤(popupShift)이 옮긴 뒤의 위치로 계산된다(카드가 위쪽 칩 아래로 숨지 않게).
  // 일정 핀과 검색 결과는 따로 본다(남아 있는 일정 핀 선택이 방금 누른 결과를 가리지 않게).
  useEffect(() => {
    const p = pins.find(p => p.id === selectedId)
    if (p) map.current?.panTo([p.lat, p.lng], { animate: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])
  useEffect(() => {
    const r = results.find(r => r.id === selectedResultId)
    if (r) map.current?.panTo([r.lat, r.lng], { animate: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedResultId])

  // 여행·일차가 바뀌면(fitKey) 일정 핀·숙소(없으면 검색 결과)에 맞춘다. Google 지도와 같은 단일 줌 15·최대 16.
  // 사용자가 고른 장소로 이동(focus.hold)한 뒤에는 같은 여행·탭에서 핀이 늘어나도 되돌리지 않는다(Google 지도와 같음).
  const focusedFor = useRef<string | null>(null)
  useEffect(() => {
    const m = map.current
    if (focusedFor.current === fitKey) return
    const points = (pins.length || stays?.length ? [...pins, ...(stays ?? [])] : results).map(p => L.latLng(p.lat, p.lng))
    if (!m || !points.length) return
    if (points.length === 1) m.setView(points[0], 15)
    else m.fitBounds(L.latLngBounds(points), { paddingTopLeft: [40, 100], paddingBottomRight: [40, 56], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, pins.length, stays?.length])

  // 텍스트 검색 등 부모의 이동 요청(focus.key 변경)이 오면 그 좌표들로 이동한다. Google 지도와 같은 줌 규칙.
  useEffect(() => {
    const m = map.current
    const points = focus?.points.map(p => L.latLng(p.lat, p.lng)) ?? []
    if (!m || !points.length) return
    if (focus?.hold) focusedFor.current = fitKey
    if (points.length === 1) m.setView(points[0], 15)
    else m.fitBounds(L.latLngBounds(points), { paddingTopLeft: [40, 100], paddingBottomRight: [40, 56], maxZoom: 16 })
  }, [focus?.key])

  // 선택한 마커 바로 위 작은 카드: Google 지도와 같은 계약(popup prop). 팝업 레이어에 붙여 지도와 함께 움직인다.
  const pop = props.popup
  const [popHost, setPopHost] = useState<HTMLDivElement | null>(null)
  useEffect(() => {
    const m = map.current
    if (!m || !pop) return
    const div = L.DomUtil.create('div', 'map-pop', m.getPanes().popupPane)
    L.DomEvent.disableClickPropagation(div)
    L.DomEvent.disableScrollPropagation(div)
    const place = () => L.DomUtil.setPosition(div, m.latLngToLayerPoint([pop.at.lat, pop.at.lng]))
    place()
    m.on('zoomend viewreset', place)
    setPopHost(div)
    return () => { m.off('zoomend viewreset', place); div.remove(); setPopHost(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pop?.key, pop?.at.lat, pop?.at.lng])
  // 카드 내용(포털)이 그려진 뒤 한 번만: 지도 가장자리·위쪽 검색창 아래로 잘리는 만큼 지도를 민다.
  useEffect(() => {
    const m = map.current
    if (!popHost || !m) return
    const fit = () => {
      const card = popHost.firstElementChild?.getBoundingClientRect(), box = el.current?.getBoundingClientRect()
      if (!card || !box) return
      const [dx, dy] = popupShift(card, box, latest.current.popup?.padTop)
      if (dx || dy) m.panBy([dx, dy])
    }
    const raf = requestAnimationFrame(fit)
    // 선택과 함께 진행 중이던 지도 이동이 끝나면 한 번 더 맞춘다(그 뒤 사용자 이동은 따라가지 않는다).
    m.once('moveend', fit)
    return () => { cancelAnimationFrame(raf); m.off('moveend', fit) }
  }, [popHost])

  return <>
    <div ref={el} className="map-fallback" role="region" aria-label="대체 지도(OpenStreetMap)" />
    {popHost && pop && createPortal(pop.node, popHost)}
  </>
}
