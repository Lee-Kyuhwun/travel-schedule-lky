/**
 * @file PlaceDetail.tsx — 장소 상세 카드(사진 갤러리·정보·저장·일정 추가·길찾기)
 *
 * 역할: 지도 카드·도시 탐색·보관함이 같은 상세 UI 를 쓰도록 한 곳에 모은 재사용 컴포넌트.
 * 의존성: `places.ts`(useDetail·nativeOf), `translate.ts`(useKoText), `placeName`(useKoName), `logic.ts`(카테고리·평점·URL).
 * 데이터 흐름: place(PlaceInfo) → 가진 정보로 즉시 렌더, 사진/후기는 버튼(retryDetail)으로만 조회 → 갤러리·정보 렌더 → 버튼은 부모 콜백 호출.
 * Java 대응: 재사용 가능한 JSP tag file / Thymeleaf fragment. 상태는 부모가 갖고 이 컴포넌트는 표시+이벤트만 담당한다.
 * 학습 문법: Props 타입 정의, 옵셔널 Props, 조건부 렌더링, 배열 map 과 key, 옵셔널 체이닝, 훅 규칙(최상위 호출).
 */

// 장소 상세 카드 (트리플 앱 참고).
// 지도 카드·보관함·여행 탐색에서 같은 모양을 쓰도록 한 곳에 모았다.
// 사진은 Google Places 사진 URL 을 그대로 쓰고(저장하지 않음), 출처(작성자)를 사진마다 표기한다.
import { useEffect, useRef, useState } from 'react'
import { catOf, placeUrl, poiCuisineOf, ratingLabel, tabelogLink, type PlaceInfo } from './logic'
import { I, Icon, iconOf } from './Cover'
import { MoreButton, SectionTitle } from './ui'
import { findKansaiPhoto, loadKansaiPhotos, photoCredit, type KansaiPhoto } from './kansaiPhotos'
import { cuisinePhotoCredit, cuisinePhotoOf, type CuisinePhoto } from './cuisinePhotos'
import { nativeOf, placeQuotaDead, retryDetail, useDetail, PLACE_QUOTA_MESSAGE } from './places'
import { useCommonsPhotos } from './photos'
import { useKoText } from './translate'
import { useKoName } from './placeName'
import { copyText, placeNameCopies } from './copy'
import { canShowOpenStatus, practicalForPlace } from './placePractical'
import { freshnessSuffix } from './freshness'
import { formatDistance, loadNearbyAlternatives, loadNearbyPicks, practicalKindOf, type NearbyAlternative } from './lib/nearbyAlternatives'

// 상세 카드에 필요한 값들. 일정에 추가가 필요 없는 화면(보관함)은 add 를 넘기지 않는다.
export type PlaceDetailProps = {
  // 런타임 장소 정보 (Google)
  place: PlaceInfo
  // 사용자가 붙인 별칭 (있으면 제목으로 쓴다)
  alias?: string
  // 보관함에 저장돼 있는지
  saved?: boolean
  // 보관함 저장/해제. 새로 저장할 때는 사용자가 입력한 가게 이름을 넘긴다.
  onToggleSave?: (alias?: string) => void
  // 닫기 버튼 (없으면 표시하지 않음)
  onClose?: () => void
  // 일정에 추가: 일차 선택 + 추가 버튼
  add?: {
    value: number
    onChange: (day: number) => void
    onSubmit: (alias: string) => void
    options: { value: number; label: string }[]
  }
  // 이미 일정에 있는 항목이면 추가 UI 를 숨긴다
  inPlan?: boolean
}

