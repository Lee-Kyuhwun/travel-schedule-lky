/**
 * @file TripHome.tsx — 여행 홈: 여행을 고르면 먼저 보이는 콘텐츠 중심 화면
 *
 * 역할: 대표 사진·기간·D-Day, 도시 전환, 카테고리(전체·맛집·카페·관광·편의점·쇼핑), 대표 음식, 편집 추천 장소,
 *       테마 코스, 지역별 추천, Google 실시간 인기 장소를 보여주고, 카드에서 바로 저장·일정 추가·지도 보기를 한다.
 * 비용 원칙: 진입만으로는 Google 지도나 Places를 부르지 않는다. 장소 ID와 편집 콘텐츠를 정적으로 제공한다.
 *       Google 상세와 실시간 Google·Hot Pepper 결과는 사용자가 상세 또는 불러오기를 연 뒤에만 조회한다.
 * 의존성: `curation.ts`(편집 데이터), `lib/curatedPlace.ts`(place_id 연결), `places.ts`(검색·캐시), `PlaceDetail`, `Explore`(저장·추가 규칙),
 *       `photos.ts`(위키백과 사진), `cities.ts`.
 * 데이터 흐름: props.trip → citiesOfTrip() → 도시 탭 → 섹션 렌더 → 카드 탭 → resolveSpot() → PlaceDetail → update() → store → DB.
 * Java 대응: 화면 컨트롤러 + 뷰. 정적 콘텐츠(설정 데이터)와 외부 API 결과를 한 화면 모델로 합친다.
 * 학습 문법: useState/useEffect/useMemo/useRef, IntersectionObserver(지연 로딩), 조건부 렌더링, 컴포넌트 분리.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addDays, catOf, fmtDay, fmtPeriod, sortResults, type AppState, type Cat, type PlaceInfo, type Trip } from './logic'
import { infoOf, placeQuotaDead, remember, searchErrorMessage, searchQuotaDead, searchPopular, searchText, seedPlaces, usePlaces, PLACE_QUOTA_MESSAGE, SEARCH_QUOTA_MESSAGE } from './places'
import { cityOf, cityView, type City } from './cities'
import {
  HOME_CATS, JP_EMERGENCY, SPOTS, citiesOfTrip, coursesOf, ddayLabel, guideOf, nearbySpots, spotOf, spotsOf, todayIso,
  type Course, type Dish, type HomeCat, type Kind, type NearbyAnchor, type Spot,
} from './curation'
import { curatedIdOf, findNear, loadCuratedIds, resolveSpot } from './lib/curatedPlace'
import { HotPepperError, arrangeMixed, inJapan, mixShops, searchFoodHotPepper, searchHotPepper, type HotPepperShop, type Mixed, type MixSort } from './hotpepper'
import { useKoText } from './translate'
import { useKoName } from './placeName'
import { dailyDiverseOrder, displayShop, diversifyMixed, isFoodVenue } from './jaKo'
import { readRecentFoodKeys, rememberRecentFoodKeys } from './recentFoods'
import { copyText } from './copy'
import { buildTripShareUrl, encodeTripShare } from './lib/tripShare'
import { I, Icon, iconOf } from './Cover'
import { PlaceDetail } from './PlaceDetail'
import { hoursSummaryOf, menuPriceOf, practicalForPlace, reservationBadgeOf } from './placePractical'
import { addPlace, toggleSave } from './Explore'
import { DiscoverJumpNav, DiscoveryCard, DiscoveryCover, DiscoveryFeed, DiscoveryHeader, DiscoveryShelf, SpotEvidence, SpotPhoto } from './TripDiscovery'
import { SnsTrendSection, snsPreviewSpots } from './SnsTrend'
import { InstagramSection } from './InstagramEmbed'
import { rememberPlaceCoords } from './lib/placeCoordCache'
import { DISCOVERY_EVIDENCE } from './discoveryEvidence'
import { appendDiscoveryPage, loadDiscovery, toSpot, type DiscoveryFeedData } from './lib/discovery'
import type { MapPlaceTarget } from './lib/mapFocus'
import { cachedPlaceCoord, loadPlaceCoords } from './lib/placeCoordCache'
import { ConviniHome } from './ConviniScreen'
import { JapanShopping } from './JapanShopping'
import dynamic from 'next/dynamic'
import { JapanThemes } from './JapanThemes'
import { broadcastSpotsOf } from './broadcastGuide'
import { AreaCourseGuide } from './AreaCourseGuide'
import type { ConviniBrand, ConviniTheme } from './convini'
import { BottomNavigation, Button, EmptyState, Modal as UiModal, MoreButton, SectionTitle, Toast } from './ui'
import { AIRPORT_GROUPS, ENDED_PASS_NOTE, KANSAI_PASSES, TRANSIT_MODES, TRANSPORT_CHECKED_AT, TRANSPORT_INTRO } from './transport'
import { freshnessSuffix } from './freshness'
import { TripStatusPanel } from './TripStatusPanel'
import { TripRecordSection } from './TripRecordSection'

import { tripRecord } from './tripRecord'
import { SeasonalEvents } from './SeasonalEvents'
import { eventSpot, type KansaiEvent } from './events'
import { timeZoneOfCountry, todayInZone, tripStatus } from './tripPhase'
import { NowCard, useKansaiNow, type NowItem } from './kansaiNowCards'
import { findKansaiPhoto, gourmetPhotoPath, loadKansaiPhotos } from './kansaiPhotos'
import type { GourmetRestaurant } from './kansaiGourmet'
import { placeOneLiner } from './lib/placeOneLiner'

const KansaiGourmetGuide = dynamic(() => import('./KansaiGourmetGuide').then(module => module.KansaiGourmetGuide))
const GourmetTabs = dynamic(() => import('./KansaiGourmetGuide').then(module => module.GourmetTabs))
const GourmetList = dynamic(() => import('./KansaiGourmetGuide').then(module => module.GourmetList))
// 첨부 맛집 카탈로그가 있는 도시(KansaiGourmetGuide 의 GOURMET_CITIES 와 같다)
const hasGourmetCity = (id: string) => ['osaka', 'kyoto', 'nara'].includes(id)
const KansaiSpotGuide = dynamic(() => import('./KansaiSpotGuide').then(module => module.KansaiSpotGuide))

type Update = (fn: (d: AppState) => void) => void
/** 지도 화면의 하위 화면 (Editor 의 screen 과 같은 값) */
export type MapScreen = 'plan' | 'explore' | 'tools'

type Props = {
  trip: Trip
  state: AppState
  update: Update
  onBack: () => void
  /** 추천 좌표를 넘겨 Google 상세 조회와 지도 이동을 분리한다. */
  onOpenMap: (screen: MapScreen, place?: MapPlaceTarget) => void
  onOpenVault: () => void
  /** 편의점 도감: 테마 또는 브랜드를 골라 전체 화면으로 이동한다. */
  onOpenConvini: (theme?: ConviniTheme, brand?: ConviniBrand) => void
  /** 편의점 상품을 담은 기존 사올 것 시트를 바로 연다. */
  onOpenShopping: () => void
}

// 카테고리 → 큐레이션 종류 / Google 카테고리
const KINDS: Partial<Record<HomeCat, Kind[]>> = { food: ['food'], cafe: ['cafe', 'dessert'], sight: ['sight'], shopping: ['shopping'] }
const LIVE_CAT: Partial<Record<HomeCat, Cat>> = { food: 'restaurant', cafe: 'cafe', sight: 'sight', shopping: 'shopping', lodging: 'lodging' }
// Nearby 최대치. 음식 칩은 호텔·백화점 안 식당을 걸러 내므로(fitsFoodCat) 적게 받으면 목록이 거의 비고, 호출 비용은 개수와 무관하게 1회다.
const LIVE_MAX = 20
const DISH_CATEGORIES: Record<string, string> = { takoyaki: '타코야키', okonomiyaki: '오코노미야키', kushikatsu: '쿠시카츠', ramen: '라멘', udon: '우동', curry: '카레', dessert: '디저트' }

// 상세 모달에 띄울 대상: 편집 추천(spot) 또는 Google 결과(place)
type Pick = { spot?: Spot; hp?: HotPepperShop; title?: string; placeId?: string; kansaiPhotoPath?: string | null; status: 'loading' | 'ok' | 'notfound' | 'error'; message?: string }
// Google 실시간 목록 상태
// hp: off = 부르지 않음/키 미설정(정상), ok = 조합함, error = Hot Pepper 만 실패(Google 결과는 그대로)
type Live = { title: string; status: 'loading' | 'ok' | 'error'; items: Mixed<PlaceInfo>[]; hp: 'off' | 'ok' | 'error'; message?: string }
/** Hot Pepper 검색 반경 코드: 5 = 3km (도시 중심 기준) */
const HP_RANGE = 5
/** Hot Pepper 단독 가게를 Google 장소와 이을 때 허용 거리(m). 편집 추천(1.5km)보다 훨씬 엄격하다. */
const HP_LINK_M = 150

