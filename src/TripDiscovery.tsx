/**
 * @file TripDiscovery.tsx — 여행을 선택한 뒤 만나는 도시별 콘텐츠 홈(트리플 도시 홈의 정보 구조 참고).
 *
 * 구조: 질문형 도시 머리 → 주제 바로가기 → 챕터 5개
 *   ① 지금 뜨는(신상·요즘 뜨는·SNS 영상) ② 믿고 가는 맛집(현지인·한국인·줄 서는·타베로그·가성비 탭 + 꼭 먹어볼 음식)
 *   ③ 카페·디저트 ④ 걷고 보고 사기(숨은 명소·쇼핑·계절) ⑤ 내 일정에 맞춰(주변·코스·지역)
 * 원칙: 순위 번호는 계산한 순서(트렌드 점수·거리)에만 붙인다. 근거가 있는 섹션은 '근거 확인', 편집 선정은 '일반 추천'.
 *       사진이 없으면 이미지 영역을 렌더하지 않는다. 첫 챕터 뒤는 화면에 가까워질 때 렌더한다(섹션 지연 로딩).
 * Java 대응: 화면 조립 클래스. 데이터(curation·discoveryEvidence)는 설정 객체, 정렬(trend)은 static 유틸.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { I, Icon, iconOf } from './Cover'
import type { City } from './cities'

import { editorialOf, editorialSpots, spotsOf, type Dish, type EditorialMode, type EditorialSection, type NearbyPick, type Spot } from './curation'
import { DISCOVERY_EVIDENCE } from './discoveryEvidence'
import { DISCOVERY_PHOTOS } from './discoveryPhotos'
import { SpotDeduper, type DedupSpot } from './discoveryDedup'
import { copyText } from './copy'
import { useCityPhoto } from './photos'
import { useKoName } from './placeName'
import { hoursSummaryOf, menuPriceOf, practicalForPlace, reservationBadgeOf } from './placePractical'
import { daysSince, openingLabel, rankDiscovery } from './trend'
import { loadAwardPage, loadDiscoveryPage, toSpot, type DiscoveryFeedData, type DiscoveryPage } from './lib/discovery'
import type { AwardFacet, DiscoveryCategory, DiscoveryItem } from './discoveryBuild'
import { AWARD_FILTERS, awardReason, awardSourceUrl, awardsOfSources, type AwardFilter } from './awards'
import { EmptyState, FilterChip, SearchInput } from './ui'

type Rating = (s: Spot) => { value: number; count: number; checkedAt?: string } | undefined
export type PlaceActions = {
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  /** SNS 카드에서 상세를 거치지 않고 현재 일차에 바로 추가할 때. 없으면 onOpen 을 쓴다. */
  onAdd?: (spot: Spot) => void
}

type HeaderProps = {
  city?: City; cities: City[]; tripName: string; query: string
  onCity: (id: string) => void; onQuery: (text: string) => void; onBack: () => void
}

/** 긴 여행 홈에서 바로 찾아갈 6개 섹션. 라우트 해시가 아니라 같은 화면 안에서 이동한다. */
export const DISCOVER_ANCHORS = [
  { id: 'discover-trend', label: '발견' },
  { id: 'discover-eat', label: '맛집' },
  { id: 'discover-cafe', label: '카페' },
  { id: 'discover-walk', label: '관광' },
  { id: 'discover-shopping', label: '쇼핑' },
  { id: 'discover-nearby', label: '내 일정 주변' },
] as const

/**
 * 발견 섹션 바로가기. SPA 해시 라우터를 쓰므로 #href 로 이동하지 않고
 * 현재 화면에서 scrollIntoView 만 호출한다. 클릭 전에 부모가 지연 챕터를 펼친다.
 */
export function DiscoverJumpNav({ onJump }: { onJump: (id: string) => void }) {
  const [active, setActive] = useState<string>(DISCOVER_ANCHORS[0].id)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      let current: string = DISCOVER_ANCHORS[0].id
      for (const anchor of DISCOVER_ANCHORS) {
        const section = document.getElementById(anchor.id)
        if (section && section.getBoundingClientRect().top <= 200) current = anchor.id
      }
      setActive(current)
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update) }
    addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])

  return (
    <nav className="discover-jump" aria-label="발견 섹션 바로가기">
      <div className="discover-jump-track">
        {DISCOVER_ANCHORS.map(anchor => (
          <a key={anchor.id} href={'#' + anchor.id} aria-current={active === anchor.id ? 'location' : undefined}
            onClick={event => { event.preventDefault(); setActive(anchor.id); onJump(anchor.id) }}>
            {anchor.label}
          </a>
        ))}
      </div>
    </nav>
  )
}