// 길찾기 URL: 목적지만 지정하면 Google 지도가 현재 위치에서 길을 안내한다.
// OSM 대체 ID(pinlog-...)는 Google Place ID 가 아니므로 이름+좌표로 목적지를 지정한다.
const directionsUrl = (p: PlaceInfo) => p.id.startsWith('pinlog-')
  ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${p.lat},${p.lng}`)}`
  : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.name)}&destination_place_id=${encodeURIComponent(p.id)}`

// 로딩에 실패한 사진 URL. 모듈 스코프(Java 의 static Set)라 카드를 닫았다 다시 열어도
// 같은 URL 을 <img> 로 또 걸지 않는다 → 실패한 이미지를 반복 요청하지 않는다.
const brokenPhotos = new Set<string>()

/** 첨부 사진 색인을 처음 필요할 때 한 번만 불러온다(모듈 단위 캐시는 loadKansaiPhotos 가 가진다). */
export function useKansaiPhotoIndex() {
  const [idx, setIdx] = useState<KansaiPhoto[] | null>(null)
  useEffect(() => { let on = true; void loadKansaiPhotos().then(x => { if (on) setIdx(x) }, () => {}); return () => { on = false } }, [])
  return idx
}

/** 근처 추천 썸네일: 첨부 사진이 있으면 48px 사진, 없거나 깨지면 아이콘 타일 */
export function PickThumb({ url, icon, sample, label }: { url?: string; icon: string; sample?: boolean; label?: string }) {
  const [bad, setBad] = useState(false)
  // 대표 사진은 카드 글에도 '대표 사진'이 있지만, 화면 낭독기에도 실제 가게 사진이 아님을 알린다.
  return url && !bad && !brokenPhotos.has(url)
    ? <img className="pd-pick-tile" src={url} alt={sample ? `${label ?? '음식'} 대표 사진(실제 가게 사진 아님)` : ''} loading="lazy" referrerPolicy="no-referrer" onError={() => { brokenPhotos.add(url); setBad(true) }} />
    : <span className="pd-pick-tile"><Icon d={icon} size={22} /></span>
}

// 공유 아이콘 (상자에서 위로 나가는 화살표)
const SHARE = 'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7'

/** 기기 공유 시트(navigator.share), 없으면 링크 복사. 사용자가 공유를 취소한 경우(AbortError)는 조용히 넘어간다. */
async function share(title: string, url: string, note: (m: string) => void) {
  try {
    if (navigator.share) { await navigator.share({ title, url }); return }
    if (!(await copyText(url))) throw new Error('copy failed')
    note('링크를 복사했어요.')
  } catch (e) {
    if ((e as Error).name !== 'AbortError') note('공유하지 못했어요. 브라우저 주소창의 링크를 이용해 주세요.')
  }
}

export function PlaceDetail({ place: p, alias, saved, onToggleSave, onClose, add, inPlan }: PlaceDetailProps) {
  // 한국어 이름 (한자·로마자 이름이면 서버에서 음역; 실패하면 원래 이름)
  const name = useKoName(p.name)
  // 카드를 열어도 GetPlace 를 자동 호출하지 않는다. 이미 가진 정보로 그리고,
  // 사진·후기·영업시간은 아래 'Google 정보 불러오기' 버튼을 눌렀을 때만 조회한다.
  const rich = useDetail(p.id)
  const rd = rich && typeof rich === 'object' ? rich : null
  // 검색 시점 또는 상세 조회 시점의 현재 영업 여부
  const openNow = rd?.openNow ?? p.openNow
  // 현지 원문 이름 (일본·중국 등). Google 상세가 없으면 OSM 카탈로그 원문을 쓴다.
  const native = rd?.nativeName ?? nativeOf(p.id)?.name ?? p.nativeName
  // 영어로 오는 소개·후기 요약은 한국어로 바꿔 보여준다 (실패하면 숨김).
  // Google 요약이 없으면 DB 카탈로그의 한 줄 소개를 쓴다.
  const summaryKo = useKoText(rd?.summary ?? p.intro)
  const gistKo = useKoText(rd?.reviewSummary?.text)
  // OSM에서 확인된 값은 Google 상세가 없어도 표시한다. 없으면 항목 자체를 숨긴다.
  // 공식 페이지에서 확인한 실용 정보는 OSM/Google 값이 없을 때만 보완한다.
  const practical = practicalForPlace({ id: p.id, sourceUrl: p.sourceUrl })
  const website = rd?.website ?? p.website
  const hours = rd?.hours ?? p.openingHours ?? practical?.hours
  // 영업시간을 확인하지 못한 장소는 Google 의 openNow 만으로 ‘영업 중’을 표시하지 않는다.
  const showOpen = canShowOpenStatus(hours, openNow)
  const priceLabel = rd?.price ?? p.priceLabel ?? practical?.price
  const tabelog = tabelogLink(p, { name: rd?.nativeName ?? p.nativeName, area: rd?.nativeArea ?? p.area })
  // 카테고리 라벨
  const cat = catOf(p.cat)?.label ?? '장소'
  // 제목: 별칭 > 한국어 이름
  const title = alias ?? name
  // 화면 제목과 현지 원문을 각각 복사한다. 같은 이름이면 버튼을 중복해서 만들지 않는다.
  const copies = placeNameCopies(title, native)
  const primaryCopy = copies.find(c => c.key === 'primary')
  const nativeCopy = copies.find(c => c.key === 'native')
  // 저장할 때 사용자가 입력하는 가게 이름. Google 이름은 자동으로 채우지 않는다.
  const [entryName, setEntryName] = useState(alias ?? '')
  // 다른 장소로 바뀌면 입력값을 그 장소의 별칭으로 되돌린다.
  useEffect(() => { setEntryName(alias ?? '') }, [p.id, alias])
  // 저장 또는 일정 추가에 별칭을 입력할 수 있다.
  const needsName = (!saved && !!onToggleSave) || (!!add && !inPlan)
  // Google 사진이 없을 때(데모 키 포함) Wikimedia Commons 에서 장소 사진을 찾는다.
  // 훅이므로 조건문 밖(컴포넌트 최상위)에서 호출한다.
  const googlePhotos = rd?.photos ?? []
  // 첨부 간사이 패키지 사진 색인 (사용자 결정: 개인 저장용으로 표시). 처음 필요할 때 한 번만 불러온다.
  const kIdx = useKansaiPhotoIndex()
  const kp = kIdx ? findKansaiPhoto(kIdx, { id: p.id, names: [p.name, alias, p.nativeName], lat: p.lat, lng: p.lng }) : undefined
  // Google 상세가 실패해도 좌표는 알고 있으므로 Commons 는 계속 시도한다
  // Google 상세를 아직 부르지 않은 최소 카드에서도 무료 Commons 사진은 먼저 보여준다.
  const commons = useCommonsPhotos(p, native, rd ? googlePhotos.length === 0 : rich !== 'loading')
  // 갤러리 후보: Google 우선, 없으면 Commons. 두 소스를 같은 모양으로 맞춘다.
  // 갤러리 후보: Google 우선, 없으면 첨부 사진 → Commons 순서.
  const found: { url: string; credit?: string; page?: string; license?: string; sample?: true }[] = googlePhotos.length
    ? googlePhotos.map(ph => ({ url: ph.url, credit: ph.credit }))
    : [...(kp ? [{ url: kp.u, credit: photoCredit(kp) }] : []),
      ...(commons ?? []).map(ph => ({ url: ph.url, credit: ph.credit, page: ph.page, license: ph.license }))]
  // 가게 사진이 하나도 없으면 음식 종류 대표 사진(예시). 실제 가게가 아니라고 캡션·대체 텍스트에 밝힌다.
  const sample = found.length ? undefined : cuisinePhotoOf(p)
  const shots = sample ? [{ url: sample.url, credit: `음식 대표 사진(이 가게 아님) · ${sample.credit}`, page: sample.page, license: sample.license, sample: true as const }] : found
  // 이 카드에서 로딩이 실패한 URL (모듈 Set 과 별개로 화면을 다시 그리기 위한 상태)
  const [broken, setBroken] = useState<string[]>([])
  // 다른 장소로 바뀌면 카드 단위 목록만 비운다 (앱 전체 brokenPhotos 는 유지)
  useEffect(() => { setBroken([]) }, [p.id])
  // 실제로 그릴 수 있는 사진만 남긴다. 하나도 없으면 갤러리 영역 자체를 렌더하지 않는다.
  // 기본 이미지·깨진 이미지 아이콘·빈 영역을 남기지 않기 위함이다.
  const usable = shots.filter(ph => !broken.includes(ph.url) && !brokenPhotos.has(ph.url))
  // 현지에서 길묻기 패널 / 공유 결과 안내 / 이름 복사 Toast
  const [ask, setAsk] = useState(false)
  const [shareMsg, setShareMsg] = useState('')
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const toastSeq = useRef(0)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // 주변 대체 장소: 사용자가 버튼을 누르기 전에는 요청하지 않는다(Google 호출도 없음).
  const [alternatives, setAlternatives] = useState<NearbyAlternative[] | 'idle' | 'loading' | 'error'>('idle')
  const altRequest = useRef<AbortController | null>(null)
  // 이 근처 PINLOG 추천(DB 음식점·명소): 상세를 열면 DB 를 한 번 조회한다. Google 호출 0회, 지도에는 표시하지 않는다.
  const [picks, setPicks] = useState<NearbyAlternative[] | 'loading' | 'error' | 'login'>('loading')
  const [picksAll, setPicksAll] = useState(false)
  const [picksTry, setPicksTry] = useState(0)
  // 근처 음식점 카드의 대표 사진(가게 사진이 없을 때만). 출처는 목록 아래에 모아 표시한다.
  const sampleOf = (key: string): CuisinePhoto | undefined => {
    const a = Array.isArray(picks) ? picks.find(x => x.key === key) : undefined
    return a && practicalKindOf(a.kind) === 'food' ? cuisinePhotoOf(poiCuisineOf(a)) : undefined
  }
  const realOf = (a: NearbyAlternative) => kIdx ? findKansaiPhoto(kIdx, { names: [a.name, a.native], lat: a.lat, lng: a.lng })?.u : undefined
  const pickSamples = Array.isArray(picks)
    ? [...new Set((picksAll ? picks : picks.slice(0, 6)).filter(a => !realOf(a)).flatMap(a => sampleOf(a.key) ?? []))]
    : []
  const [sub, setSub] = useState<PlaceInfo | null>(null)
  useEffect(() => {
    const request = new AbortController()
    setPicks('loading'); setPicksAll(false)
    loadNearbyPicks({ name: p.name, lat: p.lat, lng: p.lng }, { signal: request.signal })
      .then(found => { if (!request.signal.aborted) setPicks(found) },
        e => { if (!request.signal.aborted && (e as Error).name !== 'AbortError') setPicks((e as Error).name === 'LoginRequired' ? 'login' : 'error') })
    return () => request.abort()
  }, [p.id, p.name, p.lat, p.lng, picksTry])
  // 사진 갤러리 현재 위치 (1 / N 표시)
  const [photoIdx, setPhotoIdx] = useState(0)
  // 다른 장소로 바뀌면 이전 안내·Toast·주변 결과를 정리한다.
  useEffect(() => {
    setAsk(false); setShareMsg(''); setToast(null); setAlternatives('idle'); setPhotoIdx(0)
    altRequest.current?.abort()
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [p.id])
  // 카드가 닫힌 뒤 늦게 온 복사 결과가 Toast 를 띄우지 않게 정리한다.
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    altRequest.current?.abort()
  }, [])

  async function findAlternatives() {
    altRequest.current?.abort()
    const request = new AbortController()
    altRequest.current = request
    setAlternatives('loading')
    try {
      const found = await loadNearbyAlternatives(
        { name: p.name, lat: p.lat, lng: p.lng, cat: p.cat, cuisine: p.cuisine, kind: practical?.kind },
        { signal: request.signal },
      )
      if (!request.signal.aborted) setAlternatives(found)
    } catch (e) {
      if (!request.signal.aborted && (e as Error).name !== 'AbortError') setAlternatives('error')
    }
  }

  function notify(text: string) {
    setToast({ id: ++toastSeq.current, text })
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), 1800)
  }

  async function copyName(text: string) {
    const ok = await copyText(text)
    notify(ok ? '가게 이름이 복사되었어요' : '복사하지 못했어요. 이름을 길게 눌러 선택해 주세요.')
  }

  // 근처 추천을 누르면 같은 상세 화면을 그 장소로 바꿔 보여 준다. 닫으면 원래 장소로 돌아온다.
  if (sub) return <>
    <button type="button" className="btn pd-back" aria-label="원래 장소로 돌아가기" onClick={() => setSub(null)}>← {name}</button>
    <PlaceDetail key={sub.id} place={sub} />
  </>
  return (
    <section className="place-detail" aria-label={`${title} 상세`}>
      {/* 닫기 (지도 카드에서만) */}
      {onClose && <button type="button" className="icon pd-x" aria-label="상세 닫기" onClick={onClose}><Icon d={I.close} size={16} /></button>}

      {/* ① 머리: 이름 → 원어명 → 분류 · 지역 → 평점 (트리플 상세의 이름·원어·리뷰 수·지역 순서) */}
      <div className="pd-head">
        <div>
          <div className="pd-name-row">
            <b className="pd-title">{title}</b>
            {primaryCopy && (
              <button type="button" className="pd-copy" aria-label="가게 이름 복사" title="가게 이름 복사"
                onClick={() => void copyName(primaryCopy.value)}>
                <Icon d={I.copy} size={15} />
              </button>
            )}
          </div>
          {nativeCopy && (
            <div className="pd-name-row">
              <small className="pd-native">{native}</small>
              <button type="button" className="pd-copy" aria-label="현지 원문 복사" title="현지 원문 복사"
                onClick={() => void copyName(nativeCopy.value)}>
                <Icon d={I.copy} size={15} />
              </button>
            </div>
          )}
          {/* 평점 | 분류 · 지역 한 줄 (NOL·트리플 상세 머리 순서) */}
          <span className="pd-rating">
            {p.rating != null
              ? <small className="rating"><span className="pd-star" aria-hidden="true">★</span> {p.rating.toFixed(1)} <span className="pd-count">({(p.ratingCount ?? 0).toLocaleString('ko-KR')}) · Google</span></small>
              : <small className="rating none">{ratingLabel(p)}</small>}
            <small className="pd-meta">{[p.cuisineLabel ?? cat, p.area].filter(Boolean).join(' · ')}</small>
            {priceLabel && <small className="pd-price">{priceLabel}</small>}
          </span>
        </div>
      </div>

      {/* 사진 갤러리: 가로 스와이프(스크롤 스냅).
          사진이 없거나 모두 로딩에 실패하면 이 영역을 아예 렌더하지 않아
          기본 이미지·깨진 아이콘·빈 칸이 남지 않는다. 아래 정보가 바로 올라온다. */}
      {usable.length > 0 && (
        <div className="pd-gallery-wrap">
        <div className={'pd-gallery' + (usable.length > 1 ? ' many' : '')} role="group" aria-label="장소 사진"
          // 가장 가까운 사진 순번으로 1 / N 을 갱신한다
          onScroll={e => { const el = e.currentTarget; const w = (el.firstElementChild as HTMLElement | null)?.offsetWidth || el.clientWidth; setPhotoIdx(Math.min(usable.length - 1, Math.round(el.scrollLeft / w))) }}>
          {usable.map((ph, i) => (
            <figure key={ph.url} className="pd-photo">
              {/* 지연 로딩: 화면 밖 사진은 스크롤할 때 받아온다 */}
              <img src={ph.url} alt={ph.sample ? `${p.cuisineLabel ?? '음식'} 대표 사진(실제 가게 사진 아님)` : `${title} 사진 ${i + 1}`} loading="lazy" decoding="async" referrerPolicy="no-referrer"
                // 실패한 URL 은 목록에서 빼고, 앱 전체 Set 에 기록해 다음에는 요청하지 않는다
                onError={() => { brokenPhotos.add(ph.url); setBroken(b => (b.includes(ph.url) ? b : [...b, ph.url])) }} />
              {/* 사진 제공자 표기: Google 은 작성자, Commons 는 파일 페이지로 연결 */}
              {ph.credit && (
                <figcaption>
                  {ph.page ? <a href={ph.page} target="_blank" rel="noreferrer">{ph.credit}</a> : ph.credit}
                  {ph.license ? ` · ${ph.license}` : ''}
                </figcaption>
              )}
            </figure>
          ))}
        </div>
        {usable.length > 1 && <span className="pd-photo-count" aria-hidden="true">{photoIdx + 1} / {usable.length}</span>}
        </div>
      )}
      {/* 사진 출처 고지: 실제로 그린 사진이 있을 때만 */}
      {usable.length > 0 && (sample ? (
        <p className="pd-credit">음식 종류를 보여 주는 대표 사진이며 이 가게의 사진이 아니에요. 사진: <a href={sample.page} target="_blank" rel="noreferrer">Wikimedia Commons</a></p>
      ) : googlePhotos.length ? (
        <p className="pd-credit">사진: Google 지도 사용자 제공</p>
      ) : kp && !commons?.length ? (
        <p className="pd-credit">{photoCredit(kp)} · 링크 만료 가능</p>
      ) : commons?.length ? (
        <p className="pd-credit">
          사진: <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a>
        </p>
      ) : null)}

      {/* 불러오는 중/실패 상태 */}
      {rich === 'loading' && <p className="hint">장소 정보 불러오는 중…</p>}
      {rich === undefined && (p.id.startsWith('pinlog-')
        ? p.minimal && (
          <p className="hint pd-minimal">
            DB·OpenStreetMap 정보로 표시하고 있어요. {p.openingHours ? '영업시간은 OSM 원문이며, ' : ''}평점·리뷰·사진은 확인되지 않았습니다.
          </p>
        )
        : !p.id.startsWith('custom:') && (
          <p className="hint pd-minimal">
            {p.minimal ? '저장된 이름·좌표로 표시하고 있어요. ' : ''}사진·후기·영업시간은 필요할 때만 불러옵니다.{' '}
            <button type="button" className="link" onClick={() => retryDetail(p.id, p.country)}>Google 정보 불러오기</button>
          </p>
        ))}
      {/* 최소 카드도 한도 상태를 숨기지 않는다. Google ID 가 없으면 호출 자체가 없으므로 표시하지 않는다. */}
      {p.minimal && !p.id.startsWith('pinlog-') && rich !== 'loading' && rich !== 'error' && placeQuotaDead() && (
        <p className="hint">{PLACE_QUOTA_MESSAGE}</p>
      )}
      {rich === 'error' && (
        placeQuotaDead()
          ? <p className="hint">{PLACE_QUOTA_MESSAGE}</p>
          : <p className="hint">장소 정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retryDetail(p.id, p.country)}>다시 시도</button></p>
      )}

      {/* ② 별칭과 일차 입력. Google 이름은 저장하지 않는다. */}
      {(needsName || (add && !inPlan)) && (
        <div className="pd-entry">
          {needsName && (
            <input className="pd-name" value={entryName} onChange={e => setEntryName(e.target.value)}
              maxLength={80} placeholder="가게 별칭 (선택)" aria-label="가게 별칭 (선택)" />
          )}
          {add && !inPlan && (
            <select className="pd-day" aria-label="추가할 일차" value={add.value} onChange={e => add.onChange(+e.target.value)}>
              {add.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      )}

      {/* ③ 액션 줄: 저장 · + 일정 추가 · 공유 (트리플의 저장하기·일정추가·공유하기 줄. 리뷰쓰기는 자체 리뷰가 없어 두지 않는다) */}
      <div className="pd-actbar">
        {onToggleSave && (
          <button type="button" className={'act-heart' + (saved ? ' on' : '')} aria-pressed={!!saved}
            disabled={!saved && !entryName.trim()} onClick={() => onToggleSave(entryName.trim() || undefined)}>
            <Icon d={I.heart} size={22} /><span>{saved ? '저장됨' : '저장'}</span>
          </button>
        )}
        {add && !inPlan && (
          <button type="button" onClick={() => add.onSubmit(entryName.trim())}>
            <Icon d={I.cal} size={22} /><span>+ 일정 추가</span>
          </button>
        )}
        <button type="button" onClick={() => void share(title, placeUrl(p), setShareMsg)}>
          <Icon d={SHARE} size={22} /><span>공유</span>
        </button>
      </div>
      {shareMsg && <p className="hint" role="status">{shareMsg}</p>}

      {/* ④ 한 줄 소개 · 세부 업종 */}
      {summaryKo && <p className="pd-summary">{summaryKo}</p>}
      {rd?.type && rd.type !== cat && <p className="pd-type">{rd.type}</p>}

      {/* ⑤ 이 근처 PINLOG 추천: NOL 상세의 상품 목록 자리에 우리 DB 음식점·명소를 가까운 순으로 보여 준다 */}
      <section className="pd-sec pd-picks" aria-label="이 근처 PINLOG 추천 맛집·명소">
        <SectionTitle title="이 근처 맛집·명소" note="PINLOG에 저장된 장소를 가까운 순으로 보여 드려요." />
        {picks === 'loading' && <p className="hint" role="status">주변 추천을 불러오는 중…</p>}
        {picks === 'login' && <p className="hint">로그인하면 PINLOG에 저장된 근처 맛집·명소를 볼 수 있어요. <a className="link" href="/login?account=1">로그인</a></p>}
        {picks === 'error' && <p className="hint" role="status">주변 추천을 불러오지 못했어요. <button type="button" className="link" onClick={() => setPicksTry(n => n + 1)}>다시 시도</button></p>}
        {Array.isArray(picks) && picks.length === 0 && <p className="hint">반경 약 2km 안에 저장된 맛집·명소가 아직 없어요.</p>}
        {Array.isArray(picks) && picks.length > 0 && (
          <>
            <ul className="pd-pick-rail" aria-label="이 근처 맛집·명소">
              {(picksAll ? picks : picks.slice(0, 6)).map(a => {
                const food = practicalKindOf(a.kind) === 'food'
                const cat = food ? (a.kind === 'cafe' ? 'cafe' : 'restaurant') : 'sight'
                // 사진이 없어도 무엇을 파는지 보이게: DB cuisine·상호명 → 음식 종류 아이콘·라벨
                const dish = food ? poiCuisineOf(a) : {}
                // 실제 가게 사진(첨부 간사이 패키지)이 우선, 없으면 음식 대표 사진(예시)
                const real = realOf(a)
                return (
                  <li key={a.key}>
                    <button type="button" className="pd-pick-card" aria-label={`${a.name} 상세 보기`}
                      onClick={() => setSub({ id: 'pinlog-' + a.key, name: a.name, address: a.address ?? a.area ?? '', lat: a.lat, lng: a.lng, cat, source: 'google',
                        country: p.country, area: a.area, minimal: true, ...dish, nativeName: a.native, priceLabel: a.price, openingHours: a.openingHours, sourceLabel: a.sourceLabel, sourceUrl: a.sourceUrl })}>
                      <PickThumb url={real ?? sampleOf(a.key)?.url} sample={!real && !!sampleOf(a.key)} label={dish.cuisineLabel} icon={iconOf({ cat, cuisine: dish.cuisine })} />
                      <b>{a.name}</b>
                      <span>{[food ? [dish.cuisineLabel ?? a.tag ?? '음식점', !real && sampleOf(a.key) ? '대표 사진' : ''].filter(Boolean).join(' · ') : (a.tag ?? '관광명소'), formatDistance(a.distanceM)].filter(Boolean).join(' · ')}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {/* 대표 사진 출처(CC 라이선스 표기). 실제 가게 사진이 아님을 함께 밝힌다. */}
            {pickSamples.length > 0 && (
              <p className="pd-credit">
                &lsquo;대표 사진&rsquo;은 음식 종류를 보여 주는 예시로 이 가게의 사진이 아니에요. 사진: {pickSamples.map((ph, i) => (
                  <span key={ph.url}>{i ? ', ' : ''}<a href={ph.page} target="_blank" rel="noreferrer">{cuisinePhotoCredit(ph)}</a></span>
                ))} (Wikimedia Commons)
              </p>
            )}
            {/* 펼치기는 스크롤로 자동, 접기는 직접 누른다 */}
            {picks.length > 6 && !picksAll && <MoreButton className="btn pd-picks-more" onMore={() => setPicksAll(true)}>{`더보기 (${picks.length - 6})`}</MoreButton>}
            {picks.length > 6 && picksAll && <button type="button" className="btn pd-picks-more" onClick={() => setPicksAll(false)}>접기</button>}
          </>
        )}
      </section>

      {/* ⑤ 공식 페이지에서 확인한 실용 정보. 값이 없는 항목은 렌더하지 않는다. */}
      {practical && (
        <div className="pd-practical" aria-labelledby="pd-practical-title">
          <div className="pd-practical-head">
            <b id="pd-practical-title">실용 정보</b>
            {showOpen && <em className={'pd-open ' + (openNow ? 'on' : 'off')}>{openNow ? '영업 중' : '영업 종료'}</em>}
          </div>
          <dl>
            {hours && (
              <div>
                <dt>{practical.kind === 'sight' ? '관람 시간' : '영업시간'}</dt>
                <dd>
                  {hours}
                  {rd?.hours ? <small> · Google</small> : p.openingHours ? <small> · OpenStreetMap</small> : null}
                </dd>
              </div>
            )}
            {practical.closed && <div><dt>휴무·휴관</dt><dd>{practical.closed}</dd></div>}
            {practical.storeType && <div><dt>매장 종류</dt><dd>{practical.storeType}</dd></div>}
            {practical.products && <div><dt>주요 상품</dt><dd>{practical.products}</dd></div>}
            {practical.admission && <div><dt>입장료</dt><dd>{practical.admission}</dd></div>}
            {practical.reservation && <div><dt>예약</dt><dd>{practical.reservation}</dd></div>}
            {practical.payment && <div><dt>결제</dt><dd>{practical.payment}</dd></div>}
            {practical.solo && <div><dt>혼밥</dt><dd>{practical.solo}</dd></div>}
            {practical.station && <div><dt>가까운 역</dt><dd>{practical.station}</dd></div>}
            {practical.access && <div><dt>찾아가기</dt><dd>{practical.access}</dd></div>}
          </dl>
          {!!practical.menu?.length && (
            <div className="pd-practical-menu">
              <b>대표 메뉴</b>
              <ul>
                {practical.menu.map(item => <li key={item}>{item}</li>)}
              </ul>
              {practical.menuUrl && <a href={practical.menuUrl} target="_blank" rel="noreferrer">메뉴·상품 안내</a>}
            </div>
          )}
          <p className="pd-practical-source">
            출처: <a href={practical.officialUrl} target="_blank" rel="noreferrer">{practical.sourceLabel}</a>
            {practical.extraSources?.map(s => (
              <span key={s.url}> · <a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>
            ))}
            {' '}· {practical.checkedAt} 확인{freshnessSuffix({ kind: 'placeDetails', checkedAt: practical.checkedAt, sourceKind: 'official', sourceUrl: practical.officialUrl })}
          </p>
          <p className="pd-practical-note">공식 안내에서 확인된 값만 표시합니다. 확인되지 않은 항목은 비워 두었어요.</p>
        </div>
      )}

      {/* ⑥ 기본정보 (회색 상자: 라벨 + 값) */}
      <h3 className="pd-sec-title">기본정보</h3>
      <dl className="pd-info">
        <div><dt>주소</dt><dd>{p.address}</dd></div>
        {website && <div><dt>홈페이지</dt><dd><a href={website} target="_blank" rel="noreferrer">{website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></dd></div>}
        {p.phone && <div><dt>전화</dt><dd><a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>{p.phone}</a></dd></div>}
        {(practical?.access ?? practical?.station) && <div><dt>가는 방법</dt><dd>{practical?.access ?? practical?.station}</dd></div>}
        {p.sourceUrl && <div><dt>출처</dt><dd><a href={p.sourceUrl} target="_blank" rel="noreferrer">{p.sourceLabel ?? '원문'}</a></dd></div>}
        <div><dt>더 보기</dt><dd className="pd-links">
          <a href={placeUrl(p)} target="_blank" rel="noreferrer">Google 지도</a>
          {rd?.photosUrl && <a href={rd.photosUrl} target="_blank" rel="noreferrer">사진</a>}
          {rd?.reviewsUrl && <a href={rd.reviewsUrl} target="_blank" rel="noreferrer">후기</a>}
          {/* 일본 음식점: 검증된 상세 URL이 없으면 일본어 상점명 검색 링크만 제공한다 */}
          {tabelog && <a href={tabelog} target="_blank" rel="noreferrer">타베로그</a>}
        </dd></div>
      </dl>

      {/* ⑥ 현지에서 길묻기(현지어 이름·주소를 크게 보여 주기) + 길찾기 */}
      <div className="pd-route">
        <button type="button" className="btn" aria-expanded={ask} onClick={() => setAsk(a => !a)}>현지에서 길묻기</button>
        <a className="btn primary" href={directionsUrl(p)} target="_blank" rel="noreferrer">길찾기</a>
      </div>
      {ask && (
        <div className="pd-ask" lang={p.country === 'JP' ? 'ja' : undefined}>
          {p.country === 'JP' && <p>ここへ行きたいです。</p>}
          {/* 현지인이 읽을 수 있는 이름만 크게 보여 준다(원어명이 없고 이름이 한글이면 생략, 주소로 대신) */}
          {(native ?? (/[가-힣]/.test(p.name) ? '' : p.name)) && <b>{native ?? p.name}</b>}
          <span>{p.address}</span>
        </div>
      )}

      {/* ⑨ 이용 가능 시간: 공식 실용 정보가 없는 장소만 기존 표시를 유지한다. */}
      {!practical && (showOpen || hours) && (
        <div className="pd-hours-box">
          <span>이용 가능 시간</span>
          {showOpen && <em className={'pd-open ' + (openNow ? 'on' : 'off')}>{openNow ? '영업 중' : '영업 종료'}</em>}
          {hours && <b className="pd-hours">{hours}</b>}
          {!rd?.hours && p.openingHours && <small className="pd-hours-src">OpenStreetMap 원문</small>}
        </div>
      )}

      {/* ⑩ 후기 요약·후기 원문 (최대 3개, 접어서 상세 길이를 줄인다) */}
      {(gistKo || !!rd?.reviews.length) && (
        <h3 className="pd-sec-title">
          {p.rating != null && <><span className="pd-star" aria-hidden="true">★</span> {p.rating.toFixed(1)} · </>}
          리뷰{p.ratingCount ? ` (${p.ratingCount.toLocaleString('ko-KR')})` : ''}
        </h3>
      )}
      {gistKo && (
        <div className="pd-gist">
          <p>{gistKo}</p>
          <small>{rd?.reviewSummary?.note ?? '후기 요약'}</small>
        </div>
      )}
      {!!rd?.reviews.length && (
        <>
          <ul className="pd-reviews">
            {rd.reviews.slice(0, 3).map((r, i) => (
              <li key={i}>
                <span className="pd-review-head"><b>{r.author}</b>{r.rating != null && <em>★ {r.rating}</em>}{r.when && <small>{r.when}</small>}</span>
                <p>{r.text}</p>
              </li>
            ))}
          </ul>
          {rd.reviewsUrl && <a className="btn pd-reviews-all" href={rd.reviewsUrl} target="_blank" rel="noreferrer">Google 리뷰 전체보기</a>}
        </>
      )}

      {/* ⑧ 주변 대체 장소: 기존 DB API 를 버튼을 눌렀을 때만 호출한다. */}
      <details className="pd-alt">
        <summary>방문이 어려울 때 · 주변 대체 장소</summary>
        <p className="pd-alt-lead">같은 음식 종류나 카테고리의 장소를 실제 직선거리 순으로 찾습니다. 확인된 정보만 표시해요.</p>
        <button type="button" className="btn" onClick={() => void findAlternatives()} disabled={alternatives === 'loading'}>
          {alternatives === 'loading' ? '찾는 중…' : alternatives === 'idle' ? '주변에서 찾기' : '다시 찾기'}
        </button>
        {alternatives === 'error' && <p className="hint" role="status">주변 장소를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
        {Array.isArray(alternatives) && alternatives.length === 0 && (
          <p className="hint">반경 약 2km 안에서 같은 음식·카테고리 장소를 찾지 못했어요.</p>
        )}
        {Array.isArray(alternatives) && alternatives.length > 0 && (
          <ul className="pd-alt-list">
            {alternatives.map(a => (
              <li key={a.key}>
                <a className="pd-alt-name" href={`https://www.google.com/maps/search/?api=1&query=${a.lat},${a.lng}`} target="_blank" rel="noreferrer">
                  {a.name}
                  {a.native && a.native !== a.name && <span lang={p.country === 'JP' ? 'ja' : undefined}> {a.native}</span>}
                </a>
                <small>{[a.tag ?? a.cuisine, formatDistance(a.distanceM), a.price].filter(Boolean).join(' · ')}</small>
                {a.openingHours && <small>{a.openingHours}</small>}
                {a.address && <small>{a.address}</small>}
                {a.sourceUrl && <a className="pd-alt-src" href={a.sourceUrl} target="_blank" rel="noreferrer">{a.sourceLabel ?? '출처'}</a>}
              </li>
            ))}
          </ul>
        )}
      </details>

      {/* 복사 결과: 화면을 가리지 않는 짧은 Toast (1.8초) */}
      {toast && <div key={toast.id} className="pd-toast" role="status" aria-live="polite" aria-atomic="true">{toast.text}</div>}
    </section>
  )
}