export function TripHome({ trip, state, update, onBack, onOpenMap, onOpenVault, onOpenConvini, onOpenShopping }: Props) {
  const get = usePlaces()
  const cities = useMemo(() => citiesOfTrip(trip.city), [trip.city])
  const [cityId, setCityId] = useState(cities[0]?.id ?? '')
  const city = cities.find(c => c.id === cityId) ?? cities[0]
  const [query, setQuery] = useState('')
  const [dishGuide, setDishGuide] = useState<Dish | 'all' | null>(null)
  const [cat, setCat] = useState<HomeCat>('all')
  const [pick, setPick] = useState<Pick | null>(null)
  const [live, setLive] = useState<Live | null>(null)
  // DB 수집 피드. 도시를 바꾸면 다시 읽고, 실패하면 정적 큐레이션으로 폴백한다.
  const [discovery, setDiscovery] = useState<DiscoveryFeedData | null>(null)
  // 수집 피드가 도착하기 전에 정적 피드를 먼저 그리면, 위에 SNS 섹션이 삽입되며
  // 이미 보이던 피드가 아래로 밀린다(CLS). 성공·실패가 확정된 뒤 한 번만 그린다.
  const [discoveryReady, setDiscoveryReady] = useState(false)
  const [spotGuideOpen, setSpotGuideOpen] = useState(false)
  useEffect(() => {
    if (!pick || pickPushed.current) return
    pickPushed.current = true
    history.pushState({ pinlogPlace: true }, '', location.hash.replace(/\/place$/, '') + '/place')
  }, [pick])
  useEffect(() => {
    // 새로고침으로 /place 에 들어오면 상세 상태가 없으므로 여행 홈 주소로 정리한다.
    if (location.hash.endsWith('/place')) history.replaceState(history.state, '', location.hash.replace(/\/place$/, ''))
    const onPop = () => { if (pickPushed.current) { pickPushed.current = false; pickReq.current++; setPick(null) } }
    addEventListener('popstate', onPop)
    return () => removeEventListener('popstate', onPop)
  }, [])
  // NOW 선반 뒤에 붙일 첨부 패키지 카드(근거 확인과 무관하게 보여 준다)
  const nowData = useKansaiNow(city?.id ?? '')
  // 첨부 장소는 좌표가 있어 검색 목록을 거치지 않고 바로 상세를 연다(행사 카드와 같은 폴백 ID 방식, Google 호출 0회).
  const openNowItem = (x: NowItem) => {
    if (!city) return
    const kansaiPhotoPath = x.photo ?? null
    const kind = x.k.startsWith('t:') || x.k.startsWith('g:') ? 'food' : 'sight'
    if (x.lat == null || x.lng == null) {
      void openByName(x.ja, x.ko, { path: kansaiPhotoPath, kind, url: x.url })
      return
    }
    pickReq.current++
    const spot: Spot = { key: `kansai:${x.k}`, city: city.id, kind, ko: x.ko, ja: x.ja, area: x.area ?? '', tag: x.cat ?? '', intro: x.why ?? '', lat: x.lat, lng: x.lng, source: { label: '첨부 자료', url: x.url ?? '' } }
    setDone(null)
    setPick({ spot, placeId: fallbackSpotId(spot), kansaiPhotoPath, status: 'ok' })
  }
  const nowCard = (x: NowItem) => <NowCard key={x.k} x={x} onOpen={openNowItem} />
  const nowExtra = nowData ? { fresh: nowData.fresh.map(nowCard), social: [...nowData.rising, ...nowData.buzz.filter(b => !nowData.rising.some(r => r.k === b.k))].map(nowCard), night: nowData.night.map(nowCard), korean: nowData.korean.map(nowCard), cafe: nowData.cafe.map(nowCard), dessert: nowData.dessert.map(nowCard), tamnik: (nowData.tamnik ?? []).map(nowCard) } : undefined
  const [done, setDone] = useState<{ text: string; place?: MapPlaceTarget; plan?: boolean } | null>(null)
  // 앵커 이동: 지연 렌더 챕터를 먼저 펼친 뒤 한 번 더 스크롤한다.
  const [jump, setJump] = useState<{ id: string; key: number } | null>(null)
  const shareTrip = async () => {
    try {
      const token = await encodeTripShare(trip, state.vault)
      const url = buildTripShareUrl(window.location.origin, window.location.pathname, trip.id, token)
      const ok = await copyText(url)
      setDone({ text: ok ? '공유 링크를 복사했어요. 다른 기기에서 열면 일정이 복원돼요.' : '공유 링크를 만들었지만 복사하지 못했어요. 주소창의 링크를 이용해 주세요.' })
    } catch {
      setDone({ text: '공유 링크를 만들지 못했어요.' })
    }
  }
  const req = useRef(0)
  // 상세 모달 요청 번호: 닫거나 다른 카드·도시로 바꾼 뒤 늦게 온 응답을 버린다
  const pickReq = useRef(0)
  // place_id 캐시를 읽은 뒤 카드(저장됨·평점)를 다시 그리기 위한 값
  const [, setTick] = useState(0)
  // 화면을 떠나면 진행 중인 코스 추가를 멈춘다(남은 Text Search 방지)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const today = todayIso()
  const dday = ddayLabel(today, trip.start, trip.end)
  // 여행 상태는 목적지 시간대로 판정한다. 일본권은 JST=KST 라 국내 시간과 같다.
  const status = tripStatus(trip.start, trip.end, todayInZone(timeZoneOfCountry(city?.code)))
  // 여행 기록 요약: 여행 후(after)에만 값이 있고, 나머지 상태에서는 null 이라 아무것도 그리지 않는다.
  const record = tripRecord(trip, status, state.vault)
  // 여행 중이면 오늘 일정의 첫 장소를 다음 방문 장소로 안내한다(없으면 버튼 숨김).
  let nextName: string | undefined
  let nextTarget: MapPlaceTarget | undefined
  if (status.dayIndex != null) {
    const item = trip.days[status.dayIndex]?.find(it => it.kind === 'place')
    if (item && item.kind === 'place') { nextName = item.alias || '장소'; nextTarget = { id: item.placeId, ...(nextName ? { name: nextName } : {}) } }
  }
  // 일정 추가 기본 일차: 여행 중이면 오늘, 아니면 1일차
  const todayIndex = Math.round((Date.parse(today) - Date.parse(trip.start)) / 864e5)
  const [day, setDay] = useState(todayIndex >= 0 && todayIndex < trip.days.length ? todayIndex : 0)
  const dayOptions = trip.days.map((_, i) => ({ value: i, label: `${i + 1}일차 · ${fmtDay(addDays(trip.start, i))}` }))

  // 다른 화면에서 내려와 있던 스크롤 위치를 버리고 히어로부터 보여준다
  useEffect(() => { scrollTo(0, 0) }, [trip.id])

  // 도시를 바꾸면 수집 피드를 한 번 읽는다(같은 도시는 5분 캐시). 실패하면 기존 정적 섹션을 그대로 쓴다.
  useEffect(() => {
    if (!city) { setDiscovery(null); setDiscoveryReady(true); return }
    let active = true
    setDiscovery(null)
    setDiscoveryReady(false)
    void loadDiscovery(city.id)
      .then(data => { if (active) { setDiscovery(data); setDiscoveryReady(true) } })
      .catch(() => { if (active) { setDiscovery(null); setDiscoveryReady(true) } })
    return () => { active = false }
  }, [city?.id])

  // 도시를 바꾸면 그 도시의 place_id 캐시를 Supabase 에서 한 번 읽는다 (Google 호출 아님)
  useEffect(() => {
    if (!city) return
    const missing = spotsOf(city.id).filter(s => !curatedIdOf(s.key)).map(s => s.key)
    if (!missing.length) return
    let dead = false
    void loadCuratedIds(missing).then(() => { if (!dead) setTick(t => t + 1) })
    return () => { dead = true }
  }, [city])

  // 상세는 트리플처럼 별도 페이지로 보인다. 열 때 히스토리를 한 칸 쌓아 브라우저·기기 뒤로가기로 닫히게 한다.
  const pickPushed = useRef(false)
  const closePick = () => {
    pickReq.current++
    if (pickPushed.current) { pickPushed.current = false; history.back() }
    setPick(null)
  }
  const changeCity = (id: string) => { setSpotGuideOpen(false); setDiscoveryReady(false); setDiscovery(null); setCityId(id); setCat('all'); setQuery(''); setLive(null); setJump(null); req.current++; closePick() }

  useEffect(() => {
    if (!jump) return
    let second = 0
    let retry = 0
    let settle = 0
    const move = () => {
      const target = document.getElementById(jump.id) ?? (jump.id === 'discover-nearby' ? document.getElementById('discover-mine') : null)
      if (!target) return
      // 긴 페이지를 부드럽게 훑으면 지연 챕터가 뒤늦게 펼쳐질 때 목적지를 지나친다.
      // 앵커는 즉시 이동시키고, 레이아웃이 자리 잡은 뒤 한 번 더 위치를 맞춘다.
      const root = document.documentElement
      const previous = root.style.scrollBehavior
      root.style.scrollBehavior = 'auto'
      target.scrollIntoView({ block: 'start' })
      root.style.scrollBehavior = previous
    }
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        move()
        // Lazy 챕터 안쪽 id 는 첫 커밋에는 없을 수 있어 늦게 한 번 더 맞춘다.
        retry = window.setTimeout(move, 240)
        settle = window.setTimeout(move, 600)
      })
    })
    return () => {
      cancelAnimationFrame(first)
      if (second) cancelAnimationFrame(second)
      clearTimeout(retry)
      clearTimeout(settle)
    }
  }, [jump])

  // Google 실시간 목록: 사용자가 칩·버튼을 눌렀을 때만 호출한다.
  // hp 를 넘기면 일본 현지 맛집(Hot Pepper)을 함께 불러 Google 결과에 덧입힌다. 두 요청은 서로의 실패에 영향을 주지 않는다.
  const loadLive = async (title: string, run: () => Promise<PlaceInfo[]>, hp?: { at: City; keyword?: string; food?: boolean }) => {
    const my = ++req.current
    setLive({ title, status: 'loading', items: [], hp: 'off' })
    const useHp = !!hp && inJapan(hp.at.lat, hp.at.lng)
    const [g, h] = await Promise.allSettled([
      run(),
      useHp
        ? hp!.food
          ? searchFoodHotPepper({ lat: hp!.at.lat, lng: hp!.at.lng, range: HP_RANGE })
          : searchHotPepper({ lat: hp!.at.lat, lng: hp!.at.lng, range: HP_RANGE, count: 100, ...(hp!.keyword ? { keyword: hp!.keyword } : {}) })
        : Promise.resolve(null),
    ])
    if (my !== req.current) return
    const google = g.status === 'fulfilled' ? g.value : []
    remember(google)
    const shops = h.status === 'fulfilled' && h.value ? h.value.shops.filter(isFoodVenue) : []
    // 키 미설정은 정상 상태로 보고 조용히 Google 만 보여준다. 그 밖의 Hot Pepper 오류는 작은 안내만.
    const hpState: Live['hp'] = !useHp ? 'off' : h.status === 'fulfilled' ? 'ok'
      : h.reason instanceof HotPepperError && h.reason.code === 'not_configured' ? 'off' : 'error'
    if (g.status === 'rejected' && !shops.length) {
      setLive({ title, status: 'error', items: [], hp: hpState, message: searchErrorMessage(g.reason) })
      return
    }
    setLive({ title, status: 'ok', items: mixShops(google, shops), hp: hpState })
  }
  const loadCat = (c: HomeCat, target = city) => {
    const gc = LIVE_CAT[c]
    if (!gc || !target) return
    // 맛집·카페만 현지 맛집 API 를 조합한다(관광·쇼핑·숙소는 Hot Pepper 대상이 아님)
    const hp = c === 'food' ? { at: target, food: true } : c === 'cafe' ? { at: target, keyword: 'カフェ' } : undefined
    void loadLive(`${target.name} ${catOf(gc)?.label ?? ''}`, async () => sortResults(await searchPopular(gc, cityView(target), LIVE_MAX), gc), hp)
  }
  // 목록 머리의 도시 드롭다운: 도시만 바꾸고 보던 카테고리 목록을 그 도시로 다시 불러온다
  const switchListCity = (id: string) => {
    const next = cities.find(c => c.id === id)
    if (!next) return
    setCityId(id); closePick()
    if (LIVE_CAT[cat]) loadCat(cat, next)
  }
  const pickCat = (c: HomeCat) => {
    setCat(c); setQuery(''); req.current++; setLive(null)
  }
  const searchDish = (d: Dish) => {
    if (!city) return
    setCat('food')
    void loadLive(`‘${d.name}’ 맛집`, () => searchText(`${d.ja} ${city.name}`, cityView(city)), { at: city, keyword: d.ja })
  }
  // 테마 가이드의 ‘찾기’는 기존 검색 화면으로 넘긴다. 가이드 자체는 API를 부르지 않는다.
  const searchTheme = (term: string, label: string, kind: 'food' | 'shopping') => {
    if (!city) return
    setQuery('')
    setCat(kind)
    req.current++
    setLive(null)
    closePick()
    void loadLive(`${city.name} ${label}`, () => searchText(`${term} ${city.name}`, cityView(city)),
      kind === 'food' ? { at: city, keyword: term } : undefined)
    scrollTo(0, 0)
  }

  // 사진과 지점의 연결은 첨부 ID로 유지하고, Google 검색 결과는 같은 지점으로 확인될 때만 사용한다.
  const openByName = async (term: string, label: string, photo: { path: string | null; kind: Kind; city?: string; id?: string; address?: string; url?: string }) => {
    const at = (photo.city ? cityOf(photo.city) : undefined) ?? city
    if (!at) return
    const my = ++pickReq.current
    setDone(null)
    setPick({ title: label, status: 'loading' })
    const source = photo.path ? (await loadKansaiPhotos().catch(() => [])).find(x => x.u === photo.path) : undefined
    if (my !== pickReq.current) return
    const id = photo.id ?? source?.p
    let message: string | undefined
    try {
      const list = await searchText(`${term} ${photo.address || at.name}`, cityView(at))
      if (my !== pickReq.current) return
      const matches = id ? list.filter(p => p.id === id) : source
        ? list.filter(p => findKansaiPhoto([source], { names: [p.name, p.nativeName], lat: p.lat, lng: p.lng }))
        : list.filter(p => [term, label].includes(p.name))
      if (matches.length === 1) {
        remember(matches)
        setPick({ title: label, placeId: matches[0].id, kansaiPhotoPath: photo.path, status: 'ok' })
        return
      }
    } catch (e) {
      message = searchErrorMessage(e)
    }
    if (my !== pickReq.current) return
    if (source) {
      const spot: Spot = { key: `kansai:${source.u}`, city: at.id, kind: photo.kind, ko: label, ja: term, area: '', tag: '', intro: '',
        lat: source.lat, lng: source.lng, source: { label: '첨부 자료', url: photo.url ?? source.page ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(term)}${id ? '&query_place_id=' + encodeURIComponent(id) : ''}` } }
      if (id) seedPlaces([{ id, name: label, lat: source.lat, lng: source.lng, country: 'JP', cat: 'sight' }])
      setPick({ spot, placeId: id ?? fallbackSpotId(spot), kansaiPhotoPath: photo.path, status: 'ok' })
    } else {
      setPick({ title: label, status: message ? 'error' : 'notfound', message })
    }
  }
  const openGourmet = (place: GourmetRestaurant) => void openByName(place.nameJp, place.nameKr, {
    path: gourmetPhotoPath(place.id) ?? null, kind: 'food', city: place.city, address: place.addressJp, url: place.tabelogUrl,
  })

  /**
   * Google 한도·검색 실패에도 추천 카드를 열고 저장·일정 추가할 수 있게 하는 폴백 ID.
   * OSM 좌표를 함께 캐시해 지도·동선 화면이 Google 상세 없이도 위치를 찾게 한다.
   */
  const fallbackIdFor = (spot: Spot) => 'pinlog-' + spot.key.replace(/[^a-z0-9-]/gi, '-')
  const fallbackSpotId = (spot: Spot) => {
    const id = fallbackIdFor(spot)
    seedPlaces([{ id, name: spot.ko, lat: spot.lat, lng: spot.lng, country: 'JP', cat: spot.kind === 'food' ? 'restaurant' : undefined }])
    rememberPlaceCoords([{ id, lat: spot.lat, lng: spot.lng }])
    return id
  }

  // 방송·유튜브 큐레이션은 Google 검색을 호출하지 않고 확인된 좌표로 바로 연다.
  // 이미 저장한 카드도 같은 합성 ID를 쓰므로 새로고침 뒤 저장 상태가 유지된다.
  const savedIdOf = (spot: Spot) => curatedIdOf(spot.key) ?? (spot.broadcast ? fallbackIdFor(spot) : undefined)

  // 추천 카드 → Google place_id 연결 → 상세 모달
  const openSpot = async (spot: Spot) => {
    const my = ++pickReq.current
    setDone(null)
    setPick({ spot, status: 'loading' })
    try {
      const id = spot.broadcast ? fallbackSpotId(spot) : await resolveSpot(spot).catch(() => null) ?? fallbackSpotId(spot)
      if (my !== pickReq.current) return
      // PINLOG 추천의 이름·좌표를 먼저 사용한다. Google 평점·사진은 카드에서 명시적으로 요청할 때만 조회한다.
      seedPlaces([{ id, name: spot.ko, lat: spot.lat, lng: spot.lng, country: 'JP' }])
      setPick({ spot, placeId: id, status: 'ok' })
    } catch (e) {
      if (my === pickReq.current) setPick({ spot, status: 'error', message: searchErrorMessage(e) })
    }
  }
  // 조합 목록 행 → Google 짝이 있으면 바로 상세, Hot Pepper 단독이면 이름·좌표로 Google 장소를 찾아 잇는다(Text Search 1회)
  const openMixed = async (m: Mixed<PlaceInfo>) => {
    const my = ++pickReq.current
    setDone(null)
    if (m.google) { setPick({ placeId: m.google.id, hp: m.hp, status: 'ok' }); return }
    const h = m.hp!
    if (typeof h.lat !== 'number' || typeof h.lng !== 'number') { setPick({ hp: h, status: 'notfound' }); return }
    setPick({ hp: h, status: 'loading' })
    try {
      const found = await findNear(h.name, { lat: h.lat, lng: h.lng }, HP_LINK_M)
      if (my !== pickReq.current) return
      setPick(found ? { hp: h, placeId: found.id, status: 'ok' } : { hp: h, status: 'notfound' })
    } catch (e) {
      if (my === pickReq.current) setPick({ hp: h, status: 'error', message: searchErrorMessage(e) })
    }
  }

  const mapTarget = (id: string, spot?: Spot): MapPlaceTarget =>
    spot ? { id, lat: spot.lat, lng: spot.lng, name: spot.ko } : { id }
  const add = (placeId: string, alias: string, spot?: Spot) => {
    const d = Math.min(day, trip.days.length - 1)
    if (d < 0) return
    addPlace(update, trip.id, d, placeId, alias)
    setDone({ text: `${d + 1}일차에 ‘${alias || spot?.ko || '장소'}’을(를) 추가했어요.`, place: mapTarget(placeId, spot) })
  }
  const saveSpot = async (spot: Spot) => {
    const id = curatedIdOf(spot.key) ?? (spot.broadcast ? fallbackSpotId(spot) : await resolveSpot(spot).catch(() => null)) ?? fallbackSpotId(spot)
    const wasSaved = isSaved(id)
    toggleSave(update, id, spot.ko)
    setDone({ text: wasSaved ? `‘${spot.ko}’ 저장을 해제했어요.` : `‘${spot.ko}’을(를) 저장했어요.` })
  }
  // SNS 카드의 ‘일정 추가’: Google Text Search 가 막혀도 현재 일차에 좌표와 함께 넣는다.
  const addSpot = async (spot: Spot) => {
    const d = Math.min(day, trip.days.length - 1)
    if (d < 0) return
    const id = curatedIdOf(spot.key) ?? (spot.broadcast ? fallbackSpotId(spot) : await resolveSpot(spot).catch(() => null)) ?? fallbackSpotId(spot)
    addPlace(update, trip.id, d, id, spot.ko)
    setDone({ text: `${d + 1}일차에 ‘${spot.ko}’을(를) 추가했어요.`, place: mapTarget(id, spot) })
  }
  const isSaved = (id?: string) => !!id && state.vault.some(v => v.placeId === id)

  const openEvent = (event: KansaiEvent) => {
    const spot = eventSpot(event)
    setDone(null)
    setPick({ spot, placeId: fallbackSpotId(spot), status: 'ok' })
  }
  const addEvent = (event: KansaiEvent, d: number) => {
    const spot = eventSpot(event)
    const id = fallbackSpotId(spot)
    addPlace(update, trip.id, d, id, event.name)
    setDone({ text: `${d + 1}일차에 ‘${event.name}’을(를) 추가했어요.`, place: mapTarget(id, spot) })
  }

  // 코스·선택 장소를 한 일차에 넣는다. 이미 연결된 장소는 Google 호출 없이, 나머지는 순서대로 1회씩 검색한다.
  const [courseBusy, setCourseBusy] = useState('')
  const addKeys = async (keys: string[], d: number, title: string) => {
    if (courseBusy) return
    setCourseBusy(title); setDone(null)
    const di = Math.min(d, trip.days.length - 1)
    if (di < 0) { setCourseBusy(''); return }
    // 여행 전체에 이미 있는 장소는 다시 넣지 않는다. 기존 일정은 덮어쓰지 않고 뒤에 붙인다.
    const have = new Set(trip.days.flatMap(day => day.flatMap(it => (it.kind === 'place' ? [it.placeId] : []))))
    let ok = 0, dup = 0
    const miss: string[] = []
    for (const key of keys) {
      if (!alive.current) { setCourseBusy(''); return }
      const spot = spotOf(key)
      if (!spot) continue
      const id = await resolveSpot(spot).catch(() => null)
      if (!id) miss.push(spot.ko)
      else if (have.has(id)) dup++
      else { addPlace(update, trip.id, di, id, spot.ko); have.add(id); ok++ }
    }
    setCourseBusy('')
    setDone({ text: `${di + 1}일차에 ‘${title}’ ${ok}곳을 추가했어요.${dup ? ` 이미 일정에 있던 ${dup}곳은 건너뛰었어요.` : ''}${miss.length ? ` 찾지 못한 곳: ${miss.join(', ')}.` : ''} 일정 화면의 ‘동선 최적화’로 순서를 정리할 수 있어요.`, plan: ok > 0 })
  }
  const addCourse = (c: Course, d: number) => addKeys(c.stops, d, c.title)

  const guide = city ? guideOf(city.id) : undefined
  const spots = city ? spotsOf(city.id) : []
  // 수집 피드 장소를 검색에도 포함한다. 정적 key 와 겹치면 정적 데이터를 우선한다.
  const discoverySpots = useMemo(() => {
    if (!discovery) return []
    const staticKeys = new Set(SPOTS.map(spot => spot.key))
    const seen = new Set<string>()
    return discovery.sections.flatMap(section => section.items).flatMap(item => {
      if (staticKeys.has(item.key) || seen.has(item.key)) return []
      seen.add(item.key)
      return [toSpot(item)]
    })
  }, [discovery])
  // 최근 본 맛집은 localStorage key 만 기억한다. 날짜가 같으면 순서가 유지되고, 다음 방문에는 뒤로 밀린다.
  const [recentFoods, setRecentFoods] = useState<string[]>([])
  useEffect(() => { setRecentFoods(city ? readRecentFoodKeys(city.id) : []) }, [city?.id])
  const recommendedFood = useMemo(() => {
    if (!city) return []
    const pool = [
      ...discoverySpots.filter(s => s.kind === 'food'),
      ...spotsOf(city.id, ['food']),
    ]
    return dailyDiverseOrder(pool, { city: city.id, date: today, recent: recentFoods })
  }, [city, discoverySpots, today, recentFoods])
  useEffect(() => {
    if (cat !== 'food' || !recommendedFood.length) return
    rememberRecentFoodKeys(recommendedFood.slice(0, 8).map(s => s.key))
  }, [cat, recommendedFood])
  const broadcastSpots = city ? broadcastSpotsOf(city.id) : []
  const allSpots = [...spots, ...broadcastSpots, ...discoverySpots]
  // 테마 가이드는 오사카·교토·나라 상권을 함께 다루므로 현재 도시 밖의 정적 추천도 넘긴다.
  const themeSpots = useMemo(() => [...SPOTS, ...discoverySpots], [discoverySpots])
  const courses = city ? coursesOf(city.id) : []
  const kinds = KINDS[cat]
  const row = (s: Spot) => (
    <SpotRow key={s.key} spot={s} info={infoOf(get(savedIdOf(s) ?? ''))} saved={isSaved(savedIdOf(s))} today={today}
      onOpen={() => void openSpot(s)} onSave={() => void saveSpot(s)} />
  )
  const card = (s: Spot) => (
    <SpotCard key={s.key} spot={s} info={infoOf(get(savedIdOf(s) ?? ''))} saved={isSaved(savedIdOf(s))} today={today}
      onOpen={() => void openSpot(s)} onSave={() => void saveSpot(s)} />
  )

  const actions = {
    saved: (s: Spot) => isSaved(savedIdOf(s)),
    onOpen: (s: Spot) => void openSpot(s),
    onSave: (s: Spot) => void saveSpot(s),
    onAdd: (s: Spot) => void addSpot(s),
  }
  const planned = trip.days.flatMap(d => d.filter(it => it.kind === 'place'))
  const plannedIds = new Set(planned.map(it => it.placeId))
  // 지역·코스 가이드에서 이미 일정에 있는 카탈로그 장소를 선택지에서 빼기 위한 key 집합.
  const plannedSpotKeys = new Set(SPOTS.filter(spot => {
    const id = curatedIdOf(spot.key)
    return !!id && plannedIds.has(id)
  }).map(spot => spot.key))
  const plannedSpots = spots.filter(s => { const id = curatedIdOf(s.key); return id && plannedIds.has(id) })
  const missingCoordIds = [...plannedIds].filter(id => !infoOf(get(id)) && !plannedSpots.some(s => curatedIdOf(s.key) === id)).join(',')
  useEffect(() => {
    if (!missingCoordIds) return
    let active = true
    void loadPlaceCoords(missingCoordIds.split(',')).then(() => { if (active) setTick(t => t + 1) })
    return () => { active = false }
  }, [missingCoordIds])
  const anchors: NearbyAnchor[] = plannedSpots.map(s => ({ name: s.ko, lat: s.lat, lng: s.lng }))
  for (const item of planned) {
    if (plannedSpots.some(s => curatedIdOf(s.key) === item.placeId)) continue
    const info = infoOf(get(item.placeId))
    const coord = info ?? cachedPlaceCoord(item.placeId)
    if (coord) anchors.push({ lat: coord.lat, lng: coord.lng, name: item.alias || info?.name || '일정 장소' })
  }
  const nearby = city ? nearbySpots(city.id, anchors, new Set(plannedSpots.map(s => s.key))) : []
  const term = query.trim().toLocaleLowerCase()
  const results = term ? allSpots.filter(s =>
    [s.ko, s.ja, s.area, s.tag, s.intro, s.evidence?.reason ?? DISCOVERY_EVIDENCE[s.key]?.reason].some(v => v?.toLocaleLowerCase().includes(term))) : []
  const rating = (s: Spot) => {
    const info = infoOf(get(curatedIdOf(s.key) ?? ''))
    // 기준일: 이번 접속에서 Google Places 로 확인한 날짜. 실시간 캐시만 쓰므로 오늘을 넘기지 않는다.
    return info?.rating != null && info.ratingCount != null ? { value: info.rating, count: info.ratingCount, checkedAt: today } : undefined
  }
  // NOW의 SNS 카드와 상단 SNS 피드가 같은 DB 장소를 중복해 보여 주지 않는다.
  const snsFeed = useMemo(() => {
    if (!discovery?.sns) return undefined
    const nowKeys = new Set(discovery.sections.filter(section => section.category === 'sns' || section.category === 'new').flatMap(section => section.items.map(item => item.key)))
    return { ...discovery.sns, sections: discovery.sns.sections.map(section => ({ ...section, items: section.items.filter(item => !nowKeys.has(item.key)) })) }
  }, [discovery])
  const snsReserved = useMemo(() => snsFeed ? snsPreviewSpots(snsFeed).map(toSpot) : [], [snsFeed])

  // 쇼핑은 내 사올 것 요약을 먼저 두고, 전체 상품은 별도 도구로 보낸다.
  // 편의점 미리보기는 기존 4개 카드만 남겨 홈 길이를 줄인다.
  const shoppingSummary = city ? (
    <>
      <ShoppingSummary trip={trip} onOpenList={onOpenShopping} />
      <section className="cv-shelf discover-convenience-preview" aria-labelledby="attached-convenience-title">
        <JapanShopping trip={trip} update={update} convenienceOnly embedded onBack={() => {}}
          onOpenShopping={onOpenShopping}
          onOpenCatalog={() => { location.hash = `#/trip/${trip.id}/japan-shopping/convenience` }} />
      </section>
    </>
  ) : null

  return (
    <div className="trip-home">
      <main className="th-main discover-main">
        <DiscoveryHeader city={city} cities={cities} tripName={trip.name} query={query} onCity={changeCity} onQuery={setQuery} onBack={onBack} />
        {city && <nav className="discover-cats" aria-label="여행 홈 카테고리">
          {HOME_CATS.map(c => (
            <button key={c.id} type="button" aria-pressed={cat === c.id && !term} onClick={() => pickCat(c.id)}>{c.label}</button>
          ))}
        </nav>}

        {done && (
          <Toast onClose={() => setDone(null)}>
            {done.text}
            {done.place && <button type="button" className="link" onClick={() => onOpenMap('plan', done.place)}>지도에서 보기</button>}
            {done.plan && <button type="button" className="link" onClick={() => onOpenMap('plan')}>일정·동선 최적화 보기</button>}
          </Toast>
        )}

        {!city && (
          <section className="th-section">
            <p className="empty">‘{trip.city || '도시 미정'}’은(는) 아직 여행 홈 추천이 없는 도시예요. 지도에서 장소를 찾아 일정을 만들어 보세요.</p>
            <button type="button" className="btn strong" onClick={() => onOpenMap('explore')}>지도에서 장소 찾기</button>
          </section>
        )}

        {city && !term && cat === 'guide' && guide && <GuidePanel city={city} guide={guide} onSpot={k => { const s = spotOf(k); if (s) void openSpot(s) }} />}
        {city && !term && cat === 'guide' && !guide && <p className="empty">{city.name} 가이드는 아직 준비 중이에요.</p>}
        {city && !term && cat === 'areas' && (
          <AreaCourseGuide city={city} planned={plannedSpotKeys} dayOptions={dayOptions} busy={!!courseBusy}
            saved={s => isSaved(curatedIdOf(s.key))}
            onOpen={s => void openSpot(s)} onSave={s => void saveSpot(s)}
            onAdd={(keys, d, title) => void addKeys(keys, d, title)} />
        )}
        {city && !term && cat === 'themes' && (
          <JapanThemes city={city} trip={trip} spots={themeSpots}
            saved={s => isSaved(savedIdOf(s))}
            onOpen={s => void openSpot(s)} onSave={s => void saveSpot(s)} onSearch={searchTheme}
            onOpenShopping={onOpenShopping} onOpenConvini={() => onOpenConvini()} />
        )}
        {city && !term && cat === 'events' && (
          <SeasonalEvents cityId={city.id} tripStart={trip.start} tripEnd={trip.end} today={today}
            dayCount={trip.days.length} onMap={openEvent} onAdd={addEvent} />
        )}
        {city && !term && cat === 'convini' && (
          <ConviniHome trip={trip} update={update} onOpenGuide={onOpenConvini} onOpenShopping={onOpenShopping} />
        )}

        {city && term && (
          <div className="discover-feed discover-results" key={city.id + '-search-' + term}>
            <DiscoveryShelf title={`‘${query.trim()}’ 검색 결과`} criteria={`${city.name} 추천 장소 ${results.length}곳`} layout="ranking" preview={8}>
              {results.map(s => <DiscoveryCard key={s.key} spot={s} variant="ranking" {...actions} />)}
            </DiscoveryShelf>
            {!results.length && <EmptyState title="추천 목록에서 찾지 못했어요."
              description="다른 장소·음식 이름으로 검색하거나 지도에서 주변을 찾아보세요."
              action={<button type="button" className="btn" onClick={() => onOpenMap('explore')}>지도 탐색 열기</button>} />}
          </div>
        )}

        {/* 여행 전·중에는 긴 소개보다 오늘 일정 요약을 먼저 보여 준다. 일정 CTA 도 이 패널 하나만 둔다. */}
        {!term && cat === 'all' && (
          <TripStatusPanel trip={trip} status={status} nextName={nextName}
            onNext={nextTarget ? () => onOpenMap('plan', nextTarget) : undefined}
            onPlan={() => onOpenMap('plan')}
            onMap={() => onOpenMap('explore')}
            onTools={() => onOpenMap('tools')}
            onShopping={onOpenShopping}
            onBack={onBack}
            onGuide={() => { pickCat('guide'); scrollTo(0, 0) }}
            onFood={() => { pickCat('food'); scrollTo(0, 0) }}
            onSight={() => { pickCat('sight'); scrollTo(0, 0) }}
            onShare={() => void shareTrip()}
            onAddPlace={() => onOpenMap('explore')}
          />
        )}
        {city && !term && cat === 'all' && discoveryReady && (
          <DiscoverJumpNav onJump={id => setJump({ id, key: Date.now() })} />
        )}
        {city && !term && cat === 'all' && (
          <DiscoveryCover key={city.id + '-cover'} city={city} date={fmtPeriod(trip.start, trip.end)} dday={dday} />
        )}
        {/* 여행 후 기록: 기존 데이터를 한눈에 보는 읽기 전용 카드. 일정 관리에는 관여하지 않는다. */}
        {!term && cat === 'all' && record && <TripRecordSection record={record} />}
        {city && !term && cat === 'all' && !discoveryReady && (
          <p className="empty discover-loading" role="status">추천을 불러오는 중…</p>
        )}
        {city && !term && cat === 'all' && discoveryReady && (
          <>
            {snsFeed && <SnsTrendSection key={city.id + '-sns'} cityName={city.name} feed={snsFeed}
              actions={actions} today={today} dayLabel={`${day + 1}일차`} rating={rating} />}
            <InstagramSection key={city.id + '-ig'} cityName={city.name} posts={discovery?.instagram ?? []} />
            <DiscoveryFeed key={city.id + '-feed'} city={city} today={today} rating={rating} actions={actions} live={discovery ?? undefined}
              reserved={snsReserved} nowExtra={nowExtra} spotGuide={<KansaiSpotGuide city={city.id} open={spotGuideOpen} onToggle={() => setSpotGuideOpen(value => !value)}
                onSearch={row => void openByName(row.name_ja, row.name_ko, { path: `/kansai/spots/${row.id}.jpg`, kind: 'sight', id: row.google_place_id })} />}
              shoppingSummary={shoppingSummary} jumpTarget={jump?.id}
              onPage={page => setDiscovery(previous => previous ? appendDiscoveryPage(previous, page) : previous)}
              dishes={guide?.dishes ?? []} onDish={setDishGuide} restaurantGuide={hasGourmetCity(city.id) ? <GourmetTabs key={city.id} city={city.id} cityName={city.name} korean={nowExtra?.tamnik ?? []} onSearch={openGourmet} /> : undefined} nearby={nearby} plannedCount={planned.length}
              courses={courses.map(c => <CourseCard key={c.id} course={c} options={dayOptions} busy={!!courseBusy} onAdd={d => void addCourse(c, d)} onSpot={k => { const s = spotOf(k); if (s) void openSpot(s) }} />)}
              areas={guide && <AreaSection guide={guide} spots={spots} onSpot={actions.onOpen} />} />
            <section className="discover-section discover-live-entry">
              <h2>지도와 리뷰로 더 찾아보기</h2>
              <p>Google 평점·리뷰와 Hot Pepper 검색 결과를 따로 볼 수 있어요.</p>
              <button type="button" className="btn" onClick={() => { pickCat('food'); loadCat('food'); scrollTo(0, 0) }}>실시간 맛집 불러오기</button>
            </section>
          </>
        )}

        {/* 카테고리 선택: 편집 추천 + Google 실시간 */}
        {/* 맛집: 'PINLOG 추천' 대신 첨부 맛집 전체를 트리플식 한 줄 목록(도시·지역·정렬 필터)으로 보여 준다 */}
        {city && !term && cat === 'food' && hasGourmetCity(city.id) && !live && (
          <GourmetList key={city.id} city={city.id} onSearch={openGourmet} />
        )}
        {city && !term && kinds && (cat === 'food'
          ? (hasGourmetCity(city.id) ? null : <Section title="PINLOG 추천 맛집" layout="list">{recommendedFood.map(row)}</Section>)
          : cat === 'cafe'
          ? <Section title={`PINLOG 추천 ${HOME_CATS.find(c => c.id === cat)?.label}`} layout="list">{spotsOf(city.id, kinds).map(row)}</Section>
          : <Section title={`PINLOG 추천 ${HOME_CATS.find(c => c.id === cat)?.label}`} layout="grid">{spotsOf(city.id, kinds).map(card)}</Section>)}

        {city && !term && LIVE_CAT[cat] && !live && <section className="th-section">
          <button type="button" className="btn" onClick={() => loadCat(cat)}>{city.name} 실시간 {HOME_CATS.find(c => c.id === cat)?.label} 불러오기</button>
        </section>}
        {!term && live && <LiveSection key={live.title} live={live} date={today} saved={isSaved} onOpen={m => void openMixed(m)}
          cityPick={cities.length > 1 && LIVE_CAT[cat] && city ? { cities, value: city.id, onChange: switchListCity } : undefined} onRetry={() => loadCat(cat === 'all' ? 'food' : cat)} />}

        {city && !term && cat === 'all' && discoveryReady && <details className="discover-method">
          <summary>추천 기준과 출처</summary>
          <p>신상은 오픈 날짜, 최근 소개는 독립 출처의 게시 날짜, 대기와 가격은 가이드 또는 가게의 공개 정보를 확인했어요. 영상은 원본으로 연결하며 Google 평점과 SNS 인기 지표는 별도로 다룹니다.</p>
          {guide && <a href={guide.official.url} target="_blank" rel="noreferrer">{guide.official.label} ↗</a>}
        </details>}
      </main>

      {/* 하단 내비 (넓은 화면에서는 왼쪽 레일) */}
      <BottomNavigation label="여행 메뉴" items={[
        { id: 'home', label: '여행 홈', icon: I.home, active: true },
        { id: 'plan', label: '일정', icon: I.cal, onClick: () => onOpenMap('plan') },
        { id: 'explore', label: '탐색', icon: I.search, onClick: () => onOpenMap('explore') },
        { id: 'vault', label: '저장', icon: I.bookmark, onClick: onOpenVault },
        { id: 'tools', label: '여행 도구', icon: I.check, onClick: () => onOpenMap('tools') },
      ]} />

      {dishGuide && city && <UiModal label={dishGuide === 'all' ? '전달받은 맛집 목록' : `${dishGuide.name} 가게 목록`} onClose={() => setDishGuide(null)}>
        <h2>{dishGuide === 'all' ? `${city.name} 맛집 목록` : `${dishGuide.name} 가게 목록`}</h2>
        <KansaiGourmetGuide city={city.id} initialCategory={dishGuide === 'all' ? '' : DISH_CATEGORIES[dishGuide.kind ?? ''] ?? dishGuide.name}
          onSearch={place => { setDishGuide(null); openGourmet(place) }} />
        {dishGuide !== 'all' && <button type="button" className="btn" onClick={() => { setDishGuide(null); searchDish(dishGuide) }}>주변 실시간 더 찾기</button>}
        <button type="button" className="btn" onClick={() => setDishGuide(null)}>닫기</button>
      </UiModal>}
      {pick && (
        <UiModal label="장소 상세" className="th-place-page" onClose={closePick}>
            <div className="th-place-bar">
              <button type="button" className="icon" aria-label="뒤로" onClick={closePick}><Icon d={I.back} size={20} /></button>
              <b>{pick.spot?.ko ?? pick.hp?.name ?? pick.title ?? '장소 상세'}</b>
            </div>
            {pick.spot && <SpotEvidence spot={pick.spot} today={today}
              showPhoto={!pick.placeId || !infoOf(get(pick.placeId))} />}
            {pick.hp && <HpIntro shop={pick.hp} />}
            {pick.status === 'loading' && <p className="empty" role="status">Google 지도에서 찾는 중…</p>}
            {pick.status === 'notfound' && pick.hp && <p className="hint">Google 지도에서 같은 가게를 찾지 못해 일정에 넣을 수 없어요. Hot Pepper 페이지에서 정보를 확인해 주세요.</p>}
            {pick.status === 'notfound' && !pick.hp && <p className="empty">Google 지도에서 이 장소를 찾지 못했어요. 지도 탐색에서 직접 검색해 주세요.</p>}
            {pick.status === 'error' && <p className={pick.hp ? 'hint' : 'error'}>{pick.message || '장소를 불러오지 못했어요.'}{pick.hp && pick.message === SEARCH_QUOTA_MESSAGE ? ' Hot Pepper 정보는 그대로 확인할 수 있어요.' : ''}</p>}
            {pick.status === 'ok' && pick.placeId && (
              <PickDetail spot={pick.spot} title={pick.title} kansaiPhotoPath={pick.kansaiPhotoPath} entry={get(pick.placeId)} saved={isSaved(pick.placeId)}
                day={day} setDay={setDay} options={dayOptions}
                onSave={alias => toggleSave(update, pick.placeId!, alias)}
                onAdd={alias => { add(pick.placeId!, alias, pick.spot); closePick() }}
                onMap={() => onOpenMap('plan', mapTarget(pick.placeId!, pick.spot))} />
            )}
        </UiModal>
      )}
    </div>
  )
}

// ───────── 섹션: 가로 스크롤 ↔ 전체보기(그리드) ─────────
const LIST_PREVIEW = 4
const LIST_PAGE = 20
const LIVE_PAGE_SIZE = 20

const summarizeYen = (value: number) => `¥${Math.round(value).toLocaleString('ko-KR')}`

/**
 * 쇼핑의 첫 화면. 전체 상품 목록을 펼치지 않고 내 사올 것의 진행·금액·상위 항목만 보여준다.
 * 리스트 편집은 기존 사올 것 시트, 상품 탐색은 별도 일본 쇼핑 목록으로 보낸다.
 */
function ShoppingSummary({ trip, onOpenList }: { trip: Trip; onOpenList: () => void }) {
  const items = trip.shopping
  const done = items.filter(item => item.done).length
  const priced = items.filter(item => item.price != null)
  const total = priced.reduce((sum, item) => sum + (item.price ?? 0), 0)
  const preview = [...items].sort((a, b) => Number(a.done) - Number(b.done)).slice(0, 3)
  return (
    <section id="discover-shopping" className="discover-section is-wide discover-shopping" aria-labelledby="discover-shopping-title">
      <header className="discover-section-head">
        <div>
          <h3 id="discover-shopping-title">내 사올 것</h3>
          <p>
            {items.length
              ? `${items.length}개 중 ${done}개 구매 완료${priced.length ? ` · 확인된 가격 ${summarizeYen(total)}` : ' · 가격은 확인 후 입력'}`
              : '아직 담은 상품이 없어요. 일본 쇼핑 목록에서 마음에 드는 상품을 담아 보세요.'}
          </p>
        </div>
        <button type="button" onClick={onOpenList}>리스트 열기</button>
      </header>
      {preview.length > 0 && (
        <ul className="shopping-home-list" aria-label="사올 것 미리보기">
          {preview.map(item => (
            <li key={item.id} className={item.done ? 'is-done' : undefined}>
              <span className="shopping-home-state">{item.done ? '구매 완료' : '살 것'}</span>
              <span className="shopping-home-name">{item.text}</span>
              {item.price != null && <b>{summarizeYen(item.price)}</b>}
            </li>
          ))}
        </ul>
      )}
      <div className="shopping-home-actions">
        <Button variant="strong" onClick={onOpenList}>내 사올 것 {items.length}</Button>
        <a className="btn" href={`#/trip/${trip.id}/japan-shopping`}>전체 상품 보기</a>
      </div>
    </section>
  )
}

function Section({ title, note, layout = 'row', children }: { title: string; note?: string; layout?: 'row' | 'grid' | 'list'; children: ReactNode[] }) {
  const [all, setAll] = useState(false)
  const [limit, setLimit] = useState(LIST_PAGE)
  // 정보가 없는 섹션은 숨긴다
  if (!children.length) return null
  const mode = layout === 'row' && all ? 'grid' : layout
  // 세로 목록은 처음 LIST_PREVIEW 개만 보여주고 전체보기로 펼친다
  const shown = layout === 'list'
    ? children.slice(0, all ? limit : LIST_PREVIEW)
    : children
  return (
    <section className="th-section">
      <SectionTitle className="th-head" title={title} note={note} action={
        ((layout === 'row' && children.length > 2) || (layout === 'list' && children.length > LIST_PREVIEW)) ? (
          <button type="button" className="link" aria-expanded={all} onClick={() => setAll(a => !a)}>{all ? '접기' : `전체보기 ${children.length}`}</button>
        ) : undefined
      } />
      <div className={'th-' + mode}>{shown}</div>
      {layout === 'list' && all && children.length > limit && (
        <MoreButton className="btn th-more" onMore={() => setLimit(n => n + LIST_PAGE)}>
          더 보기 ({Math.min(limit, children.length)}/{children.length})
        </MoreButton>
      )}
    </section>
  )
}

function SpotCard({ spot: s, info, saved, today, onOpen, onSave }: { spot: Spot; info: PlaceInfo | null; saved: boolean; today: string; onOpen: () => void; onSave: () => void }) {
  const koName = useKoName(s.ko, { persist: true })
  const name = koName || s.ko
  const evidence = s.evidence ?? DISCOVERY_EVIDENCE[s.key]
  const practical = practicalForPlace({ id: s.key, sourceUrl: s.source.url })
    ?? practicalForPlace({ id: 'pinlog-' + s.key, sourceUrl: s.source.url })
  const menuPrice = menuPriceOf(practical, evidence?.price)
  const hours = hoursSummaryOf(practical, info?.openNow)
  const resBadge = reservationBadgeOf(practical?.reservation)
  const practicalLine = [menuPrice, hours.status, hours.detail, resBadge].filter(Boolean).join(' · ')
  return (
    <article className="th-card">
      <button type="button" className="th-card-main" onClick={onOpen} aria-label={`${name} 상세 보기`}>
        <SpotPhoto spot={s} className="th-photo-fig" plain />
        <b>{name}</b>
        <small className="th-tag">{s.area} · {s.tag}</small>
        {info?.rating != null && (
          <small className="rating">Google ★ {info.rating.toFixed(1)} · 평가 {(info.ratingCount ?? 0).toLocaleString('ko-KR')}개 · {today.replace(/-/g, '.')}</small>
        )}
        {practicalLine && <small className="th-practical">{practicalLine}</small>}
      </button>
      <div className="th-card-foot">
        <details className="discover-card-sources">
          <summary>정보 출처</summary>
          <a href={s.source.url} target="_blank" rel="noreferrer">{s.source.label}</a>
          {evidence?.checkedAt && <span> · {evidence.checkedAt} 확인</span>}
          {s.ja && s.ja !== name && <CopyNameButton text={s.ja} />}
        </details>
        <button type="button" className={'btn act-heart' + (saved ? ' on' : '')} aria-pressed={saved} onClick={onSave}><Icon d={I.heart} size={15} /><span>{saved ? '저장됨' : '저장'}</span></button>
        <button type="button" className="btn strong" onClick={onOpen}>+ 일정 추가</button>
      </div>
    </article>
  )
}

function CourseCard({ course, options, busy, onAdd, onSpot }: { course: Course; options: { value: number; label: string }[]; busy: boolean; onAdd: (day: number) => void; onSpot: (key: string) => void }) {
  const [d, setD] = useState(0)
  return (
    <article className="th-course">
      <b>{course.title}</b>
      <span className="hint">{course.intro}</span>
      <ol>
        {course.stops.map(k => { const s = spotOf(k); return s && <li key={k}><button type="button" className="link" onClick={() => onSpot(k)}>{s.ko}</button></li> })}
      </ol>
      {options.length > 0 && (
        <div className="th-course-add">
          <select aria-label={`${course.title} 추가할 일차`} value={Math.min(d, options.length - 1)} onChange={e => setD(+e.target.value)}>
            {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button type="button" className="btn strong" disabled={busy} onClick={() => onAdd(Math.min(d, options.length - 1))}>{busy ? '추가하는 중…' : `코스 ${course.stops.length}곳 추가`}</button>
        </div>
      )}
    </article>
  )
}

function AreaSection({ guide, spots, onSpot }: { guide: NonNullable<ReturnType<typeof guideOf>>; spots: Spot[]; onSpot: (s: Spot) => void }) {
  const areas = guide.areas.map(a => ({ ...a, list: spots.filter(s => s.area === a.name) })).filter(a => a.list.length)
  if (!areas.length) return null
  return (
    <section className="discover-section is-wide">
      <header className="discover-section-head"><div><h3>지역별로 둘러보기</h3><p>지역마다 추천 장소를 모았어요.</p></div></header>
      <div className="th-areas">
        {areas.map(a => (
          <div key={a.name} className="th-area">
            <b>{a.name}</b>
            <span className="hint">{a.intro}</span>
            <div className="chips">{a.list.slice(0, 3).map(s => <button key={s.key} type="button" className="btn" onClick={() => onSpot(s)}>{s.ko}</button>)}</div>
            {a.list.length > 3 && <details><summary>전체보기 ({a.list.length})</summary>
              <div className="chips">{a.list.slice(3).map(s => <button key={s.key} type="button" className="btn" onClick={() => onSpot(s)}>{s.ko}</button>)}</div>
            </details>}
          </div>
        ))}
      </div>
    </section>
  )
}

function GuidePanel({ city, guide, onSpot }: { city: City; guide: NonNullable<ReturnType<typeof guideOf>>; onSpot: (key: string) => void }) {
  return (
    <section className="th-section th-guide">
      <div className="th-head"><h2>{city.name} 여행 가이드</h2></div>
      <p><b>여행하기 좋은 달</b> {city.bestMonths.join('·')}월</p>
      <h3>이동 팁</h3>
      <ul>{guide.tips.map(t => <li key={t}>{t}</li>)}</ul>
      <h3>지역 한눈에 보기</h3>
      <dl>
        {guide.areas.map(a => (
          <div key={a.name}>
            <dt>{a.name}</dt>
            <dd>{a.intro} {spotsOf(city.id).filter(s => s.area === a.name).slice(0, 3).map(s => <button key={s.key} type="button" className="link" onClick={() => onSpot(s.key)}>{s.ko}</button>)}</dd>
          </div>
        ))}
      </dl>
      <KansaiTransportGuide />
      <h3>긴급 연락처</h3>
      <dl>
        {JP_EMERGENCY.items.map(e => (
          <div key={e.label}>
            <dt>{e.label}</dt>
            <dd>
              <a className="btn" href={'tel:' + e.value.replace(/[^+\d]/g, '')} aria-label={`${e.label} ${e.value}번으로 전화`}>전화 {e.value}</a>
              {e.note && <span className="th-guide-note">{e.note}</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="hint">
        일본 공통 긴급 번호 확인일 {JP_EMERGENCY.checkedAt}
        {freshnessSuffix({ kind: 'entrySafety', checkedAt: JP_EMERGENCY.checkedAt, sourceKind: 'official', sourceUrl: JP_EMERGENCY.sources[0]?.url ?? null })} · 출처:{' '}
        {JP_EMERGENCY.sources.map((s, i) => (
          <span key={s.url}>{i > 0 ? ', ' : ''}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>
        ))}
      </p>
      <p className="hint">공식 관광 정보: <a href={guide.official.url} target="_blank" rel="noreferrer">{guide.official.label}</a></p>
    </section>
  )
}

/**
 * 간사이공항·시내 교통·패스 공통 안내.
 * 세 도시 가이드에서 같은 데이터를 쓰고, 구글 지도나 경로 API 없이 공식 링크만 연결한다.
 */
function KansaiTransportGuide() {
  return (
    <>
      <h3>공항에서 시내로</h3>
      <p className="hint">{TRANSPORT_INTRO} 가격·운행 확인일 {TRANSPORT_CHECKED_AT}{freshnessSuffix({ kind: 'transport', checkedAt: TRANSPORT_CHECKED_AT, sourceKind: 'official' })}.</p>
      {AIRPORT_GROUPS.map(group => (
        <div className="th-airport-group" key={group.id}>
          <h4>{group.label} <span>{group.summary}</span></h4>
          <ul className="th-routes">
            {group.routes.map(route => (
              <li className="th-route" key={route.id}>
                <div className="th-route-top"><b>{route.name}</b><span>{route.time}</span></div>
                <p className="th-route-fare">{route.fare}</p>
                <p className="th-route-meta">도착 {route.arrive} · 환승 {route.transfer}</p>
                <p className="th-route-best">{route.best}</p>
                <p className="th-route-watch"><b>주의</b> {route.watch}</p>
                <a href={route.source.url} target="_blank" rel="noreferrer">{route.source.label} ↗</a>
              </li>
            ))}
          </ul>
          {group.note && <p className="hint">{group.note}</p>}
        </div>
      ))}

      <h3>시내 대중교통</h3>
      <dl className="th-transit">
        {TRANSIT_MODES.map(mode => (
          <div key={mode.id}>
            <dt>{mode.name}</dt>
            <dd>
              {mode.detail}{' '}
              {mode.sources.map(source => (
                <a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a>
              ))}
            </dd>
          </div>
        ))}
      </dl>

      <h3>교통패스 비교</h3>
      <p className="hint">가격은 성인 기준이고, 패스마다 쓸 수 있는 노선과 사는 곳이 달라요. 공항 이동이 포함되는지 먼저 보세요.</p>
      <div className="th-passes">
        {KANSAI_PASSES.map(pass => (
          <article className="th-pass" key={pass.id}>
            <div className="th-pass-head">
              <h4>{pass.name}</h4>
              <span>{pass.tag}</span>
            </div>
            <dl className="th-pass-facts">
              <div><dt>가격</dt><dd>{pass.price}</dd></div>
              <div><dt>기간</dt><dd>{pass.validity}</dd></div>
              <div><dt>이용</dt><dd>{pass.coverage}</dd></div>
              <div><dt>제외</dt><dd>{pass.exclusions}</dd></div>
              <div><dt>구매</dt><dd>{pass.purchase}</dd></div>
            </dl>
            <p className="th-pass-fit"><b>맞는 여행</b> {pass.fit}</p>
            {pass.note && <p className="hint">{pass.note}</p>}
            <a href={pass.source.url} target="_blank" rel="noreferrer">{pass.source.label} ↗</a>
          </article>
        ))}
      </div>
      <p className="th-ended">{ENDED_PASS_NOTE}</p>
      <p className="hint">운임·운행은 {TRANSPORT_CHECKED_AT}에 공식 페이지에서 확인했어요. 출발 전에 각 공식 링크에서 다시 확인해 주세요.</p>
    </>
  )
}

// 트리플 맛집 목록의 '추천순 ▾ / 영업중' 칩. 예약 가능 여부는 두 API 모두 주지 않아 만들지 않는다.
const SORTS: { id: MixSort; label: string }[] = [
  { id: 'recommended', label: '추천순' },
  { id: 'rating', label: '평점순' },
  { id: 'reviews', label: '리뷰 많은순' },
]

function LiveSection({ live, date, saved, onOpen, onRetry, cityPick }: {
  live: Live; date: string; saved: (id: string) => boolean; onOpen: (m: Mixed<PlaceInfo>) => void; onRetry: () => void
  cityPick?: { cities: City[]; value: string; onChange: (id: string) => void }
}) {
  // 필터는 카테고리를 바꿔도 유지한다(목록이 열려 있는 동안)
  const [sort, setSort] = useState<MixSort>('recommended')
  const [openOnly, setOpenOnly] = useState(false)
  const [page, setPage] = useState(LIVE_PAGE_SIZE)
  const ordered = useMemo(() => {
    const base = arrangeMixed(live.items, sort, openOnly)
    // 추천순만 음식 종류·브랜드·지역 다양성을 적용한다. 평점순·리뷰순은 원래 정렬 목적을 유지한다.
    return sort === 'recommended' ? diversifyMixed(base, { date }) : base
  }, [live.items, sort, openOnly, date])
  const shown = ordered.slice(0, page)
  const hpShown = shown.some(m => m.hp)
  return (
    <section className="th-section">
      <div className="th-head">
        <h2>
          {/* 여러 도시 여행이면 '오사카 ▾ 음식점'처럼 제목 안에서 도시를 바꾼다 */}
          {cityPick ? (
            <>
              <select className="th-city-select" aria-label="목록 도시" value={cityPick.value} onChange={e => cityPick.onChange(e.target.value)}>
                {cityPick.cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {' '}{live.title.replace(/^\S+\s/, '')}
            </>
          ) : live.title}
        </h2>
        {live.status === 'ok' && <small className="hint">{shown.length}곳</small>}
      </div>
      {live.status === 'ok' && live.items.length > 0 && (
        <div className="th-filters" role="group" aria-label="정렬과 필터">
          {SORTS.map(o => (
            <button key={o.id} type="button" aria-pressed={sort === o.id} className={sort === o.id ? 'on' : ''} onClick={() => setSort(o.id)}>{o.label}</button>
          ))}
          <span className="th-filter-sep" aria-hidden="true" />
          <button type="button" aria-pressed={openOnly} className={'toggle' + (openOnly ? ' on' : '')} onClick={() => setOpenOnly(v => !v)}>영업중</button>
        </div>
      )}
      {openOnly && <p className="hint th-note">Google 이 지금 영업 중이라고 확인한 곳만 보여요. 영업 여부를 모르는 곳(Hot Pepper 단독 등)은 숨겨요.</p>}
      {live.status === 'ok' && live.items.length > 0 && (
        <p className="hint th-note">{hpShown ? '평점 Google · 사진·예산 Hot Pepper' : '평점·평가 수는 Google 실시간 값이에요.'}</p>
      )}
      {live.status === 'loading' && <p className="empty" role="status">불러오는 중…</p>}
      {live.status === 'error' && (
        <p className="hint">{placeQuotaDead() ? PLACE_QUOTA_MESSAGE : live.message || '불러오지 못했어요.'} {!placeQuotaDead() && !searchQuotaDead() && <button type="button" className="link" onClick={onRetry}>다시 시도</button>}</p>
      )}
      {live.status === 'ok' && !live.items.length && <p className="empty">결과가 없어요.</p>}
      {live.status === 'ok' && live.items.length > 0 && !shown.length && (
        <p className="empty">조건에 맞는 곳이 없어요. <button type="button" className="link" onClick={() => { setOpenOnly(false); setSort('recommended') }}>필터 해제</button></p>
      )}
      {live.status === 'ok' && shown.length > 0 && (
        <ul className="th-rows">
          {shown.map(m => <MixedRow key={(m.google?.id ?? '') + ':' + (m.hp?.id ?? '')} m={m} saved={!!m.google && saved(m.google.id)} today={date} onOpen={() => onOpen(m)} />)}
        </ul>
      )}
      {live.hp === 'error' && <p className="hint">Hot Pepper 정보를 불러오지 못해 Google 결과만 보여요.</p>}
      {ordered.length > page && <MoreButton className="btn th-more" onMore={() => setPage(n => n + LIVE_PAGE_SIZE)}>더 보기 ({shown.length}/{ordered.length})</MoreButton>}
      {hpShown && <HpCredit photo={live.items.some(m => m.hp?.photo)} />}
    </section>
  )
}

// Hot Pepper 이용 약관의 출처 표기 (데이터가 하나라도 보일 때만)
function HpCredit({ photo }: { photo: boolean }) {
  return (
    <p className="hp-credit th-hp-credit">
      <span>Powered by <a href="https://webservice.recruit.co.jp/" target="_blank" rel="noreferrer">ホットペッパーグルメ Webサービス</a></span>
      {photo && <span>画像提供：ホットペッパー グルメ</span>}
    </p>
  )
}

// ───────── 트리플식 목록 행 ─────────
// 트리플 공식 사용법 가이드(2023.01, triple.guide 아카이브)의 오사카 맛집 화면 기준:
// 텍스트 왼쪽(이름 → 회색 설명 → 거리|카테고리), 둥근 정사각 썸네일 오른쪽, 저장 버튼은 썸네일 우상단에 겹친다.
// 별점은 트리플에서 지도 카드에만 있었지만, 요구사항(평점 표시)에 따라 분류 줄 아래에 둔다.
// 확인되지 않은 값(사진·평점·예산·소개)은 줄째로 숨긴다. 사진이 깨지면 아이콘 타일로 바꾼다.
function Thumb({ src, icon, alt }: { src?: string; icon: string; alt: string }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className="th-thumb">
      {src && !broken ? <img src={src} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} /> : <Icon d={icon} size={26} />}
    </span>
  )
}

function RowBody({ name, native, meta, rating, desc, practical, today, chips, badges }: {
  name: string; native?: string; meta: string; rating?: PlaceInfo | null; desc?: string; practical?: string; today: string; chips: string[]; badges: string[]
}) {
  return (
    <span className="th-row-body">
      <b className="th-row-name">{name}</b>
      {native && native !== name && <small className="pd-native" lang="ja">{native}</small>}
      {desc && <span className="th-row-desc">{desc}</span>}
      {meta && <small className="th-row-meta">{meta}</small>}
      {rating?.rating != null && (
        <small className="th-row-rating"><span aria-hidden="true">★</span> {rating.rating.toFixed(1)} <span>· 평가 {(rating.ratingCount ?? 0).toLocaleString('ko-KR')} · Google {today.replace(/-/g, '.')}</span></small>
      )}
      {practical && <small className="th-row-meta">{practical}</small>}
      {(chips.length > 0 || badges.length > 0) && (
        <span className="th-chips">
          {chips.map(c => <em key={c}>{c}</em>)}
          {badges.map(c => <em key={c} className="src">{c}</em>)}
        </span>
      )}
    </span>
  )
}

function SpotRow({ spot: s, info, saved, today, onOpen, onSave }: { spot: Spot; info: PlaceInfo | null; saved: boolean; today: string; onOpen: () => void; onSave: () => void }) {
  const koName = useKoName(s.ko, { persist: true })
  const name = koName || s.ko
  const evidence = s.evidence ?? DISCOVERY_EVIDENCE[s.key]
  const practical = practicalForPlace({ id: s.key, sourceUrl: s.source.url })
    ?? practicalForPlace({ id: 'pinlog-' + s.key, sourceUrl: s.source.url })
  const menuPrice = menuPriceOf(practical, evidence?.price)
  const hours = hoursSummaryOf(practical, info?.openNow)
  const resBadge = reservationBadgeOf(practical?.reservation)
  const practicalLine = [menuPrice, hours.status, hours.detail, resBadge].filter(Boolean).join(' · ')
  return (
    <article className="th-row-item">
      <button type="button" className="th-row-main" onClick={onOpen} aria-label={`${name} 상세 보기`}>
        <RowBody name={name} native={s.ja} meta={`${s.area} · ${s.tag}`} rating={info} desc={placeOneLiner(s.intro) ?? undefined} practical={practicalLine} today={today} chips={info?.openNow ? ['영업 중'] : []} badges={['PINLOG 추천']} />
        <SpotPhoto spot={s} className="discover-row-photo" plain />
      </button>
      {s.ja && s.ja !== name && <CopyNameButton text={s.ja} />}
      <button type="button" className={'th-save' + (saved ? ' on' : '')} aria-pressed={saved} aria-label={saved ? `${name} 저장됨 · 저장 해제` : `${name} 저장`} onClick={onSave}>
        <Icon d={I.heart} size={20} />
      </button>
    </article>
  )
}

function CopyNameButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button type="button" className="link th-copy-name" aria-label={`일본어 원문 복사: ${text}`}
      onClick={() => { void copyText(text).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500) } }) }}>
      {copied ? '복사됨' : '일본어 복사'}
    </button>
  )
}

