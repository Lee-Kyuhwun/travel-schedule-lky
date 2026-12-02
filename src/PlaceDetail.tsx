/**
 * @file PlaceDetail.tsx — 장소 상세 카드(사진 갤러리·정보·저장·일정 추가·길찾기)
 *
 * 역할: 지도 카드·도시 탐색·보관함이 같은 상세 UI 를 쓰도록 한 곳에 모은 재사용 컴포넌트.
 * 의존성: `places.ts`(useDetail·nativeOf), `translate.ts`(useKoText), `placeName`(useKoName), `logic.ts`(카테고리·평점·URL).
 * 데이터 흐름: place(PlaceInfo) → useDetail 로 사진/후기 조회 → 갤러리·정보 렌더 → 버튼은 부모 콜백 호출.
 * Java 대응: 재사용 가능한 JSP tag file / Thymeleaf fragment. 상태는 부모가 갖고 이 컴포넌트는 표시+이벤트만 담당한다.
 * 학습 문법: Props 타입 정의, 옵셔널 Props, 조건부 렌더링, 배열 map 과 key, 옵셔널 체이닝, 훅 규칙(최상위 호출).
 */

// 장소 상세 카드 (트리플 앱 참고).
// 지도 카드·보관함·여행 탐색에서 같은 모양을 쓰도록 한 곳에 모았다.
// 사진은 Google Places 사진 URL 을 그대로 쓰고(저장하지 않음), 출처(작성자)를 사진마다 표기한다.
import { useEffect, useRef, useState } from 'react'
import { catOf, placeUrl, ratingLabel, tabelogLink, type PlaceInfo } from './logic'
import { I, Icon } from './Cover'
import { nativeOf, placeQuotaDead, retryDetail, useDetail, PLACE_QUOTA_MESSAGE } from './places'
import { useCommonsPhotos } from './photos'
import { useKoText } from './translate'
import { useKoName } from './placeName'
import { copyText, placeNameCopies } from './copy'
import { canShowOpenStatus, practicalForPlace } from './placePractical'
import { freshnessSuffix } from './freshness'
import { formatDistance, loadNearbyAlternatives, type NearbyAlternative } from './lib/nearbyAlternatives'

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
  // 검색 결과는 카드가 열릴 때 상세를 한 번 조회한다.
  // DB·자체 추천으로 만든 최소 카드는 자동 호출하지 않고, 아래 버튼을 눌렀을 때만 GetPlace를 쓴다.
  const rich = useDetail(p.id, p.country, !p.minimal)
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
  // 이름 입력이 필요한 동작: 새로 보관함에 저장하거나 일정에 추가할 때
  const needsName = (!saved && !!onToggleSave) || (!!add && !inPlan)
  // Google 사진이 없을 때(데모 키 포함) Wikimedia Commons 에서 장소 사진을 찾는다.
  // 훅이므로 조건문 밖(컴포넌트 최상위)에서 호출한다.
  const googlePhotos = rd?.photos ?? []
  // Google 상세가 실패해도 좌표는 알고 있으므로 Commons 는 계속 시도한다
  // Google 상세를 아직 부르지 않은 최소 카드에서도 무료 Commons 사진은 먼저 보여준다.
  const commons = useCommonsPhotos(p, native, rd ? googlePhotos.length === 0 : rich === 'error' || p.minimal === true)
  // 갤러리 후보: Google 우선, 없으면 Commons. 두 소스를 같은 모양으로 맞춘다.
  const shots: { url: string; credit?: string; page?: string; license?: string }[] = googlePhotos.length
    ? googlePhotos.map(ph => ({ url: ph.url, credit: ph.credit }))
    : (commons ?? []).map(ph => ({ url: ph.url, credit: ph.credit, page: ph.page, license: ph.license }))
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
  // 다른 장소로 바뀌면 이전 안내·Toast·주변 결과를 정리한다.
  useEffect(() => {
    setAsk(false); setShareMsg(''); setToast(null); setAlternatives('idle')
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
          <small className="pd-meta">{[p.cuisineLabel ?? cat, p.area].filter(Boolean).join(' · ')}</small>
          <span className="pd-rating">
            {p.rating != null
              ? <small className="rating"><span className="pd-star" aria-hidden="true">★</span> {p.rating.toFixed(1)} <span className="pd-count">({(p.ratingCount ?? 0).toLocaleString('ko-KR')}) · Google</span></small>
              : <small className="rating none">{ratingLabel(p)}</small>}
            {priceLabel && <small className="pd-price">{priceLabel}</small>}
          </span>
        </div>
      </div>

      {/* 사진 갤러리: 가로 스와이프(스크롤 스냅).
          사진이 없거나 모두 로딩에 실패하면 이 영역을 아예 렌더하지 않아
          기본 이미지·깨진 아이콘·빈 칸이 남지 않는다. 아래 정보가 바로 올라온다. */}
      {usable.length > 0 && (
        <div className={'pd-gallery' + (usable.length > 1 ? ' many' : '')} role="group" aria-label="장소 사진">
          {usable.map((ph, i) => (
            <figure key={ph.url} className="pd-photo">
              {/* 지연 로딩: 화면 밖 사진은 스크롤할 때 받아온다 */}
              <img src={ph.url} alt={`${title} 사진 ${i + 1}`} loading="lazy" decoding="async"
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
      )}
      {/* 사진 출처 고지: 실제로 그린 사진이 있을 때만 */}
      {usable.length > 0 && (googlePhotos.length ? (
        <p className="pd-credit">사진: Google 지도 사용자 제공</p>
      ) : commons?.length ? (
        <p className="pd-credit">
          사진: <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a>
        </p>
      ) : null)}

      {/* 불러오는 중/실패 상태 */}
      {rich === 'loading' && <p className="hint">장소 정보 불러오는 중…</p>}
      {p.minimal && rich !== 'loading' && rich !== 'error' && (
        <p className="hint pd-minimal">
          {p.id.startsWith('pinlog-')
            ? `DB·OpenStreetMap 정보로 표시하고 있어요. ${p.openingHours ? '영업시간은 OSM 원문이며, ' : ''}평점·리뷰·사진은 확인되지 않았습니다.`
            : <>저장된 이름·좌표로 표시하고 있어요. 평점·사진·영업시간은 필요할 때만 불러옵니다.{' '}
              <button type="button" className="link" onClick={() => retryDetail(p.id, p.country)}>Google 정보 불러오기</button></>}
        </p>
      )}
      {/* 최소 카드도 한도 상태를 숨기지 않는다. Google ID 가 없으면 호출 자체가 없으므로 표시하지 않는다. */}
      {p.minimal && !p.id.startsWith('pinlog-') && rich !== 'loading' && rich !== 'error' && placeQuotaDead() && (
        <p className="hint">{PLACE_QUOTA_MESSAGE}</p>
      )}
      {rich === 'error' && (
        placeQuotaDead()
          ? <p className="hint">{PLACE_QUOTA_MESSAGE}</p>
          : <p className="hint">장소 정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retryDetail(p.id, p.country)}>다시 시도</button></p>
      )}

      {/* ② 이름·일차 입력 (저장·일정 추가에 필요할 때만). Google 이름은 자동으로 채우지 않는다. */}
      {(needsName || (add && !inPlan)) && (
        <div className="pd-entry">
          {needsName && (
            <input className="pd-name" value={entryName} onChange={e => setEntryName(e.target.value)}
              maxLength={80} placeholder="가게 이름" aria-label="저장할 가게 이름" />
          )}
          {add && !inPlan && (
            <select className="pd-day" aria-label="추가할 일차" value={add.value} onChange={e => add.onChange(+e.target.value)}>
              {add.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          )}
        </div>
      )}

      {/* ③ 액션 줄: 저장 · 일정 추가 · 공유 (트리플의 저장하기·일정추가·공유하기 줄. 리뷰쓰기는 자체 리뷰가 없어 두지 않는다) */}
      <div className="pd-actbar">
        {onToggleSave && (
          <button type="button" className={saved ? 'on' : ''} aria-pressed={!!saved}
            disabled={!saved && !entryName.trim()} onClick={() => onToggleSave(entryName.trim() || undefined)}>
            <Icon d={I.bookmark} size={22} /><span>{saved ? '저장됨' : '저장'}</span>
          </button>
        )}
        {add && !inPlan && (
          <button type="button" disabled={!entryName.trim()} onClick={() => add.onSubmit(entryName.trim())}>
            <Icon d={I.cal} size={22} /><span>일정 추가</span>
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
      <dl className="pd-info">
        <div><dt>주소</dt><dd>{p.address}</dd></div>
        {website && <div><dt>홈페이지</dt><dd><a href={website} target="_blank" rel="noreferrer">{website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></dd></div>}
        {p.phone && <div><dt>전화</dt><dd><a href={`tel:${p.phone.replace(/[^\d+]/g, '')}`}>{p.phone}</a></dd></div>}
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
      {gistKo && (
        <div className="pd-gist">
          <p>{gistKo}</p>
          <small>{rd?.reviewSummary?.note ?? '후기 요약'}</small>
        </div>
      )}
      {!!rd?.reviews.length && (
        <details className="pd-more">
          <summary>후기 {rd.reviews.length}개 보기</summary>
          <ul className="pd-reviews">
            {rd.reviews.slice(0, 3).map((r, i) => (
              <li key={i}>
                <span className="pd-review-head"><b>{r.author}</b>{r.rating != null && <em>★ {r.rating}</em>}{r.when && <small>{r.when}</small>}</span>
                <p>{r.text}</p>
              </li>
            ))}
          </ul>
        </details>
      )}

      {/* 복사 결과: 화면을 가리지 않는 짧은 Toast (1.8초) */}
      {toast && <div key={toast.id} className="pd-toast" role="status" aria-live="polite" aria-atomic="true">{toast.text}</div>}
    </section>
  )
}
