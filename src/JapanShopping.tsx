/**
 * @file JapanShopping.tsx — 첨부 일본 쇼핑 목록 (13개 대분류·sticky 2줄 필터)
 *
 * 역할: 13개 대분류(클래식·지역·편의점 브랜드·마트·돈키호테·KALDI·무인양품·LOFT·백화점)로 상품을 훑고,
 *       검색·지역·대분류 필터와 '담은 상품만 보기'로 좁힌 뒤 기존 사올 것 리스트에 담는다.
 * 원칙: 매장명 139개를 그대로 나열하지 않는다. 사진·가격·재고·반입 여부는 원자료이며 확인 범위는 접힌 안내에 둔다.
 * 의존성: `japan_shopping_products`(Supabase), 기존 공통 `SearchInput`·`PlaceList`·`PlaceCard`·`Modal`·`Button`.
 * 데이터 흐름: DB rows → Product[] → 필터 → 카드 → `trip.shopping` 추가(가격은 사용자가 확인 후 입력).
 */
import { useEffect, useMemo, useState } from 'react'
import { sharedRequest, type CacheEntry } from './lib/requestCache'
import { getSupabase } from './lib/supabase/client'
import type { Json } from './lib/database.types'
import { uid, type AppState, type Trip } from './logic'
import { Button, EmptyState, MoreButton, Modal, PlaceCard, PlaceList, SearchInput, Toast } from './ui'

type Product = { no: number; kr: string; jp: string; store: string; badge: string; group: string; price: string; desc: string; region: string[]; cat?: string; brand?: string; avail?: string; storage?: string; serve?: string; korea?: string; why?: string; pros?: string; cons?: string; src?: string }
function isProduct(value: Json): value is Product & { [key: string]: Json | undefined } {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  return typeof value.no === 'number' && ['kr', 'jp', 'store', 'badge', 'group', 'price', 'desc'].every(k => typeof value[k] === 'string') &&
    Array.isArray(value.region) && value.region.every(r => typeof r === 'string') &&
    ['cat', 'brand', 'avail', 'storage', 'serve', 'korea', 'why', 'pros', 'cons', 'src'].every(k => value[k] === undefined || typeof value[k] === 'string')
}
/** 13개 대분류. 값은 카탈로그의 `group` 키와 같다. */
const GROUPS = [
  ['classic', '클래식'], ['hokkaido', '홋카이도·삿포로'], ['kansai', '오사카·교토·나라'],
  ['seven', '세븐일레븐'], ['lawson', '로손'], ['family', '패밀리마트'], ['other_cvs', '기타 편의점'],
  ['super', '마트·슈퍼·식품'], ['donki', '돈키호테·드럭'], ['kaldi', 'KALDI'], ['muji', '무인양품'],
  ['loft3', 'LOFT·생활잡화'], ['dept', '백화점·지역한정'],
] as const
const excludedGoods = (p: Product) => /(캐릭터.{0,6}굿즈|피규어|봉제 마스코트|의류|티셔츠|전자제품|ぬいぐるみ|ティーシャツ|Ｔシャツ)/i.test(p.kr + ' ' + (p.cat ?? '') + ' ' + p.jp)
const photoOf = (p: Product) => `/convini/trend-${p.no}.jpg`
const isConvenience = (p: Product) => ['seven', 'lawson', 'family', 'other_cvs'].includes(p.group) || p.store.includes('세이코마트')

// 여행 홈의 편의점 미리보기와 전체 목록이 동시에 열려도 카탈로그 조회는 한 번만 한다(실패하면 캐시에서 빠져 재시도된다).
const productCache = new Map<string, CacheEntry<Product[]>>()
const fetchProducts = () => sharedRequest(productCache, 'all', 5 * 60_000, async () => {
  const { data: rows, error } = await getSupabase().from('japan_shopping_products').select('id,data').order('id').limit(1000)
  if (error || !rows || rows.some(row => !isProduct(row.data) || row.id !== row.data.no)) throw new Error('catalog unavailable')
  return rows.flatMap(row => isProduct(row.data) ? [row.data] : [])
})

