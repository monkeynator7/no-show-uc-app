import { useEffect, useRef, useState } from 'react'
import type { Schemas } from '../../api/client'
import { useClock, useRespond, useSlot } from '../../api/hooks'
import { Panel } from '../../components/Panel'
import { Button, ErrorState, PhoneLink, PriorityBadge, Skeleton } from '../../components/ui'
import { announce } from '../../lib/announcer'
import { clinicDate, formatDay, formatLongDate, formatTime, type OfferOutcome } from '../../lib/format'
import { CandidateList } from './CandidateList'
import { ManualBooking } from './ManualBooking'
import { OfferLog } from './OfferLog'

type Mode = 'waitlist' | 'manual'

export function SlotPanel({
  id,
  canEdit,
  onClose,
  onOpenPatient,
  onOpenAppointment,
}: {
  id: number
  canEdit: boolean
  onClose: () => void
  onOpenPatient: (id: string) => void
  onOpenAppointment: (id: string) => void
}) {
  const query = useSlot(id)
  const clock = useClock()
  const [mode, setMode] = useState<Mode>('waitlist')

  if (query.isPending) {
    return (
      <Panel title={<Skeleton className="h-6 w-48" />} onClose={onClose}>
        <div aria-busy className="flex flex-col gap-3">
          <Skeleton className="h-24" />
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}
        </div>
      </Panel>
    )
  }
  if (query.isError) {
    return (
      <Panel title="Cupo" onClose={onClose}>
        <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
      </Panel>
    )
  }

  const slot = query.data
  const past = clock.data ? new Date(slot.starts_at) <= new Date(clock.data.now) : false

  return (
    <Panel
      title={`Cupo de ${slot.specialty.name}`}
      subtitle={`${formatLongDate(clinicDate(slot.starts_at))}, ${formatTime(slot.starts_at)} a ${formatTime(slot.ends_at)}. ${slot.professional.full_name}, box ${slot.box.code}.`}
      onClose={onClose}
    >
      <div className="flex flex-col gap-6">
        {slot.status === 'recovered' ? (
          <div className="rounded-[var(--radius-card)] bg-attended-bg p-4 text-attended-ink">
            <p className="font-semibold">Cupo recuperado</p>
            {slot.recovered_appointment_id && (
              <Button size="sm" className="mt-3" onClick={() => onOpenAppointment(slot.recovered_appointment_id!)}>
                Ver la cita {slot.recovered_appointment_id}
              </Button>
            )}
          </div>
        ) : past ? (
          <div className="rounded-[var(--radius-card)] border border-rule bg-paper p-4">
            <p className="font-medium">La hora de este cupo ya pasó.</p>
            <p className="mt-1 text-sm text-muted">Quedó sin recuperar. Aparece en el registro para la jefatura.</p>
          </div>
        ) : slot.pending_offer ? (
          <PendingOffer offer={slot.pending_offer} canEdit={canEdit} onOpenPatient={onOpenPatient} />
        ) : !canEdit ? (
          <p className="text-sm text-muted">Cupo libre, sin oferta en curso.</p>
        ) : (
          <>
            <div role="group" aria-label="Cómo citar" className="grid grid-cols-2 gap-1 rounded-[var(--radius-control)] bg-paper-3 p-1">
              {(
                [
                  ['waitlist', 'Desde lista de espera'],
                  ['manual', 'Citar de 0'],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className="h-9 cursor-pointer rounded-[calc(var(--radius-control)-2px)] px-2 text-sm font-medium text-ink-2 hover:text-ink aria-pressed:bg-paper aria-pressed:text-ink aria-pressed:shadow-sm"
                >
                  {label}
                </button>
              ))}
            </div>
            {mode === 'waitlist' ? (
              <CandidateList slot={slot} onOpenPatient={onOpenPatient} />
            ) : (
              <ManualBooking slot={slot} onBooked={onOpenAppointment} />
            )}
          </>
        )}

        <OfferLog offers={slot.offers} onOpenPatient={onOpenPatient} />
      </div>
    </Panel>
  )
}

const OUTCOMES: { value: OfferOutcome; label: string; variant: 'primary' | 'secondary' | 'danger' }[] = [
  { value: 'accepted', label: 'Aceptó', variant: 'primary' },
  { value: 'no_answer', label: 'No contestó', variant: 'secondary' },
  { value: 'declined', label: 'Rechaza atención', variant: 'secondary' },
  { value: 'opted_out', label: 'Sale de lista de espera', variant: 'danger' },
]

/** One person at a time: her phone, why she is next, and what she answered. */
function PendingOffer({
  offer,
  canEdit,
  onOpenPatient,
}: {
  offer: Schemas['OfferOut']
  canEdit: boolean
  onOpenPatient: (id: string) => void
}) {
  const respond = useRespond()
  const [confirmOptOut, setConfirmOptOut] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  // When the slot passes to the next person, move focus to her name.
  useEffect(() => {
    heading.current?.focus()
  }, [offer.id])

  const answer = (outcome: OfferOutcome) =>
    respond.mutate(
      { offerId: offer.id, outcome },
      {
        onSuccess: (r) => {
          setConfirmOptOut(false)
          announce(r.message)
        },
      },
    )

  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-card)] border-2 border-accent bg-paper p-4">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted">Ofreciendo el cupo a</p>
        <h3 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
          <button
            type="button"
            onClick={() => onOpenPatient(offer.patient.id)}
            className="cursor-pointer text-left underline decoration-rule-strong underline-offset-4 hover:decoration-accent"
          >
            {offer.patient.full_name}
          </button>
        </h3>
        <PhoneLink phone={offer.patient.phone} large />
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
          <PriorityBadge priority={offer.priority} />
          <span>en lista desde el {formatDay(offer.entered_on)}</span>
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-col gap-2 border-t border-rule pt-4">
          <p id="answer-label" className="text-sm font-medium">¿Qué respondió?</p>
          {confirmOptOut ? (
            <div className="flex flex-col gap-3 rounded-[var(--radius-control)] bg-paper-3 p-3">
              <p className="text-sm">
                ¿Sacar a {offer.patient.full_name} de la lista de espera? Solo si lo pidió. El cupo pasa a la siguiente persona.
              </p>
              <div className="flex gap-2">
                <Button variant="danger" loading={respond.isPending} onClick={() => answer('opted_out')}>
                  Sí, sale de la lista
                </Button>
                <Button onClick={() => setConfirmOptOut(false)} disabled={respond.isPending}>
                  Volver
                </Button>
              </div>
            </div>
          ) : (
            <div role="group" aria-labelledby="answer-label" className="grid grid-cols-2 gap-2">
              {OUTCOMES.map((o) => (
                <Button
                  key={o.value}
                  variant={o.variant}
                  loading={respond.isPending && respond.variables?.outcome === o.value}
                  disabled={respond.isPending}
                  onClick={() => (o.value === 'opted_out' ? setConfirmOptOut(true) : answer(o.value))}
                  className="h-11 whitespace-normal"
                >
                  {o.label}
                </Button>
              ))}
            </div>
          )}
          <p className="text-sm text-muted">
            Si no contesta o rechaza, sigue en la lista con su lugar y el cupo pasa a la siguiente persona.
          </p>
          {respond.isError && <ErrorState message={respond.error.message} />}
        </div>
      )}
    </div>
  )
}
