import { useEffect, useId, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import fallbackRestaurants from './kansaiGourmet.json'
import earlierCandidates from './restaurantCandidates.json'
import { filterGourmet, gourmetForTab, GOURMET_TABS, isGourmetRestaurant, type GourmetRestaurant } from './kansaiGourmet'
import { Icon, iconOf } from './Cover'
import { getSupabase } from './lib/supabase/client'
import { sharedRequest, type CacheEntry } from './lib/requestCache'
import { Button, EmptyState, ErrorState, FilterChip, Header, Modal, MoreButton, PlaceCard, PlaceList, SearchInput, SectionTitle } from './ui'
import { menuOneLiner, placeOneLiner } from './lib/placeOneLiner'
import { gourmetPhotoPath, loadKansaiPhotos } from './kansaiPhotos'
import { isValidPlaceCoord } from './lib/placeCoord'
import type { RPin } from './MapView'

type OpenGourmet = (place: GourmetRestaurant) => void

const GoogleMap = dynamic(() => import('./GoogleMap').then(module => module.GoogleMap), { ssr: false })

/**
 * 사진: 첨부 패키지-3 의 로컬 파일(public/kansai/gourmet/<id>.jpg)을 먼저 쓰고, 없으면 원격 타베로그 URL, 그것도 깨지면 숨긴다.
 * 원격 URL 은 만료될 수 있어서다. DB 행과 JSON 대체 목록의 id 가 같으므로 둘 다 같은 규칙을 탄다.
 */
function useGourmetPhoto(place: GourmetRestaurant) {
  const [src, setSrc] = useState<string | undefined>(gourmetPhotoPath(place.id) ?? place.photoUrl)
  return [src, () => setSrc(s => (s !== place.photoUrl ? place.photoUrl : undefined))] as const
}

/** 맛집 카드: 다른 NOW·맛집 선반과 같은 가로 캐러셀 카드. 긴 영업 정보는 카드 안에서 펼친다. */
function GourmetCard({ place, onSearch }: { place: GourmetRestaurant; onSearch: OpenGourmet }) {
  const [photo, photoFailed] = useGourmetPhoto(place)
  const previous = earlierCandidates.find(item => item.tabelogUrl.replace(/\/$/, '') === place.tabelogUrl.replace(/\/$/, ''))
  const sources = [...new Set([...(place.snsSources ?? []).map(source => source.url), previous?.snsSource].filter(Boolean))]
  const price = [place.priceLunch && `점심 ${place.priceLunch}`, place.priceDinner && `저녁 ${place.priceDinner}`].filter(Boolean).join(' · ')
  return (
    <article className="discover-dish jt-gourmet" data-gourmet={place.id}>
      {photo && <img className="discover-card-photo is-rail" src={photo} alt={`${place.nameKr} 타베로그 사진`} loading="lazy" referrerPolicy="no-referrer" onError={photoFailed} />}
      <h4><button type="button" aria-label={`${place.nameKr} 상세 보기`} onClick={() => onSearch(place)}>{place.nameKr}</button></h4>
      <p><span lang="ja">{place.nameJp}</span> · {place.category} · {place.area}</p>
      <p>타베로그 {place.tabelogScore}점{place.tabelogReviews != null && ` · 리뷰 ${place.tabelogReviews}개`}{price && ` · ${price}`}</p>
      <details>
        <summary>영업 정보</summary>
        {place.nearestStation && <p>가까운 역: {place.nearestStation}</p>}
        {place.hours && <p>영업시간: {place.hours}</p>}
        {place.closedDays && <p>휴무: {place.closedDays}</p>}
        {place.reservation && <p>예약: {place.reservation}</p>}
        {place.payment && <p>결제: {place.payment}</p>}
        {!!place.signatureMenus?.length && <p>대표 메뉴: {place.signatureMenus.map(menu => `${menu.nameKr ?? menu.name}${menu.priceJpy != null ? ` ¥${menu.priceJpy}` : ''}`).join(' · ')}</p>}
        {!!place.awards?.length && <p>선정 이력: {place.awards.map(award => `${award.type} ${award.year}${award.category ? ` ${award.category}` : ''}`).join(' · ')}</p>}
        {place.addressJp && <p>주소: {place.addressJp}</p>}
        <p>{place.checkedAt} 기준 · 사진: 타베로그(링크 만료 가능)</p>
        {place.officialUrl && <a className="kn-link" href={place.officialUrl} target="_blank" rel="noreferrer">공식 링크 ↗</a>}
        {sources.map(url => url && <a key={url} className="kn-link" href={url} target="_blank" rel="noreferrer">첨부 SNS 링크 (미검증) ↗</a>)}
      </details>
      <a className="kn-link" href={place.tabelogUrl} target="_blank" rel="noreferrer">타베로그 원본 ↗</a>
    </article>
  )
}

// DB 행에 아직 분류 필드(현지인 추천·가격 등급 등)가 없으면 앱 JSON 의 같은 id 값으로 채운다. DB 값이 우선이다.
const bundled = new Map((fallbackRestaurants as GourmetRestaurant[]).map(place => [place.id, place]))
// 탭·전체 목록·음식 가이드가 같은 도시를 동시에 열어도 DB 조회는 한 번만 한다(실패하면 캐시에서 빠져 재시도된다).
const catalogCache = new Map<string, CacheEntry<GourmetRestaurant[]>>()
const fetchCatalog = (city: string) => sharedRequest(catalogCache, city, 5 * 60_000, async () => {
  const { data, error } = await getSupabase().from('kansai_gourmet_catalog').select('id,city,data').eq('city', city).order('id').limit(1000)
  if (error || !data?.length || data.some(row => !isGourmetRestaurant(row.data) || row.id !== row.data.id || row.city !== row.data.city)) throw new Error('catalog unavailable')
  return data.flatMap(row => isGourmetRestaurant(row.data) ? [{ ...bundled.get(row.id), ...row.data }] : [])
})

/** 첨부 맛집 카탈로그: DB 를 먼저 읽고, 실패하면 앱에 들어 있는 JSON 으로 대체한다. */
function useGourmetCatalog(city: string) {
  const [restaurants, setRestaurants] = useState<GourmetRestaurant[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setStatus('loading')
    void (async () => {
      try {
        const list = await fetchCatalog(city)
        if (active) { setRestaurants(list); setStatus('ready') }
      } catch {
        if (active) {
          setRestaurants(fallbackRestaurants.filter(isGourmetRestaurant))
          setStatus('fallback')
        }
      }
    })()
    return () => { active = false }
  }, [city, retry])
  return { restaurants, status, reload: () => setRetry(n => n + 1) }
}

