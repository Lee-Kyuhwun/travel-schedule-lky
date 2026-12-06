/**
 * @file App.tsx — 앱 최상위 컴포넌트: 해시 라우팅 + 내 여행 홈 + 여행 생성/수정 다이얼로그
 *
 * 역할: `#/trip/<id>`(여행 홈), `#/trip/<id>/plan|explore|tools`(지도), `#/explore`, `#/city/<id>`, `#/vault`, `#/usage`, 그 외(홈) 를 골라 화면을 스위칭한다.
 * 의존성: `store.ts`(상태), `Editor`, `Explore`, `Vault`, `cities`, `Cover`.
 * 데이터 흐름: location.hash → hashchange 이벤트 → useState(hash) → 화면 선택. 여행 생성/수정은 update() 로 상태 변경.
 * Java 대응: @Controller + 뷰 리졸버. Next.js 의 파일 라우팅과 별개로, 이 앱은 해시로 화면을 나눈다(SPA 내부 라우팅).
 * 학습 문법: useState/useEffect, 이벤트 리스너 등록·해제, 구조 분해, 조건(삼항) 렌더링, `key`, ref.
 */

// React 훅 import: useEffect(라이프사이클 콜백), useRef(변경 가능한 멤버 필드), useState(상태 필드+setter)
import { Suspense, useEffect, useRef, useState, type FormEvent } from 'react'
// 첫 화면(내 여행)에 필요 없는 화면은 들어갈 때 받는다. 홈이 뜬 뒤 쉬는 시간에 여행 홈·지도를 미리 받아 둔다.
import dynamic from 'next/dynamic'
// 도메인 로직 함수들과 타입 (Java의 유틸 클래스 + DTO import)
import { addDays, dayCount, fmtPeriod, isDate, resizeDays, uid, validateState, type AppState, type Trip } from './logic'
// 전역 상태 저장소 훅 (Spring 의 싱글톤 서비스 주입과 비슷)
import { useStore } from './store'
// 여행 편집 화면 컴포넌트
const Editor = dynamic(() => import('./Editor').then(m => m.Editor))
// 여행 홈 (여행을 고르면 지도보다 먼저 보이는 콘텐츠 화면)
const TripHome = dynamic(() => import('./TripHome').then(m => m.TripHome))
import type { MapScreen } from './TripHome'
const ConviniGuide = dynamic(() => import('./ConviniScreen').then(m => m.ConviniGuide))
const JapanShopping = dynamic(() => import('./JapanShopping').then(m => m.JapanShopping))
import { CONVINI_BRANDS, CONVINI_THEMES, type ConviniBrand, type ConviniTheme } from './convini'
// 삭제 버튼 컴포넌트
import { Del } from './Sheet'
// 표지/아이콘/로고 컴포넌트와 아이콘 상수
import { Cover, I, Icon, Logo } from './Cover'
import { Badge, BottomNavigation, Button } from './ui'
// 여행 탐색 홈·도시 상세 (Google 장소 실시간 탐색)
const CityPage = dynamic(() => import('./Explore').then(m => m.CityPage))
const ExploreHome = dynamic(() => import('./Explore').then(m => m.ExploreHome))
// 보관함 지도 화면
const VaultScreen = dynamic(() => import('./Vault').then(m => m.VaultScreen))
// 개발자용 Google API 사용량 모니터
const UsageScreen = dynamic(() => import('./Usage').then(m => m.UsageScreen))
// 도시 카탈로그 (해시 라우팅에서 id 로 찾기)
import { cityOf } from './cities'
import { citiesOfTrip } from './curation'
import { homeTrips, timeZoneOfCountry, todayInZone, tripStatus, type TripPhase, type TripStatus } from './tripPhase'
// 모바일 공유로 받은 URL을 로그인 전후에 이어 주는 저장소
import { takeShareUrl } from './lib/share'
import { decodeTripShare } from './lib/tripShare'
import type { MapPlaceTarget } from './lib/mapFocus'

// 여행 생성/수정 폼 데이터 타입 (DTO 클래스 역할)
type TripForm = { name: string; city: string; country: string; start: string; end: string; moveTo: number }

