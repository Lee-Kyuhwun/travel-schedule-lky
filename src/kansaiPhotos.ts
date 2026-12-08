/**
 * @file kansaiPhotos.ts — 첨부 간사이 패키지의 장소별 사진 URL 조회
 *
 * 사용자 결정(2026-12-05): 개인 저장용이므로 첨부 사진(Google 지도·타베로그)을 그대로 표시한다.
 * 2026-12-06: 패키지-3 의 로컬 파일(public/kansai/{spots,gourmet}/<id>.jpg)로 `u` 를 바꿔 원격 URL 만료를 피한다.
 * 그래도 깨지면 onError 로 숨긴다. 색인은 처음 필요할 때만 동적 import 한다.
 * 매칭: 첨부 카드의 경로 → Google Place ID → 한·일 이름 전체 일치 + 150m.
 */
import { distanceMeters } from './lib/nearbyAlternatives.ts'

export type KansaiPhoto = {
  p?: string; ko: string; ja: string; lat: number; lng: number; u: string
  s: 'g' | 't' | 'w' | 'n' | 'k'; page?: string; author?: string; license?: string
}
export type PhotoQuery = { id?: string; names: (string | undefined)[]; lat: number; lng: number; path?: string | null }

const norm = (s: string) => s.normalize('NFKC').replace(/[\s·・()]/g, '').toLowerCase()
const NAME_RADIUS_M = 150

/** 순수 매칭 함수 (테스트 대상) */
export function findKansaiPhoto(index: readonly KansaiPhoto[], q: PhotoQuery): KansaiPhoto | undefined {
  if (q.path !== undefined) return index.find(x => x.u === q.path)
  if (q.id) { const hit = index.find(x => x.p === q.id); if (hit) return hit }
  const hasGoogleId = q.id && !q.id.startsWith('pinlog-') && !q.id.startsWith('custom:')
  const names = new Set(q.names.flatMap(name => name ? [norm(name)] : []).filter(name => name.length >= 2))
  const matches = index.filter(x => (!hasGoogleId || !x.p)
    && (names.has(norm(x.ko)) || names.has(norm(x.ja))) && distanceMeters(q, x) <= NAME_RADIUS_M)
  // 가까운 곳에 동명 카드가 두 개면 거리만으로 지점을 단정하지 않는다.
  return matches.length === 1 ? matches[0] : undefined
}

let loading: Promise<KansaiPhoto[]> | null = null
export const gourmetPhotoPath = (id: string) => /^[\w-]+$/.test(id) ? `/kansai/gourmet/${id}.jpg` : undefined

/** 색인을 한 번만 불러온다 (Java 의 lazy singleton) */
export function loadKansaiPhotos(): Promise<KansaiPhoto[]> {
  loading ??= import('./kansaiPhotos.json').then(m => (m.default ?? m) as KansaiPhoto[]).catch(error => { loading = null; throw error })
  return loading
}

const photoSources = { g: 'Google 지도', t: '타베로그', w: 'Wikimedia Commons', n: '나라시', k: '京都フリー写真素材集' }
export const photoCredit = (x: KansaiPhoto) => x.author ? `${x.author} · ${photoSources[x.s]}` : `사진: ${photoSources[x.s]}`
