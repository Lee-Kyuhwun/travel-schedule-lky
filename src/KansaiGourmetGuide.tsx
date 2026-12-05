import { useEffect, useState } from 'react'
import fallbackRestaurants from './kansaiGourmet.json'
import earlierCandidates from './restaurantCandidates.json'
import { filterGourmet, isGourmetRestaurant, type GourmetRestaurant } from './kansaiGourmet'
import { getSupabase } from './lib/supabase/client'
import { Button, FilterChip, SearchInput } from './ui'

function GourmetEntry({ place, onSearch }: { place: GourmetRestaurant; onSearch: (name: string, label: string) => void }) {
  const [open, setOpen] = useState(false)
  const [photoFailed, setPhotoFailed] = useState(false)
  const previous = earlierCandidates.find(item => item.tabelogUrl.replace(/\/$/, '') === place.tabelogUrl.replace(/\/$/, ''))
  const sources = [...new Set([...(place.snsSources ?? []).map(source => source.url), previous?.snsSource].filter(Boolean))]
  return (
    <li className="jt-article">
      <details onToggle={event => setOpen(event.currentTarget.open)}>
        <summary>{place.photoUrl && !photoFailed && <img className="jt-thumb" src={place.photoUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} />}<b>{place.nameKr}</b> · {place.category} · {place.area}</summary>
        <p lang="ja">{place.nameJp}</p>
        {open && place.photoUrl && !photoFailed && <figure><img className="jt-photo" src={place.photoUrl} alt={`${place.nameKr} 타베로그 사진`} loading="lazy" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} /><figcaption>사진: 타베로그 · 링크 만료 가능</figcaption></figure>}
        <p>타베로그 {place.tabelogScore}점{place.tabelogReviews != null && ` · 리뷰 ${place.tabelogReviews}개`} · {place.checkedAt} 기준</p>
        {place.addressJp && <p>주소: {place.addressJp}</p>}
        {place.nearestStation && <p>가까운 역: {place.nearestStation}</p>}
        {(place.priceLunch || place.priceDinner) && <p>가격대: {[place.priceLunch && `점심 ${place.priceLunch}`, place.priceDinner && `저녁 ${place.priceDinner}`].filter(Boolean).join(' · ')}</p>}
        {place.hours && <p>영업시간: {place.hours}</p>}
        {place.closedDays && <p>휴무: {place.closedDays}</p>}
        {place.reservation && <p>예약: {place.reservation}</p>}
        {place.payment && <p>결제: {place.payment}</p>}
        {!!place.signatureMenus?.length && <p>대표 메뉴: {place.signatureMenus.map(menu => `${menu.nameKr ?? menu.name}${menu.priceJpy != null ? ` ¥${menu.priceJpy}` : ''}`).join(' · ')}</p>}
        {!!place.awards?.length && <p>선정 이력: {place.awards.map(award => `${award.type} ${award.year}${award.category ? ` ${award.category}` : ''}`).join(' · ')}</p>}
        <p className="jt-note">첨부 자료 기준이며 현재 영업·가격은 방문 전 원본에서 확인해 주세요.</p>
        <p><a className="btn" href={place.tabelogUrl} target="_blank" rel="noreferrer">타베로그 원본 ↗</a></p>
        {place.officialUrl && <p><a className="btn" href={place.officialUrl} target="_blank" rel="noreferrer">공식 링크 ↗</a></p>}
        {sources.map(url => url && <p key={url}><a className="btn" href={url} target="_blank" rel="noreferrer">첨부 SNS 링크 (미검증) ↗</a></p>)}
        <Button onClick={() => onSearch(place.nameJp, place.nameKr)}>장소 검색</Button>
      </details>
    </li>
  )
}

export function KansaiGourmetGuide({ city, initialCategory, onSearch }: {
  city: string; initialCategory: string; onSearch: (name: string, label: string) => void
}) {
  const [category, setCategory] = useState(initialCategory)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(20)
  const [restaurants, setRestaurants] = useState<GourmetRestaurant[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setStatus('loading')
    void (async () => {
      try {
        const { data, error } = await getSupabase().from('kansai_gourmet_catalog').select('id,city,data').eq('city', city).order('id').limit(1000)
        if (error || !data?.length || data.some(row => !isGourmetRestaurant(row.data) || row.id !== row.data.id || row.city !== row.data.city)) throw new Error('catalog unavailable')
        if (active) { setRestaurants(data.flatMap(row => isGourmetRestaurant(row.data) ? [row.data] : [])); setStatus('ready') }
      } catch {
        if (active) {
          setRestaurants(fallbackRestaurants.filter(isGourmetRestaurant))
          setStatus('fallback')
        }
      }
    })()
    return () => { active = false }
  }, [city, retry])
  const categories = [...new Set(restaurants.filter(place => place.city === city).map(place => place.category))].sort()
  const list = filterGourmet(restaurants, city, category, query)
  return (
    <>
      <p>영업 여부와 가격은 방문 전 원본에서 확인해 주세요.</p>
      {status === 'loading' && <p role="status">맛집을 불러오는 중…</p>}
      {status === 'fallback' && <p role="alert">DB에서 맛집을 불러오지 못해 저장된 목록을 보여드려요. <Button onClick={() => setRetry(n => n + 1)}>다시 시도</Button></p>}
      {status !== 'loading' && <>
      <SearchInput label="맛집 검색" placeholder="이름, 지역, 음식 검색" value={query} onChange={event => { setQuery(event.target.value); setLimit(20) }} onClear={() => { setQuery(''); setLimit(20) }} />
      <div className="jt-chips discover-tabs" role="group" aria-label="음식 종류">
        {['', ...categories].map(item => <FilterChip key={item} active={category === item} onClick={() => { setCategory(item); setLimit(20) }}>{item || '전체'}</FilterChip>)}
      </div>
      <p role="status">{list.length}곳</p>
      {list.length ? <ul className="jt-places">{list.slice(0, limit).map(place => <GourmetEntry key={place.id} place={place} onSearch={onSearch} />)}</ul> : <p>일치하는 가게가 없어요.</p>}
      {limit < list.length && <Button onClick={() => setLimit(limit + 20)}>더 보기 ({Math.min(limit, list.length)}/{list.length})</Button>}
      </>}
    </>
  )
}
