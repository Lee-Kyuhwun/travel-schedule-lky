#!/usr/bin/env node
/**
 * @file assert-test-db.mjs — 테스트가 운영 DB를 건드리지 않도록 막는 안전장치
 *
 * 왜 필요한가: 이 프로젝트는 로컬 개발에서도 운영 Supabase를 쓴다. 그런데 RLS/E2E 테스트는
 * 사용자 생성·여행 저장·삭제를 실제로 수행하므로, 그대로 돌리면 운영 데이터에 흔적이 남는다.
 * 그래서 테스트 명령은 **로컬 Supabase(127.0.0.1:54321 등)** 를 가리킬 때만 실행한다.
 *
 * 동작: .env.local(있으면) → process.env 순으로 URL을 읽어 host를 검사한다.
 *   - 로컬 호스트(localhost/127.0.0.1/::1) 또는 로컬 Supabase 포트(54321/54322) → 통과
 *   - 그 외(운영 도메인) → exit 1, 안내 출력
 *   - ALLOW_PRODUCTION_TESTS=1 을 명시하면 통과하되 경고를 남긴다 (권장하지 않음)
 *
 * 키 값은 절대 출력하지 않는다. host만 보여준다.
 */
import fs from 'node:fs'
import path from 'node:path'

const cwd = process.cwd()
const envFile = process.env.TEST_ENV_FILE ?? '.env.local'
const full = path.join(cwd, envFile)

/** .env 파일을 아주 단순하게 파싱한다 (KEY=VALUE, 따옴표 제거). 값은 메모리에만 둔다. */
function readEnvFile(file) {
  if (!fs.existsSync(file)) return {}
  const out = {}
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
    if (!match) continue
    out[match[1]] = match[2].replace(/^["']|["']$/g, '').trim()
  }
  return out
}

const fromFile = readEnvFile(full)
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || fromFile.NEXT_PUBLIC_SUPABASE_URL || ''
if (!url) {
  console.error('[test-db] NEXT_PUBLIC_SUPABASE_URL 이 없다. 테스트용 Supabase URL을 설정한다.')
  process.exit(1)
}

let parsed
try {
  parsed = new URL(url)
} catch {
  console.error('[test-db] NEXT_PUBLIC_SUPABASE_URL 형식이 올바르지 않다.')
  process.exit(1)
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0'])
const LOCAL_PORTS = new Set(['54321', '54322'])
const isLocal = LOCAL_HOSTS.has(parsed.hostname) || LOCAL_PORTS.has(parsed.port)

if (!isLocal) {
  if (process.env.ALLOW_PRODUCTION_TESTS === '1') {
    console.warn(`[test-db] 경고: 운영 DB(${parsed.host})에 대해 테스트를 실행한다. 데이터가 남을 수 있다.`)
    process.exit(0)
  }
  console.error(`[test-db] 차단: 테스트가 운영 DB(${parsed.host})를 가리킨다.`)
  console.error('  테스트는 사용자 생성·여행 저장·삭제를 수행하므로 운영 데이터에 영향을 준다.')
  console.error('  해결: `npm run db:start` 후 TEST_ENV_FILE=.env.test.local 또는')
  console.error('        NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 로 실행한다.')
  console.error('        (운영에 테스트 데이터를 남겨도 된다면 ALLOW_PRODUCTION_TESTS=1)')
  process.exit(1)
}

console.log(`[test-db] 로컬 테스트 DB 확인: ${parsed.host}${parsed.port ? `:${parsed.port}` : ''}`)