const TAB_ORDER = ['local', 'korean', 'queue', 'award', 'budget', 'table', 'all']

/** 맛집 탭: 보내 준 패키지의 분류로 나눈 목록. korean 은 탐닉(한국인 유튜버) 카드, all 은 검색 가능한 전체 목록이다. */
export function GourmetTabs({ city, cityName, korean, onSearch }: { city: string; cityName: string; korean: ReactNode[]; onSearch: OpenGourmet }) {
  const { restaurants, status, reload } = useGourmetCatalog(city)
  const [cur, setCur] = useState('local')
  // '지도에서 보기': 지금 고른 기준의 맛집을 맛집 지도(GourmetMap)로 한꺼번에 띄운다(트리플식, 사용자 요청 2026-12-09).
  const [mapItems, setMapItems] = useState<GourmetRestaurant[] | null>(null)
  const base = useId()
  const lists = Object.fromEntries(Object.keys(GOURMET_TABS).map(id => [id, gourmetForTab(restaurants, city, id)]))
  const total = restaurants.filter(place => place.city === city).length
  const tabs = TAB_ORDER.map(id => id === 'korean'
    ? { id, label: '한국인 여행객', criteria: '한국인 맛집 유튜버 @space_tamnik 영상 자료 · 극찬 → 추천 → 보통 순', count: korean.length }
    : id === 'all'
      ? { id, label: '전체', criteria: '보내 준 맛집 자료 전체 · 영업 정보는 방문 전 확인', count: total }
      : { id, label: id === 'table' ? cityName + GOURMET_TABS[id].label : GOURMET_TABS[id].label, criteria: GOURMET_TABS[id].criteria, count: lists[id].length })
  const tab = tabs.find(t => t.id === cur) ?? tabs[0]
  const choose = (id: string) => setCur(id)
  const move = (dir: number) => {
    const next = tabs[(tabs.indexOf(tab) + dir + tabs.length) % tabs.length]
    choose(next.id)
    document.getElementById(base + next.id)?.focus()
  }
  const items = lists[tab.id] ?? []
  // '전체'는 도시의 모든 첨부 맛집, '한국인 여행객'은 다른 자료(탐닉)라 지도 버튼을 두지 않는다.
  const mappable = tab.id === 'korean' ? [] : tab.id === 'all' ? restaurants.filter(place => place.city === city) : items
  return (
    <section className="discover-section is-wide discover-curation" aria-label="맛집 선정 기준별 목록">
      <div className="discover-tabs" role="tablist" aria-label="맛집 선정 기준"
        onKeyDown={e => {
          const dir = { ArrowRight: 1, ArrowLeft: -1, Home: -tabs.indexOf(tab), End: tabs.length - 1 - tabs.indexOf(tab) }[e.key]
          if (dir === undefined) return
          e.preventDefault(); move(dir)
        }}>
        {tabs.map(t => (
          <button key={t.id} id={base + t.id} type="button" role="tab" aria-selected={t === tab} aria-controls={base + 'panel'}
            tabIndex={t === tab ? 0 : -1} onClick={() => choose(t.id)}>
            {t.label} <small>{status === 'loading' && t.id !== 'korean' ? '…' : t.count}</small>
          </button>
        ))}
      </div>
      <div id={base + 'panel'} role="tabpanel" aria-labelledby={base + tab.id}>
        <p className="discover-tab-criteria"><b className="discover-basis">첨부 자료</b> {tab.criteria}</p>
        {status !== 'loading' && mappable.length > 0 && (
          <Button variant="secondary" aria-haspopup="dialog" onClick={() => setMapItems(mappable)}>지도에서 보기</Button>
        )}
        {status === 'fallback' && tab.id !== 'all' && <p className="hint" role="status">저장된 목록으로 보는 중 · <button type="button" className="link" onClick={reload}>다시 시도</button></p>}
        {tab.id === 'all' ? <KansaiGourmetGuide city={city} onSearch={onSearch} />
          : tab.id === 'korean' ? <RailOrAll key="korean">{korean}</RailOrAll>
          : status === 'loading' ? <p role="status">맛집을 불러오는 중…</p>
          : items.length ? <RailOrAll key={tab.id}>{items.map(place => <GourmetCard key={place.id} place={place} onSearch={onSearch} />)}</RailOrAll>
          : <p className="discover-tab-note">이 기준에 해당하는 가게가 자료에 없어요.</p>}
      </div>
      {mapItems && <GourmetMap cityName={cityName} area={tab.label} restaurants={mapItems} onClose={() => setMapItems(null)}
        onOpen={place => { setMapItems(null); onSearch(place) }} />}
    </section>
  )
}

