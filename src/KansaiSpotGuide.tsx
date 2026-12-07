import { useEffect, useState } from 'react'
import { getSupabase } from './lib/supabase/client'
import type { Database } from './lib/database.types'
import { Button, MoreButton, SearchInput } from './ui'
import { loadKansaiPhotos } from './kansaiPhotos'

type Candidate = Database['public']['Tables']['kansai_spot_candidates']['Row']

export function KansaiSpotGuide({ city, open, onToggle, onSearch }: { city: string; open: boolean; onToggle: () => void; onSearch: (row: Candidate) => void }) {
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

  // 명소 패키지 ID로 연결해야 같은 Google Place ID를 가진 다른 목록의 사진이 섞이지 않는다.
  const [photos, setPhotos] = useState<Set<string>>(new Set())
  const [broken, setBroken] = useState<string[]>([])
  useEffect(() => {
    if (!open) return
    let on = true
    void loadKansaiPhotos().then(idx => { if (on) setPhotos(new Set(idx.map(x => x.u))) }, () => {})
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
          {filtered.length ? <ul className="jt-places">{filtered.slice(0, limit).map(row => {
            const path = `/kansai/spots/${row.id}.jpg`
            return <li className="jt-article" key={row.id}>
              {photos.has(path) && !broken.includes(row.id) && <img className="jt-thumb" src={path} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(b => [...b, row.id])} />}
              <b>{row.name_ko}</b> · {row.area} · {row.category} <span lang="ja">{row.name_ja}</span>{' '}
              <Button onClick={() => onSearch(row)}>상세 보기</Button>
            </li>
          })}</ul> : <p>일치하는 장소가 없어요.</p>}
          {limit < filtered.length && <MoreButton onMore={() => setLimit(n => n + 20)}>더 보기 ({limit}/{filtered.length})</MoreButton>}
        </>}
      </div>}
    </section>
  )
}
