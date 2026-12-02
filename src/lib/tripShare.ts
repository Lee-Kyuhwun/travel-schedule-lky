/**
 * @file lib/tripShare.ts — 비로그인/기기 간 여행 URL 공유 인코딩·디코딩
 *
 * 역할: localStorage 전용 게스트 여행이나 계정의 여행을 JSON + gzip(Base64URL) 토큰으로
 *       인코딩해 URL(`#/trip/<id>?s=...`)로 공유하고, 다른 기기/브라우저에서 열어 바로 복원한다.
 * 보안·검증: 기존 `validateState` 와 `freshIds` 를 그대로 재사용해 비정상 스키마·유해 URL·ID 충돌을 막는다.
 */

import { freshIds, validateState, type AppState, type PlaceRef, type Trip } from '../logic.ts'

const MAX_SHARE_JSON_BYTES = 256 * 1024

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4)
  const bin = atob(padded)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

async function readStream(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      total += value.byteLength
      if (total > MAX_SHARE_JSON_BYTES) throw new Error('공유 데이터가 허용 크기를 넘었어요.')
      chunks.push(value)
    }
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

async function gzip(bytes: Uint8Array): Promise<Uint8Array> {
  const cs = new CompressionStream('gzip')
  const writer = cs.writable.getWriter()
  await writer.write(new Uint8Array(bytes))
  await writer.close()
  return readStream(cs.readable)
}

async function gunzip(bytes: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream('gzip')
  const writer = ds.writable.getWriter()
  await writer.write(new Uint8Array(bytes))
  await writer.close()
  return readStream(ds.readable)
}

/** 공유 URL이 지나치게 길어지지 않도록 해당 여행이 참조하는 보관함 장소만 추리고 인라인 data URL 사진은 뺀다. */
export function buildShareState(trip: Trip, vault: readonly PlaceRef[]): AppState {
  const usedIds = new Set<string>([
    ...trip.days.flatMap(d => d.flatMap(it => (it.kind === 'place' ? [it.placeId] : []))),
    ...trip.stays.map(s => s.placeId),
  ])
  const cleanedTrip: Trip = {
    ...trip,
    shopping: trip.shopping.map(item =>
      item.image?.startsWith('data:') ? { ...item, image: undefined } : item,
    ),
  }
  return {
    version: 2,
    trips: [cleanedTrip],
    vault: vault.filter(v => usedIds.has(v.placeId)),
    collections: [],
  }
}

/** 여행 1건을 공유용 URL 토큰으로 압축·인코딩한다. */
export async function encodeTripShare(trip: Trip, vault: readonly PlaceRef[]): Promise<string> {
  const json = JSON.stringify(buildShareState(trip, vault))
  const bytes = new TextEncoder().encode(json)
  if (typeof CompressionStream !== 'undefined') {
    const gz = await gzip(bytes)
    return 'z1.' + toBase64Url(gz)
  }
  return 'p1.' + toBase64Url(bytes)
}

/** 공유 토큰을 검증·복원해 새 ID가 부여된 여행 + 관련 보관함을 돌려준다. 유효하지 않으면 null. */
export async function decodeTripShare(token: string): Promise<{ trip: Trip; vault: PlaceRef[] } | null> {
  try {
    if (!token || token.length > MAX_SHARE_JSON_BYTES) return null
    let rawBytes: Uint8Array
    if (token.startsWith('z1.')) {
      if (typeof DecompressionStream === 'undefined') return null
      rawBytes = await gunzip(fromBase64Url(token.slice(3)))
    } else if (token.startsWith('p1.')) {
      rawBytes = fromBase64Url(token.slice(3))
    } else {
      return null
    }
    if (rawBytes.byteLength > MAX_SHARE_JSON_BYTES) return null
    const parsed: unknown = JSON.parse(new TextDecoder().decode(rawBytes))
    const validated = freshIds(validateState(parsed))
    const trip = validated.trips[0]
    if (!trip) return null
    return { trip, vault: validated.vault }
  } catch {
    return null
  }
}

/** 현재 주소 기준의 공유 링크 문자열을 만든다. */
export function buildTripShareUrl(origin: string, pathname: string, tripId: string, token: string): string {
  const cleanPath = pathname === '/design-fixture' ? '/' : pathname || '/'
  return `${origin}${cleanPath}#/trip/${encodeURIComponent(tripId)}?s=${encodeURIComponent(token)}`
}