/**
 * 가로 레일 미리보기 + '전체보기 N': 누르면 같은 카드를 세로 격자로 펼치고 아래로 내리면 20곳씩 이어 붙인다.
 * (레일 옆으로 계속 늘어나는 '더 보기' 대신 — DiscoveryShelf 와 같은 방식)
 */
function RailOrAll({ children }: { children: ReactNode[] }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(20)
  const body = useId()
  return (
    <>
      <div id={body} className={'discover-items discover-' + (open ? 'grid' : 'rail')}>{children.slice(0, limit)}</div>
      {open && limit < children.length && <MoreButton className="discover-more" onMore={() => setLimit(n => n + 20)}>더 보기 ({limit}/{children.length})</MoreButton>}
      {children.length > 3 && <button type="button" className="discover-more" aria-expanded={open} aria-controls={body}
        onClick={() => { setOpen(o => !o); setLimit(20) }}>{open ? '접기' : `전체보기 ${children.length}`}</button>}
    </>
  )
}

/** 검색·음식 종류 필터가 있는 전체 첨부 맛집 목록 */
export function KansaiGourmetGuide({ city, initialCategory = '', onSearch }: {
  city: string; initialCategory?: string; onSearch: OpenGourmet
}) {
  const [category, setCategory] = useState(initialCategory)
  const [query, setQuery] = useState('')
  const { restaurants, status, reload } = useGourmetCatalog(city)
  const categories = [...new Set(restaurants.filter(place => place.city === city).map(place => place.category))].sort()
  const list = filterGourmet(restaurants, city, category, query)
  return (
    <>
      <p>영업 여부와 가격은 방문 전 원본에서 확인해 주세요.</p>
      {status === 'loading' && <p role="status">맛집을 불러오는 중…</p>}
      {status === 'fallback' && <p className="hint" role="status">저장된 목록으로 보는 중 · <button type="button" className="link" onClick={reload}>다시 시도</button></p>}
      {status !== 'loading' && <>
      <SearchInput label="맛집 검색" placeholder="이름, 지역, 음식 검색" value={query} onChange={event => setQuery(event.target.value)} onClear={() => setQuery('')} />
      <div className="jt-chips discover-tabs" role="group" aria-label="음식 종류">
        {['', ...categories].map(item => <FilterChip key={item} active={category === item} onClick={() => setCategory(item)}>{item || '전체'}</FilterChip>)}
      </div>
      <p role="status">{list.length}곳</p>
      {list.length ? <RailOrAll key={category + '|' + query}>{list.map(place => <GourmetCard key={place.id} place={place} onSearch={onSearch} />)}</RailOrAll> : <p>일치하는 가게가 없어요.</p>}
      </>}
    </>
  )
}

