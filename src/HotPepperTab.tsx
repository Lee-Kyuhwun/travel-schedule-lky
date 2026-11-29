/**
 * @file HotPepper.tsx — 장소 탐색 시트의 Hot Pepper 실시간 맛집 탭
 *
 * 역할: 지도 중심 주변의 Hot Pepper 가게를 보여주고, 키워드로 다시 조회한다.
 *       결과에는 저장·일정 추가 버튼을 두지 않는다(제3자 DB 복제 저장 금지).
 * 의존성: `hotpepper.ts`(타입·서버 프록시 호출), `Sheet.tsx`(탭 컨테이너).
 * 데이터 흐름: 탭 열림 → search('') → 서버 프록시 → 목록. 검색어 제출 → search(keyword).
 * Java 대응: 외부 API 조회 결과를 보여주는 읽기 전용 뷰 + 검색 폼.
 * 정책: 출처 표기(`Powered by ホットペッパーグルメ Webサービス`)와 사진 출처
 *       (`画像提供：ホットペッパー グルメ`)를 반드시 함께 보여준다. 평점·리뷰는 제공하지 않는다.
 */

import { useEffect, useState, type FormEvent } from 'react'
import { HotPepperError, hotPepperMapUrl, type HotPepperResult, type HotPepperShop } from './hotpepper'
import { displayShop } from './jaKo'
import { useKoName } from './placeName'
import { copyText } from './copy'

type State = {
  status: 'loading' | 'ok' | 'empty' | 'error' | 'setup'
  items: HotPepperShop[]
  total: number
  message?: string
}

function toState(data: HotPepperResult): State {
  return { status: data.shops.length ? 'ok' : 'empty', items: data.shops, total: data.total }
}

function toError(e: unknown): State {
  if (e instanceof HotPepperError && e.code === 'not_configured') {
    return { status: 'setup', items: [], total: 0, message: e.message }
  }
  return { status: 'error', items: [], total: 0, message: e instanceof Error ? e.message : 'Hot Pepper 정보를 불러오지 못했어요.' }
}

/** Hot Pepper 결과 한 건. 외부 링크와 출처만 제공하고 저장 동작은 없다. */
function ShopCard({ shop }: { shop: HotPepperShop }) {
  const mapUrl = hotPepperMapUrl(shop)
  const view = displayShop(shop)
  const fallback = useKoName(view.nameKo ? undefined : shop.name)
  const name = view.nameKo || fallback || shop.name
  // 사진이 없거나 로딩에 실패하면 이미지 영역을 렌더하지 않는다(기본 타일·깨진 아이콘 금지).
  const [noPhoto, setNoPhoto] = useState(false)
  const [copied, setCopied] = useState(false)
  return (
    <li className="hp-card">
      {shop.photo && !noPhoto && (
        <img className="hp-photo" src={shop.photo} alt={`${name} 사진`} loading="lazy" onError={() => setNoPhoto(true)} />
      )}
      <div className="hp-body">
        <b>{name}</b>
        {view.nameJa && view.nameJa !== name && (
          <small lang="ja">
            {view.nameJa}{' '}
            <button type="button" className="link" aria-label={`일본어 원문 복사: ${view.nameJa}`}
              onClick={() => { void copyText(view.nameJa).then(ok => { if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1500) } }) }}>
              {copied ? '복사됨' : '복사'}
            </button>
          </small>
        )}
        {(view.cuisine || view.area || view.budget) && (
          <small>{[view.cuisine, view.area, view.budget].filter(Boolean).join(' · ')}</small>
        )}
        {view.summary && <small className="hp-catch">{view.summary}</small>}
        {view.hours && <small>영업시간: {view.hours}</small>}
        {view.close && <small>휴무: {view.close}</small>}
        <span className="pcard-links">
          {shop.url && <a className="link" href={shop.url} target="_blank" rel="noreferrer">Hot Pepper에서 보기</a>}
          {mapUrl && <a className="link" href={mapUrl} target="_blank" rel="noreferrer">지도에서 보기</a>}
        </span>
      </div>
    </li>
  )
}

export function HotPepperTab({ search }: { search: (keyword: string) => Promise<HotPepperResult> }) {
  const [keyword, setKeyword] = useState('')
  const [state, setState] = useState<State>({ status: 'loading', items: [], total: 0 })

  // 탭을 열면 키워드 없이 주변 추천을 먼저 보여준다.
  useEffect(() => {
    let alive = true
    setState({ status: 'loading', items: [], total: 0 })
    search('')
      .then(data => {
        if (!alive) return
        setState(toState(data))
      })
      .catch((e: unknown) => {
        if (!alive) return
        setState(toError(e))
      })
    return () => { alive = false }
  }, [search])

  const load = async (q: string) => {
    setState({ status: 'loading', items: [], total: 0 })
    try {
      setState(toState(await search(q)))
    } catch (e) {
      setState(toError(e))
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void load(keyword.trim())
  }

  return (
    <>
      <div className="hp-head">
        <p className="hint"><b>Hot Pepper</b> · 지도 중심 주변 · 저장되지 않는 실시간 조회</p>
        <form className="hp-search" onSubmit={submit}>
          <input
            value={keyword}
            onChange={e => setKeyword(e.target.value)}
            maxLength={80}
            placeholder="일본어 키워드 (예: ラーメン, 寿司)"
            aria-label="Hot Pepper 검색어"
          />
          <button className="btn" disabled={state.status === 'loading'}>찾기</button>
        </form>
      </div>

      {state.status === 'loading' && <p className="empty" role="status">Hot Pepper 맛집을 불러오는 중…</p>}
      {state.status === 'setup' && (
        <div className="empty">
          <p>Hot Pepper API 키가 설정되지 않았어요.</p>
          <p className="hint">서버 환경변수 <code>HOTPEPPER_API_KEY</code>를 추가하면 사용할 수 있어요.</p>
          <a className="link" href="https://webservice.recruit.co.jp/register" target="_blank" rel="noreferrer">Hot Pepper API 키 발급</a>
        </div>
      )}
      {state.status === 'error' && (
        <div className="empty" role="alert">
          <p className="error">{state.message || 'Hot Pepper 정보를 불러오지 못했어요.'}</p>
          <button type="button" className="btn" onClick={() => void load(keyword.trim())}>다시 시도</button>
        </div>
      )}
      {state.status === 'empty' && (
        <p className="empty">이 주변에서 Hot Pepper 결과를 찾지 못했어요. 일본 지역에서만 검색되고, 지도를 옮긴 뒤 다시 찾아보세요.</p>
      )}
      {state.status === 'ok' && (
        <>
          <p className="hint"><b>{state.total.toLocaleString()}</b>곳 중 {state.items.length}곳 표시 · 영업시간은 가게 사정에 따라 달라질 수 있어요</p>
          <ul className="list hp-list">{state.items.map(s => <ShopCard key={s.id} shop={s} />)}</ul>
          <div className="hp-credit">
            <span>Powered by <a href="https://webservice.recruit.co.jp/" target="_blank" rel="noreferrer">ホットペッパーグルメ Webサービス</a></span>
            {state.items.some(s => s.photo) && <span>画像提供：ホットペッパー グルメ</span>}
          </div>
        </>
      )}
    </>
  )
}
