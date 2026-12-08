/**
 * @file GoogleMap.tsx — 실제 지도 구현(Google Maps JS API + AdvancedMarkerElement)
 *
 * 역할: 마커·점선 경로·내 위치 표시, 일정 핀에 맞춘 fit, 카메라 이동, 보관함용 클러스터링.
 * 의존성: `places.ts`(SDK 로더·지도 ID), `MapView.tsx`(props/핀 HTML), `logic.ts`(viewOf).
 * 데이터 흐름: props(pins/results/selected) → useEffect 로 마커 다시 그림 → 클릭 시 콜백(onPin/onResult) → 부모 상태 변경.
 * Java 대응: 지도 SDK 를 감싼 뷰 컴포넌트. `useRef` 는 지도 객체를 담는 필드, `useEffect` 는 생명주기 콜백이다.
 * 학습 문법: useRef(변경 가능 참조), useEffect 의존성 배열, 옵셔널 체이닝, 유니온 타입 `Drawn`, 클로저로 최신 props 참조.
 */

// 지도: Google Maps JavaScript API + Advanced Markers.
// React 훅 import: useEffect(라이프사이클 콜백), useRef(변경 가능한 멤버 필드), useState(상태 필드+setter)
import { memo, useEffect, useRef, useState } from 'react'
// 마커 위 카드를 지도 레이어(div) 안에 React 로 그리기 위한 포털
import { createPortal } from 'react-dom'
// Google 실패 때만 내려받는 대체 지도(FallbackMap). 평소 번들에는 들어가지 않는다.
import dynamic from 'next/dynamic'
// viewOf: 지도 영역 변환 함수, LatLng: 위경도 타입
import { viewOf, type LatLng } from './logic'
// 지도 실패 시 외부 지도 링크와 오류 문구를 만드는 순수 함수
import { externalMapUrl, mapLoadErrorMessage, popupShift } from './lib/mapFallback'
// 구글 지도 ID 상수와 SDK 로더 함수
import { GOOGLE_AUTH_FAILURE_EVENT, GOOGLE_MAP_ID, googleAuthFailure, loadGoogle } from './places'
// 핀 HTML 생성 함수들과 props/핀 타입
import { ME_HTML, clusterHtml, pinHtml, rpinHtml, stayHtml, type MapProps, type Pin, type RPin, type StayPin } from './MapView'

const FallbackMap = dynamic(() => import('./FallbackMap'), { ssr: false })

// 그려진 객체: 마커 또는 폴리라인 중 하나 (유니온 타입 = sealed interface 와 유사)
type Drawn = { marker: google.maps.marker.AdvancedMarkerElement } | { line: google.maps.Polyline }
// 지도 초기화 상태: 빈 화면(로딩) / 정상 / 원인과 복구 경로가 있는 오류
type MapLoadState = 'loading' | 'ready' | 'error'
// optional stays 가 없을 때 매 렌더마다 새 배열을 만들지 않는다(마커 effect 반복 방지).
const NO_STAYS: StayPin[] = []

