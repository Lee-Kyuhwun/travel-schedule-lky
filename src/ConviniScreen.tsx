/**
 * @file Convini.tsx — 여행 홈의 일본 편의점 추천과 전체 도감 화면
 *
 * 역할: 공식 페이지에서 확인한 편집 상품을 사진 카드로 보여주고, 검색·브랜드/카테고리 필터·정렬,
 *       상세(일본어명 복사·원본 링크), 사올 것 리스트 추가까지 한 흐름으로 연결한다.
 * 데이터: `convini.ts`의 정적 카탈로그만 쓴다. 접속할 때 외부 상품 API를 부르지 않는다.
 * 의존성: `logic.ts`(Trip/ShopItem), `convini.ts`, `copy.ts`, `Cover.tsx`(아이콘).
 * Java 대응: 상품 목록 화면 + 상세 dialog + 장바구니 변환 서비스. 카탈로그는 코드에 있는 불변 데이터다.
 */

import { useEffect, useRef, useState } from 'react'
import { copyText } from './copy'
import type { AppState, Trip } from './logic'
import { I, Icon } from './Cover'
import {
  BRAND_LABEL, CONVINI_BRANDS, CONVINI_CATEGORIES, CONVINI_CHECKED_AT, CONVINI_PRODUCTS, CONVINI_THEMES,
  SALE_LABEL, STORAGE_LABEL, USE_FOR_LABEL, appendProduct, brandCount, categoryOf, defaultUseFor,
  filterProducts, hasPopularRanking, isProductInShopping, krwOf, netProductPrice, readFx, releaseText,
  shopItemOf, writeFx,
  type ConviniBrand, type ConviniCategory, type ConviniProduct, type ConviniSort, type ConviniTheme, type ShopUse,
} from './convini'

type Update = (fn: (s: AppState) => void) => void

const SOURCES = [
  { label: '영맛살 편의점 도감 (외부)', url: 'https://convini.youngmatsal.workers.dev/' },
  { label: '트리플 편의점 가이드 (외부)', url: 'https://triple.guide/articles/f18c1004-3ae6-40fa-bd87-6bb77c85774a' },
  { label: '세븐일레븐 간사이 신상품', url: 'https://www.sej.co.jp/products/a/thisweek/area/kinki/' },
  { label: '로손 신상품', url: 'https://www.lawson.co.jp/recommend/new/' },
  { label: '패밀리마트 신상품', url: 'https://www.family.co.jp/goods/newgoods.html' },
]

const yen = (n: number) => `¥${Math.round(n).toLocaleString('ko-KR')}`
const won = (n: number) => `₩${Math.round(n).toLocaleString('ko-KR')}`

