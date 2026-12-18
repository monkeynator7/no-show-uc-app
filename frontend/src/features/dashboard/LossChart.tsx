import type { Schemas } from '../../api/client'

type Row = Schemas['SpecialtyBreakdown']

/** Stack order is fixed: hues follow the series, never the rank, so a filter never repaints. */
const SERIES = [
  { key: 'recovered', label: 'Recuperado', swatch: 'bg-series-1' },
  { key: 'open', label: 'Por recuperar', swatch: 'bg-series-2' },
  { key: 'unrecovered', label: 'Liberado sin recuperar', swatch: 'bg-series-3' },
  { key: 'no_shows', label: 'No asistió', swatch: 'bg-series-4' },
  { key: 'late_cancellations', label: 'Cancelación tardía', swatch: 'bg-series-5' },
] as const

const total = (r: Row) => SERIES.reduce((sum, s) => sum + r[s.key], 0)

/**
 * One stacked bar per specialty: every hour that was at stake and what became of it.
 * The table below is its text view, so the light-mode hues under 3:1 never carry a value alone.
 */
export function LossChart({ rows }: { rows: Row[] }) {
  const max = Math.max(1, ...rows.map(total))
  return (
    <section aria-labelledby="loss-title" className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-rule bg-paper p-4">
      <div>
        <h2 id="loss-title" className="text-base font-semibold">Qué pasó con cada hora, por especialidad</h2>
        <p className="mt-1 text-sm text-muted">
          Horas liberadas a tiempo y horas perdidas por inasistencia o cancelación tardía. Primero, la especialidad que más pierde.
        </p>
      </div>
      <ul aria-label="Leyenda" className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-3 rounded-sm ${s.swatch}`} />
            {s.label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col">
        {rows.map((r) => {
          const sum = total(r)
          return (
            <li key={r.specialty.code} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] items-center gap-3">
              <span className="truncate text-sm">{r.specialty.name}</span>
              <div className="flex min-w-0 items-center gap-2">
                <div
                  role="img"
                  aria-label={`${r.specialty.name}: ${SERIES.map((s) => `${r[s.key]} ${s.label.toLowerCase()}`).join(', ')}.`}
                  className="flex h-9 gap-0.5"
                  style={{ width: `calc((100% - 2.5rem) * ${sum / max})` }}
                >
                  {SERIES.filter((s) => r[s.key] > 0).map((s, i, shown) => (
                    <span
                      key={s.key}
                      tabIndex={0}
                      aria-label={`${s.label}: ${r[s.key]} de ${sum}`}
                      className="group relative flex h-full min-w-1 items-center outline-offset-1"
                      style={{ flexGrow: r[s.key], flexBasis: 0 }}
                    >
                      <span
                        aria-hidden
                        className={`h-5 w-full ${s.swatch} ${i === shown.length - 1 ? 'rounded-r-[4px]' : ''}`}
                      />
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute bottom-full left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-1 text-xs text-paper group-hover:block group-focus-visible:block"
                      >
                        {r.specialty.name}, {s.label.toLowerCase()}: {r[s.key]} de {sum}
                      </span>
                    </span>
                  ))}
                </div>
                <span className="num w-8 shrink-0 text-sm text-ink-2">{sum}</span>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
