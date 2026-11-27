/**
 * @file photos.ts — Google 사진이 없을 때 쓰는 Wikimedia Commons 사진 조회 훅
 *
 * 역할: 장소 좌표 주변의 Commons 사진 중 이름이 맞는 것을 한 번만 받아 캐시한다.
 *      Google Maps Demo Key 는 사용자 사진을 주지 않으므로(표준 키 필요) 대체 소스로 쓴다.
 * 의존성: `/api/v1/place-image` 라우트(서버에서 Commons API 호출), `logic.ts`(PlaceInfo).
 * 데이터 흐름: PlaceDetail → useCommonsPhotos → fetch → { photos } → 갤러리 렌더.
 * Java 대응: 캐시(Map) + 비동기 조회(CompletableFuture). React 훅이라 컴포넌트 생명주기에 묶인다.
 * 학습 문법: Custom Hook, useState 초기화 함수(지연 초기화), useEffect 정리(cleanup), 구조 분해, 옵셔널 체이닝.
 */

// React 훅: 상태(useState)와 효과(useEffect)
import { useEffect, useState } from 'react'
// 타입만 가져온다 (컴파일 후 사라짐)
import type { PlaceInfo } from './logic'

/** Commons 사진 1장. page 는 파일 설명 페이지(출처·라이선스 확인용). */
export type CommonsPhoto = {
  url: string
  page: string
  credit?: string
  license?: string
}

// cache: 장소 ID → 사진 목록. 같은 장소를 다시 열어도 네트워크를 다시 타지 않는다.
// (모듈 스코프 = 앱 전체에서 하나. Java 의 static Map 과 같다)
const cache = new Map<string, CommonsPhoto[]>()

/** 도시 카드·히어로 사진. page 는 출처 파일 페이지. */
export type CityPhoto = { url: string; page: string; credit?: string; license?: string }

// 도시 이름 → 사진(또는 null). 한 번 실패한 도시도 기억해 반복 요청을 막는다.
const cityCache = new Map<string, CityPhoto | null>()
// 진행 중인 요청 공유: 같은 도시 카드가 여러 섹션에 있어도 fetch 는 한 번만.
const cityInflight = new Map<string, Promise<CityPhoto | null>>()

// 동시에 2개만 요청한다: 카드가 한 화면에 16개 떠도 Wikipedia/Commons 가 429 를 주지 않게.
// (translate.ts 의 요청 큐와 같은 방식)
let active = 0
const waiting: (() => void)[] = []
function acquire(): Promise<void> {
  if (active < 2) {
    active++
    return Promise.resolve()
  }
  return new Promise(resolve => waiting.push(() => { active++; resolve() }))
}
function release() {
  active--
  const next = waiting.shift()
  if (next) next()
}

// 도시 사진을 가져오는 실제 요청 (캐시·중복 요청 공유·동시성 제한)
function loadCityPhoto(name: string, lat: number, lng: number): Promise<CityPhoto | null> {
  const hit = cityCache.get(name)
  if (hit !== undefined) return Promise.resolve(hit)
  const running = cityInflight.get(name)
  if (running) return running
  const q = new URLSearchParams({ name, lat: String(lat), lng: String(lng) })
  const p = (async (): Promise<CityPhoto | null> => {
    await acquire()
    try {
      const res = await fetch(`/api/v1/city-image?${q}`)
      const d = res.ok ? ((await res.json()) as { photo?: CityPhoto | null }) : { photo: null }
      const photo = d.photo ?? null
      cityCache.set(name, photo)
      return photo
    } catch {
      cityCache.set(name, null)
      return null
    } finally {
      release()
    }
  })()
  cityInflight.set(name, p)
  void p.finally(() => cityInflight.delete(name))
  return p
}

/** 도시 사진을 돌려준다. null 이면 아직 로딩 중이거나 사진이 없다(호출부는 SVG 폴백). */
export function useCityPhoto(name: string, lat: number, lng: number): CityPhoto | null {
  const [state, setState] = useState<{ name: string; photo: CityPhoto | null }>(() => ({
    name,
    photo: cityCache.get(name) ?? null,
  }))
  useEffect(() => {
    let dead = false
    void loadCityPhoto(name, lat, lng).then(photo => {
      if (!dead) setState({ name, photo })
    })
    return () => {
      dead = true
    }
  }, [name, lat, lng])
  // 도시가 바뀐 직후에는 캐시 값을 바로 읽어 이전 도시 사진이 남지 않게 한다
  return state.name === name ? state.photo : (cityCache.get(name) ?? null)
}

/**
 * 장소 주변의 Commons 사진을 돌려준다.
 * @param p 장소(좌표·이름)
 * @param native 현지 원문 이름(있으면 제목 매칭 정확도가 올라간다)
 * @param enabled false 면 요청하지 않는다(Google 사진이 이미 있을 때)
 * @returns null = 아직 조회 중, [] = 없음, 배열 = 사진
 */
export function useCommonsPhotos(p: PlaceInfo, native: string | undefined, enabled: boolean): CommonsPhoto[] | null {
  // state 에 장소 ID를 함께 저장해, 장소가 바뀌었을 때 이전 사진이 잠깐 보이는 것을 막는다.
  const [state, setState] = useState<{ id: string; list: CommonsPhoto[] | null }>(() => ({
    id: p.id,
    list: cache.get(p.id) ?? null,
  }))

  useEffect(() => {
    if (!enabled) return
    // 캐시에 있으면 즉시 사용 (네트워크 요청 없음)
    const hit = cache.get(p.id)
    if (hit) {
      setState({ id: p.id, list: hit })
      return
    }
    // dead: 이 effect 가 정리된 뒤 늦게 도착한 응답을 무시하는 플래그 (cleanup)
    let dead = false
    const q = new URLSearchParams({ lat: String(p.lat), lng: String(p.lng), name: p.name })
    if (native) q.set('native', native)
    fetch(`/api/v1/place-image?${q}`)
      .then(r => (r.ok ? r.json() : { photos: [] }))
      .then((d: { photos?: CommonsPhoto[] }) => {
        const list = Array.isArray(d.photos) ? d.photos : []
        cache.set(p.id, list)
        if (!dead) setState({ id: p.id, list })
      })
      .catch(() => {
        // 실패해도 화면은 기본 일러스트로 계속 동작한다
        if (!dead) setState({ id: p.id, list: [] })
      })
    return () => {
      dead = true
    }
    // 의존성: 장소가 바뀌거나, 이름·좌표가 바뀌거나, 사용 가능 상태가 바뀔 때 다시 조회
  }, [p.id, p.lat, p.lng, p.name, native, enabled])

  // 장소가 바뀐 직후에는 캐시 값을 바로 읽어 이전 장소 사진이 남지 않게 한다
  return state.id === p.id ? state.list : (cache.get(p.id) ?? null)
}
