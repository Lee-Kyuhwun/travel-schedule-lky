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
import { catOf, placeUrl, ratingLabel, type PlaceInfo } from './logic'
import { I, Icon, iconOf } from './Cover'
import { nativeOf, placeQuotaDead, retryDetail, useDetail, PLACE_QUOTA_MESSAGE } from './places'
import { useCommonsPhotos } from './photos'
import { useKoText } from './translate'
import { useKoName } from './placeName'

// 상세 카드에 필요한 값들. 일정에 추가가 필요 없는 화면(보관함)은 add 를 넘기지 않는다.
export type PlaceDetailProps = {
  // 런타임 장소 정보 (Google)
  place: PlaceInfo
  // 사용자가 붙인 별칭 (있으면 제목으로 쓴다)
  alias?: string
  // 보관함에 저장돼 있는지
  saved?: boolean
  // 보관함 저장/해제
  onToggleSave?: () => void
  // 닫기 버튼 (없으면 표시하지 않음)
  onClose?: () => void
  // 일정에 추가: 일차 선택 + 추가 버튼
  add?: {
    value: number
    onChange: (day: number) => void
    onSubmit: () => void
    options: { value: number; label: string }[]
  }
  // 이미 일정에 있는 항목이면 추가 UI 를 숨긴다
  inPlan?: boolean
}

