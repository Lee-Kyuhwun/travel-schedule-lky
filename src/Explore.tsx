/**
 * @file Explore.tsx — 여행 탐색 홈과 도시 상세(Google Places 실시간 데이터)
 *
 * 역할: 도시 추천 섹션(인기/지금/계절/최근/내 것)과, 도시별 관광지·맛집·카페·쇼핑 탐색 + 보관함/일정 추가.
 * 의존성: `cities.ts`(카탈로그), `places.ts`(searchNearby/searchText/remember), `PlaceDetail`, `placeName`, `logic.ts`.
 * 데이터 흐름: CityPage 진입 → searchNearby(cat, cityView) → remember() → 카드 렌더 → 저장/일정 추가는 update() → store → DB.
 * Java 대응: 검색 컨트롤러 + 결과 DTO 목록. 외부 API 결과를 그대로 화면 모델로 쓰고, DB 에는 Place ID 만 남긴다.
 * 학습 문법: useCallback(의존성 있는 함수 캐시), useRef(요청 번호로 오래된 응답 무시), async/await, 조건부 렌더링, 중첩 컴포넌트.
 */

// 여행 탐색 화면 (트리플 참고).
// ① 인기 도시·지금 여행하기 좋은 곳·계절 추천·최근 검색·내 여행/보관함을 모은 홈
// ② 도시를 고르면 그 도시의 관광지·맛집·카페·쇼핑을 Google Places 실시간 데이터로 보여주는 상세
// 평점·리뷰는 Google 이 준 값만 표시하고, 없는 값은 만들지 않는다.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  addDays, catOf, cityTravelResults, ratingLabel, sortResults, uid,
  type AppState, type Cat, type PlaceInfo,
} from './logic'
import { entryName, remember, searchNearby, searchPopular, searchText, usePlaces, infoOf, placeQuotaDead, retry, searchErrorMessage, type Entry, PLACE_QUOTA_MESSAGE } from './places'
import { useCityPhoto } from './photos'
import { CITIES, SEASONS, cityOf, cityView, goodNow, inSeason, seasonOf, type City } from './cities'
import { CAT_ICON, Cover, I, Icon, Logo, iconOf } from './Cover'
import { PlaceDetail } from './PlaceDetail'
import { spotOf } from './curation'
import { useKoName } from './placeName'
import { Button, EmptyState, ErrorState, FilterChip, SearchInput } from './ui'

// 최근 검색한 도시는 우리 카탈로그의 id 만 저장한다 (Google 장소 텍스트를 저장하지 않는 원칙 밖의 값)
const RECENT_KEY = 'pinlog.recentCities'
const MAX_RECENT = 6

function loadRecent(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, MAX_RECENT) : []
  } catch { return [] }
}

/** 도시를 최근 목록 맨 앞에 넣는다 (도시 상세를 열 때 호출). */
function recordRecentCity(id: string) {
  try {
    const next = [id, ...loadRecent().filter(x => x !== id)].slice(0, MAX_RECENT)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch { /* 저장소를 못 쓰면 최근 목록만 생략한다 */ }
}

// 저장/일정 추가는 홈과 도시 상세가 같은 규칙을 쓰도록 한 곳에 모은다.
type Update = (fn: (d: AppState) => void) => void

export function toggleSave(update: Update, id: string, alias?: string) {
  update(s => {
    if (s.vault.some(v => v.placeId === id)) {
      s.vault = s.vault.filter(v => v.placeId !== id)
      s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => x !== id) })
      return
    }
    s.vault.push({ placeId: id, ...(alias?.trim() ? { alias: alias.trim() } : {}) })
  })
}

export function addPlace(update: Update, tripId: string, day: number, id: string, alias?: string) {
  update(s => {
    const t = s.trips.find(t => t.id === tripId)
    // 별칭이 없으면 지금 보이는 이름을 함께 저장한다 (새로고침 뒤에도 같은 이름).
    const name = entryName(id, alias)
    if (t?.days[day]) t.days[day].push({ id: uid(), kind: 'place', placeId: id, ...(name ? { alias: name } : {}) })
  })
}

// ───────────────────────── 도시 카드 ─────────────────────────
function CityCard({ city, onOpen }: { city: City; onOpen: () => void }) {
  return (
    <button type="button" className="city-card" onClick={onOpen}>
      {/* 도시 실사진 (없으면 이름 시드 SVG 표지로 폴백) */}
      <CityCover city={city} />
      <span className="city-info">
        <small>{city.country}</small>
        <b>{city.name}</b>
        <span>{city.blurb}</span>
        <span className="city-tags">{city.tags.map(t => <em key={t}>{t}</em>)}</span>
      </span>
    </button>
  )
}