const GOURMET_CITIES = [{ id: 'osaka', name: '오사카' }, { id: 'kyoto', name: '교토' }, { id: 'nara', name: '나라' }]
const LIST_SORTS = [
  { id: 'score', label: '평점순', sort: (a: GourmetRestaurant, b: GourmetRestaurant) => b.tabelogScore - a.tabelogScore },
  { id: 'reviews', label: '리뷰 많은순', sort: (a: GourmetRestaurant, b: GourmetRestaurant) => (b.tabelogReviews ?? 0) - (a.tabelogReviews ?? 0) },
]
const PAGE = 20
// 타베로그 원문에서 온 메뉴 이름에 남은 HTML 엔티티(&lt; &gt; &#39;)를 글자로 되돌린다.
const unescape = (text: string) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

const hasGourmetCity = (city: string) => GOURMET_CITIES.some(c => c.id === city)

/** 맛집 홈 목록: 트리플 목록처럼 도시 → 지역 → 정렬 필터 아래 한 줄에 한 곳씩. Google 호출은 행을 눌렀을 때만. */
export function GourmetList({ city: initialCity, onSearch }: { city: string; onSearch: OpenGourmet }) {
  const [city, setCity] = useState(hasGourmetCity(initialCity) ? initialCity : 'osaka')
  const [area, setArea] = useState('')
  const [sort, setSort] = useState(LIST_SORTS[0].id)
  const [limit, setLimit] = useState(PAGE)
  const [mapItems, setMapItems] = useState<GourmetRestaurant[] | null>(null)
  const { restaurants, status, reload } = useGourmetCatalog(city)
  const inCity = restaurants.filter(place => place.city === city)
  // 지역 칩은 그 도시에서 가게가 많은 순 상위 8곳만 보여 준다.
  const counts = new Map<string, number>()
  for (const place of inCity) counts.set(place.area, (counts.get(place.area) ?? 0) + 1)
  const areas = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name]) => name)
  const list = inCity.filter(place => !area || place.area === area).sort(LIST_SORTS.find(o => o.id === sort)!.sort)
  const cityName = GOURMET_CITIES.find(c => c.id === city)!.name
  const pickCity = (id: string) => { setCity(id); setArea(''); setLimit(PAGE) }
  return (
    <section className="th-section" aria-label={`${cityName} 맛집 목록`}>
      <SectionTitle className="th-head" title={`${cityName} 맛집`} note={status === 'loading' ? undefined : `${list.length}곳 · 타베로그 기준`}
        action={status !== 'loading' && list.length > 0 && (
          <Button variant="secondary" aria-haspopup="dialog" onClick={() => setMapItems(list)}>지도에서 보기</Button>
        )} />
      <div className="th-filters" role="group" aria-label="도시">
        {GOURMET_CITIES.map(c => <FilterChip key={c.id} active={city === c.id} onClick={() => pickCity(c.id)}>{c.name}</FilterChip>)}
      </div>
      {areas.length > 1 && <div className="th-filters" role="group" aria-label="지역">
        {['', ...areas].map(name => <FilterChip key={name} active={area === name} onClick={() => { setArea(name); setLimit(PAGE) }}>{name || '전체'}</FilterChip>)}
      </div>}
      <div className="th-filters" role="group" aria-label="정렬">
        {LIST_SORTS.map(o => <FilterChip key={o.id} active={sort === o.id} onClick={() => { setSort(o.id); setLimit(PAGE) }}>{o.label}</FilterChip>)}
      </div>
      {status === 'loading' && <p className="empty" role="status">맛집을 불러오는 중…</p>}
      {status === 'fallback' && <p className="hint" role="status">저장된 목록으로 보는 중 · <button type="button" className="link" onClick={reload}>다시 시도</button></p>}
      {status !== 'loading' && !list.length && <p className="empty">이 지역에 등록된 맛집이 없어요.</p>}
      {status !== 'loading' && list.length > 0 && <ul className="th-rows">
        {list.slice(0, limit).map(place => <GourmetRow key={place.id} place={place} onOpen={() => onSearch(place)} />)}
      </ul>}
      {limit < list.length && <MoreButton className="btn th-more" onMore={() => setLimit(n => n + PAGE)}>더 보기 ({limit}/{list.length})</MoreButton>}
      {mapItems && <GourmetMap cityName={cityName} area={area} restaurants={mapItems} onClose={() => setMapItems(null)}
        onOpen={place => { setMapItems(null); onSearch(place) }} />}
    </section>
  )
}