function MixedRow({ m, saved, today, onOpen }: { m: Mixed<PlaceInfo>; saved: boolean; today: string; onOpen: () => void }) {
  const g = m.google, h = m.hp
  const view = h ? displayShop(h) : null
  // 가나가 있으면 정적 음역을 먼저 쓴다. 없을 때만 번역 API 폴백을 호출한다.
  const googleName = useKoName(g?.name)
  const hpFallbackName = useKoName(view?.nameKo ? undefined : h?.name)
  const name = view?.nameKo || googleName || hpFallbackName || h?.name || g?.name || '음식점'
  const gist = useKoText(g?.gist?.text)
  const kind = view?.cuisine || g?.cuisineLabel || catOf(g?.cat)?.label || '음식점'
  const area = view?.area || g?.area || ''
  const chips = [
    ...(view?.budget ? [`예산 ${view.budget}`] : []),
    ...(view?.offers.slice(0, 2) ?? []),
    ...(g?.openNow === true ? ['영업 중'] : []),
  ]
  const badges = [...(g ? ['Google'] : []), ...(h ? ['Hot Pepper'] : [])]
  return (
    <li className="th-row-item">
      <button type="button" className="th-row-main" onClick={onOpen} aria-label={`${name} 상세 보기`}>
        <RowBody name={name} native={view?.nameJa || h?.name || g?.name} meta={[kind, area].filter(Boolean).join(' · ')} rating={g} today={today}
          desc={view?.summary || gist || undefined} chips={chips} badges={badges} />
        <Thumb src={h?.photo} icon={g ? iconOf(g) : iconOf({ cat: 'restaurant' })} alt={name} />
      </button>
      {view?.nameJa && view.nameJa !== name && <CopyNameButton text={view.nameJa} />}
      {saved && <span className="th-saved-mark" aria-label="저장됨"><Icon d={I.bookmark} size={18} /></span>}
    </li>
  )
}