// ───────────────────────── 탐색 홈 ─────────────────────────
type HomeProps = {
  state: AppState
  update: Update
  onOpenCity: (id: string) => void
  onOpenTrip: (id: string) => void
  onOpenVault: () => void
  onBack: () => void
}

export function ExploreHome({ state, update, onOpenCity, onOpenTrip, onOpenVault, onBack }: HomeProps) {
  // 도시 검색어
  const [q, setQ] = useState('')
  // 선택한 계절 칩 (기본: 지금 계절)
  const thisMonth = new Date().getMonth() + 1
  const [season, setSeason] = useState(seasonOf(thisMonth).id)
  // 최근 검색한 도시 (마운트 시 1회)
  const [recent] = useState(loadRecent)
  // 검색 결과
  const found = useMemo(() => {
    const t = q.trim()
    if (!t) return null
    return CITIES.filter(c => `${c.name}${c.country}${c.tags.join('')}${c.blurb}`.includes(t))
  }, [q])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    // 검색어가 첫 도시와 맞으면 바로 열어준다
    const first = found?.[0]
    if (first) onOpenCity(first.id)
  }

  return (
    <div className="explore">
      <header className="ex-head">
        <button type="button" className="icon" aria-label="내 여행으로" onClick={onBack}><Icon d={I.back} size={22} /></button>
        <Logo />
        <button type="button" className="btn" onClick={onOpenVault}><Icon d={I.check} size={16} />보관함 {state.vault.length}</button>
      </header>

      {/* 히어로 + 검색 */}
      <section className="ex-hero">
        <p className="eyebrow">여행 탐색</p>
        <h1>어디로 떠날까요?</h1>
        <SearchInput wrapperClassName="ex-search" label="여행지 검색" value={q} onChange={e => setQ(e.target.value)} onSubmit={submit}
          onClear={() => setQ('')} placeholder="도시·나라·키워드" />
      </section>

      {found ? (
        // 검색 중에는 결과만 보여준다
        found.length
          ? <CitySection title={`‘${q.trim()}’ 검색 결과`} list={found} onOpenCity={onOpenCity} />
          : <EmptyState
              title="맞는 도시가 없어요."
              description="다른 도시나 키워드로 찾아보세요."
              action={<Button variant="primary" onClick={() => setQ('')}>검색 지우기</Button>}
            />
      ) : (
        <>
          <CitySection title="인기 여행 도시" list={CITIES.slice(0, 8)} onOpenCity={onOpenCity} />
          <CitySection title={`지금 ${thisMonth}월, 여행하기 좋은 곳`} list={goodNow(thisMonth)} onOpenCity={onOpenCity} />

          {/* 계절별 추천 */}
          <section className="ex-section">
            <div className="ex-section-head">
              <h2>계절별 추천 여행지</h2>
              <div className="ex-season" role="group" aria-label="계절">
                {SEASONS.map(s => (
                  <FilterChip key={s.id} active={season === s.id} onClick={() => setSeason(s.id)}>{s.label}</FilterChip>
                ))}
              </div>
            </div>
            <div className="city-grid">
              {inSeason(season).map(c => <CityCard key={c.id} city={c} onOpen={() => onOpenCity(c.id)} />)}
            </div>
          </section>

          {/* 인기 관광 명소·맛집 (선택한 도시의 실제 Google 데이터) */}
          <PopularPlaces state={state} update={update} onOpenCity={onOpenCity} />

          {/* 최근 검색한 여행지 */}
          {recent.length > 0 && (
            <CitySection title="최근 검색한 여행지" list={recent.map(cityOf).filter((c): c is City => !!c)} onOpenCity={onOpenCity} />
          )}

          {/* 나의 여행 · 보관한 장소 */}
          <section className="ex-section">
            <div className="ex-section-head"><h2>나의 여행과 보관한 장소</h2></div>
            <div className="ex-mine">
              <div className="ex-mine-card">
                <small>내 여행</small>
                <b>{state.trips.length}개</b>
                <div className="chips">
                  {state.trips.slice(0, 4).map(t => (
                    <button key={t.id} type="button" className="btn" onClick={() => onOpenTrip(t.id)}>{t.name}</button>
                  ))}
                  {!state.trips.length && <span className="hint">아직 만든 여행이 없어요.</span>}
                </div>
              </div>
              <button type="button" className="ex-mine-card as-button" onClick={onOpenVault}>
                <small>보관한 장소</small>
                <b>{state.vault.length}곳</b>
                <span className="hint">지도에서 카테고리별로 모아보기</span>
              </button>
            </div>
          </section>
          {/* 데이터 출처 */}
          <p className="hint ex-foot">도시 사진은 Wikipedia·Wikimedia Commons, 장소 정보·평점은 Google Places 실시간 데이터이며, 저장하지 않고 열 때마다 불러와요.</p>
        </>
      )}
    </div>
  )
}

