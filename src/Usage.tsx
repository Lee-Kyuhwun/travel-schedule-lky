/**
 * @file Usage.tsx — 개발자용 Google API 사용량 모니터
 *
 * 역할: 앱이 실제로 예약한 Google 호출 수, 한도/잔여, 중복 병합, 차단, 오류, 기능별 최근 내역을 보여준다.
 *       Google Cloud Console 의 실제 사용량과 앱 자체 집계를 구분하고 API Key 는 표시하지 않는다.
 * 의존성: `googleUsage.ts`(스냅샷), `usageLimits.ts`(날짜/단계), `Cover`(뒤로 아이콘).
 * 데이터 흐름: #/usage → fetchUsageSnapshot() → Supabase RPC/테이블(없으면 localStorage) → 표.
 * Java 대응: Actuator/Micrometer 대시보드. 읽기 전용 모니터이며 호출을 발생시키지 않는다.
 * 학습 문법: useEffect 비동기 로딩, useCallback, 조건부 렌더링, 배열 map, 계산된 스타일.
 */

import { useCallback, useEffect, useState } from 'react'
import { API_LABEL, fetchUsageSnapshot, usageQuotaDead, type UsageApiRow, type UsageSnapshot } from './googleUsage'
import { I, Icon } from './Cover'
import { Button, EmptyState, IconButton } from './ui'

type Props = { onBack: () => void }

const OUTCOME_LABEL: Record<string, string> = {
  reserved: '진행 중', ok: '성공', error: '오류', quota: '할당량 초과', blocked: '차단됨',
}
const LEVEL_LABEL = ['정상', '70% 경고', '90% 비필수 제한', '100% 차단']

function levelText(level: number): string {
  return level >= 100 ? LEVEL_LABEL[3] : level >= 90 ? LEVEL_LABEL[2] : level >= 70 ? LEVEL_LABEL[1] : LEVEL_LABEL[0]
}
function timeText(iso: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '-' : d.toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}
function pct(row: UsageApiRow): number {
  return row.limit > 0 ? Math.min(100, (row.calls / row.limit) * 100) : 0
}

/** DB 조회 성공 비율: DB·자체 데이터로 채운 장소 ÷ (그것 + 오늘 실제 GetPlace). */
function dbRatio(s: UsageSnapshot): string {
  const get = s.apis.find(a => a.api === 'places-get-place')?.calls ?? 0
  const total = s.dbServed + get
  return total ? `비율 ${Math.round((s.dbServed / total) * 100)}%` : '비율 —'
}
function getPlaceLeft(s: UsageSnapshot): string {
  const row = s.apis.find(a => a.api === 'places-get-place')
  return row && row.monthlyLimit > 0 ? String(Math.max(0, row.monthlyLimit - row.monthlyCalls)) : '제한 없음'
}

