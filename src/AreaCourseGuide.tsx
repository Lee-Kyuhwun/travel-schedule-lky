/**
 * @file AreaCourseGuide.tsx — 여행 홈의 지역별 가이드·테마 코스
 *
 * 역할: 17개 지역의 성격·여행 목적·대표 장소를 매거진 형태로 보여주고, 8개 테마 코스에서
 *       원하는 장소만 골라 기존 일정에 추가하게 한다.
 * 원칙:
 *  - 장소는 기존 `SPOTS` key 만 쓴다. 이 화면은 외부 API·DB 를 호출하지 않는다.
 *  - 일정 추가는 사용자가 버튼을 눌렀을 때만 실행하고, 이미 일정에 있는 장소는 선택지에서 빼고
 *    추가 단계에서도 한 번 더 건너뛴다. 기존 일정을 덮어쓰지 않는다.
 *  - 이동 시간은 추정임을 화면에 명시한다. 체류시간·최적화 조건은 건드리지 않는다.
 * 의존성: `areaGuide.ts`, `curation.ts`(Spot), `ui`(Button·FilterChip), `freshness`, `TripDiscovery`의 사진.
 */

import { useEffect, useMemo, useState } from 'react'
import type { City } from './cities'
import type { Spot } from './curation'
import {
  AREA_CHECKED_AT, COURSE_ESTIMATE_NOTE,
  areaGuidesOfCity, areaPlaces, courseStops, selectableStops, themeCoursesOfCity,
  type AreaGuide, type ThemeCourse,
} from './areaGuide'
import { Button, FilterChip } from './ui'
import { freshnessSuffix } from './freshness'
import { SpotPhoto } from './TripDiscovery'

type Props = {
  city: City
  /** 이미 일정에 들어 있는 카탈로그 장소 key. 선택 기본값에서 뺀다. */
  planned: ReadonlySet<string>
  dayOptions: { value: number; label: string }[]
  busy: boolean
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  /** 선택한 장소 key 를 기존 일정의 한 일차에 추가한다. 중복은 호출자가 건너뛴다. */
  onAdd: (keys: string[], day: number, title: string) => void
}

const CITY_LABEL: Record<string, string> = { osaka: '오사카', kyoto: '교토', nara: '나라' }

function SourceLine({ sources }: { sources: { label: string; url: string }[] }) {
  return (
    <p className="jt-source">
      공식 안내 확인일 {AREA_CHECKED_AT}{freshnessSuffix({ kind: 'generalGuide', checkedAt: AREA_CHECKED_AT, sourceUrl: sources[0]?.url ?? null })} ·{' '}
      {sources.map((source, index) => (
        <span key={source.url}>{index > 0 && ' · '}<a href={source.url} target="_blank" rel="noreferrer">{source.label} ↗</a></span>
      ))}
    </p>
  )
}

function PlaceRow({ spot, saved, onOpen, onSave }: {
  spot: Spot; saved: boolean; onOpen: () => void; onSave: () => void
}) {
  return (
    <li className="jt-place">
      <button type="button" className="jt-place-main" onClick={onOpen} aria-label={`${spot.ko} 상세 보기`}>
        <SpotPhoto spot={spot} className="jt-photo" plain />
        <span className="jt-place-body">
          <span className="jt-place-meta">{spot.tag} · {spot.area}</span>
          <b>{spot.ko}</b>
          <small lang="ja">{spot.ja}</small>
        </span>
      </button>
      <button type="button" className={'jt-save' + (saved ? ' on' : '')} aria-pressed={saved}
        aria-label={`${spot.ko} ${saved ? '저장됨 · 저장 해제' : '저장'}`} onClick={onSave}>
        {saved ? '저장됨' : '저장'}
      </button>
    </li>
  )
}