/**
 * 지도 마커 바로 위에 뜨는 작은 카드 (트리플식 미리보기, 사용자 승인 2026-12-07).
 * 사진·이름·종류만 보여 주고 저장·일정 추가·자세히 보기만 둔다. 나머지는 전체 화면 상세(PlaceDetail)에서.
 * Google 호출은 없다: 이미 가진 장소 정보와 첨부 사진·음식 종류 예시 사진만 쓴다.
 */
export function PlacePeek({ place: p, alias, saved, onToggleSave, onAdd, addLabel, onMore, onClose }: {
  place: PlaceInfo
  alias?: string
  saved?: boolean
  onToggleSave?: (alias?: string) => void
  // 일정에 없는 장소만: 고른 일차 끝에 바로 넣는다
  onAdd?: () => void
  addLabel?: string
  onMore: () => void
  onClose: () => void
}) {
  const koName = useKoName(p.name)
  const title = alias ?? koName
  const kIdx = useKansaiPhotoIndex()
  const photo = kIdx ? findKansaiPhoto(kIdx, { id: p.id, names: [p.name, alias, p.nativeName], lat: p.lat, lng: p.lng })?.u : undefined
  const sample = photo ? undefined : cuisinePhotoOf(p)
  const ref = useRef<HTMLDivElement>(null)
  // 열리면 카드로 포커스를 옮겨 키보드·화면 낭독기 사용자가 바로 읽고 조작할 수 있게 한다(화면은 움직이지 않음).
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [p.id])
  return (
    <div ref={ref} className="map-peek" role="dialog" aria-label={`${title} 미리보기`} tabIndex={-1}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
      {/* 사진·이름을 눌러도 자세히 보기. 접근 이름은 보이는 글자(이름·종류)와 같게 둔다(label-content-name-mismatch). */}
      <button type="button" className="map-peek-main" onClick={onMore}>
        <PickThumb url={photo ?? sample?.url} sample={!photo} label={p.cuisineLabel} icon={iconOf(p)} />
        <span className="map-peek-text">
          <b>{title}</b>
          <small>{[p.cuisineLabel ?? catOf(p.cat)?.label ?? '장소', p.area].filter(Boolean).join(' · ')}</small>
          {!photo && sample && <small>사진은 음식 종류 예시(이 가게 아님)</small>}
        </span>
      </button>
      <button type="button" className="icon map-peek-close" aria-label="미리보기 닫기" onClick={onClose}><Icon d={I.close} size={16} /></button>
      <div className="map-peek-acts">
        {onToggleSave && (
          <button type="button" className={'btn act-heart' + (saved ? ' on' : '')} aria-pressed={!!saved} onClick={() => onToggleSave(saved ? undefined : title)}>
            <Icon d={I.heart} size={16} />{saved ? '저장됨' : '저장'}
          </button>
        )}
        {onAdd && <button type="button" className="btn" onClick={onAdd}><Icon d={I.plus} size={16} />{addLabel ?? '일정 추가'}</button>}
        <button type="button" className="btn primary" onClick={onMore}>자세히 보기</button>
      </div>
    </div>
  )
}
