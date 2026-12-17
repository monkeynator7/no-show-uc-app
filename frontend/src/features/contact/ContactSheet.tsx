import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { useContactLog, useOptOut } from '../../api/hooks'
import { Sheet } from '../../components/Sheet'
import { Button, EmptyState, ErrorState, PhoneLink, PriorityBadge, RiskBadge, Skeleton } from '../../components/ui'
import { announce } from '../../lib/announcer'
import { formatDay, formatShortDateTime, OUTCOME_LABEL } from '../../lib/format'

const WAITLIST_STATUS: Record<Schemas['WaitlistStatus'], string> = {
  active: 'En espera',
  scheduled: 'Ya citada',
  opted_out: 'Salió de la lista',
}

/** Hoja de contacto: the patient's waitlist entries and every call made to her. */
export function ContactSheet({
  patientId,
  canEdit,
  onClose,
}: {
  patientId: string | null
  canEdit: boolean
  onClose: () => void
}) {
  const log = useContactLog(patientId)
  return (
    <Sheet
      open={patientId !== null}
      onOpenChange={(open) => !open && onClose()}
      title={log.data?.patient.full_name ?? 'Hoja de contacto'}
      description={patientId ? `Hoja de contacto, ${patientId}` : undefined}
    >
      {log.isPending ? (
        <div aria-busy className="flex flex-col gap-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      ) : log.isError ? (
        <ErrorState message={log.error.message} onRetry={() => log.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col items-start gap-2">
            <PhoneLink phone={log.data.patient.phone} large />
            {log.data.patient.no_show_risk && <RiskBadge count={log.data.patient.recent_no_shows} />}
          </div>

          <section aria-labelledby="wl-title" className="flex flex-col gap-2">
            <h3 id="wl-title" className="text-sm font-medium">
              Lista de espera
            </h3>
            {log.data.waitlist.length === 0 ? (
              <p className="text-sm text-muted">No está en ninguna lista de espera.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {log.data.waitlist.map((w) => (
                  <WaitlistRow key={w.id} entry={w} canEdit={canEdit} />
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="calls-title" className="flex flex-col gap-2">
            <h3 id="calls-title" className="text-sm font-medium">
              Contactos
            </h3>
            {log.data.contacts.length === 0 ? (
              <EmptyState title="Aún no se le ha ofrecido ningún cupo." />
            ) : (
              <ol className="flex flex-col divide-y divide-rule border-y border-rule">
                {log.data.contacts.map((c) => (
                  <li key={c.offer_id} className="py-3 text-sm">
                    <p className="font-medium">{c.response ? OUTCOME_LABEL[c.response.outcome] : 'Esperando respuesta'}</p>
                    <p className="text-ink-2">
                      Cupo de {c.specialty.name}, {formatShortDateTime(c.slot_starts_at)}, {c.professional.full_name}
                    </p>
                    <p className="num text-xs text-muted">
                      Llamada {formatShortDateTime(c.offered_at)}
                      {c.offered_by ? ` por ${c.offered_by}` : ''}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </Sheet>
  )
}

function WaitlistRow({ entry: w, canEdit }: { entry: Schemas['WaitlistEntryOut']; canEdit: boolean }) {
  const optOut = useOptOut()
  const [confirming, setConfirming] = useState(false)
  return (
    <li className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-rule p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{w.specialty.name}</span>
        <span className="text-sm text-muted">{WAITLIST_STATUS[w.status]}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <PriorityBadge priority={w.priority} />
        <span>desde el {formatDay(w.entered_on)}</span>
      </div>
      {canEdit &&
        w.status === 'active' &&
        (confirming ? (
          <div className="flex flex-col gap-2 rounded-[var(--radius-control)] bg-paper-3 p-3">
            <p className="text-sm">¿Sacar de la lista de espera de {w.specialty.name}? Solo si la persona lo pidió.</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="danger"
                loading={optOut.isPending}
                onClick={() =>
                  optOut.mutate(w.id, {
                    onSuccess: () => announce('Salió de la lista de espera. Queda registrado en su hoja de contacto.'),
                  })
                }
              >
                Sí, sacar de la lista
              </Button>
              <Button size="sm" onClick={() => setConfirming(false)}>
                Volver
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="ghost" className="w-fit" onClick={() => setConfirming(true)}>
            No quiere seguir en la lista
          </Button>
        ))}
      {optOut.isError && <ErrorState message={optOut.error.message} />}
    </li>
  )
}
