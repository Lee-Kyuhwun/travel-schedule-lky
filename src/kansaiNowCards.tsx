import { useEffect, useState } from 'react'

/** 사용자가 넣은 간사이 패키지에서 만든 NOW 후보. buzz=화제도 상위, fresh=🆕 신규 명소, rising=🔥 SNS 급상승 */
export type NowItem = { k: string; ko: string; ja: string; area?: string; cat?: string; why?: string; buzz?: number; photo?: string; url?: string; sns?: boolean }
export type NowKind = 'buzz' | 'fresh' | 'rising'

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
export function NowCard({ x, onSearch }: { x: NowItem; onSearch: (name: string, label: string) => void }) {
  const [broken, setBroken] = useState(false)
  return (
    <article className="discover-dish" data-now={x.k}>
      {x.photo && !broken && <img className="discover-card-photo is-rail" src={x.photo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />}
      <h4><button type="button" onClick={() => onSearch(x.ja, x.ko)} aria-label={`${x.ko} 장소 검색`}>{x.ko}</button></h4>
      <p lang="ja">{x.ja}</p>
      <p>{['첨부 자료', x.area, x.cat, x.buzz != null ? `화제도 ${x.buzz}` : x.sns ? 'SNS 인기' : ''].filter(Boolean).join(' · ')}</p>
      {x.why && <p>{x.why}</p>}
      {x.url && <a className="kn-link" href={x.url} target="_blank" rel="noreferrer">{x.sns ? 'SNS 원문 ↗' : '지도에서 보기 ↗'}</a>}
    </article>
  )
}
