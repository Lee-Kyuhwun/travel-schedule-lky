/**
 * @file src/ui/index.tsx — PINLOG 공통 UI 프리미티브
 *
 * DESIGN.md 의 컴포넌트 명세를 코드로 고정한다. 화면 컴포넌트는 이 파일의
 * Button/Header/BottomNavigation/SectionTitle/PlaceCard/PlaceList/FilterChip/
 * SearchInput/Modal/BottomSheet/Toast/EmptyState/Badge/ErrorState 를 우선 사용한다.
 * 스타일은 design-tokens.css 와 ui-system.css 에만 둔다.
 */
import { useEffect, useRef, type ButtonHTMLAttributes, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { I, Icon } from '../Cover'

type Variant = 'default' | 'primary' | 'secondary' | 'strong' | 'ghost' | 'danger' | 'glass'
type Size = 'sm' | 'md' | 'lg'

const VARIANT_CLASS: Record<Variant, string> = {
  default: '',
  primary: 'primary',
  secondary: 'secondary',
  strong: 'strong',
  ghost: 'ghost',
  danger: 'danger',
  glass: 'glass',
}

const SIZE_CLASS: Record<Size, string> = { sm: '', md: '', lg: 'big' }

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant
  size?: Size
  block?: boolean
}

export function Button({ variant = 'default', size = 'md', block = false, className = '', type = 'button', ...rest }: ButtonProps) {
  const classes = ['btn', VARIANT_CLASS[variant], SIZE_CLASS[size], block ? 'is-block' : '', className].filter(Boolean).join(' ')
  return <button type={type} className={classes} {...rest} />
}

/**
 * '더 보기' 버튼. 스크롤로 화면에 **들어오는 순간** 자동으로 눌려 다음 항목을 붙인다(무한 스크롤).
 * 관찰자는 버튼이 있는 동안 하나만 두어, 붙인 뒤에도 버튼이 계속 보이면 다시 누르지 않는다
 * (이미지 로딩 전 짧은 행 때문에 전체를 연쇄로 불러오던 문제 방지). 다시 스크롤해 들어오면 또 불러온다.
 * 버튼 자체는 키보드·보조기기·IntersectionObserver 미지원 환경을 위해 그대로 남긴다.
 */