// 길찾기 URL: 목적지만 지정하면 Google 지도가 현재 위치에서 길을 안내한다
const directionsUrl = (p: PlaceInfo) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(p.name)}&destination_place_id=${encodeURIComponent(p.id)}`

export function PlaceDetail({ place: p, alias, saved, onToggleSave, onClose, add, inPlan }: PlaceDetailProps) {
  // 한국어 이름 (한자·로마자 이름이면 서버에서 음역; 실패하면 원래 이름)
  const name = useKoName(p.name)
  // 상세(사진·후기·영업시간·현지 이름) — 카드가 열릴 때 한 번만 조회한다
  const rich = useDetail(p.id, p.country)
  const rd = rich && typeof rich === 'object' ? rich : null
  // 현지 원문 이름 (일본·중국 등). 없으면 표시하지 않는다
  const native = rd?.nativeName ?? nativeOf(p.id)?.name
  // 영어로 오는 소개·후기 요약은 한국어로 바꿔 보여준다 (실패하면 숨김)
  const summaryKo = useKoText(rd?.summary)
  const gistKo = useKoText(rd?.reviewSummary?.text)
  // 카테고리 라벨
  const cat = catOf(p.cat)?.label ?? '장소'
  // 제목: 별칭 > 한국어 이름
  const title = alias ?? name
  // 사진 링크: 상세에 사진 탭 URL이 있으면 그곳, 없으면 장소 페이지.
  // Google Maps Demo Key 는 사용자 사진·후기를 제공하지 않으므로(표준 결제 키 필요) 대신 지도로 보낸다.
  const photosHref = rd?.photosUrl ?? placeUrl(p)
  // Google 사진이 없을 때(데모 키 포함) Wikimedia Commons 에서 장소 사진을 찾는다.
  // 훅이므로 조건문 밖(컴포넌트 최상위)에서 호출한다.
  const googlePhotos = rd?.photos ?? []
  // Google 상세가 실패해도 좌표는 알고 있으므로 Commons 는 계속 시도한다
  const commons = useCommonsPhotos(p, native, rd ? googlePhotos.length === 0 : rich === 'error')
  // 갤러리 사진: Google 우선, 없으면 Commons. 두 소스를 같은 모양으로 맞춘다.
  const shots: { url: string; credit?: string; page?: string; license?: string }[] = googlePhotos.length
    ? googlePhotos.map(ph => ({ url: ph.url, credit: ph.credit }))
    : (commons ?? []).map(ph => ({ url: ph.url, credit: ph.credit, page: ph.page, license: ph.license }))
  // 아직 확인 중인지: Google 상세(오류 제외) 또는 Commons 응답 대기
  const photosLoading = (rd === null && rich !== 'error') || (!googlePhotos.length && commons === null)

  return (
    <section className="place-detail" aria-label={`${title} 상세`}>
      {/* 닫기 (지도 카드에서만) */}
      {onClose && <button type="button" className="icon pd-x" aria-label="상세 닫기" onClick={onClose}><Icon d={I.close} size={16} /></button>}

      {/* 사진 갤러리: 가로 스와이프(스크롤 스냅). 사진이 없으면 카테고리 기본 이미지 */}
      <div className={'pd-gallery' + (shots.length > 1 ? ' many' : '')} role="group" aria-label="장소 사진">
        {shots.length ? (
          shots.map((ph, i) => (
            <figure key={i} className="pd-photo">
              {/* 지연 로딩: 화면 밖 사진은 스크롤할 때 받아온다 */}
              <img src={ph.url} alt={`${title} 사진 ${i + 1}`} loading="lazy" decoding="async" />
              {/* 사진 제공자 표기: Google 은 작성자, Commons 는 파일 페이지로 연결 */}
              {ph.credit && (
                <figcaption>
                  {ph.page ? <a href={ph.page} target="_blank" rel="noreferrer">{ph.credit}</a> : ph.credit}
                  {ph.license ? ` · ${ph.license}` : ''}
                </figcaption>
              )}
            </figure>
          ))
        ) : (
          <div className="pd-photo pd-fallback" data-cat={p.cat ?? 'other'}>
            <Icon d={iconOf(p)} size={34} />
            {/* 사진이 없는 것이 아니라 API 가 사진을 주지 못한 경우도 있다(데모 키).
                장소가 정말 사진이 없으면 구글 지도에도 사진이 없으므로 같은 안내가 맞다. */}
            <span>{photosLoading ? '사진 불러오는 중…' : rich === 'error' && !placeQuotaDead() ? '사진을 불러오지 못했어요' : '사진을 불러올 수 없어요'}</span>
            {rd && !photosLoading && (
              <a className="link" href={photosHref} target="_blank" rel="noreferrer">Google 지도에서 사진 보기</a>
            )}
          </div>
        )}
      </div>
      {/* 사진 출처 고지 */}
      {googlePhotos.length ? (
        <p className="pd-credit">사진: Google 지도 사용자 제공</p>
      ) : commons?.length ? (
        <p className="pd-credit">
          사진: <a href="https://commons.wikimedia.org" target="_blank" rel="noreferrer">Wikimedia Commons</a>
        </p>
      ) : null}

      {/* 이름·원문·카테고리·주소 */}
      <div className="pd-head">
        <span className="tile"><Icon d={iconOf(p)} /></span>
        <div>
          <b>{title}</b>
          {/* 한국어 이름과 현지 원문을 함께 보여준다 */}
          {native && native !== title && <small className="pd-native">{native}</small>}
          <small>{cat} · {p.address}</small>
        </div>
      </div>

      {/* 평점·평가 수 (출처 표기) + 가격대 */}
      <div className="pd-rating">
        <small className={'rating' + (p.rating == null ? ' none' : '')}>{ratingLabel(p)}</small>
        {rd?.price && <small className="pd-price">{rd.price}</small>}
      </div>

      {/* 불러오는 중/실패 상태 */}
      {rich === 'loading' && <p className="hint">장소 정보 불러오는 중…</p>}
      {rich === 'error' && (
        placeQuotaDead()
          ? <p className="hint">{PLACE_QUOTA_MESSAGE}</p>
          : <p className="hint">장소 정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retryDetail(p.id, p.country)}>다시 시도</button></p>
      )}

      {/* 세부 업종 (예: 게 요리 전문점) */}
      {rd?.type && rd.type !== cat && <p className="pd-type">{rd.type}</p>}
      {/* 한 줄 소개 */}
      {summaryKo && <p className="pd-summary">{summaryKo}</p>}
      {/* 오늘 영업시간 */}
      {rd?.hours && <p className="pd-hours">{rd.hours}</p>}
      {/* 후기 요약 */}
      {gistKo && (
        <div className="pd-gist">
          <p>{gistKo}</p>
          <small>{rd?.reviewSummary?.note ?? '후기 요약'}</small>
        </div>
      )}
      {/* 후기 원문 (최대 3개) */}
      {!!rd?.reviews.length && (
        <ul className="pd-reviews">
          {rd.reviews.slice(0, 3).map((r, i) => (
            <li key={i}>
              <span className="pd-review-head"><b>{r.author}</b>{r.rating != null && <em>★ {r.rating}</em>}{r.when && <small>{r.when}</small>}</span>
              <p>{r.text}</p>
            </li>
          ))}
        </ul>
      )}

      {/* 외부 링크 */}
      <span className="pcard-links">
        <a className="link" href={placeUrl(p)} target="_blank" rel="noreferrer">Google 지도</a>
        {rd?.photosUrl && <a className="link" href={rd.photosUrl} target="_blank" rel="noreferrer">사진 더 보기</a>}
        {rd?.reviewsUrl && <a className="link" href={rd.reviewsUrl} target="_blank" rel="noreferrer">후기 더 보기</a>}
        {rd?.website && <a className="link" href={rd.website} target="_blank" rel="noreferrer">홈페이지</a>}
        {/* 일본 음식점: 타베로그는 일본어 상점명으로 검색해야 매장이 나온다 */}
        {p.country === 'JP' && catOf(p.cat)?.food && (
          <a className="link" href={`https://tabelog.com/rstLst/?vs=1&sa=${encodeURIComponent(rd?.nativeArea ?? p.area ?? '')}&sk=${encodeURIComponent(rd?.nativeName ?? p.name)}`} target="_blank" rel="noreferrer">타베로그</a>
        )}
      </span>

      {/* 동작: 보관함 저장 · 일정 추가 · 길찾기 */}
      <div className="pd-acts">
        {onToggleSave && (
          <button type="button" className={'btn' + (saved ? ' on' : '')} aria-pressed={!!saved} onClick={onToggleSave}>
            {saved ? '저장됨' : '보관함에 저장'}
          </button>
        )}
        {add && !inPlan && (
          <>
            <select className="pd-day" aria-label="추가할 일차" value={add.value} onChange={e => add.onChange(+e.target.value)}>
              {add.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <button type="button" className="btn strong" onClick={add.onSubmit}>일정에 추가</button>
          </>
        )}
        <a className="btn" href={directionsUrl(p)} target="_blank" rel="noreferrer">길찾기</a>
      </div>
    </section>
  )
}
