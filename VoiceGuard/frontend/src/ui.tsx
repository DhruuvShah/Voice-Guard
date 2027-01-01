import { useState, type ReactNode, type InputHTMLAttributes } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, LoaderCircle, AlertCircle, type LucideIcon } from 'lucide-react'
import { Lens } from './glass/Glass'

export function Field({
  label,
  icon: Icon,
  type = 'text',
  ...props
}: {
  label: string
  icon?: LucideIcon
} & InputHTMLAttributes<HTMLInputElement>) {
  const [visible, show] = useState(false)
  return (
    <label className="field-label">
      {label}
      <span className="input-wrap">
        {Icon && <Icon size={19} />}
        <input type={visible ? 'text' : type} {...props} />
        {type === 'password' && (
          <button
            type="button"
            className="icon-btn"
            aria-label={visible ? 'Hide ' + label : 'Show ' + label}
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff /> : <Eye />}
          </button>
        )}
      </span>
    </label>
  )
}
export function Primary({
  children,
  busy = false,
  disabled = false,
}: {
  children: ReactNode
  busy?: boolean
  disabled?: boolean
}) {
  return (
    <button className="btn primary" disabled={disabled || busy} type="submit">
      <Lens>
        <span className="blue-fill" />
      </Lens>
      <span className="inline-flex items-center gap-2 relative">
        {busy ? <LoaderCircle className="spin" /> : children}
      </span>
    </button>
  )
}
export function Notice({ error }: { error?: string }) {
  return error ? (
    <div className="notice error" role="alert">
      <AlertCircle size={18} />
      {error}
    </div>
  ) : null
}
export function Page({
  title,
  sub,
  children,
  wide = false,
}: {
  title: string
  sub?: string
  children: ReactNode
  wide?: boolean
}) {
  return (
    <section className={wide ? 'page wide' : 'page'}>
      <Link className="back" to="/">
        <ArrowLeft size={17} /> Home
      </Link>
      <h1>{title}</h1>
      {sub && <p className="subtitle">{sub}</p>}
      {children}
    </section>
  )
}
export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={'panel ' + className}>{children}</div>
}
export function Loading() {
  return (
    <p className="flex gap-2 items-center justify-center p-6" role="status">
      <LoaderCircle className="spin" /> Loading…
    </p>
  )
}
export function Badge({ icon: Icon, color = 'blue' }: { icon: LucideIcon; color?: string }) {
  return (
    <span className={'badge ' + color}>
      <Icon size={22} />
    </span>
  )
}