function GourmetMap({ cityName, area, restaurants, onClose, onOpen }: {
  cityName: string; area: string; restaurants: GourmetRestaurant[]; onClose: () => void; onOpen: OpenGourmet
}) {
  const [results, setResults] = useState<RPin[] | 'loading' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [selectedId, setSelectedId] = useState('')
  const [focus, setFocus] = useState<{ points: RPin[]; key: number } | null>(null)
  useEffect(() => {
    let active = true
    void loadKansaiPhotos().then(photos => {
      if (!active) return
      // 목록과 같은 패키지 ID로 기존 좌표를 연결한다. 매장마다 장소 검색을 다시 하지 않는다.
      const byPath = new Map(photos.map(photo => [photo.u, photo]))
      setResults(restaurants.flatMap(place => {
        const path = gourmetPhotoPath(place.id)
        const coord = path ? byPath.get(path) : undefined
        const pin = { id: place.id, lat: coord?.lat, lng: coord?.lng, name: place.nameKr, cat: 'restaurant' as const }
        return isValidPlaceCoord(pin) ? [pin] : []
      }))
    }).catch(() => { if (active) setResults('error') })
    return () => { active = false }
  }, [restaurants, attempt])

  const title = `${cityName} 맛집 지도`
  const selected = restaurants.find(place => place.id === selectedId)
  return (
    <Modal label={title} className="th-place-page gourmet-map-page" onClose={onClose}>
      <Header title={title} onBack={onClose} backLabel="목록으로 돌아가기" />
      {results === 'loading' ? <p className="empty" role="status">맛집 위치를 불러오는 중…</p>
        : results === 'error' ? <ErrorState title="맛집 위치를 불러오지 못했어요." onRetry={() => { setResults('loading'); setAttempt(n => n + 1) }} />
        : !results.length ? <EmptyState title="지도에 표시할 맛집 위치가 없어요." />
        : <>
          <p className="hint" role="status">
            {area ? `${area} · ` : ''}{results.length}곳
            {results.length < restaurants.length && ` · 위치 정보 없음 ${restaurants.length - results.length}곳`}
          </p>
          <label className="field">
            <span>지도에서 찾을 맛집</span>
            <select value={selectedId} onChange={event => {
              const pin = results.find(result => result.id === event.target.value)
              if (!pin) return
              setSelectedId(pin.id)
              setFocus(previous => ({ points: [pin], key: (previous?.key ?? 0) + 1 }))
            }}>
              <option value="" disabled>맛집 선택</option>
              {results.map(pin => <option key={pin.id} value={pin.id}>{pin.name}</option>)}
            </select>
          </label>
          <div className="gourmet-map-frame">
            <GoogleMap pins={[]} results={results} selectedId={null} selectedResultId={selectedId || null}
              fitKey={title} focus={focus ?? { points: results, key: 0 }} me={null}
              onPin={() => {}} onResult={setSelectedId} onView={() => {}} />
          </div>
          {selected && <PlaceList label="선택한 맛집">
            <PlaceCard title={selected.nameKr}
              meta={`${selected.category} · ${selected.area} · 타베로그 ${selected.tabelogScore.toFixed(2)}점`}
              note={<span className="ui-place-card-meta">상세 보기</span>}
              onOpen={() => onOpen(selected)} />
          </PlaceList>}
        </>}
    </Modal>
  )
}

