/**
 * @file src/ui/index.tsx — PINLOG 공통 UI 프리미티브
 *
 * DESIGN.md 의 컴포넌트 명세를 코드로 고정한다. 화면 컴포넌트는 이 파일의
 * Button/Header/BottomNavigation/SectionTitle/PlaceCard/PlaceList/FilterChip/
 * SearchInput/Modal/BottomSheet/Toast/EmptyState 를 우선 사용한다.
 * 스타일은 design-tokens.css 와 ui-system.css 에만 둔다.
 */
import { useEffect, useRef, type ButtonHTMLAttributes, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { I, Icon } from '../Cover'

type Variant = 'default' | 'primary' | 'strong' | 'ghost' | 'danger' | 'glass'
type Size = 'sm' | 'md' | 'lg'

const VARIANT_CLASS: Record<Variant, string> = {
  default: '',
  primary: 'primary',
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
}

export function SearchInput({ label, wrapperClassName = '', onClear, onSubmit, value, ...rest }: SearchInputProps) {
  const content = (
    <>
      <Icon d={I.search} size={18} />
      <input type="search" aria-label={label} value={value} {...rest} />
      {value && onClear && <IconButton label="검색어 지우기" onClick={onClear}><Icon d={I.close} size={16} /></IconButton>}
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
  openLabel?: string
  action?: ReactNode
}

/** 목록 한 줄. 이미지/아이콘은 media, 저장·삭제는 action 으로 넘긴다. */
export function PlaceCard({ title, meta, description, media, badges, note, selected = false, onOpen, openLabel, action }: PlaceCardProps) {
  return (
    <li className={'ui-place-card' + (selected ? ' is-selected' : '')}>
      <button type="button" className="ui-place-card-main" aria-pressed={selected} aria-label={openLabel} onClick={onOpen}>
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

export function EmptyState({ title, description, action, className = '' }: {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={['empty', className].filter(Boolean).join(' ')}>
      <p>{title}</p>
      {description && <p className="hint">{description}</p>}
      {action}
    </div>
  )
}

export function Toast({ children, onClose, closeLabel = '닫기' }: { children: ReactNode; onClose?: () => void; closeLabel?: string }) {
  return (
    <div className="ui-toast" role="status" aria-live="polite">
      <span>{children}</span>
      {onClose && <button type="button" className="link" onClick={onClose}>{closeLabel}</button>}
    </div>
  )
}

/** 네이티브 dialog: Esc, 포커스 가두기, 배경 inert 를 브라우저가 처리한다. */
export function Modal({ onClose, label, className = '', children }: {
  onClose: () => void
  label: string
  className?: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => { if (dialog?.open) dialog.close() }
  }, [])
  return (
    <dialog
      ref={ref}
      className={['th-modal', className].filter(Boolean).join(' ')}
      aria-label={label}
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <div className="th-modal-body">{children}</div>
    </dialog>
  )
}

export function BottomSheet({ label, peek = false, className = '', children }: {
  label: string
  peek?: boolean
  className?: string
  children: ReactNode
}) {
  return <aside className={['sheet', peek ? 'peek' : '', className].filter(Boolean).join(' ')} aria-label={label}>{children}</aside>
}