export function DiscoveryHeader({ city, cities, tripName, query, onCity, onQuery, onBack }: HeaderProps) {
  return (
    <header className="discover-mast">
      <button type="button" className="discover-back" aria-label="내 여행 목록으로" onClick={onBack}><Icon d={I.back} size={20} /></button>
      <div className="discover-trip">
        <span>{tripName}</span>
        {cities.length > 1
          ? <select aria-label="여행 도시 변경" value={city?.id ?? ''} onChange={e => onCity(e.target.value)}>
              {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          : <strong>{city?.name ?? '여행 홈'}</strong>}
      </div>
      {city && <SearchInput wrapperClassName="discover-search" label="장소, 음식, 지역 검색" value={query} onChange={e => onQuery(e.target.value)} placeholder="장소, 음식, 지역 검색" onClear={() => onQuery('')} />}
    </header>
  )
}

// 트리플 도시 홈의 '큰 질문형 제목' 자리. 문구는 PINLOG 가 직접 썼다.
const CITY_HEADLINES: Readonly<Record<string, { title: string; description: string }>> = {
  osaka: { title: '오사카에서\n뭘 먹고 어디 갈까요?', description: '도톤보리 철판부터 우메다의 새 가게까지, 확인한 근거와 함께 골랐어요.' },
  kyoto: { title: '교토의 골목,\n어디부터 걸어볼까요?', description: '기온의 찻집과 시장의 점심, 아라시야마의 작은 사찰까지.' },
  nara: { title: '사슴 공원 너머,\n나라에서 하루 보내기', description: '감잎 초밥과 솥밥, 옛 상점과 정원이 남은 나라마치까지.' },
}

/** 배포한 Commons 사진(저작자 표기 포함). 없거나 실패하면 아무것도 렌더하지 않는다. */
/** plain: 버튼 안에 넣을 때 출처를 링크 없는 글자로 둔다(버튼 안 링크는 HTML 규칙 위반). */
export function DiscoveryPhoto({ id, eager = false, className, plain, fallback }: { id: string; eager?: boolean; className?: string; plain?: boolean; fallback?: ReactNode }) {
  const photo = DISCOVERY_PHOTOS[id]
  const [failed, setFailed] = useState('')
  if (!photo) return null
  if (failed === photo.src) return fallback ?? null
  return (
    <figure className={className ? 'discover-photo ' + className : 'discover-photo'}>
      <img src={photo.src} alt={photo.alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined}
        decoding="async" onError={() => setFailed(photo.src)} />
      <figcaption>{plain ? <>{photo.credit} · {photo.license}</> : <><a href={photo.page} target="_blank" rel="noreferrer">{photo.credit}</a> · <a href={photo.licenseUrl} target="_blank" rel="noreferrer">{photo.license}</a></>} · {photo.alterations}</figcaption>
    </figure>
  )
}

/**
 * 장소 사진: 배포 사진 → 위키백과 문서 대표 이미지(화면에 들어올 때만 요청) 순서. 둘 다 없으면 렌더하지 않는다.
 * 위키 이미지는 Google 사진이 아니므로 Places 한도·저장 규칙과 무관하다.
 */
export function SpotPhoto({ spot, className, plain, fallback }: { spot: Pick<Spot, 'key' | 'ko' | 'wiki'> & { kind?: Spot['kind'] }; className?: string; plain?: boolean; fallback?: ReactNode }) {
  const icon = iconOf(spot.kind === 'food' ? { cat: 'restaurant' } : spot.kind === 'cafe' || spot.kind === 'dessert' ? { cat: 'cafe' } : spot.kind ? { cat: spot.kind } : {})
  if (DISCOVERY_PHOTOS[spot.key]) return <DiscoveryPhoto id={spot.key} className={className} plain={plain} fallback={fallback} />
  return spot.wiki ? <LazyWikiPhoto title={spot.wiki} alt={spot.ko} icon={icon} className={className} plain={plain} /> : null
}
function LazyWikiPhoto({ title, alt, icon, className, plain }: { title: string; alt: string; icon: string; className?: string; plain?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (typeof IntersectionObserver === 'undefined') { setSeen(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '300px' })
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  // 감지용 슬롯은 1px 높이가 있어야 한다(display:none 이면 IntersectionObserver 가 감지하지 못한다).
  // 사진을 기다리는 동안에는 빈 회색 박스 대신 카테고리 아이콘 타일을 보여 준다.
  if (!seen) return <span ref={ref} className={'discover-photo-slot is-placeholder ' + (className ?? '')} aria-hidden="true"><Icon d={icon} size={22} /></span>
  return <WikiImage title={title} alt={alt} icon={icon} className={className} plain={plain} />
}
function WikiImage({ title, alt, icon, className, plain }: { title: string; alt: string; icon: string; className?: string; plain?: boolean }) {
  // 좌표를 넘기지 않아 주변 사진으로 대체하지 않는다(문서 대표 이미지가 없으면 아이콘 타일로 대체)
  const photo = useCityPhoto(title, NaN, NaN)
  const [broken, setBroken] = useState(false)
  if (!photo || broken) return <span className={'discover-photo-slot is-placeholder ' + (className ?? '')} aria-hidden="true"><Icon d={icon} size={22} /></span>
  return (
    <figure className={className ? 'discover-photo ' + className : 'discover-photo'}>
      <img src={photo.url} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} />
      <figcaption>{plain ? photo.credit || '위키미디어 공용' : <a href={photo.page} target="_blank" rel="noreferrer">{photo.credit || '위키미디어 공용'}</a>}{photo.license && ' · ' + photo.license}</figcaption>
    </figure>
  )
}

export function DiscoveryCover({ city, date, dday }: { city: City; date: string; dday: string }) {
  const copy = CITY_HEADLINES[city.id]
  return (
    <section className="discover-cover">
      <div className="discover-cover-copy">
        <p className="discover-label">{city.name} 여행 <span aria-hidden="true">·</span> {date}{dday && <b> {dday}</b>}</p>
        <h1>{copy?.title ?? city.name}</h1>
        <p>{copy?.description ?? city.blurb}</p>
      </div>
      <DiscoveryPhoto id={city.id} eager className="discover-cover-photo" />
    </section>
  )
}

// 섹션마다 화면에 그대로 보여주는 선정 기준. 근거 종류를 말할 뿐, 인기 순위를 뜻하지 않는다.
const CRITERIA: Record<EditorialMode, string> = {
  opening: '오픈 180일 이내 · 오픈 날짜 출처 확인',
  social: '원본 공개 방문 영상이 있는 곳',
  recent: '최근 120일 독립 출처 2곳 이상 · 트렌드 점수순',
  local: '현지 매체·관광 가이드가 소개한 곳',
  korean: '한국어 여행 매체가 소개한 곳 · 방문객 비율은 확인하지 않았어요',
  queue: '관광 가이드·매장이 대기를 안내한 곳',
  award: '미쉐린·타베로그 공개 선정 명단(연도·등급) · 점수는 원문에서 확인',
  budget: '매장이 공개한 메뉴 가격을 확인한 곳',
  season: '계절 근거가 있는 곳 · 지금 계절 먼저',
  editorial: '편집 추천 · 인기 순위가 아니에요',
}
const basisOf = (mode: EditorialMode) => (mode === 'editorial' ? '일반 추천' : '근거 확인')

type Layout = 'magazine' | 'ranking' | 'social' | 'grid' | 'rail'
const PAGE = 10

/** 섹션 머리 + 미리보기 + 전체보기(10개씩 더 보기). 항목이 없으면 렌더하지 않는다. */
export function DiscoveryShelf({ id, title, criteria, basis, layout, preview = 3, wide, children }: {
  id?: string; title: string; criteria?: string; basis?: string; layout: Layout; preview?: number; wide?: boolean; children: ReactNode[]
}) {
  const [shown, setShown] = useState(preview)
  const body = useId()
  if (!children.length) return null
  const open = shown > preview
  return (
    <section id={id} className={'discover-section' + (wide ? ' is-wide' : '')} aria-labelledby={body + '-t'}>
      <header className="discover-section-head">
        <div>
          <h3 id={body + '-t'}>{title}</h3>
          {(criteria || basis) && <p>{basis && <b className="discover-basis">{basis}</b>}{criteria}</p>}
        </div>
        {children.length > preview && <button type="button" aria-expanded={open} aria-controls={body}
          onClick={() => setShown(open ? preview : preview + PAGE)}>
          {open ? '접기' : `전체보기 ${children.length} →`}
        </button>}
      </header>
      <div id={body} className={'discover-items discover-' + (open && layout === 'rail' ? 'grid' : layout)}>
        {children.slice(0, shown)}
      </div>
      {open && children.length > shown && <button type="button" className="discover-more" onClick={() => setShown(n => n + PAGE)}>더 보기 ({shown}/{children.length})</button>}
    </section>
  )
}

type CardProps = PlaceActions & {
  spot: Spot
  reason?: string
  rank?: number
  variant: Layout
  lead?: boolean
  rating?: { value: number; count: number; checkedAt?: string }
  openNow?: boolean
}
/**
 * 추천 카드 하나 (TRIPLE + 실용정보 3줄 압축형).
 * 1줄: 한국어 상호 + 일본어 원문 + 복사 / 2줄: 권역·카테고리·확인된 평점 / 3줄: 대표 메뉴 가격·영업/휴무·예약 배지.
 */
export function DiscoveryCard({ spot, reason, rank, variant, lead, rating, openNow, saved, onOpen, onSave, onAdd }: CardProps) {
  const [copied, setCopied] = useState(false)
  const evidence = spot.evidence ?? DISCOVERY_EVIDENCE[spot.key]
  const practical = practicalForPlace({ id: spot.key, sourceUrl: spot.source.url })
    ?? practicalForPlace({ id: 'pinlog-' + spot.key, sourceUrl: spot.source.url })
  const resBadge = reservationBadgeOf(practical?.reservation)
  const menuPrice = menuPriceOf(practical, evidence?.price)
  const hours = hoursSummaryOf(practical, openNow)
  const video = variant === 'social' ? evidence?.sources.find(s => s.kind === 'social') : undefined
  const isSaved = saved(spot)
  const koName = useKoName(spot.ko, { persist: true })
  const name = koName || spot.ko
  const iconCat = spot.kind === 'food' ? 'restaurant' : spot.kind === 'cafe' || spot.kind === 'dessert' ? 'cafe' : spot.kind
  // 사진이 아예 없으면(배포 사진·위키 문서 모두 없음) 카테고리 아이콘 타일을 그린다.
  const hasPhoto = Boolean(DISCOVERY_PHOTOS[spot.key] || spot.wiki)
  const placeholder = <div className={'discover-card-photo is-placeholder is-' + variant} aria-hidden="true"><Icon d={iconOf({ cat: iconCat })} size={22} /></div>
  const photo = hasPhoto ? <SpotPhoto spot={spot} className={'discover-card-photo is-' + variant} fallback={placeholder} /> : null
  return (
    <article className={'discover-card is-' + variant + (lead ? ' is-lead' : '')} data-spot={spot.key}>
      {rank !== undefined && <span className="discover-rank-number" aria-hidden="true">{rank}</span>}
      {photo ?? placeholder}
      <div className="discover-card-body">
        <div className="discover-card-title-row">
          <h4><button type="button" onClick={() => onOpen(spot)}>{rank !== undefined && <span className="discover-sr">{rank}번째 </span>}{name}</button></h4>
          {spot.ja && spot.ja !== name && (
            <div className="discover-card-native-row">
              <span className="discover-card-ja" lang="ja">{spot.ja}</span>
              <button type="button" className="link th-copy-name" aria-label={`일본어 이름 복사: ${spot.ja}`}
                onClick={() => { void copyText(spot.ja).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500) } }) }}>
                {copied ? '복사됨' : '복사'}
              </button>
            </div>
          )}
        </div>
        <p className="discover-card-meta">
          {[spot.area, spot.tag].filter(Boolean).join(' · ')}
          {rating && (
            <span className="discover-card-rating"> · ★ {rating.value.toFixed(1)} ({rating.count.toLocaleString('ko-KR')}) · Google{rating.checkedAt ? ' ' + rating.checkedAt.replace(/-/g, '.') : ''}</span>
          )}
        </p>
        {(menuPrice || hours.status || hours.detail || resBadge) ? (
          <p className="discover-card-practical">
            {menuPrice && <span>{menuPrice}</span>}
            {hours.status && <em className={'discover-badge-open' + (openNow ? ' is-open' : ' is-closed')}>{hours.status}</em>}
            {hours.detail && <span>{hours.detail}</span>}
            {resBadge && <em className="discover-badge-res">{resBadge}</em>}
          </p>
        ) : null}
        <div className="discover-actions">
          <button type="button" className={'act-heart' + (isSaved ? ' on' : '')} aria-label={name + (isSaved ? ' 저장됨 · 저장 해제' : ' 저장')} aria-pressed={isSaved} onClick={() => onSave(spot)}>
            <Icon d={I.heart} size={15} /><span>{isSaved ? '저장됨' : '저장'}</span>
          </button>
          <button type="button" aria-label={name + ' 일정 추가'} onClick={() => (onAdd ?? onOpen)(spot)}>+ 일정 추가</button>
        </div>
        {(reason || video || spot.broadcast || spot.source || evidence?.tabelog) && (
          <details className="discover-card-sources">
            <summary>정보 출처</summary>
            {reason && <p>{reason}</p>}
            <ul>
              <li><a href={spot.source.url} target="_blank" rel="noreferrer">{spot.source.label}</a>{evidence?.checkedAt && ' · ' + evidence.checkedAt + ' 확인'}</li>
              {video && <li><a href={video.url} target="_blank" rel="noreferrer">원본 영상 · {video.publisher}{video.publishedAt && ' · ' + video.publishedAt}</a></li>}
              {!video && spot.broadcast && <li><a href={spot.broadcast.sourceUrl} target="_blank" rel="noreferrer">방송 원본 · {spot.broadcast.program}</a></li>}
              {evidence?.tabelog && <li><a href={evidence.tabelog} target="_blank" rel="noreferrer">타베로그에서 보기</a></li>}
            </ul>
          </details>
        )}
      </div>
    </article>
  )
}

