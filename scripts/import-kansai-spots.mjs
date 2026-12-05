import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'

const path = 'data/curation/kansai-spots-candidates-2026-12.json'
const input = JSON.parse(await readFile(path, 'utf8'))
if (!Array.isArray(input.items) || !input.items.length) throw new Error('후보 목록이 비어 있습니다')
const ids = new Set()
const rows = input.items.map(item => {
  if (!item || !/^(osaka|kyoto|nara)_spot_\d+$/.test(item.id) || !['osaka', 'kyoto', 'nara'].includes(item.city) ||
      !item.id.startsWith(item.city + '_') || ids.has(item.id) ||
      ![item.nameKo, item.nameJa, item.area, item.category].every(value => typeof value === 'string' && value.trim()) ||
      !/^[A-Za-z0-9_-]{10,300}$/.test(item.googlePlaceId)) throw new Error(`잘못된 후보: ${item?.id ?? '(id 없음)'}`)
  ids.add(item.id)
  return { id: item.id, city: item.city, name_ko: item.nameKo.trim(), name_ja: item.nameJa.trim(), area: item.area.trim(), category: item.category.trim(), google_place_id: item.googlePlaceId }
})

if (!process.argv.includes('--apply')) {
  console.log(`검토 후보 ${rows.length}건 확인. DB에 저장하려면 --apply가 필요합니다.`)
} else {
  const url = process.env.SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new Error('SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요합니다')
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await db.from('kansai_spot_candidates').upsert(rows, { onConflict: 'id', ignoreDuplicates: true })
  if (error) throw new Error(error.message)
  console.log(`검토 후보 ${rows.length}건 등록 요청 완료 (기존 행은 유지).`)
}
