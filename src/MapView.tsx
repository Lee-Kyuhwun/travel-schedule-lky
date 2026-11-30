/**
 * @file MapView.tsx — 지도 컴포넌트가 공유하는 props 타입과 마커 HTML
 *
 * 역할: `MapProps`(핀·결과·선택·카메라 요청)와 핀 HTML 문자열을 정의해 GoogleMap 과 다른 화면이 함께 쓴다.
 * 의존성: `logic.ts`(Cat/LatLng/View), `Cover.tsx`(CAT_ICON).
 * 데이터 흐름: 화면 → MapProps 구성 → GoogleMap. 클릭 콜백은 반대로 올라온다(단방향 데이터 + 이벤트).
 * Java 대응: DTO(요청/응답 모델) + 뷰 프래그먼트. 타입만 있는 파일이라 런타임 코드는 상수 몇 개뿐이다.
 * 학습 문법: 교차 타입(`&`), 옵셔널 프로퍼티, 함수 타입 프로퍼티(콜백), 템플릿 리터럴.
 */

// GoogleMap 이 공유해서 쓰는 지도 props / 핀 마크업.
// 타입만 import (Java의 import 와 비슷하지만 컴파일 후 사라짐)
import { type Cat, type Cuisine, type LatLng, type View } from './logic'
import type { VectorPoi } from './poi'
// 카테고리별 아이콘 SVG 경로 맵 (Map<String,String> 상수)
import { I, iconOf } from './Cover'

/** 일정 장소: 번호가 있고 일차별 색상으로 표시. */
// Pin = LatLng 필드 + 추가 필드 (& 는 상속/합성, DTO 정의와 유사)
export type Pin = LatLng & { id: string; n: number; day: number; color: string; name: string }
/** 탐색 결과: 카테고리 아이콘으로 표시. */
// 검색 결과 핀 DTO. cat? 는 있을 수도 없을 수도 있는 필드(nullable)
export type RPin = LatLng & { id: string; cat?: Cat; cuisine?: Cuisine; name: string }
/** 숙소: 일차 탭과 무관하게 지도에 남는 침대 아이콘 핀. */
export type StayPin = LatLng & { id: string; name: string }
/** 지도 기본 POI 레이어: 일정 핀과 구분되는 카탈로그 장소. `key` 는 discovery_places.place_key. */
export type PoiPin = LatLng & { key: string; name: string; cat?: Cat; cuisine?: Cuisine }

// GoogleMap 컴포넌트가 받는 props (생성자 인자 DTO / interface)
export type MapProps = {
  // 일정 핀 목록
  pins: Pin[]
  // 검색 결과 핀 목록
  results: RPin[]
  /** 저장한 숙소. 일차 탭·검색 필터와 무관하게 항상 그린다. */
  stays?: StayPin[]
  /** 숙소 수정 시트가 열린 숙소 id. 해당 핀을 강조한다. */
  selectedStayId?: string | null
  /** 숙소 핀 클릭 콜백. */
  onStay?: (id: string) => void
  /** 지도에 얹는 클릭 가능한 기본 POI. 일정·검색·숙소 마커와 별도 레이어다. */
  pois?: PoiPin[]
  /** 선택된 POI key. 같은 장소를 강조한다. */
  selectedPoiKey?: string | null
  /** POI 클릭 콜백. 상세 카드는 부모가 연다. */
  onPoi?: (key: string) => void
  /**
   * 지도에 이미 그려진 벡터 POI(OpenFreeMap/OpenMapTiles)를 클릭했을 때.
   * OSM type+id 를 복원했고, 이름·좌표가 확인된 경우에만 호출된다.
   */
  onVectorPoi?: (poi: VectorPoi) => void
  // 선택된 일정 핀 id (없으면 null)
  selectedId: string | null
  // 선택된 검색 결과 id (없으면 null)
  selectedResultId: string | null
  /** 이 값이 바뀔 때마다(여행/일차 탭) 일정 핀에 맞춰 지도를 다시 맞춘다. */
  // 값이 바뀌면 지도를 핀에 맞춰 다시 맞춤
  fitKey: string
  /** 카메라를 이 좌표들로 이동(텍스트 검색 결과, 내 위치). 주변 검색은 이 값을 설정하지 않는다. */
  // 카메라 이동 요청. key 가 바뀌면 같은 좌표여도 다시 이동
  focus: { points: LatLng[]; key: number } | null
  // 내 현재 위치 (없으면 null)
  me: LatLng | null
  /** 결과 마커를 확대 수준에 따라 묶어서 표시한다 (보관함 지도). */
  cluster?: boolean
  // 핀 클릭 콜백 (Consumer<String>)
  onPin: (id: string) => void
  // 검색 결과 클릭 콜백
  onResult: (id: string) => void
  /** 지도 이동이 멈추면 보이는 영역과 함께 호출된다. */
  // 지도 이동이 멈추면 보이는 영역을 전달하는 콜백
  onView: (v: View) => void
}

// 일정 핀의 HTML 문자열 생성 (번호 표시, 선택 시 sel 클래스, 색은 CSS 변수로)
export const pinHtml = (p: Pin, sel: boolean) => `<span class="pin${sel ? ' sel' : ''}" style="--c:${p.color}">${p.n}</span>`
// 검색 결과 핀의 HTML 문자열 생성 (카테고리 SVG 아이콘 포함)
export const rpinHtml = (r: RPin, sel: boolean) =>
  `<span class="rpin${sel ? ' sel' : ''}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${iconOf(r)}"/></svg></span>`
// 저장한 숙소 핀: 일반 일정 번호/검색 카테고리와 구분되는 침대 아이콘
export const stayHtml = (sel: boolean) =>
  `<span class="lpin${sel ? ' sel' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${I.bed}"/></svg></span>`
// 내 위치를 나타내는 점 HTML 상수
export const ME_HTML = '<span class="me-dot"></span>'
// 클러스터 마커: 묶인 장소 수를 보여준다 (누르면 확대)
export const clusterHtml = (n: number) => `<span class="clust">${n}</span>`
