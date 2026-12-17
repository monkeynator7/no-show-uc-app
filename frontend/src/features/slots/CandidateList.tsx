import { ChevronDown, PhoneCall } from 'lucide-react'
import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { useCandidates, useOfferNext } from '../../api/hooks'
import { Button, EmptyState, ErrorState, PhoneLink, PriorityBadge, Skeleton } from '../../components/ui'
import { announce } from '../../lib/announcer'

/**
 * The waitlist for this slot, in the order the rules give (priority, then oldest entry).
 * The server always offers to the first eligible person; this list shows who that is and who follows.
 */
export function CandidateList({ slot, onOpenPatient }: { slot: Schemas['SlotDetailOut']; onOpenPatient: (id: string) => void }) {
  const [cursors, setCursors] = useState<(string | null)[]>([null])
  const cursor = cursors[cursors.length - 1]
  const page = useCandidates(slot.id, cursor, true)
  const offer = useOfferNext()
  const firstPage = cursors.length === 1

  if (page.isPending) {
    return (
      <div aria-busy className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-20" />)}
      </div>
    )
  }
  if (page.isError) return <ErrorState message={page.error.message} onRetry={() => page.refetch()} />

  const { items, next_cursor, skipped } = page.data
  const first = firstPage ? items[0] : undefined

  return (
    <section aria-labelledby="candidates-title" className="flex flex-col gap-3">
      <h3 id="candidates-title" className="text-sm font-medium text-muted">
        Lista de espera de {slot.specialty.name}, en orden
      </h3>

      {items.length === 0 ? (
        <EmptyState title="No quedan personas elegibles en la lista de espera.">
          Puedes citar a un paciente nuevo con la opción Citar de 0.
        </EmptyState>
      ) : (
        <ol className="flex flex-col gap-2" start={items[0].position}>
          {items.map((c) => (
            <li
              key={c.waitlist_entry_id}
              className={`grid grid-cols-[2rem_minmax(0,1fr)] gap-x-2 rounded-[var(--radius-control)] border p-3 ${
                c === first ? 'border-accent bg-paper' : 'border-rule bg-paper'
              }`}
            >
              <span className="num pt-0.5 text-lg font-semibold text-muted" aria-hidden>
                {c.position}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <button
                  type="button"
                  onClick={() => onOpenPatient(c.patient.id)}
                  className="w-fit cursor-pointer text-left font-medium underline decoration-rule-strong underline-offset-4 hover:decoration-accent"
                >
                  <span className="sr-only">Número {c.position}: </span>
                  {c.patient.full_name}
                </button>
                <PhoneLink phone={c.patient.phone} />
                <div className="flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={c.priority} />
                  <span className="text-xs text-muted">{c.days_waiting} días esperando</span>
                </div>
                {c === first && (
                  <div className="mt-2 flex flex-col gap-2">
                    <p className="text-sm text-ink-2">Es la primera persona de la lista por prioridad y antigüedad.</p>
                    <Button
                      variant="primary"
                      loading={offer.isPending}
                      icon={<PhoneCall aria-hidden className="size-4" />}
                      onClick={() => offer.mutate(slot.id, { onSuccess: (o) => announce(`Cupo ofrecido a ${o.patient.full_name}. Registra su respuesta.`) })}
                    >
                      Ofrecer el cupo a {c.patient.full_name.split(' ')[0]}
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {offer.isError && <ErrorState message={offer.error.message} />}

      {(next_cursor || !firstPage) && (
        <nav aria-label="Más personas de la lista" className="flex justify-between gap-2">
          <Button size="sm" variant="ghost" disabled={firstPage} onClick={() => setCursors([null])}>
            Volver a las primeras
          </Button>
          <Button size="sm" disabled={!next_cursor} onClick={() => next_cursor && setCursors([...cursors, next_cursor])}>
            Ver 5 más
          </Button>
        </nav>
      )}

      {firstPage && skipped.length > 0 && (
        <details className="group rounded-[var(--radius-control)] border border-rule bg-paper">
          <summary className="flex h-11 cursor-pointer list-none items-center justify-between px-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            No elegibles para este cupo ({skipped.length})
            <ChevronDown aria-hidden className="size-4 transition-transform duration-[var(--dur-micro)] group-open:rotate-180" />
          </summary>
          <ul className="flex flex-col gap-2 border-t border-rule px-3 py-2">
            {skipped.map((s) => (
              <li key={s.waitlist_entry_id} className="text-sm">
                <span className="font-medium">{s.patient.full_name}</span>
                <span className="block text-muted">{s.reason}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}
