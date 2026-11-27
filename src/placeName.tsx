/**
 * @file placeName.tsx — 장소명을 한국어로 보여주는 훅/컴포넌트
 *
 * 역할: Google 한국어 응답이 한자·로마자면 서버 번역으로 음역하고, 실패하면 원문을 그대로 쓴다.
 * 의존성: `translate.ts` 의 `translateKo`(캐시·대기열 재사용).
 * 데이터 흐름: PlaceInfo.name → needsKorean() → koName() → 캐시 → useKoName() 이 반환 → 카드/목록 렌더.
 * Java 대응: 문자열 변환 유틸 + 메모이제이션. 번역 결과를 DB/localStorage 에 저장하지 않는 점이 다르다(Google 약관).
 * 학습 문법: 정규식 유니코드 속성(`\p{Script=Latin}`), .tsx(JSX) 파일, Compound Hook 패턴, useEffect 정리 함수.
 */

// 장소 이름의 한국어 표시.
// Google Places 를 language: 'ko' 로 부르면 한국어 공식 명칭이 있으면 그게 오지만,
// 일본·중국 등지는 상호(한자·가나)나 로마자가 그대로 오기도 한다.
// 그럴 때만 서버 번역 라우트(/api/v1/translate)로 한국어 음역을 만들고, 실패하면 원래 이름을 쓴다.
// 번역 결과는 모듈 메모리에만 캐시한다 (Google 장소 텍스트를 localStorage 에 저장하지 않는 원칙 유지).
import { useEffect, useState } from 'react'
// 이미 있는 번역 대기열·캐시를 재사용한다 (같은 문장은 한 번만 요청)
import { translateKo } from './translate'

// 이미 한국어면 번역하지 않는다
const hasKo = (s: string) => /[가-힣]/.test(s)
// 가나·한자(중국어/일본어)가 들어 있는지 — 한국어 한글과 구분한다
const hasCjk = (s: string) => /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(s)
// 로마자만 있는 이름(음역 대상)
const isLatin = (s: string) => /^[\p{Script=Latin}\p{N}\p{P}\s]+$/u.test(s)

/** 이 이름을 번역할 가치가 있는지. 한국어면 그대로 쓰고, 그 외 문자는 한국어 표기를 만들어 준다. */
export function needsKorean(raw: string) {
  if (!raw.trim() || hasKo(raw)) return false
  return hasCjk(raw) || isLatin(raw)
}

// 화면 카드가 수십 개 떠도 요청이 몰리지 않도록 동시 요청 수를 제한한다
const MAX = 2
const queue: (() => void)[] = []
let active = 0
// 이름 → 한국어 (실패는 빈 문자열로 기억해 재요청을 막는다)
const cache = new Map<string, string>()

function pump() {
  while (active < MAX && queue.length) {
    const job = queue.shift()!
    active++
    job()
  }
}

function koName(raw: string): Promise<string> {
  const hit = cache.get(raw)
  if (hit !== undefined) return Promise.resolve(hit)
  return new Promise<string>(resolve => {
    queue.push(() => {
      translateKo(raw)
        .then(t => {
          // 번역 결과에 한글이 없으면 실패로 본다 (원문 반환·오역 방지)
          const out = hasKo(t) ? t : ''
          cache.set(raw, out)
          resolve(out)
        })
        .catch(() => { cache.set(raw, ''); resolve('') })
        .finally(() => { active--; pump() })
    })
    pump()
  })
}

/** 캐시에 이미 있는 한국어 이름 (없으면 undefined). */
export function koNameOf(raw?: string): string | undefined {
  return raw ? cache.get(raw) : undefined
}

/**
 * 화면에 보여줄 한국어 이름.
 * 처음에는 원래 이름을 그대로 보여주고(레이아웃이 비지 않게), 번역이 오면 바꾼다.
 * 번역이 실패하면 원래 이름이 그대로 남는다.
 */
export function useKoName(raw?: string): string {
  const [ko, setKo] = useState(() => raw ?? '')
  useEffect(() => {
    setKo(raw ?? '')
    if (!raw || !needsKorean(raw)) return
    const hit = cache.get(raw)
    if (hit !== undefined) { if (hit) setKo(hit); return }
    // 화면이 바뀌면 늦게 온 응답은 버린다
    let alive = true
    void koName(raw).then(t => { if (alive && t) setKo(t) })
    return () => { alive = false }
  }, [raw])
  return ko
}

/** 이름을 한국어로 그려주는 컴포넌트. 별칭이 있으면 별칭을 우선한다. */
export function PlaceName({ name, alias }: { name?: string; alias?: string }) {
  const ko = useKoName(name)
  return <>{alias ?? ko}</>
}
