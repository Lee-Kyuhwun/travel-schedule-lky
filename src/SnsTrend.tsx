/**
 * @file SnsTrend.tsx — 여행 홈 상단의 ‘지금 SNS에서 뜨는 곳’ 가로 스크롤 섹션
 *
 * 구조: 제목·기준 문장 → 종류 필터(전체·맛집·카페·디저트·쇼핑·관광) → 주제 칩(유행·신상·현지·한국어·디저트·쇼핑·관광)
 *       → 4:5 카드 가로 스크롤 → 전체보기 그리드.
 * 원칙:
 *  - 카드에는 원본 링크·확인 날짜·발행처를 그대로 보여준다. 조회수·좋아요는 확인된 값이 없으면 쓰지 않는다.
 *  - 사진은 위키백과 문서 대표 이미지(라이선스 표기) 또는 배포한 Commons 사진만 쓴다. 없으면 글 카드로 남긴다.
 *  - 순위 번호를 붙이지 않는다. 정렬은 내부 점수지만 화면에는 ‘인기 순위’로 말하지 않는다.
 *  - 카드 저장·일정 추가는 기존 PlaceActions 를 그대로 쓴다. TripHome 이 Google 한도 실패 시 OSM 좌표로 폴백한다.
 */
import { useEffect, useMemo, useState } from 'react'
import { I, Icon, iconOf } from './Cover'
import type { PlaceRow } from './discoveryBuild'
import { DISCOVERY_EVIDENCE } from './discoveryEvidence'
import { DISCOVERY_PHOTOS } from './discoveryPhotos'
import { daysSince, kindCounts, PLATFORM_LABELS, type SnsItem, type SnsTopic, type SnsTrendFeed } from './discoverySocial'
import { SpotDeduper } from './discoveryDedup'
import { toSpot } from './lib/discovery'
import { copyText } from './copy'
import { hoursSummaryOf, menuPriceOf, practicalForPlace, reservationBadgeOf } from './placePractical'
import { openingLabel } from './trend'
import { SpotPhoto, type PlaceActions } from './TripDiscovery'
import { EmptyState, FilterChip } from './ui'
import { freshnessSuffix } from './freshness'

const KIND_LABEL: Readonly<Record<PlaceRow['kind'], string>> = {
  food: '맛집', cafe: '카페', dessert: '디저트', shopping: '쇼핑', sight: '관광',
}

const TOPIC_LABEL: Readonly<Record<SnsTopic, string>> = {
  all: '전체',
  viral: '요즘 유행 맛집',
  newcafe: '신상 카페',
  japan: '일본 현지',
  korean: '한국어 매체',
  dessert: 'SNS 디저트',
  shopping: '쇼핑 명소',
  sight: '관광·포토스팟',
}

const RANGE_LABEL = [
  { value: 'all', label: '전체 기간' },
  { value: 7, label: '7일' },
  { value: 30, label: '30일' },
  { value: 90, label: '90일' },
] as const

type SnsRange = (typeof RANGE_LABEL)[number]['value']

/** 카드의 가장 최근 게시일(없으면 확인일)이 선택한 기간 안에 있는지 본다. 개업일과 섞지 않는다. */
function inRange(item: SnsItem, range: SnsRange, today: string): boolean {
  if (range === 'all') return true
  const ages = item.evidence.flatMap(evidence => {
    const age = daysSince(evidence.publishedAt ?? evidence.checkedAt, today)
    return Number.isNaN(age) ? [] : [age]
  })
  return ages.length > 0 && Math.min(...ages) >= 0 && Math.min(...ages) <= range
}

/** 주제 섹션에서 카드까지 이어지는 항목. social/media 두 목록만 실제 카드다. */
function allItems(feed: SnsTrendFeed): SnsItem[] {
  const seen = new Set<string>()
  return feed.sections
    .filter(section => section.id === 'social' || section.id === 'media')
    .flatMap(section => section.items)
    .filter(item => {
      if (seen.has(item.key)) return false
      seen.add(item.key)
      return true
    })
}

function topicItems(feed: SnsTrendFeed, topic: SnsTopic): SnsItem[] {
  if (topic === 'all') return allItems(feed)
  return feed.sections.find(section => section.id === topic)?.items ?? []
}

/** 초기 SNS NOW 화면에 먼저 노출될 최대 6개 스팟을 반환한다 (상위 피드 중복 제거용). */
export function snsPreviewSpots(feed: SnsTrendFeed): SnsItem[] {
  return allItems(feed).slice(0, 6)
}