export function UsageScreen({ onBack }: Props) {
  const [snap, setSnap] = useState<UsageSnapshot | null>(null)
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true); setErr('')
    try { setSnap(await fetchUsageSnapshot()) }
    catch (e) { setErr((e as Error).message) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => { void load() }, [load])

  return (
    <div className="usage">
      <header className="usage-head">
        <IconButton label="뒤로" onClick={onBack}><Icon d={I.back} size={22} /></IconButton>
        <div>
          <p className="eyebrow">개발자 도구</p>
          <h1>Google API 사용량</h1>
        </div>
        <Button onClick={() => void load()} disabled={loading}>{loading ? '불러오는 중…' : '새로고침'}</Button>
      </header>

      <p className="hint usage-note">
        앱이 <b>실제로 예약한 호출</b>을 집계합니다. Google Cloud Console의 실제 사용량과는 집계 시점·중복 제거 방식이 달라
        숫자가 다를 수 있고, 브라우저 개발자도구로 Maps SDK를 직접 호출하면 이 집계를 우회할 수 있습니다. API Key는 표시하지 않습니다.
      </p>

      {err && <p className="error" role="alert">사용량을 불러오지 못했어요: {err}</p>}
      {!snap && loading && <EmptyState role="status" title="사용량을 불러오는 중…" />}

      {snap && (
        <>
          <div className="usage-status">
            <span className={'usage-badge ' + (snap.blockedUntil > Date.now() ? 'usage-blocked' : 'level-' + snap.level)}>
              {snap.blockedUntil > Date.now() ? '429 차단' : levelText(snap.level)}
            </span>
            <span className={'usage-source ' + (snap.persisted ? 'db' : 'local')}>
              {snap.persisted ? 'Supabase 원자 카운터' : '로컬 폴백 (DB 미연결)'}
            </span>
            <span className="usage-day">기준일 {snap.day} · 이번 달 {snap.month} (태평양시)</span>
            {snap.blockedUntil > Date.now() && <span className="usage-blocked">API 차단 해제 {timeText(new Date(snap.blockedUntil).toISOString())}</span>}
          </div>
          {snap.blockedUntil > Date.now() && <p className="hint">429/할당량 차단은 API별로 적용됩니다. GetPlace만 차단된 경우 검색·지도는 계속 사용할 수 있습니다.</p>}
          {!snap.persisted && (
            <p className="hint">`supabase/migrations/20261127130000_google_usage.sql`부터 `...20261129140000_google_usage_monthly.sql`까지 적용하면 여러 브라우저·사용자 사이에서도 집계·월간 예산·429 차단이 유지됩니다. 지금은 이 브라우저의 호출만 표시됩니다.</p>
          )}

          <section className="usage-stats" aria-label="요약">
            <div><span>오늘 호출</span><b>{snap.userCalls}</b></div>
            <div><span>사용자 일일 한도</span><b>{snap.userLimit > 0 ? snap.userLimit : '제한 없음'}</b><small>{snap.userRemaining != null ? `잔여 ${snap.userRemaining}` : '환경변수로 설정'}</small></div>
            <div><span>이번 달 호출</span><b>{snap.apis.reduce((n, a) => n + a.monthlyCalls, 0)}</b><small>API별 월간 예산 합계</small></div>
            <div><span>분당 호출</span><b>{snap.minuteCalls}</b><small>{snap.minuteLimit > 0 ? `한도 ${snap.minuteLimit}` : '제한 없음'}</small></div>
            <div><span>중복 요청 병합</span><b>{snap.deduped}</b><small>같은 검색·장소 동시 요청</small></div>
            <div><span>DB 조회 성공</span><b>{snap.dbServed}</b><small>{dbRatio(snap)} · 절약한 GetPlace {snap.dbServed}회</small></div>
            <div><span>GetPlace 월 잔여</span><b>{getPlaceLeft(snap)}</b><small>앱 월간 예산 기준</small></div>
            <div><span>차단된 호출</span><b>{snap.blocked}</b></div>
            <div><span>오류</span><b>{snap.errors}</b></div>
          </section>

          <section className="usage-section">
            <h2>API별 사용량</h2>
            <div className="usage-rows">
              {snap.apis.map(row => (
                <div className="usage-row" key={row.api}>
                  <div className="usage-row-top">
                    <b>{row.label}</b>
                    <span className={'usage-badge level-' + row.level}>{levelText(row.level)}</span>
                  </div>
                  <div className="usage-bar" aria-hidden="true"><i style={{ width: `${pct(row)}%` }} /></div>
                  <div className="usage-row-meta">
                    <span>{row.calls}회</span>
                    <span>한도 {row.limit > 0 ? row.limit : '제한 없음'}</span>
                    {usageQuotaDead(row.api)
                      ? <span className="usage-blocked">429 차단</span>
                      : <span>잔여 {row.remaining != null ? row.remaining : '—'}</span>}
                    <span>분당 {row.minuteCalls}{row.minuteLimit > 0 ? `/${row.minuteLimit}` : ''}</span>
                    <span>이번 달 {row.monthlyCalls}{row.monthlyLimit > 0 ? `/${row.monthlyLimit}` : ''}</span>
                    <span>차단 {row.blocked}</span>
                    <span>오류 {row.errors}</span>
                    <span>병합 {row.deduped}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="usage-section">
            <h2>전체 사용자 사용량</h2>
            <p className="hint">전체 한도는 모든 사용자의 합계입니다. Supabase가 연결되지 않았을 때는 알 수 없어 —로 표시합니다.</p>
            <div className="usage-row">
              <div className="usage-row-top"><b>전체 Google 호출</b><span>{snap.globalCalls ?? '—'}회</span></div>
              <div className="usage-bar" aria-hidden="true">
                <i style={{ width: `${snap.globalLimit > 0 && snap.globalCalls != null ? Math.min(100, (snap.globalCalls / snap.globalLimit) * 100) : 0}%` }} />
              </div>
              <div className="usage-row-meta">
                <span>일일 한도 {snap.globalLimit > 0 ? snap.globalLimit : '제한 없음'}</span>
                <span>잔여 {snap.globalRemaining ?? '—'}</span>
                <span>월간 {snap.globalMonthlyCalls ?? '—'}{snap.globalMonthlyLimit > 0 ? `/${snap.globalMonthlyLimit}` : ''}</span>
                <span>월간 잔여 {snap.globalMonthlyRemaining ?? '—'}</span>
              </div>
            </div>
          </section>

          <section className="usage-section">
            <h2>기능별 사용량 <span className="hint">최근 30건</span></h2>
            <div className="usage-features">
              {snap.features.length === 0 && <span className="hint">아직 기록된 호출이 없어요.</span>}
              {snap.features.map(f => (
                <div key={f.feature}><span>{f.feature}</span><b>{f.calls}</b></div>
              ))}
            </div>
          </section>

          <section className="usage-section">
            <h2>최근 호출</h2>
            {snap.recent.length ? (
              <div className="usage-table-wrap">
                <table className="usage-table">
                  <thead><tr><th>시각</th><th>API</th><th>기능</th><th>결과</th><th>응답</th></tr></thead>
                  <tbody>
                    {snap.recent.map((e, i) => (
                      <tr key={e.at + i}>
                        <td>{timeText(e.at)}</td>
                        <td>{API_LABEL[e.api as keyof typeof API_LABEL] ?? e.api}</td>
                        <td>{e.feature || '-'}</td>
                        <td><span className={'outcome ' + e.outcome}>{OUTCOME_LABEL[e.outcome] ?? e.outcome}</span></td>
                        <td>{e.durationMs != null ? `${Math.round(e.durationMs)}ms` : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title="오늘 기록된 호출이 없어요." />}
          </section>

          <section className="usage-section usage-help">
            <h2>한도 조정 · Google 설정</h2>
            <p>앱 한도는 <code>.env.local</code>의 <code>NEXT_PUBLIC_GOOGLE_*_LIMIT</code>으로 바꿉니다(0 = 앱 제한 없음). 실제 프로젝트 할당량은 Google Cloud Console의 API 및 서비스 → 할당량에서 확인·설정하세요.</p>
            <a className="btn" href="https://console.cloud.google.com/google/maps-apis/quotas" target="_blank" rel="noreferrer">Google Cloud 할당량 열기</a>
          </section>
        </>
      )}
      <p className="usage-foot">기준 날짜: {snap?.day ?? '—'} · 집계는 Google 정책상 허용된 호출 메타데이터만 저장합니다.</p>
    </div>
  )
}