function AreaArticle({ area, areas, saved, onOpen, onSave, onArea }: {
  area: AreaGuide
  areas: AreaGuide[]
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  onArea: (id: string) => void
}) {
  const places = areaPlaces(area)
  const nearby = area.nearby.flatMap(id => {
    const found = areas.find(item => item.id === id)
    return found ? [found] : []
  })
  return (
    <article className="jt-article ag-article" aria-labelledby={'ag-area-' + area.id}>
      <div className="ag-hero">
        {places[0] && <SpotPhoto spot={places[0]} className="ag-photo" plain />}
        <div className="ag-hero-body">
          <p className="jt-kicker">{CITY_LABEL[area.city]} · {area.ja}</p>
          <h3 id={'ag-area-' + area.id}>{area.ko}</h3>
          <p className="ag-stations">주요 역 · {area.stations.join(' / ')}</p>
        </div>
      </div>
      <p className="jt-lead">{area.intro}</p>
      <div className="jt-tags" role="group" aria-label={`${area.ko} 여행 목적`}>
        {area.purposes.map(purpose => <span key={purpose} className="jt-tag">{purpose}</span>)}
      </div>
      <dl className="jt-facts">
        <div><dt>대표 관광지</dt><dd><ul className="jt-subtypes">{area.sights.map(item => <li key={item}>{item}</li>)}</ul></dd></div>
        <div><dt>먹거리</dt><dd><ul className="jt-subtypes">{area.foods.map(item => <li key={item}>{item}</li>)}</ul></dd></div>
        <div><dt>쇼핑</dt><dd><ul className="jt-subtypes">{area.shopping.map(item => <li key={item}>{item}</li>)}</ul></dd></div>
        <div>
          <dt>주변 연계</dt>
          <dd>
            <div className="jt-tags">
              {nearby.map(item => (
                <button key={item.id} type="button" className="jt-tag" onClick={() => onArea(item.id)}>{item.ko}</button>
              ))}
            </div>
            <span className="jt-note">같은 날 묶기 좋은 지역입니다. 실제 이동 시간은 교통편에 따라 달라져요.</span>
          </dd>
        </div>
      </dl>
      <div className="jt-places-head">
        <h4>PINLOG에 있는 {area.ko} 장소</h4>
        <small>장소를 열면 기존 상세에서 저장·일정 추가·지도 보기를 할 수 있어요.</small>
      </div>
      {places.length
        ? <ul className="jt-places">{places.map(spot => (
          <PlaceRow key={spot.key} spot={spot} saved={saved(spot)} onOpen={() => onOpen(spot)} onSave={() => onSave(spot)} />
        ))}</ul>
        : <p className="jt-empty">이 지역은 PINLOG 카탈로그에 연결된 장소가 아직 없어요. 위 관광지·먹거리·쇼핑 안내와 공식 링크로 계획을 세우고, 지도 탐색에서 장소를 찾아 추가하세요.</p>}
      <SourceLine sources={area.sources} />
    </article>
  )
}

