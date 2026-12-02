import { useMemo, useState } from 'react'
import data from './japanShopping.json'
import { uid, type AppState, type Trip } from './logic'
import { Button, EmptyState, Modal, PlaceCard, PlaceList, SearchInput, Toast } from './ui'

type Product = (typeof data)[number]
const regions = [...new Set(data.flatMap(p => p.region))]
const photoOf = (p: Product) => `/convini/trend-${p.no}.jpg`
const groups = [...new Set(data.map(p => p.badge))]

export function JapanShopping({ trip, update, onBack, onOpenShopping }: {
  trip: Trip; update: (fn: (s: AppState) => void) => void; onBack: () => void; onOpenShopping: () => void
}) {
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('전체')
  const [group, setGroup] = useState('전체')
  const [limit, setLimit] = useState(30)
  const [detail, setDetail] = useState<Product | null>(null)
  const [notice, setNotice] = useState('')
  const results = useMemo(() => {
    const term = query.toLowerCase().replace(/\s/g, '')
    return data.filter(p => (region === '전체' || p.region.includes(region)) && (group === '전체' || p.badge === group) &&
      [p.kr, p.jp, p.store, p.badge, p.cat ?? '', p.brand ?? ''].some(v => v.toLowerCase().replace(/\s/g, '').includes(term)))
  }, [query, region, group])
  const add = (p: Product) => {
    if (trip.shopping.some(x => x.text === p.kr)) { setNotice('이미 사올 것에 담긴 상품이에요.'); return }
    update(s => {
      const target = s.trips.find(t => t.id === trip.id)
      if (!target || target.shopping.some(x => x.text === p.kr)) return
      target.shopping.push({ id: uid(), text: p.kr, done: false, image: photoOf(p), memo: `일본어: ${p.jp}` })
    })
    setNotice('사올 것에 담았어요. 가격은 확인 후 입력해 주세요.')
  }
  return <div className="cv-guide">
    <header className="cv-guide-head">
      <button type="button" className="link cv-back" onClick={onBack}>← 여행 홈</button>
      <div className="cv-guide-title"><h1>일본 쇼핑 목록</h1><p>첨부 자료의 {data.length}개 상품 · 가격과 판매 여부는 미확인</p></div>
      <Button onClick={onOpenShopping}>내 사올 것 {trip.shopping.length}</Button>
    </header>
    <p>첨부 자료의 내용은 독립적으로 확인하지 않았어요. 가격·재고·한국 반입 가능 여부는 구매 전 직접 확인해 주세요.</p>
    {notice && <Toast onClose={() => setNotice('')}>{notice}</Toast>}
    <div className="cv-toolbar"><SearchInput label="쇼핑 상품 검색" value={query} onChange={e => { setQuery(e.target.value); setLimit(30) }} onClear={() => { setQuery(''); setLimit(30) }} placeholder="상품명이나 매장 검색" /></div>
    <div className="cv-filter-block"><div className="cv-filter-line">
      <label htmlFor="shopping-region">지역</label><select id="shopping-region" value={region} onChange={e => { setRegion(e.target.value); setLimit(30) }}><option>전체</option>{regions.map(r => <option key={r}>{r}</option>)}</select>
      <label htmlFor="shopping-group">매장·종류</label><select id="shopping-group" value={group} onChange={e => { setGroup(e.target.value); setLimit(30) }}><option>전체</option>{groups.map(g => <option key={g}>{g}</option>)}</select>
    </div></div>
    <p role="status">{results.length}개 상품</p>
    {results.length ? <PlaceList label="쇼핑 상품">{results.slice(0, limit).map(p => <PlaceCard key={p.no} media={<img src={photoOf(p)} alt="" loading="lazy" />} title={p.kr} meta={`${p.badge} · ${p.price || '가격 미확인'}`} description={p.jp} onOpen={() => setDetail(p)} action={<Button onClick={() => add(p)} disabled={trip.shopping.some(x => x.text === p.kr)}>{trip.shopping.some(x => x.text === p.kr) ? '담음' : '담기'}</Button>} />)}</PlaceList> : <EmptyState title="조건에 맞는 상품이 없어요." />}
    {limit < results.length && <Button onClick={() => setLimit(n => n + 30)}>더 보기</Button>}
    {detail && <Modal label={`${detail.kr} 상세`} onClose={() => setDetail(null)}>
      <div className="cv-photo cv-photo-lg"><img src={photoOf(detail)} alt={`${detail.kr} 상품 사진`} /></div>
      <p className="cv-credit">사진: 첨부 자료 · 출처와 이용 권한 미확인</p>
      <h2>{detail.kr}</h2><p lang="ja">{detail.jp}</p><p>{detail.store} · {detail.price || '가격 미확인'}</p>
      <p>{detail.desc}</p>
      {detail.region.length > 0 && <p>지역: {detail.region.join(' · ')}</p>}
      {detail.avail && <p>판매 정보: {detail.avail}</p>}{detail.storage && <p>보관: {detail.storage}</p>}
      {detail.serve && <p>용도: {detail.serve}</p>}{detail.korea && <p>반입: {detail.korea}</p>}
      {detail.why && <p>{detail.why}</p>}{detail.pros && <p>{detail.pros}</p>}{detail.cons && <p>{detail.cons}</p>}
      <p>첨부 자료의 설명이며 최신 정보와 사실 여부는 확인되지 않았어요.</p>
      {detail.src?.startsWith('https://') && <p><a href={detail.src} target="_blank" rel="noopener noreferrer">첨부 자료의 참고 링크 ↗</a></p>}
      <Button onClick={() => add(detail)} disabled={trip.shopping.some(x => x.text === detail.kr)}>사올 것에 담기</Button>
    </Modal>}
  </div>
}
