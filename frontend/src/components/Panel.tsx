import { X } from 'lucide-react'
import type { ReactNode } from 'react'

/** The docked detail panel's frame: a heading, a close button, a scrolling body. */
export function Panel({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: ReactNode
  subtitle?: ReactNode
  onClose?: () => void
  children: ReactNode
}) {
  return (
    <section className="flex min-h-0 flex-1 flex-col" aria-labelledby="panel-title">
      <div className="flex items-start gap-3 border-b border-rule px-5 py-3">
        <div className="min-w-0 flex-1">
          <h2 id="panel-title" className="text-lg font-semibold">{title}</h2>
          {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="-mr-2 inline-flex size-9 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted hover:bg-paper-3 hover:text-ink"
          >
            <X aria-hidden className="size-5" />
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
    </section>
  )
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
      {items.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted">{k}</dt>
          <dd className="m-0 text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
