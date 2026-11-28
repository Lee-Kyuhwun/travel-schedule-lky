/**
 * @file Vault.tsx — 보관함 화면(카테고리 필터 + 지도 마커 + 목록 + 상세)
 *
 * 역할: 저장한 장소를 지도와 목록으로 함께 보여주고, 선택·삭제를 즉시 동기화한다.
 * 의존성: `places.ts`(ensure·usePlaces), `GoogleMap`(cluster), `PlaceDetail`, `placeName`, `logic.ts`.
 * 데이터 흐름: state.vault(Place ID 목록) → ensure() 로 상세 조회 → infoOf() 로 마커/목록 → 삭제는 update() → DB.
 * Java 대응: 목록+지도 뷰 컨트롤러. `useMemo` 는 같은 입력이면 재계산하지 않는 캐시(계산 비용 절감)다.
 * 학습 문법: useMemo 파생 상태, useEffect 트리거 키, 커스텀 훅, 옵셔널 체이닝, 리스트 렌더링과 key.
 */

// 보관함(저장한 장소) 화면 — 목록과 지도를 함께 본다.
// 카테고리 필터, 지도 마커(확대 수준에 따라 클러스터), 목록 선택 시 지도 이동·강조,
// 마커 클릭 시 상세 카드. 저장/삭제는 상태를 바꾸면 즉시 반영된다(낙관적 저장 경로 그대로).
import { useEffect, useMemo, useState } from 'react'
import { CATS, catOf, ratingLabel, type AppState, type Cat, type Collection, type PlaceInfo, type PlaceRef } from './logic'
import { ensure, infoOf, placeQuotaDead, retry, usePlaces, type Entry } from './places'
import { GoogleMap } from './GoogleMap'
import type { MapProps } from './MapView'
import { CAT_ICON, I, Icon, iconOf } from './Cover'
import { PlaceDetail } from './PlaceDetail'
import { useKoName } from './placeName'

type Props = {
  vault: PlaceRef[]
  collections: Collection[]
  update: (fn: (d: AppState) => void) => void
  onBack: () => void
}

