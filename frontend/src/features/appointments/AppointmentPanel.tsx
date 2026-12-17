import { useState } from 'react'
import type { Schemas } from '../../api/client'
import { useAppointment, useChangeStatus } from '../../api/hooks'
import { Facts, Panel } from '../../components/Panel'
import { Button, ErrorState, PhoneLink, RiskBadge, Skeleton, StatusBadge } from '../../components/ui'
import { announce } from '../../lib/announcer'
import { formatTime, STATUS_ACTION, type AppointmentStatus } from '../../lib/format'

const SOURCE_LABEL: Record<Schemas['AppointmentSource'], string> = {
  imported: 'Agenda inicial',
  waitlist: 'Lista de espera',
  manual: 'Citada por secretaría',
}

/** Cancelling and marking a no-show end the appointment: they ask once before acting. */
const NEEDS_CONFIRM = new Set<AppointmentStatus>(['cancelled', 'no_show'])
const RELEASE_LEAD_MIN = 60

export function AppointmentPanel({
  id,
  now,
  canEdit,
  onClose,
  onOpenSlot,
  onOpenPatient,
}: {
  id: string
  now: string | null
  canEdit: boolean
  onClose: () => void
  onOpenSlot: (id: number) => void
  onOpenPatient: (id: string) => void
}) {
  const query = useAppointment(id)
  const change = useChangeStatus()
  const [confirming, setConfirming] = useState<AppointmentStatus | null>(null)

  if (query.isPending) {
    return (
      <Panel title={<Skeleton className="h-6 w-40" />} onClose={onClose}>
        <div aria-busy className="flex flex-col gap-3">
          <Skeleton className="h-16" />
          <Skeleton className="h-28" />
        </div>
      </Panel>
    )
  }
  if (query.isError) {
    return (
      <Panel title="Cita" onClose={onClose}>
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      </Panel>
    )
  }

  const a = query.data
  const leadMin = now ? (new Date(a.starts_at).getTime() - new Date(now).getTime()) / 60_000 : null
  const releases = leadMin !== null && leadMin >= RELEASE_LEAD_MIN

  const run = (status: AppointmentStatus) => {
    change.mutate(
      { id: a.id, status },
      {
        onSuccess: (result) => {
          setConfirming(null)
          announce(result.message)
          if (result.released_slot) onOpenSlot(result.released_slot.id)
        },
      },
    )
  }

  return (
    <Panel
      title={`${formatTime(a.starts_at)} a ${formatTime(a.ends_at)}`}
      subtitle={`Cita ${a.id}`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpenPatient(a.patient.id)}
              className="cursor-pointer text-left text-lg font-semibold text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-accent"
            >
              {a.patient.full_name}
            </button>
            <StatusBadge status={a.status} />
          </div>
          <PhoneLink phone={a.patient.phone} />
          {a.patient.no_show_risk && (
            <div className="flex flex-col items-start gap-1 rounded-[var(--radius-control)] bg-risk-bg p-3 text-sm text-risk-ink">
              <RiskBadge count={a.patient.recent_no_shows} />
              <p>
                {a.patient.recent_no_shows} inasistencias en los últimos 90 días. Conviene confirmar por teléfono.
              </p>
            </div>
          )}
        </div>

        <Facts
          items={[
            ['Profesional', a.professional.full_name],
            ['Especialidad', a.specialty.name],
            ['Box', a.box.code],
            ['Tipo', a.consultation_type.name],
            ['Origen', SOURCE_LABEL[a.source]],
          ]}
        />

        {a.released_slot_id !== null && (
          <div className="rounded-[var(--radius-control)] border border-dashed border-released-ink/60 bg-released-bg p-3 text-sm text-released-ink">
            <p>Esta cancelación liberó el cupo.</p>
            <Button size="sm" className="mt-2" onClick={() => onOpenSlot(a.released_slot_id!)}>
              Ver el cupo
            </Button>
          </div>
        )}

        {canEdit && (
          <section aria-labelledby="actions-title" className="flex flex-col gap-2">
            <h3 id="actions-title" className="text-sm font-medium text-muted">Registrar</h3>
            {a.allowed_transitions.length === 0 ? (
              <p className="text-sm text-muted">No quedan cambios posibles para esta cita.</p>
            ) : confirming ? (
              <div role="group" aria-labelledby="confirm-text" className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-rule-strong bg-paper p-3">
                <p id="confirm-text" className="text-sm">
                  {confirming === 'cancelled'
                    ? releases
                      ? '¿Cancelar la cita? El cupo quedará libre para ofrecerlo a la lista de espera.'
                      : '¿Cancelar la cita? Faltan menos de 60 minutos, así que el cupo no se libera.'
                    : '¿Marcar que no asistió? Cuenta para el riesgo de inasistencia del paciente.'}
                </p>
                <div className="flex gap-2">
                  <Button variant="danger" loading={change.isPending} onClick={() => run(confirming)}>
                    {STATUS_ACTION[confirming]}
                  </Button>
                  <Button onClick={() => setConfirming(null)} disabled={change.isPending}>
                    Volver
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {a.allowed_transitions.map((t, i) => (
                  <Button
                    key={t}
                    variant={NEEDS_CONFIRM.has(t) ? 'danger' : i === 0 ? 'primary' : 'secondary'}
                    loading={change.isPending && change.variables?.status === t}
                    disabled={change.isPending}
                    onClick={() => (NEEDS_CONFIRM.has(t) ? setConfirming(t) : run(t))}
                  >
                    {STATUS_ACTION[t]}
                  </Button>
                ))}
              </div>
            )}
            {change.isError && <ErrorState message={change.error.message} />}
          </section>
        )}
      </div>
    </Panel>
  )
}
