/**
 * @file Sheet.tsx — 하단 시트(장소 탐색·일정 수정·준비물·사올 것·가계부·항공·숙소·이미지)
 *
 * 역할: 편집 화면 위에 뜨는 패널 하나로 모든 입력 폼을 담는다. 모드(`SheetMode`)에 따라 다른 폼을 렌더한다.
 * 의존성: `logic.ts`, `places.ts`(장소 표시·타베로그), `translate`, `placeName`(한국어 이름), `Hold`, `Cover`, `exportImage`.
 * 데이터 흐름: 폼 입력 → c.up(t => ...) 로 Trip 수정 → 부모(Editor) 상태 → store → DB. 추가는 c.addItem() → onAdded 콜백.
 * Java 대응: 모달 다이얼로그 + TabbedPane. `Ctx` 는 하위 컴포넌트에 넘기는 서비스 묶음(DI 컨테이너가 주는 빈 묶음)과 비슷하다.
 * 학습 문법: 판별 유니온(`SheetMode`), Props drilling, 커스텀 이벤트 핸들러, 조건부 렌더링, 구조 분해 기본값.
 */

// import: React 훅(useState=상태 필드+setter, useEffect=라이프사이클 콜백, useRef=렌더 간 유지되는 변수)과 타입을 가져옴
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
// import: ./logic 모듈에서 유틸 함수와 타입(=DTO/interface)을 가져옴 (Java의 import static + 클래스)
import {
  addDays, CATS, catOf, fmtDay, placeUrl, ratingLabel, saveToVault, stayDayIndexes, tabelogLink, uid,
  type AppState, type Cat, type Collection, type Flight, type Item, type PlaceInfo, type PlaceRef, type ShopItem, type Stay, type Trip,
} from './logic'
// import: 장소 캐시 모듈의 조회 함수와 Entry 타입
import { entryName, infoOf, nativeOf, placeQuotaDead, retry, searchErrorMessage, seedPlaces, type Entry, type PlaceSeed, PLACE_QUOTA_MESSAGE } from './places'
import { curatedSpotForId } from './lib/curatedPlace'
import { createCustomPlace, snapshotOf, usePlaceSnapshots } from './lib/placeSnapshotCache'
// import: 일정을 PNG 이미지로 그려주는 함수
import { renderTripImage } from './exportImage'
// import: 금액 형식 (가계부·사올 것·여행 기록 공통)
import { money, yen } from './lib/money'
// import: Google 지도 공유 링크 분석·미리보기·일차 추가 UI
import { LinkImport } from './LinkImport'
// import: 아이콘 상수와 Icon 컴포넌트(=재사용 뷰 조각)
import { I, Icon, iconOf } from './Cover'
import { BottomSheet, EmptyState, SearchInput } from './ui'
// import: 꾹 누르면 선택 모드로 들어가는 목록 행 컴포넌트
import { Hold } from './Hold'
// import: 영어로 내려오는 가게 설명을 한국어로 바꿔주는 훅
import { useKoText } from './translate'
// import: 장소명을 한국어로 보여주는 훅 (한자·로마자 상호는 음역)
import { useKoName } from './placeName'
// 결과 카드 사진: 첨부 패키지 실제 사진 → 없으면 음식 종류 대표 사진(예시). 상세 화면 '근처 추천'과 같은 규칙.
import { PickThumb } from './PlaceDetail'
import { findKansaiPhoto, loadKansaiPhotos, type KansaiPhoto } from './kansaiPhotos'
import { cuisinePhotoOf } from './cuisinePhotos'
// import: 고른 사진을 목록용 썸네일(data URL)로 줄이는 함수
import { toThumbnail } from './image'
// import: 편명으로 항공사 이름을 찾고 공항 시간대로 비행 시간을 계산하는 함수
import { airlineName, flightDuration } from './flight'
// import: 일본 여행 준비 가이드 데이터와 '이미 담은 항목' 판정 함수
import {
  PREP_CHECKED_AT, PREP_GROUPS, PREP_INTRO, PREP_SEASONS, hasPrepItem, missingPrepItems, missingSeasonItems, prepProgress,
  type PrepItem, type PrepSeason,
} from './japanPrep'
import { freshnessSuffix } from './freshness'
// import: Hot Pepper 실시간 맛집 탭과 그 조회 결과 타입 (저장하지 않는 읽기 전용)
import { HotPepperTab } from './HotPepperTab'
// import: 넓은 화면에서 지도 위 검색을 왼쪽 패널로 옮기는 공통 검색 조각
import { CategoryChips, CategorySelect, PlaceSearchForm } from './SearchControls'
import type { HotPepperResult } from './hotpepper'

// type: 문자열 리터럴 유니온 (Java enum과 유사) - 추가 화면의 탭 종류
export type AddTab = 'place' | 'memo' | 'flight' | 'stay'
// type: 시트의 모드. 'type' 필드로 구분되는 합집합 타입 (sealed interface + record와 유사)
export type SheetMode =
  // add 모드: 탭과 (선택) 수정할 항목 id. '?'는 있어도 되고 없어도 되는 필드(nullable)
  | { type: 'add'; tab: AddTab; editId?: string }
  // item 모드: 수정할 일차(day)와 항목 id
  | { type: 'item'; day: number; id: string }
  | { type: 'checklist' }
  | { type: 'shopping' }
  | { type: 'budget' }
  | { type: 'export' }
// 탐색 결과 상태 DTO: status는 enum처럼 5가지 값 중 하나, items는 List<PlaceInfo>
export type Explore = { status: 'idle' | 'loading' | 'ok' | 'empty' | 'error'; title: string; items: PlaceInfo[]; message?: string }

// Props: 컴포넌트가 부모에게서 받는 입력값 (생성자 인자/DTO와 유사)
type Props = {
  // 현재 여행 데이터
  trip: Trip
  // 저장해 둔 장소 목록(보관함)
  vault: PlaceRef[]
  /** 보관함 장소를 묶는 사용자 컬렉션. */
  collections: Collection[]
  // 상태 수정 콜백: 함수를 받아 상태를 바꿔 달라고 부모에게 요청 (Consumer<BiConsumer> 느낌)
  up: (fn: (t: Trip, s: AppState) => void) => void
  // 현재 시트 모드
  mode: SheetMode
  // 모드를 바꾸는 setter 함수
  setMode: (m: SheetMode) => void
  // 시트를 닫는 콜백 (인자 없는 Runnable)
  close: () => void
  /** 휴대폰 전용: 목록을 헤더만 남기고 접어 지도를 전부 보이게 함. */
  // peek 여부 (boolean)
  peek: boolean
  // peek 토글 콜백
  onPeek: () => void
  /** 새 항목의 기본 일차: 사용자가 보고 있는 일차 탭. */
  // 현재 일차 (신규 항목 기본값)
  day: number
  // 현재 일차 setter(일차 바꾸는 함수)
  setDay: (d: number) => void
  // id로 장소 캐시를 조회 (없으면 undefined = null)
  get: (id: string) => Entry | undefined
  // 탐색 결과 상태
  explore: Explore
  // 스크롤로 더 불러오기 상태 (idle=더 있음, loading, error=재시도 가능, done=마지막 칸)
  more: 'idle' | 'loading' | 'error' | 'done'
  // 목록 바닥에 가까워지면 다음 칸을 요청하는 콜백
  onLoadMore: () => void
  // 장소 검색어·카테고리: 지도 오버레이와 넓은 화면 좌측 패널이 같은 상태를 공유한다
  query: string
  setQuery: (value: string) => void
  onSearch: () => void
  cat: Cat
  onCat: (cat: Cat) => void
  // 현재 영업중인 장소만 목록/지도에 표시할지 여부
  openOnly: boolean
  setOpenOnly: (v: boolean) => void
  // 선택된 결과 id (null 가능)
  selectedResultId: string | null
  // 결과 선택 콜백
  onSelectResult: (id: string) => void
  // 검색 재시도 콜백
  onRetrySearch: () => void
  // 검색 재시도 콜백
  /** 숙소 폼용: 현재 지도에 보이는 영역의 숙소 목록. */
  // 주변 숙소 비동기 조회 (Promise = CompletableFuture)
  nearbyStays: () => Promise<PlaceInfo[]>
  // 주변 숙소 비동기 조회 (Promise = CompletableFuture)
  /** 숙소 폼용 텍스트 검색 (장소 캐시를 이미 채워 둠). */
  // 검색 비동기 함수 (Promise<List<PlaceInfo>> 반환)
  search: (q: string) => Promise<PlaceInfo[]>
  /** Hot Pepper 실시간 검색: 지도 중심·키워드로 조회하고 저장하지 않는다. */
  hotPepperSearch: (keyword: string) => Promise<HotPepperResult>
  // 항목이 추가된 뒤 부모에게 알리는 콜백
  onAdded: (day: number, id: string) => void
  // 모바일 공유로 받은 링크: 장소 탭이 열릴 때 자동 분석한다.
  initialLink?: string
  // 공유 링크를 한 번 전달한 뒤 부모 상태를 비운다.
  onInitialLinkConsumed?: () => void
}
// Ctx: Props에서 필요한 필드만 골라낸(Pick) 타입에 두 메서드를 더한 공유 컨텍스트
type Ctx = Pick<Props, 'trip' | 'vault' | 'collections' | 'up' | 'get' | 'day' | 'search' | 'nearbyStays' | 'hotPepperSearch'> & {
  // 항목 추가 함수 시그니처 (item, 일차, 라벨)
  addItem: (item: Item, day: number, label: string) => void
  // 하단 메시지 표시 함수
  say: (msg: string) => void
}

// 모드별 시트 제목 (Map<String,String>과 유사한 객체 상수)
const TITLES = { add: '장소 탐색 · 일정에 추가', item: '일정 수정', checklist: '준비물 체크리스트', shopping: '사올 것 리스트', budget: '여행 가계부', export: '일정 이미지 저장' }
// 추가 탭 목록: [키, 화면 라벨] 튜플 배열
const ADD_TABS: [AddTab, string][] = [['place', '장소'], ['memo', '메모'], ['flight', '항공편'], ['stay', '숙소']]
// 상수 (static final String)
const SRC = 'Google'