/** 방송·유튜브 출연 상세: 원본 링크, 회차, 실제 방문/시식, 가격·좌표 정확도, 광고 표기 여부. */
function BroadcastEvidence({ broadcast: b }: { broadcast: NonNullable<Spot['broadcast']> }) {
  const coord = b.coordPrecision === 'block' ? '시장·건물 블록 좌표' : b.coordPrecision === 'secondary' ? '2차 자료 좌표' : '지번 좌표'
  const ad = b.adDisclosure === 'ad' ? '광고·협찬 표기 있음' : b.adDisclosure === 'none' ? '광고·협찬 없음' : '광고·협찬 표기 미확인'
  return (
    <div className="discover-broadcast">
      <p><b>방송·영상</b> {b.program} · {b.episode} · {b.airedAt}</p>
      <p>{b.visit === 'meal' ? '출연자가 직접 먹은 장면 확인' : '방문 장면 확인 · 시식 장면은 방송 페이지에 미확인'} · {ad}</p>
      <p>{b.address} · {coord}</p>
      <p>{b.status}</p>
      {b.priceNote && <p>가격: {b.priceNote}</p>}
      <a href={b.sourceUrl} target="_blank" rel="noreferrer">방송 원본 보기 ↗</a>
      {b.timestamp && <span> · 영상 {b.timestamp}</span>}
    </div>
  )
}

