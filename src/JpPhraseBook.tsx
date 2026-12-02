/**
 * @file JpPhraseBook.tsx — 여행 도구의 '상황별 일본어' (정적 표현 + 복사 + 큰 글자)
 *
 * 역할: 8가지 상황의 일본어 원문·발음·한국어 의미를 보여주고, 원문을 복사하거나 큰 글자로 띄운다.
 * 의존성: `jpPhrases`(정적 데이터), `copy.ts`(기존 클립보드 유틸), `ui`(Button·Modal·Toast).
 * 데이터 흐름: 카테고리 상태 → 표현 목록(렌더) → 복사/큰 글자. 저장·전송·번역 API 없음.
 * 재사용: 기존 `.chips`·`.btn`·`.hint`·토큰과 공통 Modal/Toast/Button 만 쓴다.
 * 학습 문법: useState(선택 카테고리·복사 알림·큰 글자 대상), async/await, 리스트 map, 조건부 렌더.
 */

import { useState } from 'react'
import { copyText } from './copy'
import { JP_PHRASE_CATEGORIES, JP_PHRASE_CHECKED_AT, type JpPhrase } from './jpPhrases'
import { Button, Modal, Toast } from './ui'

export function JpPhraseBook() {
  const [cat, setCat] = useState(JP_PHRASE_CATEGORIES[0]?.id ?? '')
  const [copied, setCopied] = useState<string | null>(null)
  const [big, setBig] = useState<JpPhrase | null>(null)
  const current = JP_PHRASE_CATEGORIES.find(c => c.id === cat) ?? JP_PHRASE_CATEGORIES[0]

  // 기존 copyText 를 쓰고, 성공·실패를 사용자에게 그대로 알린다(실패를 숨기지 않는다).
  const copy = async (phrase: JpPhrase) => {
    const ok = await copyText(phrase.ja)
    setCopied(ok ? `일본어 원문을 복사했어요 — ${phrase.ja}` : '복사하지 못했어요. 원문을 길게 눌러 복사해 주세요.')
  }

  return (
    <section className="jp-tools" aria-label="상황별 일본어">
      <h3>상황별 일본어</h3>
      <p className="hint">
        한국어 의미로 찾고, 일본어 원문을 그대로 보여주거나 복사해 현지에서 쓰세요. 확인일 {JP_PHRASE_CHECKED_AT} ·
        자동 번역 API 없이 정적 표현만 담았어요. 네트워크가 끊겨도 이 화면은 그대로 보여요.
      </p>

      <div className="chips" role="group" aria-label="상황 선택">
        {JP_PHRASE_CATEGORIES.map(group => (
          <button
            key={group.id}
            type="button"
            className={'btn' + (group.id === current?.id ? ' on' : '')}
            aria-pressed={group.id === current?.id}
            onClick={() => setCat(group.id)}
          >{group.label}</button>
        ))}
      </div>
      {current && <p className="hint">{current.intro}</p>}

      <ul className="jp-phrases">
        {current?.phrases.map(phrase => (
          <li key={phrase.ja} className="jp-phrase">
            <div className="jp-phrase-main">
              <b lang="ja">{phrase.ja}</b>
              <span>{phrase.reading}</span>
              <small>{phrase.ko}{phrase.note ? ` · ${phrase.note}` : ''}</small>
            </div>
            <div className="jp-phrase-actions">
              <button type="button" className="btn" onClick={() => void copy(phrase)}>복사</button>
              <button type="button" className="btn" onClick={() => setBig(phrase)}>크게 보기</button>
            </div>
          </li>
        ))}
      </ul>

      {copied && <Toast onClose={() => setCopied(null)}>{copied}</Toast>}
      {big && (
        <Modal label="일본어 크게 보기" onClose={() => setBig(null)} bodyClassName="jp-big-body">
          <p className="jp-big" lang="ja">{big.ja}</p>
          <p className="jp-big-reading">{big.reading}</p>
          <p className="hint">{big.ko}</p>
          <div className="jp-big-actions">
            <Button variant="primary" onClick={() => void copy(big)}>일본어 복사</Button>
            <Button onClick={() => setBig(null)}>닫기</Button>
          </div>
        </Modal>
      )}
    </section>
  )
}