// Sheet 컴포넌트: Props를 받아 화면(JSX)을 반환하는 함수. 클래스 대신 함수로 만든 뷰
export function Sheet(p: Props) {
  // 구조분해 할당: p.trip, p.mode, p.close를 지역 변수로 꺼냄 (필드 3개를 getter로 꺼내는 것과 동일)
  const { trip, mode, close } = p
  // 상태 선언: msg(값)와 setMsg(setter). 초기값 '' (필드+setter, 값 바뀌면 화면 재렌더)
  const [msg, setMsg] = useState('')
  // 선택 일차가 범위를 벗어나지 않게 상한을 자름 (Math.min)
  const day = Math.min(p.day, trip.days.length - 1)

  // 하위 컴포넌트에 내려줄 공유 컨텍스트 객체 (DI로 주입하는 서비스 묶음과 유사)
  const c: Ctx = {
    // 부모 props와 계산된 값을 필드로 채움
    trip, vault: p.vault, collections: p.collections, up: p.up, get: p.get, day, search: p.search, nearbyStays: p.nearbyStays, hotPepperSearch: p.hotPepperSearch,
    // say는 단순히 메시지 상태를 바꾸는 setter
    say: setMsg,
    // 항목 추가 로직: 람다 (item, d, label) -> {...}
    addItem: (item, d, label) => {
      // 별칭이 없으면 화면에 보이던 이름을 함께 저장해 새로고침 뒤에도 같은 이름이 보이게 한다.
      if (item.kind === 'place' && !item.alias) {
        const name = entryName(item.placeId, undefined, label)
        if (name) item = { ...item, alias: name }
      }
      // 부모에게 상태 변경 요청: 해당 일차 리스트에 항목 push (?.는 null-safe 호출)
      p.up(t => { t.days[d]?.push(item) })
      // 추가 완료를 부모에게 통지
      p.onAdded(d, item.id)
      // 템플릿 리터럴(`${}`)로 문자열 포맷해 안내 메시지 설정 (String.format)
      setMsg(`${d + 1}일차에 ‘${label}’ 추가했어요`)
    },
  }

  // JSX 반환: HTML과 비슷한 문법의 화면 정의 (템플릿 엔진 뷰)
  return (
    // <aside> 루트 요소: className은 HTML의 class, peek이면 ' peek' 클래스를 덧붙임 (삼항 연산자)
    <BottomSheet label={TITLES[mode.type]} peek={p.peek} onClose={close}>
      {/* 헤더 영역 */}
      <header className="sheet-head">
        {/* 모드에 맞는 제목 출력 */}
        <h2>{TITLES[mode.type]}</h2>
        {/* 접기/펼치기 버튼: onClick에 콜백 연결, 아이콘은 peek 상태에 따라 선택 */}
        <button type="button" className="icon peek-btn" aria-label={p.peek ? '목록 펼치기' : '목록 접고 지도 보기'} aria-expanded={!p.peek} onClick={p.onPeek}><Icon d={p.peek ? I.up : I.down} /></button>
        {/* 닫기 버튼 */}
        <button type="button" className="icon" aria-label="닫기" onClick={close}><Icon d={I.close} /></button>
      </header>

      {/* mode가 'add'일 때만 렌더링 (조건 && 요소 = if문) */}
      {mode.type === 'add' && (
        <>
          {/* 탭 버튼 묶음 */}
          <div className="tabs seg add-tabs" role="tablist" aria-label="추가할 항목">
            {/* ADD_TABS 배열을 map으로 순회해 버튼 생성 (Stream.map) */}
            {ADD_TABS.map(([k, label]) => (
              // 각 탭 버튼: key는 리스트 항목의 식별자, 선택된 탭이면 'on' 클래스
              <button key={k} type="button" role="tab" aria-selected={mode.tab === k} className={mode.tab === k ? 'on' : ''}
                onClick={() => { setMsg(''); p.setMode({ type: 'add', tab: k }) }}>{label}</button>
            ))}
          </div>
          {/* 넓은 화면의 장소 탐색: 검색·카테고리를 결과 목록과 같은 왼쪽 패널에 둔다.
              좁은 화면에서는 CSS 가 숨기고 지도 위 검색을 그대로 쓴다. */}
          {mode.tab === 'place' && (
            <div className="pane-filters">
              <PlaceSearchForm
                value={p.query}
                onChange={p.setQuery}
                onSubmit={p.onSearch}
                placeholder="장소·주소 검색"
              />
              <CategoryChips cat={p.cat} onPick={p.onCat} className="pane-chips" />
              <CategorySelect cat={p.cat} onPick={p.onCat} />
            </div>
          )}
          {/* 메모 탭에서만 날짜 선택 표시 (숙소는 폼 안에서 여러 일차를 고른다) */}
          {mode.tab === 'memo' && (
            // Field: 라벨 + 입력을 감싸는 컴포넌트. 태그 사이 내용은 children으로 전달됨
            <Field label="추가할 날짜">
              {/* 일차 선택 드롭다운 컴포넌트 호출 (props 전달) */}
              <DaySelect trip={trip} value={day} onChange={p.setDay} />
            </Field>
          )}
        </>
      )}

      {/* 본문 영역: 모드와 탭에 따라 서로 다른 컴포넌트를 렌더링 (switch 대신 조건식) */}
      <div className="sheet-body">
        {/* 장소 탭이면 PlaceTab 표시 */}
        {mode.type === 'add' && mode.tab === 'place' && (
          <PlaceTab c={c} explore={p.explore} more={p.more} onLoadMore={p.onLoadMore} openOnly={p.openOnly} setOpenOnly={p.setOpenOnly} selectedId={p.selectedResultId} onSelect={p.onSelectResult} onRetry={p.onRetrySearch} peek={p.peek} initialLink={p.initialLink} onInitialLinkConsumed={p.onInitialLinkConsumed} />
        )}
        {/* 메모 탭이면 MemoForm 표시 */}
        {mode.type === 'add' && mode.tab === 'memo' && <MemoForm c={c} />}
        {/* 항공편 탭: key가 바뀌면 컴포넌트를 새로 생성(상태 초기화) */}
        {mode.type === 'add' && mode.tab === 'flight' && <FlightForm key={mode.editId} c={c} editId={mode.editId} />}
        {/* 숙소 탭: 마찬가지로 key로 상태 초기화 */}
        {mode.type === 'add' && mode.tab === 'stay' && <StayForm key={mode.editId} c={c} editId={mode.editId} />}
        {/* 일정 항목 수정 화면 */}
        {mode.type === 'item' && <ItemEdit key={mode.id} c={c} day={mode.day} id={mode.id} close={close} />}
        {/* 체크리스트 화면 */}
        {mode.type === 'checklist' && <Checklist c={c} />}
        {/* 사올 것(쇼핑) 화면 */}
        {mode.type === 'shopping' && <Shopping c={c} />}
        {/* 가계부 화면 */}
        {mode.type === 'budget' && <Budget c={c} />}
        {/* 이미지 저장 화면 */}
        {mode.type === 'export' && <ExportPanel c={c} />}
      </div>
      {/* 하단 상태 메시지 (스크린리더에 알림) */}
      <p className="sheet-msg" role="status" aria-live="polite">{msg}</p>
    </BottomSheet>
  )
}

// ---------- 공용 소품 컴포넌트 ----------
// Field 컴포넌트: label(문자열)과 children(내부 요소)을 받아 라벨로 감쌈
function Field({ label, children }: { label: string; children: ReactNode }) {
  // label 태그 안에 라벨 텍스트와 자식 요소를 출력
  return <label className="field"><span>{label}</span>{children}</label>
}
// DaySelect: 일차 선택 <select> 컴포넌트, props는 인라인 타입으로 선언
function DaySelect({ trip, value, onChange }: { trip: Trip; value: number; onChange: (d: number) => void }) {
  return (
    // select 요소: 값이 바뀌면 +문자열 → 숫자 변환 후 onChange 콜백 호출
    <select value={value} onChange={e => onChange(+e.target.value)}>
      {/* 일차 수만큼 option 생성: 'N일차 · 날짜' (_는 안 쓰는 인자) */}
      {trip.days.map((_, i) => <option key={i} value={i}>{i + 1}일차 · {fmtDay(addDays(trip.start, i))}</option>)}
    </select>
  )
}
/** 삭제 버튼: 한 번 누르면 바로 지운다 (예전의 ‘정말 삭제’ 확인 단계는 없앴다). */
// Del 컴포넌트 (export = public). label 은 기본값 '삭제'
export function Del({ onDelete, label = '삭제' }: { onDelete: () => void; label?: string }) {
  // 카드 안에서 눌러도 그 카드의 클릭 동작이 실행되지 않게 전파를 막는다
  return <button type="button" className="btn danger" onClick={e => { e.stopPropagation(); onDelete() }}>{label}</button>
}
/** 저장된 장소의 표시 이름: 사용자가 저장한 별칭 우선, 다음 실시간 데이터, 마지막은 중립 라벨. */
// placeName 함수: 별칭 > 실시간 정보 이름 > 중립 라벨 순으로 표시할 이름 결정
export function placeName(e: Entry | undefined, alias?: string, fallback = '장소') {
  // ?? 는 null/undefined일 때만 다음 값 사용 (Optional.orElse), ?.는 null-safe 접근
  // Google 상세가 없거나 한도 소진이어도 저장된 일정 행은 항상 보여야 하므로
  // 로딩/오류 문구 대신 중립 라벨을 즉시 쓴다.
  return alias ?? infoOf(e)?.name ?? fallback
}

/** 첨부 사진 색인을 처음 필요할 때 한 번만 불러온다(모듈 단위 캐시는 loadKansaiPhotos 가 가진다). */
function useKansaiPhotoIndex() {
  const [idx, setIdx] = useState<KansaiPhoto[] | null>(null)
  useEffect(() => { let on = true; void loadKansaiPhotos().then(x => { if (on) setIdx(x) }, () => {}); return () => { on = false } }, [])
  return idx
}

