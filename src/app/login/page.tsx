/**
 * @file login/page.tsx — 이메일·비밀번호 로그인/회원가입/비밀번호 찾기 화면
 *
 * 역할: Supabase Auth 로 signInWithPassword / signUp / resetPasswordForEmail 을 호출하고, 오류 메시지를 한국어로 바꿔 보여준다.
 * 의존성: `lib/supabase/client.ts`(브라우저 클라이언트), `Cover.tsx`(로고).
 * 데이터 흐름: 폼 제출 → auth.signIn/resetPasswordForEmail → 세션 쿠키 저장 또는 재설정 메일 → proxy 가 쿠키 확인 후 통과.
 * Java 대응: 로그인 폼 + AuthenticationManager. 세션 저장을 Supabase(쿠키)가 담당한다는 점이 다르다.
 * 학습 문법: 'use client', useState 여러 개, FormEvent, async submit, 조건부 렌더링, 정규식.
 */

'use client'
// 로그인 / 회원가입 / 비밀번호 찾기 화면. Supabase Auth(이메일 + 비밀번호)를 쓴다.
import { useEffect, useState, type FormEvent } from 'react'
import { getSupabase } from '../../lib/supabase/client'
import { Logo } from '../../Cover'
import { Button } from '../../ui'

// Supabase 오류 메시지를 사용자용 한글 문구로 바꾼다
function messageOf(raw: string): string {
  if (/Invalid login credentials/i.test(raw)) return '이메일 또는 비밀번호가 올바르지 않아요.'
  if (/already registered/i.test(raw)) return '이미 가입된 이메일이에요. 로그인해 주세요.'
  if (/Email not confirmed/i.test(raw)) return '이메일 인증이 아직 끝나지 않았어요. 받은 메일의 링크를 눌러주세요.'
  if (/at least 6|weak/i.test(raw)) return '비밀번호는 6자 이상이어야 해요.'
  if (/for security purposes|rate limit/i.test(raw)) return '요청이 너무 잦아요. 잠시 후 다시 시도해주세요.'
  if (/unable to validate email|invalid email/i.test(raw)) return '이메일 형식을 확인해주세요.'
  if (/fetch|network/i.test(raw)) return '서버에 연결하지 못했어요. 네트워크를 확인해주세요.'
  return '요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.'
}

export default function LoginPage() {
  // mode: 'in' = 로그인, 'up' = 회원가입, 'reset' = 비밀번호 재설정 메일 요청 (useState = 상태 필드 + setter)
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')

  // 재설정을 마치고 돌아온 경우 로그인 폼 위에 안내한다 (hydration 뒤에 읽어 SSR 불일치를 피한다)
  useEffect(() => {
    if (new URLSearchParams(location.search).get('reset') === '1') {
      setInfo('비밀번호를 변경했어요. 새 비밀번호로 로그인해주세요.')
    }
  }, [])

  // 로그인 폼을 채우는 동안 메인 화면(App) 코드를 미리 받아 둔다. 로그인 뒤 '/' 에서는 캐시에서 바로 읽는다.
  useEffect(() => { void import('../../App') }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true); setError(''); setInfo('')
    try {
      const auth = getSupabase().auth
      if (mode === 'in') {
        const { error } = await auth.signInWithPassword({ email, password })
        if (error) throw error
      } else if (mode === 'reset') {
        // 메일의 링크는 /auth/reset-password 로 돌아온다. 같은 브라우저에서 열어야 PKCE 코드가 맞는다.
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/auth/reset-password' })
        if (error) throw error
        setInfo('재설정 메일을 보냈어요. 받은 편지함의 링크를 눌러 새 비밀번호를 정해주세요. 링크는 요청한 브라우저에서 열어야 해요. 스팸함도 확인해주세요.')
        return
      } else {
        // 인증 메일의 링크는 /auth/confirm 으로 돌아온다
        const { data, error } = await auth.signUp({ email, password, options: { emailRedirectTo: location.origin + '/auth/confirm' } })
        if (error) throw error
        // 이메일 인증이 켜져 있으면 세션이 아직 없다 → 안내만 하고 멈춘다
        if (!data.session) { setInfo('인증 메일을 보냈어요. 메일의 링크를 누르면 가입이 완료돼요.'); return }
      }
      // 전체 새로고침으로 이동해 서버(proxy)가 새 세션 쿠키를 읽게 한다
      location.assign('/')
    } catch (err) {
      setError(messageOf((err as Error).message ?? ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth">
      {/* method/action 은 JS 없이 제출될 때의 안전장치다. 기본 GET 이면 비밀번호가 URL·로그에 남는다.
          정상 동작에서는 submit 이 preventDefault 로 막아 Supabase SDK 로 보낸다. */}
      <form className="form auth-card" method="post" action="/login" onSubmit={submit}>
        <Logo />
        <h1>{mode === 'in' ? '로그인' : mode === 'up' ? '회원가입' : '비밀번호 찾기'}</h1>
        <p className="hint">{mode === 'reset'
          ? '가입한 이메일로 새 비밀번호를 정할 수 있는 링크를 보내드려요.'
          : '여행·일정·보관함이 계정에 저장되어 어느 기기에서든 이어서 볼 수 있어요.'}</p>
        <label className="field"><span>이메일</span>
          <input type="email" name="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
        </label>
        {mode !== 'reset' && (
          <label className="field"><span>비밀번호</span>
            <input type="password" name="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} minLength={6}
              value={password} onChange={e => setPassword(e.target.value)} required />
          </label>
        )}
        {mode === 'in' && (
          <button type="button" className="link auth-forgot" onClick={() => { setMode('reset'); setPassword(''); setError(''); setInfo('') }}>
            비밀번호를 잊으셨나요?
          </button>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {info && <p className="ok" role="status">{info}</p>}
        <Button type="submit" variant="primary" size="lg" disabled={busy}>{busy ? '처리 중…' : mode === 'in' ? '로그인' : mode === 'up' ? '가입하기' : '재설정 메일 보내기'}</Button>
        <div className="auth-links">
          {mode !== 'in' && (
            <button type="button" className="link" onClick={() => { setMode('in'); setPassword(''); setError(''); setInfo('') }}>
              로그인으로 돌아가기
            </button>
          )}
          {mode === 'in' && (
            <button type="button" className="link" onClick={() => { setMode('up'); setError(''); setInfo('') }}>
              계정이 없나요? 회원가입
            </button>
          )}
        </div>
      </form>
    </main>
  )
}