export function JapanShopping({ trip, update, onBack, onOpenShopping, convenienceOnly = false, embedded = false, onOpenCatalog }: {
  trip: Trip; convenienceOnly?: boolean; embedded?: boolean; update: (fn: (s: AppState) => void) => void; onBack: () => void; onOpenShopping: () => void; onOpenCatalog?: () => void
}) {
  const [data, setData] = useState<Product[]>([])
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    setLoadStatus('loading')
    void (async () => {
      try {
        const products = await fetchProducts()
        if (active) { setData(products); setLoadStatus('ready') }
      } catch { if (active) setLoadStatus('error') }
    })()
    return () => { active = false }
  }, [retry])
  const regions = useMemo(() => [...new Set(data.flatMap(p => p.region))], [data])
  const counts = useMemo(() => {
    const shown = data.filter(p => !excludedGoods(p))
    return { all: shown.length, convenience: shown.filter(isConvenience).length }
  }, [data])
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('전체')
  const [group, setGroup] = useState('전체')
  const [limit, setLimit] = useState(30)
  const [savedOnly, setSavedOnly] = useState(false)
  const [detail, setDetail] = useState<Product | null>(null)
  const [notice, setNotice] = useState('')
  const results = useMemo(() => {
    const term = query.toLowerCase().replace(/\s/g, '')
    return data.filter(p => (!convenienceOnly || isConvenience(p)) && !excludedGoods(p) &&
      (region === '전체' || p.region.includes(region)) && (group === '전체' || p.group === group) &&
      (!savedOnly || trip.shopping.some(x => x.text === p.kr)) &&
      [p.kr, p.jp, p.store, p.badge, p.cat ?? '', p.brand ?? ''].some(v => v.toLowerCase().replace(/\s/g, '').includes(term)))
  }, [data, query, region, group, convenienceOnly, savedOnly, trip.shopping])
  const add = (p: Product) => {
    if (trip.shopping.some(x => x.text === p.kr)) { setNotice('이미 사올 것에 담긴 상품이에요.'); return }
    update(s => {
      const target = s.trips.find(t => t.id === trip.id)
      if (!target || target.shopping.some(x => x.text === p.kr)) return
      target.shopping.push({ id: uid(), text: p.kr, done: false, image: photoOf(p), memo: `일본어: ${p.jp}` })
    })
    setNotice('사올 것에 담았어요. 가격은 확인 후 입력해 주세요.')
  }
  const resetLimit = () => setLimit(30)
  return <div className="cv-guide">
    {embedded ? <header className="cv-shelf-head">
      <div><span className="cv-kicker">첨부 자료</span><h3 id="attached-convenience-title">추가한 편의점 상품</h3><p>제공받은 상품 · 가격과 판매 여부는 확인이 필요해요.</p></div>
      {onOpenCatalog && <button type="button" className="link" onClick={onOpenCatalog}>전체보기 {results.length} <span aria-hidden="true">→</span></button>}
    </header> : <header className="cv-guide-head">
      <button type="button" className="link cv-back" onClick={onBack}>← 여행 홈</button>
      <div className="cv-guide-title"><h1>{convenienceOnly ? '편의점 상품' : '일본 쇼핑 목록'}</h1>
        {/* 같은 카탈로그(모집단)의 필터 뷰임을 화면마다 같은 숫자로 보여 준다. */}
        <p>{convenienceOnly ? `편의점 ${counts.convenience}개 · 전체 ${counts.all}개 중` : `전체 ${counts.all}개 · 편의점 ${counts.convenience}개 · 13개 대분류`}</p></div>
      <Button className="cv-shopping-link" onClick={onOpenShopping}>사올 것 {trip.shopping.length}</Button>
    </header>}
    <details className="cv-guide-note">
      <summary>정보 출처와 확인 범위</summary>
      <p>첨부 자료를 정리한 목록이에요. 의류·전자제품·캐릭터 굿즈는 제외했고, 가격·재고·한국 반입 가능 여부는 구매 전에 직접 확인해 주세요.</p>
      <p>사진: 첨부 자료 · 출처와 이용 권한 미확인</p>
    </details>
    {notice && <Toast onClose={() => setNotice('')}>{notice}</Toast>}
    {/* 검색 + 지역 + 대분류 + 담은 것만: 모바일에서 2줄 이내로 고정한다. */}
    {!embedded && <div className="cv-shop-sticky">
      <SearchInput wrapperClassName="cv-shop-search" label="쇼핑 상품 검색" value={query} onChange={e => { setQuery(e.target.value); resetLimit() }} onClear={() => { setQuery(''); resetLimit() }} placeholder="상품명이나 매장 검색" />
      <div className="cv-shop-filters">
        <select aria-label="지역" value={region} onChange={e => { setRegion(e.target.value); resetLimit() }}>
          <option>전체</option>{regions.map(r => <option key={r}>{r}</option>)}
        </select>
        <select aria-label="매장 대분류" value={group} onChange={e => { setGroup(e.target.value); resetLimit() }}>
          <option value="전체">전체</option>{GROUPS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className={'cv-saved-toggle' + (savedOnly ? ' on' : '')} aria-pressed={savedOnly}
          onClick={() => { setSavedOnly(value => !value); resetLimit() }}>담은 상품만 보기</button>
      </div>
    </div>}
    {loadStatus === 'loading' && <p role="status">상품을 불러오는 중…</p>}
    {loadStatus === 'error' && <EmptyState title="상품을 불러오지 못했어요." description="잠시 후 다시 시도해 주세요." action={<Button onClick={() => setRetry(n => n + 1)}>다시 시도</Button>} />}
    {loadStatus === 'ready' && <p role="status">{results.length}개 상품</p>}
    {loadStatus === 'ready' && (results.length
      ? <PlaceList label="쇼핑 상품">{results.slice(0, embedded ? 4 : limit).map(p => <PlaceCard key={p.no} media={<img src={photoOf(p)} alt="" loading="lazy" />} title={p.kr} meta={`${p.badge} · ${p.price || '가격 미확인'}`} description={p.jp} onOpen={() => setDetail(p)} action={<Button onClick={() => add(p)} disabled={trip.shopping.some(x => x.text === p.kr)}>{trip.shopping.some(x => x.text === p.kr) ? '담음' : '사올 것 담기'}</Button>} />)}</PlaceList>
      : <EmptyState title={savedOnly ? '아직 담은 상품이 없어요.' : '조건에 맞는 상품이 없어요.'} description={savedOnly ? '마음에 드는 상품을 사올 것에 담아 보세요.' : undefined} />)}
    {!embedded && limit < results.length && <MoreButton onMore={() => setLimit(n => n + 30)}>더 보기</MoreButton>}
    {detail && <Modal label={`${detail.kr} 상세`} onClose={() => setDetail(null)}>
      <div className="cv-photo cv-photo-lg"><img src={photoOf(detail)} alt={`${detail.kr} 상품 사진`} /></div>
      <h2>{detail.kr}</h2><p lang="ja">{detail.jp}</p><p>{detail.store} · {detail.price || '가격 미확인'}</p>
      <p>{detail.desc}</p>
      {detail.region.length > 0 && <p>지역: {detail.region.join(' · ')}</p>}
      {detail.avail && <p>판매 정보: {detail.avail}</p>}{detail.storage && <p>보관: {detail.storage}</p>}
      {detail.serve && <p>용도: {detail.serve}</p>}{detail.korea && <p>반입: {detail.korea}</p>}
      {detail.why && <p>{detail.why}</p>}{detail.pros && <p>{detail.pros}</p>}{detail.cons && <p>{detail.cons}</p>}
      <details className="cv-guide-note">
        <summary>정보 출처</summary>
        <p>첨부 자료의 설명이며 최신 정보와 사실 여부는 확인되지 않았어요. 사진 출처·이용 권한도 미확인입니다.</p>
        {detail.src?.startsWith('https://') && <p><a href={detail.src} target="_blank" rel="noopener noreferrer">첨부 자료의 참고 링크 ↗</a></p>}
      </details>
      <Button onClick={() => add(detail)} disabled={trip.shopping.some(x => x.text === detail.kr)}>사올 것 담기</Button>
    </Modal>}
  </div>
}