// 앱 최상위 컴포넌트 (Spring 의 메인 컨트롤러 같은 진입점)
export default function App() {
  // 전역 상태와 변경/교체 함수를 구조분해로 받음
  const { state, update, replace, status, error, email, signOut, guest } = useStore()
  // URL 해시(#/trip/..) 상태: 간단한 라우팅에 사용
  const [hash, setHash] = useState(location.hash)
  // 여행 추가/수정 다이얼로그 상태 (null 이면 닫힘)
  const [dialog, setDialog] = useState<{ trip?: Trip } | null>(null)
  // 가져오기 결과 알림 메시지 상태
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)
  // 여행 홈에서 '지도에서 보기'로 넘긴 장소와 이미 알고 있는 좌표 (지도 화면이 처음 열릴 때 한 번 읽는다)
  const showPlace = useRef<MapPlaceTarget | undefined>(undefined)
  // 공유 링크: 로그인 후 한 번 읽어 여행·일차를 고르게 한다.
  const [share, setShare] = useState<{ url: string } | null>(null)
  const shareRead = useRef(false)
  const shareRestoreRead = useRef(new Set<string>())
  // 여행 선택 후 편집 화면에 넘길 공유 링크와 기본 일차
  const [shareTarget, setShareTarget] = useState<{ url: string; tripId: string; day: number; at: number } | null>(null)
  // 공유 토큰을 푸는 동안 '없는 여행' 안내가 잠깐 보이지 않게 한다.
  const [shareRestoring, setShareRestoring] = useState(false)

  // 세션 준비가 끝난 뒤 공유 저장소를 한 번만 확인한다. 로그인 화면을 거쳐도 같은 탭이면 남아 있다.
  useEffect(() => {
    if (status === 'loading' || shareRead.current) return
    shareRead.current = true
    const url = takeShareUrl()
    if (url) setShare({ url })
  }, [status])

  // 첫 조회가 끝나면 브라우저가 쉴 때 여행 홈·지도 화면 코드를 미리 받는다(여행을 열 때 대기 없음).
  useEffect(() => {
    if (status === 'loading') return
    const warm = () => { void import('./TripHome'); void import('./Editor') }
    const id = 'requestIdleCallback' in window ? requestIdleCallback(warm) : setTimeout(warm, 500)
    return () => { 'cancelIdleCallback' in window ? cancelIdleCallback(id as number) : clearTimeout(id as ReturnType<typeof setTimeout>) }
  }, [status])

  // 마운트 시 1회 실행되는 콜백 (@PostConstruct)
  useEffect(() => {
    // 해시가 바뀌면 상태 갱신하는 핸들러(람다)
    const onHash = () => setHash(location.hash)
    // 브라우저 해시 변경 이벤트 리스너 등록
    addEventListener('hashchange', onHash)
    // 정리 함수 (@PreDestroy): 리스너 해제
    return () => removeEventListener('hashchange', onHash)
  }, [])

  // 해시 라우팅: #/trip/<id> · #/explore · #/city/<id> · #/vault · #/usage · 그 외는 내 여행 홈
  // #/trip/<id> = 여행 홈, #/trip/<id>/plan|explore|tools = 지도 화면(Editor)의 하위 화면
  const tripMatch = hash.match(/^#\/trip\/([^/?]+)(?:\/(plan|explore|tools|shopping))?/)
  const trip = state.trips.find(t => t.id === tripMatch?.[1])
  const tripScreen = tripMatch?.[2]
  const mapScreen: MapScreen | undefined = tripScreen === 'plan' || tripScreen === 'explore' || tripScreen === 'tools' ? tripScreen : undefined
  const openShopping = tripScreen === 'shopping'
  const shareTokenMatch = hash.match(/[?&]s=([^&]+)/)
  const shareToken = shareTokenMatch ? decodeURIComponent(shareTokenMatch[1]) : ''

  // #/trip/<id>?s=... 로 공유된 여행을 다른 기기에서 열면 상태에 복원한다.
  useEffect(() => {
    if (status === 'loading' || !shareToken) return
    const tripId = tripMatch?.[1]
    if (!tripId) return
    if (state.trips.some(t => t.id === tripId)) return
    if (shareRestoreRead.current.has(shareToken)) return
    shareRestoreRead.current.add(shareToken)
    let cancelled = false
    setShareRestoring(true)
    void decodeTripShare(shareToken).then(result => {
      if (cancelled || !result) return
      update(s => {
        if (!s.trips.some(t => t.id === result.trip.id)) s.trips.push(result.trip)
        for (const v of result.vault) if (!s.vault.some(x => x.placeId === v.placeId)) s.vault.push(v)
      })
      location.hash = '#/trip/' + result.trip.id
    }).finally(() => { if (!cancelled) setShareRestoring(false) })
    return () => { cancelled = true; setShareRestoring(false) }
  }, [status, shareToken, state.trips])
  // 편의점 도감: #/trip/<id>/convini/theme/<theme> 또는 /brand/<brand>
  const conviniMatch = hash.match(/^#\/trip\/([^/]+)\/convini(?:\/(theme|brand)\/([a-z-]+))?$/)
  const conviniTrip = state.trips.find(t => t.id === conviniMatch?.[1])
  const conviniTheme: ConviniTheme | undefined = conviniMatch?.[2] === 'theme'
    ? CONVINI_THEMES.find(t => t.id === conviniMatch[3])?.id : undefined
  const conviniBrand: ConviniBrand | undefined = conviniMatch?.[2] === 'brand'
    ? CONVINI_BRANDS.find(b => b.id === conviniMatch[3])?.id : undefined
  const shoppingCatalogMatch = hash.match(/^#\/trip\/([^/]+)\/japan-shopping(?:\/(convenience))?$/)
  const shoppingCatalogTrip = state.trips.find(t => t.id === shoppingCatalogMatch?.[1])
  // 도시 상세 (#/city/osaka)
  const city = cityOf(hash.match(/^#\/city\/(.+)$/)?.[1] ?? '')
  // 여행 탐색 홈 / 보관함
  const inExplore = hash === '#/explore'
  const inVault = hash === '#/vault'
  const inUsage = hash === '#/usage'
  // 여행 열기: 마지막 열람 여행 저장 후 해시 이동
  // 오프라인 저장본에서는 lastTripId 저장을 건너뛴다(읽기 전용). 화면 이동은 그대로 한다.
  const open = (id: string) => { if (status !== 'offline') update(s => { s.lastTripId = id }); location.hash = '#/trip/' + id }

  // 여행 저장(신규/수정 공통) 핸들러
  const saveTrip = (f: TripForm) => {
    // 시작~종료일의 일수 계산
    const n = dayCount(f.start, f.end)
    // 수정 중인 여행 (신규면 undefined)
    const editing = dialog?.trip
    // 수정 모드
    if (editing) {
      // 상태를 변경하는 콜백 (s 는 복사된 상태, 직접 수정 가능)
      update(s => {
        // 대상 여행 찾기
        const t = s.trips.find(t => t.id === editing.id)
        // 있으면 필드들을 한 번에 덮어씀 (일차 수는 resizeDays 로 조정)
        if (!t) return
        Object.assign(t, { name: f.name, city: f.city, start: f.start, end: f.end, days: resizeDays(t.days, n, f.moveTo) })
        // 국가는 선택 값: 비우면 키를 지운다
        if (f.country) t.country = f.country; else delete t.country
      })
    // 신규 모드
    } else {
      // 새 id 생성
      const id = uid()
      // 빈 여행 객체를 목록에 추가
      update(s => { s.trips.push({ id, name: f.name, city: f.city, ...(f.country ? { country: f.country } : {}), start: f.start, end: f.end, days: resizeDays([], n), flights: [], stays: [], checklist: [], expenses: [], shopping: [] }) })
      // 만든 여행을 바로 열기
      open(id)
    }
    // 다이얼로그 닫기
    setDialog(null)
  }

  // 전체 데이터를 JSON 파일로 내려받기
  const exportJson = () => {
    // 보이지 않는 다운로드용 <a> 생성
    const a = document.createElement('a')
    // 상태를 JSON 문자열로 직렬화해 Blob URL 생성 (들여쓰기 2칸)
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }))
    // 파일명: pinlog-날짜.json
    a.download = `pinlog-${new Date().toISOString().slice(0, 10)}.json`
    // 클릭하여 다운로드 시작
    a.click()
    // 임시 URL 해제 (메모리 정리)
    URL.revokeObjectURL(a.href)
  }
  // JSON 파일 가져오기 (async = CompletableFuture 반환, await = join)
  const importJson = async (file: File) => {
    // 예외 처리 시작 (try-catch 동일)
    try {
      const next = validateState(JSON.parse(await file.text())) // 교체 전에 예외가 발생하므로 기존 데이터는 안전
      // 검증 통과한 데이터로 상태 전체 교체
      replace(next)
      // 성공 알림 표시
      setNotice({ ok: true, text: `여행 ${next.trips.length}개를 가져왔어요.` })
    // 실패 시
    } catch (e) {
      // 오류 종류별 메시지로 실패 알림 표시 (instanceof 는 Java 와 동일)
      setNotice({ ok: false, text: `가져오기 실패: ${e instanceof SyntaxError ? 'JSON 형식이 아닙니다' : (e as Error).message}. 기존 데이터는 그대로예요.` })
    }
  }

  // 화면 렌더링 (JSX = 템플릿). <></> 는 부모 없는 묶음(Fragment)
  return (
    <>
      {/* 여행이 선택되면 편집 화면, 아니면 홈 화면 (삼항 연산자). props 는 생성자 인자처럼 전달 */}
      {/* 첫 조회가 끝나기 전에는 빈 화면 대신 안내를 보여준다 */}
      {/* 나중에 받는 화면(dynamic)이 코드를 받는 동안 여기서 기다린다. 경계가 없으면 App 바깥까지 올라가 App 이 다시 마운트되고 저장 전 변경이 사라진다. */}
      <Suspense fallback={<p className="empty boot" role="status">화면을 불러오는 중…</p>}>
      {status === 'loading' ? <p className="empty boot" role="status">여행을 불러오는 중…</p> : inVault
        // 보관함: 저장한 장소를 지도·필터와 함께 본다. 뒤로 가면 마지막 여행으로 돌아간다
        ? <VaultScreen vault={state.vault} collections={state.collections} update={update}
            onBack={() => { location.hash = state.lastTripId && state.trips.some(t => t.id === state.lastTripId) ? '#/trip/' + state.lastTripId : '' }}
            onExplore={() => { location.hash = '#/explore' }} />
        : inUsage
        // 개발자용 모니터: Google 호출을 발생시키지 않고 저장된 집계만 읽는다
        ? <UsageScreen onBack={() => { location.hash = '' }} />
        : city
        // 도시 상세 (여행 탐색에서 진입)
        ? <CityPage key={city.id} city={city} state={state} update={update} onBack={() => { location.hash = '#/explore' }} />
        : inExplore
        // 여행 탐색 홈
        ? <ExploreHome state={state} update={update} onOpenCity={id => { location.hash = '#/city/' + id }} onOpenTrip={open}
            onOpenVault={() => { location.hash = '#/vault' }} onBack={() => { location.hash = '' }} />
        : shoppingCatalogTrip
        ? <JapanShopping key={shoppingCatalogMatch?.[2] ?? 'all'} trip={shoppingCatalogTrip} convenienceOnly={shoppingCatalogMatch?.[2] === 'convenience'} update={update} onBack={() => { location.hash = '#/trip/' + shoppingCatalogTrip.id }} onOpenShopping={() => { location.hash = `#/trip/${shoppingCatalogTrip.id}/shopping` }} />
        : conviniTrip
        ? <ConviniGuide key={conviniTrip.id + ':' + (conviniTheme ?? '') + ':' + (conviniBrand ?? '')}
            trip={conviniTrip} update={update} initialTheme={conviniTheme} initialBrand={conviniBrand}
            onBack={() => { location.hash = '#/trip/' + conviniTrip.id }}
            onOpenShopping={() => { location.hash = `#/trip/${conviniTrip.id}/shopping` }} />
        : trip && (mapScreen || openShopping)
        ? <Editor key={trip.id + (openShopping ? ':shopping' : '')} trip={trip} state={state} update={update}
            initialScreen={mapScreen ?? 'tools'} initialShoppingSheet={openShopping} showPlace={showPlace.current}
            onShowPlaceDone={() => { showPlace.current = undefined }}
            initialShare={shareTarget?.tripId === trip.id ? { url: shareTarget.url, day: shareTarget.day, at: shareTarget.at } : undefined}
            onShareDone={() => setShareTarget(null)}
            onBack={() => { location.hash = '#/trip/' + trip.id }} onEditTrip={() => setDialog({ trip })} />
        : trip
        ? <TripHome key={trip.id} trip={trip} state={state} update={update} onBack={() => { location.hash = '' }}
            onOpenVault={() => { location.hash = '#/vault' }}
            onOpenMap={(screen, place) => { showPlace.current = place; location.hash = `#/trip/${trip.id}/${screen}` }}
            onOpenConvini={(theme, brand) => { location.hash = `#/trip/${trip.id}/convini${theme ? `/theme/${theme}` : brand ? `/brand/${brand}` : ''}` }}
            onOpenShopping={() => { location.hash = `#/trip/${trip.id}/shopping` }} />
        : tripMatch?.[1]
        ? shareRestoring
          ? <p className="empty boot" role="status">공유한 여행을 불러오는 중…</p>
          : <MissingTrip shared={!!shareToken} onHome={() => { location.hash = '' }} onExplore={() => { location.hash = '#/explore' }} />
        : <Home state={state} notice={notice} email={email} guest={guest} onSignOut={() => void signOut()} onOpen={open} onNew={() => setDialog({})} onEdit={t => setDialog({ trip: t })}
            onDelete={id => update(s => { s.trips = s.trips.filter(t => t.id !== id) })} onExport={exportJson} onImport={importJson}
            onExplore={() => { location.hash = '#/explore' }} onVault={() => { location.hash = '#/vault' }} onUsage={() => { location.hash = '#/usage' }} />}
      {/* dialog 상태가 있으면 여행 다이얼로그 표시 (&& 조건부 렌더링) */}
      {/* 저장 상태 표시: 저장 중 / 저장됨 / 실패 (E2E 테스트도 이 값을 기다린다) */}
      {status !== 'loading' && <p className={'sync ' + status} role="status" aria-live="polite" data-sync={status}>{status === 'saving' ? '저장 중…' : status === 'error' ? '저장 실패' : status === 'offline' ? '오프라인' : guest ? '이 기기에 저장됨' : '저장됨'}</p>}
      {/* 오프라인: 마지막 저장본을 읽기 전용으로 보여준다. 저장된 것처럼 표시하지 않는다. */}
      {status === 'offline' && <p className="offline-note" role="status">오프라인 저장본을 보여주고 있어요. 연결되면 최신 일정으로 맞춰요. 지금은 변경이 저장되지 않아요.</p>}
      {/* 조회·저장 오류 안내 (실패 시 변경은 이미 되돌려져 있다) */}
      {error && <p className="sync-error" role="alert">{error}</p>}
      {share && (
        <ShareDialog url={share.url} trips={state.trips} lastTripId={state.lastTripId} onClose={() => setShare(null)}
          onNewTrip={() => setDialog({})}
          onGo={(tripId, day) => {
            setShare(null)
            setShareTarget({ url: share.url, tripId, day, at: Date.now() })
            location.hash = `#/trip/${tripId}/plan`
          }} />
      )}
      </Suspense>
      {dialog && <TripDialog trip={dialog.trip} onClose={() => setDialog(null)} onSave={saveTrip} />}
    </>
  )
}

// 이 기기에 없는 여행 주소를 열었을 때: 공유 링크·계정 DB·JSON 중 하나로 복원하도록 안내한다.
function MissingTrip({ shared, onHome, onExplore }: { shared: boolean; onHome: () => void; onExplore: () => void }) {
  return (
    <div className="home">
      <header className="home-top"><Logo /></header>
      <div className="home-lead">
        <p className="eyebrow">여행 링크</p>
        <h1>이 기기에<br />저장된 여행이 없어요.</h1>
        <p>로그인한 계정의 여행은 DB에 저장되지만, 로그인하지 않은 여행은 이 브라우저에만 남아요. 주소만 다른 기기로 옮기면 일정이 비어 보입니다.</p>
      </div>
      <section className="ex-section" aria-label="여행 복원 방법">
        <h2>이렇게 열어 보세요</h2>
        <div className="th-section">
          <p><b>공유 링크</b> — 보낸 사람이 여행 홈에서 ‘공유 링크 복사’를 누르면 <code>?s=</code> 토큰이 붙은 주소가 만들어져요. 그 주소 전체를 열면 일정이 복원됩니다.</p>
          {shared && <p className="hint">지금 주소의 공유 토큰을 읽지 못했어요. 링크가 잘리지 않았는지 확인해 주세요.</p>}
          <p><b>계정</b> — 로그인하면 같은 계정의 다른 기기에서 자동으로 불러옵니다.</p>
          <p><b>JSON</b> — 내 여행 홈의 ‘JSON 내보내기’ 파일을 다른 기기에서 ‘JSON 가져오기’로 열 수 있어요.</p>
          <div className="chips">
            <button type="button" className="btn primary" onClick={onHome}>내 여행 목록</button>
            <button type="button" className="btn" onClick={onExplore}>여행 탐색</button>
          </div>
        </div>
      </section>
    </div>
  )
}

// 공유받은 링크를 어느 여행·일차에 넣을지 고르는 다이얼로그.
function ShareDialog({ url, trips, lastTripId, onClose, onNewTrip, onGo }: {
  url: string
  trips: Trip[]
  lastTripId?: string
  onClose: () => void
  onNewTrip: () => void
  onGo: (tripId: string, day: number) => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const first = trips.find(t => t.id === lastTripId)?.id ?? trips[0]?.id ?? ''
  const [tripId, setTripId] = useState(first)
  const [day, setDay] = useState(0)
  useEffect(() => { ref.current?.showModal() }, [])
  // 새 여행을 만들면 목록이 바뀌므로, 고른 여행이 사라졌으면 첫 여행으로 돌린다.
  useEffect(() => { if (!trips.some(t => t.id === tripId)) setTripId(first) }, [trips, tripId, first])
  const trip = trips.find(t => t.id === tripId)
  useEffect(() => { setDay(d => Math.min(d, (trip?.days.length ?? 1) - 1)) }, [trip?.id, trip?.days.length])

  return (
    <dialog ref={ref} className="dialog" onClose={onClose}>
      <form className="form" onSubmit={e => { e.preventDefault(); if (trip) onGo(trip.id, Math.min(day, trip.days.length - 1)) }}>
        <h2>공유한 장소를 어디에 담을까요?</h2>
        <p className="hint">Google 지도에서 공유한 링크를 확인했어요. 여행과 일차를 고르면 링크 분석을 시작해요.</p>
        <code className="share-url">{url}</code>
        {trips.length ? (
          <>
            <label className="field"><span>여행</span>
              <select value={tripId} onChange={e => { setTripId(e.target.value); setDay(0) }}>
                {trips.map(t => <option key={t.id} value={t.id}>{t.name} · {fmtPeriod(t.start, t.end)}</option>)}
              </select>
            </label>
            <label className="field"><span>일차</span>
              <select value={Math.min(day, (trip?.days.length ?? 1) - 1)} onChange={e => setDay(Number(e.target.value))}>
                {trip?.days.map((_, i) => <option key={i} value={i}>{i + 1}일차 · {addDays(trip.start, i)}</option>)}
              </select>
            </label>
            <div className="form-actions">
              <button type="button" className="btn" onClick={onClose}>취소</button>
              <button className="btn primary" disabled={!trip}>장소 확인</button>
            </div>
          </>
        ) : (
          <>
            <p className="empty">공유한 장소를 담을 여행이 아직 없어요. 새 여행을 먼저 만들어 주세요.</p>
            <div className="form-actions">
              <button type="button" className="btn" onClick={onClose}>취소</button>
              <button type="button" className="btn primary" onClick={onNewTrip}>새 여행 만들기</button>
            </div>
          </>
        )}
      </form>
    </dialog>
  )
}

// 홈 화면 컴포넌트. p 는 props 객체(생성자 인자 DTO), 인라인 타입으로 정의
function Home(p: {
  // 전체 상태와 알림
  state: AppState; notice: { ok: boolean; text: string } | null; email: string; guest: boolean; onSignOut: () => void
  // 열기/새로만들기/수정/삭제 콜백 (함수형 인터페이스)
  onOpen: (id: string) => void; onNew: () => void; onEdit: (t: Trip) => void; onDelete: (id: string) => void
  // 내보내기/가져오기 콜백
  onExport: () => void; onImport: (f: File) => void
  // 여행 탐색·보관함·API 사용량 화면으로 이동
  onExplore: () => void; onVault: () => void; onUsage: () => void
}) {
  // 상태에서 여행 목록과 마지막 열람 id 꺼내기
  const { trips, lastTripId } = p.state
  // 여행마다 목적지 시간대 기준 상태(전·중·후·미정)를 한 번만 계산한다 (Map = HashMap 캐시)
  const statuses = new Map(trips.map(t => [t.id, statusOf(t)]))
  const st = (t: Trip) => statuses.get(t.id)!
  // 트리플식 배치: 지금 필요한 여행(여행 중 > 가까운 예정)을 히어로로, 목록은 다가오는/지난 여행으로 나눈다
  const { hero, upcoming, past } = homeTrips(trips, st, lastTripId)
  const heroStatus = hero && st(hero)
  // 숨겨진 파일 input 참조 (변경 가능한 멤버 필드)
  const file = useRef<HTMLInputElement>(null)
  // 여행 카드 하나 (다가오는/지난 여행 목록에서 같은 마크업을 쓴다)
  const card = (t: Trip) => (
    <article key={t.id} className="trip-card" role="link" tabIndex={0} aria-label={`${t.name} 열기`}
      onClick={() => p.onOpen(t.id)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) p.onOpen(t.id) }}>
      {/* 카드 표지 그림 */}
      <Cover seed={t.city + t.name} />
      <div className="trip-top">
        {/* 상태 표시: D-n / 여행 중 n일차 / 다녀온 여행 / 날짜 미정 */}
        <span className="pill glass">{phaseLabel(st(t))}</span>
        {/* 수정/삭제 버튼 영역 (클릭이 카드로 전파되지 않게 막음) */}
        <span className="trip-acts" onClick={e => e.stopPropagation()}>
          <button type="button" className="btn glass" aria-label={`${t.name} 수정`} onClick={() => p.onEdit(t)}><Icon d={I.edit} size={15} /></button>
          <Del onDelete={() => p.onDelete(t.id)} />
        </span>
      </div>
      <div className="trip-info">
        <p className="eyebrow">{where(t)}</p>
        <h3>{t.name}</h3>
        <Stats t={t} />
      </div>
    </article>
  )
  return (
    <div className="home">
      {/* 상단 헤더: 로고와 새 여행 버튼 */}
      <header className="home-top">
        {/* 로고 컴포넌트 */}
        <Logo />
        <div className="home-actions">
          {/* 탐색·새 여행: 모바일에서는 아이콘만 남기고 라벨을 숨긴다 */}
          <Button variant="ghost" aria-label="여행 탐색" onClick={p.onExplore}><Icon d={I.search} size={16} /><span>여행 탐색</span></Button>
          {/* 1024px+ 에서는 하단 내비 대신 헤더에서 보관함으로 이동한다. */}
          <Button variant="ghost" className="home-vault" onClick={p.onVault}><Icon d={I.bookmark} size={16} /><span>보관함</span></Button>
          <Button variant="primary" aria-label="새 여행" onClick={p.onNew}><Icon d={I.plus} size={16} /><span>새 여행</span></Button>
          {/* 로그인한 계정과 로그아웃 */}
          <span className="who" title={p.email}>{p.email}</span>
          {!p.guest && <Button variant="ghost" onClick={p.onSignOut}>로그아웃</Button>}
        </div>
      </header>

      {/* 인사 문구: 여행 상태가 문구를 바꾼다 (여행 중이면 오늘 일차를 먼저 말한다) */}
      <div className="home-lead">
        <p className="eyebrow">내 여행</p>
        {heroStatus?.phase === 'during'
          ? <h1>즐거운 여행 중,<br />오늘은 {(heroStatus.dayIndex ?? 0) + 1}일차예요</h1>
          : heroStatus?.phase === 'before'
            ? <h1>떠나기 {heroStatus.daysUntil}일 전,<br />준비를 이어가요</h1>
            : <h1>다음 여행,<br />어디로 떠날까요?</h1>}
      </div>

      {/* 히어로: 상태별 배지·요약·행동 1개. 여행이 없으면 빈 상태 카드 */}
      {hero && heroStatus ? (
        <section className="hero" aria-label="지금 볼 여행">
          <Cover seed={hero.city + hero.name} />
          <div className="hero-top"><Badge tone="action">{HERO_BADGE[heroStatus.phase]}</Badge><span className="pill glass">{phaseLabel(heroStatus)}</span></div>
          <div className="hero-body">
            <p className="eyebrow">{where(hero)}</p>
            <h2>{hero.name}</h2>
            {heroStatus.phase === 'during'
              // 여행 중: 기간 대신 오늘 일정 수를 보여준다 (일정이 없으면 다음 행동을 안내)
              ? <p>{todayPlaces(hero, heroStatus) ? `오늘 일정 ${todayPlaces(hero, heroStatus)}곳이 있어요.` : '오늘 일정이 비어 있어요. 갈 곳을 담아보세요.'}</p>
              : <Stats t={hero} />}
            <button type="button" className="btn primary big" onClick={() => p.onOpen(hero.id)}>{HERO_CTA[heroStatus.phase]}<Icon d={I.arrow} size={18} /></button>
          </div>
        </section>
      ) : (
        <section className="hero empty-hero">
          <div className="hero-body">
            {/* 빈 상태 안내 제목 */}
            <h2>첫 여행을 만들어보세요</h2>
            {/* 안내 문구 */}
            <p>도시와 날짜만 정하면 일차가 자동으로 만들어져요.</p>
            {/* 새 여행 만들기 버튼 */}
            <button type="button" className="btn primary big" onClick={p.onNew}>새 여행 만들기</button>
          </div>
        </section>
      )}

      {/* 다가오는 여행: 여행 중 → 출발 임박 → 날짜 미정. 새 여행 카드는 항상 여기 둔다 */}
      {trips.length > 0 && (
        <section className="home-group" aria-labelledby="home-upcoming">
          <h2 className="section-title" id="home-upcoming">다가오는 여행 <small>{upcoming.length}</small></h2>
          <div className="cards">
            {upcoming.map(card)}
            <button type="button" className="trip-new" onClick={p.onNew}><Icon d={I.plus} size={22} />새 여행 만들기</button>
          </div>
        </section>
      )}
      {/* 지난 여행: 최근에 끝난 순. 없으면 섹션을 그리지 않는다 */}
      {past.length > 0 && (
        <section className="home-group" aria-labelledby="home-past">
          <h2 className="section-title" id="home-past">지난 여행 <small>{past.length}</small></h2>
          <div className="cards">{past.map(card)}</div>
        </section>
      )}

      {/* 하단 푸터 */}
      <footer className="home-foot">
        {/* 저장 방식 안내 문구 */}
        <p>{p.guest ? '여행·일정·보관함은 이 기기에 저장돼요. 다른 기기로 옮기려면 JSON으로 내보내세요.' : '여행·일정·보관함은 내 계정에 자동 저장되어 다른 기기에서도 이어서 볼 수 있어요.'} 장소는 ID만 저장하고 이름·평점은 열 때마다 다시 불러와요.</p>
        {/* 데이터 관리: 자주 쓰지 않는 백업·개발자 도구는 접어 둔다 (네이티브 details = 키보드·스크린리더 기본 지원) */}
        <details className="home-data">
          <summary>데이터 관리</summary>
          <div className="chips">
            <button type="button" className="btn" onClick={p.onExport}>JSON 내보내기</button>
            {/* 가져오기 버튼: 숨겨진 파일 input 을 대신 클릭 (?. = null-safe) */}
            <button type="button" className="btn" onClick={() => file.current?.click()}>JSON 가져오기</button>
            {p.guest && <a className="btn" href="/login?account=1">기존 계정 로그인 (선택)</a>}
            {/* 개발자용: 앱이 집계한 Google 호출/한도/차단 내역 */}
            <button type="button" className="btn" onClick={p.onUsage}>API 사용량</button>
          </div>
          {/* 숨겨진 파일 선택 input. ref 로 위 버튼에서 접근 */}
          <input ref={file} type="file" accept="application/json,.json" hidden
            onChange={e => { const f = e.target.files?.[0]; if (f) p.onImport(f); e.target.value = '' }} />
        </details>
        {/* 가져오기 결과 알림 (있을 때만, ok 여부로 스타일 분기) */}
        {p.notice && <p className={p.notice.ok ? 'ok' : 'error'} role="status">{p.notice.text}</p>}
      </footer>
      <BottomNavigation label="주요 메뉴" items={[
        { id: 'trips', label: '내 여행', icon: I.home, active: true },
        { id: 'explore', label: '여행 탐색', icon: I.search, onClick: p.onExplore },
        { id: 'vault', label: '보관함', icon: I.bookmark, onClick: p.onVault },
      ]} />
    </div>
  )
}

