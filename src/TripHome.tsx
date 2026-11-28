/**
 * @file TripHome.tsx — 여행 홈: 여행을 고르면 먼저 보이는 콘텐츠 중심 화면
 *
 * 역할: 대표 사진·기간·D-Day, 도시 전환, 카테고리(가이드·맛집·카페·관광·쇼핑·숙소), 대표 음식, 편집 추천 장소,
 *       테마 코스, 지역별 추천, Google 실시간 인기 장소를 보여주고, 카드에서 바로 저장·일정 추가·지도 보기를 한다.
 * 비용 원칙: 진입만으로는 Google 을 호출하지 않는다(지도도 만들지 않는다). Supabase 에서 place_id 캐시 1회만 읽는다.
 *       Google 호출은 ① 추천 카드를 처음 누를 때 Text Search 1회(이후 place_id 캐시) ② 카테고리·음식 칩·불러오기 버튼을 누를 때뿐이다.
 * 의존성: `curation.ts`(편집 데이터), `lib/curatedPlace.ts`(place_id 연결), `places.ts`(검색·캐시), `PlaceDetail`, `Explore`(저장·추가 규칙),
 *       `photos.ts`(위키백과 사진), `cities.ts`.
 * 데이터 흐름: props.trip → citiesOfTrip() → 도시 탭 → 섹션 렌더 → 카드 탭 → resolveSpot() → PlaceDetail → update() → store → DB.
 * Java 대응: 화면 컨트롤러 + 뷰. 정적 콘텐츠(설정 데이터)와 외부 API 결과를 한 화면 모델로 합친다.
 * 학습 문법: useState/useEffect/useMemo/useRef, IntersectionObserver(지연 로딩), 조건부 렌더링, 컴포넌트 분리.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { addDays, catOf, fmtDay, fmtPeriod, ratingLabel, sortResults, type AppState, type Cat, type PlaceInfo, type Trip } from './logic'
import { ensure, infoOf, placeQuotaDead, remember, searchPopular, searchText, usePlaces, PLACE_QUOTA_MESSAGE } from './places'
import { useCityPhoto } from './photos'
import { cityView, type City } from './cities'
import {
  HOME_CATS, citiesOfTrip, coursesOf, ddayLabel, guideOf, spotOf, spotsOf, todayIso,
  type Course, type Dish, type HomeCat, type Kind, type Spot,
} from './curation'
import { curatedIdOf, findNear, loadCuratedIds, resolveSpot } from './lib/curatedPlace'
import { HotPepperError, arrangeMixed, inJapan, mixShops, searchHotPepper, type HotPepperShop, type Mixed, type MixSort } from './hotpepper'
import { useKoText } from './translate'
import { useKoName } from './placeName'
import { Cover, I, Icon, iconOf } from './Cover'
import { PlaceDetail } from './PlaceDetail'
import { addPlace, toggleSave } from './Explore'

type Update = (fn: (d: AppState) => void) => void
/** 지도 화면의 하위 화면 (Editor 의 screen 과 같은 값) */
export type MapScreen = 'plan' | 'explore' | 'tools'

type Props = {
  trip: Trip
  state: AppState
  update: Update
  onBack: () => void
  /** 지도 화면으로. placeId 가 있으면 그 장소를 지도에서 바로 보여준다. */
  onOpenMap: (screen: MapScreen, placeId?: string) => void
  onOpenVault: () => void
}

// 카테고리 → 큐레이션 종류 / Google 카테고리
const KINDS: Partial<Record<HomeCat, Kind[]>> = { food: ['food'], cafe: ['cafe', 'dessert'], sight: ['sight'], shopping: ['shopping'] }
const LIVE_CAT: Partial<Record<HomeCat, Cat>> = { food: 'restaurant', cafe: 'cafe', sight: 'sight', shopping: 'shopping', lodging: 'lodging' }
// Nearby 최대치. 음식 칩은 호텔·백화점 안 식당을 걸러 내므로(fitsFoodCat) 적게 받으면 목록이 거의 비고, 호출 비용은 개수와 무관하게 1회다.
const LIVE_MAX = 20

// 상세 모달에 띄울 대상: 편집 추천(spot) 또는 Google 결과(place)
type Pick = { spot?: Spot; hp?: HotPepperShop; placeId?: string; status: 'loading' | 'ok' | 'notfound' | 'error'; message?: string }
// Google 실시간 목록 상태
// hp: off = 부르지 않음/키 미설정(정상), ok = 조합함, error = Hot Pepper 만 실패(Google 결과는 그대로)
type Live = { title: string; status: 'loading' | 'ok' | 'error'; items: Mixed<PlaceInfo>[]; hp: 'off' | 'ok' | 'error'; message?: string }
/** Hot Pepper 검색 반경 코드: 5 = 3km (도시 중심 기준) */
const HP_RANGE = 5
/** Hot Pepper 단독 가게를 Google 장소와 이을 때 허용 거리(m). 편집 추천(1.5km)보다 훨씬 엄격하다. */
const HP_LINK_M = 150