// 지도 컴포넌트 (함수 = 클래스, props = 생성자 인자 DTO)
// memo: props 가 같으면 다시 렌더하지 않는다. 지도 객체는 useRef 에 살아 있으므로
// 부모가 검색어를 입력하거나 시트를 열어도 지도 DOM·마커를 다시 계산하지 않는다.
function MapCanvas(props: MapProps) {
  // 지도를 붙일 DOM 요소 참조 (렌더링 후 채워지는 필드)
  const el = useRef<HTMLDivElement>(null)
  // 생성된 지도 객체 보관 (값이 바뀌어도 재렌더링 안 함)
  const map = useRef<google.maps.Map | null>(null)
  // 현재 지도에 그려진 마커/선 목록 (지울 때 사용)
  const drawn = useRef<Drawn[]>([])
  // 최신 props 를 담는 ref (콜백이 옛날 props 를 잡는 문제 방지)
  const latest = useRef(props)
  // 렌더링마다 최신 props 로 갱신
  latest.current = props
  // 지도 로딩 상태: 빈 화면 대신 안내를 보여주고, 실패하면 원인·재시도를 제공한다.
  const [status, setStatus] = useState<MapLoadState>('loading')
  // 재시도 횟수. 값이 바뀌면 초기화 effect가 다시 실행된다.
  const [attempt, setAttempt] = useState(0)
  // 현재 확대 수준 (마커 클러스터링 계산에 쓴다)
  const [zoom, setZoom] = useState(11)
  // 오류 원인 문구 (SDK 로더가 만든 사용자용 메시지)
  const [error, setError] = useState('')
  // 마커 effect가 쓰는 준비 완료 파생값
  const ready = status === 'ready'
  // 대체 지도 위 안내 표시 여부 (닫으면 지도를 가리지 않는다)
  const [fallbackNotice, setFallbackNotice] = useState(true)

  // 마운트·재시도 시 실행. attempt 가 바뀌면 이전 시도의 콜백은 dead 로 무시한다.
  useEffect(() => {
    // 언마운트·재시도 후 콜백 무시용 플래그
    let dead = false
    // 재시도 중에는 이전 오류를 지우고 로딩 상태로 되돌린다.
    setStatus('loading')
    setError('')
    // 구글 SDK 비동기 로드 (Promise = CompletableFuture)
    loadGoogle()
      // 로드 후 maps, marker 라이브러리를 병렬 로드 (allOf 와 유사)
      .then(() => Promise.all([google.maps.importLibrary('maps'), google.maps.importLibrary('marker')]))
      // 모두 끝나면 실행되는 thenAccept
      .then(() => {
        // 이미 언마운트됐다면 중단
        if (dead) return
        // 이전에 인증·할당량 실패가 났으면 SDK 가 지도를 그리지 못한다 → 바로 오류 화면.
        if (googleAuthFailure()) { setError(googleAuthFailure()); setStatus('error'); return }
        // 재시도가 성공했는데 이미 지도가 있으면 새로 만들지 않는다(중복 초기화 방지).
        if (map.current) { setStatus('ready'); return }
        // 지도 생성: DOM 요소(! = null 아님 단언)와 옵션 객체 전달
        const m = new google.maps.Map(el.current!, {
          // 초기 중심(오사카 부근), 줌, 지도 ID
          center: { lat: 34.75, lng: 135.6 }, zoom: 9, mapId: GOOGLE_MAP_ID,
          // 불필요한 컨트롤 숨김, Google 기본 POI 클릭 허용, 한 손가락 제스처 허용
          mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: true, gestureHandling: 'greedy',
        })
        // 지도가 멈추면(idle) 호출되는 리스너 등록
        m.addListener('idle', () => {
          // 경계와 중심 좌표를 JSON 으로 (?. 는 null-safe 호출)
          const b = m.getBounds()?.toJSON(), c = m.getCenter()?.toJSON()
          // 둘 다 있으면 최신 onView 콜백에 보이는 영역 전달
          if (b && c) latest.current.onView(viewOf(b, c))
        })
        // 기본 아이콘(명소 등)을 누르면 우리 데이터에 있는 장소일 때만 PINLOG 카드로 연다(사용자 요청 2026-12-09).
        // 없는 장소는 Google 기본 동작을 그대로 둔다. 누를 때만 동작하며 주변 POI 를 자동 조회하지 않는다.
        m.addListener('click', (e: google.maps.MapMouseEvent | google.maps.IconMouseEvent) => {
          const placeId = 'placeId' in e ? e.placeId : null
          if (placeId && e.latLng && latest.current.onPoi?.(placeId, e.latLng.toJSON())) e.stop()
        })
        // 확대 수준이 바뀌면 클러스터를 다시 계산한다 (저장할 때만 재렌더링)
        m.addListener('zoom_changed', () => setZoom(m.getZoom() ?? 11))
        // 만든 지도를 ref 에 저장
        map.current = m
        // 준비 완료 상태로 변경 → 재렌더링 발생
        setStatus('ready')
      })
      // 실패 시 (언마운트 전이면) 원인을 사용자 문구로 바꿔 오류 상태로 전환한다.
      .catch((e: unknown) => {
        if (dead) return
        setError(mapLoadErrorMessage(e))
        setStatus('error')
      })
    // 정리 함수 (@PreDestroy): 언마운트·재시도 시 이전 콜백 무효화
    return () => { dead = true }
  }, [attempt])

  // Google 은 인증·하루 할당량 실패를 지도 생성 뒤에 알린다(gm_authFailure). 그러면 지도 영역에
  // Google 오류 문구만 남고 상태는 'ready' 로 남으므로, 이벤트를 받아 앱의 오류·복구 화면으로 바꾼다.
  useEffect(() => {
    const fail = () => { setError(googleAuthFailure()); setStatus('error') }
    window.addEventListener(GOOGLE_AUTH_FAILURE_EVENT, fail)
    return () => window.removeEventListener(GOOGLE_AUTH_FAILURE_EVENT, fail)
  }, [])

  // props 를 구조분해해 지역 변수로 꺼냄 (getter 여러 개 호출과 유사)
  const { pins, results, selectedId, selectedResultId, fitKey, focus, me, cluster } = props
  // 숙소는 일정 핀과 별도 레이어다. 일차 탭·검색 필터와 무관하게 이 배열을 그대로 그린다.
  const stays = props.stays ?? NO_STAYS
  // 외부 지도 링크: 일정 핀·숙소를 우선하고, 없으면 검색 결과 좌표를 쓴다.
  // 대체 지도에 그릴 좌표가 있는지 (없으면 대체 지도 대신 기존 오류 카드)
  const hasPoints = pins.length > 0 || stays.length > 0 || results.length > 0
  const fallbackUrl = externalMapUrl(pins.length || stays.length ? [...pins, ...stays] : results)
  // 재시도: 같은 지도 DOM을 재사용하고 SDK 로더의 실패 캐시만 새 시도로 넘긴다.
  // 인증·할당량 실패 뒤에는 같은 페이지의 SDK 가 다시 인증하지 않으므로 새로고침으로 재시도한다.
  const retry = () => {
    if (googleAuthFailure()) { window.location.reload(); return }
    setStatus('loading'); setError(''); setAttempt(v => v + 1)
  }
  // '일정 목록 계속': 부모가 준 콜백을 우선하고, 없으면 가까운 목록으로 스크롤한다.
  const continueToList = () => {
    if (latest.current.onContinue) { latest.current.onContinue(); return }
    const target = document.querySelector<HTMLElement>('.e-list, .vault-list, .vault-main')
    if (!target) return
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
  // 마커 다시 그리기: 아래 배열의 값이 바뀔 때마다 실행
  useEffect(() => {
    // 현재 지도 객체 꺼내기
    const m = map.current
    // 아직 준비 안 됐으면 중단
    if (!ready || !m) return
    // 기존 마커/선 모두 제거 ('marker' in d 는 타입 판별)
    const clearDrawn = () => {
      drawn.current.forEach(d => ('marker' in d ? (d.marker.map = null) : d.line.setMap(null)))
      drawn.current = []
    }
    clearDrawn()
    // Google Maps 쿼터 소진·SDK 내부 오류는 마커 생성 중에 throw 될 수 있다.
    // 이 오류를 React 루트까지 전파하면 일정 목록까지 언마운트되므로, 지도만 오류 상태로 바꾼다.
    try {
    // 마커 하나를 만들어 지도에 추가하는 내부 헬퍼 람다 (onClick 은 선택 인자)
    const marker = (pos: LatLng, html: string, title: string, zIndex: number, onClick?: () => void) => {
      // 마커 내용을 담을 div 생성
      const wrap = document.createElement('div')
      wrap.className = 'gm-pin' // Advanced Marker 는 하단 중앙 기준이라, 원이 좌표 위에 오도록 중심을 맞춘다
      // div 안에 핀 HTML 삽입
      wrap.innerHTML = html
      // 고급 마커 생성 (클릭 핸들러가 있을 때만 클릭 가능)
      const mk = new google.maps.marker.AdvancedMarkerElement({ map: m, position: pos, content: wrap, title, zIndex, gmpClickable: !!onClick })
      // 클릭 핸들러가 있으면 이벤트 리스너 등록
      if (onClick) mk.addEventListener('gmp-click', onClick)
      // 나중에 지울 수 있게 목록에 기록
      drawn.current.push({ marker: mk })
    }
    // 일차별로 핀을 묶을 Map<Integer, List<Pin>>
    const byDay = new Map<number, Pin[]>()
    // 각 핀을 해당 일차 리스트에 추가 (없으면 빈 배열 ?? 로 대체, 스프레드로 복사)
    pins.forEach(p => byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]))
    // 일차별로 점선 경로(폴리라인)를 만들어 기록
    byDay.forEach(list => drawn.current.push({
      line: new google.maps.Polyline({
        // 선 자체는 투명, 클릭 불가, 경로는 핀 좌표 목록
        map: m, path: list, strokeOpacity: 0, clickable: false,
        // 투명한 선 위에 10px 간격으로 원 아이콘을 반복 -> 점선 효과
        icons: [{ icon: { path: google.maps.SymbolPath.CIRCLE, fillColor: list[0].color, fillOpacity: 1, strokeOpacity: 0, scale: 2.5 }, offset: '0', repeat: '10px' }],
      }),
    }))
    // 결과 마커: 보관함처럼 결과가 많으면 확대 수준에 따라 가까운 것끼리 묶는다
    if (cluster && results.length > 1) {
      // 한 칸(약 80px)에 해당하는 경도 크기. 확대할수록 작아진다
      const cell = 112.5 / 2 ** Math.max(zoom, 1)
      // 같은 칸에 들어온 결과를 묶는다
      const groups = new Map<string, RPin[]>()
      results.forEach(r => {
        const key = `${Math.floor(r.lat / cell)}:${Math.floor(r.lng / cell)}`
        groups.set(key, [...(groups.get(key) ?? []), r])
      })
      groups.forEach(list => {
        // 혼자면 일반 결과 핀
        if (list.length === 1) {
          const r = list[0]
          marker(r, rpinHtml(r, r.id === selectedResultId), r.name, r.id === selectedResultId ? 900 : 1, () => latest.current.onResult(r.id))
          return
        }
        // 여러 개면 중심에 개수 마커. 누르면 그 중심으로 확대한다
        const c = { lat: list.reduce((s, p) => s + p.lat, 0) / list.length, lng: list.reduce((s, p) => s + p.lng, 0) / list.length }
        marker(c, clusterHtml(list.length), `${list.length}곳`, 700, () => { m.panTo(c); m.setZoom(Math.min((m.getZoom() ?? 11) + 2, 18)) })
      })
    } else {
      // 검색 결과 마커 추가 (선택되면 zIndex 높임, 클릭 시 onResult 호출)
      results.forEach(r => marker(r, rpinHtml(r, r.id === selectedResultId), r.name, r.id === selectedResultId ? 900 : 1, () => latest.current.onResult(r.id)))
    }
    // 숙소 마커: 일정 번호 핀과 구분되는 침대 아이콘. 모든 숙소를 항상 그린다.
    const onStay = latest.current.onStay
    stays.forEach(s => marker(s, stayHtml(s.id === props.selectedStayId), `숙소 · ${s.name}`, s.id === props.selectedStayId ? 1100 : 600, onStay ? () => onStay(s.id) : undefined))
    // 일정 핀 마커 추가 (제목은 "N일차 번호. 이름", 클릭 시 onPin 호출)
    pins.forEach(p => marker(p, pinHtml(p, p.id === selectedId), `${p.day + 1}일차 ${p.n}. ${p.name}`, p.id === selectedId ? 1000 : 100, () => latest.current.onPin(p.id)))
    // 내 위치가 있으면 점 마커 추가
    if (me) marker(me, ME_HTML, '내 위치', 50)
    } catch {
      clearDrawn()
      setError('지도에 장소를 표시하지 못했어요. 잠시 후 다시 시도해 주세요.')
      setStatus('error')
    }
  // 의존 배열: 이 값들이 바뀔 때만 위 콜백 재실행
  }, [ready, pins, results, selectedId, selectedResultId, me, cluster, zoom, stays, props.selectedStayId])

  // 주어진 좌표들이 다 보이도록 지도 범위를 맞추는 함수
  const fit = (points: LatLng[]) => {
    // 지도 객체
    const m = map.current
    // 지도 없거나 좌표가 비었으면 중단
    if (!m || !points.length) return
    // 점이 하나면 그 위치로 중심 이동 후 줌 15
    if (points.length === 1) { m.setCenter(points[0]); m.setZoom(15); return }
    // 여러 점이면 경계 박스 생성
    const b = new google.maps.LatLngBounds()
    // 모든 점을 경계에 포함시킴
    points.forEach(p => b.extend(p))
    m.fitBounds(b, { top: 100, bottom: 56, left: 40, right: 40 }) // 위쪽 여백은 검색창과 칩이 가리지 않게 하기 위함
    // 한 번만 실행: 맞춘 뒤 줌이 16 초과면 16 으로 제한
    google.maps.event.addListenerOnce(m, 'idle', () => { if ((m.getZoom() ?? 0) > 16) m.setZoom(16) })
  }
  // 숙소 좌표가 L2 캐시에서 늦게 도착해도 지도 범위 안에 들어오도록 좌표 키를 둔다.
  const stayFitKey = stays.map(s => `${s.lat},${s.lng}`).join('|')
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 탭/여행 변경, 핀 추가/삭제 시에만 다시 맞춤(순서 변경은 제외)
  // 준비/탭 변경/핀·숙소 추가 시에만 일정 핀과 숙소에 맞춘다.
  // 카테고리 변경·시트 열림은 fitKey 에 포함되지 않으므로 지도 카메라를 건드리지 않는다.
  // 단, '지도에서 위치 보기' 같은 이동 요청(focus)이 온 뒤에는 같은 여행·탭에서 핀 좌표가 늦게 도착해도 다시 맞추지 않는다.
  // (예전: 장소로 이동한 직후 일정 핀 좌표가 들어오면 전체 핀으로 되돌아가 장소 위치가 안 보였다)
  const focusedFor = useRef<string | null>(null)
  useEffect(() => { if (focusedFor.current !== fitKey) fit([...pins, ...stays]) }, [ready, fitKey, pins.length, stayFitKey])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // focus 요청(key 변경)이 오면 해당 좌표들로 이동
  useEffect(() => { if (focus && ready) { if (focus.hold) focusedFor.current = fitKey; fit(focus.points) } }, [ready, focus?.key])

  // 컨테이너 크기 변화(시트 열기·접기, 폴더블 펼치기)에 지도를 다시 맞춘다.
  // Google Maps 는 window resize 만 듣기 때문에, 사이드 패널로 폭이 바뀌면 타일이 잘린다.
  // 여기서는 크기만 알리고 중심·줌은 건드리지 않으므로 카메라 상태가 유지된다.
  useEffect(() => {
    // 아직 지도가 생성되지 않았으면 붙일 대상이 없다
    const node = el.current
    if (!ready || !node) return
    // 한 프레임에 여러 번 발생하는 리사이즈를 합친다
    let raf = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const m = map.current
        if (m) google.maps.event.trigger(m, 'resize')
      })
    })
    ro.observe(node)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [ready])

  // 선택 항목이 바뀔 때 실행
  // 누른 마커(선택 위치)를 지도 가운데로 부드럽게 옮긴다(사용자 요청 2026-12-08). 카드는 그 위에 뜬다.
  // 일정 핀과 검색 결과는 따로 본다: 일정 핀 선택이 남아 있어도 방금 누른 검색 결과로 가야 한다
  // (예전에는 핀을 먼저 찾아, 결과를 눌러도 일정의 마지막 장소로 이동했다).
  useEffect(() => {
    const p = pins.find(p => p.id === selectedId)
    if (p) map.current?.panTo(p)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId])
  useEffect(() => {
    const r = results.find(r => r.id === selectedResultId)
    if (r) map.current?.panTo(r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedResultId])

  // 선택한 마커 바로 위 작은 카드 (트리플식 미리보기, 사용자 승인 2026-12-07).
  // OverlayView 가 좌표 → 화면 위치를 계산하고, 내용은 부모가 준 JSX 를 포털로 그린다.
  const [popHost, setPopHost] = useState<HTMLDivElement | null>(null)
  const pop = props.popup
  // 카드가 지도 가장자리·위쪽 검색창 아래로 잘리면 그만큼만 지도를 민다(열릴 때 한 번).
  // 위치(draw)와 내용(React 포털)이 따로 준비되므로 둘 다 갖춰진 첫 순간에 실행한다.
  const fitPop = useRef<(() => void) | null>(null)
  useEffect(() => {
    const m = map.current
    if (!ready || !m || !pop) return
    const div = document.createElement('div')
    div.className = 'map-pop'
    // 카드 위 클릭·드래그·휠이 지도로 새지 않게 막는다 (버튼을 눌러도 지도가 움직이지 않음).
    google.maps.OverlayView.preventMapHitsAndGesturesFrom(div)
    const ov = new google.maps.OverlayView()
    let fitted = false
    fitPop.current = () => {
      const card = div.firstElementChild?.getBoundingClientRect(), box = el.current?.getBoundingClientRect()
      if (fitted || !div.style.left || !card || !box) return
      fitted = true
      const [dx, dy] = popupShift(card, box, pop.padTop)
      if (dx || dy) m.panBy(dx, dy)
    }
    // 선택과 함께 카메라가 움직이면(선택 마커로 이동·시트 높이 변화) 위 계산이 어긋나므로,
    // 열린 뒤 지도가 처음 멈췄을 때 한 번 더 맞춘다. 그 뒤 사용자가 지도를 움직이면 따라가지 않는다.
    const settle = m.addListener('idle', () => { settle.remove(); fitted = false; fitPop.current?.() })
    ov.onAdd = () => { ov.getPanes()?.floatPane.appendChild(div) }
    ov.draw = () => {
      const pt = ov.getProjection()?.fromLatLngToDivPixel(new google.maps.LatLng(pop.at))
      if (!pt) return
      div.style.left = pt.x + 'px'
      div.style.top = pt.y + 'px'
      if (!fitted) requestAnimationFrame(() => fitPop.current?.())
    }
    ov.onRemove = () => div.remove()
    ov.setMap(m)
    setPopHost(div)
    return () => { settle.remove(); fitPop.current = null; ov.setMap(null); setPopHost(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, pop?.key, pop?.at.lat, pop?.at.lng])
  // 포털 내용이 그려진 뒤에도 한 번 시도한다(draw 가 내용보다 먼저 끝난 경우).
  useEffect(() => {
    if (!popHost) return
    const raf = requestAnimationFrame(() => fitPop.current?.())
    return () => cancelAnimationFrame(raf)
  }, [popHost])

  // 화면 렌더링 (JSX = HTML 비슷한 템플릿, JSP/Thymeleaf 역할)
  return (
    <div className={'map is-' + status} data-map-status={status} aria-busy={status === 'loading'}>
      {/* 구글 지도가 붙는 영역 (ref 로 DOM 연결) */}
      <div ref={el} className="map-canvas" role="region" aria-label="일정 지도" />
      {popHost && pop && createPortal(pop.node, popHost)}
      {/* 로딩: 지도 영역 높이는 그대로 두어 초기화 중 레이아웃이 튀지 않게 한다. */}
      {status === 'loading' && (
        <div className="map-state map-loading" role="status" aria-live="polite">
          <span className="map-spinner" aria-hidden="true" />
          <b>지도를 불러오는 중이에요</b>
          <p>일정 목록은 아래에서 바로 확인하고 편집할 수 있어요.</p>
        </div>
      )}
      {/* 오류 + 표시할 좌표 있음: 저장된 좌표로 대체 지도(OpenStreetMap)를 그리고 작은 안내만 띄운다. (사용자 승인 2026-12-06) */}
      {status === 'error' && hasPoints && (
        <>
          <FallbackMap {...props} stays={stays} />
          {fallbackNotice && <div className="map-state is-fallback" role="alert">
            <b>Google 지도 대신 OpenStreetMap으로 보여드려요</b>
            <p className="map-error-cause">{error}</p>
            <div className="map-error-actions">
              <button type="button" className="btn" onClick={retry}>Google 지도 다시 시도</button>
              <a className="btn" href={fallbackUrl} target="_blank" rel="noreferrer">외부 지도 열기 ↗</a>
              {/* 모바일에서 안내가 지도를 많이 가리므로 읽은 뒤 닫을 수 있다. */}
              <button type="button" className="btn ghost" onClick={() => setFallbackNotice(false)}>안내 닫기</button>
            </div>
          </div>}
        </>
      )}
      {/* 오류 + 좌표 없음: 원인, 재시도, 목록 계속, 외부 지도라는 세 가지 복구 경로를 제공한다. */}
      {status === 'error' && !hasPoints && (
        <div className="map-error" role="alert">
          <b>Google 지도를 불러오지 못했어요</b>
          <p className="map-error-cause">{error}</p>
          <p>일정 목록 편집과 길찾기 링크는 계속 사용할 수 있어요.</p>
          <div className="map-error-actions">
            <button type="button" className="btn primary" onClick={retry}>다시 시도</button>
            <button type="button" className="btn" onClick={continueToList}>일정 목록 계속</button>
            <a className="btn" href={fallbackUrl} target="_blank" rel="noreferrer">외부 지도 열기 ↗</a>
          </div>
        </div>
      )}
      {/* 빈 상태: 정상 로드됐지만 표시할 좌표가 없을 때 지도 위에 짧게 안내한다. */}
      {status === 'ready' && !pins.length && !results.length && !stays.length && !me && (
        <div className="map-state map-empty" role="status">
          <b>지도에 표시할 장소가 아직 없어요</b>
          <p>일정에 장소를 추가하면 번호와 동선이 여기에 표시돼요.</p>
        </div>
      )}
    </div>
  )
}

// memo 로 감싼 실제 export. props 는 부모에서 useMemo/useCallback 으로 안정화해 넘긴다.
export const GoogleMap = memo(MapCanvas)
