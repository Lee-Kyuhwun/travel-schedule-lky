/**
 * scripts/lib/supabaseKey.mjs — 수집 스크립트가 쓰는 Supabase 키가 service_role 인지 실행 초기에 점검한다.
 *
 * 왜: 쓰기 권한이 없는 키(anon·publishable)를 SUPABASE_SERVICE_ROLE_KEY 에 넣으면 첫 insert 에서
 *     "permission denied for table ..." 만 나와 원인을 찾기 어렵다. 키 값은 절대 출력하지 않고 종류와
 *     프로젝트 호스트만 보여 준다.
 */
export function describeSupabaseKey(key) {
  if (key.startsWith('sb_secret_')) return { kind: 'sb_secret(서버용 비밀 키)', ok: true }
  if (key.startsWith('sb_publishable_')) return { kind: 'sb_publishable(브라우저용 공개 키)', ok: false }
  const payload = key.split('.')[1]
  if (payload) {
    try {
      const role = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role
      return { kind: `JWT role=${role}`, ok: role === 'service_role' }
    } catch { /* 아래 unknown */ }
  }
  return { kind: '알 수 없는 형식', ok: null }
}

/** 종류를 한 줄로 알리고, 쓰기 권한이 없는 키가 확실하면 바로 중단한다. */
export function checkServiceKey(url, key) {
  const { kind, ok } = describeSupabaseKey(key)
  let host = '(주소 형식 오류)'
  try { host = new URL(url).host } catch { /* 그대로 */ }
  console.log(`Supabase 프로젝트 ${host} · 키 종류: ${kind}`)
  if (ok === false) {
    console.error('이 키로는 쓰기 권한이 없습니다. SUPABASE_SERVICE_ROLE_KEY 에 service_role(또는 sb_secret_) 키를 넣어 주세요.')
    process.exit(1)
  }
}