export function TripHome({ trip, state, update, onBack, onOpenMap, onOpenVault }: Props) {
  const get = usePlaces()
  const cities = useMemo(() => citiesOfTrip(trip.city), [trip.city])
  const [cityId, setCityId] = useState(cities[0]?.id ?? '')
  const city = cities.find(c => c.id === cityId) ?? cities[0]
  const [cat, setCat] = useState<HomeCat>('all')
  const [pick, setPick] = useState<Pick | null>(null)
  const [live, setLive] = useState<Live | null>(null)
  const [done, setDone] = useState<{ text: string; placeId?: string; plan?: boolean } | null>(null)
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
  // 일정 추가 기본 일차: 여행 중이면 오늘, 아니면 1일차
  const todayIndex = Math.round((Date.parse(today) - Date.parse(trip.start)) / 864e5)
  const [day, setDay] = useState(todayIndex >= 0 && todayIndex < trip.days.length ? todayIndex : 0)
  const dayOptions = trip.days.map((_, i) => ({ value: i, label: `${i + 1}일차 · ${fmtDay(addDays(trip.start, i))}` }))

  // 다른 화면에서 내려와 있던 스크롤 위치를 버리고 히어로부터 보여준다
  useEffect(() => { scrollTo(0, 0) }, [trip.id])

  // 도시를 바꾸면 그 도시의 place_id 캐시를 Supabase 에서 한 번 읽는다 (Google 호출 아님)
  useEffect(() => {
    if (!city) return
    let dead = false
    void loadCuratedIds(spotsOf(city.id).map(s => s.key)).then(() => { if (!dead) setTick(t => t + 1) })
    return () => { dead = true }
  }, [city])

  const closePick = () => { pickReq.current++; setPick(null) }
  const changeCity = (id: string) => { setCityId(id); setCat('all'); setLive(null); req.current++; closePick() }

  // Google 실시간 목록: 사용자가 칩·버튼을 눌렀을 때만 호출한다.
  // hp 를 넘기면 일본 현지 맛집(Hot Pepper)을 함께 불러 Google 결과에 덧입힌다. 두 요청은 서로의 실패에 영향을 주지 않는다.
  const loadLive = async (title: string, run: () => Promise<PlaceInfo[]>, hp?: { at: City; keyword?: string }) => {
    const my = ++req.current
    setLive({ title, status: 'loading', items: [], hp: 'off' })
    const useHp = !!hp && inJapan(hp.at.lat, hp.at.lng)
    const [g, h] = await Promise.allSettled([
      run(),
      useHp ? searchHotPepper({ lat: hp!.at.lat, lng: hp!.at.lng, range: HP_RANGE, ...(hp!.keyword ? { keyword: hp!.keyword } : {}) }) : Promise.resolve(null),
    ])
    if (my !== req.current) return
    const google = g.status === 'fulfilled' ? g.value : []
    remember(google)
    const shops = h.status === 'fulfilled' && h.value ? h.value.shops : []
    // 키 미설정은 정상 상태로 보고 조용히 Google 만 보여준다. 그 밖의 Hot Pepper 오류는 작은 안내만.
    const hpState: Live['hp'] = !useHp ? 'off' : h.status === 'fulfilled' ? 'ok'
      : h.reason instanceof HotPepperError && h.reason.code === 'not_configured' ? 'off' : 'error'
    if (g.status === 'rejected' && !shops.length) {
      setLive({ title, status: 'error', items: [], hp: hpState, message: (g.reason as Error).message })
      return
    }
    setLive({ title, status: 'ok', items: mixShops(google, shops), hp: hpState })
  }
  const loadCat = (c: HomeCat, target = city) => {
    const gc = LIVE_CAT[c]
    if (!gc || !target) return
    // 맛집·카페만 현지 맛집 API 를 조합한다(관광·쇼핑·숙소는 Hot Pepper 대상이 아님)
    const hp = c === 'food' ? { at: target } : c === 'cafe' ? { at: target, keyword: 'カフェ' } : undefined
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
    setCat(c); req.current++
    if (LIVE_CAT[c] && c !== 'all') loadCat(c)
    else setLive(null)
  }
  const searchDish = (d: Dish) => {
    if (!city) return
    setCat('food')
    void loadLive(`‘${d.name}’ 맛집`, () => searchText(`${d.ja} ${city.name}`, cityView(city)), { at: city, keyword: d.ja })
  }

  // 추천 카드 → Google place_id 연결 → 상세 모달
  const openSpot = async (spot: Spot) => {
    const my = ++pickReq.current
    setDone(null)
    setPick({ spot, status: 'loading' })
    try {
      const id = await resolveSpot(spot)
      if (my !== pickReq.current) return
      if (!id) { setPick({ spot, status: 'notfound' }); return }
      // place_id 를 Supabase 캐시에서 얻었으면 상세 정보는 GetPlace 로 불러온다(하루 한도 보호는 places.ts 가 담당)
      if (!infoOf(get(id))) ensure([id])
      setPick({ spot, placeId: id, status: 'ok' })
    } catch (e) {
      if (my === pickReq.current) setPick({ spot, status: 'error', message: (e as Error).message })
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
      if (my === pickReq.current) setPick({ hp: h, status: 'error', message: (e as Error).message })
    }
  }

  const add = (placeId: string, alias: string, d = day) => {
    addPlace(update, trip.id, Math.min(d, trip.days.length - 1), placeId, alias)
    setDone({ text: `${d + 1}일차에 ‘${alias}’을(를) 추가했어요.`, placeId })
  }
  const saveSpot = async (spot: Spot) => {
    const id = curatedIdOf(spot.key) ?? (await resolveSpot(spot).catch(() => null))
    if (id) toggleSave(update, id, spot.ko)
    else setDone({ text: `‘${spot.ko}’을(를) Google 지도에서 찾지 못해 저장하지 못했어요.` })
  }
  const isSaved = (id?: string) => !!id && state.vault.some(v => v.placeId === id)

  // 코스 전체를 한 일차에 넣는다. 이미 연결된 장소는 Google 호출 없이, 나머지는 순서대로 1회씩 검색한다.
  const [courseBusy, setCourseBusy] = useState('')
  const addCourse = async (c: Course, d: number) => {
    if (courseBusy) return
    setCourseBusy(c.id); setDone(null)
    const di = Math.min(d, trip.days.length - 1)
    // 그 일차에 이미 있는 장소는 다시 넣지 않는다
    const have = new Set(trip.days[di].flatMap(it => (it.kind === 'place' ? [it.placeId] : [])))
    let ok = 0, dup = 0
    const miss: string[] = []
    for (const key of c.stops) {
      if (!alive.current) return
      const spot = spotOf(key)
      if (!spot) continue
      const id = await resolveSpot(spot).catch(() => null)
      if (!id) miss.push(spot.ko)
      else if (have.has(id)) dup++
      else { addPlace(update, trip.id, di, id, spot.ko); have.add(id); ok++ }
    }
    setCourseBusy('')
    setDone({ text: `${di + 1}일차에 ${ok}곳을 추가했어요.${dup ? ` 이미 있던 ${dup}곳은 건너뛰었어요.` : ''}${miss.length ? ` 찾지 못한 곳: ${miss.join(', ')}.` : ''} 일정 화면의 ‘동선 최적화’로 순서를 정리할 수 있어요.`, plan: ok > 0 })
  }

  const guide = city ? guideOf(city.id) : undefined
  const spots = city ? spotsOf(city.id) : []
  const courses = city ? coursesOf(city.id) : []
  const kinds = KINDS[cat]
  const row = (s: Spot) => (
    <SpotRow key={s.key} spot={s} info={infoOf(get(curatedIdOf(s.key) ?? ''))} saved={isSaved(curatedIdOf(s.key))}
      onOpen={() => void openSpot(s)} onSave={() => void saveSpot(s)} />
  )
  const card = (s: Spot) => (
    <SpotCard key={s.key} spot={s} info={infoOf(get(curatedIdOf(s.key) ?? ''))} saved={isSaved(curatedIdOf(s.key))}
      onOpen={() => void openSpot(s)} onSave={() => void saveSpot(s)} />
  )

  return (
    <div className="trip-home">
      <main className="th-main">
        <Hero trip={trip} city={city} dday={dday} onBack={onBack} />

        {/* 여러 도시 여행: 도시별 콘텐츠 전환 */}
        {cities.length > 1 && (
          <div className="th-cities" role="tablist" aria-label="도시">
            {cities.map(c => (
              <button key={c.id} type="button" role="tab" aria-selected={c.id === city?.id} className={c.id === city?.id ? 'on' : ''} onClick={() => changeCity(c.id)}>{c.name}</button>
            ))}
          </div>
        )}

        <nav className="th-cats" aria-label="카테고리">
          {HOME_CATS.filter(c => city || c.id === 'all').map(c => (
            <button key={c.id} type="button" aria-pressed={cat === c.id} className={cat === c.id ? 'on' : ''} onClick={() => pickCat(c.id)}>{c.label}</button>
          ))}
        </nav>

        {done && (
          <p className="th-done" role="status">
            {done.text}
            {done.placeId && <button type="button" className="link" onClick={() => onOpenMap('plan', done.placeId)}>지도에서 보기</button>}
            {done.plan && <button type="button" className="link" onClick={() => onOpenMap('plan')}>일정·동선 최적화 보기</button>}
            <button type="button" className="link" onClick={() => setDone(null)}>닫기</button>
          </p>
        )}

        {!city && (
          <section className="th-section">
            <p className="empty">‘{trip.city || '도시 미정'}’은(는) 아직 여행 홈 추천이 없는 도시예요. 지도에서 장소를 찾아 일정을 만들어 보세요.</p>
            <button type="button" className="btn strong" onClick={() => onOpenMap('explore')}>지도에서 장소 찾기</button>
          </section>
        )}

        {city && cat === 'guide' && guide && <GuidePanel city={city} guide={guide} onSpot={k => { const s = spotOf(k); if (s) void openSpot(s) }} />}
        {city && cat === 'guide' && !guide && <p className="empty">{city.name} 가이드는 아직 준비 중이에요.</p>}

        {city && cat === 'all' && (
          <>
            {guide && guide.dishes.length > 0 && (
              <Section title={`${city.name}에서 먹어 볼 음식`} note="누르면 Google 에서 그 음식점을 찾아요">
                {guide.dishes.map(d => <DishCard key={d.name} dish={d} onOpen={() => searchDish(d)} />)}
              </Section>
            )}
            <Section title="PINLOG 추천 맛집" note="에디터가 고른 곳 · 출처는 각 가게 공식 사이트" layout="list">{spots.filter(s => s.kind === 'food').map(row)}</Section>
            <Section title="카페·디저트" layout="list">{spots.filter(s => s.kind === 'cafe' || s.kind === 'dessert').map(row)}</Section>
            <Section title="인기 관광 명소">{spots.filter(s => s.kind === 'sight').map(card)}</Section>
            <Section title="쇼핑·시장">{spots.filter(s => s.kind === 'shopping').map(card)}</Section>
            {courses.length > 0 && (
              <Section title="테마별 추천 코스" layout="list">
                {courses.map(c => <CourseCard key={c.id} course={c} options={dayOptions} busy={courseBusy === c.id} onAdd={d => void addCourse(c, d)} onSpot={k => { const s = spotOf(k); if (s) void openSpot(s) }} />)}
              </Section>
            )}
            {guide && <AreaSection guide={guide} spots={spots} onSpot={s => void openSpot(s)} />}
            {/* Google 실시간 인기 맛집: 진입 시 자동 호출하지 않고 버튼으로 시작 */}
            {!live && (
              <section className="th-section">
                <div className="th-head"><h2>Google 평점 높은 맛집</h2></div>
                <p className="hint">실시간 Google 평점·평가 수 기준이에요. 누를 때만 불러와요.</p>
                <button type="button" className="btn" onClick={() => loadCat('food')}>{city.name} 맛집 불러오기</button>
              </section>
            )}
          </>
        )}

        {/* 카테고리 선택: 편집 추천 + Google 실시간 */}
        {city && kinds && (cat === 'food' || cat === 'cafe'
          ? <Section title={`PINLOG 추천 ${HOME_CATS.find(c => c.id === cat)?.label}`} layout="list">{spotsOf(city.id, kinds).map(row)}</Section>
          : <Section title={`PINLOG 추천 ${HOME_CATS.find(c => c.id === cat)?.label}`} layout="grid">{spotsOf(city.id, kinds).map(card)}</Section>)}

        {live && <LiveSection live={live} saved={isSaved} onOpen={m => void openMixed(m)}
          cityPick={cities.length > 1 && LIVE_CAT[cat] && city ? { cities, value: city.id, onChange: switchListCity } : undefined} onRetry={() => (cat === 'all' ? loadCat('food') : pickCat(cat))} />}

        <p className="hint th-foot">
          추천 소개는 PINLOG 가 직접 쓴 글이며 평점·리뷰 수는 Google 실시간 값만 표시해요. SNS 인기도는 확인할 수 있는 공개 데이터가 없어 표시하지 않아요.
          사진은 위키백과(Wikimedia Commons) 이미지예요.{guide && <> 여행 정보: <a href={guide.official.url} target="_blank" rel="noreferrer">{guide.official.label}</a></>}
        </p>
      </main>

      {/* 하단 내비 (넓은 화면에서는 왼쪽 레일) */}
      <nav className="bnav" aria-label="여행 메뉴">
        <button type="button" className="on" aria-current="page"><Icon d={I.home} size={22} />여행 홈</button>
        <button type="button" onClick={() => onOpenMap('plan')}><Icon d={I.cal} size={22} />일정</button>
        <button type="button" onClick={() => onOpenMap('explore')}><Icon d={I.search} size={22} />탐색</button>
        <button type="button" onClick={() => onOpenMap('tools')}><Icon d={I.check} size={22} />여행 도구</button>
        <button type="button" onClick={onOpenVault}><Icon d={I.bookmark} size={22} />저장</button>
      </nav>

      {pick && (
        <Modal onClose={closePick}>
            {pick.spot && (
              <div className="th-pick-intro">
                <small>{pick.spot.tag} · {pick.spot.area}</small>
                <p>{pick.spot.intro}</p>
                <a href={pick.spot.source.url} target="_blank" rel="noreferrer">출처: {pick.spot.source.label}</a>
              </div>
            )}
            {pick.hp && <HpIntro shop={pick.hp} />}
            {pick.status === 'loading' && <p className="empty" role="status">Google 지도에서 찾는 중…</p>}
            {pick.status === 'notfound' && pick.hp && <p className="hint">Google 지도에서 같은 가게를 찾지 못해 일정에 넣을 수 없어요. Hot Pepper 페이지에서 정보를 확인해 주세요.</p>}
            {pick.status === 'notfound' && !pick.hp && <p className="empty">Google 지도에서 이 장소를 찾지 못했어요. 지도 탐색에서 직접 검색해 주세요.</p>}
            {pick.status === 'error' && <p className="error">{pick.message || '장소를 불러오지 못했어요.'}</p>}
            {pick.status === 'ok' && pick.placeId && (
              <PickDetail placeId={pick.placeId} spot={pick.spot} entry={get(pick.placeId)} saved={isSaved(pick.placeId)}
                day={day} setDay={setDay} options={dayOptions}
                onSave={alias => toggleSave(update, pick.placeId!, alias)}
                onAdd={alias => { add(pick.placeId!, alias); closePick() }}
                onMap={() => onOpenMap('plan', pick.placeId)} />
            )}
            <button type="button" className="btn th-close" onClick={closePick}>닫기</button>
        </Modal>
      )}
    </div>
  )
}

