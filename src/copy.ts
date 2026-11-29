/**
 * @file copy.ts — 클립보드 복사와 장소 이름 복사 목록
 *
 * 역할: 상세 카드의 이름·현지 원문을 필요한 값만 복사하고, Clipboard API 가 막힌 브라우저에서는
 *       임시 textarea + execCommand 로 한 번 더 시도한다.
 * 의존성: 브라우저 DOM (테스트에서는 `placeNameCopies` 만 쓴다).
 * 데이터 흐름: 이름 문자열 → placeNameCopies() → 버튼별 값 → copyText() → 클립보드.
 * Java 대응: 문자열 유틸 + ClipboardService. React 상태는 호출한 컴포넌트가 갖는다.
 * 학습 문법: 옵셔널 체이닝, Promise<boolean>, DOM API, 구조 분해.
 */

/** 상세 이름 복사 버튼 하나에 필요한 값. primary=화면 제목, native=현지 원문. */
export type NameCopy = {
  key: 'primary' | 'native'
  value: string
}

/** 이름과 현지 원문을 각각 복사할 수 있게 만든다. 비었거나 같은 이름이면 중복 버튼을 만들지 않는다. */
export function placeNameCopies(primary?: string, native?: string): NameCopy[] {
  const p = primary?.trim() ?? ''
  const n = native?.trim() ?? ''
  const copies: NameCopy[] = []
  if (p) copies.push({ key: 'primary', value: p })
  if (n && n !== p) copies.push({ key: 'native', value: n })
  return copies
}

/**
 * 텍스트를 클립보드에 복사한다. 최신 Clipboard API 를 먼저 쓰고,
 * 권한 거부·비보안 컨텍스트·미지원 브라우저면 예전 방식으로 폴백한다.
 */
export async function copyText(text: string): Promise<boolean> {
  const value = text.trim()
  if (!value) return false

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value)
      return true
    }
  } catch {
    // Clipboard API 가 막혀도 아래 폴백을 시도한다.
  }

  // 폴백: 화면 밖 textarea 를 선택해 복사한다. 선택 영역·포커스는 원래대로 돌려놓는다.
  const active = document.activeElement instanceof HTMLElement ? document.activeElement : null
  const area = document.createElement('textarea')
  area.value = value
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '-9999px'
  area.style.opacity = '0'
  try {
    document.body.appendChild(area)
    area.select()
    area.setSelectionRange(0, value.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
    active?.focus()
  }
}