function GourmetRow({ place, onOpen }: { place: GourmetRestaurant; onOpen: () => void }) {
  const [photo, photoFailed] = useGourmetPhoto(place)
  const menu = place.signatureMenus?.[0]
  const price = place.priceDinner || place.priceLunch
  // 트리플식 한 줄 설명: 추천 글에서 점수·가격을 뺀 설명 문장(없으면 장점 조각) → 그래도 없으면 대표 메뉴로 만든 문장
  const menuName = menu ? unescape(menu.nameKr ?? menu.name ?? '') : ''
  const textLine = placeOneLiner(place.why, place.prosCons)
  const line = textLine ?? menuOneLiner(menuName, place.subCategory || place.category)
  return (
    <li className="th-row-item" data-gourmet-row={place.id}>
      <button type="button" className="th-row-main" onClick={onOpen}>
        <span className="th-row-body">
          <b className="th-row-name">{place.nameKr}</b>
          <small className="pd-native" lang="ja">{place.nameJp}</small>
          {line && <span className="th-row-desc">{line}</span>}
          {menu && textLine && <span className="th-row-desc">대표 메뉴 {menuName}{menu.priceJpy != null && ` ¥${menu.priceJpy.toLocaleString('ko-KR')}`}</span>}
          <small className="th-row-meta">{place.category} · {place.area}</small>
          <small className="th-row-rating"><span aria-hidden="true">★</span> {place.tabelogScore.toFixed(2)} <span>({(place.tabelogReviews ?? 0).toLocaleString('ko-KR')}) · 타베로그</span></small>
          {(price || place.awards?.length) && <span className="th-chips">
            {price && <em>{price}</em>}
            {!!place.awards?.length && <em className="src">선정 {place.awards.length}회</em>}
          </span>}
        </span>
        <span className="th-thumb">
          {photo
            ? <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={photoFailed} />
            : <Icon d={iconOf({ cat: 'restaurant' })} size={26} />}
        </span>
      </button>
    </li>
  )
}