// ───────── 상세 모달: 네이티브 <dialog> (Esc 닫기·포커스 가두기·배경 inert·닫으면 포커스 복귀를 브라우저가 처리) ─────────
function Modal({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => { if (d?.open) d.close() }
  }, [])
  return (
    <dialog ref={ref} className="th-modal" aria-label="장소 상세"
      onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="th-modal-body">{children}</div>
    </dialog>
  )
}

// ───────── 히어로: 대표 사진 · 기간 · D-Day ─────────
function Hero({ trip, city, dday, onBack }: { trip: Trip; city?: City; dday: string; onBack: () => void }) {
  const photo = useCityPhoto(city?.wiki ?? city?.name ?? '', city?.lat ?? NaN, city?.lng ?? NaN)
  return (
    <header className="th-hero">
      {photo ? <img src={photo.url} alt={`${city?.name} 풍경`} decoding="async" /> : <Cover seed={trip.name + trip.city} />}
      <button type="button" className="icon th-back" aria-label="내 여행 목록으로" onClick={onBack}><Icon d={I.back} size={22} /></button>
      <div className="th-hero-body">
        <p className="eyebrow">{[trip.country, trip.city].filter(Boolean).join(' · ')}</p>
        <h1>{trip.name}</h1>
        <p>{fmtPeriod(trip.start, trip.end)}{dday && <b className="th-dday">{dday}</b>}</p>
        {/* 출발 전이면 남은 날을 문장으로 (트리플 홈의 'n일 뒤 여행' 안내 패턴) */}
        {/^D-\d+$/.test(dday) && <p className="th-countdown">{dday.slice(2)}일 뒤 여행이 시작돼요</p>}
        {city && <p className="th-blurb">{city.blurb}</p>}
      </div>
      {photo && <small className="th-credit">사진: <a href={photo.page} target="_blank" rel="noreferrer">{photo.credit ?? photo.license ?? 'Wikimedia Commons'}</a></small>}
    </header>
  )
}