// 제목 + 도시 카드 줄
function CitySection({ title, list, onOpenCity }: { title: string; list: City[]; onOpenCity: (id: string) => void }) {
  if (!list.length) return null
  return (
    <section className="ex-section">
      <div className="ex-section-head"><h2>{title}</h2></div>
      <div className="city-grid">{list.map(c => <CityCard key={c.id} city={c} onOpen={() => onOpenCity(c.id)} />)}</div>
    </section>
  )
}

// ───────────────────────── 도시 사진 ─────────────────────────
// Wikipedia 대표 이미지(없으면 좌표 주변 Commons 사진)를 쓰고, 실패하면 기존 SVG 표지로 폴백한다.
function CityCover({ city, hero = false }: { city: City; hero?: boolean }) {
  const photo = useCityPhoto(city.wiki ?? city.name, city.lat, city.lng)
  if (!photo) return <Cover seed={city.name + city.id} />
  // 작성자명이 길면 카드에서 잘리므로 줄임표 처리 (전체 이름은 링크 페이지에서 확인)
  const credit = photo.credit ?? photo.license ?? 'Wikimedia Commons'
  const label = credit.length > 22 ? credit.slice(0, 22) + '…' : credit
  return (
    <span className={'city-photo-box' + (hero ? ' hero' : '')}>
      <img src={photo.url} alt={`${city.name} 풍경`} loading={hero ? 'eager' : 'lazy'} decoding="async" />
      {/* 카드 전체가 <button> 이라 그 안에는 링크를 넣지 않는다(중첩 인터랙션 금지).
          히어로에서만 파일 페이지로 연결하고, 카드에서는 작성자명만 표시한다. */}
      <small className="city-photo-credit" title={credit}>
        사진: {hero ? <a href={photo.page} target="_blank" rel="noreferrer">{label}</a> : label}
      </small>
    </span>
  )
}

// ───────────────────────── 홈: 인기 명소·맛집 ─────────────────────────
// 인기순 결과는 places.ts 의 searchPopular 60초 런타임 캐시가 재사용한다.
// 여기서 별도 장기 캐시를 두면 Google 콘텐츠를 60초보다 오래 들고 있게 되므로 두지 않는다.
const HOME_CATS: Cat[] = ['sight', 'restaurant']

