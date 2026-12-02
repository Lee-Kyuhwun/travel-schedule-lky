/**
 * @file JpSafetyGuide.tsx — 여행 도구의 '긴급·안전 정보' (읽기 전용)
 *
 * 역할: 긴급 전화·총영사관·여권 분실·지진·재난·의료기관·관광객 지원·공식 링크를 한곳에 접어서 보여준다.
 *       급할 때 바로 걸 수 있게 전화번호는 접지 않고 맨 위에 둔다.
 * 의존성: `jpSafety`(확인된 정적 데이터), `freshness`(확인일 표시). API·geolocation 호출 없음.
 * 데이터 흐름: jpSafety 상수 → 이 컴포넌트(렌더만). 저장·전송 없음. 모든 값이 번들에 있다(네트워크 없이 읽힘).
 * 재사용: 기존 `.btn`·`.link`·`.chips`·`.hint`·토큰만 쓴다. 새 색·새 내비·새 모달 없음(details 사용).
 * 학습 문법: 중첩 컴포넌트, 리스트 map, 조건부 렌더, 구조 분해 props, 접근성(aria-label·details/summary).
 */

import { freshnessSuffix } from './freshness'
import {
  JP_CONSULATE, JP_DISASTER, JP_MEDICAL, JP_PASSPORT_LOSS, JP_SAFETY_CHECKED_AT, JP_SAFETY_LINKS,
  JP_SAFETY_PHONES, JP_SAFETY_SOURCES, JP_TOURIST_SUPPORT, type SafetyLink, type SafetyStep,
} from './jpSafety'

export function JpSafetyGuide() {
  return (
    <section className="jp-tools" aria-label="긴급·안전 정보">
      <h3>긴급·안전 정보</h3>
      <p className="hint">
        일본에서 급할 때 바로 거는 번호예요. 공식 페이지 확인일 {JP_SAFETY_CHECKED_AT}
        {freshnessSuffix({ kind: 'entrySafety', checkedAt: JP_SAFETY_CHECKED_AT, sourceKind: 'official', sourceUrl: JP_SAFETY_SOURCES[0]?.url ?? null })}.
        운영시간·수수료는 바뀔 수 있으니 방문 전에 공식 링크에서 다시 확인하세요.
      </p>

      <ul className="jp-phones">
        {JP_SAFETY_PHONES.map(phone => (
          <li key={phone.label}>
            <a className="btn" href={phone.tel} aria-label={`${phone.label} ${phone.value}번으로 전화`}>전화 {phone.value}</a>
            <span><b>{phone.label}</b>{phone.note && <small>{phone.note}</small>}</span>
          </li>
        ))}
      </ul>

      <details className="jp-detail">
        <summary>주오사카 대한민국 총영사관</summary>
        <dl>
          <div><dt>관할</dt><dd>{JP_CONSULATE.jurisdiction}</dd></div>
          <div><dt>주소</dt><dd>{JP_CONSULATE.address}<br />{JP_CONSULATE.addressKo}</dd></div>
          <div><dt>오시는 길</dt><dd>{JP_CONSULATE.access}</dd></div>
          {JP_CONSULATE.hours.map(hours => <div key={hours}><dt>운영시간</dt><dd>{hours}</dd></div>)}
          {JP_CONSULATE.emails.map(email => (
            <div key={email.value}><dt>{email.label}</dt><dd><a className="link" href={`mailto:${email.value}`}>{email.value}</a></dd></div>
          ))}
        </dl>
        <p className="hint">{JP_CONSULATE.note}</p>
        <SafetyLinks links={[JP_CONSULATE.source]} />
      </details>

      <details className="jp-detail">
        <summary>여권 분실 대응</summary>
        <SafetySteps steps={JP_PASSPORT_LOSS.steps} />
        <SafetyLinks links={JP_PASSPORT_LOSS.links} />
        <p className="hint">{JP_PASSPORT_LOSS.note}</p>
      </details>

      <details className="jp-detail">
        <summary>지진·재난 발생 시</summary>
        <SafetySteps steps={JP_DISASTER.steps} />
        <SafetyLinks links={JP_DISASTER.links} />
        <p className="hint">{JP_DISASTER.note}</p>
      </details>

      <details className="jp-detail">
        <summary>외국인 의료기관</summary>
        <SafetySteps steps={JP_MEDICAL.steps} />
        <SafetyLinks links={JP_MEDICAL.links} />
        <p className="hint">{JP_MEDICAL.note}</p>
      </details>

      <details className="jp-detail">
        <summary>관광객 지원 서비스</summary>
        <ul className="jp-support">
          {JP_TOURIST_SUPPORT.map(service => (
            <li key={service.name}>
              <b>{service.name}</b>
              <span>{service.detail}</span>
              {service.note && <small>{service.note}</small>}
              <span className="jp-support-links">
                {service.tel && <a className="btn" href={service.tel} aria-label={`${service.name} 전화`}>전화</a>}
                <a className="link" href={service.source.url} target="_blank" rel="noreferrer">{service.source.label} ↗</a>
              </span>
            </li>
          ))}
        </ul>
      </details>

      <details className="jp-detail">
        <summary>공식 재난·안전 정보 링크</summary>
        <SafetyLinks links={JP_SAFETY_LINKS} />
      </details>

      <p className="hint">
        확인 출처:{' '}
        {JP_SAFETY_SOURCES.map((source, i) => (
          <span key={source.url}>{i > 0 ? ', ' : ''}<a href={source.url} target="_blank" rel="noreferrer">{source.label}</a></span>
        ))}
      </p>
    </section>
  )
}

function SafetySteps({ steps }: { steps: SafetyStep[] }) {
  return (
    <ol className="jp-steps">
      {steps.map(step => (
        <li key={step.title}><b>{step.title}</b><span>{step.detail}</span></li>
      ))}
    </ol>
  )
}

function SafetyLinks({ links }: { links: SafetyLink[] }) {
  return (
    <ul className="jp-links">
      {links.map(link => (
        <li key={link.url}>
          <a className="link" href={link.url} target="_blank" rel="noreferrer">{link.label} ↗</a>
          {link.note && <small>{link.note}</small>}
        </li>
      ))}
    </ul>
  )
}