// ───────── 섹션: 가로 스크롤 ↔ 전체보기(그리드) ─────────
const LIST_PREVIEW = 4
function Section({ title, note, layout = 'row', children }: { title: string; note?: string; layout?: 'row' | 'grid' | 'list'; children: ReactNode[] }) {
  const [all, setAll] = useState(false)
  // 정보가 없는 섹션은 숨긴다
  if (!children.length) return null
  const mode = layout === 'row' && all ? 'grid' : layout
  // 세로 목록은 처음 LIST_PREVIEW 개만 보여주고 전체보기로 펼친다
  const shown = layout === 'list' && !all ? children.slice(0, LIST_PREVIEW) : children
  return (
    <section className="th-section">
      <div className="th-head">
        <h2>{title}</h2>
        {((layout === 'row' && children.length > 2) || (layout === 'list' && children.length > LIST_PREVIEW)) && (
          <button type="button" className="link" aria-expanded={all} onClick={() => setAll(a => !a)}>{all ? '접기' : `전체보기 ${children.length}`}</button>
        )}
      </div>
      {note && <p className="hint th-note">{note}</p>}
      <div className={'th-' + mode}>{shown}</div>
    </section>
  )
}

// ───────── 위키백과 사진 (화면에 보일 때만 요청, 없거나 실패하면 숨김) ─────────
function WikiPhoto({ title, alt }: { title: string; alt: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '200px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return <span ref={ref} className="th-photo-slot">{seen && <WikiImg title={title} alt={alt} />}</span>
}
function WikiImg({ title, alt }: { title: string; alt: string }) {
  // 좌표를 넘기지 않으므로 주변 사진으로 대체하지 않는다(문서 대표 이미지가 아니면 숨김)
  const photo = useCityPhoto(title, NaN, NaN)
  const [broken, setBroken] = useState(false)
  if (!photo || broken) return null
  return <img className="th-photo" src={photo.url} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} />
}