function PopularPlaces({ state, update, onOpenCity }: { state: AppState; update: Update; onOpenCity: (id: string) => void }) {
  // 기본 도시: 지금 계절에 좋은 첫 도시 (없으면 카탈로그 첫 도시)
  const [pick, setPick] = useState<City>(() => goodNow(new Date().getMonth() + 1)[0] ?? CITIES[0])
  const [data, setData] = useState<Record<string, PlaceInfo[] | 'loading' | 'error'>>({})
  // 페이지 진입만으로는 Google을 호출하지 않는다. 사용자가 버튼을 눌렀을 때만 시작한다.
  const [started, setStarted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState('')
  const get = usePlaces()

  // 카테고리별 인기순 1회 조회 (searchNearby 의 2회 호출보다 저렴). 60초 캐시가 있으면 API 0회.
  const load = useCallback(async (cat: Cat) => {
    const key = `${pick.id}:${cat}`
    setData(d => ({ ...d, [key]: 'loading' }))
    try {
      const list = sortResults(cityTravelResults(await searchPopular(cat, cityView(pick))), cat)
      remember(list)
      setData(d => ({ ...d, [key]: list }))
      setFail('')
    } catch (e) {
      setData(d => ({ ...d, [key]: 'error' }))
      // 90% 보호 중지/일일 소진이면 서버 오류가 아니라 안내 문구를 보여준다.
      setFail(searchErrorMessage(e))
    }
  }, [pick])

  // 명소 → 맛집을 순차 조회한다. 동시에 두 요청을 보내지 않아 순간 부하와 연쇄 429를 줄인다.
  const loadAll = async () => {
    if (busy) return
    setStarted(true); setBusy(true)
    await load('sight')
    await load('restaurant')
    setBusy(false)
  }

  const changeCity = (id: string) => {
    setPick(cityOf(id) ?? CITIES[0])
    setStarted(false); setBusy(false); setData({}); setFail('')
  }

  return (
    <section className="ex-section">
      <div className="ex-section-head">
        <h2>인기 관광 명소·맛집</h2>
        <select className="ex-city-pick" aria-label="도시 선택" value={pick.id} onChange={e => changeCity(e.target.value)}>
          {CITIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      {!started ? (
        <div className="ex-pop-intro">
          <p className="empty">도시를 고른 뒤 버튼을 누르면 인기 장소를 불러옵니다. 처음 화면에서는 Google 호출이 없습니다.</p>
          <Button variant="secondary" onClick={() => void loadAll()} disabled={busy}>인기 장소 불러오기</Button>
        </div>
      ) : HOME_CATS.map(cat => {
        const key = `${pick.id}:${cat}`
        const v = data[key]
        return (
          <div key={cat} className="ex-pop">
            <div className="ex-pop-head">
              <h3><Icon d={CAT_ICON[cat]} size={14} />{catOf(cat)?.label}</h3>
              <button type="button" className="link" onClick={() => onOpenCity(pick.id)}>{pick.name} 전체 보기</button>
            </div>
            {!v || v === 'loading' ? (
              <p className="empty" role="status">불러오는 중…</p>
            ) : v === 'error' ? (
              <ErrorState title="인기 장소를 불러오지 못했어요." description={fail || '잠시 후 다시 시도해 주세요.'} onRetry={() => void load(cat)} />
            ) : !v.length ? (
              <p className="empty">결과가 없어요. 다른 도시를 골라보세요.</p>
            ) : (
              <ul className="list city-list">
                {v.map(p => (
                  <CityPlace key={p.id} place={p} trips={state.trips}
                    saved={state.vault.some(x => x.placeId === p.id)}
                    onSave={alias => toggleSave(update, p.id, alias)}
                    onAdd={(tripId, day, alias) => addPlace(update, tripId, day, p.id, alias)}
                    onOpen={() => onOpenCity(pick.id)} entry={get(p.id)} />
                ))}
              </ul>
            )}
          </div>
        )
      })}
    </section>
  )
}

// ───────────────────────── 도시 상세 ─────────────────────────
// 도시에서 보여줄 카테고리 (관광·맛집·카페·쇼핑 + 술집·빵집·숙소)
const CITY_CATS: Cat[] = ['sight', 'restaurant', 'cafe', 'shopping', 'bakery', 'bar', 'lodging']

type CityProps = {
  city: City
  state: AppState
  update: (fn: (d: AppState) => void) => void
  onBack: () => void
}

export function CityPage({ city, state, update, onBack }: CityProps) {
  // 장소 캐시 조회 (검색 결과를 remember 로 채워 둔다)
  const get = usePlaces()
  // 선택한 카테고리 (기본: 관광지)
  const [cat, setCat] = useState<Cat>('sight')
  // 검색어 / 결과 상태
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'loading' | 'ok' | 'empty' | 'error'>('loading')
  const [items, setItems] = useState<PlaceInfo[]>([])
  const [title, setTitle] = useState('')
  const [err, setErr] = useState('')
  // 상세로 열 장소 id
  const [sel, setSel] = useState<string | null>(null)
  // 오래된 응답 무시용 요청 번호
  const req = useRef(0)
  // 이 도시의 검색 영역 (고정)
  const view = useMemo(() => cityView(city), [city])

  // 도시 주변 카테고리 조회 (또는 검색어 조회)
  const load = useCallback(async (c: Cat, text?: string) => {
    const my = ++req.current
    setStatus('loading'); setErr('')
    setTitle(text ? `‘${text}’ 검색` : `이 지역 ${catOf(c)?.find ?? '장소'}`)
    try {
      // 검색어가 있으면 텍스트 검색, 없으면 카테고리 주변 검색
      let places: PlaceInfo[]
      if (text) places = await searchText(text, view)
      else if (city.id === 'osaka') {
        places = []
        // 기존 큐레이션의 우메다·도톤보리·신세카이 좌표로 나눠 조회한다. 지도 카메라는 바꾸지 않는다.
        for (const key of ['osaka:sky', 'osaka:dotonbori', 'osaka:shinsekai']) {
          const spot = spotOf(key)
          if (!spot) throw new Error('도시 검색 기준점을 찾을 수 없어요.')
          places.push(...await searchNearby(c, { ...view, center: { lat: spot.lat, lng: spot.lng }, radius: 2500 }))
          if (my !== req.current) return
        }
      } else places = await searchNearby(c, view)
      const list = sortResults(cityTravelResults(places), c)
      if (my !== req.current) return
      // 상세 카드가 바로 열리도록 캐시에 넣는다
      remember(list)
      setItems(list)
      setStatus(list.length ? 'ok' : 'empty')
    } catch (e) {
      if (my === req.current) { setErr(searchErrorMessage(e)); setStatus('error') }
    }
  }, [view, city.id])

  // 도시가 바뀌면 최근 검색에 남기고 관광지부터 보여준다
  useEffect(() => {
    recordRecentCity(city.id)
    setQ(''); setSel(null); setCat('sight')
    void load('sight')
  }, [city.id, load])

  // 검색 제출
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (q.trim()) void load(cat, q.trim())
  }
  // 카테고리 변경: 검색어를 지우고 주변 검색
  const pickCat = (c: Cat) => { setCat(c); setQ(''); void load(c) }

  return (
    <div className="city-page">
      <header className="city-hero">
        <CityCover city={city} hero />
        <button type="button" className="icon city-back" aria-label="뒤로" onClick={onBack}><Icon d={I.back} size={22} /></button>
        <div className="city-hero-body">
          <p className="eyebrow">{city.country}</p>
          <h1>{city.name}</h1>
          <p>{city.blurb}</p>
        </div>
      </header>

      <div className="city-tools">
        <form className="map-search" role="search" onSubmit={submit}>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder={`${city.name} 안에서 검색 (예: 라멘, 시장)`} aria-label="이 도시에서 장소 검색" />
          <button className="icon" aria-label="검색"><Icon d={I.search} /></button>
        </form>
        <div className="map-chips" role="group" aria-label="카테고리">
          {CITY_CATS.map(c => (
            <button key={c} type="button" className={cat === c && !q ? 'on' : ''} aria-pressed={cat === c && !q} onClick={() => pickCat(c)}>
              <Icon d={CAT_ICON[c]} size={14} />{catOf(c)?.label}
            </button>
          ))}
        </div>
      </div>

      {/* 결과 상태 */}
      <p className="hint city-hint"><b>{title}</b> · Google 평점 3.8 이상 · 평가 50개 이상</p>
      {status === 'loading' && <EmptyState role="status" title={`${title} 찾는 중…`} description="잠시만 기다려 주세요." />}
      {status === 'empty' && (
        <EmptyState
          title="결과가 없어요."
          description="다른 카테고리나 검색어로 찾아보세요."
          action={<Button variant="primary" onClick={() => { setQ(''); void load(cat) }}>이 지역 다시 찾기</Button>}
        />
      )}
      {status === 'error' && (
        <ErrorState
          title="장소를 불러오지 못했어요."
          description={err || '잠시 후 다시 시도해 주세요.'}
          onRetry={() => void load(cat, q.trim() || undefined)}
        />
      )}

      {/* 결과 목록 */}
      {status === 'ok' && (
        <ul className="list city-list">
          {items.map(p => (
            <CityPlace key={p.id} place={p} trips={state.trips}
              saved={state.vault.some(v => v.placeId === p.id)}
              onSave={alias => toggleSave(update, p.id, alias)}
              onAdd={(tripId, day, alias) => addPlace(update, tripId, day, p.id, alias)}
              onOpen={() => setSel(p.id)} entry={get(p.id)} />
          ))}
        </ul>
      )}

      {/* 상세 카드 */}
      {sel && infoOf(get(sel)) && (
        <div className="city-detail" role="dialog" aria-modal="true" aria-label="장소 상세">
          <PlaceDetail place={infoOf(get(sel))!} onClose={() => setSel(null)}
            saved={state.vault.some(v => v.placeId === sel)}
            onToggleSave={alias => { if (sel) toggleSave(update, sel, alias) }} />
        </div>
      )}
    </div>
  )
}

// 도시 결과 한 줄: 이름(한국어) + 평점·주소 + 저장/일정 추가/상세
function CityPlace({ place: p, trips, saved, onSave, onAdd, onOpen, entry }: {
  place: PlaceInfo
  trips: AppState['trips']
  saved: boolean
  onSave: (alias?: string) => void
  onAdd: (tripId: string, day: number, alias?: string) => void
  onOpen: () => void
  entry: Entry | undefined
}) {
  // 한국어 이름 (한자·로마자면 음역, 실패하면 원래 이름)
  const ko = useKoName(p.name)
  // 일정 추가 폼 열림 여부
  const [adding, setAdding] = useState(false)
  // 보관함 저장 전에 가게 이름을 입력받는 폼
  const [savingName, setSavingName] = useState(false)
  // 고른 여행 (기본: 첫 여행)
  const [tripId, setTripId] = useState(trips[0]?.id ?? '')
  // 고른 일차
  const [day, setDay] = useState(0)
  // 사용자가 직접 붙인 일정 별칭 (Google 이름을 저장하지 않음)
  const [alias, setAlias] = useState('')
  // 추가 완료 안내
  const [done, setDone] = useState(false)
  const trip = trips.find(t => t.id === tripId)

  return (
    <li className={'pcard city-place' + (done ? ' done' : '')}>
      <button type="button" className="pcard-main" onClick={onOpen} aria-label={`${ko} 상세 보기`}>
        <span className="tile"><Icon d={iconOf(p)} /></span>
        <b>{ko}</b>
        {/* 원문이 한국어와 다르면 함께 보여준다 */}
        {p.name !== ko && <small className="pd-native">{p.name}</small>}
        {p.cuisineLabel && <small className="pcard-cuisine">{p.cuisineLabel}</small>}
        <small>{catOf(p.cat)?.label ?? '장소'} · {p.address}</small>
        <small className={'rating' + (p.rating == null ? ' none' : '')}>{ratingLabel(p)}</small>
        {p.openNow !== undefined && <small className={'popen ' + (p.openNow ? 'on' : 'off')}>{p.openNow ? '영업 중' : '영업 종료'}</small>}
      </button>
      {entry === 'error' && (placeQuotaDead()
        ? <p className="hint">{PLACE_QUOTA_MESSAGE}</p>
        : <p className="error">장소 정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retry(p.id)}>다시 시도</button></p>)}
      <div className="pcard-acts">
        <button type="button" className={'btn act-heart' + (saved ? ' on' : '')} aria-pressed={saved}
          onClick={() => {
            if (saved) { onSave(); return }
            const name = alias.trim()
            if (!name) { setAdding(false); setSavingName(true); return }
            onSave(name)
          }}><Icon d={I.heart} size={15} /><span>{saved ? '저장됨' : '저장'}</span></button>
        {trips.length > 0 && (
          <button type="button" className="btn strong" aria-expanded={adding} onClick={() => { setDone(false); setSavingName(false); setAdding(a => !a) }}>+ 일정 추가</button>
        )}
      </div>
      {savingName && !saved && (
        <form className="form add-form" onSubmit={e => {
          e.preventDefault()
          const name = alias.trim()
          if (!name) return
          onSave(name)
          setSavingName(false)
        }}>
          <label className="field"><span>가게 이름 (필수)</span>
            <input value={alias} onChange={e => setAlias(e.target.value)} maxLength={80} placeholder="가게 이름을 입력하세요" required autoFocus />
          </label>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setSavingName(false)}>취소</button>
            <button className="btn primary" disabled={!alias.trim()}>저장</button>
          </div>
        </form>
      )}
      {/* 일정 추가: 여행 → 일차를 고르고 한 번에 넣는다 */}
      {adding && trip && (
        <form className="form add-form" onSubmit={e => { e.preventDefault(); const name = alias.trim(); onAdd(trip.id, Math.min(day, trip.days.length - 1), name); setDone(true); setAdding(false); setAlias('') }}>
          <div className="grid2">
            <label className="field"><span>여행</span>
              <select value={tripId} onChange={e => { setTripId(e.target.value); setDay(0) }}>
                {trips.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </label>
            <label className="field"><span>일차</span>
              <select value={Math.min(day, trip.days.length - 1)} onChange={e => setDay(+e.target.value)}>
                {trip.days.map((_, i) => <option key={i} value={i}>{i + 1}일차 · {addDays(trip.start, i).slice(5).replace('-', '.')}</option>)}
              </select>
            </label>
          </div>
          <label className="field"><span>가게 별칭 (선택)</span>
            <input value={alias} onChange={e => setAlias(e.target.value)} maxLength={80} placeholder="장소 이름 자동 표시" />
          </label>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setAdding(false)}>취소</button>
            <button className="btn primary">이 일차에 추가</button>
          </div>
        </form>
      )}
      {done && <p className="ok">일정에 추가했어요.</p>}
    </li>
  )
}
