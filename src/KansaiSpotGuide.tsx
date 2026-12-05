import { useEffect, useState } from 'react'
import { getSupabase } from './lib/supabase/client'
import type { Database } from './lib/database.types'
import { Button, SearchInput } from './ui'
import { DiscoveryShelf } from './TripDiscovery'
import { loadKansaiPhotos, type KansaiPhoto } from './kansaiPhotos'

type Candidate = Database['public']['Tables']['kansai_spot_candidates']['Row']

export function KansaiSpotGuide({ city, open, onToggle, onSearch }: { city: string; open: boolean; onToggle: () => void; onSearch: (name: string, label: string) => void }) {
  const [rows, setRows] = useState<Candidate[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(20)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!open) return
    let active = true
    setStatus('loading')
    // shortcut: 도시당 1,000건까지만 표시하며, 그 이상이면 페이지 조회로 바꾼다.
    void getSupabase().from('kansai_spot_candidates').select('*').eq('city', city).order('id').limit(1000)
      .then(({ data, error }) => {
        if (!active) return
        if (error) { setStatus('error'); return }
        setRows(data ?? [])
        setStatus('ready')
      }, () => { if (active) setStatus('error') })
    return () => { active = false }
  }, [city, open, retry])

  // 첨부 사진 색인: Place ID → 사진 URL (사용자 결정: 개인 저장용으로 표시)
  const [photos, setPhotos] = useState<Map<string, string>>(new Map())
  const [broken, setBroken] = useState<string[]>([])
  useEffect(() => {
    if (!open) return
    let on = true
    void loadKansaiPhotos().then((idx: KansaiPhoto[]) => { if (on) setPhotos(new Map(idx.filter(x => x.p).map(x => [x.p!, x.u]))) }, () => {})
    return () => { on = false }
  }, [open])
  const term = query.trim().toLocaleLowerCase()
  const filtered = rows.filter(row => [row.name_ko, row.name_ja, row.area, row.category].some(value => value.toLocaleLowerCase().includes(term)))
  return (
    <section className="discover-section" aria-labelledby="kansai-spots-title" data-city={city}>
      <h3 id="kansai-spots-title">첨부한 간사이 장소</h3>
      <p>제공받은 장소 후보예요. 이름과 위치는 검색 결과에서 확인해 주세요.</p>
      <Button aria-expanded={open} aria-controls="kansai-spots-list" onClick={onToggle}>{open ? '장소 목록 닫기' : '장소 목록 보기'}</Button>
      {open && <div id="kansai-spots-list">
        {status === 'loading' && <p role="status">장소를 불러오는 중…</p>}
        {status === 'error' && <p role="alert">장소를 불러오지 못했어요. 로그인 상태를 확인해 주세요. <Button onClick={() => setRetry(n => n + 1)}>다시 시도</Button></p>}
        {status === 'ready' && <>
          <SearchInput label="간사이 장소 검색" placeholder="이름, 지역, 종류 검색" value={query} onChange={event => { setQuery(event.target.value); setLimit(20) }} onClear={() => { setQuery(''); setLimit(20) }} />
          <p role="status">{filtered.length}곳</p>
          {filtered.length ? <ul className="jt-places">{filtered.slice(0, limit).map(row => <li className="jt-article" key={row.id}>
            {photos.get(row.google_place_id) && !broken.includes(row.id) && <img className="jt-thumb" src={photos.get(row.google_place_id)} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(b => [...b, row.id])} />}
            <b>{row.name_ko}</b> · {row.area} · {row.category} <span lang="ja">{row.name_ja}</span>{' '}
            <Button onClick={() => onSearch(row.name_ja, row.name_ko)}>장소 검색</Button>
          </li>)}</ul> : <p>일치하는 장소가 없어요.</p>}
          {limit < filtered.length && <Button onClick={() => setLimit(n => n + 20)}>더 보기 ({limit}/{filtered.length})</Button>}
        </>}
      </div>}
    </section>
  )
}

type NowItem = { k: string; ko: string; ja: string; area?: string; cat?: string; why?: string; buzz?: number; photo?: string; url?: string; sns?: boolean }

/** NOW 의 첨부 자료 선반: 사용자가 넣은 간사이 패키지에서 SNS 화제도 상위 명소 + SNS 인기 맛집. 데이터는 처음 렌더 때 동적 import. */
const NOW_KINDS = {
  buzz: { title: 'SNS에서 화제인 장소', criteria: ' 내가 넣은 간사이 패키지의 SNS 화제도 점수 순 · 맛집은 SNS 게시글이 있는 곳' },
  fresh: { title: '새로 생긴 명소', criteria: ' 패키지의 🆕 신규 명소 태그 · 오픈 시기는 원본에서 확인' },
  rising: { title: 'SNS에서 뜨는 중', criteria: ' 패키지의 🔥 SNS 급상승 태그 · 화제도 순' },
} as const
export type NowKind = keyof typeof NOW_KINDS

export function KansaiNowShelf({ city, kind = 'buzz', onSearch }: { city: string; kind?: NowKind; onSearch: (name: string, label: string) => void }) {
  const [items, setItems] = useState<NowItem[] | null>(null)
  const [broken, setBroken] = useState<string[]>([])
  useEffect(() => {
    let on = true
    void import('./kansaiNow.json').then(m => { if (on) setItems(((m.default ?? m) as Record<string, Record<NowKind, NowItem[]>>)[city]?.[kind] ?? []) }, () => { if (on) setItems([]) })
    return () => { on = false }
  }, [city, kind])
  if (!items?.length) return null
  return (
    <DiscoveryShelf title={NOW_KINDS[kind].title} basis="첨부 자료" criteria={NOW_KINDS[kind].criteria} layout="rail" preview={6} wide>
      {items.map(x => (
        <article key={x.k} className="discover-dish">
          {x.photo && !broken.includes(x.k) && <img className="discover-card-photo is-rail" src={x.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(b => [...b, x.k])} />}
          <h4><button type="button" onClick={() => onSearch(x.ja, x.ko)} aria-label={`${x.ko} 장소 검색`}>{x.ko}</button></h4>
          <p lang="ja">{x.ja}</p>
          <p>{[x.area, x.cat, x.buzz != null ? `화제도 ${x.buzz}` : x.sns ? 'SNS 인기' : ''].filter(Boolean).join(' · ')}</p>
          {x.why && <p>{x.why}</p>}
          {x.url && <a className="kn-link" href={x.url} target="_blank" rel="noreferrer">{x.sns ? 'SNS 원문 ↗' : '지도에서 보기 ↗'}</a>}
        </article>
      ))}
    </DiscoveryShelf>
  )
}