/** 이미지가 없거나 깨지면 영역 자체를 그리지 않는다. */
function ProductPhoto({ product, large = false }: { product: ConviniProduct; large?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (!product.photo || broken) return null
  return (
    <div className={large ? 'cv-photo cv-photo-lg' : 'cv-photo'}>
      <img src={product.photo} alt={`${product.ko} 상품 사진`} loading={large ? 'eager' : 'lazy'} onError={() => setBroken(true)} />
    </div>
  )
}

function Badge({ product }: { product: ConviniProduct }) {
  return (
    <span className={`cv-brand cv-brand-${product.brand}`}>
      {BRAND_LABEL[product.brand]}
    </span>
  )
}

/** 카드 한 장. 사진·이름·가격·담기 버튼을 한눈에 배치한다. */
function ProductCard({ product, trip, onOpen, onQuickAdd }: {
  product: ConviniProduct
  trip: Trip
  onOpen: () => void
  onQuickAdd: () => void
}) {
  const added = isProductInShopping(trip.shopping, product)
  const net = netProductPrice(product)
  return (
    <article className="cv-card">
      <button type="button" className="cv-card-open" onClick={onOpen} aria-label={`${product.ko} 상세 보기`}>
        <ProductPhoto product={product} />
        <div className="cv-card-body">
          <div className="cv-card-meta"><Badge product={product} /><span>{categoryOf(product.category)?.label}</span></div>
          <h4>{product.ko}</h4>
          <p className="cv-ja" lang="ja">{product.ja}</p>
          <div className="cv-price">
            {product.price != null ? <><b>{yen(product.price)}</b>{net != null && net !== product.price && <small>세전 {yen(net)}</small>}</> : <span className="cv-price-unknown">가격 미확인</span>}
          </div>
        </div>
      </button>
      <div className="cv-card-actions">
        <button type="button" className={'cv-add' + (added ? ' on' : '')} aria-pressed={added} onClick={onQuickAdd} disabled={added}>
          <Icon d={added ? I.check : I.plus} size={16} />{added ? '담음' : '담기'}
        </button>
        <button type="button" className="cv-detail" onClick={onOpen}>상세</button>
      </div>
    </article>
  )
}

function ThemeShelf({ theme, trip, onOpenProduct, onQuickAdd, onSeeAll }: {
  theme: ConviniTheme
  trip: Trip
  onOpenProduct: (p: ConviniProduct) => void
  onQuickAdd: (p: ConviniProduct) => void
  onSeeAll: (theme: ConviniTheme) => void
}) {
  const meta = CONVINI_THEMES.find(t => t.id === theme)!
  const all = filterProducts({ theme })
  const shown = all.slice(0, 4)
  if (!shown.length) return null
  return (
    <section className="cv-shelf" aria-labelledby={`cv-shelf-${theme}`}>
      <header className="cv-shelf-head">
        <div>
          <span className="cv-kicker">일본 편의점 도감</span>
          <h3 id={`cv-shelf-${theme}`}>{meta.label}</h3>
          <p>{meta.note}</p>
        </div>
        <button type="button" className="link" onClick={() => onSeeAll(theme)}>전체보기 {all.length} <span aria-hidden="true">→</span></button>
      </header>
      <div className="cv-rail">
        {shown.map(p => <ProductCard key={p.id} product={p} trip={trip} onOpen={() => onOpenProduct(p)} onQuickAdd={() => onQuickAdd(p)} />)}
      </div>
    </section>
  )
}

/** 여행 홈에 들어가는 6개 콘텐츠 묶음. */
export function ConviniHome({ trip, update, onOpenGuide, onOpenShopping }: {
  trip: Trip
  update: Update
  onOpenGuide: (theme?: ConviniTheme, brand?: ConviniBrand) => void
  onOpenShopping: () => void
}) {
  const [detail, setDetail] = useState<ConviniProduct | null>(null)
  const [notice, setNotice] = useState('')
  const add = (p: ConviniProduct) => {
    if (isProductInShopping(trip.shopping, p)) {
      setNotice(`‘${p.ko}’은 이미 사올 것에 담겨 있어요.`)
      return
    }
    update(s => {
      const t = s.trips.find(x => x.id === trip.id)
      if (!t) return
      appendProduct(t, p, defaultUseFor(p))
    })
    setNotice(`‘${p.ko}’을(를) ${USE_FOR_LABEL[defaultUseFor(p)]} 목록에 담았어요.`)
  }
  return (
    <section className="cv-home" aria-labelledby="cv-home-title">
      <div className="cv-home-head">
        <div>
          <span className="cv-kicker">오사카 · 교토 · 나라</span>
          <h2 id="cv-home-title">일본 편의점, 뭐부터 사 볼까?</h2>
          <p>공식 상품 페이지에서 확인한 {CONVINI_PRODUCTS.length}개를 골랐어요. 세븐일레븐·패밀리마트·로손·미니스톱을 한 화면에서 비교해 보세요.</p>
        </div>
        <div className="cv-home-actions">
          <button type="button" className="btn strong" onClick={() => onOpenGuide()}>전체 상품 보기</button>
          <button type="button" className="btn" onClick={onOpenShopping}>내 사올 것 {trip.shopping.length}</button>
        </div>
      </div>

      {notice && <p className="cv-notice" role="status">{notice}<button type="button" className="link" onClick={() => setNotice('')}>닫기</button></p>}

      <div className="cv-shelves">
        {CONVINI_THEMES.map(theme => (
          <ThemeShelf key={theme.id} theme={theme.id} trip={trip} onOpenProduct={setDetail} onQuickAdd={add} onSeeAll={t => onOpenGuide(t)} />
        ))}
      </div>

      <section className="cv-brands" aria-labelledby="cv-brands-title">
        <header className="cv-shelf-head">
          <div>
            <span className="cv-kicker">브랜드별 추천</span>
            <h3 id="cv-brands-title">들르는 편의점부터 정해 보세요</h3>
            <p>브랜드를 고르면 그 체인의 상품만 모아 보여드려요.</p>
          </div>
        </header>
        <div className="cv-brand-grid">
          {CONVINI_BRANDS.map(b => (
            <button key={b.id} type="button" className={`cv-brand-card cv-brand-card-${b.id}`} onClick={() => onOpenGuide(undefined, b.id)}>
              <b>{b.label}</b>
              <span>{brandCount(b.id)}개 상품</span>
              <span aria-hidden="true">→</span>
            </button>
          ))}
        </div>
      </section>

      <details className="cv-method">
        <summary>상품 정보와 사진은 어디서 가져왔나요?</summary>
        <p>공식 브랜드 페이지의 상품명·가격·판매 지역·출시일만 확인해 직접 정리했고, 설명과 추천 이유는 새로 썼어요. 상품 사진은 Wikimedia Commons에서 CC0·CC BY-SA로 공개된 실제 사진만 사용했고 상세에 출처를 표시합니다.</p>
        <p>영맛살 편의점 도감은 공개 API가 있지만 사이트에 API 이용약관·라이선스·재사용 허가가 없어 데이터와 사진을 복제·연동하지 않았어요. 공식 사이트도 iframe 임베드가 차단되어 있어 새 탭 링크로 연결합니다.</p>
        <p>매장별 실시간 재고와 현재 판매 여부는 확인할 수 없어 표시하지 않아요. 공식 인기 순위도 확인된 자료가 없어 인기순을 만들지 않았고, SNS 픽은 인기 순위가 아니라 상품 구성으로 고른 에디터 선택입니다.</p>
        <div className="cv-source-links">
          {SOURCES.map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.label} ↗</a>)}
        </div>
      </details>

      {detail && <ProductDialog product={detail} trip={trip} update={update} onClose={() => setDetail(null)} onOpenShopping={onOpenShopping} />}
    </section>
  )
}

