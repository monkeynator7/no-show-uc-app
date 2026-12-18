import { Navigate, useSearchParams } from 'react-router'
import { useDashboard } from '../../api/hooks'
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/ui'
import { formatDay } from '../../lib/format'
import { canSeePanel } from '../../lib/roles'
import { useCurrentStaff } from '../../lib/useStaff'
import { LossChart } from './LossChart'
import { OfferHistory } from './OfferHistory'

type Data = NonNullable<ReturnType<typeof useDashboard>['data']>

const percent = new Intl.NumberFormat('es-CL', { style: 'percent', maximumFractionDigits: 0 })

/** Only the manager reaches the panel; anyone else lands on the agenda. */
export function DashboardRoute() {
  const staff = useCurrentStaff()
  return canSeePanel(staff.role) ? <DashboardPage /> : <Navigate to="/" replace />
}

/** The manager's question: how many slots came back, and where are hours being lost. */
export function DashboardPage() {
  const [params, setParams] = useSearchParams()
  const from = params.get('desde')
  const to = params.get('hasta')
  const query = useDashboard(from, to)
  const range = query.data ? { from: query.data.from_date, to: query.data.to_date } : null

  const setRange = (next: { from: string; to: string } | null) =>
    setParams((prev) => {
      const p = new URLSearchParams(prev)
      p.delete('desde')
      p.delete('hasta')
      if (next) {
        p.set('desde', next.from)
        p.set('hasta', next.to)
      }
      return p
    })

  return (
    <main className="min-h-0 flex-1 overflow-y-auto" aria-labelledby="dashboard-title">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-5 lg:px-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <h1 id="dashboard-title" className="text-xl font-semibold">Panel de cupos</h1>
            <p className="mt-1 text-sm text-muted">
              {range ? `Cupos del ${formatDay(range.from)} al ${formatDay(range.to)}, por fecha de la cita.` : 'Cargando…'}
            </p>
          </div>
          {range && (
            <form
              aria-label="Rango de fechas"
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const data = new FormData(e.currentTarget)
                setRange({ from: String(data.get('from')), to: String(data.get('to')) })
              }}
            >
              <label className="flex flex-col gap-1 text-sm font-medium">
                Desde
                <input key={range.from} name="from" type="date" required defaultValue={range.from} className="num h-10 rounded-[var(--radius-control)] border border-rule-strong bg-paper px-2 font-normal" />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Hasta
                <input key={range.to} name="to" type="date" required defaultValue={range.to} className="num h-10 rounded-[var(--radius-control)] border border-rule-strong bg-paper px-2 font-normal" />
              </label>
              <Button type="submit">Ver</Button>
              <Button variant="ghost" disabled={!from && !to} onClick={() => setRange(null)}>
                Esta semana
              </Button>
            </form>
          )}
        </div>

        {query.isPending ? (
          <div aria-busy aria-label="Cargando panel" className="flex flex-col gap-4">
            <div className="grid gap-3 md:grid-cols-4">
              {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
            </div>
            <Skeleton className="h-64" />
          </div>
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
        ) : (
          <Body data={query.data} />
        )}

        {range && <OfferHistory key={`${range.from}:${range.to}`} from={range.from} to={range.to} />}
      </div>
    </main>
  )
}

function Body({ data }: { data: Data }) {
  const t = data.totals
  const lost = t.no_shows + t.late_cancellations + t.unrecovered
  if (t.released === 0 && lost === 0) {
    return (
      <EmptyState title="Sin cupos liberados ni perdidos en estas fechas.">
        Los datos de la demo cubren del 16 al 18 de diciembre de 2026.
      </EmptyState>
    )
  }
  return (
    <>
      <section aria-label="Resumen" className="grid gap-3 md:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
        <div className="rounded-[var(--radius-card)] border border-rule bg-paper p-4">
          <p className="text-sm text-muted">Cupos recuperados</p>
          <p className="mt-1 text-5xl font-semibold text-accent">
            {t.recovered}
            <span className="ml-2 text-lg font-normal text-ink-2">de {t.released} liberados</span>
          </p>
          <p className="mt-1 text-sm text-ink-2">
            {t.recovery_rate === null ? 'Sin cupos liberados.' : `${percent.format(t.recovery_rate)} recuperado.`}
          </p>
        </div>
        <Stat label="Por recuperar" value={t.open} note="Liberados con hora futura." />
        <Stat label="Horas perdidas" value={lost} note="No asistió, cancelación tardía o liberado sin recuperar." />
        <Stat
          label="Ofertas hechas"
          value={data.offers.total}
          note={`${data.offers.accepted} aceptadas, ${data.offers.no_answer} sin respuesta, ${data.offers.declined} rechazos, ${data.offers.pending} en curso.`}
        />
      </section>

      <LossChart rows={data.by_specialty} />
      <BreakdownTable rows={data.by_specialty} />
    </>
  )
}

function Stat({ label, value, note }: { label: string; value: number; note: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-rule bg-paper p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
      <p className="mt-1 text-xs text-muted">{note}</p>
    </div>
  )
}

/** The chart's table view: every number, per specialty. */
function BreakdownTable({ rows }: { rows: Data['by_specialty'] }) {
  return (
    <section aria-labelledby="breakdown-title" className="flex flex-col gap-2">
      <h2 id="breakdown-title" className="text-base font-semibold">Detalle por especialidad</h2>
      <div className="overflow-x-auto rounded-[var(--radius-card)] border border-rule bg-paper">
        <table className="w-full min-w-[44rem] border-collapse text-sm">
          <thead className="bg-paper-2 text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 text-left font-medium">Especialidad</th>
              {['Liberados', 'Recuperados', 'Por recuperar', 'Sin recuperar', 'No asistió', 'Cancelación tardía'].map((h) => (
                <th key={h} scope="col" className="px-3 py-2 text-right font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.specialty.code} className="border-t border-rule">
                <th scope="row" className="px-3 py-2 text-left font-medium">{r.specialty.name}</th>
                {[r.released, r.recovered, r.open, r.unrecovered, r.no_shows, r.late_cancellations].map((v, i) => (
                  <td key={i} className={`num px-3 py-2 text-right ${v === 0 ? 'text-muted' : ''}`}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