// ---------- 장소: 탐색 결과 / 보관함 ----------
// PlaceResultCard: 탐색·보관함 전용 결과 행. 공통 PlaceCard와 달리 꾹 누르기 선택,
// 저장/일정 폼, 평점·영업 상태를 한 행에 담는다. 일반 목록은 src/ui의 PlaceCard를 쓴다.
function PlaceResultCard({ c, id, selected, onSelect, inVault, picking, picked, onPick, onHold }: { c: Ctx; id: string; selected: boolean; onSelect?: () => void; inVault?: boolean; picking?: boolean; picked?: boolean; onPick?: () => void; onHold?: () => void }) {
  // 캐시에서 장소 항목 조회
  const e = c.get(id)
  // 항목에서 실제 장소 정보 추출 (없으면 undefined)
  const p = infoOf(e)
  // 사용자 소유 스냅샷: Google 한도·캐시 만료와 무관하게 저장한 이름·주소·좌표를 보여준다.
  const saved = snapshotOf(id)
  // 보관함에서 같은 id를 찾음 (Stream.filter().findFirst())
  const ref = c.vault.find(v => v.placeId === id)
  // '일정에 추가' 폼 열림 여부 상태
  const [adding, setAdding] = useState(false)
  // 보관함 저장 전에 가게 이름을 입력받는 폼 열림 여부
  const [savingName, setSavingName] = useState(false)
  // 폼의 일차 상태 (초기값은 현재 일차)
  const [day, setDay] = useState(c.day)
  // 메모 상태
  const [memo, setMemo] = useState('')
  // 일정에 저장할 사용자 별칭 (Google 이름을 복사하지 않고 사용자가 직접 입력)
  const [alias, setAlias] = useState(ref?.alias ?? '')
  // 한국어 이름 (한자·로마자 상면 음역, 실패하면 원래 이름)
  const ko = useKoName(p?.name)
  // 표시할 이름: 별칭 > 한국어 이름 > 상태 문구
  const name = ref?.alias ?? saved?.name ?? (p ? ko : placeName(e))
  // Gemini 요약은 영어로만 내려오므로 한국어로 바꿔서 보여준다 (실패하면 표시 안 함)
  const gist = useKoText(p?.gist?.text)
  // 사진: 첨부 패키지(이름+300m) 실제 사진, 없으면 음식 종류 예시 사진. Google 사진 호출 없음.
  const kIdx = useKansaiPhotoIndex()
  const photo = p && kIdx ? findKansaiPhoto(kIdx, { id, names: [p.name, ref?.alias, saved?.name, p.nativeName], lat: p.lat, lng: p.lng })?.u : undefined
  const sample = p && !photo ? cuisinePhotoOf(p) : undefined
  // 타베로그 링크 (p가 있을 때만 계산, && 단축 평가)
  // 일본어 매장명을 이미 확인했으면 그걸로 검색한다 (없으면 가진 값으로)
  const tabelog = p && tabelogLink(p, nativeOf(id))
  // 외부 길찾기 링크: Google API 호출이 아니라 지도 검색 URL 이므로 한도와 무관하다.
  const mapHref = p ? placeUrl(p) : saved
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(saved.lat !== undefined && saved.lng !== undefined ? `${saved.lat},${saved.lng}` : saved.name ?? '저장한 장소')}`
    : null

  // add: 폼 제출 핸들러 (람다)
  const add = (ev: FormEvent) => {
    // 폼 기본 동작(페이지 새로고침) 막기
    ev.preventDefault()
    // 일정 항목 객체 생성 후 추가. 스프레드(...)로 값이 있을 때만 필드를 조건부로 포함
    const label = alias.trim() || ref?.alias?.trim() || saved?.name?.trim() || ''
    c.addItem({ id: uid(), kind: 'place', placeId: id, ...(label ? { alias: label } : {}), ...(memo.trim() ? { memo: memo.trim() } : {}) }, day, label || name)
    // 추가 후 폼 닫고 입력값 초기화
    setAdding(false); setMemo(''); setAlias(ref?.alias ?? '')
  }
  return (
    // 카드 루트 <li>: 선택되면 'sel' 클래스
    <Hold id={'rc-' + id} className={'pcard' + (selected ? ' sel' : '') + (picked ? ' picked' : '')} onHold={onHold}>
      <button type="button" className="pcard-main" onClick={picking ? onPick : onSelect} aria-pressed={picking ? !!picked : selected}>
        {/* 카테고리 아이콘 (없으면 'other') */}
        {photo || sample
          ? <PickThumb url={photo ?? sample?.url} sample={!photo} label={p?.cuisineLabel} icon={iconOf(p ?? {})} />
          : <span className="tile"><Icon d={iconOf(p ?? {})} /></span>}
        {/* 장소 이름 (한국어) */}
        <b>{name}</b>
        {/* 현지 원문이 다르면 함께 보여준다 */}
        {p && p.name !== name && <small className="pd-native">{p.name}</small>}
        {/* 확인된 음식 종류 (없으면 줄 자체를 숨긴다) */}
        {p?.cuisineLabel && <small className="pcard-cuisine">{p.cuisineLabel}</small>}
        {!photo && sample && <small>사진은 음식 종류 예시(이 가게 아님)</small>}
        {/* 장소 정보가 있을 때만 카테고리·주소 출력 */}
        {p && <small>{catOf(p.cat)?.label ?? '장소'} · {p.address}</small>}
        {!p && saved && <small>{catOf(saved.cat)?.label ?? '저장한 장소'}{saved.address ? ` · ${saved.address}` : ''}</small>}
        {/* 평점 라벨 (평점이 없으면 'none' 클래스) */}
        {/* 저장 데이터만으로 만든 카드(minimal)는 Google 평점을 조회하지 않았으므로 '평점 없음'을 쓰지 않는다 */}
        {p && !(p.minimal && p.rating == null) && <small className={'rating' + (p.rating == null ? ' none' : '')}>{ratingLabel(p)}</small>}
        {/* 현재 영업 여부 (검색 시점의 Google 값) */}
        {p?.openNow !== undefined && <small className={'popen ' + (p.openNow ? 'on' : 'off')}>{p.openNow ? '영업 중' : '영업 종료'}</small>}
        {/* Gemini 후기 요약: 목록에서도 무엇을 하는 집인지 보여준다 (한국어만) */}
        {gist && <small className="pcard-gist">{gist}</small>}
      </button>
      {/* 로딩 실패 시 에러 문구와 재시도 버튼 */}
      {e === 'error' && (placeQuotaDead()
        ? <p className="hint">{inVault ? 'Google 상세 정보는 지금 표시할 수 없어요. 저장한 장소는 그대로 남아 있어요.' : PLACE_QUOTA_MESSAGE}</p>
        : <p className="error">장소 정보를 불러오지 못했어요. <button type="button" className="link" onClick={() => retry(id)}>다시 시도</button></p>)}
      {/* 카드 하단 액션 영역 (선택 모드에서는 체크박스만) */}
      <div className="pcard-acts">
        {picking ? <input type="checkbox" checked={!!picked} onChange={onPick} aria-label={`${name} 선택`} /> : <>
        {/* 외부 링크 묶음 */}
        <span className="pcard-links">
          {/* Google 지도 링크 (새 탭으로 열기) */}
          {mapHref && <a className="link" href={mapHref} target="_blank" rel="noreferrer">Google 지도에서 보기</a>}
          {/* 타베로그 링크가 있을 때만 표시 */}
          {tabelog && <a className="link" href={tabelog} target="_blank" rel="noreferrer">타베로그에서 확인</a>}
        </span>
        {/* 저장/해제 토글 버튼 */}
        <button type="button" className={'btn act-heart' + (ref ? ' on' : '')} aria-pressed={!!ref}
          onClick={() => {
            if (ref) {
              // 저장 목록에서 빼면 컬렉션에서도 함께 뺀다 (DB 의 FK cascade 와 같은 규칙)
              c.up((_, s) => {
                s.vault = s.vault.filter(v => v.placeId !== id)
                s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => x !== id) })
              })
              return
            }
            // 저장 전에 사용자가 입력한 가게 이름이 필요하다. 없으면 입력 폼을 연다.
            const label = alias.trim()
            if (!label) { setAdding(false); setSavingName(true); return }
            c.up((_, s) => saveToVault(s.vault, { placeId: id, alias: label }))
            c.say('장소를 저장했어요')
          }}>
          <Icon d={I.heart} size={15} /><span>{ref ? '저장됨' : '저장'}</span>
        </button>
        {/* 일정 추가 폼 열고 닫기 토글 (setAdding에 함수를 넘기면 이전 값 기반 갱신) */}
        <button type="button" className="btn strong" aria-expanded={adding} onClick={() => { setDay(c.day); setSavingName(false); setAdding(a => !a) }}>+ 일정 추가</button>
        </>}
      </div>
      {savingName && !ref && (
        <form className="form add-form" onSubmit={ev => {
          ev.preventDefault()
          const label = alias.trim()
          if (!label) return
          c.up((_, s) => saveToVault(s.vault, { placeId: id, alias: label }))
          c.say('장소를 저장했어요')
          setSavingName(false)
        }}>
          <Field label="가게 이름 (필수)"><input value={alias} onChange={ev => setAlias(ev.target.value)} maxLength={80} placeholder="가게 이름을 입력하세요" required autoFocus /></Field>
          <div className="form-actions">
            <button type="button" className="btn" onClick={() => setSavingName(false)}>취소</button>
            <button className="btn primary" disabled={!alias.trim()}>저장</button>
          </div>
        </form>
      )}
      {/* adding이 true일 때만 폼 표시 */}
      {/* 보관함 목록에서만: 장소별 내 메모와 컬렉션 지정 */}
      {inVault && ref && (
        <div className="vault-extra">
          <Field label="가게 이름 (일정에 표시할 이름)">
            <input defaultValue={ref.alias ?? ''} maxLength={80} placeholder="예: 첫날 저녁 라멘집"
              onBlur={ev => {
                // Google 이름을 저장하지 않고 사용자가 직접 붙인 이름만 보관한다.
                const n = ev.target.value.trim()
                if (n !== (ref.alias ?? '')) c.up((_, s) => { const v = s.vault.find(v => v.placeId === id); if (v) { if (n) v.alias = n; else delete v.alias } })
              }} />
          </Field>
          <Field label="내 메모">
            <input defaultValue={ref.note ?? ''} maxLength={2000} placeholder="예: 예약 필수, 현금만 가능"
              onBlur={ev => {
                // 입력란을 벗어날 때 값이 바뀌었으면 저장
                const n = ev.target.value.trim()
                if (n !== (ref.note ?? '')) c.up((_, s) => { const v = s.vault.find(v => v.placeId === id); if (v) { if (n) v.note = n; else delete v.note } })
              }} />
          </Field>
          {c.collections.length > 0 && (
            <div className="chips" role="group" aria-label={`${name} 컬렉션`}>
              {c.collections.map(k => {
                const on = k.placeIds.includes(id)
                return (
                  <button key={k.id} type="button" className={'btn' + (on ? ' on' : '')} aria-pressed={on}
                    onClick={() => c.up((_, s) => { const x = s.collections.find(x => x.id === k.id); if (x) x.placeIds = on ? x.placeIds.filter(v => v !== id) : [...x.placeIds, id] })}>
                    {k.name}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
      {adding && (
        // 추가 폼: 제출 시 add 호출
        <form className="form add-form" onSubmit={add}>
          {/* 2열 그리드 */}
          {/* 날짜 선택 (범위 초과 방지) */}
          <Field label="날짜"><DaySelect trip={c.trip} value={Math.min(day, c.trip.days.length - 1)} onChange={setDay} /></Field>
          {/* 사용자 별칭: Google 상세가 없어도 일정에서 알아볼 수 있게 한다 */}
          <Field label="가게 이름 (선택)"><input value={alias} onChange={ev => setAlias(ev.target.value)} maxLength={80} placeholder="장소 이름 자동 표시" /></Field>
          {/* 메모 입력 필드 */}
          <Field label="메모 (선택)"><input value={memo} onChange={ev => setMemo(ev.target.value)} placeholder="예약 번호, 주문할 메뉴 등" /></Field>
          {/* 폼 버튼 영역 */}
          <div className="form-actions">
            {/* 취소 버튼: 폼 닫기 */}
            <button type="button" className="btn" onClick={() => setAdding(false)}>취소</button>
            {/* 제출 버튼 (button 기본 type=submit) */}
            <button className="btn primary">이 날짜에 추가</button>
          </div>
        </form>
      )}
    </Hold>
  )
}

// PlaceTab: 탐색 결과 / 보관함 전환 탭 컴포넌트
function PlaceTab({ c, explore, more, onLoadMore, openOnly, setOpenOnly, selectedId, onSelect, onRetry, peek, initialLink, onInitialLinkConsumed }: { c: Ctx; explore: Explore; more: 'idle' | 'loading' | 'error' | 'done'; onLoadMore: () => void; openOnly: boolean; setOpenOnly: (v: boolean) => void; selectedId: string | null; onSelect: (id: string) => void; onRetry: () => void; peek: boolean; initialLink?: string; onInitialLinkConsumed?: () => void }) {
  // 현재 보는 목록 상태 ('vault' | 'results' | 'hotpepper')
  // 검색 결과가 없는 상태에서 저장한 장소가 있으면 '내가 저장한 장소'를 가장 먼저 연다.
  const [view, setView] = useState<'results' | 'hotpepper' | 'vault'>(() => explore.status === 'idle' && c.vault.length > 0 ? 'vault' : 'results')
  // Google·OSM 검색에 없는 장소를 사용자가 직접 입력한다. 좌표는 선택이며 없으면 위치 미확인으로 저장한다.
  const [direct, setDirect] = useState({ name: '', address: '', category: '' as Cat | '', lat: '', lng: '' })
  const [directBusy, setDirectBusy] = useState(false)
  const [directError, setDirectError] = useState('')
  const submitDirect = async (ev: FormEvent) => {
    ev.preventDefault()
    const name = direct.name.trim()
    if (!name || directBusy) return
    const lat = direct.lat.trim() ? Number(direct.lat) : undefined
    const lng = direct.lng.trim() ? Number(direct.lng) : undefined
    if ((lat !== undefined && !Number.isFinite(lat)) || (lng !== undefined && !Number.isFinite(lng))) {
      setDirectError('좌표는 숫자로 입력해 주세요.')
      return
    }
    if ((lat === undefined) !== (lng === undefined)) {
      setDirectError('위도와 경도를 함께 입력해 주세요.')
      return
    }
    setDirectBusy(true); setDirectError('')
    try {
      const placeId = await createCustomPlace({ name, address: direct.address, ...(direct.category ? { category: direct.category } : {}), ...(lat !== undefined && lng !== undefined ? { lat, lng } : {}) })
      c.addItem({ id: uid(), kind: 'place', placeId, alias: name }, c.day, name)
      setDirect({ name: '', address: '', category: '', lat: '', lng: '' })
    } catch (e) {
      setDirectError(e instanceof Error ? e.message : '장소를 저장하지 못했어요.')
    } finally {
      setDirectBusy(false)
    }
  }
  // 목록 끝 안내 요소: 이 요소로 실제 스크롤 컨테이너(.sheet-body)를 찾는다
  const listEnd = useRef<HTMLParagraphElement | null>(null)
  // 최신 onLoadMore 콜백을 ref에 보관한다. 부모가 매 렌더마다 새 함수를 넘겨도
  // 자동 더 불러오기 effect가 불필요하게 재실행되거나 옛 콜백을 쓰지 않게 한다.
  const loadMoreRef = useRef(onLoadMore)
  useEffect(() => { loadMoreRef.current = onLoadMore }, [onLoadMore])
  // 시트 본문이 바닥에서 240px 안으로 들어오면 다음 칸을 요청한다.
  // 한 스크롤 제스처에 요청이 몰리지 않도록 800ms 동안 잠근다 (부모도 동시 요청을 막는다).
  // 지도 마커를 눌러 선택이 바뀌면 목록의 해당 카드가 보이도록 스크롤한다.
  // 넓은 화면에서 지도와 목록을 함께 볼 때 두 패널의 선택 상태를 눈으로 연결한다.
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (!selectedId) return
    listRef.current?.querySelector('.pcard.sel')?.scrollIntoView({ block: 'nearest' })
  }, [selectedId])

  useEffect(() => {
    if (peek || view !== 'results' || explore.status !== 'ok' || more === 'done') return
    const root = listEnd.current?.closest('.sheet-body')
    if (!root) return
    let armed = true
    const onScroll = () => {
      if (!armed || more === 'loading') return
      if (root.scrollTop + root.clientHeight < root.scrollHeight - 240) return
      armed = false
      loadMoreRef.current()
      window.setTimeout(() => { armed = true }, 800)
    }
    root.addEventListener('scroll', onScroll, { passive: true })
    return () => root.removeEventListener('scroll', onScroll)
  }, [peek, view, explore.status, more])
  // 필터가 켜지면 openNow === true 인 항목만 남긴다. 확인 불가(undefined)는 보수적으로 제외한다.
  // 저장 장소(DB) 결과인지: 모두 minimal 이면 Google 평점·영업 상태가 없다
  const savedOnly = explore.items.length > 0 && explore.items.every(p => p.minimal)
  const visible = openOnly && !savedOnly ? explore.items.filter(p => p.openNow === true) : explore.items
  // 영업 여부를 확인하지 못한 항목 수 (빈 결과 안내에 사용)
  const unknown = explore.items.filter(p => p.openNow === undefined).length
  // 자동 조회가 표시 목록을 못 늘려 멈춘 상태 (같은 지역을 8칸까지 연달아 조회하지 않도록)
  const [stalled, setStalled] = useState(false)
  // 마지막 자동 조회 직전의 표시 개수 (null = 아직 자동 조회 전)
  const autoFrom = useRef<number | null>(null)
  // 새 검색이나 필터 변경 때는 자동 조회를 다시 시도한다
  useEffect(() => { autoFrom.current = null; setStalled(false) }, [explore.status, openOnly])
  // 필터로 목록이 화면보다 짧아지면 스크롤 이벤트가 발생하지 않아 더 불러오기가 멈춘다.
  // 목록 끝이 시트 안(아래 40px 포함)에 보이면 다음 칸을 자동으로 가져와, 스크롤 없이도 결과를 이어서 채운다.
  useEffect(() => {
    if (peek || view !== 'results' || explore.status !== 'ok' || more !== 'idle') return
    const end = listEnd.current
    const root = end?.closest('.sheet-body')
    if (!end || !root || root.clientHeight === 0) return
    const endRect = end.getBoundingClientRect()
    const rootRect = root.getBoundingClientRect()
    if (endRect.top > rootRect.bottom + 40) return
    // 직전 자동 조회가 표시 목록을 못 늘렸으면 더 조회해도 같은 결과라 여기서 멈춘다.
    // 남은 칸은 목록 끝의 '더 찾기' 버튼으로 사용자가 직접 요청한다.
    if (autoFrom.current !== null && visible.length <= autoFrom.current) { setStalled(true); return }
    autoFrom.current = visible.length
    setStalled(false)
    loadMoreRef.current()
  }, [peek, view, explore.status, more, explore.items.length, visible.length, openOnly])
  // 새 검색이 시작되거나 완료되었을 때만 결과 탭으로 전환한다 (초기 idle 때는 저장한 장소 우선).
  useEffect(() => {
    if (explore.status !== 'idle') setView('results')
  }, [explore])
  const linkImportNode = (
    <LinkImport trip={c.trip} day={c.day} search={c.search} initialUrl={initialLink} onInitialConsumed={onInitialLinkConsumed} add={(place, d, alias) => {
      c.addItem({ id: uid(), kind: 'place', placeId: place.id, ...(alias ? { alias } : {}) }, d, alias ?? place.name)
    }} />
  )
  return (
    <>
      {initialLink && linkImportNode}
      {/* 서브 탭 버튼 묶음: 내가 저장한 장소 우선 */}
      <div className="tabs sub" role="tablist" aria-label="장소 목록">
        <button type="button" role="tab" aria-selected={view === 'vault'} className={view === 'vault' ? 'on' : ''} onClick={() => setView('vault')}>내가 저장한 장소 {c.vault.length}</button>
        <button type="button" role="tab" aria-selected={view === 'results'} className={view === 'results' ? 'on' : ''} onClick={() => setView('results')}>탐색 결과 {explore.items.length || ''}</button>
        <button type="button" role="tab" aria-selected={view === 'hotpepper'} className={view === 'hotpepper' ? 'on' : ''} onClick={() => setView('hotpepper')}>Hot Pepper</button>
      </div>

      {/* 결과 탭일 때만 렌더링 */}
      {view === 'results' && (
        <>
          {/* 현재 영업중 필터: 검색 결과와 지도 핀이 같은 openOnly 상태를 쓴다 */}
          {/* 저장 장소(DB) 결과에는 영업 상태가 없어 필터를 숨긴다 */}
          {!savedOnly && <div className="place-filter">
            <button type="button" className={'btn' + (openOnly ? ' on' : '')} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>현재 영업중</button>
            {openOnly && <span className="hint">{visible.length}곳만 표시</span>}
          </div>}
          {/* idle: 안내 문구 */}
          {explore.status === 'idle' && <p className="empty">검색창에서 가게·관광지·주소를 검색하거나, 지도를 움직인 뒤 <b>이 지역 찾기</b> 버튼을 눌러보세요.</p>}
          {/* loading: 로딩 문구 */}
          {explore.status === 'loading' && <p className="empty" role="status">{explore.title} 찾는 중…</p>}
          {/* empty: 결과 없음 문구 */}
          {explore.status === 'empty' && <p className="empty">{explore.title} 결과가 없어요. 지도를 옮기거나 다른 검색어·카테고리로 찾아보세요.</p>}
          {/* error: 에러 문구와 재시도 버튼 */}
          {explore.status === 'error' && (
            <div className="empty" role="alert">
              <p className="error">{explore.message || '장소를 불러오지 못했어요.'}</p>
              <button type="button" className="btn" onClick={onRetry}>다시 시도</button>
            </div>
          )}
          {/* ok: 결과 목록 출력 */}
          {explore.status === 'ok' && (
            <>
              {/* 결과 제목과 출처 안내 */}
              <p className="hint"><b>{explore.title}</b> · {savedOnly ? 'PINLOG에 저장한 장소 · 지도 화면 전체에서 고르게' : '평점·평가 수 출처: Google · 영업 상태는 검색 시점 기준'}</p>
              {/* 결과를 PlaceCard로 변환해 목록 출력 (map = Stream.map) */}
              {visible.length
                ? <ul className="list" ref={listRef}>{visible.map(p => <PlaceResultCard key={p.id} c={c} id={p.id} selected={p.id === selectedId} onSelect={() => onSelect(p.id)} />)}</ul>
                : <p className="empty">{openOnly
                  ? (more === 'loading' || (more === 'idle' && !stalled)
                    ? '현재 영업중인 장소를 더 찾는 중…'
                    : `현재 영업중인 장소가 없어요.${unknown ? ` 영업 여부를 확인하지 못한 ${unknown}곳은 제외했어요.` : ''}`)
                  : '표시할 장소가 없어요.'}</p>}
              {/* 목록 끝 안내: 이 요소가 보이면 다음 칸을 불러온다. 결과가 0개여도 자동 조회를 위해 항상 둔다. */}
              <p className="hint list-more" ref={listEnd} role="status">
                {more === 'loading'
                  ? '장소를 더 불러오는 중…'
                  : more === 'error'
                    ? <>장소를 더 불러오지 못했어요. <button type="button" className="link" onClick={() => loadMoreRef.current()}>다시 시도</button></>
                    : more === 'done'
                      ? '더 불러올 장소가 없어요.'
                      : stalled
                      ? <>더 찾을 장소가 남아 있다면 <button type="button" className="link" onClick={() => loadMoreRef.current()}>더 찾기</button>를 눌러 주세요.</>
                      : <>스크롤하거나 <button type="button" className="link" onClick={() => loadMoreRef.current()}>더 찾기</button>로 장소를 더 불러와요.</>}
              </p>
            </>
          )}
        </>
      )}

      {/* Hot Pepper 탭: 실시간 조회 결과만 표시하고 저장 동작은 제공하지 않는다. */}
      {view === 'hotpepper' && <HotPepperTab search={c.hotPepperSearch} />}

      {/* 저장한 장소 탭 */}
      {view === 'vault' && <VaultView c={c} />}
      {/* 링크 가져오기 및 직접 등록 도구는 저장 목록/검색 결과 아래에 둔다. */}
      <div className="place-extra-tools">
        {!initialLink && linkImportNode}
        {/* 검색에 없는 장소도 일정에 남길 수 있다. 좌표가 없으면 임의 좌표 없이 '위치 미확인'으로 저장한다. */}
        <details className="direct-place">
          <summary>목록에 없는 장소 직접 등록</summary>
          <form className="form add-form" onSubmit={submitDirect}>
            <Field label="장소 이름 (필수)"><input value={direct.name} onChange={e => setDirect({ ...direct, name: e.target.value })} maxLength={120} required placeholder="예: 숙소 근처 작은 우동집" /></Field>
            <Field label="주소 (선택)"><input value={direct.address} onChange={e => setDirect({ ...direct, address: e.target.value })} maxLength={300} placeholder="확인한 주소만 입력" /></Field>
            <Field label="카테고리 (선택)">
              <select value={direct.category} onChange={e => setDirect({ ...direct, category: e.target.value as Cat | '' })}>
                <option value="">선택 안 함</option>
                {CATS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
              </select>
            </Field>
            <Field label="위도 (선택)"><input type="number" step="any" value={direct.lat} onChange={e => setDirect({ ...direct, lat: e.target.value })} placeholder="예: 35.6812" /></Field>
            <Field label="경도 (선택)"><input type="number" step="any" value={direct.lng} onChange={e => setDirect({ ...direct, lng: e.target.value })} placeholder="예: 139.7671" /></Field>
            {directError && <p className="error" role="alert">{directError}</p>}
            <p className="hint">좌표를 모르면 비워 두세요. 일정·메모는 저장되고 지도에는 임의 위치를 찍지 않아요.</p>
            <div className="form-actions"><button className="btn primary" disabled={directBusy || !direct.name.trim()}>{directBusy ? '저장 중…' : '이 장소를 일정에 추가'}</button></div>
          </form>
        </details>
      </div>
    </>
  )
}

// ---------- 메모 ----------
// MemoForm: 메모 추가 폼
/** 보관함: 카테고리·컬렉션 필터, 컬렉션 만들기/삭제, 장소별 메모. */
function VaultView({ c }: { c: Ctx }) {
  // 저장 값 스냅샷 구독: Google 상세 없이도 보관함 이름·좌표를 보여준다.
  const snapshotTick = usePlaceSnapshots()
  // 보관함 탭을 열 때 저장 값만으로 카드를 채운다. Google 상세는 명시적 요청 때만 조회한다.
  useEffect(() => {
    const seeds = c.vault.map((v): PlaceSeed => {
      const saved = snapshotOf(v.placeId)
      if (saved) return {
        id: v.placeId,
        ...(v.alias ?? saved.name ? { name: v.alias ?? saved.name } : {}),
        ...(saved.address ? { address: saved.address } : {}),
        ...(saved.lat !== undefined && saved.lng !== undefined ? { lat: saved.lat, lng: saved.lng } : {}),
        ...(saved.cat ? { cat: saved.cat } : {}),
      }
      const spot = curatedSpotForId(v.placeId)
      const cat = spot
        ? (spot.kind === 'food' ? 'restaurant' : spot.kind === 'cafe' || spot.kind === 'dessert' ? 'cafe' : spot.kind === 'sight' ? 'sight' : spot.kind === 'shopping' ? 'shopping' : undefined)
        : undefined
      const name = v.alias ?? spot?.ko
      return {
        id: v.placeId,
        ...(name ? { name } : {}),
        ...(spot ? { lat: spot.lat, lng: spot.lng, country: 'JP', ...(cat ? { cat } : {}) } : {}),
      }
    })
    // 자동 Google 조회를 하지 않는다. 저장 값만으로 카드를 채우고, 상세는 명시적 요청 때만 조회한다.
    seedPlaces(seeds)
  }, [c.vault, snapshotTick])
  // 선택한 카테고리 ('' = 전체)
  const [cat, setCat] = useState<Cat | ''>('')
  // 선택한 컬렉션 id ('' = 전체)
  const [col, setCol] = useState('')
  // 새 컬렉션 이름 입력값
  const [name, setName] = useState('')
  const active = c.collections.find(x => x.id === col)
  // 카테고리는 저장하지 않고 방금 불러온 장소 정보로 걸러낸다 (Google 데이터 비저장 원칙)
  const list = c.vault.filter(v => (!cat || (infoOf(c.get(v.placeId))?.cat ?? snapshotOf(v.placeId)?.cat) === cat) && (!active || active.placeIds.includes(v.placeId)))
  // 선택 삭제 모드와 고른 장소 id
  const [picking, setPicking] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  // 한 장소를 고르거나 해제
  const togglePick = (id: string) => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  // 꾹 누르면 선택 모드로 들어가면서 그 장소를 고른다
  const startPick = (id: string) => { setPicking(true); setPicked(p => (p.includes(id) ? p : [...p, id])) }
  // 고른 장소를 보관함에서 한 번에 지운다 (컬렉션에서도 함께 제거)
  const removePicked = () => {
    if (!picked.length) return
    c.up((_, s) => {
      s.vault = s.vault.filter(v => !picked.includes(v.placeId))
      s.collections.forEach(k => { k.placeIds = k.placeIds.filter(x => !picked.includes(x)) })
    })
    setPicking(false); setPicked([])
  }
  const create = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    // 같은 이름은 DB 의 unique 제약에 걸리므로 미리 막는다
    if (c.collections.some(x => x.name === n)) { c.say('같은 이름의 컬렉션이 이미 있어요'); return }
    const id = uid()
    c.up((_, s) => { s.collections.push({ id, name: n, placeIds: [] }) })
    setName(''); setCol(id)
    c.say(`‘${n}’ 컬렉션을 만들었어요. 장소 카드에서 눌러 담아보세요`)
  }
  if (!c.vault.length) return <p className="empty">저장한 장소가 아직 없어요. 탐색 결과에서 <b>저장</b>을 눌러보세요.</p>
  return (
    <>
      <div className="vault-tools">
        <div className="grid2">
          <Field label="카테고리">
            <select value={cat} onChange={e => setCat(e.target.value as Cat | '')}>
              <option value="">전체</option>
              {CATS.map(k => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </Field>
          <Field label="컬렉션">
            <select value={active ? col : ''} onChange={e => setCol(e.target.value)}>
              <option value="">전체</option>
              {c.collections.map(k => <option key={k.id} value={k.id}>{k.name} ({k.placeIds.length})</option>)}
            </select>
          </Field>
        </div>
        <form className="inline" onSubmit={create}>
          <input value={name} onChange={e => setName(e.target.value)} maxLength={60} placeholder="새 컬렉션 (예: 오사카 맛집)" aria-label="새 컬렉션 이름" />
          <button className="btn">컬렉션 만들기</button>
          {active && <Del label="컬렉션 삭제" onDelete={() => { c.up((_, s) => { s.collections = s.collections.filter(x => x.id !== active.id) }); setCol('') }} />}
        </form>
        {/* 여러 장소를 골라 한 번에 삭제 */}
        <div className="form-actions">
          {picking ? (
            <>
              <Del label={`선택 ${picked.length}개 삭제`} onDelete={removePicked} />
              <button type="button" className="btn" onClick={() => { setPicking(false); setPicked([]) }}>취소</button>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setPicking(true)}>여러 개 선택</button>
          )}
        </div>
      </div>
      {list.length
        ? <ul className="list">{list.map(v => <PlaceResultCard key={v.placeId} c={c} id={v.placeId} selected={false} inVault picking={picking} picked={picked.includes(v.placeId)} onPick={() => togglePick(v.placeId)} onHold={() => startPick(v.placeId)} />)}</ul>
        : <p className="empty">조건에 맞는 저장 장소가 없어요.</p>}
    </>
  )
}

function MemoForm({ c }: { c: Ctx }) {
  // 입력 텍스트 상태
  const [text, setText] = useState('')
  // 제출 핸들러
  const submit = (e: FormEvent) => {
    // 폼 기본 동작 방지
    e.preventDefault()
    // 공백만 있으면 중단 (early return)
    if (!text.trim()) return
    // 메모 항목 추가 (trim = 앞뒤 공백 제거)
    c.addItem({ id: uid(), kind: 'memo', text: text.trim() }, c.day, '메모')
    // 입력값 초기화
    setText('')
  }
  return (
    // 폼 렌더링
    <form className="form" onSubmit={submit}>
      {/* 메모 입력 textarea (required = 필수 입력) */}
      <Field label="메모"><textarea rows={4} value={text} onChange={e => setText(e.target.value)} placeholder="예: 점심 예약 12:30, 우산 챙기기" required /></Field>
      {/* 안내 문구 */}
      <p className="hint">그날 맨 끝에 추가돼요. 위·아래 버튼이나 드래그로 장소 사이에 옮길 수 있어요.</p>
      {/* 제출 버튼 */}
      <div className="form-actions"><button className="btn primary">메모 추가</button></div>
    </form>
  )
}

// ---------- 항공편 ----------
// FlightForm: 항공편 등록/수정 폼. editId는 선택(nullable) 인자
function FlightForm({ c, editId }: { c: Ctx; editId?: string }) {
  // 빈 폼 기본값 객체
  const blank = { no: '', from: '', depDate: c.trip.start, depTime: '', to: '', arrDate: c.trip.start, arrTime: '' }
  // 수정 중인 항공편 id 상태 (없으면 null)
  const [edit, setEdit] = useState(editId ?? null)
  // 폼 값 상태: 초기값은 함수로 지연 계산(수정 대상 있으면 그것, 없으면 blank)
  const [f, setF] = useState<Omit<Flight, 'id'>>(() => c.trip.flights.find(x => x.id === editId) ?? blank)
  // 에러 메시지 상태
  const [err, setErr] = useState('')
  // 필드 설정 함수: 불변 객체 복사({...o})로 갱신, 출발일이 도착일보다 늦으면 도착일도 맞춤
  const set = (k: keyof typeof f, v: string) => setF(o => ({ ...o, [k]: v, ...(k === 'depDate' && o.arrDate < v ? { arrDate: v } : {}) }))
  // 입력 중인 값으로 계산한 비행 시간 (공항·시각을 모두 알 때만)
  const dur = flightDuration({ ...f, id: '' })

  // 제출 핸들러
  const submit = (e: FormEvent) => {
    // 새로고침 방지
    e.preventDefault()
    // 서로 다른 시간대의 현지 시각이라 도착일이 출발일보다 최대 하루까지 빠를 수 있음(그 이상은 불가).
    // 도착일이 출발일보다 하루 넘게 빠르면 에러 표시 후 종료 (검증)
    if (f.arrDate < addDays(f.depDate, -1)) { setErr('도착 날짜가 출발 날짜보다 너무 이릅니다.'); return }
    // 저장할 항공편 객체 생성: 편명·공항 코드는 trim 후 대문자
    const v: Flight = { ...f, id: edit ?? uid(), no: f.no.trim().toUpperCase(), from: f.from.trim().toUpperCase(), to: f.to.trim().toUpperCase() }
    // 상태 수정: 같은 id 있으면 교체(update), 없으면 추가(insert)
    c.up(t => { const i = t.flights.findIndex(x => x.id === v.id); if (i < 0) t.flights.push(v); else t.flights[i] = v })
    // 완료 메시지 표시
    c.say(`${v.no} ${edit ? '수정' : '등록'}했어요`)
    // 폼 상태 초기화
    setEdit(null); setF(blank); setErr('')
  }
  // 렌더링: <>...</>는 부모 없이 여러 요소를 묶는 Fragment
  return (
    <>
      {/* 항공편 입력 폼 */}
      <form className="form" onSubmit={submit}>
        {/* 편명 입력 */}
        <Field label="편명"><input value={f.no} onChange={e => set('no', e.target.value)} placeholder="KE723" required /></Field>
        {/* 3열 그리드 (출발 정보) */}
        <div className="grid3">
          {/* 출발 공항 입력 */}
          <Field label="출발 공항"><input value={f.from} onChange={e => set('from', e.target.value)} placeholder="ICN" required /></Field>
          {/* 출발 날짜 입력 */}
          <Field label="출발 날짜 (현지)"><input type="date" value={f.depDate} onChange={e => set('depDate', e.target.value)} required /></Field>
          {/* 출발 시각 입력 */}
          <Field label="출발 시각"><input type="time" value={f.depTime} onChange={e => set('depTime', e.target.value)} required /></Field>
        </div>
        {/* 3열 그리드 (도착 정보) */}
        <div className="grid3">
          {/* 도착 공항 입력 */}
          <Field label="도착 공항"><input value={f.to} onChange={e => set('to', e.target.value)} placeholder="KIX" required /></Field>
          {/* 도착 날짜 입력 */}
          <Field label="도착 날짜 (현지)"><input type="date" value={f.arrDate} onChange={e => set('arrDate', e.target.value)} required /></Field>
          {/* 도착 시각 입력 */}
          <Field label="도착 시각"><input type="time" value={f.arrTime} onChange={e => set('arrTime', e.target.value)} required /></Field>
        </div>
        {/* 공항 시간대를 반영한 예상 비행 시간 */}
        {dur && <p className="hint">비행 시간 약 {dur}</p>}
        {/* 에러가 있을 때만 출력 */}
        {err && <p className="error" role="alert">{err}</p>}
        {/* 폼 버튼 영역 */}
        <div className="form-actions">
          {/* 수정 중이면 '새로 입력' 버튼으로 초기화 */}
          {edit && <button type="button" className="btn" onClick={() => { setEdit(null); setF(blank) }}>새로 입력</button>}
          {/* 제출 버튼: 수정/등록에 따라 문구 변경 */}
          <button className="btn primary">{edit ? '항공편 저장' : '항공편 등록'}</button>
        </div>
      </form>
      {/* 등록된 항공편 목록 */}
      <ul className="list">
        {/* 항공편마다 행 생성 (map) */}
        {c.trip.flights.map(x => {
          // 항공사 이름과 비행 시간 (모르는 편명·공항이면 편명과 시각만 표시)
          const air = airlineName(x.no), d = flightDuration(x)
          return (
            // 수정 중인 항목이면 'sel' 클래스
            <li key={x.id} className={'place-row' + (x.id === edit ? ' sel' : '')}>
              {/* 항공사·편명과 출발·도착 요약 */}
              <div><b>{air ? `${air} ${x.no}` : x.no}</b><small>{x.from} {fmtDay(x.depDate)} {x.depTime} → {x.to} {fmtDay(x.arrDate)} {x.arrTime}{d ? ` · 비행 ${d}` : ''}</small></div>
              {/* 수정 버튼: 해당 항공편을 폼에 채움 */}
              <button type="button" className="btn" onClick={() => { setEdit(x.id); setF(x) }}>수정</button>
              {/* 삭제 버튼: 목록에서 제거(filter)하고 수정 중이었다면 폼 초기화 */}
              <Del onDelete={() => { c.up(t => { t.flights = t.flights.filter(y => y.id !== x.id) }); if (edit === x.id) { setEdit(null); setF(blank) } }} />
            </li>
          )
        })}
      </ul>
    </>
  )
}

// ---------- 숙소: 장소 검색으로 고른 뒤 체크인·체크아웃 ----------
// StayForm: 숙소 검색 후 체크인/체크아웃 등록 폼
function StayForm({ c, editId }: { c: Ctx; editId?: string }) {
  // 수정 대상 숙소를 찾음 (없으면 undefined)
  const init = c.trip.stays.find(x => x.id === editId)
  // 수정 중인 숙소 id 상태
  const [edit, setEdit] = useState(editId ?? null)
  // 선택한 장소 id 상태
  const [placeId, setPlaceId] = useState(init?.placeId ?? '')
  // 사용자가 직접 붙인 숙소 별칭 (Google 이름을 복사하지 않음)
  const [alias, setAlias] = useState(init?.alias ?? '')
  // 검색어 상태
  const [q, setQ] = useState('')
  // 검색 결과 상태 (null=아직 검색 안 함)
  const [found, setFound] = useState<PlaceInfo[] | null>(null)
  // 검색 중 여부 (중복 클릭 방지)
  const [busy, setBusy] = useState(false)
  // 체크인 날짜 상태
  const [checkIn, setCheckIn] = useState(init?.checkIn ?? c.trip.start)
  // 체크아웃 날짜 상태
  const [checkOut, setCheckOut] = useState(init?.checkOut ?? c.trip.end)
  // 에러 메시지 상태
  const [err, setErr] = useState('')
  // useRef: 렌더링 간 유지되는 변수 (재렌더 유발 없음). 요청 번호 카운터로 사용
  const req = useRef(0)
  // 숙소를 표시할 일차 (다중 선택). 처음에는 체크인~체크아웃 범위로 채운다
  const [days, setDays] = useState<number[]>(() =>
    init?.days ?? stayDayIndexes(c.trip.days.length, c.trip.start, { id: '', placeId: '', checkIn: init?.checkIn ?? c.trip.start, checkOut: init?.checkOut ?? c.trip.end }))
  // 사용자가 일차를 직접 고쳤는지 (체크인/체크아웃을 바꿀 때 자동 선택으로 덮어쓰지 않기 위해)
  const [touched, setTouched] = useState(!!init?.days)

  // load: 폼을 주어진 숙소(없으면 빈 값)로 초기화하는 함수
  const load = (s?: Stay) => {
    // 수정 id, 장소, 결과, 검색어 초기화
    setEdit(s?.id ?? null); setPlaceId(s?.placeId ?? ''); setAlias(s?.alias ?? ''); setFound(null); setQ('')
    // 체크인/체크아웃 초기화 및 에러 제거
    setCheckIn(s?.checkIn ?? c.trip.start); setCheckOut(s?.checkOut ?? c.trip.end); setErr('')
    // 일차 선택도 함께 초기화 (저장된 선택이 있으면 그것)
    setDays(s?.days ?? stayDayIndexes(c.trip.days.length, c.trip.start, { id: '', placeId: '', checkIn: s?.checkIn ?? c.trip.start, checkOut: s?.checkOut ?? c.trip.end }))
    setTouched(!!s?.days)
  }
  // 체크인/체크아웃을 바꾸면 (직접 고친 적이 없을 때) 일차를 다시 계산한다
  const setDates = (a: string, b: string) => {
    setCheckIn(a); setCheckOut(b)
    if (!touched) setDays(stayDayIndexes(c.trip.days.length, c.trip.start, { id: '', placeId: '', checkIn: a, checkOut: b }))
  }
  // find: 비동기 검색 함수 (async = CompletableFuture 반환, await = join)
  const find = async (nearby = false) => {
    // 일반 검색인데 검색어가 비어 있으면 중단
    if (!nearby && !q.trim()) return
    // 요청 번호 증가 (최신 요청만 반영하기 위한 장치)
    const my = ++req.current
    // 검색 중 표시 및 에러 초기화
    setBusy(true); setErr('')
    // try-catch-finally는 Java와 동일
    try {
      // nearby이면 주변 숙소, 아니면 검색어로 조회 (await로 완료 대기)
      const list = nearby ? await c.nearbyStays() : await c.search(q.trim())
      // 그 사이 새 요청이 없었을 때만 결과 반영 (오래된 응답 무시)
      if (my === req.current) setFound(list)
    // 예외 처리
    } catch (e) {
      // 최신 요청일 때만 에러 메시지 설정
      if (my === req.current) setErr(searchErrorMessage(e))
    // finally: 최신 요청이면 검색 중 표시 해제
    } finally { if (my === req.current) setBusy(false) }
  }
  // 제출 핸들러
  const submit = (e: FormEvent) => {
    // 기본 동작 방지
    e.preventDefault()
    // 숙소 미선택 시 에러 후 종료
    if (!placeId) { setErr('먼저 숙소를 검색해서 선택해주세요.'); return }
    // 체크아웃이 체크인보다 빠르면 에러 후 종료
    if (checkOut < checkIn) { setErr('체크아웃이 체크인보다 빠릅니다.'); return }
    // 저장할 숙소 객체 생성 (사용자 별칭과 고른 일차를 함께 저장)
    const v: Stay = { id: edit ?? uid(), placeId, ...(alias.trim() ? { alias: alias.trim() } : {}), checkIn, checkOut, ...(days.length ? { days: [...days].sort((a, b) => a - b) } : {}) }
    // 있으면 교체, 없으면 추가 (upsert)
    c.up(t => { const i = t.stays.findIndex(x => x.id === v.id); if (i < 0) t.stays.push(v); else t.stays[i] = v })
    // 완료 메시지 표시
    c.say(`‘${alias.trim() || placeName(c.get(placeId), undefined, '숙소')}’ ${edit ? '수정' : '등록'}했어요`)
    // 폼 초기화
    load()
  }
  // 렌더링 시작
  return (
    <>
      {/* 숙소 폼 */}
      <form className="form" onSubmit={submit}>
        {/* 검색 입력 필드 */}
        <Field label="숙소 검색 (호텔명 · 주소)">
          {/* 입력과 버튼을 한 줄로 배치 */}
          <div className="inline">
            {/* 검색어 입력 (Enter 처리는 다음 줄) */}
            <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="예: 난바 호텔"
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void find() } }} />
            {/* 검색 버튼: 검색 중이면 비활성화 */}
            <button type="button" className="btn" disabled={busy} onClick={() => void find()}>{busy ? '검색 중…' : '검색'}</button>
          </div>
        </Field>
        {/* 지도에 보이는 지역의 숙소 찾기 버튼 */}
        <button type="button" className="btn" disabled={busy} onClick={() => void find(true)}>지도에 보이는 지역의 숙소 찾기</button>
        {/* 검색 결과가 있으면: 결과 있음 → 목록, 없음 → 안내 문구 */}
        {found && (found.length ? (
          // 검색 결과 목록
          <ul className="list pick">
            {/* 결과마다 항목 생성 (map) */}
            {found.map(p => (
              // 리스트 항목 (key는 식별자)
              <li key={p.id}>
                {/* 클릭하면 해당 숙소 선택, 선택된 것은 'on' 클래스 */}
                <button type="button" className={'pick-row' + (p.id === placeId ? ' on' : '')} aria-pressed={p.id === placeId} onClick={() => setPlaceId(p.id)}>
                  {/* 이름·주소·평점 표시 */}
                  <b>{p.name}</b><small>{p.address}</small><small className={'rating' + (p.rating == null ? ' none' : '')}>{ratingLabel(p)}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="hint">검색 결과가 없어요. 다른 이름이나 지역명을 넣어보세요.</p>)}
        {/* 선택한 숙소 이름 표시 (없으면 안내 문구) */}
        <div className="item-info"><small>선택한 숙소</small><b>{placeId ? placeName(c.get(placeId), alias || (init?.placeId === placeId ? init.alias : undefined), '숙소') : '아직 선택하지 않았어요'}</b></div>
        {/* 한도 소진 뒤에도 숙소를 알아볼 수 있는 사용자 별칭 */}
        <Field label="숙소 별칭 (선택)"><input value={alias} onChange={ev => setAlias(ev.target.value)} maxLength={80} placeholder="예: 난바 호텔" /></Field>
        {/* 2열 그리드 */}
        <div className="grid2">
          {/* 체크인 날짜 입력 (늦추면 체크아웃도 따라간다) */}
          <Field label="체크인"><input type="date" value={checkIn} onChange={e => setDates(e.target.value, e.target.value > checkOut ? e.target.value : checkOut)} required /></Field>
          {/* 체크아웃 날짜 입력 (min으로 체크인 이전 선택 제한) */}
          <Field label="체크아웃"><input type="date" value={checkOut} min={checkIn} onChange={e => setDates(checkIn, e.target.value)} required /></Field>
        </div>
        {/* 숙소를 표시할 일차: 연속·비연속 모두 고를 수 있다 */}
        <Field label={`숙소를 표시할 일차 (${days.length}일 선택)`}>
          <div className="day-picks" role="group" aria-label="숙소를 표시할 일차">
            {c.trip.days.map((_, i) => (
              <label key={i} className={'day-pick' + (days.includes(i) ? ' on' : '')}>
                <input type="checkbox" checked={days.includes(i)}
                  onChange={() => { setTouched(true); setDays(d => (d.includes(i) ? d.filter(x => x !== i) : [...d, i].sort((a, b) => a - b))) }} />
                <span>{i + 1}일차</span><small>{fmtDay(addDays(c.trip.start, i))}</small>
              </label>
            ))}
          </div>
        </Field>
        {/* 날짜로 자동 선택 (사용자가 직접 고친 선택을 되돌린다) */}
        <button type="button" className="btn" onClick={() => { setTouched(false); setDays(stayDayIndexes(c.trip.days.length, c.trip.start, { id: '', placeId: '', checkIn, checkOut })) }}>
          체크인~체크아웃으로 자동 선택
        </button>
        {/* 에러가 있을 때만 출력 */}
        {err && <p className="error" role="alert">{err}</p>}
        {/* 폼 버튼 영역 */}
        <div className="form-actions">
          {/* 수정 중이면 '새로 입력' 버튼 */}
          {edit && <button type="button" className="btn" onClick={() => load()}>새로 입력</button>}
          {/* 제출 버튼: 수정/등록에 따라 문구 변경 */}
          <button className="btn primary">{edit ? '숙소 저장' : '숙소 등록'}</button>
        </div>
      </form>
      {/* 등록된 숙소 목록 */}
      <ul className="list">
        {/* 숙소마다 행 생성 (중괄호 블록이라 return 필요) */}
        {c.trip.stays.map(s => {
          // 표시할 숙소 이름 계산
          const name = placeName(c.get(s.placeId), s.alias, '숙소')
          // 행 반환
          return (
            // 수정 중인 항목이면 'sel' 클래스
            <li key={s.id} className={'place-row wrap' + (s.id === edit ? ' sel' : '')}>
              {/* 이름과 체크인~체크아웃, 일정에 표시되는 일차 수 */}
              <div><b>{name}</b><small>{fmtDay(s.checkIn)} ~ {fmtDay(s.checkOut)} · {stayDayIndexes(c.trip.days.length, c.trip.start, s).length}일 표시</small></div>
              {/* '일정에 추가' 버튼: 숙소를 방문 장소 항목으로 추가 */}
              <button type="button" className="btn strong" onClick={() => c.addItem({ id: uid(), kind: 'place', placeId: s.placeId, ...(s.alias ? { alias: s.alias } : {}) }, c.day, name)}>일정에 추가</button>
              {/* 수정 버튼: 폼에 값 채움 */}
              <button type="button" className="btn" onClick={() => load(s)}>수정</button>
              {/* 삭제 버튼: 목록에서 제거, 수정 중이었다면 폼 초기화 */}
              <Del onDelete={() => { c.up(t => { t.stays = t.stays.filter(y => y.id !== s.id) }); if (edit === s.id) load() }} />
            </li>
          )
        })}
      </ul>
    </>
  )
}

// ---------- 일정 항목 수정 ----------
// ItemEdit: 일정 항목 수정 화면. close는 닫기 콜백
function ItemEdit({ c, day, id, close }: { c: Ctx; day: number; id: string; close: () => void }) {
  // 해당 일차에서 id가 같은 항목을 찾음 (Stream.filter().findFirst())
  const item = c.trip.days[day]?.find(x => x.id === id)
  // 별칭 상태: 장소 항목일 때만 값 사용 (삼항 + ??로 null 대체)
  const [alias, setAlias] = useState(item?.kind === 'place' ? item.alias ?? '' : '')
  // 메모 상태: 장소면 memo, 메모 항목이면 text
  const [memo, setMemo] = useState(item ? (item.kind === 'place' ? item.memo ?? '' : item.text) : '')
  // 방문 시간/체류 시간: 동선 최적화에서 Hard Constraint(시간)와 체류 기본값으로 쓰인다.
  const [time, setTime] = useState(item?.kind === 'place' ? item.time ?? '' : '')
  const [stay, setStay] = useState(item?.kind === 'place' && item.stay != null ? String(item.stay) : '')
  // 이동할 일차 상태 (기본은 현재 일차)
  const [to, setTo] = useState(day)
  // 대상 일차에 같은 장소가 있을 때 저장을 막고 보여줄 안내
  const [dayError, setDayError] = useState('')
  // 항목이 없으면 안내 문구만 렌더링 (early return)
  if (!item) return <p className="empty">이 항목은 더 이상 없어요.</p>
  // 장소 항목이면 캐시 조회
  const e = item.kind === 'place' ? c.get(item.placeId) : undefined
  // 실제 장소 정보 추출
  const p = infoOf(e)
  // 한국어 이름 (한자·로마자 상호면 음역)
  const ko = useKoName(p?.name)

  // 저장 핸들러
  const save = (ev: FormEvent) => {
    // 기본 동작 방지
    ev.preventDefault()
    // 다른 일차로 옮기는데 같은 Place ID 가 이미 있으면 저장하지 않고 이유를 보여준다.
    if (item.kind === 'place' && to !== day && c.trip.days[to]?.some(x => x.kind === 'place' && x.placeId === item.placeId)) {
      setDayError(`${to + 1}일차에 같은 장소가 이미 있어요. 다른 일차를 선택해 주세요.`)
      return
    }
    // 상태 수정 콜백 (이 안에서 직접 수정해도 되는 mutable 초안)
    c.up(t => {
      // 해당 일차의 항목 리스트
      const list = t.days[day]
      // 항목 인덱스 검색 (findIndex)
      const i = list.findIndex(x => x.id === id)
      // 못 찾으면 종료
      if (i < 0) return
      // 수정 대상 항목
      const it = list[i]
      // 장소 항목이면 별칭·시간·메모 갱신
      if (it.kind === 'place') {
        if (alias.trim()) it.alias = alias.trim(); else delete it.alias
        // 방문 시간은 24시간 형식일 때만 저장한다. 비우면 고정이 해제된다.
        if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(time.trim())) it.time = time.trim()
        else delete it.time
        // 체류 시간은 1~1440분만 허용한다. 비우면 카테고리 기본값을 쓴다.
        const stayMin = Number(stay)
        if (stay.trim() && Number.isFinite(stayMin) && stayMin >= 1 && stayMin <= 1440) it.stay = Math.round(stayMin)
        else delete it.stay
        // 메모도 동일하게 처리
        if (memo.trim()) it.memo = memo.trim(); else delete it.memo
      // 메모 항목이면 text만 갱신
      } else it.text = memo.trim()
      // 일차가 바뀌었다면 원래 리스트에서 제거 후 새 일차 끝에 추가
      if (to !== day && t.days[to]) { list.splice(i, 1); t.days[to].push(it) }
    })
    // 저장 후 시트 닫기
    close()
  }
  // 렌더링 시작
  return (
    // 수정 폼
    <form className="form" onSubmit={save}>
      {/* 장소 항목일 때만 표시되는 섹션 */}
      {item.kind === 'place' && (
        <>
          {/* 장소 정보 영역 */}
          <div className="item-info">
            {/* 장소 이름 (한국어, 없으면 상태 문구) */}
            <b>{alias || ko || placeName(e, undefined, '저장된 장소')}</b>
            {/* 확인된 음식 종류 */}
            {p?.cuisineLabel && <small className="pcard-cuisine">{p.cuisineLabel}</small>}
            {/* 카테고리와 주소 */}
            {p && <small>{catOf(p.cat)?.label ?? '장소'} · {p.address}</small>}
            {/* 평점 */}
            {p && <small className="rating">{ratingLabel(p)}</small>}
            {/* 정보가 있으면 링크들 표시 */}
            {p && (
              // 링크 묶음
              <span className="pcard-links">
                {/* Google 지도 링크 */}
                <a className="link" href={placeUrl(p)} target="_blank" rel="noreferrer">Google 지도에서 보기</a>
                {/* 타베로그 링크 (! 는 null 아님을 단언, Java엔 없는 TS 문법) */}
                {tabelogLink(p, nativeOf(p.id)) && <a className="link" href={tabelogLink(p, nativeOf(p.id))!} target="_blank" rel="noreferrer">타베로그에서 확인</a>}
              </span>
            )}
            {/* 로딩 실패 시 에러와 재시도 버튼 */}
            {e === 'error' && (placeQuotaDead()
              ? <p className="hint">Google 상세 정보는 지금 표시할 수 없어요. 별칭과 메모는 그대로 저장할 수 있어요.</p>
              : <p className="error">장소 정보를 불러오지 못했어요. 메모와 시간은 그대로 있어요. <button type="button" className="link" onClick={() => retry(item.placeId)}>다시 시도</button></p>)}
          </div>
          {/* 별칭 입력 */}
          <Field label="가게 이름 (선택)"><input value={alias} onChange={ev => setAlias(ev.target.value)} maxLength={80} placeholder="장소 이름 자동 표시" /></Field>
          {/* 방문 시간·체류: 입력한 시간은 최적화에서 절대 순서를 바꾸지 않는 고정 일정이 된다. */}
          <div className="field-row">
            <Field label="방문 시간 (선택)"><input type="time" value={time} onChange={ev => setTime(ev.target.value)} /></Field>
            <Field label="체류 시간 (분)"><input type="number" min={1} max={1440} step={1} value={stay} onChange={ev => setStay(ev.target.value)} placeholder="카테고리 기본" /></Field>
          </div>
          <p className="hint">방문 시간을 입력하면 예약으로 보고 동선 최적화에서 순서를 고정해요.</p>
          {/* 일정에 있는 장소를 저장 목록에 저장 */}
          <button type="button" className={'btn act-heart' + (c.vault.some(v => v.placeId === item.placeId) ? ' on' : '')} disabled={c.vault.some(v => v.placeId === item.placeId) || !alias.trim()}
            onClick={() => { c.up((_, s) => saveToVault(s.vault, { placeId: item.placeId, alias: alias.trim() })); c.say('장소를 저장했어요') }}>
            <Icon d={I.heart} size={15} /><span>{c.vault.some(v => v.placeId === item.placeId) ? '저장됨' : '저장'}</span>
          </button>
        </>
      )}
      {/* 메모 입력 (메모 항목이면 필수) */}
      <Field label="메모"><textarea rows={4} value={memo} onChange={ev => setMemo(ev.target.value)} required={item.kind === 'memo'} /></Field>
      {/* 일차 변경 선택 */}
      <Field label="일차 (바꾸면 그날 맨 끝으로 이동)"><DaySelect trip={c.trip} value={to} onChange={d => { setTo(d); setDayError('') }} /></Field>
      {dayError && <p className="error" role="alert">{dayError}</p>}
      {/* 폼 버튼 영역 */}
      <div className="form-actions">
        {/* 삭제 버튼: 해당 항목 제거 후 시트 닫기 */}
        <Del onDelete={() => { c.up(t => { t.days[day] = t.days[day].filter(x => x.id !== id) }); close() }} />
        {/* 저장 버튼 */}
        <button className="btn primary">저장</button>
      </div>
    </form>
  )
}

// ---------- 준비물 ----------
// 기본 준비물 목록 상수 (static final List<String>)
const DEFAULT_CHECKS = ['여권', '항공권 (e-티켓)', '환전 · 해외결제 카드', '충전기 · 보조배터리', '상비약', 'eSIM / 로밍']
// Checklist: 준비물 체크리스트 컴포넌트
function Checklist({ c }: { c: Ctx }) {
  // 입력 텍스트 상태
  const [text, setText] = useState('')
  // 현재 준비물 목록 (별칭 변수)
  const list = c.trip.checklist
  // 추가 핸들러
  const add = (e: FormEvent) => {
    // 기본 동작 방지
    e.preventDefault()
    // 새 준비물 객체 생성 (미완료 상태)
    const v = { id: uid(), text: text.trim(), done: false }
    // 내용이 비어 있으면 중단
    if (!v.text) return
    // 목록에 추가하고 입력창 초기화
    c.up(t => { t.checklist.push(v) }); setText('')
  }
  // 렌더링 시작
  return (
    <>
      {/* 완료 개수 / 전체 개수 (filter = Stream.filter) */}
      <p className="hint">{list.filter(x => x.done).length} / {list.length} 완료</p>
      {/* 추가 폼 */}
      <form className="inline" onSubmit={add}>
        {/* 입력창 */}
        <input value={text} onChange={e => setText(e.target.value)} placeholder="준비물 추가" aria-label="준비물" />
        {/* 추가 버튼 */}
        <button className="btn primary">추가</button>
      </form>
      {/* 준비물 목록 */}
      <ul className="list">
        {/* 항목마다 행 생성 (map) */}
        {list.map(x => (
          // 행 요소
          <li key={x.id} className="place-row">
            {/* 완료되면 'done' 클래스 (취소선 등) */}
            <label className={'check' + (x.done ? ' done' : '')}>
              {/* 체크박스: 변경 시 해당 항목의 done 값을 토글 */}
              <input type="checkbox" checked={x.done} onChange={() => c.up(t => { const y = t.checklist.find(y => y.id === x.id); if (y) y.done = !y.done })} />
              {/* 준비물 텍스트 */}
              {x.text}
            </label>
            {/* 삭제 버튼: 목록에서 제거 (filter) */}
            <Del onDelete={() => c.up(t => { t.checklist = t.checklist.filter(y => y.id !== x.id) })} />
          </li>
        ))}
      </ul>
      {/* 목록이 비어 있을 때만 기본 준비물 버튼 표시 */}
      {!list.length && (
        // 클릭 시 기본 준비물을 객체로 변환(map)해 한꺼번에 추가 (push 스프레드)
        <button type="button" className="btn" onClick={() => { const items = DEFAULT_CHECKS.map(text => ({ id: uid(), text, done: false })); c.up(t => { t.checklist.push(...items) }) }}>
          기본 준비물 넣기
        </button>
      )}
      {/* 일본 여행 준비 가이드: 필수/선택 항목을 공식 출처와 함께 보여주고 없는 것만 더한다 */}
      <PrepGuide c={c} />
    </>
  )
}

// ---------- 일본 여행 준비 가이드 ----------
// PrepGuide: 접히는 참고 목록. 사용자가 쓴 항목·완료 상태는 읽기만 하고, 없는 항목만 추가한다.
function PrepGuide({ c }: { c: Ctx }) {
  // 이미 담은 항목을 빼고 체크리스트 끝에 붙인다 (덮어쓰기 없음)
  const add = (items: PrepItem[]) => {
    const missing = missingPrepItems(c.trip.checklist, items)
    if (!missing.length) return
    c.up(t => {
      for (const item of missing) t.checklist.push({ id: uid(), text: item.text, done: false })
    })
  }
  // 계절 옷차림은 문장 단위로 비교한다
  const addSeason = (season: PrepSeason) => {
    const missing = missingSeasonItems(c.trip.checklist, season)
    if (!missing.length) return
    c.up(t => {
      for (const text of missing) t.checklist.push({ id: uid(), text, done: false })
    })
  }
  const essential = PREP_GROUPS.flatMap(group => group.items).filter(item => item.essential)
  const progress = prepProgress(c.trip.checklist)
  return (
    <details className="prep-guide">
      <summary>
        일본 여행 준비 가이드
        <span className="hint">필수 {progress.done}/{progress.total}</span>
      </summary>
      <div className="prep-guide-body">
        <p className="hint">{PREP_INTRO} 입국·통신 정보 확인일 {PREP_CHECKED_AT}{freshnessSuffix({ kind: 'entrySafety', checkedAt: PREP_CHECKED_AT, sourceKind: 'official' })}.</p>
        <div className="prep-actions">
          <button type="button" className="btn primary" disabled={!progress.missing} onClick={() => add(essential)}>
            {progress.missing ? `필수 준비물 ${progress.missing}개 추가` : '필수 준비물을 모두 담았어요'}
          </button>
        </div>
        {PREP_GROUPS.map(group => (
          <section className="prep-group" key={group.id} aria-label={group.title}>
            <h4>{group.title}</h4>
            <ul>
              {group.items.map(item => {
                // 지금 체크리스트에 있는지 매번 계산한다(추가하면 즉시 '담김'으로 바뀐다)
                const has = hasPrepItem(c.trip.checklist, item)
                return (
                  <li className="prep-item" key={item.text}>
                    <div className="prep-item-top">
                      <span className={'prep-tag' + (item.essential ? ' must' : '')}>{item.essential ? '필수' : '선택'}</span>
                      <span className="prep-text">{item.text}</span>
                      {has
                        ? <span className="prep-added">담김</span>
                        : <button type="button" className="link prep-add" aria-label={`${item.text} 준비물에 추가`} onClick={() => add([item])}>추가</button>}
                    </div>
                    {item.detail && <p className="prep-detail">{item.detail}</p>}
                    {item.source && (
                      <a className="prep-src" href={item.source.url} target="_blank" rel="noreferrer">{item.source.label} <span aria-hidden="true">↗</span></a>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
        <section className="prep-group" aria-label="계절별 옷차림">
          <h4>계절별 옷차림</h4>
          <dl className="prep-seasons">
            {PREP_SEASONS.map(season => {
              const missing = missingSeasonItems(c.trip.checklist, season)
              return (
                <div className="prep-season" key={season.id}>
                  <dt>{season.label} <span className="hint">{season.months}</span></dt>
                  <dd>
                    {season.items.join(' · ')}
                    {missing.length
                      ? <button type="button" className="link prep-add" aria-label={`${season.label} 옷차림 ${missing.length}개 추가`} onClick={() => addSeason(season)}>{missing.length}개 추가</button>
                      : <span className="prep-added">담김</span>}
                    <span className="prep-detail">{season.note}</span>
                  </dd>
                </div>
              )
            })}
          </dl>
        </section>
        <p className="hint">계절·입국·세관·통신·교통 안내는 {PREP_CHECKED_AT}에 공식 페이지에서 확인했어요. 제도는 바뀔 수 있으니 출발 전에 링크에서 다시 확인하세요.</p>
      </div>
    </details>
  )
}

// ---------- 사올 것 (쇼핑) ----------
// money/yen: 여행 기록 화면과 같은 형식을 쓰도록 `lib/money.ts` 로 옮겼다.
// 기존에 이 브라우저에 저장된 환율 정보. 새 화면에서는 입력받지 않고 읽기만 한다.
const FX_KEY = 'pinlog.fx.jpy100krw'

// Shopping: 상품명·전체 가격·메모·사진·완료 여부만 관리하는 간단한 체크리스트
function Shopping({ c }: { c: Ctx }) {
  // 폼 상태: 새 상품 추가와 기존 상품 수정이 같은 폼을 쓴다.
  const [text, setText] = useState('')
  const [price, setPrice] = useState('')
  const [memo, setMemo] = useState('')
  const [done, setDone] = useState(false)
  const [image, setImage] = useState<string | undefined>(undefined)
  // 수정 중인 상품 id (null 이면 새 상품)
  const [editing, setEditing] = useState<string | null>(null)
  // 사진을 줄이는 동안 중복 입력을 막는다
  const [busy, setBusy] = useState(false)
  // 폼 오류 메시지
  const [err, setErr] = useState('')
  // 목록에서 상품명으로 찾기 위한 검색어
  const [q, setQ] = useState('')
  // 크게 볼 사진 (null 이면 닫힘)
  const [zoom, setZoom] = useState<string | null>(null)
  // 기존 환율 정보는 이 브라우저에서 읽기만 한다. 없으면 원화 보조 줄을 숨긴다.
  const [fx] = useState(() => {
    try { return typeof window === 'undefined' ? '' : localStorage.getItem(FX_KEY) ?? '' } catch { return '' }
  })
  // 현재 여행의 쇼핑 목록
  const list = c.trip.shopping
  // 가격은 선택값이다. 비어 있으면 합계에서 빠지고, 잘못된 값은 저장 전에 막는다.
  const priceNum = price.trim() === '' ? undefined : Number(price)
  const priceOk = priceNum === undefined || (Number.isFinite(priceNum) && priceNum >= 0 && priceNum <= 100_000_000)
  // 전체 상품 가격 합계: 가격이 없는 상품은 자연스럽게 0으로 제외된다.
  const total = list.reduce((sum, x) => sum + (x.price ?? 0), 0)
  // 100엔당 원 → 엔화 금액의 원화 환산. 기존 환율이 없으면 null (보조 줄 숨김).
  const fxRate = Number(fx)
  const krwOf = (jpy: number) => Number.isFinite(fxRate) && fxRate > 0 ? Math.round((jpy * fxRate) / 100) : null
  const totalKrw = krwOf(total)
  // 검색어가 있으면 상품명에 포함된 항목만 보여준다.
  const query = q.trim().toLowerCase()
  const visible = list.filter(x => !query || x.text.toLowerCase().includes(query))

  // 사진 선택: 고른 즉시 줄여서 미리보기에 넣는다.
  const pick = async (ev: ChangeEvent<HTMLInputElement>) => {
    const file = ev.target.files?.[0]
    // 같은 파일을 다시 골라도 change 가 나도록 입력값을 비운다.
    ev.target.value = ''
    if (!file) return
    setBusy(true); setErr('')
    try { setImage(await toThumbnail(file)) }
    catch (e) { setErr((e as Error).message) }
    finally { setBusy(false) }
  }
  // 폼 초기화: 새 상품 기본값으로 되돌린다.
  const reset = () => {
    setText(''); setPrice(''); setMemo(''); setDone(false); setImage(undefined); setEditing(null); setErr('')
  }
  // 수정 시작: 기존 값을 폼에 채운다.
  const beginEdit = (x: ShopItem) => {
    setEditing(x.id)
    setText(x.text); setPrice(x.price != null ? String(x.price) : ''); setMemo(x.memo ?? '')
    setDone(x.done); setImage(x.image); setErr('')
  }
  // 추가/수정 저장. 빈 선택 필드는 키 자체를 만들지 않아 DB·백업이 깔끔하다.
  const save = (ev: FormEvent) => {
    ev.preventDefault()
    const name = text.trim()
    if (!name) { setErr('상품명을 입력해 주세요.'); return }
    if (!priceOk) { setErr('가격은 0 이상 1억엔 이하 숫자로 입력해 주세요.'); return }
    const v: ShopItem = { id: editing ?? uid(), text: name, done }
    // 수정할 때 원본 링크·출처는 폼에 없는 메타데이터라 기존 값을 그대로 보존한다.
    const before = editing ? list.find(y => y.id === editing) : undefined
    if (before?.sourceUrl) v.sourceUrl = before.sourceUrl
    if (before?.sourceLabel) v.sourceLabel = before.sourceLabel
    if (image) v.image = image
    if (priceNum !== undefined) v.price = Math.round(priceNum)
    if (memo.trim()) v.memo = memo.trim()
    if (editing) c.up(t => { t.shopping = t.shopping.map(y => y.id === editing ? v : y) })
    else c.up(t => { t.shopping.push(v) })
    c.say(editing ? `‘${name}’ 수정했어요` : `‘${name}’ 사올 것에 추가했어요`)
    reset()
  }
  // 구매 완료 체크: 목록에서 바로 토글한다.
  const toggle = (id: string) => c.up(t => {
    const y = t.shopping.find(y => y.id === id)
    if (y) y.done = !y.done
  })
  // 삭제: 수정 중인 상품을 지우면 폼도 함께 초기화해 유령 수정 상태를 남기지 않는다.
  const remove = (id: string) => {
    c.up(t => { t.shopping = t.shopping.filter(y => y.id !== id) })
    if (editing === id) reset()
  }
  // 상품 한 줄: 완료 체크·이름·전체 가격·메모·사진·수정/삭제
  const row = (x: ShopItem) => (
    <li key={x.id} className={'shop-row' + (x.done ? ' is-done' : '') + (x.image ? ' has-image' : '')}>
      {/* 구매 완료 체크는 항상 왼쪽에 둔다. */}
      <label className="shop-check">
        <input type="checkbox" checked={x.done} aria-label={`${x.text} 구매 완료`} onChange={() => toggle(x.id)} />
      </label>
      {/* 사진이 등록된 상품만 작은 썸네일을 보여준다. */}
      {x.image && (
        <button type="button" className="shop-thumb" onClick={() => setZoom(x.image!)} aria-label={`${x.text} 사진 크게 보기`}>
          <img src={x.image} alt="" />
        </button>
      )}
      <div className="shop-body">
        <div className="shop-line">
          <b className="shop-name">{x.text}</b>
          {/* 가격이 없으면 빈 가격 영역을 만들지 않는다. */}
          {x.price != null && <span className="shop-price">{yen(x.price)}</span>}
        </div>
        {/* 메모가 있을 때만 이름 아래에 표시한다. */}
        {x.memo && <p className="shop-memo">{x.memo}</p>}
        <div className="shop-actions">
          <button type="button" className="btn" onClick={() => beginEdit(x)}>수정</button>
          <Del onDelete={() => remove(x.id)} />
        </div>
      </div>
    </li>
  )
  return (
    <>
      {/* 상단 요약: 전체 상품 가격 합계와, 기존 환율이 있을 때만 원화 보조 정보. */}
      <section className="shop-summary" aria-label="전체 상품 가격 합계">
        <div className="shop-total">
          <small>전체 상품 가격</small>
          <b>{yen(total)}</b>
          {totalKrw != null && <span>약 {money(totalKrw, 'KRW')}</span>}
        </div>
      </section>

      {/* 상품 추가/수정 폼: 상품명·전체 가격·메모·완료·사진만 남긴다. */}
      <form className="form shop-form" onSubmit={save}>
        <p className="hint">{editing ? '수정 중 · 저장하면 목록에 반영돼요.' : '상품명만 입력해도 추가할 수 있어요.'}</p>
        <Field label="상품명"><input value={text} onChange={e => setText(e.target.value)} maxLength={200} placeholder="예: 도톤보리 기념품, 약국 립밤" required /></Field>
        <Field label="가격 (JPY, 선택)">
          <input type="number" min="0" max="100000000" step="1" inputMode="numeric" value={price} onChange={e => setPrice(e.target.value)} placeholder="예: 11000" />
          <small className="hint">수량을 곱하지 않은 상품 전체 금액이에요.</small>
        </Field>
        <Field label="메모"><textarea rows={2} value={memo} onChange={e => setMemo(e.target.value)} maxLength={1000} placeholder="색상·사이즈·품번·구매 요청 사항" /></Field>
        <label className="check"><input type="checkbox" checked={done} onChange={() => setDone(!done)} /> 구매 완료</label>
        <Field label="사진 (선택)">
          <div className="shop-photo">
            {/* accept=image/* 로 사진만 고르게 하고, 고르면 바로 압축한다. */}
            <input type="file" accept="image/*" onChange={ev => void pick(ev)} aria-label="사진 선택" disabled={busy} />
            {image && <img className="shop-preview" src={image} alt="선택한 사진 미리보기" />}
            {image && <button type="button" className="btn" onClick={() => setImage(undefined)}>사진 빼기</button>}
          </div>
        </Field>
        {editing && (() => {
          const source = list.find(y => y.id === editing)
          return source?.sourceUrl ? <p className="hint">원본: <a href={source.sourceUrl} target="_blank" rel="noreferrer">{source.sourceLabel ?? source.sourceUrl} ↗</a></p> : null
        })()}
        {busy && <p className="hint" role="status">사진 줄이는 중…</p>}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="form-actions">
          <button className="btn primary" disabled={busy}>{busy ? '사진 처리 중…' : editing ? '수정 저장' : '추가'}</button>
          {editing && <button type="button" className="btn" onClick={reset}>취소</button>}
        </div>
      </form>

      {/* 항목이 많을 때만 찾기 입력을 보여준다. */}
      {(list.length > 3 || q) && (
        <SearchInput label="사올 것 찾기" value={q} onChange={e => setQ(e.target.value)} onClear={() => setQ('')} placeholder="상품명으로 찾기" wrapperClassName="shop-search" />
      )}

      {/* 단순 목록: 완료 여부와 관계없이 입력 순서대로 보여준다. */}
      {visible.length > 0 && <ul className="shop-items" aria-label="사올 것 목록">{visible.map(row)}</ul>}
      {!list.length && <EmptyState className="shop-empty" title="사올 것이 없어요" description="상품명과 가격을 적어 두면 여행 중 빠르게 확인하고 체크할 수 있어요." />}
      {list.length > 0 && !visible.length && <EmptyState className="shop-empty" title="찾는 상품이 없어요" description={`‘${q}’와 맞는 상품이 없어요.`} />}

      {/* 사진 크게 보기 */}
      {zoom && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="사진 크게 보기" onClick={() => setZoom(null)}>
          <img src={zoom} alt="" />
          <button type="button" className="icon lightbox-close" aria-label="닫기" onClick={() => setZoom(null)}><Icon d={I.close} /></button>
        </div>
      )}
    </>
  )
}

// ---------- 가계부 ----------
// 통화 코드 상수 목록
const CURRENCIES = ['KRW', 'JPY', 'USD', 'EUR', 'CNY', 'THB', 'VND']
// Budget: 가계부 컴포넌트
function Budget({ c }: { c: Ctx }) {
  // 날짜 상태
  const [date, setDate] = useState(c.trip.start)
  // 내용 상태
  const [title, setTitle] = useState('')
  // 금액 상태 (입력값이라 문자열)
  const [amount, setAmount] = useState('')
  // 통화 상태
  const [currency, setCurrency] = useState('KRW')
  // 통화별 합계를 담는 Map (HashMap<String,Number>)
  const totals = new Map<string, number>()
  // 지출을 순회하며 통화별 합계 누적 (forEach, getOrDefault와 유사한 ??)
  c.trip.expenses.forEach(e => totals.set(e.currency, (totals.get(e.currency) ?? 0) + e.amount))
  // 지출 추가 핸들러
  const add = (e: FormEvent) => {
    // 기본 동작 방지
    e.preventDefault()
    // 문자열을 숫자로 변환
    const n = Number(amount)
    // 내용이 비었거나 숫자가 아니거나 0 이하면 중단 (유효성 검사)
    if (!title.trim() || !Number.isFinite(n) || n <= 0) return
    // 새 지출 객체 생성
    const v = { id: uid(), date, title: title.trim(), amount: n, currency }
    // 목록에 추가하고 입력 초기화
    c.up(t => { t.expenses.push(v) }); setTitle(''); setAmount('')
  }
  // 렌더링 시작
  return (
    <>
      {/* 통화별 합계 영역 */}
      <div className="totals" aria-label="통화별 합계">
        {/* 합계가 있으면 통화별 표시, 없으면 안내 문구 (Map을 배열로 펼쳐 map) */}
        {totals.size ? [...totals].map(([cur, sum]) => <div key={cur}><small>{cur} 합계</small><b>{money(sum, cur)}</b></div>) : <p className="empty">지출을 입력하면 통화별 합계가 보여요.</p>}
      </div>
      {/* 지출 입력 폼 */}
      <form className="form" onSubmit={add}>
        {/* 2열 그리드 (날짜, 내용) */}
        <div className="grid2">
          {/* 날짜 입력 */}
          <Field label="날짜"><input type="date" value={date} onChange={e => setDate(e.target.value)} required /></Field>
          {/* 내용 입력 */}
          <Field label="내용"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="라멘" required /></Field>
        </div>
        {/* 2열 그리드 (금액, 통화) */}
        <div className="grid2">
          {/* 금액 입력 (number 타입) */}
          <Field label="금액"><input type="number" min="0" step="any" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} required /></Field>
          {/* 통화 선택 드롭다운 */}
          <Field label="통화"><select value={currency} onChange={e => setCurrency(e.target.value)}>{CURRENCIES.map(k => <option key={k}>{k}</option>)}</select></Field>
        </div>
        {/* 제출 버튼 */}
        <div className="form-actions"><button className="btn primary">지출 추가</button></div>
      </form>
      {/* 지출 목록 */}
      <ul className="list">
        {/* 날짜순 정렬 후 행 생성 (복사본 정렬 = Comparator + stream.sorted) */}
        {[...c.trip.expenses].sort((a, b) => a.date.localeCompare(b.date)).map(e => (
          // 행 요소
          <li key={e.id} className="place-row">
            {/* 내용과 날짜 */}
            <div><b>{e.title}</b><small>{fmtDay(e.date)}</small></div>
            {/* 금액 표시 */}
            <span className="amount">{money(e.amount, e.currency)}</span>
            {/* 삭제 버튼: 목록에서 제거 */}
            <Del onDelete={() => c.up(t => { t.expenses = t.expenses.filter(y => y.id !== e.id) })} />
          </li>
        ))}
      </ul>
    </>
  )
}

// ---------- 이미지 저장 ----------
// ExportPanel: 일정을 이미지로 저장하는 패널
function ExportPanel({ c }: { c: Ctx }) {
  // 생성된 이미지 URL 상태
  const [url, setUrl] = useState('')
  // 에러 메시지 상태
  const [err, setErr] = useState('')
  // 내보내기에는 사용자 입력 데이터만 담음. Google 장소 이름은 출력하지 않고 별칭으로 대체.
  // 라벨 함수: 별칭이 있으면 별칭, 없으면 안내 문구 (_placeId는 안 쓰는 인자 관례)
  const label = (_placeId: string, alias?: string) =>
    alias ?? 'Google 장소 (별칭을 입력하면 표시돼요)'
  // 저장 함수: d가 null이면 전체, 숫자면 해당 일차
  const save = (d: number | null) => {
    // try-catch: 이미지 생성 실패에 대비
    try {
      // 일정을 PNG(data URL)로 렌더링
      const u = renderTripImage(c.trip, d, label)
      // URL 상태 갱신 및 에러 초기화
      setUrl(u); setErr('')
      // 다운로드용 <a> 요소를 코드로 생성
      const a = document.createElement('a')
      // href에 이미지 URL 지정
      a.href = u
      // 다운로드 파일명 지정 (템플릿 리터럴)
      a.download = `${c.trip.name}-${d == null ? '전체' : `${d + 1}일차`}.png`
      // 클릭을 프로그램으로 실행해 다운로드 시작
      a.click()
      // 완료 메시지 표시
      c.say('이미지를 저장했어요')
    // 실패 시 에러 문구 설정 (catch의 e는 생략 가능)
    } catch { setErr('이미지를 만들지 못했어요. 다시 시도해주세요.') }
  }
  // 렌더링 시작
  return (
    <>
      {/* 안내 문구 (SRC가 'Google'일 때만 추가 설명) */}
      <p className="hint">날짜, 장소 순서, 방문 시간, 메모가 담긴 PNG로 저장돼요. {SRC === 'Google' && 'Google 장소 이름은 내보내지 않으니, 이미지에 표시할 이름은 일정 수정에서 별칭으로 적어주세요.'}</p>
      {/* 버튼 묶음 */}
      <div className="chips">
        {/* 전체 일정 저장 버튼 */}
        <button type="button" className="btn primary" onClick={() => save(null)}>전체 일정 저장</button>
        {/* 일차별 저장 버튼 (map) */}
        {c.trip.days.map((_, i) => <button key={i} type="button" className="btn" onClick={() => save(i)}>{i + 1}일차 저장</button>)}
      </div>
      {/* 에러가 있을 때만 출력 */}
      {err && <p className="error" role="alert">{err}</p>}
      {/* 이미지가 있으면 미리보기 표시 */}
      {url && <img className="preview" src={url} alt="저장한 일정 이미지 미리보기" />}
    </>
  )
}