function CourseArticle({ course, planned, dayOptions, busy, saved, onOpen, onSave, onAdd }: {
  course: ThemeCourse
  planned: ReadonlySet<string>
  dayOptions: { value: number; label: string }[]
  busy: boolean
  saved: (spot: Spot) => boolean
  onOpen: (spot: Spot) => void
  onSave: (spot: Spot) => void
  onAdd: Props['onAdd']
}) {
  const stops = courseStops(course)
  const [picked, setPicked] = useState<string[]>(() => selectableStops(course, planned))
  const [d, setD] = useState(0)
  const selected = new Set(picked)
  const openStops = course.stops.filter(stop => !planned.has(stop.key))
  const allPicked = openStops.length > 0 && openStops.every(stop => selected.has(stop.key))
  const toggle = (key: string) => {
    setPicked(prev => prev.includes(key) ? prev.filter(item => item !== key) : [...prev, key])
  }
  const toggleAll = () => {
    setPicked(allPicked ? [] : openStops.map(stop => stop.key))
  }
  const hero = stops[0]?.spot
  return (
    <article className="jt-article ag-article" aria-labelledby={'ag-course-' + course.id}>
      <div className="ag-hero">
        {hero && <SpotPhoto spot={hero} className="ag-photo" plain />}
        <div className="ag-hero-body">
          <p className="jt-kicker">{course.kicker}</p>
          <h3 id={'ag-course-' + course.id}>{course.title}</h3>
          <p className="ag-stations">권장 범위 · {course.span}</p>
        </div>
      </div>
      <p className="jt-lead">{course.intro}</p>
      <p className="jt-note">{COURSE_ESTIMATE_NOTE} 아래 코스는 장소 순서만 제안하며, 일정에 넣은 뒤 기존 ‘동선 최적화’로 다시 정렬할 수 있습니다.</p>
      <div className="jt-places-head">
        <h4>코스 장소 {course.stops.length}곳</h4>
        <small>추가할 장소만 고르세요. 이미 일정에 있는 곳은 자동으로 빠집니다.</small>
      </div>
      <ul className="ag-stops">
        {stops.map(({ spot, note }, index) => {
          const inTrip = planned.has(spot.key)
          return (
            <li key={spot.key} className="ag-stop">
              <label className="ag-stop-main">
                <input type="checkbox" checked={inTrip || selected.has(spot.key)} disabled={inTrip}
                  onChange={() => toggle(spot.key)} />
                <span className="jt-place-body">
                  <b>{index + 1}. {spot.ko}</b>
                  <small>{note} · {spot.area}</small>
                  <small lang="ja">{spot.ja}</small>
                </span>
              </label>
              <span className="ag-stop-actions">
                {inTrip && <small className="jt-note">일정에 있음</small>}
                <button type="button" className="link" onClick={() => onOpen(spot)}>상세</button>
                <button type="button" className={'jt-save' + (saved(spot) ? ' on' : '')} aria-pressed={saved(spot)}
                  aria-label={`${spot.ko} ${saved(spot) ? '저장됨 · 저장 해제' : '저장'}`} onClick={() => onSave(spot)}>
                  {saved(spot) ? '저장됨' : '저장'}
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      <div className="ag-add">
        <div className="jt-tags">
          <button type="button" className="jt-tag" onClick={toggleAll}>{allPicked ? '전체 해제' : '전체 선택'}</button>
          <span className="jt-note">{picked.length}곳 선택됨</span>
        </div>
        {dayOptions.length > 0 ? (
          <div className="ag-add-row">
            <label className="ag-day">
              <span>추가할 일차</span>
              <select value={Math.min(d, dayOptions.length - 1)} onChange={event => setD(+event.target.value)}>
                {dayOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
            <button type="button" className="btn strong" disabled={busy || picked.length === 0}
              onClick={() => onAdd(picked, Math.min(d, dayOptions.length - 1), course.title)}>
              {busy ? '추가하는 중…' : `선택한 ${picked.length}곳 일정에 추가`}
            </button>
          </div>
        ) : <p className="jt-empty">일정 일차가 없어 장소를 추가할 수 없어요.</p>}
      </div>
      <SourceLine sources={course.sources} />
    </article>
  )
}

export function AreaCourseGuide({ city, planned, dayOptions, busy, saved, onOpen, onSave, onAdd }: Props) {
  const [view, setView] = useState<'areas' | 'courses'>('areas')
  const [cityId, setCityId] = useState(city.id)
  const areas = useMemo(() => areaGuidesOfCity(cityId), [cityId])
  const courses = useMemo(() => themeCoursesOfCity(cityId), [cityId])
  const [areaId, setAreaId] = useState(() => areaGuidesOfCity(city.id)[0]?.id ?? '')
  const [courseId, setCourseId] = useState(() => themeCoursesOfCity(city.id)[0]?.id ?? '')

  // 여행 도시가 바뀌면 그 도시의 첫 지역·코스로 맞춘다.
  useEffect(() => {
    setCityId(city.id)
    setAreaId(areaGuidesOfCity(city.id)[0]?.id ?? '')
    setCourseId(themeCoursesOfCity(city.id)[0]?.id ?? '')
  }, [city.id])

  const switchCity = (id: string) => {
    setCityId(id)
    setAreaId(areaGuidesOfCity(id)[0]?.id ?? '')
    setCourseId(themeCoursesOfCity(id)[0]?.id ?? '')
  }
  const area = areas.find(item => item.id === areaId) ?? areas[0]
  const course = courses.find(item => item.id === courseId) ?? courses[0]
  if (!area || !course) return null

  return (
    <section className="jt-guide ag-guide" aria-labelledby="ag-title">
      <header className="jt-head">
        <div>
          <p className="jt-kicker">AREA · COURSE · 오사카 교토 나라</p>
          <h2 id="ag-title">동네를 알고, 하루를 고른다</h2>
          <p>지역의 성격과 대표 장소를 먼저 읽고, 마음에 드는 코스에서 장소만 골라 일정에 넣으세요. 기존 일정은 덮어쓰지 않고, 이미 들어 있는 장소는 다시 추가하지 않습니다.</p>
        </div>
        <div className="jt-head-actions">
          <Button onClick={() => setView('areas')}>지역 가이드</Button>
          <Button onClick={() => setView('courses')}>추천 코스</Button>
        </div>
      </header>

      <div className="jt-tabs" role="group" aria-label="가이드 종류">
        <button type="button" aria-pressed={view === 'areas'} className={view === 'areas' ? 'on' : ''} onClick={() => setView('areas')}>지역 가이드</button>
        <button type="button" aria-pressed={view === 'courses'} className={view === 'courses' ? 'on' : ''} onClick={() => setView('courses')}>추천 코스</button>
      </div>

      <div className="jt-chips" role="group" aria-label="도시 선택">
        {(['osaka', 'kyoto', 'nara'] as const).map(id => (
          <FilterChip key={id} active={cityId === id} onClick={() => switchCity(id)}>{CITY_LABEL[id]}</FilterChip>
        ))}
      </div>

      {view === 'areas' ? (
        <div className="jt-panel">
          <div className="jt-chips" role="group" aria-label={`${CITY_LABEL[cityId]} 지역`}>
            {areas.map(item => (
              <FilterChip key={item.id} active={area.id === item.id} onClick={() => setAreaId(item.id)}>{item.ko}</FilterChip>
            ))}
          </div>
          <AreaArticle key={area.id} area={area} areas={areas} saved={saved} onOpen={onOpen} onSave={onSave} onArea={setAreaId} />
        </div>
      ) : (
        <div className="jt-panel">
          <div className="jt-chips" role="group" aria-label={`${CITY_LABEL[cityId]} 추천 코스`}>
            {courses.map(item => (
              <FilterChip key={item.id} active={course.id === item.id} onClick={() => setCourseId(item.id)}>{item.title}</FilterChip>
            ))}
          </div>
          <CourseArticle key={course.id} course={course} planned={planned} dayOptions={dayOptions} busy={busy}
            saved={saved} onOpen={onOpen} onSave={onSave} onAdd={onAdd} />
        </div>
      )}

      <details className="jt-method">
        <summary>지역·코스 기준과 한계</summary>
        <p>지역 설명은 오사카 관광국·교토시 공식 여행 가이드·Visit Nara와 기존 PINLOG 장소 소개에서 확인한 범위로 작성했습니다. 확인일 {AREA_CHECKED_AT} 이후 시설·영업 정보는 달라질 수 있습니다.</p>
        <p>코스의 이동 시간은 추정치이며 실제 경로·소요 시간을 측정하지 않았습니다. 체류 시간을 고정하지 않고 장소 목록만 일정에 넣으므로, 기존 동선 최적화가 평소처럼 순서를 계산합니다.</p>
        <p>카탈로그에 현지 장소가 없는 지역(예: 우지)은 다른 지역 장소로 채우지 않고 공식 안내와 검색 안내만 보여줍니다.</p>
      </details>
    </section>
  )
}
