/**
 * @file requestCache.ts — 동일 요청 병합 + 짧은 TTL 메모리 캐시
 *
 * 역할: 같은 키의 요청이 동시에 오면 하나의 Promise를 공유하고, TTL 안의 재요청은 결과를 재사용한다.
 *       Google API 호출을 줄이는 핵심이지만, 장소 데이터는 런타임 메모리에만 둔다(영구 저장 금지).
 * 의존성: 없음(제네릭 유틸).
 * 데이터 흐름: places.ts searchText/searchNearby → sharedRequest() → 실제 SDK 호출 1회.
 * Java 대응: ConcurrentHashMap<key, CompletableFuture> + computeIfAbsent.
 * 학습 문법: 제네릭, Map, Promise, reject 시 캐시 제거, 옵션 콜백.
 */

export type CacheEntry<T> = {
  // 캐시에 들어간 시각 (TTL 계산)
  at: number
  // 진행 중이거나 완료된 요청. 완료 결과도 Promise로 보관한다.
  value: Promise<T>
}

/**
 * 동일 키 요청을 병합한다.
 * - TTL 안의 캐시가 있으면 그 Promise를 그대로 돌려주고 onHit을 호출한다.
 * - 없으면 run()을 실행해 캐시에 넣는다. 실패하면 캐시에서 제거해 다음 요청이 재시도할 수 있게 한다.
 */
export function sharedRequest<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  ttlMs: number,
  run: () => Promise<T>,
  onHit?: () => void,
  now: number = Date.now(),
): Promise<T> {
  const hit = cache.get(key)
  if (hit && now - hit.at < ttlMs) {
    onHit?.()
    return hit.value
  }
  const value = run().catch(e => {
    cache.delete(key)
    throw e
  })
  cache.set(key, { at: now, value })
  return value
}

/** 테스트/수동 초기화용. 운영에서는 모듈이 살아있는 동안만 캐시한다. */
export function clearRequestCache<T>(cache: Map<string, CacheEntry<T>>) {
  cache.clear()
}
