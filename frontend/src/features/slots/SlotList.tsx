import type { UseQueryResult } from '@tanstack/react-query'
import type { Schemas } from '../../api/client'
import { Panel } from '../../components/Panel'
import { EmptyState, ErrorState, Skeleton } from '../../components/ui'
import { formatTime } from '../../lib/format'

type Slot = Schemas['SlotOut']

function slotState(s: Slot): { label: string; tone: string } {
  if (s.status === 'recovered') return { label: 'Recuperado', tone: 'bg-attended-bg text-attended-ink' }
  if (s.pending_offer) return { label: `Ofrecido a ${s.pending_offer.patient.full_name}`, tone: 'bg-confirmed-bg text-confirmed-ink' }
  return { label: 'Libre', tone: 'bg-released-bg text-released-ink' }
}

/** Default panel: the day's released slots, the work queue for the secretary. */
export function SlotList({ query, onSelect }: { query: UseQueryResult<Slot[], Error>; onSelect: (id: number) => void }) {
  const open = query.data?.filter((s) => s.status === 'open').length ?? 0
  const recovered = query.data?.filter((s) => s.status === 'recovered').length ?? 0
  return (
    <Panel
      title="Cupos liberados"
      subtitle={query.data && query.data.length > 0 ? `${open} por recuperar, ${recovered} recuperados` : undefined}
    >
      {query.isPending ? (
        <div aria-busy className="flex flex-col gap-2">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-16" />)}
        </div>
      ) : query.isError ? (
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      ) : query.data.length === 0 ? (
        <EmptyState title="Ningún cupo liberado este día.">
          Al cancelar una cita con 60 minutos o más de anticipación, el cupo aparece aquí para ofrecerlo a la lista de espera.
        </EmptyState>
      ) : (
        <ul className="flex flex-col gap-2">
          {query.data.map((s) => {
            const state = slotState(s)
            return (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => onSelect(s.id)}
                  className="grid w-full cursor-pointer grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-[var(--radius-control)] border border-rule bg-paper px-3 py-2.5 text-left hover:border-accent"
                >
                  <span className="num row-span-2 text-lg font-semibold text-ink">{formatTime(s.starts_at)}</span>
                  <span className="truncate font-medium">{s.specialty.name}</span>
                  <span className="flex min-w-0 items-center gap-2 text-sm text-muted">
                    <span className="truncate">{s.professional.full_name}, box {s.box.code}</span>
                  </span>
                  <span className={`col-start-2 inline-flex h-6 w-fit max-w-full items-center truncate rounded px-2 text-xs font-medium ${state.tone}`}>
                    {state.label}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
