/**
 * scripts/curate-instagram.mjs — 사람이 고른 Instagram 게시물 큐를 검증해 discovery_evidence 에 쌓고, 주기적으로 재검증한다.
 *
 * 흐름: data/social/instagram-queue.json → 항목 검증(주소·도시·장소·날짜·광고 표시)
 *       → 공식 oEmbed 로 '임베드 가능 여부'만 확인(응답 본문은 읽지 않고 버림)
 *       → 가능: 근거 upsert(URL·사람이 쓴 메모·게시일·확인일만) / 불가(삭제·비공개·임베드 끔): 근거 삭제 / 판단 보류: 그대로 둠
 *       → 큐에서 지워진 URL 의 근거는 삭제한다(게시물 삭제 요청을 처리하는 경로).
 *
 * 하지 않는 것: Instagram 검색·해시태그 크롤링, 응답 내용(작성자·제목·썸네일)의 저장·로그, 반응 수치 생성.
 * 한도: oEmbed 호출 한도는 미확인이라 항목 사이를 0.5초 띄우고, 연속 3번 판단 보류가 나오면 바로 중단한다.
 *
 * 실행:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run discovery:instagram
 *   npm run discovery:instagram -- --dry-run    # DB 에 쓰지 않고 판정만 출력
 */
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { checkServiceKey } from './lib/supabaseKey.mjs'
import { canonicalInstagramUrl, checkEmbeddable, evidenceRowFromQueueItem, parseInstagramQueueItem } from '../src/instagram.ts'

const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!url || !key) {
  console.error('SUPABASE_URL 과 SUPABASE_SERVICE_ROLE_KEY 가 필요합니다. service role 키는 서버/CI 에서만 쓰세요.')
  process.exit(1)
}
checkServiceKey(url, key)
const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const dryRun = process.argv.includes('--dry-run')
const today = new Date().toISOString().slice(0, 10)
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const queue = JSON.parse(await readFile(new URL('../data/social/instagram-queue.json', import.meta.url), 'utf8'))
const lines = Array.isArray(queue.items) ? queue.items : []
const items = []
const invalid = []
lines.forEach((raw, index) => {
  const parsed = parseInstagramQueueItem(raw)
  if (parsed.ok) items.push(parsed.item)
  else invalid.push(`#${index + 1}: ${parsed.error}`)
})
const seenUrls = new Set()
const unique = items.filter(item => !seenUrls.has(item.url) && seenUrls.add(item.url))

// 장소가 실제로 있는지 확인한다(잘못 연결된 게시물은 근거 원칙을 무너뜨린다).
const placeKeys = [...new Set(unique.map(item => item.place_key))]
const places = new Map()
for (let i = 0; i < placeKeys.length; i += 200) {
  const result = await db.from('discovery_places').select('place_key,city,active').in('place_key', placeKeys.slice(i, i + 200))
  if (result.error) throw new Error(`places: ${result.error.message}`)
  for (const row of result.data ?? []) places.set(row.place_key, row)
}

const existing = await db.from('discovery_evidence').select('place_key,source_url').eq('platform', 'instagram')
if (existing.error) throw new Error(`existing: ${existing.error.message}`)

const stats = { queued: lines.length, invalid: invalid.length, saved: 0, removedGone: 0, removedFromQueue: 0, deferred: 0, unknownPlace: 0 }
let deferredStreak = 0

async function removeEvidence(placeKey, sourceUrl) {
  if (dryRun) return
  const removed = await db.from('discovery_evidence').delete().eq('place_key', placeKey).eq('category', 'sns').eq('source_url', sourceUrl)
  if (removed.error) throw new Error(`delete: ${removed.error.message}`)
}

for (const item of unique) {
  const place = places.get(item.place_key)
  if (!place || place.city !== item.city || !place.active) {
    invalid.push(`${item.url}: 장소 ${item.place_key} 가 ${item.city} 의 활성 장소가 아닙니다`)
    stats.unknownPlace++
    continue
  }
  const verdict = await checkEmbeddable(item.url)
  console.log(`${item.url} → ${verdict}`)
  if (verdict === 'retry') {
    stats.deferred++
    if (++deferredStreak >= 3) { console.error('판단 보류가 3번 연속 나와 중단합니다(한도·장애 가능). 다음 실행에서 이어집니다.'); break }
  } else {
    deferredStreak = 0
    if (verdict === 'ok') {
      if (!dryRun) {
        const saved = await db.from('discovery_evidence').upsert(evidenceRowFromQueueItem(item, today), { onConflict: 'place_key,category,source_url' })
        if (saved.error) throw new Error(`evidence: ${saved.error.message}`)
      }
      stats.saved++
    } else {
      await removeEvidence(item.place_key, item.url)
      stats.removedGone++
    }
  }
  await sleep(500)
}

// 큐에서 지운 게시물의 근거는 지운다. 큐가 기준이다.
for (const row of existing.data ?? []) {
  const canonical = canonicalInstagramUrl(row.source_url)
  if (canonical && seenUrls.has(canonical)) continue
  await removeEvidence(row.place_key, row.source_url)
  stats.removedFromQueue++
  console.log(`${row.source_url} → 큐에 없어 근거 삭제`)
}

console.log(JSON.stringify({ dryRun, stats, invalid }, null, 2))
if (invalid.length) process.exit(1)
