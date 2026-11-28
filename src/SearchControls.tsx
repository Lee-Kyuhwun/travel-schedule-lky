/**
 * @file SearchControls.tsx — 장소 검색 입력과 카테고리 칩 (지도 오버레이 + 넓은 화면 좌측 패널 공용)
 *
 * 역할: 같은 검색어·카테고리 상태를 지도 위와 결과 패널 어디서든 조작한다.
 * 의존성: `logic.ts`(CATS, Cat), `Cover.tsx`(아이콘).
 * 데이터 흐름: 부모(Editor)가 q·cat 상태를 소유하고, 이 컴포넌트는 값과 콜백만 받는다.
 * Java 대응: 같은 모델을 공유하는 재사용 뷰 조각(detail fragment).
 * 학습 문법: 제어 컴포넌트, 이벤트 핸들러, props 구조 분해, 조건부 클래스.
 */

import type { FormEvent } from 'react'
import { CATS, type Cat } from './logic'
import { CAT_ICON, I, Icon } from './Cover'

type SearchProps = {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  ariaLabel?: string
  placeholder?: string
  className?: string
}

/** 검색어를 입력하고 Enter/버튼으로 제출하는 폼. 지도와 좌측 패널이 같은 상태를 쓴다. */
export function PlaceSearchForm({
  value,
  onChange,
  onSubmit,
  ariaLabel = '장소 검색',
  placeholder = '가게·관광지·주소 검색',
  className = '',
}: SearchProps) {
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (value.trim()) onSubmit()
  }

  return (
    <form className={'map-search' + (className ? ' ' + className : '')} role="search" onSubmit={submit}>
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        autoComplete="off"
        enterKeyHint="search"
      />
      <button type="submit" className="icon" aria-label="검색"><Icon d={I.search} /></button>
    </form>
  )
}

/** 카테고리 버튼 묶음. 선택한 카테고리를 다시 누르면 Editor가 API 호출 없이 패널만 연다. */
export function CategoryChips({ cat, onPick, className = '' }: {
  cat: Cat
  onPick: (cat: Cat) => void
  className?: string
}) {
  return (
    <div className={'map-chips' + (className ? ' ' + className : '')} role="group" aria-label="카테고리">
      {CATS.filter(c => !c.hidden).map(c => (
        <button key={c.id} type="button" className={cat === c.id ? 'on' : ''} aria-pressed={cat === c.id} onClick={() => onPick(c.id)}>
          <Icon d={CAT_ICON[c.id]} size={14} />{c.label}
        </button>
      ))}
    </div>
  )
}

/** 좁은 좌측 패널(600–839px)에서는 칩 대신 한 줄 select 로 세로 공간을 지킨다. */
export function CategorySelect({ cat, onPick }: { cat: Cat; onPick: (cat: Cat) => void }) {
  return (
    <label className="pane-cat">
      <span>카테고리</span>
      <select value={cat} onChange={e => onPick(e.target.value as Cat)}>
        {CATS.filter(c => !c.hidden).map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </label>
  )
}
