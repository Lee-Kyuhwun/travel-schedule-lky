/**
 * scripts/curateVerify.mjs — 큐레이션 근거의 본문 확인 로직
 * HTTP 200만으로는 근거를 인정하지 않고, 페이지 텍스트에 장소명과 주장 근거가 있는지 확인한다.
 * CLI(scripts/curate-discovery.mjs)와 단위 테스트가 같은 규칙을 쓰도록 순수 함수로 분리했다.
 */

/** HTML 태그·스크립트를 대략 제거해 텍스트만 남긴다. 문자열 유무 확인에는 충분하다. */
export function pageText(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
}

/**
 * 본문에 장소명(placeName)과 카테고리 근거(mustContain)가 실제로 있는지 확인한다.
 * 하나라도 없으면 실패다. HTTP 상태는 이 함수 밖에서 이미 확인했다고 가정한다.
 */
export function matchesEvidenceContent(text, check) {
  const required = [check.placeName, ...(check.tokens ?? [])].filter(token => typeof token === 'string' && token.trim().length > 0)
  if (!required.length) return { ok: false, missing: ['(확인할 문자열 없음)'] }
  const missing = required.filter(token => !text.includes(token))
  return missing.length ? { ok: false, missing } : { ok: true }
}