function DishCard({ dish, onOpen }: { dish: Dish; onOpen: () => void }) {
  return (
    <button type="button" className="th-card th-dish" onClick={onOpen} aria-label={`${dish.name} 맛집 찾기`}>
      <WikiPhoto title={dish.wiki} alt={dish.name} />
      <b>{dish.name}</b>
      <small className="pd-native">{dish.ja}</small>
      <span>{dish.intro}</span>
    </button>
  )
}

function SpotCard({ spot: s, info, saved, onOpen, onSave }: { spot: Spot; info: PlaceInfo | null; saved: boolean; onOpen: () => void; onSave: () => void }) {
  return (
    <article className="th-card">
      <button type="button" className="th-card-main" onClick={onOpen} aria-label={`${s.ko} 상세 보기`}>
        {s.wiki && <WikiPhoto title={s.wiki} alt={s.ko} />}
        <small className="th-tag">{s.tag} · {s.area}</small>
        <b>{s.ko}</b>
        <small className="pd-native">{s.ja}</small>
        <span className="th-intro">{s.intro}</span>
        {/* 평점은 이번 접속에서 Google 로 확인한 경우에만 */}
        {info?.rating != null && <small className="rating">{ratingLabel(info)}</small>}
      </button>
      <div className="th-card-foot">
        <a href={s.source.url} target="_blank" rel="noreferrer" className="th-src">출처: {s.source.label}</a>
        <button type="button" className={'btn' + (saved ? ' on' : '')} aria-pressed={saved} onClick={onSave}>{saved ? '저장됨' : '저장'}</button>
        <button type="button" className="btn strong" onClick={onOpen}>일정 추가</button>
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
    <section className="th-section">
      <div className="th-head"><h2>지역별 추천 장소</h2></div>
      <div className="th-areas">
        {areas.map(a => (
          <div key={a.name} className="th-area">
            <b>{a.name}</b>
            <span className="hint">{a.intro}</span>
            <div className="chips">{a.list.map(s => <button key={s.key} type="button" className="btn" onClick={() => onSpot(s)}>{s.ko}</button>)}</div>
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
      <p className="hint">공식 관광 정보: <a href={guide.official.url} target="_blank" rel="noreferrer">{guide.official.label}</a></p>
    </section>
  )
}

// 트리플 맛집 목록의 '추천순 ▾ / 영업중' 칩. 예약 가능 여부는 두 API 모두 주지 않아 만들지 않는다.
const SORTS: { id: MixSort; label: string }[] = [
  { id: 'recommended', label: '추천순' },
  { id: 'rating', label: '평점순' },
  { id: 'reviews', label: '리뷰 많은순' },
]

function LiveSection({ live, saved, onOpen, onRetry, cityPick }: {
  live: Live; saved: (id: string) => boolean; onOpen: (m: Mixed<PlaceInfo>) => void; onRetry: () => void
  cityPick?: { cities: City[]; value: string; onChange: (id: string) => void }
}) {
  // 필터는 카테고리를 바꿔도 유지한다(목록이 열려 있는 동안)
  const [sort, setSort] = useState<MixSort>('recommended')
  const [openOnly, setOpenOnly] = useState(false)
  const shown = useMemo(() => arrangeMixed(live.items, sort, openOnly), [live.items, sort, openOnly])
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
        <p className="hint th-note">{hpShown ? '평점은 Google, 사진·예산·소개는 일본 맛집 정보 서비스 Hot Pepper 에서 가져왔어요. 위치가 같은 가게는 한 줄로 합쳤어요.' : '평점·평가 수는 Google 실시간 값이에요.'}</p>
      )}
      {live.status === 'loading' && <p className="empty" role="status">불러오는 중…</p>}
      {live.status === 'error' && (
        <p className="hint">{placeQuotaDead() ? PLACE_QUOTA_MESSAGE : live.message || '불러오지 못했어요.'} <button type="button" className="link" onClick={onRetry}>다시 시도</button></p>
      )}
      {live.status === 'ok' && !live.items.length && <p className="empty">결과가 없어요.</p>}
      {live.status === 'ok' && live.items.length > 0 && !shown.length && (
        <p className="empty">조건에 맞는 곳이 없어요. <button type="button" className="link" onClick={() => { setOpenOnly(false); setSort('recommended') }}>필터 해제</button></p>
      )}
      {live.status === 'ok' && shown.length > 0 && (
        <ul className="th-rows">
          {shown.map(m => <MixedRow key={(m.google?.id ?? '') + ':' + (m.hp?.id ?? '')} m={m} saved={!!m.google && saved(m.google.id)} onOpen={() => onOpen(m)} />)}
        </ul>
      )}
      {live.hp === 'error' && <p className="hint">Hot Pepper 정보를 불러오지 못해 Google 결과만 보여요.</p>}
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

function RowBody({ name, native, meta, rating, desc, chips, badges }: {
  name: string; native?: string; meta: string; rating?: PlaceInfo | null; desc?: string; chips: string[]; badges: string[]
}) {
  return (
    <span className="th-row-body">
      <b className="th-row-name">{name}</b>
      {native && native !== name && <small className="pd-native">{native}</small>}
      {desc && <span className="th-row-desc">{desc}</span>}
      {meta && <small className="th-row-meta">{meta}</small>}
      {rating?.rating != null && (
        <small className="th-row-rating"><span aria-hidden="true">★</span> {rating.rating.toFixed(1)} <span>· 평가 {(rating.ratingCount ?? 0).toLocaleString('ko-KR')} · Google</span></small>
      )}
      {(chips.length > 0 || badges.length > 0) && (
        <span className="th-chips">
          {chips.map(c => <em key={c}>{c}</em>)}
          {badges.map(c => <em key={c} className="src">{c}</em>)}
        </span>
      )}
    </span>
  )
}

function SpotRow({ spot: s, info, saved, onOpen, onSave }: { spot: Spot; info: PlaceInfo | null; saved: boolean; onOpen: () => void; onSave: () => void }) {
  return (
    <article className="th-row-item">
      <button type="button" className="th-row-main" onClick={onOpen} aria-label={`${s.ko} 상세 보기`}>
        <RowBody name={s.ko} native={s.ja} meta={`${s.tag} · ${s.area}`} rating={info} desc={s.intro} chips={info?.openNow ? ['영업 중'] : []} badges={['PINLOG 추천']} />
        {s.wiki
          ? <WikiThumb title={s.wiki} icon={spotIcon(s)} alt={s.ko} />
          : <Thumb icon={spotIcon(s)} alt={s.ko} />}
      </button>
      <button type="button" className={'th-save' + (saved ? ' on' : '')} aria-pressed={saved} aria-label={saved ? `${s.ko} 저장 해제` : `${s.ko} 저장`} onClick={onSave}>
        <Icon d={I.bookmark} size={20} />
      </button>
    </article>
  )
}

const spotIcon = (s: Spot) => iconOf({ cat: s.kind === 'cafe' ? 'cafe' : s.kind === 'dessert' ? 'bakery' : 'restaurant' })

// 위키백과 대표 사진이 있는 추천만 썸네일 사진 (좌표를 넘기지 않아 주변 사진으로 대체하지 않음)
function WikiThumb({ title, icon, alt }: { title: string; icon: string; alt: string }) {
  const photo = useCityPhoto(title, NaN, NaN)
  return <Thumb src={photo?.url} icon={icon} alt={alt} />
}

function MixedRow({ m, saved, onOpen }: { m: Mixed<PlaceInfo>; saved: boolean; onOpen: () => void }) {
  const g = m.google, h = m.hp
  const name = useKoName(g?.name ?? h?.name)
  const genre = useKoText(h?.genre)
  const catchKo = useKoText(h?.catch)
  const gist = useKoText(g?.gist?.text)
  // 일본 가게 분류는 현지 서비스(Hot Pepper) 장르가 더 정확하다 → 번역 → 원문 → Google 순
  const kind = genre || h?.genre || g?.cuisineLabel || catOf(g?.cat)?.label || '음식점'
  const area = g?.area ?? ''
  const chips = [
    ...(h?.budget ? [`예산 ${h.budget}`] : []),
    ...(g?.openNow === true ? ['영업 중'] : []),
  ]
  const badges = [...(g ? ['Google'] : []), ...(h ? ['Hot Pepper'] : [])]
  return (
    <li className="th-row-item">
      <button type="button" className="th-row-main" onClick={onOpen} aria-label={`${name} 상세 보기`}>
        <RowBody name={name} native={h?.name ?? g?.name} meta={[kind, area].filter(Boolean).join(' · ')} rating={g}
          desc={catchKo || gist || undefined} chips={chips} badges={badges} />
        <Thumb src={h?.photo} icon={g ? iconOf(g) : iconOf({ cat: 'restaurant' })} alt={name} />
      </button>
      {saved && <span className="th-saved-mark" aria-label="저장됨"><Icon d={I.bookmark} size={18} /></span>}
    </li>
  )
}

// 상세 모달 위쪽: Hot Pepper 사진·장르·예산·소개·영업시간 (번역 실패 시 원문)
function HpIntro({ shop: h }: { shop: HotPepperShop }) {
  const genre = useKoText(h.genre)
  const catchKo = useKoText(h.catch)
  const [broken, setBroken] = useState(false)
  return (
    <div className="th-pick-intro">
      {h.photo && !broken && <img className="th-hp-photo" src={h.photo} alt={h.name} loading="lazy" onError={() => setBroken(true)} />}
      <small>{[genre || h.genre, h.budget && `예산 ${h.budget}`].filter(Boolean).join(' · ')}</small>
      {(catchKo || h.catch) && <p>{catchKo || h.catch}</p>}
      {h.open && <p className="hint">영업: {h.open}</p>}
      {h.url && <a href={h.url} target="_blank" rel="noreferrer">Hot Pepper 에서 자세히 보기</a>}
      <HpCredit photo={!!h.photo && !broken} />
    </div>
  )
}

// 상세: Google 정보가 있으면 기존 PlaceDetail(사진·평점·저장·일차 추가)을 그대로 쓰고,
// GetPlace 한도 소진 등으로 정보를 못 받으면 추천 이름으로 바로 추가할 수 있는 최소 폼을 보여준다.
function PickDetail({ placeId, spot, entry, saved, day, setDay, options, onSave, onAdd, onMap }: {
  placeId: string; spot?: Spot; entry: ReturnType<ReturnType<typeof usePlaces>>; saved: boolean
  day: number; setDay: (d: number) => void; options: { value: number; label: string }[]
  onSave: (alias?: string) => void; onAdd: (alias: string) => void; onMap: () => void
}) {
  const info = infoOf(entry)
  const [name, setName] = useState(spot?.ko ?? '')
  if (info) {
    return (
      <>
        <PlaceDetail place={info} alias={spot?.ko} saved={saved} onToggleSave={onSave}
          add={options.length ? { value: Math.min(day, options.length - 1), onChange: setDay, onSubmit: onAdd, options } : undefined} />
        <button type="button" className="btn" onClick={onMap}><Icon d={I.locate} size={16} />지도에서 위치 보기</button>
      </>
    )
  }
  if (entry === 'loading' || entry === undefined) return <p className="empty" role="status">장소 정보를 불러오는 중… ({placeId.slice(0, 6)})</p>
  return (
    <form className="form add-form" onSubmit={e => { e.preventDefault(); if (name.trim()) onAdd(name.trim()) }}>
      <p className="hint">{placeQuotaDead() ? PLACE_QUOTA_MESSAGE : 'Google 상세 정보를 불러오지 못했어요.'} 장소 연결은 되어 있어 일정에는 바로 넣을 수 있어요.</p>
      <label className="field"><span>가게 이름 (필수)</span><input value={name} onChange={e => setName(e.target.value)} maxLength={80} required /></label>
      {options.length > 0 && (
        <label className="field"><span>일차</span>
          <select value={Math.min(day, options.length - 1)} onChange={e => setDay(+e.target.value)}>{options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
        </label>
      )}
      <div className="form-actions">
        <button type="button" className="btn" onClick={onMap}>지도에서 보기</button>
        <button className="btn primary" disabled={!name.trim() || !options.length}>일정에 추가</button>
      </div>
    </form>
  )
}
