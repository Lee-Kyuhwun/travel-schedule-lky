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
import { useEffect, useMemo, useRef, useState } from 'react'
import { CATS, catOf, ratingLabel, type AppState, type Cat, type Collection, type PlaceRef } from './logic'
import { infoOf, ownPlaceSeeds, placeQuotaDead, retry, seedPlaces, usePlaces, type Entry, type PlaceSeed } from './places'
import { curatedSpotForId } from './lib/curatedPlace'
import { cachedPlaceCoord, loadPlaceCoords } from './lib/placeCoordCache'
import type { PlaceCoord } from './lib/placeCoord'
import { placeInfoOfFocus, resolveMapFocus } from './lib/mapFocus'
import { GoogleMap } from './GoogleMap'
import { capturePlaceSeeds, loadPlaceSnapshots, snapshotOf, snapshotsReady, usePlaceSnapshots } from './lib/placeSnapshotCache'
import { snapshotHasCoord, snapshotSeed } from './lib/placeSnapshot'
import type { MapProps } from './MapView'
import { CAT_ICON, Icon, iconOf } from './Cover'
import { PlaceDetail } from './PlaceDetail'
import { useKoName } from './placeName'
import { Button, EmptyState, FilterChip, Header, PlaceCard, PlaceList } from './ui'

type Props = {
  vault: PlaceRef[]
  collections: Collection[]
  update: (fn: (d: AppState) => void) => void
  onBack: () => void
  /** 비어 있을 때 여행 탐색으로 보낸다. */
  onExplore?: () => void
}

