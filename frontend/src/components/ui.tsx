import { AlertTriangle, Check, Copy, LoaderCircle, Phone } from 'lucide-react'
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { AppointmentStatus } from '../lib/format'
import { STATUS_LABEL, telHref } from '../lib/format'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-accent text-accent-ink hover:bg-accent-hover active:translate-y-px border border-transparent',
  secondary:
    'bg-paper text-ink border border-rule-strong hover:bg-paper-3 active:translate-y-px',
  ghost: 'bg-transparent text-ink-2 border border-transparent hover:bg-paper-3 hover:text-ink',
  danger:
    'bg-paper text-error border border-error hover:bg-no-show-bg active:translate-y-px',
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
  loading?: boolean
  icon?: ReactNode
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  disabled,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const sizing = size === 'sm' ? 'h-8 px-3 text-sm gap-1.5' : 'h-10 px-4 text-[0.9375rem] gap-2'
  return (
    <button
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`inline-flex cursor-pointer items-center justify-center rounded-[var(--radius-control)] font-medium whitespace-nowrap transition-[background-color,color,transform] duration-[var(--dur-micro)] disabled:cursor-not-allowed disabled:opacity-55 ${sizing} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {loading ? <LoaderCircle aria-hidden className="size-4 animate-spin" /> : icon}
      {children}
    </button>
  )
}

const STATUS_STYLE: Record<AppointmentStatus, string> = {
  scheduled: 'bg-scheduled-bg text-scheduled-ink',
  confirmed: 'bg-confirmed-bg text-confirmed-ink',
  arrived: 'bg-arrived-bg text-arrived-ink',
  attended: 'bg-attended-bg text-attended-ink',
  cancelled: 'bg-cancelled-bg text-cancelled-ink line-through decoration-1',
  no_show: 'bg-no-show-bg text-no-show-ink',
}

export function StatusBadge({ status }: { status: AppointmentStatus }) {
  return (
    <span
      className={`inline-flex h-6 items-center rounded px-2 text-xs font-medium ${STATUS_STYLE[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  )
}

export function RiskBadge({ count, compact = false }: { count: number; compact?: boolean }) {
  const label = `Riesgo de inasistencia: ${count} inasistencias en 90 días`
  return (
    <span
      className="inline-flex h-6 items-center gap-1 rounded bg-risk-bg px-1.5 text-xs font-medium text-risk-ink"
      title={label}
    >
      <AlertTriangle aria-hidden className="size-3.5" />
      {compact ? <span className="sr-only">{label}</span> : 'Riesgo de inasistencia'}
    </span>
  )
}

/** The phone is the tool: large, one click to call, one to copy. */
export function PhoneLink({ phone, large = false }: { phone: string; large?: boolean }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(phone)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard blocked: the number stays visible to read out.
    }
  }
  return (
    <span className="inline-flex items-center gap-1">
      <a
        href={telHref(phone)}
        className={`num inline-flex items-center gap-1.5 rounded font-semibold text-link underline-offset-2 hover:underline ${large ? 'text-xl' : 'text-sm'}`}
      >
        <Phone aria-hidden className={large ? 'size-5' : 'size-3.5'} />
        {phone}
      </a>
      <button
        type="button"
        onClick={copy}
        className="inline-flex size-8 cursor-pointer items-center justify-center rounded text-muted hover:bg-paper-3 hover:text-ink"
        aria-label={copied ? 'Teléfono copiado' : `Copiar teléfono ${phone}`}
      >
        {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      </button>
    </span>
  )
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded bg-paper-3 ${className}`} />
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-error/40 bg-no-show-bg p-4 text-no-show-ink">
      <p className="font-medium">{message}</p>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-dashed border-rule-strong p-6 text-center">
      <p className="font-medium text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  )
}

const PRIORITY_STYLE = {
  high: 'bg-accent text-accent-ink',
  medium: 'bg-accent-soft text-accent',
  low: 'border border-rule-strong text-ink-2',
} as const
const PRIORITY_TEXT = { high: 'Prioridad alta', medium: 'Prioridad media', low: 'Prioridad baja' } as const

export function PriorityBadge({ priority }: { priority: keyof typeof PRIORITY_STYLE }) {
  return (
    <span className={`inline-flex h-6 items-center rounded px-2 text-xs font-medium ${PRIORITY_STYLE[priority]}`}>
      {PRIORITY_TEXT[priority]}
    </span>
  )
}
