import { readFileSync } from 'node:fs'
import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { isGourmetRestaurant } from '../src/kansaiGourmet.ts'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
if (!url || !['localhost', '127.0.0.1', '::1'].includes(new URL(url).hostname)) throw new Error('로컬 테스트 DB에서만 실행할 수 있습니다')
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
const client = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const anon = client()
const user = client()

before(async () => {
  const result = await user.auth.signUp({ email: `gourmet-rls-${Date.now()}@example.com`, password: 'local-gourmet-test-password-1234' })
  assert.equal(result.error, null)
  assert.ok(result.data.session)
})

test('비로그인 읽기와 로그인 사용자 쓰기를 차단한다', async () => {
  const read = await anon.from('kansai_gourmet_catalog').select('id').limit(1)
  assert.ok(read.error || !read.data?.length)
  const first = JSON.parse(readFileSync(new URL('../src/kansaiGourmet.json', import.meta.url), 'utf8'))[0]
  const data = { ...first, id: `test-${Date.now()}`, tabelogUrl: 'https://tabelog.com/test/local-only/' }
  const write = await user.from('kansai_gourmet_catalog').insert({ id: data.id, city: data.city, data })
  assert.equal(write.error?.code, '42501')
})

test('로그인 사용자는 세 도시의 유효한 DB 항목을 읽을 수 있다', async () => {
  for (const [city, expected] of [['osaka', 310], ['kyoto', 171], ['nara', 62]] as const) {
    const result = await user.from('kansai_gourmet_catalog').select('id,city,data').eq('city', city).limit(1000)
    assert.equal(result.error, null)
    assert.equal(result.data?.length, expected)
    assert.ok(result.data?.every(row => isGourmetRestaurant(row.data) && row.id === row.data.id && row.city === row.data.city))
  }
})
