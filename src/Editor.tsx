/**
 * @file Editor.tsx — 여행 편집 화면(일정 타임라인 + 지도 + 하단 시트)
 *
 * 역할: 일차 탭, 드래그/버튼 순서 변경, 거리 계산, 숙소·항공 예약 줄, 지도 마커, 장소 검색, 상세 카드, 첫 진입 위치 결정.
 * 의존성: `logic.ts`(계산), `places.ts`(장소 캐시·검색), `FreeMap`(`MapView` props), `Sheet`(하단 시트), `PlaceDetail`(상세 카드).
 * 데이터 흐름: props.trip(상태) → 파생값(pins·bookings·dates) → 렌더. 편집은 up() → store.update() → 0.4초 뒤 DB 저장.
 * Java 대응: 화면 컨트롤러 + 뷰 템플릿. 다만 상태가 바뀌면 함수 전체가 다시 실행된다(React 렌더)는 점이 JSP/Thymeleaf 와 다르다.
 * 학습 문법: useState/useRef/useMemo/useCallback/useEffect, 구조 분해, 옵셔널 체이닝, 조건부 렌더링, 리스트 key, 이벤트 핸들러.
 */

// React 훅/타입 import: useState(상태 필드+setter), useEffect(라이프사이클 콜백), useRef(변경 가능한 멤버 필드), useMemo/useCallback(캐시된 계산/함수)
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
// 도메인 로직 유틸 함수/상수와 타입들 (Java의 static 유틸 + DTO import)
import {
  DAY_COLORS, addDays, catOf, dayCount, dirUrl, distance, fmtDay, fmtDist, fmtPeriod, legs, moveItemsToDay, routeLength, saveToVault, sortResults, stayDayIndexes, suggestOrder, uid,
  type AppState, type Cat, type Item, type LatLng, type PlaceInfo, type Stop, type Trip, type View,
} from './logic'
// 장소 정보 조회/캐시/검색 관련 함수들 (서비스 계층과 유사)
import { MORE_PAGES, ensure, infoOf, placeQuotaDead, remember, retryFailed, seedPlaces, searchErrorMessage, searchMore, searchNearby, searchText, usePlaces, type MoreQuery, type PlaceSeed } from './places'
import { curatedSpotForId } from './lib/curatedPlace'
import { citiesOfTrip } from './curation'
import { cachedPlaceCoord, loadPlaceCoords } from './lib/placeCoordCache'
import type { PlaceCoord } from './lib/placeCoord'
import { capturePlaceSeeds, loadPlaceSnapshots, snapshotOf, snapshotsReady, usePlaceSnapshots } from './lib/placeSnapshotCache'
import { snapshotHasCoord, snapshotSeed } from './lib/placeSnapshot'
import { placeInfoOfFocus, resolveMapFocus, type MapPlaceTarget } from './lib/mapFocus'
// 지도 props 타입과 핀 타입
import type { MapProps, Pin, PoiPin, StayPin } from './MapView'
import { ensurePoiPlace, loadNearbyPois } from './lib/mapPois'
import { lookupVectorPoi, type PoiLookupResult } from './lib/poiLookup'
import { poiPlaceInfo, type MapPoi, type VectorPoi } from './poi'
// 벡터 지도 컴포넌트(WebGL2 를 못 쓰면 내부에서 기존 OSM 래스터 FreeMap 으로 폴백)
import { VectorMap } from './VectorMap'
// 바텀시트 컴포넌트와 관련 타입/함수
import { Del, Sheet, placeName, type Explore, type SheetMode } from './Sheet'
// 아이콘 상수와 아이콘 컴포넌트
import { I, Icon, iconOf } from './Cover'
import { BottomNavigation } from './ui'
// 지도 오버레이와 넓은 화면 좌측 패널이 함께 쓰는 검색·카테고리 조각
import { CategoryChips, PlaceSearchForm } from './SearchControls'
// 꾹 누르면 선택 모드로 들어가는 목록 행 컴포넌트
import { Hold } from './Hold'
// 장소 상세 카드 (사진 갤러리·저장·일정 추가·길찾기)
import { PlaceDetail } from './PlaceDetail'
// 하루 일정 동선 최적화 모달 (순수 계산은 optimizer.ts)
import { Optimizer } from './OptimizeDialog'
// 편명으로 항공사 이름을 찾고 공항 시간대로 비행 시간을 계산하는 함수
import { airlineName, flightDuration } from './flight'
// Hot Pepper 실시간 조회: 지도 중심이 일본일 때만 서버 프록시를 호출한다.
import { inJapan, rangeForRadius, searchHotPepper } from './hotpepper'

// Editor 컴포넌트의 props 타입 (생성자 인자 DTO)
type Props = {
  // 편집 중인 여행
  trip: Trip
  // 전체 앱 상태
  state: AppState
  // 상태 변경 함수 (Consumer<Consumer<AppState>> 형태의 콜백)
  update: (fn: (d: AppState) => void) => void
  // 뒤로가기 콜백
  onBack: () => void
  // 여행 정보 수정 콜백
  onEditTrip: () => void
  // 여행 홈에서 넘어올 때 처음 보여줄 하위 화면 (기본: 일정)
  initialScreen?: 'plan' | 'explore' | 'tools'
  /** 편의점 도감에서 넘어올 때 사올 것 시트를 바로 연다. */
  initialShoppingSheet?: boolean
  // 여행 홈에서 '지도에서 보기'로 고른 장소와 이미 알고 있는 좌표 (처음 한 번 지도 카드로 보여준다)
  showPlace?: MapPlaceTarget
  // 지도 이동 요청을 한 번 처리한 뒤 부모의 ref를 비운다. 같은 장소가 다음 방문에 재실행되지 않게 한다.
  onShowPlaceDone?: () => void
  // 모바일 공유로 받은 링크와 기본 일차. 시트의 링크 추가 폼을 자동으로 연다.
  // at 은 같은 URL 을 다시 공유해도 새 요청으로 구분하는 값이다.
  initialShare?: { url: string; day: number; at?: number }
  // 공유 링크를 시트에 넘긴 뒤 부모 상태를 비운다.
  onShareDone?: () => void
}
// 예약(항공/숙소) 한 줄 표시용 타입
type Booking = { key: string; date: string; tag: string; text: string; sub?: string; open: SheetMode }
// 일차 이동 직후 되돌리기용 스냅샷. 다른 편집이 들어오면 무효화한다.
type MoveUndo = { days: Item[][]; ids: string[]; count: number; to: number; from: 'all' | number }
// 검색 질의 타입: places 의 MoreQuery 를 그대로 쓴다 (텍스트/주변 유니온 = sealed interface)
type Query = MoreQuery

// 일차 번호로 색상 선택 (배열 길이로 나눈 나머지로 순환)
const color = (d: number) => DAY_COLORS[d % DAY_COLORS.length]
// 모션 줄이기 설정이면 즉시, 아니면 부드럽게 스크롤하도록 결정
const smooth = (): ScrollBehavior => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth')
// id 로 DOM 요소를 찾아 화면에 스크롤 (렌더링이 끝난 다음 프레임에 실행)
const scrollToEl = (id: string, block: ScrollLogicalPosition) =>
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block, behavior: smooth() }))
// 탐색 상태의 초기값 (대기 상태 상수)
const IDLE: Explore = { status: 'idle', title: '', items: [] }
/**
 * 텍스트 검색 결과가 지도 밖(다른 도시)일 수 있으므로, 스크롤로 더 불러올 때는
 * 결과들의 중심을 기준으로 칸을 나눈다. 결과가 한곳에 몰려 있으면 약 1km 폭으로 넓힌다.
 */
function viewAround(list: PlaceInfo[], fallback: View): View {
  if (list.length < 2) return fallback
  const lat = list.map(p => p.lat), lng = list.map(p => p.lng)
  const south = Math.min(...lat), north = Math.max(...lat)
  const west = Math.min(...lng), east = Math.max(...lng)
  // 0.0045도 ≈ 위도 500m. 결과 범위의 20% 또는 최소 500m를 여백으로 둔다.
  const padLat = Math.max((north - south) * 0.2, 0.0045)
  const padLng = Math.max((east - west) * 0.2, 0.0045)
  const bounds = { north: north + padLat, south: south - padLat, east: east + padLng, west: west - padLng }
  return { center: { lat: (bounds.north + bounds.south) / 2, lng: (bounds.east + bounds.west) / 2 }, bounds, radius: fallback.radius }
}