export function MoreButton({ onMore, disabled, className = 'btn', children }: {
  onMore: () => void
  disabled?: boolean
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const latest = useRef(onMore)
  latest.current = onMore
  useEffect(() => {
    const el = ref.current
    if (disabled || !el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => { if (entry?.isIntersecting) latest.current() }, { rootMargin: '0px 0px 200px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [disabled])
  return <button ref={ref} type="button" className={className} disabled={disabled} onClick={onMore}>{children}</button>
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string
}

export function IconButton({ label, className = '', type = 'button', children, ...rest }: IconButtonProps) {
  return <button type={type} className={['icon', className].filter(Boolean).join(' ')} aria-label={label} {...rest}>{children}</button>
}

export type NavItem = {
  id: string
  label: string
  icon: string
  active?: boolean
  onClick?: () => void
}

export function BottomNavigation({ items, label }: { items: NavItem[]; label: string }) {
  return (
    <nav className={`bnav bnav-${items.length}`} aria-label={label}>
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          className={item.active ? 'on' : ''}
          aria-current={item.active ? 'page' : undefined}
          onClick={item.onClick}
        >
          <Icon d={item.icon} size={22} />
          {item.label}
        </button>
      ))}
    </nav>
  )
}

export function Header({ title, meta, onBack, backLabel = '뒤로', actions, className = '' }: {
  title?: ReactNode
  meta?: ReactNode
  onBack?: () => void
  backLabel?: string
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={['ui-header', className].filter(Boolean).join(' ')}>
      {onBack && <IconButton label={backLabel} onClick={onBack}><Icon d={I.back} size={22} /></IconButton>}
      {title != null && <h1>{title}</h1>}
      {meta != null && <span className="pill">{meta}</span>}
      {actions && <div className="ui-header-actions">{actions}</div>}
    </header>
  )
}

export function SectionTitle({ title, note, action, className = '' }: {
  title: ReactNode
  note?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={['ui-section-head', className].filter(Boolean).join(' ')}>
      <div>
        <h2>{title}</h2>
        {note && <p className="hint">{note}</p>}
      </div>
      {action}
    </div>
  )
}

type FilterChipProps = {
  active: boolean
  onClick: () => void
  children: ReactNode
  className?: string
  ariaLabel?: string
}

export function FilterChip({ active, onClick, children, className = '', ariaLabel }: FilterChipProps) {
  return (
    <button type="button" aria-pressed={active} aria-label={ariaLabel} className={[className, active ? 'on' : ''].filter(Boolean).join(' ')} onClick={onClick}>
      {children}
    </button>
  )
}

type SearchInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & {
  label: string
  wrapperClassName?: string
  onClear?: () => void
  onSubmit?: (event: FormEvent) => void
  submitLabel?: string
  submitDisabled?: boolean
}

export function SearchInput({ label, wrapperClassName = '', onClear, onSubmit, submitLabel, submitDisabled = false, value, ...rest }: SearchInputProps) {
  const content = (
    <>
      <Icon d={I.search} size={18} />
      <input type="search" aria-label={label} value={value} {...rest} />
      {value && onClear && <IconButton label="검색어 지우기" onClick={onClear}><Icon d={I.close} size={16} /></IconButton>}
      {onSubmit && submitLabel && <Button type="submit" disabled={submitDisabled}>{submitLabel}</Button>}
    </>
  )
  const className = ['ui-search', wrapperClassName].filter(Boolean).join(' ')
  if (onSubmit) return <form className={className} role="search" onSubmit={onSubmit}>{content}</form>
  return <div className={className}>{content}</div>
}

export type PlaceCardProps = {
  title: ReactNode
  meta?: ReactNode
  description?: ReactNode
  media?: ReactNode
  badges?: ReactNode
  note?: ReactNode
  selected?: boolean
  onOpen: () => void
  /** @deprecated 접근 이름은 카드의 실제 텍스트에서 만든다. 호환을 위해 받기만 한다. */
  openLabel?: string
  action?: ReactNode
}

/** 목록 한 줄. 이미지/아이콘은 media, 저장·삭제는 action 으로 넘긴다. */
export function PlaceCard({ title, meta, description, media, badges, note, selected = false, onOpen, action }: PlaceCardProps) {
  return (
    <li className={'ui-place-card' + (selected ? ' is-selected' : '')}>
      <button type="button" className="ui-place-card-main" aria-pressed={selected} onClick={onOpen}>
        {media && <span className="ui-place-card-media">{media}</span>}
        <span className="ui-place-card-body">
          <b>{title}</b>
          {meta && <span className="ui-place-card-meta">{meta}</span>}
          {description && <span className="ui-place-card-desc">{description}</span>}
          {badges && <span className="ui-place-card-badges">{badges}</span>}
          {note}
        </span>
      </button>
      {action && <div className="ui-place-card-action">{action}</div>}
    </li>
  )
}

export function PlaceList({ children, label, className = '' }: { children: ReactNode; label?: string; className?: string }) {
  return <ul className={['ui-place-list', className].filter(Boolean).join(' ')} aria-label={label}>{children}</ul>
}

export type BadgeTone = 'neutral' | 'action' | 'success' | 'warning' | 'danger'

/** 짧은 상태 라벨. 색은 토큰만 쓰고, 긴 문장은 Badge 대신 일반 텍스트로 둔다. */
export function Badge({ children, tone = 'neutral', className = '' }: {
  children: ReactNode
  tone?: BadgeTone
  className?: string
}) {
  return (
    <span className={['badge', `badge-${tone}`, className].filter(Boolean).join(' ')}>{children}</span>
  )
}

export function EmptyState({ title, description, action, className = '', role }: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  role?: 'status' | 'alert'
}) {
  return (
    <div className={['empty', className].filter(Boolean).join(' ')} role={role}>
      <p>{title}</p>
      {description && <p className="hint">{description}</p>}
      {action && <div className="empty-action">{action}</div>}
    </div>
  )
}

/** 오류를 빈 결과로 숨기지 않고, 원인 설명과 재시도 CTA 하나를 보여준다. */
export function ErrorState({ title, description, onRetry, retryLabel = '다시 시도', action, className = '' }: {
  title: ReactNode
  description?: ReactNode
  onRetry?: () => void
  retryLabel?: string
  action?: ReactNode
  className?: string
}) {
  const primary = onRetry
    ? <Button variant="primary" onClick={onRetry}>{retryLabel}</Button>
    : action
  return <EmptyState className={['ui-error', className].filter(Boolean).join(' ')} role="alert" title={title} description={description} action={primary} />
}

export function Toast({ children, onClose, closeLabel = '닫기', className = '' }: {
  children: ReactNode
  onClose?: () => void
  closeLabel?: string
  className?: string
}) {
  return (
    <div className={['ui-toast', className].filter(Boolean).join(' ')} role="status" aria-live="polite">
      <span>{children}</span>
      {onClose && <button type="button" className="link" onClick={onClose}>{closeLabel}</button>}
    </div>
  )
}

/** 네이티브 dialog: Esc, 포커스 가두기, 배경 inert 를 브라우저가 처리한다. */
export function Modal({ onClose, label, className = '', bodyClassName = 'th-modal-body', children }: {
  onClose: () => void
  label: string
  className?: string
  /** 화면 전용 dialog 가 기존 본문 패딩을 유지해야 할 때 교체한다. */
  bodyClassName?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (dialog && !dialog.open) dialog.showModal()
    return () => {
      if (dialog?.open) dialog.close()
      // 네이티브 dialog의 복원이 브라우저마다 다르므로 연 트리거로 명시적으로 돌려준다.
      if (trigger?.isConnected) trigger.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={['th-modal', className].filter(Boolean).join(' ')}
      aria-label={label}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
      onKeyDown={event => {
        if (event.key !== 'Tab' || !ref.current) return
        const items = [...ref.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
          .filter(el => el.getClientRects().length > 0)
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
        else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      }}
    >
      <div className={bodyClassName}>{children}</div>
    </dialog>
  )
}

export function BottomSheet({ label, peek = false, className = '', onClose, children }: {
  label: string
  peek?: boolean
  className?: string
  /** 닫기 동작. 넘기면 Esc로 닫고 열기 전 포커스로 돌려준다. */
  onClose?: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)

  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    // 비모달 시트는 열릴 때 첫 컨트롤로 포커스를 옮겨 키보드 사용자가 내용부터 읽게 한다.
    const first = [...(ref.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? [])]
      .find(element => element.getClientRects().length > 0)
    first?.focus({ preventScroll: true })
    return () => {
      // 라우트 이동 등으로 사라져도 사용자가 누른 트리거로 돌려준다.
      if (trigger?.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (!onClose) return
    const onKey = (event: KeyboardEvent) => {
      // 시트 위에 네이티브 dialog가 열려 있으면 Esc는 dialog가 먼저 처리한다.
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      onClose()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <aside ref={ref} className={['sheet', peek ? 'peek' : '', className].filter(Boolean).join(' ')} role="dialog" aria-label={label}>
      {children}
    </aside>
  )
}