export function VaultScreen({ vault, collections, update, onBack }: Props) {
  // 장소 정보 캐시 (Google). 저장된 것은 Place ID 뿐이라 열 때마다 다시 조회한다
  const get = usePlaces()
  // 카테고리 필터 ('' = 전체)
  const [cat, setCat] = useState<Cat | ''>('')
  // 컬렉션 필터 ('' = 전체)
  const [col, setCol] = useState('')
  // 지도/목록에서 고른 장소 id
  const [sel, setSel] = useState<string | null>(null)
  // 카메라 이동 요청 (목록에서 고를 때)
  const [focus, setFocus] = useState<MapProps['focus']>(null)
  // 보관함 장소 id 목록을 문자열 키로 (조회 트리거)
  const idsKey = vault.map(v => v.placeId).join('|')
  // id 목록이 바뀔 때만 상세를 확보한다
  useEffect(() => { ensure(vault.map(v => v.placeId)) }, [idsKey, vault])

  const active = collections.find(x => x.id === col)
  // 조건에 맞는 장소 (카테고리는 실시간 조회 값으로 거른다 — 저장하지 않는 원칙 유지)
  const list = useMemo(() => vault.filter(v =>
    (!cat || infoOf(get(v.placeId))?.cat === cat) && (!active || active.placeIds.includes(v.placeId)),
  ), [vault, cat, active, get])

  // 지도 마커: 조건에 맞는 장소만
  const results = useMemo(() => list.flatMap(v => {
    const p = infoOf(get(v.placeId))
    return p ? [{ lat: p.lat, lng: p.lng, id: p.id, cat: p.cat, cuisine: p.cuisine, name: v.alias ?? p.name }] : []
  }), [list, get])

  // 상세로 보여줄 장소
  const detail = useMemo(() => {
    if (!sel) return null
    const ref = vault.find(v => v.placeId === sel)
    const p = infoOf(get(sel))
    return p ? { p, alias: ref?.alias } : null
  }, [sel, vault, get])

  // 보관함에서 빼기 (컬렉션에서도 함께 제거 — DB FK 규칙과 같다)
  const remove = (id: string) => update(s => {
    s.vault = s.vault.filter(v => v.placeId !== id)
    s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => x !== id) })
  })
  // 목록에서 고르면 지도 중심을 옮기고 상세를 연다
  const pick = (id: string) => {
    setSel(id)
    const p = infoOf(get(id))
    if (p) setFocus({ points: [p], key: Date.now() })
  }

  return (
    <div className="vault-screen">
      <header className="vault-head">
        <button type="button" className="icon" aria-label="뒤로" onClick={onBack}><Icon d={I.back} size={22} /></button>
        <h1>보관함</h1>
        <span className="pill">{vault.length}곳</span>
      </header>

      <div className="vault-body">
        {/* 지도: 겹치는 마커는 묶어서 표시, 클릭하면 상세 */}
        <div className="vault-map">
          <GoogleMap
            pins={[]} results={results} selectedId={null} selectedResultId={sel}
            fitKey={'vault:' + cat + ':' + col + ':' + results.length} focus={focus} me={null} cluster
            onPin={() => {}} onResult={id => setSel(id)} onView={() => {}}
          />
          {/* 선택한 장소 상세 */}
          {detail && (
            <div className="vault-detail">
              <PlaceDetail place={detail.p} alias={detail.alias} saved
                onToggleSave={() => { remove(detail.p.id); setSel(null) }}
                onClose={() => setSel(null)} />
            </div>
          )}
        </div>

        {/* 왼쪽(넓은 화면)/아래(모바일): 필터 + 목록 */}
        <div className="vault-side">
          {/* 카테고리 필터 */}
          <div className="vault-chips" role="group" aria-label="카테고리 필터">
            <button type="button" className={cat === '' ? 'on' : ''} aria-pressed={cat === ''} onClick={() => setCat('')}>전체</button>
            {CATS.map(c => (
              <button key={c.id} type="button" className={cat === c.id ? 'on' : ''} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
                <Icon d={CAT_ICON[c.id]} size={14} />{c.label}
              </button>
            ))}
          </div>
          {/* 컬렉션 필터 (있을 때만) */}
          {collections.length > 0 && (
            <div className="vault-chips" role="group" aria-label="컬렉션 필터">
              <button type="button" className={col === '' ? 'on' : ''} aria-pressed={col === ''} onClick={() => setCol('')}>모든 컬렉션</button>
              {collections.map(k => (
                <button key={k.id} type="button" className={col === k.id ? 'on' : ''} aria-pressed={col === k.id} onClick={() => setCol(k.id)}>
                  {k.name} <small>{k.placeIds.length}</small>
                </button>
              ))}
            </div>
          )}

          {/* 목록 */}
          {!vault.length
            ? <p className="empty">보관함이 비어 있어요. 장소를 찾아 <b>보관함에 저장</b>을 눌러보세요.</p>
            : !list.length
              ? <p className="empty">조건에 맞는 저장 장소가 없어요.</p>
              : (
                <ul className="list vault-list">
                  {list.map(v => (
                    <VaultRow key={v.placeId} placeId={v.placeId} alias={v.alias} note={v.note} entry={get(v.placeId)}
                      selected={sel === v.placeId} onPick={() => pick(v.placeId)} onRemove={() => remove(v.placeId)} />
                  ))}
                </ul>
              )}
        </div>
      </div>
    </div>
  )
}

// 목록 한 줄: 이름(한국어) + 카테고리·주소·평점. 행 전체가 지도 선택 버튼이다.
function VaultRow({ placeId, alias, note, entry, selected, onPick, onRemove }: {
  placeId: string; alias?: string; note?: string; entry: Entry | undefined; selected: boolean; onPick: () => void; onRemove: () => void
}) {
  const p = infoOf(entry)
  // 한국어 이름 (한자·로마자면 음역)
  const ko = useKoName(p?.name)
  const name = alias ?? ko ?? '저장한 장소'
  return (
    <li className={'vault-row' + (selected ? ' sel' : '')}>
      <button type="button" className="vault-row-main" onClick={onPick} aria-pressed={selected}>
        <span className="tile"><Icon d={iconOf(p ?? {})} /></span>
        <div>
          <b>{name}</b>
          {p && <small>{catOf(p.cat)?.label ?? '장소'} · {p.address}</small>}
          {p && <small className={'rating' + (p.rating == null ? ' none' : '')}>{ratingLabel(p)}</small>}
          {note && <small className="note">{note}</small>}
          {entry === 'error' && (placeQuotaDead()
            ? <small className="hint">Google 상세 정보는 지금 표시할 수 없어요. 저장한 장소는 그대로 남아 있어요.</small>
            : <small className="error">정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retry(placeId)}>다시 시도</button></small>)}
        </div>
      </button>
      <button type="button" className="btn" aria-label={`${name} 보관함에서 빼기`} onClick={onRemove}>빼기</button>
    </li>
  )
}

// 보관함에 담긴 장소 하나를 상세 카드로 보여줄 때 쓰는 헬퍼 (다른 화면에서 재사용)
export function vaultPlace(vault: PlaceRef[], id: string): PlaceRef | undefined {
  return vault.find(v => v.placeId === id)
}

// 상세 카드에 넘길 PlaceInfo 가 없으면 아무것도 그리지 않는다 (타입 좁히기용)
export function detailOf(entry: Entry | undefined): PlaceInfo | null {
  return infoOf(entry)
}