// 상세 모달 위쪽: Hot Pepper 사진·한국어 이름·음식 종류·제공 조건·영업시간. 원문은 복사할 수 있게 보조로 둔다.
function HpIntro({ shop: h }: { shop: HotPepperShop }) {
  const view = displayShop(h)
  const fallback = useKoName(view.nameKo ? undefined : h.name)
  const name = view.nameKo || fallback || h.name
  const [broken, setBroken] = useState(false)
  return (
    <div className="th-pick-intro">
      {h.photo && !broken && <img className="th-hp-photo" src={h.photo} alt={name} loading="lazy" onError={() => setBroken(true)} />}
      <h3>{name}</h3>
      {view.nameJa && view.nameJa !== name && (
        <p className="pd-native" lang="ja">{view.nameJa} <CopyNameButton text={view.nameJa} /></p>
      )}
      <small>{[view.cuisine, view.style, view.area].filter(Boolean).join(' · ')}</small>
      {view.summary && <p>{view.summary}</p>}
      {view.hours && <p className="hint">영업: {view.hours}</p>}
      {view.close && <p className="hint">휴무: {view.close}</p>}
      {h.url && <a href={h.url} target="_blank" rel="noreferrer">Hot Pepper 에서 자세히 보기</a>}
      <HpCredit photo={!!h.photo && !broken} />
    </div>
  )
}

