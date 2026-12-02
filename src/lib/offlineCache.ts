/**
 * @file offlineCache.ts — 로그인 사용자별 오프라인 읽기 전용 캐시 (IndexedDB)
 *
 * 역할: 마지막으로 정상 조회·저장된 사용자 소유 데이터(AppState)와 장소 스냅샷을 브라우저에 남겨,
 *       네트워크가 끊겨도 일정·메모·보관함·사올 것을 다시 보여준다.
 * 의존성: IndexedDB, Cache Storage(앱 셸), localStorage(마지막 사용자 id).
 * 데이터 흐름: loadState 성공 → saveOfflineState(userId) → 앱 재시작·오프라인 → loadOfflineState(userId).
 * 정책: Google/Hot Pepper 응답은 저장하지 않는다. 여기에는 사용자 소유 값과 허용된 스냅샷만 들어간다.
 *       오프라인에서는 읽기만 한다(쓰기는 store 가 막는다). 로그아웃 시 이 사용자의 캐시를 지운다.
 * Java 대응: 사용자별 로컬 캐시 저장소 + 세션 종료 시 무효화. JPA 2차 캐시와 달리 서버에 반영하지 않는다.
 * 학습 문법: IndexedDB 콜백 → Promise 래핑, objectStore, try/catch, 옵셔널 체이닝.
 */

import { validateState, type AppState } from '../logic.ts'
import type { PlaceSnapshot } from './placeSnapshot.ts'

const DB_NAME = 'pinlog-offline'
const DB_VERSION = 1
const STATE_STORE = 'states'
const SNAP_STORE = 'snapshots'
const USER_KEY = 'pinlog.offline.user'

let dbPromise: Promise<IDBDatabase> | null = null

/** IndexedDB 를 연다. 브라우저가 막았거나 사생활 모드면 거부된다(호출부에서 무시). */
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB 없음')); return }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STATE_STORE)) db.createObjectStore(STATE_STORE)
      if (!db.objectStoreNames.contains(SNAP_STORE)) db.createObjectStore(SNAP_STORE)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 열기 실패'))
  }).catch(error => {
    // 실패한 Promise 를 계속 재사용하지 않는다. 다음 호출에서 다시 시도한다.
    dbPromise = null
    throw error
  })
  return dbPromise
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('IndexedDB 요청 실패'))
  })
}

async function read<T>(store: string, key: string): Promise<T | undefined> {
  const db = await openDb()
  return request<T | undefined>(db.transaction(store, 'readonly').objectStore(store).get(key))
}

async function write(store: string, key: string, value: unknown): Promise<void> {
  const db = await openDb()
  await request(db.transaction(store, 'readwrite').objectStore(store).put(value, key))
}

async function remove(store: string, key: string): Promise<void> {
  const db = await openDb()
  await request(db.transaction(store, 'readwrite').objectStore(store).delete(key))
}

// ── 마지막 로그인 사용자 id ─────────────────────────────────────────────
// 세션이 만료돼 getUser() 가 실패해도 어느 사용자의 캐시인지 알아야 한다. UUID 라 비밀값이 아니다.
export function rememberOfflineUser(userId: string): void {
  try { localStorage.setItem(USER_KEY, userId) } catch { /* 저장소 사용 불가 */ }
}

export function offlineUserId(): string | null {
  try { return localStorage.getItem(USER_KEY) } catch { return null }
}

export function forgetOfflineUser(): void {
  try { localStorage.removeItem(USER_KEY) } catch { /* 저장소 사용 불가 */ }
}

// ── 사용자 소유 데이터 ──────────────────────────────────────────────────
/** 마지막으로 서버와 일치했던 상태를 저장한다. 실패해도 앱 동작에는 영향이 없다. */
export async function saveOfflineState(userId: string, state: AppState): Promise<boolean> {
  if (!userId) return false
  try {
    await write(STATE_STORE, userId, state)
    return true
  } catch {
    return false
  }
}

/** 저장된 상태를 읽는다. 손상됐거나 스키마가 다르면 null(오류 화면으로). */
export async function loadOfflineState(userId: string): Promise<AppState | null> {
  if (!userId) return null
  try {
    const raw = await read<unknown>(STATE_STORE, userId)
    return raw ? validateState(raw) : null
  } catch {
    return null
  }
}

// ── 장소 스냅샷 (이름·좌표·주소, Google 아님) ────────────────────────────
export async function saveOfflineSnapshots(userId: string, snapshots: readonly PlaceSnapshot[]): Promise<boolean> {
  if (!userId || !snapshots.length) return false
  try {
    await write(SNAP_STORE, userId, snapshots)
    return true
  } catch {
    return false
  }
}

export async function loadOfflineSnapshots(userId: string): Promise<PlaceSnapshot[]> {
  if (!userId) return []
  try {
    const raw = await read<unknown>(SNAP_STORE, userId)
    return Array.isArray(raw) ? raw as PlaceSnapshot[] : []
  } catch {
    return []
  }
}

// ── 로그아웃·정리 ───────────────────────────────────────────────────────
/** 한 사용자의 캐시만 지운다(다른 계정의 캐시는 남긴다). */
export async function clearOfflineUser(userId: string): Promise<void> {
  if (!userId) return
  try { await remove(STATE_STORE, userId) } catch { /* 무시 */ }
  try { await remove(SNAP_STORE, userId) } catch { /* 무시 */ }
}

/** 앱 셸(Service Worker) 캐시까지 모두 지운다. 로그아웃 시 호출한다. */
export async function clearOfflineCache(): Promise<void> {
  try {
    const db = await openDb()
    await Promise.all([
      request(db.transaction(STATE_STORE, 'readwrite').objectStore(STATE_STORE).clear()),
      request(db.transaction(SNAP_STORE, 'readwrite').objectStore(SNAP_STORE).clear()),
    ])
  } catch { /* IndexedDB 미지원 */ }
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys()
      await Promise.all(keys.filter(key => key.startsWith('pinlog-')).map(key => caches.delete(key)))
    }
  } catch { /* Cache Storage 미지원 */ }
}