// 여행 편집 화면 컴포넌트. props 를 구조분해로 받음
export function Editor({ trip, state, update, onBack, onEditTrip, initialScreen = 'plan', initialShoppingSheet = false, showPlace, onShowPlaceDone, initialShare, onShareDone }: Props) {
  // 일차 수
  const n = trip.days.length
  // 선택된 탭 상태: 'all' 또는 일차 인덱스
  const [tabRaw, setTabRaw] = useState<'all' | number>('all')
  // 일차가 줄어 범위를 벗어났으면 'all' 로 보정
  const tab = tabRaw !== 'all' && tabRaw >= n ? 'all' : tabRaw
  // 선택된 일정 항목 id
  const [sel, setSel] = useState<string | null>(null)
  // 선택 삭제 모드 여부 / 고른 항목 id 목록 (일차를 넘어 함께 고를 수 있다)
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  // 열려 있는 바텀시트 모드 (null 이면 닫힘)
  const [sheet, setSheet] = useState<SheetMode | null>(initialScreen === 'explore' ? { type: 'add', tab: 'place' } : initialShoppingSheet ? { type: 'shopping' } : null)
  // 항목을 추가할 대상 일차
  const [addDay, setAddDay] = useState(0)
  // 공유받은 링크(시트가 닫혀도 한 번만 전달하고 비운다)
  const [linkShare, setLinkShare] = useState(initialShare)
  const shareStarted = useRef('')
  // 거리순 정렬 제안 상태 (미리보기용)
  const [suggest, setSuggest] = useState<{ day: number; order: Item[] | null } | null>(null)
  // 동선 최적화 모달을 연 일차 (null 이면 닫힘)
  const [optDay, setOptDay] = useState<number | null>(null)
  // 최적화 적용 직전 순서. 사용자가 확인 후 되돌릴 수 있게 한 번만 보관한다.
  const [optUndo, setOptUndo] = useState<{ day: number; items: Item[] } | null>(null)
  // 일차 이동 직후 스냅샷과 안내. 다른 편집이 들어오면 무효화한다.
  const [moveUndo, setMoveUndo] = useState<MoveUndo | null>(null)
  // 펼친 장소 카드의 더보기 메뉴 id
  const [moveMenu, setMoveMenu] = useState<string | null>(null)
  // 일괄 이동 대상 일차. 선택한 일차에 포함되지 않은 일차로 자동 보정한다.
  const [bulkDay, setBulkDay] = useState(0)
  // 중복 등으로 이동하지 못했을 때의 짧은 안내
  const [moveNotice, setMoveNotice] = useState('')
  // 드래그 중인 항목 위치 (렌더링과 무관한 변경 가능 필드)
  const drag = useRef<{ day: number; idx: number } | null>(null)

  // 공유받은 링크는 일정 화면의 장소 시트를 자동으로 열고, 현재 여행의 선택 일차를 기본값으로 쓴다.
  // 같은 여행 화면에서 다시 공유해도 at 이 다르면 새 요청으로 처리한다.
  const shareKey = initialShare ? `${initialShare.url}|${initialShare.day}|${initialShare.at ?? ''}` : ''
  useEffect(() => {
    if (!initialShare || shareStarted.current === shareKey) return
    shareStarted.current = shareKey
    setLinkShare(initialShare)
    setAddDay(Math.min(initialShare.day, n - 1))
    setSheet({ type: 'add', tab: 'place' })
    setScreen('plan')
    setPeek(false)
    onShareDone?.()
  }, [initialShare, shareKey, n, onShareDone])

  // ---- 탐색(explore) 상태 ----
  // 검색어 입력 상태
  const [q, setQ] = useState('')
  // 선택된 카테고리 (기본: 음식점)
  const [cat, setCat] = useState<Cat>('restaurant')
  // 탐색 결과 상태
  const [explore, setExplore] = useState<Explore>(IDLE)
  // 스크롤로 더 불러오기 상태: idle(더 있음) / loading / error(다시 스크롤 가능) / done(마지막 칸까지 봄)
  const [more, setMore] = useState<'idle' | 'loading' | 'error' | 'done'>('idle')
  // 마지막 검색이 사용한 지도 영역 (지도를 옮겨도 더 불러오기는 같은 영역의 칸을 쓴다)
  const lastView = useRef<View | null>(null)
  // 다음에 조회할 칸 번호 (1..MORE_PAGES)
  const morePage = useRef(0)
  // 더 불러오기 동시 요청 방지 (스크롤 이벤트가 연달아 와도 1회만)
  const moreBusy = useRef(false)
  // 현재 영업중인 검색 결과만 지도와 목록에 표시할지 여부
  const [openOnly, setOpenOnly] = useState(false)
  // 선택된 검색 결과 id
  const [selResult, setSelResult] = useState<string | null>(null)
  // 현재 지도 영역의 클릭 가능한 POI 레이어. discovery_places 에서 읽는다.
  const [pois, setPois] = useState<MapPoi[]>([])
  // 클릭한 POI. 상세 카드가 열려 있는 동안 목록 갱신과 무관하게 유지한다.
  const [selPoi, setSelPoi] = useState<MapPoi | null>(null)
  // POI 상세 저장·추가 실패 안내
  const [poiNote, setPoiNote] = useState('')
  // 지도에 이미 그려진 벡터 POI 클릭 조회 상태. ambiguous 면 사용자가 후보를 고른다.
  const [poiLookup, setPoiLookup] = useState<{
    status: 'loading' | 'ambiguous' | 'manual'
    vector: VectorPoi
    result?: PoiLookupResult
  } | null>(null)
  // 벡터 POI 조회 요청 번호: 빠르게 다른 장소를 누르면 이전 응답을 버린다.
  const poiLookupReq = useRef(0)
  // 지도가 움직였는지 여부 (이 지역 재검색 버튼 표시용)
  const [moved, setMoved] = useState(false)
  // 휴대폰 전용 하단 내비 뒤의 하위 화면 (넓은 화면에서는 모두 표시하므로 무시됨)
  const [screen, setScreen] = useState<'plan' | 'explore' | 'tools'>(initialScreen)
  // 결과 목록을 아래로 접어 지도를 완전히 보이게 하는 상태
  const [peek, setPeek] = useState(false)
  // 넓은 화면에서 목록 패널을 접어 지도만 크게 보는 상태 (모바일에서는 CSS 가 무시한다)
  const [mapOnly, setMapOnly] = useState(false)
  // 지도 카메라 이동 요청 상태 (props 타입을 재사용)
  const [focus, setFocus] = useState<MapProps['focus']>(null)
  // 내 위치 좌표 상태
  const [me, setMe] = useState<LatLng | null>(null)
  // 위치 조회 진행/메시지 상태
  const [geo, setGeo] = useState<{ busy?: boolean; msg?: string }>({})
  // 현재 지도의 보이는 영역 (ref 라서 바뀌어도 재렌더링 없음)
  const view = useRef<View | null>(null)
  // Hot Pepper는 저장하지 않는 실시간 조회. 지도 중심이 일본일 때만 호출한다.
  const hotPepperSearch = useCallback(async (keyword: string) => {
    const v = view.current
    if (!v || !inJapan(v.center.lat, v.center.lng)) return { shops: [], total: 0, start: 1 }
    return searchHotPepper({ lat: v.center.lat, lng: v.center.lng, range: rangeForRadius(v.radius), keyword })
  }, [])
  // 요청 번호 카운터 (오래된 응답 무시용)
  const req = useRef(0)
  // POI 영역 요청 번호: 연속 이동 시 이전 응답이 최신 선택을 덮지 않게 한다.
  const poiReq = useRef(0)
  // POI 저장/추가 중복 클릭 방지
  const poiBusy = useRef(false)
  // 마지막 검색 질의 (재시도용)
  const lastQuery = useRef<Query | null>(null)
  // 첫 진입 위치를 한 번만 잡기 위한 플래그. '지도에서 보기'가 있으면 도시 검색보다 우선한다.
  const focused = useRef(!!showPlace)
  // 도시 이름으로 중심을 찾았는지
  const cityTried = useRef(false)
  // DB L2에서 읽은 장소 좌표(정책상 30일 허용). 지도 초기 위치 폴백에만 쓴다.
  const savedCoords = useRef(new Map<string, PlaceCoord>())
  // L2 읽기가 끝났을 때 초기 위치 effect를 한 번 더 실행하기 위한 버전
  const [coordTick, setCoordTick] = useState(0)
  // L2 좌표 조회가 끝났는지. 좌표 없음 안내를 너무 일찍 띄우지 않기 위해 쓴다.
  const [coordsReady, setCoordsReady] = useState(false)
  // 좌표를 끝내 찾지 못했을 때 지도 위에 보여줄 안내
  const [focusNote, setFocusNote] = useState('')
  // 부모가 넘긴 이동 요청은 이 화면이 사는 동안 유지한다. 부모 ref를 비워도 핀 좌표 폴백으로 계속 쓴다.
  const [focusTarget] = useState(showPlace)

  // 장소 정보 캐시 조회 함수 획득 (커스텀 훅)
  const get = usePlaces()
  // 사용자 소유 스냅샷 변경 구독. Google 호출 없이 저장 장소의 이름·좌표를 다시 계산한다.
  const snapshotTick = usePlaceSnapshots()

  // 스냅샷은 세션당 한 번만 읽는다. 실패해도 기존 좌표·추천 폴백으로 화면은 계속 동작한다.
  useEffect(() => { void loadPlaceSnapshots() }, [])

  // ---- 여행 홈에서 고른 장소를 지도에 바로 보여주기 (처음 한 번) ----
  // 상세 정보가 없어도 추천 좌표나 L2 캐시 좌표가 있으면 이동한다. 좌표가 전혀 없을 때만 안내한다.
  const homeShown = useRef(false)
  useEffect(() => {
    if (homeShown.current || !focusTarget) return
    const entry = get(focusTarget.id)
    const info = infoOf(entry)
    const cached = savedCoords.current.get(focusTarget.id) ?? cachedPlaceCoord(focusTarget.id)
    const shown = resolveMapFocus(focusTarget, info, cached)
    if (!shown) {
      // 좌표가 없으면 L2 조회가 끝난 뒤 Place ID로 상세를 한 번 시도한다.
      // Place ID만 넘어온 장소도 기존 DB·Google 조회를 거쳐 좌표를 확보할 수 있게 한다.
      if (!coordsReady) return
      if (entry === undefined) {
        ensure([focusTarget.id], [{
          id: focusTarget.id,
          ...(focusTarget.name ? { name: focusTarget.name } : {}),
          ...(focusTarget.lat != null && focusTarget.lng != null ? { lat: focusTarget.lat, lng: focusTarget.lng } : {}),
        }])
        return
      }
      if (entry === 'loading') return
      homeShown.current = true
      setFocusNote('이 장소의 좌표를 확인할 수 없어 지도로 이동하지 않았어요. Google 장소 한도가 풀린 뒤 다시 시도하거나 장소 탐색에서 검색해 주세요.')
      onShowPlaceDone?.()
      return
    }
    homeShown.current = true; focused.current = true
    const day = trip.days.findIndex(list => list.some(x => x.kind === 'place' && x.placeId === focusTarget.id))
    if (day >= 0) {
      const item = trip.days[day].find(x => x.kind === 'place' && x.placeId === focusTarget.id)
      if (item) setSel(item.id)
      setAddDay(day)
      if (tab !== 'all') setTabRaw(day)
    } else {
      const p = placeInfoOfFocus(shown)
      setExplore({ status: 'ok', title: '여행 홈에서 고른 장소', items: [p] })
      setSelResult(p.id)
    }
    setFocus({ points: [shown.coord], key: Date.now() })
    setFocusNote('')
    onShowPlaceDone?.()
  }, [focusTarget, get, trip.days, coordsReady, coordTick, tab, onShowPlaceDone])
  // 항목의 좌표 정보 반환: 상세가 없으면 허용된 L2 좌표로 폴백한다.
  // 이렇게 해야 Google 한도가 소진돼도 저장된 일정의 핀·동선이 사라지지 않는다.
  const coord = useCallback((it: Item) => {
    if (it.kind !== 'place') return null
    const p = infoOf(get(it.placeId))
    if (p) return p
    // 사용자 소유 스냅샷은 만료가 없다. Google 30일 좌표 캐시보다 먼저 쓴다.
    const s = snapshotOf(it.placeId)
    if (snapshotHasCoord(s)) return { lat: s.lat, lng: s.lng }
    const c = savedCoords.current.get(it.placeId) ?? cachedPlaceCoord(it.placeId)
    if (c) return { lat: c.lat, lng: c.lng }
    // 지도 이동 요청으로 받은 추천 좌표는 일정 핀에도 적용한다. L2에 아직 없는 장소도 보이게 한다.
    if (focusTarget?.id === it.placeId) return resolveMapFocus(focusTarget, null, null)?.coord ?? null
    return curatedSpotForId(it.placeId) ?? null
  }, [get, coordTick, focusTarget, snapshotTick])
  // 저장된 여행은 장소 ID만 보관하므로, 열 때 스냅샷·자체 추천·허용 좌표를 합쳐 좌표를 해석한다.
  // Google GetPlace 를 자동 호출하지 않는다. 보관함도 별도 화면에서 저장 값으로만 카드를 채운다.
  const ids = [...trip.days.flat().flatMap(it => (it.kind === 'place' ? [it.placeId] : [])), ...trip.stays.map(s => s.placeId)]
  // id 목록을 문자열 키로 만들어 변경 감지에 사용
  const idsKey = ids.join('|')
  // 지도 이동 대상의 ID도 L2 좌표 조회에 포함한다. 일정에 없는 추천 장소도 캐시 좌표로 이동할 수 있다.
  const coordIds = focusTarget ? [...ids, focusTarget.id] : ids
  const coordIdsKey = idsKey + '|focus:' + (focusTarget?.id ?? '')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  // 일정·숙소의 사용자 별칭과 사용자 소유 스냅샷/추천 이름·좌표를 DB First 입력으로 넘긴다.
  // 여기서는 Google GetPlace 를 호출하지 않는다. 부가 정보는 상세 카드의 버튼으로만 요청한다.
  const placeSeeds = useMemo<PlaceSeed[]>(() => {
    const vaultAlias = new Map(state.vault.map(v => [v.placeId, v.alias]))
    const one = (id: string, alias?: string): PlaceSeed => {
      const saved = snapshotOf(id)
      const savedSeed = saved ? snapshotSeed(saved, alias) : null
      const spot = curatedSpotForId(id)
      const cat = spot
        ? (spot.kind === 'food' ? 'restaurant' : spot.kind === 'cafe' || spot.kind === 'dessert' ? 'cafe' : spot.kind === 'sight' ? 'sight' : spot.kind === 'shopping' ? 'shopping' : undefined)
        : undefined
      // 기존 스냅샷에 이름만 있고 좌표가 없으면 자체 추천 좌표를 보완한다.
      // 이미 저장된 이름·주소·카테고리는 그대로 두고 빠진 값만 채운다.
      const name = savedSeed?.name ?? alias ?? spot?.ko
      const lat = savedSeed?.lat ?? spot?.lat
      const lng = savedSeed?.lng ?? spot?.lng
      const savedCat = savedSeed?.cat ?? cat
      return {
        id,
        ...(name ? { name } : {}),
        ...(savedSeed?.address ? { address: savedSeed.address } : {}),
        ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
        ...(spot ? { country: 'JP' } : {}),
        ...(savedCat ? { cat: savedCat } : {}),
      }
    }
    return [
      ...trip.days.flat().flatMap(it => (it.kind === 'place' ? [one(it.placeId, it.alias ?? vaultAlias.get(it.placeId))] : [])),
      ...trip.stays.map(s => one(s.placeId, s.alias ?? vaultAlias.get(s.placeId))),
    ]
  }, [trip.days, trip.stays, state.vault, snapshotTick])
  const seedsKey = placeSeeds.map(s => `${s.id}:${s.name ?? ''}:${s.lat ?? ''}:${s.lng ?? ''}:${s.cat ?? ''}`).join('|')
  // 저장 값만으로 최소 카드를 보장한다. 필요한 Google 상세는 PlaceDetail 버튼이 명시적으로 요청한다.
  useEffect(() => { seedPlaces(placeSeeds) }, [idsKey, seedsKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // 자체 추천·직접 입력으로 이미 확보한 좌표는 사용자 스냅샷으로 승격한다. Google 호출은 없다.
  useEffect(() => {
    if (!snapshotsReady()) return
    const backfill = placeSeeds.flatMap(s => {
      if (snapshotHasCoord(snapshotOf(s.id)) || s.lat === undefined || s.lng === undefined) return []
      const spot = curatedSpotForId(s.id)
      return spot ? [{ ...s, source: 'curated' as const }] : []
    })
    if (backfill.length) void capturePlaceSeeds(backfill)
  }, [seedsKey, snapshotTick])

  // 저장된 장소 좌표를 한 번의 batch로 읽는다. 실패해도 Google 경로는 그대로 동작한다.
  useEffect(() => {
    let alive = true
    void loadPlaceCoords(coordIds).then(map => {
      if (!alive) return
      savedCoords.current = map
      setCoordsReady(true)
      setCoordTick(v => v + 1)
    })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- IDs의 내용이 바뀔 때만 다시 읽는다
  }, [coordIdsKey])

  // ---- 첫 진입 지도 위치 ----
  // ① 여행 지역 안에 있으면 내 위치, ② 아니면 첫 일정 장소, ③ 숙소, ④ 도시 이름 검색, ⑤ 그래도 없으면 지도 기본값.
  // 한 번만 실행하고 watchPosition 으로 계속 따라가지 않는다 → 지도를 움직여도 화면이 튀지 않는다.
  useEffect(() => {
    // 이미 정했으면 다시 계산하지 않는다
    if (focused.current) return
    // 장소 정보가 아직 오는 중이면 다음 렌더에서 다시 시도한다
    if (ids.some(id => get(id) === 'loading')) return
    // 기준점: 첫 일정 장소 → 첫 숙소
    const first = trip.days.flat().find(it => it.kind === 'place' && infoOf(get(it.placeId)))
    let base = first && first.kind === 'place' ? infoOf(get(first.placeId)) : null
    if (!base) for (const s of trip.stays) { base = infoOf(get(s.placeId)); if (base) break }
    // 기준점이 없으면 DB에 허용된 좌표만 먼저 사용한다. 이름·평점을 저장하지 않으므로
    // 상세 조회는 그대로 필요하지만, 상세 실패 시 불필요한 도시 Text Search를 줄일 수 있다.
    if (!base) {
      const cached = ids.map(id => savedCoords.current.get(id) ?? cachedPlaceCoord(id) ?? curatedSpotForId(id)).find(Boolean)
      if (cached) {
        focused.current = true
        setFocus({ points: [{ lat: cached.lat, lng: cached.lng }], key: Date.now() })
        return
      }
    }
    // 기준점이 없으면 정적 도시 카탈로그 좌표로 이동한다. Google Text Search 를 쓰지 않으므로
    // API 한도·키·네트워크 상태와 무관하게 일정과 마커는 그대로 열린다.
    if (!base) {
      if (cityTried.current || !trip.city.trim()) return
      cityTried.current = true; focused.current = true
      const known = citiesOfTrip(trip.city)[0]
      if (known) setFocus({ points: [{ lat: known.lat, lng: known.lng }], key: Date.now() })
      return
    }
    // 기준점을 확보했으면 이후 재계산 금지
    focused.current = true
    // 여행 지역(기준점 반경 150km) 안에 있는지
    const inside = (p: LatLng) => distance(p, base) < 150_000
    // 위치 기능이 없으면 기준점으로만 이동
    if (!navigator.geolocation) { setFocus({ points: [base], key: Date.now() }); return }
    navigator.geolocation.getCurrentPosition(
      pos => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        setMe(p)
        // 여행지 안이면 내 위치, 밖이면 여행 기준점
        setFocus({ points: [inside(p) ? p : base!], key: Date.now() })
      },
      // 권한 거부·실패: 여행 기준점으로
      () => setFocus({ points: [base!], key: Date.now() }),
      { timeout: 8000, maximumAge: 300_000 },
    )
  }, [trip.id, trip.days, trip.stays, trip.city, idsKey, get, coordTick])

  // 여행이 바뀌면 진입 위치를 다시 잡는다
  useEffect(() => { focused.current = false; cityTried.current = false }, [trip.id])

  // 저장 실패 롤백이나 다른 기기의 갱신으로 옮긴 항목이 대상 일차에 없으면
  // 성공 안내와 실행 취소 배너를 지운다. 배너가 실제 일정과 어긋나지 않게 한다.
  useEffect(() => {
    if (!moveUndo) return
    const target = trip.days[moveUndo.to]
    if (!moveUndo.ids.every(id => target.some(item => item.id === id))) setMoveUndo(null)
  }, [trip, moveUndo])

  // 현재 여행을 수정하는 헬퍼 (fn 에 여행과 상태를 넘겨줌)
  const up = useCallback((fn: (t: Trip, s: AppState) => void, keepOptimizerUndo = false) => {
    setSuggest(null) // 어떤 수정이든 대기 중인 순서 제안을 무효화한다
    // 최적화 적용 직후의 스냅샷은 그 적용 자체로는 지우지 않는다.
    // 다른 수동 편집이 들어오면 스냅샷이 낡은 순서가 되므로 되돌리기를 무효화한다.
    if (!keepOptimizerUndo) setOptUndo(null)
    // 이동 직후의 되돌리기도 다른 편집이 들어오면 낡은 스냅샷이 되므로 버린다.
    setMoveUndo(null)
    setMoveNotice('')
    // 상태 복사본에서 현재 여행을 찾아 있으면 fn 실행
    update(s => { const t = s.trips.find(t => t.id === trip.id); if (t) fn(t, s) })
  }, [update, trip.id])

  // 일차별 날짜 문자열 배열 (Stream.map)
  const dates = trip.days.map((_, i) => addDays(trip.start, i))
  // 최적화 모달이 가리키는 일차. 여행 일차가 줄어들면 자동으로 닫힌 상태로 취급한다.
  const optIndex = optDay != null && optDay < n ? optDay : null
  const optStay = optIndex == null ? undefined : trip.stays.find(s => stayDayIndexes(n, trip.start, s).includes(optIndex))
  const optStayPlace = optStay ? infoOf(get(optStay.placeId)) : null
  const optStaySaved = optStay ? snapshotOf(optStay.placeId) : undefined
  // Google 상세가 없어도 사용자 스냅샷·허용 좌표가 있으면 숙소를 출발/복귀 지점으로 쓴다.
  const optStayCoord = optStayPlace ?? (snapshotHasCoord(optStaySaved) ? optStaySaved : null) ??
    (optStay ? savedCoords.current.get(optStay.placeId) ?? cachedPlaceCoord(optStay.placeId) : undefined)
  const optLodging = optStay && optStayCoord
    ? { name: placeName(get(optStay.placeId), optStay.alias, '숙소'), lat: optStayCoord.lat, lng: optStayCoord.lng }
    : null
  // 화면에 보여줄 일차 인덱스 목록 ('all' 이면 전체)
  const shown = tab === 'all' ? trip.days.map((_, i) => i) : [tab]
  // 일괄 이동 가능한 대상 일차: 고른 항목을 하나라도 아직 갖지 않은 일차.
  // 모두 이미 있는 일차(제자리 이동)는 목록에서 빼 같은 일차로의 무의미한 이동을 막는다.
  const bulkTargets = trip.days.map((_, d) => d)
    .filter(d => picked.some(id => !trip.days[d].some(item => item.id === id)))
  const bulkTo = bulkTargets.includes(bulkDay) ? bulkDay : bulkTargets[0]

  // 지도 핀 목록 계산 (의존값이 바뀔 때만 재계산하는 캐시)
  const pins = useMemo<Pin[]>(() =>
    // 대상 일차들을 순회하며 핀을 이어 붙임
    (tab === 'all' ? trip.days.map((_, i) => i) : [tab]).flatMap(d => {
      // 일차 내 장소 번호 카운터
      let k = 0
      // 해당 일차의 항목을 핀으로 변환
      return trip.days[d].flatMap(it => {
        // 메모는 핀 없음 (빈 배열 반환 = 필터링 효과)
        if (it.kind !== 'place') return []
        // 장소 번호 증가
        k++
        // 좌표 정보 조회 (상세가 없으면 L2 좌표 폴백)
        const p = coord(it)
        // 상세 이름이 없어도 저장된 별칭 또는 중립 라벨로 핀을 표시한다.
        const info = infoOf(get(it.placeId))
        const saved = snapshotOf(it.placeId)
        return p ? [{ lat: p.lat, lng: p.lng, id: it.id, n: k, day: d, color: color(d), name: it.alias ?? saved?.name ?? info?.name ?? '저장된 장소' }] : []
      })
    // 의존 배열: 이 값들이 바뀔 때만 재계산
    }), [trip.days, tab, coord, get, snapshotTick])
  // 저장한 숙소 핀: 현재 일차 탭과 무관하게 모든 숙소를 지도에 남긴다.
  // 상세 조회가 늦거나 실패해도 L2 좌표가 있으면 표시한다.
  const stayPins = useMemo<StayPin[]>(() => trip.stays.flatMap(s => {
    const entry = get(s.placeId)
    const info = infoOf(entry)
    const saved = snapshotOf(s.placeId)
    const coord = info ?? (snapshotHasCoord(saved) ? saved : null) ?? savedCoords.current.get(s.placeId) ?? cachedPlaceCoord(s.placeId)
    if (!coord) return []
    const vaultAlias = state.vault.find(v => v.placeId === s.placeId)?.alias
    return [{ id: s.id, lat: coord.lat, lng: coord.lng, name: placeName(entry, s.alias ?? vaultAlias ?? saved?.name, '저장된 숙소') }]
  }), [trip.stays, get, coordTick, state.vault, snapshotTick])
  // 숙소 수정 시트가 열려 있으면 해당 숙소 핀을 강조한다.
  const selectedStayId = sheet?.type === 'add' && sheet.tab === 'stay' ? (sheet.editId ?? null) : null
  // 탐색 결과를 지도용 핀 형태로 변환 (캐시). 필터가 켜지면 영업 중인 곳만 남기되,
  // '지도에서 보기'로 직접 고른 장소는 필터와 무관하게 항상 표시한다.
  const results = useMemo(() => {
    const shown = explore.items.filter(p => !openOnly || p.openNow === true || p.id === selResult)
    const picked = selResult ? explore.items.find(p => p.id === selResult) : undefined
    const all = picked && !shown.some(p => p.id === picked.id) ? [...shown, picked] : shown
    return all.map(p => ({ lat: p.lat, lng: p.lng, id: p.id, cat: p.cat, cuisine: p.cuisine, name: p.name }))
  }, [explore.items, openOnly, selResult])
  // DB 카탈로그 POI 를 지도 레이어용으로 바꾼다. 이름·좌표는 이미 한국어 카탈로그 값이다.
  const poiPins = useMemo<PoiPin[]>(() => pois.map(p => {
    const info = poiPlaceInfo(p)
    return {
      key: p.key, name: p.name, lat: p.lat, lng: p.lng,
      ...(info.cat ? { cat: info.cat } : {}),
      ...(info.cuisine ? { cuisine: info.cuisine } : {}),
    }
  }), [pois])
  // 조회에 실패한 장소 id 목록 (Set 으로 중복 제거 후 필터)
  const failed = [...new Set(ids)].filter(id => get(id) === 'error')
  // 지도에서 누른 장소의 상세 카드: 방금 고른 탐색 결과를 먼저, 없으면 선택한 일정 항목을 보여준다.
  const detail = useMemo(() => {
    // 지도 기본 POI 를 눌렀다면 DB 카탈로그 값으로 기존 상세 카드를 연다.
    if (selPoi) {
      const p = poiPlaceInfo(selPoi)
      const inPlan = trip.days.some(list => list.some(x => x.kind === 'place' && x.placeId === p.id))
      return { p, alias: selPoi.name, inPlan }
    }
    // 탐색 결과를 눌렀다면 그 장소 정보를 그대로 사용
    const picked = explore.items.find(p => p.id === selResult)
    if (picked) return { p: picked, alias: undefined as string | undefined, inPlan: false }
    // 일정 핀이면 그 항목의 장소 정보(별칭 포함)를 사용
    const it = trip.days.flat().find(x => x.id === sel)
    if (!it || it.kind !== 'place') return null
    // 상세 조회가 한도로 실패해도, 사용자가 '지도에서 보기'로 고른 장소라면
    // 이미 확보한 좌표와 이름으로 간략 카드를 보여준다.
    const savedSpot = snapshotOf(it.placeId)
    const curated = curatedSpotForId(it.placeId)
    const target = focusTarget?.id === it.placeId
      ? focusTarget
      : snapshotHasCoord(savedSpot)
        ? { id: it.placeId, lat: savedSpot.lat, lng: savedSpot.lng, name: savedSpot.name }
        : curated && { id: it.placeId, lat: curated.lat, lng: curated.lng, name: curated.ko }
    const focus = target ? resolveMapFocus(target, null, savedCoords.current.get(it.placeId) ?? cachedPlaceCoord(it.placeId)) : null
    const p = infoOf(get(it.placeId)) ?? (focus ? placeInfoOfFocus(focus) : null)
    return p ? { p, alias: it.alias, inPlan: true } : null
  }, [selPoi, explore.items, selResult, trip.days, sel, get, focusTarget, coordTick, snapshotTick])
  // 상세 카드의 장소가 이미 보관함에 있는지
  const saved = !!detail && state.vault.some(v => v.placeId === detail.p.id)

  // 항공/숙소 예약을 한 줄씩 표시할 목록으로 변환
  const bookings: Booking[] = [
    // 항공권: 출발 행(+필요 시 도착 행)을 만든다
    ...trip.flights.flatMap(f => {
      // 클릭 시 열 시트 모드 (항공권 수정)
      const open: SheetMode = { type: 'add', tab: 'flight', editId: f.id }
      // 도착이 출발보다 며칠 뒤인지 (당일이면 0)
      const plus = dayCount(f.depDate, f.arrDate) - 1
      // 항공사 이름과 비행 시간 (모르는 편명·공항이면 표시하지 않음)
      const air = airlineName(f.no), dur = flightDuration(f)
      // 출발 행 목록 생성 (항공사 이름이 있으면 편명 앞에 붙임)
      const list: Booking[] = [{
        // 출발 행의 키/날짜/태그/본문, 날짜가 다르면 부가 설명 추가
        key: f.id + 'd', date: f.depDate, tag: '항공', open, text: `${air ? air + ' ' : ''}${f.no} · ${f.from} ${f.depTime} → ${f.to} ${f.arrTime}`,
        sub: [plus ? `${plus > 0 ? '+' : ''}${plus}일 도착 (${fmtDay(f.arrDate)})` : '', dur ? `비행 ${dur}` : ''].filter(Boolean).join(' · ') || undefined,
      }]
      // 도착일이 다르면 도착일에도 행 추가
      if (plus) list.push({ key: f.id + 'a', date: f.arrDate, tag: '도착', open, text: `${air ? air + ' ' : ''}${f.no} · ${f.to} ${f.arrTime} 도착`, sub: `${fmtDay(f.depDate)} ${f.depTime} ${f.from} 출발` })
      // 생성한 행들 반환
      return list
    }),
    // 숙소: 체크인/체크아웃 두 행을 만든다
    ...trip.stays.flatMap(s => {
      // 클릭 시 열 시트 모드 (숙소 수정)
      const open: SheetMode = { type: 'add', tab: 'stay', editId: s.id }
      // 숙소 장소 정보 조회
      const e = get(s.placeId)
      // 표시할 숙소 이름
      const text = placeName(e, s.alias, '숙소')
      return [
        // 체크인 행 (주소가 있으면 부가 설명으로, || 로 빈 문자열은 undefined 처리)
        { key: s.id + 'i', date: s.checkIn, tag: '체크인', text, sub: infoOf(e)?.address || undefined, open },
        // 체크아웃 행
        { key: s.id + 'o', date: s.checkOut, tag: '체크아웃', text, open },
      ]
    }),
  ]
  // 여행 기간 밖 날짜의 예약만 걸러 날짜순 정렬
  const outside = bookings.filter(b => !dates.includes(b.date)).sort((a, b) => a.date.localeCompare(b.date))

  // 탭 선택: 일차 탭이면 추가 대상 일차도 같이 변경
  const pickTab = (t: 'all' | number) => { setTabRaw(t); if (t !== 'all') setAddDay(t) }
  // 시트 열기: 접힘 해제, 장소 추가면 탐색 화면으로 전환
  const openSheet = (m: SheetMode) => { setMapOnly(false); setPeek(false); if (m.type === 'add' && m.tab === 'place') setScreen('explore'); setSheet(m) }
  // 시트 닫기 (참조가 바뀌지 않도록 캐시한 함수)
  const closeSheet = useCallback(() => setSheet(null), [])
  // 일정 항목 순서 이동 (from → to)
  const move = (day: number, from: number, to: number) => {
    // 범위를 벗어나거나 같은 위치면 중단
    if (to < 0 || to >= trip.days[day].length || from === to) return
    // 수동으로 순서를 바꾸면 이전 최적화 스냅샷은 더 이상 안전하지 않으므로 버린다.
    setOptUndo(null)
    // 배열에서 항목을 빼서 새 위치에 끼워 넣음 (splice = List.remove + add)
    up(t => { const l = t.days[day]; l.splice(to, 0, l.splice(from, 1)[0]) })
  }
  // ---- 선택 삭제 ----
  // 선택 모드를 끄고 고른 항목을 비운다
  const endPick = () => { setMoveMenu(null); setPicking(false); setPicked([]) }
  // 한 항목을 고르거나 해제
  const togglePick = (id: string) => setPicked(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]))
  // ---- 일차 이동 ----
  // id 목록을 대상 일차 끝으로 옮긴다. 상태는 즉시 바꾸고(낙관적 업데이트), 실패하면 store 가 DB 상태로 되돌린다.
  const moveToDay = (ids: string[], to: number) => {
    if (!ids.length) return
    // 적용 전에 중복을 확인한다. 충돌이 있으면 전체 이동을 막아 반쯤 옮겨진 일정을 만들지 않는다.
    const result = moveItemsToDay(trip.days, ids, to)
    if (result.conflicts.length) {
      setMoveNotice(`${to + 1}일차에 이미 같은 장소가 ${result.conflicts.length > 1 ? `${result.conflicts.length}개 ` : ''}있어 이동하지 않았어요.`)
      return
    }
    if (!result.moved.length) {
      setMoveNotice('이미 그 일차에 있는 항목이에요.')
      return
    }
    // 되돌리기용으로 이동 직전 일차 배열을 보관한다. 항목 객체는 기존 사용자 입력을 그대로 담고 있다.
    const snapshot = trip.days.map(list => list.map(item => ({ ...item })))
    const from = tab
    up(t => { t.days = moveItemsToDay(t.days, ids, to).days })
    setMoveUndo({ days: snapshot, ids: result.moved.map(item => item.id), count: result.moved.length, to, from })
    setMoveMenu(null)
    if (picking) endPick()
    // 특정 일차를 보고 있었다면 옮긴 장소가 바로 보이도록 대상 일차로 전환한다.
    if (from !== 'all') {
      setTabRaw(to)
      setAddDay(to)
      scrollToEl('it-' + result.moved[0].id, 'nearest')
    }
  }
  // 이동 직후의 스냅샷으로만 되돌린다. 이후 다른 편집이 있으면 up 이 스냅샷을 지운다.
  const undoMove = () => {
    if (!moveUndo) return
    const snapshot = moveUndo
    setMoveUndo(null)
    setMoveNotice('')
    setTabRaw(snapshot.from)
    if (snapshot.from !== 'all') setAddDay(snapshot.from)
    up(t => { t.days = snapshot.days })
  }
  // 고른 항목들을 모든 일차에서 한 번에 지운다
  const deletePicked = () => {
    // 고른 게 없으면 아무 것도 하지 않음
    if (!picked.length) return
    setOptUndo(null)
    // 각 일차에서 고른 id 를 제외한 목록으로 교체
    up(t => { t.days = t.days.map(list => list.filter(it => !picked.includes(it.id))) })
    // 지운 항목이 선택돼 있었으면 선택도 해제
    if (sel && picked.includes(sel)) setSel(null)
    endPick()
  }

  // ---- 탐색 동작 ----
  // 검색 실행 (async = CompletableFuture 를 반환하는 비동기 메서드)
  const run = async (query: Query) => {
    // 현재 지도 영역
    const v = view.current
    // 지도가 아직 없으면 에러 상태를 표시하고 종료
    if (!v) { setExplore({ status: 'error', title: '', items: [], message: '지도가 아직 준비되지 않았어요.' }); openSheet({ type: 'add', tab: 'place' }); return }
    const my = ++req.current // 더 새로운 요청이 생기면 이전 응답은 모두 무효(stale)가 된다
    // 재시도를 위해 마지막 질의와 그때의 지도 영역 저장
    lastQuery.current = query
    lastView.current = v
    // 새 검색은 더 불러오기를 처음 칸부터 다시 시작한다
    morePage.current = 0
    setMore('idle')
    // 결과 제목: 텍스트 검색이면 검색어, 주변 검색이면 카테고리 문구
    const title = query.kind === 'text' ? `‘${query.q}’ 검색` : `이 지역 ${catOf(query.cat)!.find}`
    // 로딩 상태로 전환
    setExplore({ status: 'loading', title, items: [] })
    // 선택 해제 및 이동 플래그 초기화 (POI 카드도 닫는다)
    setSelResult(null); setSelPoi(null); setPoiLookup(null); setMoved(false)
    // 결과를 보여줄 시트 열기
    openSheet({ type: 'add', tab: 'place' })
    // 예외 처리 시작 (try-catch)
    try {
      // 질의 종류별로 비동기 검색 (await = 완료까지 대기), 주변 검색은 정렬
      const list = query.kind === 'text' ? await searchText(query.q, v) : sortResults(await searchNearby(query.cat, v), query.cat)
      // 그 사이 새 요청이 있었다면 이 응답은 버림
      if (my !== req.current) return
      // 텍스트 검색은 결과 주변을, 주변 검색은 지도 영역을 칸으로 나눠 더 불러온다
      lastView.current = query.kind === 'text' ? viewAround(list, v) : v
      // 결과를 장소 캐시에 기억
      remember(list)
      // 결과 상태 반영 (비었으면 empty)
      setExplore({ status: list.length ? 'ok' : 'empty', title, items: list })
      // 텍스트 검색은 다른 지역을 가리킬 수 있으므로("교토 니시키시장") 카메라를 따라 이동한다. 주변 검색은 사용자가 둔 위치를 유지한다.
      if (query.kind === 'text' && list.length) setFocus({ points: list, key: my })
    // 실패 시
    } catch (e) {
      // 최신 요청일 때만 에러 상태 표시
      if (my === req.current) setExplore({ status: 'error', title, items: [], message: searchErrorMessage(e) })
    }
  }
  // ---- 스크롤로 장소 더 불러오기 ----
  // 마지막 검색 영역을 3×3 칸으로 나눠 다음 칸을 조회하고 목록 뒤에 붙인다.
  // 빈 칸(이미 본 장소만 나온 칸)은 한 번에 최대 2칸까지 건너뛴다.
  const loadMore = useCallback(async () => {
    const query = lastQuery.current
    const v = lastView.current
    if (!query || !v || moreBusy.current || more === 'done' || explore.status !== 'ok') return
    moreBusy.current = true
    setMore('loading')
    const my = req.current
    try {
      let page = morePage.current
      let added: PlaceInfo[] = []
      for (let tries = 0; tries < 2 && page < MORE_PAGES; tries++) {
        page += 1
        const list = await searchMore(query, v, page, explore.items.map(p => p.id))
        // 그 사이 새 검색이 시작됐으면 이 응답은 버린다
        if (my !== req.current) return
        if (list.length) { added = list; break }
      }
      morePage.current = page
      if (!added.length) { setMore(page >= MORE_PAGES ? 'done' : 'idle'); return }
      remember(added)
      // 캐시와 지도 핀이 같이 늘어나도록 목록에 중복 없이 이어 붙인다
      setExplore(e => {
        if (e.status !== 'ok') return e
        const seen = new Set(e.items.map(p => p.id))
        return { ...e, items: [...e.items, ...added.filter(p => !seen.has(p.id))] }
      })
      setMore(page >= MORE_PAGES ? 'done' : 'idle')
    } catch {
      // 한도 보호(90%)·네트워크 오류는 done 으로 끝내지 않고, 다시 스크롤하면 재시도한다
      if (my === req.current) setMore('error')
    } finally {
      moreBusy.current = false
    }
  }, [explore.status, explore.items, more])
  // 검색 폼 제출: 기본 동작을 막고 검색어가 있으면 텍스트 검색 실행 (void = 결과 Promise 무시)
  const submitSearch = () => { if (q.trim()) void run({ kind: 'text', q: q.trim() }) }
  // 카테고리 검색 디바운스 타이머 (칩을 빠르게 연달아 눌러도 마지막 것만 조회)
  const catTimer = useRef<number | null>(null)
  // 화면을 떠날 때 예약된 타이머를 지운다 (언마운트 후 setState 방지)
  useEffect(() => () => { if (catTimer.current) window.clearTimeout(catTimer.current) }, [])
  // 카테고리 선택: 상태 갱신 후 주변 검색
  const pickCat = (c: Cat) => {
    setCat(c)
    // 같은 카테고리를 다시 누른 경우: 지도도 결과도 그대로이므로 API 를 다시 부르지 않고
    // 시트만 연다 (필요한 새로고침은 '이 지역 찾기' 버튼으로 한다).
    if (c === cat && !q && explore.status === 'ok') { openSheet({ type: 'add', tab: 'place' }); return }
    // 시트는 즉시 열어 반응을 보여 주고, 조회만 잠시 늦춘다.
    openSheet({ type: 'add', tab: 'place' })
    // 지도 이동·확대는 API 를 부르지 않는다. 호출이 몰리는 곳은 연속 카테고리 변경뿐이라
    // 250ms 안의 중간 선택은 버리고 마지막 카테고리만 조회한다 (디바운스).
    if (catTimer.current) window.clearTimeout(catTimer.current)
    catTimer.current = window.setTimeout(() => { void run({ kind: 'nearby', cat: c }) }, 250)
  }
  // 내 위치 찾기
  const locate = () => {
    // 브라우저가 위치 기능을 지원하지 않으면 안내 후 종료
    if (!navigator.geolocation) { setGeo({ msg: '이 브라우저는 위치 기능을 지원하지 않아요. 검색이나 지도 이동으로 찾아보세요.' }); return }
    // 진행 중 표시
    setGeo({ busy: true })
    // 현재 위치 조회 (성공 콜백, 실패 콜백, 옵션)
    navigator.geolocation.getCurrentPosition(
      // 성공: 좌표 저장, 카메라 이동 요청, 진행 상태 해제
      pos => { const p = { lat: pos.coords.latitude, lng: pos.coords.longitude }; setMe(p); setFocus({ points: [p], key: Date.now() }); setGeo({}) },
      // 실패: 권한 거부 여부에 따라 메시지 설정
      err => setGeo({ msg: (err.code === err.PERMISSION_DENIED ? '위치 권한이 거부됐어요.' : '현재 위치를 가져오지 못했어요.') + ' 여행지 검색이나 지도 이동으로 계속 찾을 수 있어요.' }),
      // 옵션: 10초 타임아웃, 1분 이내 캐시 위치 허용
      { timeout: 10000, maximumAge: 60000 },
    )
  }
  // 검색 결과 선택: 지도에 상세 카드를 띄우고 목록 카드를 강조한다.
  // useCallback 으로 참조를 고정해야 memo 로 감싼 지도 컴포넌트가 검색어 입력 같은
  // 무관한 상태 변경에서 다시 렌더되지 않는다.
  const closePoiLookup = useCallback(() => {
    poiLookupReq.current += 1
    setPoiLookup(null)
  }, [])
  const selectResult = useCallback((id: string) => { setSelPoi(null); setPoiLookup(null); setSelResult(id) }, [])
  // 지도 핀 클릭: 항목을 선택하고 그 일정 행으로 스크롤한다.
  const onMapPin = useCallback((id: string) => { setSelPoi(null); setPoiLookup(null); setSel(id); scrollToEl('it-' + id, 'center') }, [])
  // 지도가 멈출 때(idle) 보이는 영역을 ref 에만 저장하고, 같은 영역의 POI 를 읽는다.
  // '이 지역 찾기' 버튼을 켜는 상태 변경만 한 번 일어난다(이미 true 면 React 가 무시).
  const loadPois = useCallback(async (v: View) => {
    const my = ++poiReq.current
    const list = await loadNearbyPois(v)
    // 그 사이 지도가 더 움직였으면 이 응답은 버린다.
    if (my !== poiReq.current) return
    // 실패(null)면 기존 레이어를 유지한다. 빈 배열은 넓은 영역으로 나갔다는 뜻이다.
    if (list) setPois(list)
  }, [])
  const onMapView = useCallback((v: View) => { view.current = v; setMoved(true); void loadPois(v) }, [loadPois])
  // 지도 POI 클릭: 지도 카메라는 건드리지 않고 기존 상세 카드만 연다.
  const selectPoi = (key: string) => {
    const picked = pois.find(p => p.key === key)
    if (!picked) return
    closePoiLookup()
    setSelPoi(picked)
    setSelResult(null)
    setSel(null)
    setPoiNote('')
    // 현재 보고 있는 일차를 기본값으로 쓴다. '전체' 탭이면 마지막으로 고른 일차를 유지한다.
    if (tab !== 'all') setAddDay(Math.min(tab, n - 1))
  }
  // 지도에 이미 그려진 OpenFreeMap/OpenMapTiles POI 클릭 → DB → Overpass → 상세/후보.
  // API가 실패해도 클릭 시 확보한 이름·좌표가 있으면 manual 결과로 상세를 연다.
  const selectVectorPoi = useCallback((v: VectorPoi) => {
    const my = ++poiLookupReq.current
    setSelPoi(null); setSelResult(null); setSel(null); setPoiNote('')
    setPoiLookup({ status: 'loading', vector: v })
    if (tab !== 'all') setAddDay(Math.min(tab, n - 1))
    void lookupVectorPoi(v).then(result => {
      if (my !== poiLookupReq.current) return
      if (result.status === 'ambiguous') {
        setPoiLookup({ status: 'ambiguous', vector: v, result })
        return
      }
      if (result.poi) {
        setSelPoi(result.poi)
        setPoiLookup(null)
        if (result.note) setPoiNote(result.note)
        return
      }
      setPoiLookup({ status: 'manual', vector: v, result })
    })
  }, [tab, n])
  // 후보 선택: 좌표만으로 합치지 않고 사용자가 고른 OSM 요소를 상세로 연다.
  const choosePoiCandidate = (candidate: MapPoi) => {
    poiLookupReq.current += 1
    setSelPoi(candidate)
    setPoiLookup(null)
  }
  // POI 상세에서 보관함 저장/해제. 저장 전에 places 행과 스냅샷을 보장한다.
  const togglePoiSave = async (poi: MapPoi, alias?: string) => {
    if (saved) {
      up((_, s) => {
        s.vault = s.vault.filter(v => v.placeId !== detail?.p.id)
        s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => x !== detail?.p.id) })
      })
      return
    }
    if (poiBusy.current) return
    poiBusy.current = true
    setPoiNote('')
    try {
      await ensurePoiPlace(poi)
      const id = poiPlaceInfo(poi).id
      up((_, s) => { saveToVault(s.vault, { placeId: id, ...(alias ? { alias } : {}) }) })
    } catch {
      setPoiNote('이 장소를 보관함에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
    } finally {
      poiBusy.current = false
    }
  }
  // POI 상세에서 일정 추가: DB 저장을 보장한 뒤 기존 addFromMap 경로를 그대로 쓴다.
  const addPoiToPlan = async (poi: MapPoi, alias: string) => {
    const name = alias.trim()
    if (!name || poiBusy.current) return
    poiBusy.current = true
    setPoiNote('')
    try {
      const id = await ensurePoiPlace(poi)
      addFromMap(id, name)
    } catch {
      setPoiNote('이 장소를 일정에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
    } finally {
      poiBusy.current = false
    }
  }
  // 상세 카드에서 '일정에 추가': 시트를 거치지 않고 카드에서 고른 일차 맨 끝에 바로 넣는다
  const addFromMap = (id: string, alias: string) => {
    // 카드에서 고른 일차 (일차 수를 넘지 않게 보정)
    const d = Math.min(addDay, n - 1)
    // 사용자가 입력한 가게 이름만 저장한다 (Google 이름 자동 복사 금지)
    const name = alias.trim()
    if (!name) return
    // 해당 일차 끝에 장소 항목 추가
    setOptUndo(null)
    up(t => { t.days[d].push({ id: uid(), kind: 'place', placeId: id, alias: name }) })
    // 카드를 닫고 추가한 일차를 열어 바로 확인할 수 있게 한다
    setSelResult(null); setSelPoi(null); setSel(null); setTabRaw(d); setScreen('plan')
  }

  // 일정 항목을 길찾기용 Stop 으로 변환
  const stopOf = (it: Item): Stop => {
    // 좌표 정보 (! 는 null 아님 단언)
    const p = coord(it)!
    // 상세 정보가 있으면 구글 장소 이름/placeId를 덧붙인다. 좌표-only 폴백에는 이름이 없다.
    const info = it.kind === 'place' ? infoOf(get(it.placeId)) : null
    return { lat: p.lat, lng: p.lng, ...(info?.source === 'google' && it.kind === 'place' ? { name: info.name, placeId: it.placeId } : {}) }
  }
  // 예약 한 줄을 그리는 함수 (JSX 를 반환하는 헬퍼)
  const bookingRow = (b: Booking, withDate = false) => (
    // 클릭하면 해당 예약 시트를 여는 버튼
    <button key={b.key} type="button" className="booking" onClick={() => openSheet(b.open)}>
      {/* 태그(항공/체크인 등) */}
      <span className="tag">{b.tag}</span>
      {/* 날짜(선택), 본문, 부가 설명 */}
      <span className="booking-text">{withDate && <small>{fmtDay(b.date)}</small>}{b.text}{b.sub && <small>{b.sub}</small>}</span>
    </button>
  )
  // 사용할 지도 구현체 (컴포넌트도 변수에 담을 수 있음)
  // 무료 OSM 타일 렌더러. Google Places 한도·키·스크립트 장애와 무관하게 저장 핀을 그린다.
  const MapImpl = VectorMap

  // 넓은 화면에서 장소 탐색 패널이 열려 있으면 검색·카테고리를 왼쪽으로 옮긴다.
  // 지도만 크게 보는 중에는 패널이 숨겨지므로 지도 오버레이 검색을 그대로 쓴다.
  const paneSearch = !mapOnly && screen === 'explore' && sheet?.type === 'add' && sheet.tab === 'place'

  // 화면 렌더링 (JSX = 템플릿). 상태에 따라 CSS 클래스를 조합
  return (
    <div className={'editor v-' + screen + (sheet ? ' with-sheet' : '') + (sheet && peek ? ' peek' : '') + (mapOnly ? ' map-only' : '') + (paneSearch ? ' show-pane-search' : '')}>
      {/* 상단 헤더 */}
      <header className="e-head">
        <div className="e-top">
          {/* 뒤로가기 버튼 */}
          <button type="button" className="icon" aria-label="여행 홈으로" onClick={onBack}><Icon d={I.back} size={22} /></button>
          {/* 여행 제목과 기간/도시 */}
          <div className="e-title">
            <h1>{trip.name}</h1>
            <p>{fmtPeriod(trip.start, trip.end)} · {[trip.country, trip.city].filter(Boolean).join(' · ')}</p>
          </div>
          {/* 여행 정보 수정 버튼 */}
          <button type="button" className="icon" aria-label="여행 정보 수정" onClick={onEditTrip}><Icon d={I.edit} /></button>
        </div>
        {/* 바로가기 버튼들: 각 버튼이 해당 시트를 연다 */}
        <nav className="shortcuts" aria-label="바로가기">
          {/* 항공권 (개수가 0이면 빈 문자열) */}
          <button type="button" onClick={() => openSheet({ type: 'add', tab: 'flight' })}><Icon d={I.plane} size={16} />항공권<b>{trip.flights.length || ''}</b></button>
          {/* 숙소 */}
          <button type="button" onClick={() => openSheet({ type: 'add', tab: 'stay' })}><Icon d={I.bed} size={16} />숙소<b>{trip.stays.length || ''}</b></button>
          {/* 준비물 (완료/전체 개수) */}
          <button type="button" onClick={() => openSheet({ type: 'checklist' })}><Icon d={I.check} size={16} />준비물<b>{trip.checklist.length ? `${trip.checklist.filter(c => c.done).length}/${trip.checklist.length}` : ''}</b></button>
          {/* 사올 것 (개수) */}
          <button type="button" onClick={() => openSheet({ type: 'shopping' })}><Icon d={I.shopping} size={16} />사올 것<b>{trip.shopping.length ? `${trip.shopping.filter(s => s.done).length}/${trip.shopping.length}` : ''}</b></button>
          {/* 가계부 */}
          <button type="button" onClick={() => openSheet({ type: 'budget' })}><Icon d={I.wallet} size={16} />가계부</button>
          {/* 보관함: 저장한 장소를 지도에 모아 보기 */}
          <button type="button" onClick={() => { location.hash = '#/vault' }}><Icon d={I.bookmark} size={16} />보관함<b>{state.vault.length || ''}</b></button>
          {/* 이미지 내보내기 */}
          <button type="button" onClick={() => openSheet({ type: 'export' })}><Icon d={I.image} size={16} />이미지</button>
        </nav>
      </header>

      {/* 지도 영역 */}
      <div className="e-map">
        {/* 지도 컴포넌트: 핀/결과/선택/카메라/내 위치를 props 로 전달하고 콜백으로 이벤트 수신 */}
        {/* fitKey 는 여행·일차 탭만 반영한다. 예전에는 시트 열림 여부(':sheet')까지 넣어
            카테고리를 누를 때마다(시트가 열리며) fit(pins) 가 실행돼 지도가 일정 핀 전체로
            튀었다. 시트는 지도 카메라와 무관하므로 키에서 뺀다. */}
        <MapImpl pins={pins} results={results} stays={stayPins} pois={poiPins} selectedPoiKey={selPoi?.key ?? null}
          selectedId={sel} selectedResultId={selResult} selectedStayId={selectedStayId} fitKey={trip.id + ':' + tab}
          focus={focus} me={me}
          onPin={onMapPin}
          onResult={selectResult}
          onPoi={selectPoi}
          onVectorPoi={selectVectorPoi}
          onStay={id => openSheet({ type: 'add', tab: 'stay', editId: id })}
          onView={onMapView} />
        {/* 지도 위에 얹는 UI */}
        <div className="map-ui">
          <div className="map-row">
            {/* 검색 폼 (넓은 탐색 화면에서는 같은 폼이 왼쪽 패널로 이동한다) */}
            <PlaceSearchForm value={q} onChange={setQ} onSubmit={submitSearch} />
            {/* 내 위치 버튼 (조회 중에는 비활성) */}
            <button type="button" className="map-btn" onClick={locate} disabled={geo.busy} aria-label="내 위치"><Icon d={I.locate} size={16} /><span>{geo.busy ? '확인 중…' : '내 위치'}</span></button>
            {/* 넓은 화면 전용: 목록 패널을 접어 지도를 전체 폭으로 본다 (모바일 CSS 에서는 숨김) */}
            <button type="button" className="map-btn map-expand" onClick={() => setMapOnly(v => !v)} aria-pressed={mapOnly} aria-label={mapOnly ? '목록 펼치기' : '지도 크게 보기'}>
              <Icon d={I.expand} size={16} /><span>{mapOnly ? '목록' : '지도 크게'}</span>
            </button>
          </div>
          {/* 카테고리 칩 목록 */}
          <CategoryChips cat={cat} onPick={pickCat} />
          {/* 위치 관련 안내 메시지 (있을 때만) */}
          {geo.msg && <p className="map-note" role="status">{geo.msg} <button type="button" className="link" onClick={() => setGeo({})}>닫기</button></p>}
          {/* 지도 이동 요청의 좌표를 찾지 못했을 때 잘못된 위치로 이동하지 않고 알린다. */}
          {focusNote && <p className="map-note" role="alert">{focusNote} <button type="button" className="link" onClick={() => setFocusNote('')}>닫기</button></p>}
          {poiNote && <p className="map-note" role="alert">{poiNote} <button type="button" className="link" onClick={() => setPoiNote('')}>닫기</button></p>}
        </div>
        {/* 지도가 움직였고 로딩 중이 아니면 이 지역 재검색 버튼 표시 (상세 카드가 열리면 자리 양보) */}
        {moved && !detail && explore.status !== 'loading' && (
          <button type="button" className="map-find" onClick={() => void run({ kind: 'nearby', cat })}><Icon d={I.search} size={14} />이 지역 {catOf(cat)!.find} 찾기</button>
        )}
        {/* 벡터 지도 기본 POI 조회: 확인 중이거나 후보가 여러 개일 때만 카드로 남긴다. */}
        {poiLookup && !detail && (
          <div className="map-card-wrap poi-lookup" role="dialog" aria-label="지도 장소 확인">
            <button type="button" className="icon map-card-x" aria-label="장소 확인 닫기" onClick={closePoiLookup}><Icon d={I.close} size={16} /></button>
            <div className="map-card-head">
              <div>
                <b>{poiLookup.vector.name}</b>
                <small>OpenStreetMap 지도에서 선택</small>
              </div>
            </div>
            {poiLookup.status === 'loading' && <p className="hint" role="status">장소 정보 확인 중…</p>}
            {poiLookup.status === 'ambiguous' && (
              <>
                <p className="hint">{poiLookup.result?.note ?? '이 근처에 비슷한 장소가 여러 개예요. 맞는 장소를 골라 주세요.'}</p>
                <ul className="poi-candidates">
                  {poiLookup.result?.candidates.map(c => (
                    <li key={c.key}>
                      <button type="button" className="pick-row" onClick={() => choosePoiCandidate(c)}>
                        <b>{c.name}</b>
                        <small>{[c.tag, c.address ?? c.area].filter(Boolean).join(' · ') || '주소 미확인'}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {poiLookup.status === 'manual' && (
              <p className="hint">{poiLookup.result?.note ?? '장소 정보를 확인하지 못했어요. 이름과 좌표를 직접 입력해 주세요.'}</p>
            )}
          </div>
        )}
        {/* 지도에서 장소를 누르면 그 자리에서 뜨는 상세 카드 (사진 갤러리·보관함·일정 추가·길찾기) */}
        {detail && (
          <div className="map-card-wrap">
            <PlaceDetail
              place={detail.p}
              alias={detail.alias}
              saved={saved}
              onClose={() => { setSelPoi(null); setSelResult(null); setSel(null) }}
              // 보관함 저장/해제 (컬렉션에서도 함께 정리). POI 는 places 행·스냅샷을 먼저 보장한다.
              onToggleSave={selPoi
                ? alias => void togglePoiSave(selPoi, alias)
                : alias => up((_, s) => {
                  if (saved) {
                    s.vault = s.vault.filter(v => v.placeId !== detail.p.id)
                    s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => x !== detail.p.id) })
                    return
                  }
                  saveToVault(s.vault, { placeId: detail.p.id, ...(alias ? { alias } : {}) })
                })}
              inPlan={detail.inPlan}
              // 일정 항목이 아닌 장소만 일차를 골라 바로 넣을 수 있다
              add={!detail.inPlan ? {
                value: Math.min(addDay, n - 1),
                onChange: setAddDay,
                onSubmit: alias => selPoi ? void addPoiToPlan(selPoi, alias) : addFromMap(detail.p.id, alias),
                options: trip.days.map((_, i) => ({ value: i, label: `${i + 1}일차 · ${fmtDay(dates[i])}` })),
              } : undefined}
            />
          </div>
        )}
      </div>

      {/* 일차 탭 영역 */}
      <div className="e-tabs">
        <div className="tabs" role="tablist" aria-label="일차">
          {/* 전체 탭 */}
          <button type="button" role="tab" aria-selected={tab === 'all'} className={tab === 'all' ? 'on' : ''} onClick={() => pickTab('all')}>전체</button>
          {/* 일차별 탭 (map 으로 반복 렌더링) */}
          {trip.days.map((_, i) => (
            <button key={i} type="button" role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => pickTab(i)}>
              {/* 일차 색상 점과 날짜 */}
              <i className="daydot" style={{ background: color(i) }} /><span>{i + 1}일차<small>{fmtDay(dates[i])}</small></span>
            </button>
          ))}
        </div>
        {/* 선택 모드면 일괄 삭제 버튼을, 아니면 선택·추가 버튼을 보여준다 */}
        {picking ? (
          <>
            {/* 고른 항목을 바로 지우는 버튼 (기존 Del 컴포넌트 재사용) */}
            <Del label={`선택 ${picked.length}개 삭제`} onDelete={deletePicked} />
            <button type="button" className="btn" onClick={endPick}>취소</button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={() => { setMoveMenu(null); setPicking(true) }}>선택</button>
            {/* 장소 추가 버튼 */}
            <button type="button" className="btn primary" onClick={() => openSheet({ type: 'add', tab: 'place' })}><Icon d={I.plus} size={16} />추가</button>
          </>
        )}
      </div>

      {/* 일정 목록 (key 가 바뀌면 통째로 새로 마운트) */}
      <main className="e-list" key={tab}>
        {/* 일차 이동 결과와 되돌리기. 다른 편집이 들어오면 사라진다. */}
        {moveUndo && (
          <div className="move-undo" role="status">
            <Icon d={I.cal} size={14} />
            <span>{moveUndo.count === 1 ? '장소 1개' : `장소 ${moveUndo.count}개`}를 {moveUndo.to + 1}일차로 옮겼어요.</span>
            <button type="button" className="link" onClick={undoMove}>실행 취소</button>
          </div>
        )}
        {moveNotice && <p className="move-notice" role="alert">{moveNotice}</p>}
        {/* 선택한 여러 항목을 한 번의 상태 변경으로 다른 일차에 보낸다. */}
        {picking && picked.length > 0 && (
          <div className="bulk-move" role="group" aria-label="선택한 장소 일차 이동">
            <p><b>{picked.length}개</b> 선택</p>
            <label>
              <span>이동할 일차</span>
              <select value={bulkTo ?? ''} onChange={e => setBulkDay(Number(e.target.value))} disabled={bulkTo === undefined}>
                {bulkTargets.map(d => <option key={d} value={d}>{d + 1}일차 · {fmtDay(dates[d])}</option>)}
                {bulkTo === undefined && <option value="">이동할 일차가 없어요</option>}
              </select>
            </label>
            <button type="button" className="btn primary" disabled={bulkTo === undefined}
              onClick={() => { if (bulkTo !== undefined) moveToDay(picked, bulkTo) }}>옮기기</button>
          </div>
        )}
        {/* 첫 진입에 빨간 오류를 띄우지 않는다. 부가 정보 조회만 막히고 저장 일정은 그대로 쓴다. */}
        {placeQuotaDead() && (
          <p className="hint">
            일부 최신 장소 정보를 불러올 수 없어요. 저장된 일정은 정상적으로 이용할 수 있어요.{' '}
            {failed.length > 0 && <button type="button" className="link" onClick={() => retryFailed()}>부가 정보 다시 시도</button>}
          </p>
        )}
        {/* 보여줄 일차마다 섹션 렌더링 */}
        {shown.map(d => {
          // 해당 일차의 항목들
          const items = trip.days[d]
          // 인접 항목 간 이동 구간(거리) 계산
          const lg = legs(items, coord)
          // 장소 개수
          const places = items.filter(it => it.kind === 'place').length
          // 총 이동 거리
          const total = routeLength(items, coord)
          // 장소 번호 카운터
          let k = 0
          return (
            // 일차 섹션 (CSS 변수 --c 로 일차 색상 전달)
            <section key={d} className="day" style={{ '--c': color(d) } as CSSProperties}>
              <header className="day-head">
                {/* 일차 제목과 날짜 */}
                <h2><b>day {d + 1}</b>{fmtDay(dates[d])}</h2>
                {/* 장소 수와 총 거리 */}
                <ul className="pills small"><li>{places}곳</li>{total > 0 && <li>{fmtDist(total)}</li>}</ul>
                {/* 동선 최적화와 기존 거리순 정렬을 한 그룹으로 묶어 좁은 열에서도 줄바꿈되게 한다 */}
                {items.filter(it => it.kind === 'place' && coord(it)).length >= 2 && (
                  <div className="day-tools">
                    <button type="button" className="link optimize-link" onClick={() => setOptDay(d)}><Icon d={I.spark} size={14} />동선 최적화</button>
                    {pins.filter(p => p.day === d).length > 2 && (
                      <button type="button" className="link" onClick={() => setSuggest({ day: d, order: suggestOrder(items, coord) })}><Icon d={I.sort} size={14} />거리순</button>
                    )}
                  </div>
                )}
              </header>

              {/* 적용 직후에만 이전 순서로 되돌릴 수 있다. 다른 수동 편집을 하면 스냅샷을 버린다. */}
              {optUndo?.day === d && (
                <div className="opt-undo" role="status">
                  <Icon d={I.spark} size={14} />
                  <span>동선 최적화를 적용했어요.</span>
                  <button type="button" className="link" onClick={() => { const snap = optUndo.items; setOptUndo(null); up(t => { t.days[d] = snap }) }}>이전 순서로 되돌리기</button>
                </div>
              )}

              {/* 이 일차에 대한 정렬 제안이 있으면 미리보기 표시 (?. = null-safe) */}
              {suggest?.day === d && (
                <div className="suggest" role="status">
                  {/* 제안된 순서가 있으면 미리보기, 없으면 이미 가까운 순서라는 안내 */}
                  {suggest.order ? (
                    <>
                      {/* 거리 변화 요약 */}
                      <p><b>첫 장소 기준 거리순 미리보기</b> · {fmtDist(total)} → {fmtDist(routeLength(suggest.order, coord))}</p>
                      {/* 제안된 장소 이름 순서 (시간 지정 항목은 고정 표시) */}
                      <p className="order">{suggest.order.flatMap(it => (it.kind === 'place' ? [placeName(get(it.placeId), it.alias) + (it.time ? '(고정)' : '')] : [])).join(' → ')}</p>
                      <div className="form-actions">
                        {/* 취소 버튼 */}
                        <button type="button" className="btn" onClick={() => setSuggest(null)}>취소</button>
                        {/* 제안된 순서를 실제로 적용 */}
                        <button type="button" className="btn primary" onClick={() => { const order = suggest.order!; up(t => { t.days[d] = order }) }}>이 순서로 적용</button>
                      </div>
                    </>
                  ) : (
                    <p>이미 가까운 순서예요. 시간 지정 항목은 고정돼요. <button type="button" className="link" onClick={() => setSuggest(null)}>닫기</button></p>
                  )}
                </div>
              )}

              {/* 이 날짜의 예약 행들 */}
              {bookings.filter(b => b.date === dates[d]).map(b => bookingRow(b))}
              {/* 이 날짜에 머무는 숙소: 체크인~체크아웃 또는 사용자가 고른 일차에 표시한다 */}
              {trip.stays.filter(s => stayDayIndexes(n, trip.start, s).includes(d)).map(s => (
                <button key={'stay-' + s.id} type="button" className="day-stay"
                  onClick={() => openSheet({ type: 'add', tab: 'stay', editId: s.id })}>
                  <Icon d={I.bed} size={14} />
                  <b>{placeName(get(s.placeId), s.alias ?? state.vault.find(v => v.placeId === s.placeId)?.alias, '저장된 숙소')}</b>
                  <small>{s.checkIn === dates[d] ? '체크인' : s.checkOut === dates[d] ? '체크아웃' : '숙박'}</small>
                </button>
              ))}
              {/* 일정이 없으면 빈 상태 안내 */}
              {!items.length && <p className="empty">아직 일정이 없어요. 지도에서 장소를 찾아 <b>일정에 추가</b>해보세요.</p>}

              {/* 타임라인 목록 */}
              <ol className="tl">
                {/* 항목마다 행 렌더링 (i 는 인덱스) */}
                {items.map((it, i) => {
                  // 이전 항목에서 이 항목까지의 이동 구간
                  const leg = lg[i]
                  // 장소면 번호 증가, 메모면 0
                  const num = it.kind === 'place' ? ++k : 0
                  // 장소 캐시 항목 (메모면 undefined)
                  const e = it.kind === 'place' ? get(it.placeId) : undefined
                  // 장소 상세 정보 (아직 없으면 undefined)
                  const p = infoOf(e)
                  // 저장 값만 있는 장소: Google 상세 없이도 이름을 보여주고, 좌표가 없으면 위치 미확인으로 남긴다.
                  const saved = it.kind === 'place' ? snapshotOf(it.placeId) : undefined
                  const noCoord = it.kind === 'place' && !coord(it)
                  return (
                    // 부모 DOM 없이 여러 요소를 묶는 Fragment (key 필요)
                    <Fragment key={it.id}>
                      {/* 이동 구간이 있으면 거리 링크 표시 (구글 지도 길찾기) */}
                      {leg && (
                        <li className="leg">
                          <a className="dist" href={dirUrl(stopOf(items[leg.from]), stopOf(it))} target="_blank" rel="noreferrer" title="Google Maps에서 길찾기">{fmtDist(leg.meters)}</a>
                        </li>
                      )}
                      {/* 항목 행: 드래그 앤 드롭으로 순서 변경 가능 (선택 모드에서는 끔) */}
                      <Hold id={'it-' + it.id} className={'row' + (sel === it.id && !picking ? ' sel' : '') + (picked.includes(it.id) ? ' picked' : '')} draggable={!picking}
                        onDragStart={ev => { drag.current = { day: d, idx: i }; ev.dataTransfer.effectAllowed = 'move' }}
                        onDragEnd={() => { drag.current = null }}
                        onDragOver={ev => { if (drag.current && (drag.current.day === d || tab === 'all')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move' } }}
                        onDrop={ev => {
                          ev.preventDefault()
                          const from = drag.current
                          drag.current = null
                          if (!from) return
                          if (from.day === d) move(d, from.idx, i)
                          else if (tab === 'all') {
                            const source = trip.days[from.day]?.[from.idx]
                            if (source) moveToDay([source.id], d)
                          }
                        }}
                        onHold={() => { setMoveMenu(null); setPicking(true); setPicked(p => (p.includes(it.id) ? p : [...p, it.id])) }}>
                        {/* 왼쪽 레일: 선택 모드면 체크박스, 아니면 장소 번호/점 */}
                        <span className="rail">
                          {picking
                            ? <input type="checkbox" checked={picked.includes(it.id)} onChange={() => togglePick(it.id)} aria-label="항목 선택" />
                            : num ? <span className="num">{num}</span> : <span className="dot" />}
                        </span>
                        {/* 항목 카드 버튼: 선택 모드면 고르기, 아니면 항목 선택 */}
                        <button type="button" className={'card' + (it.kind === 'memo' ? ' memo' : '')}
                          onClick={() => (picking ? togglePick(it.id) : setSel(it.id))}
                          aria-pressed={picking ? picked.includes(it.id) : sel === it.id}>
                          {/* 장소면 상세 표시, 메모면 텍스트만 표시 */}
                          {it.kind === 'place' ? (
                            <>
                              {/* 카테고리 아이콘 */}
                              <span className="tile"><Icon d={iconOf(p ?? {})} /></span>
                              {/* 장소 이름 */}
                              <b>{placeName(e, it.alias ?? saved?.name ?? state.vault.find(v => v.placeId === it.placeId)?.alias, '저장된 장소')}</b>
                              {/* 카테고리/원래 이름, 실패 또는 로딩 상태 문구 */}
                              <small>
                                {p ? `${catOf(p.cat)?.label ?? '장소'}${it.alias ? ` · ${p.name}` : ''}` : saved?.address ?? '일정에 저장됨'}
                              </small>
                              {noCoord && <small className="hint">지도 위치 미확인 · 일정과 메모는 정상 저장됨</small>}
                              {/* 메모가 있으면 표시 */}
                              {it.memo && <span className="note">{it.memo}</span>}
                            </>
                          ) : <span className="note">{it.text}</span>}
                        </button>
                        {/* 행 오른쪽 동작 버튼들 (선택 모드에서는 숨김) */}
                        {!picking && (
                          <span className="acts">
                            {/* 위로 이동 (첫 항목은 비활성) */}
                            <button type="button" aria-label="위로 이동" disabled={i === 0} onClick={() => move(d, i, i - 1)}><Icon d={I.up} size={16} /></button>
                            {/* 아래로 이동 (마지막 항목은 비활성) */}
                            <button type="button" aria-label="아래로 이동" disabled={i === items.length - 1} onClick={() => move(d, i, i + 1)}><Icon d={I.down} size={16} /></button>
                            {/* 수정 시트 열기 */}
                            <button type="button" aria-label="수정" onClick={() => { setSel(it.id); openSheet({ type: 'item', day: d, id: it.id }) }}><Icon d={I.edit} size={15} /></button>
                            {/* 더보기: 다른 일차로 이동 메뉴를 펼친다 */}
                            <button type="button" aria-label="더보기" aria-haspopup="menu" aria-expanded={moveMenu === it.id} aria-controls={'move-menu-' + it.id}
                              onClick={() => setMoveMenu(id => (id === it.id ? null : it.id))}><Icon d={I.more} size={16} /></button>
                          </span>
                        )}
                      </Hold>
                      {/* 카드 아래에 펼치는 일차 선택 메뉴. 현재 일차는 비활성, 중복 일차는 이유와 함께 비활성. */}
                      {moveMenu === it.id && !picking && (
                        <li className="move-menu" id={'move-menu-' + it.id} role="menu" aria-label="다른 일차로 이동">
                          <div className="move-menu-head"><b>다른 일차로 이동</b><span>현재 {d + 1}일차</span></div>
                          <div className="move-days">
                            {trip.days.map((_, di) => {
                              const duplicate = it.kind === 'place' && di !== d && trip.days[di].some(x => x.kind === 'place' && x.placeId === it.placeId)
                              return (
                                <button key={di} type="button" role="menuitem" disabled={di === d || duplicate} aria-current={di === d ? true : undefined}
                                  onClick={() => moveToDay([it.id], di)}>
                                  <b>{di + 1}일차</b>
                                  <small>{fmtDay(dates[di])}</small>
                                  {di === d ? <em>현재</em> : duplicate ? <em>이미 있음</em> : null}
                                </button>
                              )
                            })}
                          </div>
                        </li>
                      )}
                    </Fragment>
                  )
                })}
              </ol>
              {/* 일차별 장소/메모 추가 버튼 */}
              <div className="day-add">
                {/* 이 일차에 장소 추가 */}
                <button type="button" onClick={() => { setAddDay(d); openSheet({ type: 'add', tab: 'place' }) }}>장소 추가</button>
                {/* 이 일차에 메모 추가 */}
                <button type="button" onClick={() => { setAddDay(d); openSheet({ type: 'add', tab: 'memo' }) }}>메모 추가</button>
              </div>
            </section>
          )
        })}
        {/* 전체 탭에서 기간 밖 예약이 있으면 별도 섹션으로 표시 */}
        {tab === 'all' && outside.length > 0 && (
          <section className="day">
            <header className="day-head"><h2><b>여행 기간 밖 예약</b></h2></header>
            {/* 날짜를 포함해 예약 행 렌더링 */}
            {outside.map(b => bookingRow(b, true))}
          </section>
        )}
      </main>

      {/* 여행 도구 섹션 (휴대폰의 도구 화면) */}
      <section className="tools" aria-label="여행 도구">
        <h2>여행 도구</h2>
        {/* [아이콘, 라벨, 부가문구, 클릭동작] 튜플 배열을 버튼으로 변환 (as const = 읽기 전용 튜플) */}
        {([
          [I.plane, '항공권', `${trip.flights.length}건`, () => openSheet({ type: 'add', tab: 'flight' })],
          [I.bed, '숙소', `${trip.stays.length}곳`, () => openSheet({ type: 'add', tab: 'stay' })],
          [I.check, '준비물 체크리스트', `${trip.checklist.filter(c => c.done).length}/${trip.checklist.length}`, () => openSheet({ type: 'checklist' })],
          [I.shopping, '사올 것 리스트', `${trip.shopping.filter(s => s.done).length}/${trip.shopping.length}`, () => openSheet({ type: 'shopping' })],
          [I.wallet, '여행 가계부', `${trip.expenses.length}건`, () => openSheet({ type: 'budget' })],
          [I.image, '일정 이미지 저장', '', () => openSheet({ type: 'export' })],
          [I.edit, '여행 정보 수정', '', onEditTrip],
        ] as const).map(([icon, label, sub, run]) => (
          <button key={label} type="button" className="tool-row" onClick={run}><span className="tile"><Icon d={icon} /></span>{label}<small>{sub}</small><Icon d={I.arrow} size={16} /></button>
        ))}
      </section>

      {/* 하단 내비게이션 (휴대폰) — 넓은 화면에서는 같은 DOM 이 왼쪽 레일이 된다 */}
      <BottomNavigation label="여행 메뉴" items={[
        { id: 'home', label: '여행 홈', icon: I.home, onClick: onBack },
        { id: 'plan', label: '일정', icon: I.cal, active: screen === 'plan', onClick: () => { setMapOnly(false); setScreen('plan'); closeSheet(); scrollTo({ top: 0, behavior: smooth() }) } },
        { id: 'explore', label: '장소 탐색', icon: I.search, active: screen === 'explore', onClick: () => { setMapOnly(false); setScreen('explore'); setPeek(false); setSheet({ type: 'add', tab: 'place' }) } },
        { id: 'tools', label: '여행 도구', icon: I.check, active: screen === 'tools', onClick: () => { setMapOnly(false); setScreen('tools'); closeSheet() } },
        { id: 'vault', label: '저장', icon: I.bookmark, onClick: () => { location.hash = '#/vault' } },
      ]} />

      {/* 동선 최적화: 사용자가 '적용'을 누르기 전에는 원본 일정을 바꾸지 않는다. */}
      {optIndex != null && (
        <Optimizer
          day={optIndex}
          date={dates[optIndex]}
          items={trip.days[optIndex]}
          coord={coord}
          info={it => (it.kind === 'place' ? infoOf(get(it.placeId)) : null)}
          nameOf={it => (it.kind === 'place' ? placeName(get(it.placeId), it.alias, '장소') : it.text)}
          lodging={optLodging}
          onClose={() => setOptDay(null)}
          onApply={order => {
            const d0 = optIndex
            const snapshot = trip.days[d0].map(it => ({ ...it }))
            setOptUndo({ day: d0, items: snapshot })
            up(t => { t.days[d0] = order }, true)
            setOptDay(null)
          }}
        />
      )}

      {/* 시트가 열려 있을 때만 Sheet 컴포넌트 렌더링 (많은 props 와 콜백 전달) */}
      {sheet && (
        <Sheet trip={trip} vault={state.vault} collections={state.collections} up={up} mode={sheet} setMode={setSheet} close={closeSheet} peek={peek} onPeek={() => setPeek(p => !p)}
          day={Math.min(addDay, n - 1)} setDay={setAddDay} get={get}
          query={q} setQuery={setQ} onSearch={submitSearch} cat={cat} onCat={pickCat}
          explore={explore} more={more} onLoadMore={() => void loadMore()} openOnly={openOnly} setOpenOnly={setOpenOnly} selectedResultId={selResult} onSelectResult={selectResult}
          onRetrySearch={() => { if (lastQuery.current) void run(lastQuery.current) }}
          nearbyStays={async () => { const list = view.current ? await searchNearby('lodging', view.current) : []; remember(list); return list }}
          search={async text => { const list = view.current ? await searchText(text, view.current) : []; remember(list); return list }}
          hotPepperSearch={hotPepperSearch}
          initialLink={linkShare?.url}
          onInitialLinkConsumed={() => setLinkShare(undefined)}
          onAdded={(day, id) => { setSel(id); if (tab !== 'all' && tab !== day) setTabRaw(day); scrollToEl('it-' + id, 'nearest') }} />
      )}
    </div>
  )
}