// 상세: Google 정보가 있으면 기존 PlaceDetail(사진·평점·저장·일차 추가)을 그대로 쓰고,
// GetPlace 한도 소진 등으로 정보를 못 받으면 추천 이름으로 바로 추가할 수 있는 최소 폼을 보여준다.
function PickDetail({ spot, title, kansaiPhotoPath, entry, saved, day, setDay, options, onSave, onAdd, onMap }: {
  spot?: Spot; title?: string; kansaiPhotoPath?: string | null; entry: ReturnType<ReturnType<typeof usePlaces>>; saved: boolean
  day: number; setDay: (d: number) => void; options: { value: number; label: string }[]
  onSave: (alias?: string) => void; onAdd: (alias: string) => void; onMap: () => void
}) {
  const info = infoOf(entry)
  const [name, setName] = useState(spot?.ko ?? title ?? '')
  if (info) {
    return (
      <>
        <PlaceDetail place={info} alias={spot?.ko ?? title} kansaiPhotoPath={kansaiPhotoPath} saved={saved} onToggleSave={onSave}
          add={options.length ? { value: Math.min(day, options.length - 1), onChange: setDay, onSubmit: onAdd, options } : undefined} />
        <button type="button" className="btn" onClick={onMap}><Icon d={I.locate} size={16} />지도에서 위치 보기</button>
      </>
    )
  }
  if (!spot && (entry === 'loading' || entry === undefined)) return <p className="empty" role="status">장소 정보를 불러오는 중…</p>
  return (
    <form className="form add-form" onSubmit={e => { e.preventDefault(); if (name.trim()) onAdd(name.trim()) }}>
      <p className="hint">{entry === 'loading' || entry === undefined ? '상세 정보를 불러오는 중이에요. 일정에 먼저 담을 수 있어요.' : placeQuotaDead() ? PLACE_QUOTA_MESSAGE : '확인된 장소 정보로 일정에 추가할 수 있어요.'}</p>
      <label className="field"><span>가게 이름 (필수)</span><input value={name} onChange={e => setName(e.target.value)} maxLength={80} required /></label>
      {options.length > 0 && (
        <label className="field"><span>일차</span>
          <select value={Math.min(day, options.length - 1)} onChange={e => setDay(+e.target.value)}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        </label>
      )}
      <div className="form-actions">
        <button type="button" className="btn" onClick={onMap}>지도에서 보기</button>
        <button type="button" className="btn" aria-pressed={saved} onClick={() => onSave(name)}>{saved ? '저장됨' : '저장'}</button>
        <button className="btn primary" disabled={!name.trim() || !options.length}>일정에 추가</button>
      </div>
    </form>
  )
}
