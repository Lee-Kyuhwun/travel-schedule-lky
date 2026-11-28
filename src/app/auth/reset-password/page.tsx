/**
 * @file auth/reset-password/page.tsx — 비밀번호 재설정 링크 처리·새 비밀번호 입력 화면
 *
 * 역할: Supabase 재설정 메일의 링크(PKCE code 또는 implicit hash)를 확인해 복구 세션을 만들고,
 *       새 비밀번호를 updateUser 로 저장한 뒤 로그인 화면으로 보낸다.
 * 의존성: `lib/supabase/client.ts`(브라우저 클라이언트), `Cover.tsx`(로고).
 * 데이터 흐름: 메일 링크 → /auth/reset-password?code=... → createBrowserClient 가 코드 교환 → getUser
 *              → updateUser({ password }) → signOut → /login?reset=1.
 * Java 대응: 비밀번호 재설정 토큰 검증 + 비밀번호 변경 컨트롤러.
 * 학습 문법: 'use client', useEffect, FormEvent, URLSearchParams, async/await, 조건부 렌더링.
 */

'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { getSupabase } from '../../../lib/supabase/client'
import { Logo } from '../../../Cover'

/** Supabase/네트워크 오류를 사용자용 문구로 바꾼다. */
function messageOf(raw: string): string {
  if (/at least 6|weak password/i.test(raw)) return '비밀번호는 6자 이상이어야 해요.'
  if (/different from the old|same password/i.test(raw)) return '이전과 다른 새 비밀번호를 입력해주세요.'
  if (/session|jwt|expired/i.test(raw)) return '재설정 링크가 만료되었어요. 비밀번호 찾기를 다시 요청해주세요.'
  if (/fetch|network/i.test(raw)) return '서버에 연결하지 못했어요. 네트워크를 확인해주세요.'
  return '비밀번호를 변경하지 못했어요. 잠시 후 다시 시도해주세요.'
}

export default function ResetPasswordPage() {
  const [ready, setReady] = useState(false)
  const [valid, setValid] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true

    // 메일 링크에 실린 값을 읽는다. code 는 createBrowserClient 가 자동으로 교환한다(PKCE).
    const params = new URLSearchParams(location.search)
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''))
    const linkError = params.get('error_description') || hash.get('error_description')
    const hasCode = params.has('code')
    const hasImplicitToken = hash.has('access_token') && hash.get('type') === 'recovery'

    const fail = (text: string) => {
      if (!alive) return
      setError(text)
      setReady(true)
    }

    if (linkError) {
      fail('재설정 링크가 만료되었거나 이미 사용되었어요. 비밀번호 찾기를 다시 요청해주세요.')
      return
    }
    if (!hasCode && !hasImplicitToken) {
      fail('유효한 비밀번호 재설정 링크가 아니에요. 로그인 화면에서 다시 요청해주세요.')
      return
    }

    void (async () => {
      try {
        const auth = getSupabase().auth
        // getUser() 는 초기화를 기다리므로, 그 사이 URL의 code 교환도 끝난다.
        const { data, error: userError } = await auth.getUser()
        if (userError) throw userError
        if (!data.user) throw new Error('no recovery session')
        if (!alive) return
        setEmail(data.user.email ?? '')
        setValid(true)
        setReady(true)
      } catch {
        fail('재설정 링크가 만료되었거나 이미 사용되었어요. 비밀번호 찾기를 다시 요청해주세요.')
      }
    })()

    return () => { alive = false }
  }, [])

  // 새 비밀번호를 정하지 않고 나가더라도 복구 세션을 남기지 않는다.
  const backToLogin = async () => {
    try { await getSupabase().auth.signOut() } catch { /* 세션 정리 실패는 무시 */ }
    location.assign('/login')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')

    if (password.length < 6) {
      setError('비밀번호는 6자 이상이어야 해요.')
      setBusy(false)
      return
    }
    if (password !== confirm) {
      setError('새 비밀번호가 서로 일치하지 않아요.')
      setBusy(false)
      return
    }

    try {
      const auth = getSupabase().auth
      const { error: updateError } = await auth.updateUser({ password })
      if (updateError) throw updateError
      // 새 비밀번호로 다시 로그인하게 한다. signOut 실패가 변경 자체를 되돌리지는 않는다.
      try { await auth.signOut() } catch { /* 세션 정리 실패는 무시하고 로그인 화면으로 */ }
      location.assign('/login?reset=1')
    } catch (err) {
      setError(messageOf((err as Error).message ?? ''))
    } finally {
      setBusy(false)
    }
  }

  if (!ready) {
    return (
      <main className="auth">
        <div className="auth-card">
          <Logo />
          <p className="hint" role="status">재설정 링크를 확인하는 중…</p>
        </div>
      </main>
    )
  }

  return (
    <main className="auth">
      <form className="form auth-card" onSubmit={submit}>
        <Logo />
        <h1>{valid ? '새 비밀번호' : '비밀번호 재설정'}</h1>
        {valid ? (
          <>
            <p className="hint">
              {email ? <><b>{email}</b> 계정의 </> : ''}새 비밀번호를 입력해주세요.
            </p>
            <label className="field"><span>새 비밀번호</span>
              <input type="password" name="password" autoComplete="new-password" minLength={6}
                value={password} onChange={e => setPassword(e.target.value)} required />
            </label>
            <label className="field"><span>새 비밀번호 확인</span>
              <input type="password" name="confirm" autoComplete="new-password" minLength={6}
                value={confirm} onChange={e => setConfirm(e.target.value)} required />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn primary big" disabled={busy}>{busy ? '변경 중…' : '비밀번호 변경'}</button>
          </>
        ) : (
          <>
            {error && <p className="error" role="alert">{error}</p>}
            <a className="btn primary big" href="/login">로그인 화면으로</a>
          </>
        )}
        {valid && <button type="button" className="link" onClick={() => void backToLogin()}>로그인 화면으로</button>}
      </form>
    </main>
  )
}