/** 여행 상태: 목적지 시간대의 오늘로 판정한다 (여행 홈 TripHome 과 같은 기준). */
const statusOf = (t: Trip) => tripStatus(t.start, t.end, todayInZone(timeZoneOfCountry(citiesOfTrip(t.city)[0]?.code)))
/** 카드·히어로의 상태 pill 문구 */
function phaseLabel(s: TripStatus) {
  return s.phase === 'before' ? `D-${s.daysUntil}`
    : s.phase === 'during' ? `여행 중 · ${(s.dayIndex ?? 0) + 1}일차`
      : s.phase === 'after' ? '다녀온 여행' : '날짜 미정'
}
/** 히어로 배지·CTA: 상태가 문구를 바꾸고, 문구가 행동을 바꾼다 */
const HERO_BADGE: Record<TripPhase, string> = { during: '여행 중', before: '다가오는 여행', after: '최근 여행', unknown: '최근 여행' }
const HERO_CTA: Record<TripPhase, string> = { during: '오늘 일정 보기', before: '일정 이어서 짜기', after: '여행 기록 보기', unknown: '이어서 편집' }
/** 여행 중 오늘 일차의 장소 수 */
const todayPlaces = (t: Trip, s: TripStatus) => (s.dayIndex != null ? t.days[s.dayIndex] ?? [] : []).filter(i => i.kind === 'place').length
// 여행 요약(기간/일수/장소 수) 컴포넌트. { t } 는 props 구조분해
// 카드에 표시할 여행지: '국가 · 도시' (국가가 없으면 도시만)
const where = (t: Trip) => [t.country, t.city].filter(Boolean).join(' · ')

