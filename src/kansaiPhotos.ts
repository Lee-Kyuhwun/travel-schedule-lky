/**
 * @file kansaiPhotos.ts — 첨부 간사이 패키지(명소 546·맛집 543)의 대표 사진 URL 조회
 *
 * 사용자 결정(2026-12-05): 개인 저장용이므로 첨부 사진(Google 지도·타베로그)을 그대로 표시한다.
 * 2026-12-06: 패키지-3 의 로컬 파일(public/kansai/{spots,gourmet}/<id>.jpg)로 `u` 를 바꿔 원격 URL 만료를 피한다.
 * 그래도 깨지면 onError 로 숨긴다. 색인은 처음 필요할 때만 동적 import 한다.
 * 매칭: Google Place ID 일치 → 아니면 한·일 이름 일치 + 300m 이내.
 */
import { distanceMeters } from './lib/nearbyAlternatives.ts'

export type KansaiPhoto = { p?: string; ko: string; ja: string; lat: number; lng: number; u: string; s: 'g' | 't' }
export type PhotoQuery = { id?: string; names: (string | undefined)[]; lat: number; lng: number }

const norm = (s: string) => s.replace(/[\s·・()（）]/g, '').toLowerCase()
const NAME_RADIUS_M = 300

/** 순수 매칭 함수 (테스트 대상) */
export function findKansaiPhoto(index: readonly KansaiPhoto[], q: PhotoQuery): KansaiPhoto | undefined {
  if (q.id) { const hit = index.find(x => x.p === q.id); if (hit) return hit }
  const names = q.names.filter((n): n is string => !!n).map(norm).filter(n => n.length >= 2)
  if (!names.length) return undefined
  return index.find(x => (names.includes(norm(x.ko)) || names.includes(norm(x.ja))) && distanceMeters(q, x) <= NAME_RADIUS_M)
}

let loading: Promise<KansaiPhoto[]> | null = null
/** 색인을 한 번만 불러온다 (Java 의 lazy singleton) */
export function loadKansaiPhotos(): Promise<KansaiPhoto[]> {
  loading ??= import('./kansaiPhotos.json').then(m => (m.default ?? m) as KansaiPhoto[])
  return loading
}

export const photoCredit = (x: KansaiPhoto) => (x.s === 'g' ? '사진: Google 지도 사용자(첨부 자료)' : '사진: 타베로그(첨부 자료)')
