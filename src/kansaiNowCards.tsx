import { useEffect, useState } from 'react'
import { CAT_ICON, Icon } from './Cover'

/** 사용자가 넣은 간사이 패키지에서 만든 NOW 후보. buzz=화제도 상위, fresh=🆕 신규 명소, rising=🔥 SNS 급상승 */
export type NowItem = { k: string; ko: string; ja: string; area?: string; cat?: string; why?: string; buzz?: number; photo?: string; url?: string; sns?: boolean; l?: string; lat?: number; lng?: number }
export type NowKind = 'buzz' | 'fresh' | 'rising' | 'night' | 'korean' | 'cafe' | 'dessert' | 'tamnik'

/** 데이터(약 100KB)는 NOW 가 처음 그려질 때 동적 import 한다. */
export function useKansaiNow(city: string) {
  const [data, setData] = useState<Record<NowKind, NowItem[]> | null>(null)
  useEffect(() => {
    let on = true
    setData(null)
    void import('./kansaiNow.json').then(m => { if (on) setData(((m.default ?? m) as Record<string, Record<NowKind, NowItem[]>>)[city] ?? null) }, () => { if (on) setData(null) })
    return () => { on = false }
  }, [city])
  return data
}

/** 첨부 자료 카드: 정사각형 사진 → 이름(장소 검색) → 원어 → 지역·분류 → 한 줄 이유 → 원본 링크 */
/** onOpen 이 있고 좌표가 있으면 이름을 눌러 바로 상세를 연다. 좌표 없는 맛집은 장소 검색으로 찾는다. */
export function NowCard({ x, onSearch, onOpen }: { x: NowItem; onSearch: (name: string, label: string) => void; onOpen?: (x: NowItem) => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <article className="discover-dish" data-now={x.k}>
      {x.photo && !broken
        ? <img className="discover-card-photo is-rail" src={x.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : <span className="kn-photo-empty" aria-hidden="true"><Icon d={CAT_ICON[x.k.startsWith('t:') || x.k.startsWith('g:') ? 'restaurant' : 'sight']} size={28} /></span>}
      {onOpen && x.lat != null
        ? <h4><button type="button" onClick={() => onOpen(x)} aria-label={`${x.ko} 상세 보기`}>{x.ko}</button></h4>
        : <h4><button type="button" onClick={() => onSearch(x.ja, x.ko)} aria-label={`${x.ko} 장소 검색`}>{x.ko}</button></h4>}
      <p lang="ja">{x.ja}</p>
      <p>{['첨부 자료', x.area, x.cat, x.buzz != null ? `화제도 ${x.buzz}` : x.sns ? 'SNS 인기' : ''].filter(Boolean).join(' · ')}</p>
      {x.why && <p>{x.why}</p>}
      {x.url && <a className="kn-link" href={x.url} target="_blank" rel="noreferrer">{x.l ?? (x.sns ? 'SNS 원문 ↗' : '지도에서 보기 ↗')}</a>}
    </article>
  )
}