export function VaultScreen({ vault, collections, update, onBack, onExplore }: Props) {
  // 장소 정보 캐시 (Google). 저장 값 카드는 스냅샷으로 먼저 채우고, 상세는 명시적 요청 때만 조회한다.
  const get = usePlaces()
  // 사용자 소유 스냅샷. Google 한도·캐시 만료와 무관하게 저장 장소의 이름·좌표를 보여준다.
  const snapshotTick = usePlaceSnapshots()
  useEffect(() => { void loadPlaceSnapshots() }, [])
  // 카테고리 필터 ('' = 전체)
  const [cat, setCat] = useState<Cat | ''>('')
  // 컬렉션 필터 ('' = 전체)
  const [col, setCol] = useState('')
  // 지도/목록에서 고른 장소 id
  const [sel, setSel] = useState<string | null>(null)
  // 카메라 이동 요청 (목록에서 고를 때)
  const [focus, setFocus] = useState<MapProps['focus']>(null)
  // Google 상세가 한도로 실패해도 DB에 저장된 좌표로 지도·목록을 보여주기 위한 캐시
  const [coordTick, setCoordTick] = useState(0)
  const [coordsReady, setCoordsReady] = useState(false)
  // 좌표를 찾지 못했을 때 잘못된 위치로 이동하지 않고 안내한다.
  const [focusNote, setFocusNote] = useState('')
  // L2 좌표 읽기가 끝난 뒤 선택을 이어서 처리하기 위해 보관한다.
  const [pendingSel, setPendingSel] = useState<string | null>(null)
  const savedCoords = useRef(new Map<string, PlaceCoord>())
  // 보관함 최초 데이터가 들어올 때 한 번만 지도 범위를 맞춘다. 카테고리 변경은 카메라를 유지한다.
  const fitted = useRef(false)
  // 보관함 장소 id 목록을 문자열 키로 (조회 트리거)
  const idsKey = vault.map(v => v.placeId).join('|')
  // 보관함 별칭과 PINLOG 추천 이름/좌표를 먼저 사용한다. Google 상세는 카드에서 요청할 때만 조회한다.
  const seeds = useMemo<PlaceSeed[]>(() => vault.map(v => {
    const saved = snapshotOf(v.placeId)
    const savedSeed = saved ? snapshotSeed(saved, v.alias) : null
    const spot = curatedSpotForId(v.placeId)
    const cat = spot
      ? (spot.kind === 'food' ? 'restaurant' : spot.kind === 'cafe' || spot.kind === 'dessert' ? 'cafe' : spot.kind === 'sight' ? 'sight' : spot.kind === 'shopping' ? 'shopping' : undefined)
      : undefined
    // 이름만 저장된 기존 스냅샷에도 자체 추천 좌표를 보완한다. 기존 값은 덮어쓰지 않는다.
    const name = savedSeed?.name ?? v.alias ?? spot?.ko
    const lat = savedSeed?.lat ?? spot?.lat
    const lng = savedSeed?.lng ?? spot?.lng
    const savedCat = savedSeed?.cat ?? cat
    return {
      id: v.placeId,
      ...(name ? { name } : {}),
      ...(savedSeed?.address ? { address: savedSeed.address } : {}),
      ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}),
      ...(spot ? { country: 'JP' } : {}),
      ...(savedCat ? { cat: savedCat } : {}),
    }
  }), [vault, snapshotTick])
  const seedsKey = seeds.map(s => `${s.id}:${s.name ?? ''}:${s.lat ?? ''}:${s.lng ?? ''}`).join('|')
  // id/별칭/좌표가 바뀔 때만 최소 카드를 보장한다.
  useEffect(() => { seedPlaces(seeds) }, [idsKey, seedsKey]) // eslint-disable-line react-hooks/exhaustive-deps
  // 자체 추천에서 이미 확보한 좌표를 사용자 스냅샷으로 승격한다. Google 호출은 없다.
  useEffect(() => {
    if (!snapshotsReady()) return
    const backfill = seeds.flatMap(s => {
      if (snapshotHasCoord(snapshotOf(s.id)) || s.lat === undefined || s.lng === undefined) return []
      return curatedSpotForId(s.id) ? [{ ...s, source: 'curated' as const }] : []
    })
    // 저장 장소(DB)·추천 카드에서 저장한 자체 데이터 장소는 화면에 있는 이름·좌표를 스냅샷으로 남긴다.
    const all = [...backfill, ...ownPlaceSeeds(seeds.filter(s => !snapshotOf(s.id)?.name).map(s => s.id))]
    if (all.length) void capturePlaceSeeds(all)
  }, [seedsKey, snapshotTick, get])
  // 저장된 좌표(30일 허용)를 한 번의 batch로 읽는다. Google 상세 조회와 독립적이다.
  useEffect(() => {
    let alive = true
    setCoordsReady(false)
    void loadPlaceCoords(vault.map(v => v.placeId)).then(map => {
      if (!alive) return
      savedCoords.current = new Map([...savedCoords.current, ...map])
      setCoordsReady(true)
      setCoordTick(v => v + 1)
    })
    return () => { alive = false }
  }, [idsKey])

  const active = collections.find(x => x.id === col)
  // 조건에 맞는 장소 (카테고리는 실시간 조회 값으로 거른다 — 저장하지 않는 원칙 유지)
  const list = useMemo(() => vault.filter(v =>
    (!cat || (infoOf(get(v.placeId))?.cat ?? snapshotOf(v.placeId)?.cat) === cat) && (!active || active.placeIds.includes(v.placeId)),
  ), [vault, cat, active, get, snapshotTick])

  // 지도 마커: 상세가 없어도 L2 좌표가 있으면 표시한다.
  const results = useMemo(() => {
    const pinOf = (v: PlaceRef) => {
      const p = infoOf(get(v.placeId))
      const saved = snapshotOf(v.placeId)
      const f = resolveMapFocus(
        { id: v.placeId, ...(v.alias ? { name: v.alias } : {}) },
        p ?? (snapshotHasCoord(saved) ? { id: v.placeId, name: saved.name ?? v.alias ?? '저장한 장소', address: saved.address ?? '', lat: saved.lat, lng: saved.lng, source: 'google', minimal: true } : null),
        savedCoords.current.get(v.placeId) ?? cachedPlaceCoord(v.placeId),
      )
      return f ? { lat: f.coord.lat, lng: f.coord.lng, id: v.placeId, cat: p?.cat ?? saved?.cat, cuisine: p?.cuisine, name: v.alias ?? saved?.name ?? p?.name ?? f.name } : null
    }
    const pins = list.flatMap(v => { const r = pinOf(v); return r ? [r] : [] })
    // 카테고리 필터로 목록에서 빠져도 사용자가 고른 장소는 지도에 남긴다.
    const picked = sel ? vault.find(v => v.placeId === sel) : undefined
    const r = picked ? pinOf(picked) : null
    return r && !pins.some(p => p.id === r.id) ? [...pins, r] : pins
  }, [list, get, sel, vault, coordTick, snapshotTick])

  // 상세로 보여줄 장소
  const detail = useMemo(() => {
    if (!sel) return null
    const ref = vault.find(v => v.placeId === sel)
    const p = infoOf(get(sel))
    if (p) return { p, alias: ref?.alias }
    const saved = snapshotOf(sel)
    const f = ref ? resolveMapFocus(
      { id: sel, ...(ref.alias ? { name: ref.alias } : {}) },
      snapshotHasCoord(saved) ? { id: sel, name: saved.name ?? ref.alias ?? '저장한 장소', address: saved.address ?? '', lat: saved.lat, lng: saved.lng, source: 'google', minimal: true } : null,
      savedCoords.current.get(sel) ?? cachedPlaceCoord(sel),
    ) : null
    return f ? { p: placeInfoOfFocus(f), alias: ref?.alias } : null
  }, [sel, vault, get, coordTick, snapshotTick])

  // 보관함에서 빼기 (컬렉션에서도 함께 제거 — DB FK 규칙과 같다)
  const remove = (id: string) => update(s => {
    s.vault = s.vault.filter(v => v.placeId !== id)
    s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => x !== id) })
  })
  // 목록에서 고르면 지도 중심을 옮기고 상세를 연다
  const pick = (id: string) => {
    setSel(id)
    setFocusNote('')
    const ref = vault.find(v => v.placeId === id)
    const p = infoOf(get(id))
    const saved = snapshotOf(id)
    const f = resolveMapFocus(
      { id, ...(ref?.alias ? { name: ref.alias } : {}) },
      p ?? (snapshotHasCoord(saved) ? { id, name: saved.name ?? ref?.alias ?? '저장한 장소', address: saved.address ?? '', lat: saved.lat, lng: saved.lng, source: 'google', minimal: true } : null),
      savedCoords.current.get(id) ?? cachedPlaceCoord(id),
    )
    if (f) setFocus({ points: [f.coord], key: Date.now() })
    // L2 좌표를 아직 읽는 중이면 완료 후 한 번 더 시도한다.
    else if (!coordsReady) setPendingSel(id)
    else setFocusNote('이 장소는 지도 위치가 확인되지 않았어요. 저장한 장소와 메모는 그대로 이용할 수 있어요.')
  }
  // L2 좌표 읽기가 끝난 뒤, 좌표가 없어 보류했던 선택을 한 번 처리한다.
  useEffect(() => {
    if (!pendingSel || !coordsReady) return
    const ref = vault.find(v => v.placeId === pendingSel)
    const saved = snapshotOf(pendingSel)
    const f = resolveMapFocus(
      { id: pendingSel, ...(ref?.alias ? { name: ref.alias } : {}) },
      infoOf(get(pendingSel)) ?? (snapshotHasCoord(saved) ? { id: pendingSel, name: saved.name ?? ref?.alias ?? '저장한 장소', address: saved.address ?? '', lat: saved.lat, lng: saved.lng, source: 'google', minimal: true } : null),
      savedCoords.current.get(pendingSel) ?? cachedPlaceCoord(pendingSel),
    )
    if (f) { setFocus({ points: [f.coord], key: Date.now() }); setFocusNote('') }
    else setFocusNote('이 장소는 지도 위치가 확인되지 않았어요. 저장한 장소와 메모는 그대로 이용할 수 있어요.')
    setPendingSel(null)
  }, [pendingSel, coordsReady, coordTick, get, vault, snapshotTick])

  // 결과가 처음 준비됐을 때만 fit 하고, 이후 카테고리 변경에는 중심·확대를 유지한다.
  if (!fitted.current && results.length) fitted.current = true
  const fitKey = fitted.current ? 'vault:fitted' : 'vault:pending'

  if (!vault.length) return (
    <div className="vault-screen">
      <Header className="vault-head" title="보관함" meta="0곳" onBack={onBack} backLabel="뒤로" />
      <EmptyState
        title="보관함이 비어 있어요."
        description="마음에 드는 장소를 찾아 보관함에 저장하면 지도와 목록으로 모아볼 수 있어요."
        action={onExplore ? <Button variant="primary" onClick={onExplore}>여행 탐색</Button> : undefined}
      />
    </div>
  )

  return (
    <div className="vault-screen">
      <Header className="vault-head" title="보관함" meta={`${vault.length}곳`} onBack={onBack} backLabel="뒤로" />
      {focusNote && <p className="map-note" role="alert">{focusNote} <button type="button" className="link" onClick={() => setFocusNote('')}>닫기</button></p>}

      <div className="vault-body">
        {/* 지도: 겹치는 마커는 묶어서 표시, 클릭하면 상세 */}
        <div className="vault-map">
          <GoogleMap
            pins={[]} results={results} selectedId={null} selectedResultId={sel}
            fitKey={fitKey} focus={focus} me={null} cluster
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
            <FilterChip active={cat === ''} onClick={() => setCat('')}>전체</FilterChip>
            {CATS.map(c => (
              <FilterChip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
                <Icon d={CAT_ICON[c.id]} size={14} />{c.label}
              </FilterChip>
            ))}
          </div>
          {/* 컬렉션 필터 (있을 때만) */}
          {collections.length > 0 && (
            <div className="vault-chips" role="group" aria-label="컬렉션 필터">
              <FilterChip active={col === ''} onClick={() => setCol('')}>모든 컬렉션</FilterChip>
              {collections.map(k => (
                <FilterChip key={k.id} active={col === k.id} onClick={() => setCol(k.id)}>
                  {k.name} <small>{k.placeIds.length}</small>
                </FilterChip>
              ))}
            </div>
          )}

          {/* 목록 */}
          {!list.length
            ? <EmptyState
                title="조건에 맞는 저장 장소가 없어요."
                description="카테고리나 컬렉션 필터를 바꾸면 저장한 장소를 다시 볼 수 있어요."
                action={<Button variant="primary" onClick={() => { setCat(''); setCol('') }}>필터 초기화</Button>}
              />
            : (
                <PlaceList className="vault-list" label="저장한 장소">
                  {list.map(v => (
                    <VaultRow key={v.placeId} placeId={v.placeId} alias={v.alias} note={v.note} entry={get(v.placeId)}
                      selected={sel === v.placeId} onPick={() => pick(v.placeId)} onRemove={() => remove(v.placeId)} />
                  ))}
                </PlaceList>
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
    <PlaceCard
      title={name}
      meta={p ? `${catOf(p.cat)?.label ?? '장소'} · ${p.address}` : undefined}
      description={p?.cuisineLabel ?? (p ? ratingLabel(p) : undefined)}
      media={<span className="tile"><Icon d={iconOf(p ?? {})} /></span>}
      selected={selected}
      onOpen={onPick}
      note={<>
        {note && <span className="ui-place-card-desc">{note}</span>}
        {entry === 'error' && (placeQuotaDead()
          ? <span className="hint">Google 상세 정보는 지금 표시할 수 없어요. 저장한 장소는 그대로 남아 있어요.</span>
          : <span className="error">정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retry(placeId)}>다시 시도</button></span>)}
      </>}
      action={<Button aria-label={`${name} 보관함에서 빼기`} onClick={onRemove}>빼기</Button>}
    />
  )
}