/** 상세 모달 위쪽: 소개·선정 근거·출처 확인일·외부 링크(Google Maps, 확인된 타베로그 매장). */
export function SpotEvidence({ spot, today, showPhoto }: { spot: Spot; today: string; showPhoto: boolean }) {
  const evidence = spot.evidence ?? DISCOVERY_EVIDENCE[spot.key]
  const koName = useKoName(spot.ko, { persist: true })
  const name = koName || spot.ko
  const when = openingLabel(spot.openedAt, today)
  const sources = evidence?.sources.filter(s => s.url !== spot.source.url && s.url !== spot.social?.url) ?? []
  const query = encodeURIComponent(spot.ja + ' ' + (spot.city === 'kyoto' ? '京都' : spot.city === 'nara' ? '奈良' : '大阪'))
  return (
    <div className="th-pick-intro discover-evidence">
      <small>{spot.tag} · {spot.area}{when && ' · ' + when}{evidence?.price && ' · ' + evidence.price}</small>
      <h2>{name}</h2>
      <p lang="ja">{spot.ja}</p>
      {showPhoto && <SpotPhoto spot={spot} className="discover-detail-photo" />}
      <p>{spot.intro}</p>
      {evidence?.reason && <p className="discover-reason">{evidence.reason}</p>}
      {spot.broadcast && <BroadcastEvidence broadcast={spot.broadcast} />}
      <details>
        <summary>추천 출처{evidence?.checkedAt ? ' · ' + evidence.checkedAt + ' 확인' : ''}</summary>
        <ul>
          <li><a href={spot.source.url} target="_blank" rel="noreferrer">{spot.source.label}</a></li>
          {sources.map(s => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.label}</a>{s.publishedAt && ' · ' + s.publishedAt}</li>)}
          {spot.social && <li><a href={spot.social.url} target="_blank" rel="noreferrer">{spot.social.label}</a></li>}
        </ul>
      </details>
      <div className="discover-source-links">
        <a href={'https://www.google.com/maps/search/?api=1&query=' + query} target="_blank" rel="noreferrer">Google Maps ↗</a>
        {evidence?.tabelog && <a href={evidence.tabelog} target="_blank" rel="noreferrer">타베로그 ↗</a>}
      </div>
    </div>
  )
}