function Stats({ t }: { t: Trip }) {
  return (
    <ul className="pills">
      {/* 기간 */}
      <li>{fmtPeriod(t.start, t.end)}</li>
      {/* 일차 수 */}
      <li>{t.days.length}일</li>
      {/* 모든 일차를 평탄화(flatMap)하고 장소만 필터링해 개수 표시 */}
      <li>{t.days.flat().filter(i => i.kind === 'place').length}곳</li>
    </ul>
  )
}

// 여행 생성/수정 다이얼로그 컴포넌트 (trip 이 있으면 수정, 없으면 신규)
function TripDialog({ trip, onClose, onSave }: { trip?: Trip; onClose: () => void; onSave: (f: TripForm) => void }) {
  // <dialog> DOM 참조
  const ref = useRef<HTMLDialogElement>(null)
  // 오늘 날짜 문자열 (기본값용)
  const today = new Date().toISOString().slice(0, 10)
  // 폼 입력 상태들: 이름 (수정이면 기존값, 아니면 빈 문자열)
  const [name, setName] = useState(trip?.name ?? '')
  // 도시 상태
  const [city, setCity] = useState(trip?.city ?? '')
  // 국가 (선택 입력)
  const [country, setCountry] = useState(trip?.country ?? '')
  // 시작일 상태 (기본 오늘)
  const [start, setStart] = useState(trip?.start ?? today)
  // 종료일 상태 (기본 오늘+2일)
  const [end, setEnd] = useState(trip?.end ?? addDays(today, 2))
  // 줄어든 기간 때문에 밀려난 일정을 옮길 일차 인덱스
  const [moveTo, setMoveTo] = useState(0)
  // 폼 에러 메시지 상태
  const [err, setErr] = useState('')
  // 마운트 시 모달로 열기 (@PostConstruct)
  useEffect(() => { ref.current?.showModal() }, [])

  // 날짜가 유효하고 종료>=시작이면 일수, 아니면 0
  const n = isDate(start) && isDate(end) && end >= start ? dayCount(start, end) : 0
  // 기간이 줄어 범위 밖이 된 일정 개수 계산 (없으면 0)
  const overflow = trip && n > 0 && n < trip.days.length ? trip.days.slice(n).flat().length : 0
  // 폼 제출 핸들러
  const submit = (e: FormEvent) => {
    // 브라우저 기본 제출(페이지 이동) 막기
    e.preventDefault()
    // 날짜 범위 오류 검증
    if (!n) { setErr('종료일은 시작일과 같거나 뒤여야 해요.'); return }
    // 최대 60일 검증
    if (n > 60) { setErr('여행 기간은 최대 60일까지예요.'); return }
    // 검증 통과: 공백 제거한 값들로 부모의 onSave 호출
    onSave({ name: name.trim(), city: city.trim(), country: country.trim(), start, end, moveTo: Math.min(moveTo, n - 1) })
  }
  return (
    // 네이티브 모달 다이얼로그 (닫히면 onClose 콜백)
    <dialog ref={ref} className="dialog" onClose={onClose}>
      {/* 폼: 제출 시 submit 호출 */}
      <form className="form" onSubmit={submit}>
        {/* 제목: 수정/신규 분기 */}
        <h2>{trip ? '여행 수정' : '새 여행'}</h2>
        {/* 이름 입력: value+onChange 로 상태와 양방향 동기화 */}
        <label className="field"><span>여행 이름</span><input value={name} onChange={e => setName(e.target.value)} placeholder="간사이 3일 여행" maxLength={100} required /></label>
        {/* 도시 입력 */}
        <label className="field"><span>여행 도시</span><input value={city} onChange={e => setCity(e.target.value)} placeholder="오사카 · 교토" required /></label>
        {/* 국가 입력 (선택) */}
        <label className="field"><span>국가 (선택)</span><input value={country} onChange={e => setCountry(e.target.value)} placeholder="일본" maxLength={60} /></label>
        {/* 시작/종료일 2열 배치 */}
        <div className="grid2">
          {/* 시작일: 종료일이 더 앞서면 종료일도 같이 맞춤 */}
          <label className="field"><span>시작일</span><input type="date" value={start} onChange={e => { setStart(e.target.value); if (end < e.target.value) setEnd(e.target.value) }} required /></label>
          {/* 종료일: 최소값은 시작일 */}
          <label className="field"><span>종료일</span><input type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} required /></label>
        </div>
        {/* 생성될 일수 안내 (유효할 때만) */}
        {n > 0 && <p className="hint">양 끝 날짜 포함 <b>{n}일</b> 일정이 만들어져요.</p>}
        {/* 범위를 벗어난 일정이 있으면 옮길 날짜 선택 UI 표시 */}
        {overflow > 0 && (
          <label className="field warn">
            {/* 경고 문구 */}
            <span>기간이 줄어 {n + 1}일차 이후 일정 {overflow}개가 범위를 벗어나요. 옮길 날짜를 골라주세요.</span>
            {/* 옮길 일차 선택 드롭다운 (+ 는 문자열→숫자 변환) */}
            <select value={Math.min(moveTo, n - 1)} onChange={e => setMoveTo(+e.target.value)}>
              {/* n 개의 옵션을 생성 (IntStream.range 와 유사) */}
              {Array.from({ length: n }, (_, i) => <option key={i} value={i}>{i + 1}일차 · {addDays(start, i)}</option>)}
            </select>
          </label>
        )}
        {/* 에러가 있으면 표시 */}
        {err && <p className="error" role="alert">{err}</p>}
        {/* 버튼 영역 */}
        <div className="form-actions">
          {/* 취소 버튼 */}
          <button type="button" className="btn" onClick={onClose}>취소</button>
          {/* 저장 버튼 (type 생략 시 submit) */}
          <button className="btn primary">저장</button>
        </div>
      </form>
    </dialog>
  )
}