export function SnsTrendSection({ cityName, feed, actions, today, dayLabel, deduper, openNow, rating }: {
  cityName: string
  feed: SnsTrendFeed
  actions: PlaceActions
  today: string
  dayLabel?: string
  deduper?: SpotDeduper
  openNow?: (spot: ReturnType<typeof toSpot>) => boolean | undefined
  rating?: (spot: ReturnType<typeof toSpot>) => { value: number; count: number } | undefined
}) {
  const [topic, setTopic] = useState<SnsTopic>('all')
  const [kind, setKind] = useState<'all' | PlaceRow['kind']>('all')
  const [range, setRange] = useState<SnsRange>('all')
  const [open, setOpen] = useState(false)

  const base = useMemo(
    () => topicItems(feed, topic).filter(item => inRange(item, range, today)),
    [feed, topic, range, today],
  )
  const topics = useMemo(() =>
    (['all', 'viral', 'newcafe', 'japan', 'korean', 'dessert', 'shopping', 'sight'] as SnsTopic[])
      .flatMap(id => {
        const count = topicItems(feed, id).filter(item => inRange(item, range, today)).length
        return count ? [{ id, label: TOPIC_LABEL[id], count }] : []
      }), [feed, range, today])
  const rangeCounts = useMemo(() => RANGE_LABEL.map(entry => ({
    ...entry,
    count: topicItems(feed, topic).filter(item => inRange(item, entry.value, today)).length,
  })), [feed, topic, today])
  const kinds = useMemo(() => kindCounts(base), [base])
  const items = useMemo(() => kind === 'all' ? base : base.filter(item => item.kind === kind), [base, kind])
  const visible = open ? items : items.slice(0, 6)
  const social = feed.sections.find(section => section.id === 'social')
  const basis = social?.basis === '인기 근거 확인' ? 'SNS 인기 근거 확인' : '최근 SNS에서 소개된 장소'

  useEffect(() => {
    if (!deduper || topic !== 'all' || kind !== 'all' || range !== 'all') return
    for (const item of items.slice(0, 6)) deduper.claim(toSpot(item), item.placeId ?? undefined)
  }, [deduper, topic, kind, range, items])

  if (!allItems(feed).length) return null

  return (
    <section className="sns-trend" aria-labelledby="sns-trend-title">
      <header className="sns-head">
        <p className="discover-kicker">SNS NOW</p>
        <h2 id="sns-trend-title">지금 SNS에서 뜨는 곳</h2>
        <p className="sns-deck">Instagram·TikTok·YouTube·블로그 원본 링크와 확인 날짜가 있는 곳만 모았어요. 일본 현지 매체의 최근 소개도 함께 표시합니다.</p>
        <p className="sns-basis"><b>{basis}</b>{range === 'all' ? '' : ` · 최근 ${range}일 게시·확인`}{dayLabel ? ` · ${dayLabel}에 추가` : ''}</p>
      </header>

      <div className="sns-filters is-range" role="group" aria-label="SNS 트렌드 기간">
        {rangeCounts.map(entry => (
          <FilterChip key={entry.value} active={range === entry.value}
            onClick={() => { setRange(entry.value); setKind('all'); setOpen(false) }}>
            {entry.label} <small>{entry.count}</small>
          </FilterChip>
        ))}
      </div>
      <div className="sns-filters" role="group" aria-label="SNS 트렌드 주제">
        {topics.map(entry => (
          <FilterChip key={entry.id} active={topic === entry.id}
            onClick={() => { setTopic(entry.id); setKind('all'); setOpen(false) }}>
            {entry.label} <small>{entry.count}</small>
          </FilterChip>
        ))}
      </div>
      {kinds.length > 1 && (
        <div className="sns-filters is-kind" role="group" aria-label="SNS 트렌드 장소 종류">
          {kinds.map(entry => (
            <FilterChip key={entry.kind} active={kind === entry.kind}
              onClick={() => setKind(current => current === entry.kind ? 'all' : entry.kind)}>
              {entry.label} <small>{entry.count}</small>
            </FilterChip>
          ))}
        </div>
      )}

      <div className={open ? 'sns-grid' : 'sns-rail'}>
        {visible.map(item => {
          const spot = toSpot(item)
          return <SnsCard key={item.family + item.key} item={item} actions={actions} today={today} cityName={cityName}
            openNow={openNow?.(spot)} rating={rating?.(spot)} />
        })}
      </div>
      {items.length > 6 && (
        <button type="button" className="discover-more" aria-expanded={open} onClick={() => setOpen(value => !value)}>
          {open ? '접기' : `전체보기 ${items.length}`}
        </button>
      )}
      {!items.length && <EmptyState className="sns-empty" title="이 기간·주제에 표시할 검증된 원본 링크가 아직 없어요." />}
      <p className="sns-attribution">{feed.attribution}</p>
    </section>
  )
}