/** 화면에 가까워질 때만 자식을 렌더한다. 그전에는 높이만 잡은 빈 자리를 둔다. */
function Lazy({ id, force, children, minHeight = 520 }: { id: string; force: boolean; children: ReactNode; minHeight?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [seen, setOn] = useState(false)
  const on = seen || force
  useEffect(() => {
    const el = ref.current
    if (on || !el) return
    if (typeof IntersectionObserver === 'undefined') { setOn(true); return }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect() } }, { rootMargin: '900px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [on])
  // 바로가기가 지연 중인 챕터도 찾을 수 있게 자리 표시에도 같은 id 를 둔다
  return on ? <>{children}</> : <div ref={ref} id={id} className="discover-lazy" style={{ minHeight }} aria-hidden="true" />
}

function Chapter({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="discover-chapter" aria-labelledby={id + '-t'}>
      <p className="discover-kicker">{kicker}</p>
      <h2 id={id + '-t'} className="discover-chapter-title">{title}</h2>
      <div className="discover-chapter-body">{children}</div>
    </section>
  )
}

type TabEntry = { key: string; spot?: Spot; node: ReactNode; item?: DiscoveryItem; awards?: DiscoveryItem['awards'] }
type Tab = { id: string; label: string; criteria: string; basis: string; total: number; entries: TabEntry[]; previewKeys?: string[] }
/**
 * 맛집 큐레이션 탭: 근거 종류가 다른 목록을 한 블록에 모은다.
 * 미리보기는 다른 탭·상위 섹션과 겹치지 않게 고르고, 전체보기는 카테고리의 모든 검증 후보를 10개씩 보여준다.
 */
function CurationTabs({ tabs, previews, attribution, cityId, feed, actions, rating, openNow, onPage, restaurantGuide }: {
  tabs: Tab[]; previews: Map<string, TabEntry[]>; attribution?: string; cityId?: string; feed?: DiscoveryFeedData; actions: PlaceActions
  rating?: Rating; openNow?: (spot: Spot) => boolean | undefined; onPage?: (page: DiscoveryPage) => void
  restaurantGuide?: (tab: string) => ReactNode
}) {
  const live: Tab[] = [
    ...(restaurantGuide ? [{ id: 'gourmet', label: '추가 맛집', criteria: '제공받은 맛집 자료 · 영업 정보는 방문 전 확인', basis: '제공 자료', total: 0, entries: [{ key: 'gourmet', node: restaurantGuide('gourmet') }] }] : []),
    // 첨부 맛집이 있으면 검증 후보가 적거나 없는 탭도 첨부 자료 캐러셀로 채워 보여 준다.
    ...tabs.filter(t => t.entries.length || restaurantGuide),
  ]
  const [cur, setCur] = useState(live[0]?.id ?? '')
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(PAGE)
  const [extra, setExtra] = useState<Record<string, DiscoveryItem[]>>({})
  const [loading, setLoading] = useState('')
  const [awardFilter, setAwardFilter] = useState<AwardFilter>('all')
  const [awardPrice, setAwardPrice] = useState('')
  const [awardTag, setAwardTag] = useState('')
  const [awardArea, setAwardArea] = useState('')
  const [awardPage, setAwardPage] = useState<DiscoveryPage | null>(null)
  const [awardLoading, setAwardLoading] = useState(false)
  const [awardError, setAwardError] = useState('')
  const base = useId()
  const tabId = live.find(t => t.id === cur)?.id ?? live[0]?.id ?? ''
  const isAward = tabId === 'award'
  const activeAward = isAward && (awardFilter !== 'all' || Boolean(awardPrice) || Boolean(awardTag) || Boolean(awardArea))
  const awardFacets = feed?.awardFacets ?? awardPage?.awardFacets ?? undefined

  useEffect(() => {
    if (!isAward || !cityId) return
    if (!activeAward) {
      setAwardPage(null)
      setAwardError('')
      setAwardLoading(false)
      return
    }
    let cancelled = false
    setAwardLoading(true)
    setAwardError('')
    setAwardPage(null)
    void loadAwardPage(cityId, awardFilter, {
      ...(awardPrice ? { price: awardPrice } : {}),
      ...(awardTag ? { tag: awardTag } : {}),
      ...(awardArea ? { area: awardArea } : {}),
      limit: PAGE * 2,
    }).then(page => {
      if (cancelled) return
      setAwardLoading(false)
      if (!page) {
        setAwardError('선정 목록을 불러오지 못했어요.')
        return
      }
      setAwardPage(page)
      onPage?.(page)
    })
    return () => { cancelled = true }
  }, [isAward, cityId, awardFilter, awardPrice, awardTag, awardArea, activeAward])

  // hooks 는 항상 같은 순서로 호출되어야 하므로, 빈 탭 조기 반환은 모든 hooks 뒤에 둔다.
  if (!live.length) return null
  const tab = live.find(t => t.id === cur) ?? live[0]
  const section = feed?.sections.find(item => item.category === tab.id)
  const loaded = extra[tab.id] ?? []
  const awardEntries: TabEntry[] = (awardPage?.items ?? []).map(item => {
    const spot = toSpot(item)
    return {
      key: item.key,
      spot,
      item,
      awards: item.awards ?? (item.award ? [item.award] : []),
      node: <DiscoveryCard key={item.key} spot={spot} reason={item.reason} variant="ranking"
        rating={rating?.(spot)} openNow={openNow?.(spot)} {...actions} />,
    }
  })
  const entries: TabEntry[] = activeAward
    ? awardEntries
    : section && loaded.length
    ? [...tab.entries, ...loaded.filter(item => !tab.entries.some(entry => entry.key === item.key))
      .map(item => {
        const spot = toSpot(item)
        return {
          key: item.key, spot, item, awards: item.awards ?? (item.award ? [item.award] : []),
          node: <DiscoveryCard key={item.key} spot={spot} reason={item.reason} variant="ranking"
            rating={rating?.(spot)} openNow={openNow?.(spot)} {...actions} />,
        }
      })]
    : tab.entries
  // 미리보기는 DiscoveryFeed 가 우선순위(상단 NOW → 맛집 탭 → 카페·산책)대로 미리 선점해 둔다.
  // 여기서 다시 deduper 로 거르면, 아래 섹션이 먼저 가져간 장소 때문에 목록이 비어 fallback 중복이 생긴다.
  const preview = tab.id === 'gourmet' ? entries : activeAward ? entries.slice(0, 3) : (previews.get(tab.id) ?? []).slice(0, 3)
  const visible = open ? entries.slice(0, shown) : preview
  const choose = (id: string) => { setCur(id); setOpen(false); setShown(PAGE) }
  const chooseAward = (filter: AwardFilter) => {
    setAwardFilter(filter)
    setAwardPage(null)
    setOpen(false)
    setShown(PAGE)
  }
  const chooseFacet = (setter: (value: string) => void, value: string) => {
    setter(value)
    setAwardPage(null)
    setOpen(false)
    setShown(PAGE)
  }
  const total = activeAward ? (awardPage?.total ?? 0) : (section?.total ?? tab.total)
  const nextCursor = activeAward ? awardPage?.nextCursor : section?.nextCursor
  const more = async () => {
    if (activeAward) {
      if (!nextCursor || !cityId || awardLoading) return
      setAwardLoading(true)
      const page = await loadAwardPage(cityId, awardFilter, {
        ...(awardPrice ? { price: awardPrice } : {}),
        ...(awardTag ? { tag: awardTag } : {}),
        ...(awardArea ? { area: awardArea } : {}),
        cursor: nextCursor,
        limit: PAGE * 2,
      })
      setAwardLoading(false)
      if (!page) { setAwardError('다음 선정 목록을 불러오지 못했어요.'); return }
      const known = new Set((awardPage?.items ?? []).map(item => item.key))
      const fresh = page.items.filter(item => !known.has(item.key))
      setAwardPage(previous => previous
        ? { ...previous, items: [...previous.items, ...fresh], total: page.total, nextCursor: page.nextCursor, awardFacets: page.awardFacets ?? previous.awardFacets }
        : page)
      // 새로 받은 만큼 바로 펼쳐서 '불러오기'를 누른 뒤 또 '더 보기'를 누르게 하지 않는다.
      if (fresh.length) setShown(value => value + fresh.length)
      onPage?.(page)
      return
    }
    const next = section?.nextCursor
    if (!next || !cityId || loading) return
    setLoading(tab.id)
    const page = await loadDiscoveryPage(cityId, section.category as DiscoveryCategory, next)
    setLoading('')
    if (!page?.items.length) return
    setExtra(previous => ({ ...previous, [tab.id]: [...(previous[tab.id] ?? []), ...page.items] }))
    onPage?.(page)
  }
  const move = (dir: number) => {
    const next = live[(live.indexOf(tab) + dir + live.length) % live.length]
    choose(next.id)
    document.getElementById(base + next.id)?.focus()
  }
  return (
    <section className="discover-section is-wide discover-curation" aria-label="맛집 선정 기준별 목록">
      <div className="discover-tabs" role="tablist" aria-label="맛집 선정 기준"
        onKeyDown={e => {
          const dir = { ArrowRight: 1, ArrowLeft: -1, Home: -live.indexOf(tab), End: live.length - 1 - live.indexOf(tab) }[e.key]
          if (dir === undefined) return
          e.preventDefault(); move(dir)
        }}>
        {live.map(t => (
          <button key={t.id} id={base + t.id} type="button" role="tab" aria-selected={t === tab} aria-controls={base + 'panel'}
            tabIndex={t === tab ? 0 : -1} onClick={() => choose(t.id)}>
            {t.label} {t.id !== 'gourmet' && <small>{t.total}</small>}
          </button>
        ))}
      </div>
      <div id={base + 'panel'} role="tabpanel" aria-labelledby={base + tab.id}>
        <p className="discover-tab-criteria"><b className="discover-basis">{tab.basis}</b>{tab.criteria}</p>
        {isAward && (
          <div className="award-filter-block">
            <div className="award-filters" role="group" aria-label="선정 유형 필터">
              {AWARD_FILTERS.map(filter => (
                <FilterChip key={filter.id} active={awardFilter === filter.id}
                  ariaLabel={`${filter.label} 선정만 보기`}
                  onClick={() => chooseAward(filter.id)}>
                  {filter.label} <small>{awardFacets?.counts[filter.id] ?? (filter.id === 'all' ? tab.total : 0)}</small>
                </FilterChip>
              ))}
            </div>
            <div className="award-selects" role="group" aria-label="선정 음식점 세부 필터">
              {!!awardFacets?.prices.length && (
                <label><span>가격대</span><select value={awardPrice} onChange={e => chooseFacet(setAwardPrice, e.target.value)}>
                  <option value="">전체</option>
                  {awardFacets.prices.map((price: AwardFacet) => <option key={price.value} value={price.value}>{price.label} ({price.count})</option>)}
                </select></label>
              )}
              {!!awardFacets?.tags.length && (
                <label><span>음식 종류</span><select value={awardTag} onChange={e => chooseFacet(setAwardTag, e.target.value)}>
                  <option value="">전체</option>
                  {awardFacets.tags.map((tag: AwardFacet) => <option key={tag.value} value={tag.value}>{tag.label} ({tag.count})</option>)}
                </select></label>
              )}
              {!!awardFacets?.areas.length && (
                <label><span>지역</span><select value={awardArea} onChange={e => chooseFacet(setAwardArea, e.target.value)}>
                  <option value="">전체</option>
                  {awardFacets.areas.map((area: AwardFacet) => <option key={area.value} value={area.value}>{area.label} ({area.count})</option>)}
                </select></label>
              )}
            </div>
            <p className="award-source">
              <a href={awardSourceUrl(awardFilter, cityId ?? 'osaka')} target="_blank" rel="noreferrer">공식 선정 명단 ↗</a>
            </p>
          </div>
        )}
        {activeAward && awardLoading && <p className="discover-tab-note" role="status">선정 목록을 불러오는 중…</p>}
        {activeAward && !awardLoading && awardError && <p className="discover-tab-note" role="alert">{awardError}</p>}
        {activeAward && !awardLoading && !awardError && !entries.length && (
          <EmptyState title="조건에 맞는 선정 음식점이 없어요."
            description="타베로그·미쉐린의 전체 명단은 이용 조건에 따라 공식 페이지에서 확인할 수 있어요."
            action={<a className="btn" href={awardSourceUrl(awardFilter, cityId ?? 'osaka')} target="_blank" rel="noreferrer">공식 선정 명단 보기 ↗</a>} />
        )}
        {!open && !visible.length && !activeAward && (
          <p className="discover-tab-note">이 기준의 후보는 위 섹션에서 먼저 소개했어요. 전체보기에서 확인할 수 있어요.</p>
        )}
        <div className="discover-items discover-ranking" key={tab.id + (open ? '-all' : '-preview')}>{visible.map(entry => entry.node)}</div>
        {tab.id !== 'gourmet' && restaurantGuide?.(tab.id)}
        {(total > 3 || (!preview.length && total > 0)) && (
          <button type="button" className="discover-more" aria-expanded={open}
            onClick={() => { setOpen(value => !value); setShown(PAGE) }}>
            {open ? '접기' : `전체보기 ${total}`}
          </button>
        )}
        {open && entries.length > shown && (
          <button type="button" className="discover-more" onClick={() => setShown(value => value + PAGE)}>
            더 보기 ({shown}/{entries.length})
          </button>
        )}
        {open && nextCursor && entries.length <= shown && (
          <button type="button" className="discover-more" disabled={loading === tab.id || awardLoading} onClick={() => void more()}>
            {loading === tab.id || awardLoading ? '불러오는 중…' : '검증된 다음 20곳 불러오기'}
          </button>
        )}
        {open && total > entries.length && !nextCursor && (
          <p className="discover-tab-note">검증 {total}곳 중 {entries.length}곳을 표시합니다.</p>
        )}
        {attribution && <p className="discover-attribution">{attribution}</p>}
      </div>
    </section>
  )
}

const SEASON_OF_MONTH = ['겨울', '겨울', '봄', '봄', '봄', '여름', '여름', '여름', '가을', '가을', '가을', '겨울'] as const

export type FeedProps = {
  city: City; today: string; rating: Rating; openNow?: (spot: Spot) => boolean | undefined; actions: PlaceActions
  dishes: Dish[]; onDish: (d: Dish) => void; restaurantGuide?: (tab: string) => ReactNode; spotGuide?: ReactNode
  /** 근거 확인 여부와 무관하게 NOW 선반 뒤에 붙이는 첨부 자료 카드 */
  nowExtra?: { fresh: ReactNode[]; social: ReactNode[]; night: ReactNode[]; korean: ReactNode[]; cafe: ReactNode[]; dessert: ReactNode[]; tamnik: ReactNode[] }
  nearby: NearbyPick[]; plannedCount: number
  courses: ReactNode[]; areas: ReactNode
  /** DB 수집 피드. 없거나 비어 있으면 아래 정적 큐레이션으로 폴백한다. */
  live?: DiscoveryFeedData
  /** 더 보기로 받은 페이지를 상위 상태(추천 목록 검색)에도 반영한다. */
  onPage?: (page: DiscoveryPage) => void
  /** 상단 SNS NOW가 같은 원본을 보여 줄 때 같은 4:5 카드 섹션을 한 번 더 그리지 않는다. */
  /** 상단 SNS NOW 미리보기처럼 피드보다 먼저 노출되는 장소. 이 장소들은 아래 섹션에서 다시 그리지 않는다. */
  reserved?: DedupSpot[]
  /** 관광 챕터 뒤, 내 일정 주변 앞에 놓는 쇼핑 요약. */
  shoppingSummary?: ReactNode
  /** 앵커로 고른 챕터. 지연 렌더 중이어도 즉시 펼친다. */
  jumpTarget?: string
}

/** 챕터별 컴팩트 가로 카로셀(우선순위 1회 노출). */
export function DiscoveryFeed({ city, today, rating, openNow, actions, dishes, onDish, restaurantGuide, spotGuide, nowExtra, nearby, plannedCount, courses, areas, live, onPage, reserved, shoppingSummary, jumpTarget }: FeedProps) {
  // 앵커 이동은 화면 위쪽 챕터들의 높이가 바뀌면 목적지를 놓친다.
  // 사용자가 직접 이동을 요청한 경우에만 모든 지연 챕터를 먼저 펼쳐 높이를 고정한다.
  const forceAll = Boolean(jumpTarget)
  // 렌더마다 새 인스턴스를 만든다. 공유 인스턴스를 쓰면 StrictMode 재렌더에서 앞 섹션이 이미
  // 장소를 선점해 목록이 비어 버린다. 대신 상단에서 먼저 보인 장소만 reserved 로 받아 채운다.
  const seen = new SpotDeduper()
  for (const spot of reserved ?? []) seen.claim(spot)
  const takeUnique = <T extends { spot: Spot }>(list: readonly T[]): T[] => {
    const out: T[] = []
    for (const item of list) if (seen.claim(item.spot)) out.push(item)
    return out
  }
  const sections = editorialOf(city.id)
  const bySuffix = (suffix: string) => sections.find(s => s.id === city.id + '-' + suffix)
  const ranked = (s: EditorialSection | undefined) => (s ? rankDiscovery(editorialSpots(s), s, today, rating) : [])
  const card = (variant: Layout) => ({ spot, reason }: { spot: Spot; reason?: string }, i: number) =>
    <DiscoveryCard key={spot.key} spot={spot} reason={reason} variant={variant} lead={variant === 'magazine' && i === 0}
      rating={rating(spot)} openNow={openNow?.(spot)} {...actions} />

  // NOW 챕터도 정적 큐레이션 대신 DB 근거 피드를 우선 쓴다. DB 가 없을 때만 이전 정적 목록으로 폴백한다.
  const liveByCategory = new Map((live?.sections ?? []).map(section => [section.category, section]))
  const dbCards = (category: DiscoveryCategory) => (liveByCategory.get(category)?.items ?? [])
    .map(item => ({ spot: toSpot(item), reason: item.reason }))
  const dbNew = dbCards('new'), dbTrending = dbCards('trending'), dbSns = dbCards('sns')
  // 근거가 확인된 DB 목록과 정적 큐레이션을 합쳐 보여 준다(사용자 결정: 근거 유무로 숨기지 않는다).
  const opening = takeUnique([...dbNew, ...ranked(bySuffix('new'))] as any)
  const recent = takeUnique([...dbTrending, ...ranked(bySuffix('recent'))] as any)
  const social = takeUnique([...dbSns, ...ranked(bySuffix('clips'))] as any)
  const freshExtra = nowExtra?.fresh ?? [], socialExtra = nowExtra?.social ?? []
  const entryOf = (item: DiscoveryItem): TabEntry => {
    const spot = toSpot(item)
    const awards = item.awards ?? (item.award ? [item.award] : [])
    return {
      key: item.key,
      spot,
      item,
      awards,
      node: <DiscoveryCard key={item.key} spot={spot} reason={item.reason} variant="ranking"
        rating={rating(spot)} openNow={openNow?.(spot)} {...actions} />,
    }
  }
  const staticEntry = (spot: Spot, reason?: string): TabEntry => {
    const awards = awardsOfSources(spot.evidence?.sources ?? [])
    return {
      key: spot.key,
      spot,
      awards,
      node: <DiscoveryCard key={spot.key} spot={spot} reason={awardReason(awards) ?? reason} variant="ranking"
        rating={rating(spot)} openNow={openNow?.(spot)} {...actions} />,
    }
  }
  const tabs: Tab[] = ([['local', '현지인 추천'], ['korean', '한국인 여행객'], ['queue', '줄 서는 맛집'], ['award', '미쉐린·타베로그 선정'], ['budget', '가성비'], ['table', city.name + '식 한 끼']] as const)
    .map(([suffix, label]) => {
      const section = liveByCategory.get(suffix)
      if (section && section.items.length) {
        return {
          id: suffix,
          label: section.label || label,
          criteria: section.deck + ' ' + section.criteria,
          basis: section.basis,
          total: section.total,
          entries: section.items.map(entryOf),
          previewKeys: section.previewKeys,
        }
      }
      const s = bySuffix(suffix)
      const items = ranked(s)
      return {
        id: suffix,
        label: suffix === 'table' ? city.name + '식 한 끼' : label,
        criteria: s ? s.deck + ' ' + CRITERIA[s.mode] : '',
        basis: s ? basisOf(s.mode) : '',
        total: items.length,
        entries: items.map(x => staticEntry(x.spot, x.reason)),
        previewKeys: items.slice(0, 3).map(x => x.spot.key),
      }
    })
  // 맛집 탭 미리보기를 아래 섹션보다 먼저 선점한다. 탭을 바꿔도 같은 장소가 두 번 보이지 않게
  // 탭별 최대 3곳을 우선순위대로 확보하고, CurationTabs 는 이 결과만 그린다.
  const tabPreviews = new Map<string, TabEntry[]>()
  const tabReserved = new Map<string, DedupSpot>()
  for (const tab of tabs) {
    if (!tab.entries.length) continue
    const base = tab.previewKeys?.length ? tab.entries.filter(entry => tab.previewKeys?.includes(entry.key)) : tab.entries
    // 탭끼리는 동시에 보이지 않으므로 위에서 이미 보여 준 장소만 제외하고 3곳을 채운다.
    const picked = base.filter(entry => !entry.spot || !seen.has(entry.spot)).slice(0, 3)
    tabPreviews.set(tab.id, picked)
    for (const entry of picked) if (entry.spot) tabReserved.set(entry.spot.key, entry.spot)
  }
  // 어떤 탭을 골라도 아래 섹션과 겹치지 않도록, 탭 미리보기 장소 전체를 아래 섹션에서 제외한다.
  for (const spot of tabReserved.values()) seen.claim(spot)
  const general = (kind: Spot['kind']) => spotsOf(city.id, [kind]).map(spot => ({ spot, reason: DISCOVERY_EVIDENCE[spot.key]?.reason }))
  const cafes = takeUnique(general('cafe'))
  const desserts = takeUnique(general('dessert'))
  const walk = takeUnique(ranked(bySuffix('walk')))
  // 쇼핑: 편집 섹션 순서 + 나머지 쇼핑 장소. 최근 120일 독립 매체의 쇼핑 소개가 있을 때만 '뜨는 쇼핑'이라 부른다.
  const shopSection = bySuffix('shopping')
  const shopKeys = new Set(shopSection?.keys ?? [])
  const shops = takeUnique([...ranked(shopSection), ...general('shopping').filter(x => !shopKeys.has(x.spot.key))])
  const hotShop = (ranked(shopSection) as any[]).some(({ spot }: { spot: Spot }) => DISCOVERY_EVIDENCE[spot.key]?.sources?.some((s: any) => {
    const age = s.publishedAt ? daysSince(s.publishedAt, today) : NaN
    return s.topic === 'shopping' && s.kind !== 'official' && age >= 0 && age <= 120
  }))
  const now = SEASON_OF_MONTH[Number(today.slice(5, 7)) - 1]
  const season = takeUnique(ranked(bySuffix('season')).sort((a, b) =>
    Number(DISCOVERY_EVIDENCE[b.spot.key]?.season === now) - Number(DISCOVERY_EVIDENCE[a.spot.key]?.season === now)))
  const dedupNearby = takeUnique(nearby)

  return (
    <div className="discover-feed">
      {(opening.length + recent.length + social.length + freshExtra.length + socialExtra.length + (nowExtra?.night.length ?? 0) > 0 || spotGuide) && <Chapter id="discover-trend" kicker="NOW" title={`지금 ${city.name}에서`}>
        <DiscoveryShelf title="새로 문을 연 장소"
          criteria=" 근거 확인 장소 먼저 · 이어서 첨부 자료(🆕 신규 명소)"
          basis="근거 확인·첨부 자료" layout="rail" preview={5} wide>
          {[...opening.map(card('rail')), ...freshExtra]}
        </DiscoveryShelf>
        <DiscoveryShelf title="요즘 뜨는 장소"
          criteria={dbTrending.length ? liveByCategory.get('trending')!.criteria : CRITERIA.recent}
          basis={dbTrending.length ? liveByCategory.get('trending')!.basis : '근거 확인'} layout="rail" preview={5} wide>
          {recent.map((x: any, i) => <DiscoveryCard key={x.spot.key} spot={x.spot} reason={x.reason} variant="rail" rank={i + 1}
            rating={rating(x.spot)} openNow={openNow?.(x.spot)} {...actions} />)}
        </DiscoveryShelf>
        {social.length + socialExtra.length > 0 && <DiscoveryShelf title="SNS에서 소개된 장소"
          criteria=" 방문 영상 확인 장소 먼저 · 이어서 첨부 자료(SNS 화제·급상승)"
          basis="근거 확인·첨부 자료" layout="rail" preview={6} wide>
          {[...social.map(card('social')), ...socialExtra]}
        </DiscoveryShelf>}
        <DiscoveryShelf title="유튜버가 먹어 보고 평가한 맛집" criteria=" @space_tamnik 영상 설명·고정 댓글 기준 · 극찬 → 추천 → 보통 순, 아쉬움 평가는 제외" basis="첨부 자료" layout="rail" preview={6} wide>{nowExtra?.tamnik ?? []}</DiscoveryShelf>
        {/* 위 선반과 겹치지 않는 다른 테마(첨부 패키지 태그) */}
        <DiscoveryShelf title="야경이 예쁜 곳" criteria=" 패키지의 🌙 야경 명소 태그 · 위 선반과 겹치지 않는 곳" basis="첨부 자료" layout="rail" preview={5} wide>{nowExtra?.night ?? []}</DiscoveryShelf>
        <DiscoveryShelf title="한국인 여행객이 많이 가는 곳" criteria=" 패키지의 🇰🇷 한국인 인기 태그 · 위 선반과 겹치지 않는 곳" basis="첨부 자료" layout="rail" preview={5} wide>{nowExtra?.korean ?? []}</DiscoveryShelf>
        {live?.attribution && <p className="discover-attribution">{live.attribution}</p>}
        {spotGuide}
      </Chapter>}

      {(restaurantGuide || tabs.some(t => t.entries.length) || dishes.length > 0) && <Lazy id="discover-eat" force={forceAll}>
        <Chapter id="discover-eat" kicker="EAT" title="믿고 가는 맛집">
          <CurationTabs tabs={tabs} previews={tabPreviews} cityId={city.id} feed={live} actions={actions} rating={rating} openNow={openNow} onPage={onPage} restaurantGuide={restaurantGuide}
            attribution={live?.attribution} />
          <DiscoveryShelf title={`${city.name}에서 꼭 먹어볼 음식`} criteria="음식을 선택해 대표 맛집 후보와 주변 검색을 확인하세요" layout="rail" preview={6} wide>
            {dishes.map(d => (
              <article key={d.name} className="discover-dish">
                <DiscoveryPhoto id={'dish:' + d.name} className="discover-card-photo is-rail" />
                <h4><button type="button" onClick={() => onDish(d)} aria-label={`${d.name} 맛집 찾기`}>{d.name}</button></h4>
                <p lang="ja">{d.ja}</p>
                <p>{d.intro}</p>
              </article>
            ))}
          </DiscoveryShelf>
        </Chapter>
      </Lazy>}

      {(cafes.length + desserts.length + (nowExtra?.cafe.length ?? 0) + (nowExtra?.dessert.length ?? 0)) > 0 && <Lazy id="discover-cafe" force={forceAll}>
        <Chapter id="discover-cafe" kicker="CAFE" title="카페와 디저트">
          <DiscoveryShelf title="분위기 좋은 감성 카페" criteria=" 공식 가이드·매장 정보로 고른 카페 · 이어서 첨부 자료" basis="일반 추천·첨부 자료" layout="rail" preview={5} wide>
            {[...cafes.map(card('rail')), ...(nowExtra?.cafe ?? [])]}
          </DiscoveryShelf>
          <DiscoveryShelf title="디저트·베이커리" criteria=" 대표 메뉴를 확인한 디저트·베이커리 · 이어서 첨부 맛집(타베로그 점수 순)" basis="일반 추천·첨부 자료" layout="rail" preview={5} wide>
            {[...desserts.map(card('rail')), ...(nowExtra?.dessert ?? [])]}
          </DiscoveryShelf>
        </Chapter>
      </Lazy>}

      {(walk.length + shops.length + season.length) > 0 && <Lazy id="discover-walk" force={forceAll}>
        <Chapter id="discover-walk" kicker="WALK" title="걷고, 보고, 사기">
          <DiscoveryShelf title="큰길에서 한 블록, 숨은 명소" criteria="관광청·공식 가이드에 소개된 동네 명소" basis="일반 추천" layout="rail" preview={5} wide>
            {walk.map(card('rail'))}
          </DiscoveryShelf>
          <DiscoveryShelf title={hotShop ? '뜨는 쇼핑' : '쇼핑과 시장'} criteria={hotShop ? '최근 120일 독립 매체의 쇼핑 소개 포함' : '대표 쇼핑 스팟과 시장'}
            basis={hotShop ? '근거 확인' : '일반 추천'} layout="rail" preview={5} wide>
            {shops.map(card('rail'))}
          </DiscoveryShelf>
          <DiscoveryShelf title={season.some(x => DISCOVERY_EVIDENCE[x.spot.key]?.season === now) ? `${now}에 가기 좋은 곳` : '계절 추천'}
            criteria={CRITERIA.season.replace('지금 계절', `지금(${now})`)} basis="근거 확인" layout="rail" preview={5} wide>
            {season.map(card('rail'))}
          </DiscoveryShelf>
        </Chapter>
      </Lazy>}

      {shoppingSummary}

      <Lazy id="discover-mine" force={forceAll}>
        <Chapter id="discover-mine" kicker="MY TRIP" title="내 일정에 맞춰">
          {dedupNearby.length > 0
            ? <DiscoveryShelf id="discover-nearby" title="내 일정 주변" criteria="등록한 장소에서 직선 1.6km 이내 · 가까운 순" layout="rail" preview={5} wide>
                {dedupNearby.map(({ spot, from, meters }, i) => <DiscoveryCard key={spot.key} spot={spot} variant="rail" rank={i + 1}
                  rating={rating(spot)} openNow={openNow?.(spot)} {...actions}
                  reason={`${from}에서 약 ${meters < 1000 ? Math.round(meters / 10) * 10 + 'm' : (meters / 1000).toFixed(1) + 'km'}`} />)}
              </DiscoveryShelf>
            : <section id="discover-nearby" className="discover-section discover-empty-nearby is-wide">
                <h3>내 일정 주변</h3>
                <p>{plannedCount ? '좌표가 있는 일정 주변 1.6km 안에서 추천 장소를 찾지 못했어요.' : '장소를 일정에 담으면 가까운 추천 장소를 보여드려요.'}</p>
              </section>}
          <DiscoveryShelf id="discover-courses" title="지역별 맛집·관광 코스" criteria="코스의 장소를 한 번에 같은 일차에 추가할 수 있어요" layout="rail" preview={6} wide>
            {courses}
          </DiscoveryShelf>
          {areas}
        </Chapter>
      </Lazy>
    </div>
  )
}
