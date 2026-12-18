import { Download } from 'lucide-react'
import { useState } from 'react'
import { downloadOffersCsv, type OutcomeFilter, useOfferHistory } from '../../api/hooks'
import { Button, EmptyState, ErrorState, PriorityBadge, Skeleton } from '../../components/ui'
import { formatShortDateTime, OUTCOME_LABEL } from '../../lib/format'

const FILTERS: { value: OutcomeFilter; label: string }[] = [
  { value: '', label: 'Todas' },
  { value: 'accepted', label: OUTCOME_LABEL.accepted },
  { value: 'declined', label: OUTCOME_LABEL.declined },
  { value: 'no_answer', label: OUTCOME_LABEL.no_answer },
  { value: 'opted_out', label: OUTCOME_LABEL.opted_out },
  { value: 'pending', label: 'Esperando respuesta' },
]

/** Every offer made for slots in the range, newest first. The log cannot be edited, only read. */
export function OfferHistory({ from, to }: { from: string; to: string }) {
  const [outcome, setOutcome] = useState<OutcomeFilter>('')
  const [cursors, setCursors] = useState<(string | null)[]>([null])
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const query = useOfferHistory(from, to, outcome, cursors.at(-1) ?? null)

  const exportCsv = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await downloadOffersCsv(from, to, outcome)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'No se pudo descargar el archivo.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <section aria-labelledby="history-title" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h2 id="history-title" className="text-base font-semibold">Historial de ofertas</h2>
          <p className="mt-1 text-sm text-muted">Cada llamada queda registrada y no se puede borrar.</p>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Respuesta
          <select
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value as OutcomeFilter)
              setCursors([null])
            }}
            className="h-10 rounded-[var(--radius-control)] border border-rule-strong bg-paper px-2 font-normal"
          >
            {FILTERS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </select>
        </label>
        <Button onClick={exportCsv} loading={exporting} icon={<Download aria-hidden className="size-4" />}>
          Descargar CSV
        </Button>
      </div>
      {exportError && <p role="alert" className="text-sm text-error">{exportError}</p>}

      {query.isPending ? (
        <Skeleton className="h-48" />
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState title="No hay ofertas con este filtro en estas fechas." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[var(--radius-card)] border border-rule bg-paper">
            <table className="w-full min-w-[52rem] border-collapse text-sm" aria-busy={query.isFetching}>
              <thead className="bg-paper-2 text-left text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Ofrecida</th>
                  <th scope="col" className="px-3 py-2 font-medium">Cupo</th>
                  <th scope="col" className="px-3 py-2 font-medium">Paciente</th>
                  <th scope="col" className="px-3 py-2 font-medium">Prioridad</th>
                  <th scope="col" className="px-3 py-2 font-medium">Respuesta</th>
                </tr>
              </thead>
              <tbody>
                {query.data.items.map((o) => (
                  <tr key={o.offer_id} className="border-t border-rule align-top">
                    <td className="px-3 py-2">
                      <span className="num">{formatShortDateTime(o.offered_at)}</span>
                      {o.offered_by && <div className="text-xs text-muted">{o.offered_by}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <span className="num">{formatShortDateTime(o.slot_starts_at)}</span>
                      <div className="text-xs text-muted">
                        {o.specialty.name}, {o.professional.full_name}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      {o.patient.full_name}
                      <div className="text-xs text-muted">{o.patient.id}</div>
                    </td>
                    <td className="px-3 py-2"><PriorityBadge priority={o.priority} /></td>
                    <td className="px-3 py-2">
                      {o.response ? (
                        <>
                          {OUTCOME_LABEL[o.response.outcome]}
                          <div className="num text-xs text-muted">
                            {formatShortDateTime(o.response.responded_at)}
                            {o.response.responded_by && `, ${o.response.responded_by}`}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted">Esperando respuesta</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Páginas del historial" className="flex items-center gap-2">
            <Button size="sm" variant="ghost" disabled={cursors.length === 1} onClick={() => setCursors((c) => c.slice(0, -1))}>
              Más recientes
            </Button>
            <span className="text-sm text-muted">Página {cursors.length}</span>
            <Button
              size="sm"
              variant="ghost"
              disabled={!query.data.next_cursor}
              onClick={() => setCursors((c) => [...c, query.data.next_cursor ?? null])}
            >
              Más antiguas
            </Button>
          </nav>
        </>
      )}
    </section>
  )
}
