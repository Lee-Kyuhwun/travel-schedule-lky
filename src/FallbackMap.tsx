/**
 * @file FallbackMap.tsx — Google 지도를 쓸 수 없을 때만 띄우는 대체 지도(Leaflet + OpenStreetMap 타일)
 *
 * 역할: 저장된 좌표로 일정 번호 핀·일차별 점선 동선·숙소·검색 결과를 그린다. 지도 검색·장소 클릭 정보는 없다.
 * 의존성: leaflet(이 파일만 사용), `MapView.tsx`(핀 HTML·props 타입). GoogleMap 오류 상태에서 dynamic import 로만 불린다.
 * 데이터 흐름: GoogleMap props → 이 컴포넌트 → 핀 클릭 시 onPin/onStay/onResult 콜백.
 * Java 대응: 같은 인터페이스(MapProps)를 받는 두 번째 뷰 구현. Google 실패라는 조건에서만 생성된다.
 * 학습 문법: useRef 로 외부 라이브러리 객체 보관, useEffect 정리 함수로 지도 해제.
 */
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import './FallbackMap.css'
import { pinHtml, rpinHtml, stayHtml, type MapProps, type Pin } from './MapView'

type Props = Pick<MapProps, 'pins' | 'results' | 'stays' | 'selectedId' | 'selectedResultId' | 'selectedStayId' | 'fitKey' | 'onPin' | 'onResult' | 'onStay'>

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
    return () => { m.remove(); map.current = null; layer.current = null }
  }, [])

  const { pins, results, selectedId, selectedResultId, selectedStayId, fitKey } = props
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

  // 여행·일차가 바뀌면(fitKey) 일정 핀·숙소(없으면 검색 결과)에 맞춘다. Google 지도와 같은 단일 줌 15·최대 16.
  useEffect(() => {
    const m = map.current
    const points = (pins.length || stays?.length ? [...pins, ...(stays ?? [])] : results).map(p => L.latLng(p.lat, p.lng))
    if (!m || !points.length) return
    if (points.length === 1) m.setView(points[0], 15)
    else m.fitBounds(L.latLngBounds(points), { paddingTopLeft: [40, 100], paddingBottomRight: [40, 56], maxZoom: 16 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, pins.length, stays?.length])

  return <div ref={el} className="map-fallback" role="region" aria-label="대체 지도(OpenStreetMap)" />
}