function SnsCard({ item, actions, today, cityName, openNow, rating }: {
  item: SnsItem
  actions: PlaceActions
  today: string
  cityName: string
  openNow?: boolean
  rating?: { value: number; count: number }
}) {
  const [copied, setCopied] = useState(false)
  const spot = toSpot(item)
  const saved = actions.saved(spot)
  const photo = Boolean(item.wiki || DISCOVERY_PHOTOS[item.key])
  const first = item.evidence[0]
  const evidence = DISCOVERY_EVIDENCE[item.key]
  const practical = practicalForPlace({ id: item.placeId ?? item.key, sourceUrl: spot.source.url }) ?? practicalForPlace({ id: 'pinlog-' + item.key, sourceUrl: spot.source.url })
  const menuPrice = menuPriceOf(practical, evidence?.price)
  const hours = hoursSummaryOf(practical, openNow)
  const resBadge = reservationBadgeOf(practical?.reservation)
  const opened = item.openedAt ? openingLabel(item.openedAt, today) : ''
  const fresh = freshnessSuffix({
    kind: 'snsTrend', checkedAt: first?.checkedAt ?? item.checkedAt, publishedAt: first?.publishedAt ?? null,
    sourceUrl: first?.url ?? null, sourceKind: first?.kind ?? null, today,
  })
  const kindCat = item.kind === 'food' ? 'restaurant' : item.kind === 'dessert' ? 'cafe' : item.kind
  return (
    <article className={'sns-card' + (photo ? '' : ' is-text')}>
      {photo
        ? <SpotPhoto spot={spot} className="sns-card-photo" />
        : <div className="sns-card-art" aria-hidden="true"><Icon d={iconOf({ cat: kindCat })} size={22} /><span>{KIND_LABEL[item.kind]} · {cityName}</span></div>}
      <div className="sns-card-body">
        <div className="discover-card-title-row">
          <h3><button type="button" onClick={() => actions.onOpen(spot)}>{item.ko}</button></h3>
          {item.ja && item.ja !== item.ko && (
            <div className="discover-card-native-row">
              <span className="sns-card-ja" lang="ja">{item.ja}</span>
              <button type="button" className="link th-copy-name" aria-label={`일본어 이름 복사: ${item.ja}`}
                onClick={() => { void copyText(item.ja).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500) } }) }}>
                {copied ? '복사됨' : '복사'}
              </button>
            </div>
          )}
        </div>
        <p className="sns-card-meta">
          {item.area} · {item.tag}
          {rating && <span className="discover-card-rating"> · ★ {rating.value.toFixed(1)} ({rating.count.toLocaleString('ko-KR')})</span>}
        </p>
        {(menuPrice || hours.status || hours.detail || resBadge) ? (
          <p className="discover-card-practical">
            {menuPrice && <span>{menuPrice}</span>}
            {hours.status && <em className={'discover-badge-open' + (openNow ? ' is-open' : ' is-closed')}>{hours.status}</em>}
            {!hours.status && hours.detail && <span>{hours.detail}</span>}
            {resBadge && <em className="discover-badge-res">{resBadge}</em>}
          </p>
        ) : (
          <p className="sns-card-reason">{opened ? opened + ' · ' : ''}{item.reason}</p>
        )}
        {first && (
          <a className="sns-card-original" href={first.url} target="_blank" rel="noreferrer">
            {PLATFORM_LABELS[first.platform]} 원본 보기 ↗
          </a>
        )}
        <p className="sns-card-checked">{first?.checkedAt ?? item.checkedAt} 확인{item.evidence.length > 1 ? ` · 출처 ${item.evidence.length}곳` : ''}{fresh}</p>
        <div className="discover-actions">
          <button type="button" className={'act-heart' + (saved ? ' on' : '')} aria-label={item.ko + ' 저장'} aria-pressed={saved} onClick={() => actions.onSave(spot)}>
            <Icon d={I.heart} size={15} /><span>{saved ? '저장됨' : '저장'}</span>
          </button>
          <button type="button" aria-label={item.ko + ' 일정 추가'} onClick={() => (actions.onAdd ?? actions.onOpen)(spot)}>+ 일정 추가</button>
        </div>
      </div>
    </article>
  )
}