/** 전체 도감. 검색·필터·정렬과 상세를 제공한다. */
export function ConviniGuide({ trip, update, initialTheme, initialBrand, onBack, onOpenShopping }: {
  trip: Trip
  update: Update
  initialTheme?: ConviniTheme
  initialBrand?: ConviniBrand
  onBack: () => void
  onOpenShopping: () => void
}) {
  const [query, setQuery] = useState('')
  const [brand, setBrand] = useState<ConviniBrand | 'all'>(initialBrand ?? 'all')
  const [category, setCategory] = useState<ConviniCategory | 'all'>('all')
  const [theme, setTheme] = useState<ConviniTheme | 'all'>(initialTheme ?? 'all')
  const [limited, setLimited] = useState(false)
  const [sort, setSort] = useState<ConviniSort>('new')
  const [detail, setDetail] = useState<ConviniProduct | null>(null)
  const [notice, setNotice] = useState('')
  const [fx, setFx] = useState(readFx)
  const popular = hasPopularRanking()
  const results = filterProducts({ query, brand, category, theme, limited, sort })
  const shown = results.length

  useEffect(() => { scrollTo(0, 0) }, [])
  const setRate = (v: string) => { setFx(v); writeFx(v) }
  const clear = () => { setQuery(''); setBrand('all'); setCategory('all'); setTheme('all'); setLimited(false); setSort('new') }
  const add = (p: ConviniProduct) => {
    if (isProductInShopping(trip.shopping, p)) {
      setNotice(`‘${p.ko}’은 이미 사올 것에 담겨 있어요.`)
      return
    }
    update(s => {
      const t = s.trips.find(x => x.id === trip.id)
      if (!t) return
      appendProduct(t, p, defaultUseFor(p))
    })
    setNotice(`‘${p.ko}’을(를) 사올 것에 담았어요. 수량과 메모는 리스트에서 고칠 수 있어요.`)
  }
  return (
    <div className="cv-guide">
      <header className="cv-guide-head">
        <button type="button" className="link cv-back" onClick={onBack}><Icon d={I.back} size={16} />여행 홈</button>
        <div className="cv-guide-title">
          <span className="cv-kicker">일본 편의점 도감</span>
          <h1>사기 전에, 한 번에 비교해요</h1>
          <p>{CONVINI_PRODUCTS.length}개 상품 · 공식 페이지 확인일 {CONVINI_CHECKED_AT.replaceAll('-', '.')} · 매장 재고는 확인하지 않음</p>
        </div>
        <button type="button" className="btn strong cv-shopping-link" onClick={onOpenShopping}>내 사올 것 {trip.shopping.length}</button>
      </header>

      {notice && <p className="cv-notice" role="status">{notice}<button type="button" className="link" onClick={() => setNotice('')}>닫기</button><button type="button" className="link" onClick={onOpenShopping}>리스트 열기</button></p>}

      <div className="cv-toolbar">
        <div className="cv-search">
          <Icon d={I.search} size={18} />
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="한국어 또는 일본어 상품명으로 찾기" aria-label="편의점 상품 검색" />
          {query && <button type="button" className="cv-clear" onClick={() => setQuery('')} aria-label="검색어 지우기"><Icon d={I.close} size={16} /></button>}
        </div>
        <div className="cv-fx">
          <label htmlFor="cv-fx-rate">100엔 =</label>
          <input id="cv-fx-rate" type="number" min="0" step="0.01" inputMode="decimal" value={fx} onChange={e => setRate(e.target.value)} placeholder="환율" />
          <span>원</span>
        </div>
      </div>

      <div className="cv-theme-row" role="group" aria-label="테마">
        <button type="button" className={theme === 'all' ? 'on' : ''} aria-pressed={theme === 'all'} onClick={() => setTheme('all')}>전체</button>
        {CONVINI_THEMES.map(t => <button key={t.id} type="button" className={theme === t.id ? 'on' : ''} aria-pressed={theme === t.id} onClick={() => setTheme(t.id)}>{t.label}</button>)}
      </div>

      <div className="cv-filter-block">
        <div className="cv-filter-line">
          <span className="cv-filter-label">브랜드</span>
          <div className="cv-chips" role="group" aria-label="브랜드 필터">
            <button type="button" className={brand === 'all' ? 'on' : ''} aria-pressed={brand === 'all'} onClick={() => setBrand('all')}>전체</button>
            {CONVINI_BRANDS.map(b => <button key={b.id} type="button" className={brand === b.id ? 'on' : ''} aria-pressed={brand === b.id} onClick={() => setBrand(b.id)}>{b.short}</button>)}
          </div>
        </div>
        <div className="cv-filter-line">
          <span className="cv-filter-label">카테고리</span>
          <select value={category} onChange={e => setCategory(e.target.value as ConviniCategory | 'all')} aria-label="카테고리 필터">
            <option value="all">전체 카테고리</option>
            {CONVINI_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
          <button type="button" className={'cv-limit' + (limited ? ' on' : '')} aria-pressed={limited} onClick={() => setLimited(v => !v)}>한정·지역 한정만</button>
          <button type="button" className="link cv-reset" onClick={clear}>필터 초기화</button>
        </div>
      </div>

      <div className="cv-sort-row">
        <span>{shown}개 상품</span>
        <div className="cv-chips" role="group" aria-label="정렬">
          <button type="button" className={sort === 'new' ? 'on' : ''} aria-pressed={sort === 'new'} onClick={() => setSort('new')}>신상품순</button>
          <button type="button" className={sort === 'price-asc' || sort === 'price-desc' ? 'on' : ''} aria-pressed={sort === 'price-asc' || sort === 'price-desc'} onClick={() => setSort(sort === 'price-asc' ? 'price-desc' : 'price-asc')}>가격순 {sort === 'price-desc' ? '↓' : '↑'}</button>
          <button type="button" className={sort === 'name' ? 'on' : ''} aria-pressed={sort === 'name'} onClick={() => setSort('name')}>이름순</button>
          {popular && <button type="button" className={sort === 'popular' ? 'on' : ''} aria-pressed={sort === 'popular'} onClick={() => setSort('popular')}>인기순</button>}
        </div>
      </div>

      {results.length ? (
        <div className="cv-grid">
          {results.map(p => <ProductCard key={p.id} product={p} trip={trip} onOpen={() => setDetail(p)} onQuickAdd={() => add(p)} />)}
        </div>
      ) : (
        <div className="cv-empty">
          <p>조건에 맞는 상품이 없어요.</p>
          <button type="button" className="btn" onClick={clear}>필터 초기화</button>
        </div>
      )}

      <section className="cv-guide-method">
        <h2>확인한 정보와 확인하지 못한 정보</h2>
        <p>판매 상태는 공식 상품 페이지에 판매 상품으로 표시된 경우에만 ‘판매 중’으로 적었고, 12월 1일처럼 출시일이 미래인 상품은 ‘출시 예정’으로 구분했어요. 매장별 재고·실시간 판매 여부는 공식 페이지에서 확인할 수 없어 표시하지 않습니다.</p>
        <p>가격은 공식 표시가(세금 포함)를 1엔 단위로 반올림했고, 원화는 직접 입력한 환율로만 계산합니다. 면세는 매장과 상품 조건이 확인되지 않아 자동으로 적용하지 않습니다. 사올 것 리스트에서 매장·구매일·면세 가능 여부를 직접 확인해 주세요.</p>
        <p>사진이 없는 상품은 이미지 영역을 만들지 않았고, 사진이 깨지면 자동으로 숨깁니다. 사진 출처와 라이선스는 각 상품 상세에 표시합니다.</p>
        <div className="cv-source-links">
          {SOURCES.map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer">{s.label} ↗</a>)}
        </div>
      </section>

      {detail && <ProductDialog product={detail} trip={trip} update={update} onClose={() => setDetail(null)} onOpenShopping={onOpenShopping} />}
      <div className="cv-guide-bottom">
        <button type="button" className="btn" onClick={onBack}><Icon d={I.back} size={16} />여행 홈으로</button>
        <button type="button" className="btn strong" onClick={onOpenShopping}>사올 것 리스트 열기</button>
      </div>
    </div>
  )
}

/** 상품 상세 dialog: 사진·가격·메타데이터·복사·원본 링크·사올 것 추가. */
function ProductDialog({ product, trip, update, onClose, onOpenShopping }: {
  product: ConviniProduct
  trip: Trip
  update: Update
  onClose: () => void
  onOpenShopping: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [useFor, setUseFor] = useState<ShopUse>(defaultUseFor(product))
  const [qty, setQty] = useState('1')
  const [memo, setMemo] = useState('')
  const [copyMsg, setCopyMsg] = useState('')
  const [fx] = useState(readFx)
  const [added, setAdded] = useState(false)
  const already = added || isProductInShopping(trip.shopping, product)
  const net = netProductPrice(product)
  const krw = product.price != null ? krwOf(product.price, fx) : null

  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => { if (d?.open) d.close() }
  }, [])

  const copyJa = async () => {
    const ok = await copyText(product.ja)
    setCopyMsg(ok ? '일본어 상품명을 복사했어요.' : '복사하지 못했어요. 이름을 길게 눌러 선택해 주세요.')
  }
  const add = () => {
    if (isProductInShopping(trip.shopping, product)) { setAdded(true); return }
    update(s => {
      const t = s.trips.find(x => x.id === trip.id)
      if (!t) return
      if (isProductInShopping(t.shopping, product)) return
      const item = shopItemOf(product, useFor)
      const n = Math.min(Math.max(Math.round(Number(qty) || 1), 1), 999)
      if (n > 1) item.qty = n
      if (memo.trim()) item.memo = memo.trim()
      t.shopping.push(item)
    })
    setAdded(true)
  }

  return (
    <dialog ref={ref} className="cv-dialog" aria-label={`${product.ko} 상세`}
      onCancel={e => { e.preventDefault(); onClose() }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cv-dialog-body">
        <button type="button" className="icon cv-dialog-close" aria-label="닫기" onClick={onClose}><Icon d={I.close} /></button>
        <ProductPhoto product={product} large />
        <div className="cv-dialog-head">
          <div className="cv-card-meta"><Badge product={product} /><span>{categoryOf(product.category)?.label}</span></div>
          <h2>{product.ko}</h2>
          <p className="cv-ja" lang="ja">{product.ja}</p>
          <button type="button" className="btn cv-copy" onClick={() => void copyJa()}><Icon d={I.copy} size={16} />일본어 상품명 복사</button>
          {copyMsg && <p className="hint" role="status">{copyMsg}</p>}
        </div>

        <div className="cv-dialog-price">
          {product.price != null ? <><b>{yen(product.price)}</b><span>세금 포함</span>{net != null && net !== product.price && <small>세전 약 {yen(net)}</small>}{krw != null && <small>≈ {won(krw)}</small>}</> : <><b>가격 미확인</b><small>공식 페이지에 가격 표기가 없어요.</small></>}
        </div>

        <p className="cv-desc">{product.description}</p>
        <p className="cv-reason"><b>추천 이유</b> {product.reason}</p>

        <dl className="cv-meta">
          <div><dt>판매 편의점</dt><dd>{BRAND_LABEL[product.brand]}</dd></div>
          <div><dt>출시일</dt><dd>{releaseText(product)}</dd></div>
          <div><dt>판매 지역</dt><dd>{product.area ?? '공식 페이지에 표기 없음'}</dd></div>
          <div><dt>한정 여부</dt><dd>{product.limited ? product.limitedNote ?? '한정' : '한정 표기 없음'}</dd></div>
          <div><dt>보관</dt><dd>{STORAGE_LABEL[product.storage]}</dd></div>
          <div><dt>판매 상태</dt><dd>{SALE_LABEL[product.sale]}<br /><small>매장별 재고는 확인하지 않음</small></dd></div>
          <div><dt>정보 확인일</dt><dd>{product.checkedAt.replaceAll('-', '.')}</dd></div>
        </dl>

        {product.photo && <p className="cv-credit">{product.photoCredit}{product.photoNote && <> · {product.photoNote}</>}</p>}

        <div className="cv-add-box">
          <h3>사올 것에 담기</h3>
          <div className="cv-use-toggle" role="group" aria-label="사용 목적">
            {(['eat', 'bring'] as const).map(k => <button key={k} type="button" className={useFor === k ? 'on' : ''} aria-pressed={useFor === k} onClick={() => setUseFor(k)}>{USE_FOR_LABEL[k]}</button>)}
          </div>
          <div className="cv-add-fields">
            <label>수량<input type="number" min="1" max="999" value={qty} onChange={e => setQty(e.target.value)} /></label>
            <label>메모<input value={memo} onChange={e => setMemo(e.target.value)} maxLength={1000} placeholder="색상·요청 사항 (선택)" /></label>
          </div>
          <p className="hint">일본어 상품명과 원본 링크도 함께 저장돼요. 면세는 매장·상품 조건을 확인한 뒤 리스트에서 직접 설정해 주세요.</p>
          <div className="cv-dialog-actions">
            <button type="button" className="btn primary" onClick={add} disabled={already}>{already ? '이미 담았어요' : '사올 것에 담기'}</button>
            <button type="button" className="btn" onClick={onOpenShopping}>사올 것 리스트 열기</button>
          </div>
          {already && <p className="hint">같은 상품은 중복으로 담지 않아요. 리스트에서 수량·메모를 수정할 수 있어요.</p>}
        </div>

        <a className="cv-source" href={product.sourceUrl} target="_blank" rel="noreferrer">{product.sourceLabel}에서 원본 보기 ↗</a>
      </div>
    </dialog>
  )
}
