import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router'
import type { Schemas } from '../../api/client'
import { useChangeStatus, useClock, useReminders } from '../../api/hooks'
import { Button, EmptyState, ErrorState, PhoneLink, Skeleton, StatusBadge } from '../../components/ui'
import { announce } from '../../lib/announcer'
import { clinicDate, formatLongDate, formatTime, shiftDay } from '../../lib/format'
import { useCurrentStaff } from '../../lib/useStaff'
import { useAgendaUrl } from '../agenda/selection'
import { ContactSheet } from '../contact/ContactSheet'

type Level = Schemas['ReminderLevel']
type Reminder = Schemas['ReminderOut']

const LEVELS: { level: Level; title: string; hint: string }[] = [
  { level: 'high', title: 'Recordar primero', hint: 'Riesgo de inasistencia: 2 o más faltas en 90 días.' },
  { level: 'medium', title: 'Después', hint: 'Alguna falta en 6 meses, o primera consulta sin confirmar.' },
  { level: 'low', title: 'Al final', hint: 'Sin faltas recientes.' },
]

const LEVEL_STYLE: Record<Level, string> = {
  high: 'bg-risk-bg text-risk-ink',
  medium: 'bg-paper-3 text-ink-2',
  low: 'text-muted',
}

/** Tomorrow's appointments in the order to call them, each with the reason for its place. */
export function RemindersPage() {
  const staff = useCurrentStaff()
  const clock = useClock()
  const url = useAgendaUrl()
  const today = clock.data ? clinicDate(clock.data.now) : null
  const tomorrow = today ? shiftDay(today, 1) : null
  const day = url.day ?? tomorrow

  useEffect(() => {
    if (!url.day && tomorrow) url.ensureDay(tomorrow)
  }, [url, tomorrow])

  const query = useReminders(day)
  const canEdit = staff.role === 'secretary'

  return (
    <main className="min-h-0 flex-1 overflow-y-auto" aria-labelledby="reminders-title">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 lg:px-6">
        <div className="flex flex-wrap items-end gap-3">
          <div className="mr-auto">
            <h1 id="reminders-title" className="text-xl font-semibold">
              Recordatorios{day && <span className="font-normal text-ink-2">, {formatLongDate(day)}</span>}
            </h1>
            <p className="mt-1 max-w-[70ch] text-sm text-muted">
              A quién llamar primero. El orden: riesgo de inasistencia, luego citas sin confirmar, faltas en los
              últimos 6 meses y primera consulta.
            </p>
          </div>
          <nav aria-label="Cambiar de día" className="flex items-center gap-1">
            <Button size="sm" variant="ghost" disabled={!day} onClick={() => day && url.setDay(shiftDay(day, -1))} aria-label="Día anterior" icon={<ChevronLeft aria-hidden className="size-4" />} />
            <Button size="sm" disabled={!tomorrow || day === tomorrow} onClick={() => tomorrow && url.setDay(tomorrow)}>
              Mañana
            </Button>
            <Button size="sm" variant="ghost" disabled={!day} onClick={() => day && url.setDay(shiftDay(day, 1))} aria-label="Día siguiente" icon={<ChevronRight aria-hidden className="size-4" />} />
          </nav>
        </div>

        {query.isPending ? (
          <div aria-busy aria-label="Cargando recordatorios" className="flex flex-col gap-2">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : query.isError ? (
          <ErrorState message={query.error.message} onRetry={() => query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState title="No quedan citas por recordar este día.">
            Aquí aparecen las citas agendadas o confirmadas. Los datos de la demo cubren del 16 al 18 de diciembre.
          </EmptyState>
        ) : (
          <ReminderTable items={query.data.items} canEdit={canEdit} day={day!} onOpenPatient={url.openPatient} />
        )}
      </div>
      <ContactSheet patientId={url.patientId} canEdit={canEdit} onClose={url.closePatient} />
    </main>
  )
}

function ReminderTable({
  items,
  canEdit,
  day,
  onOpenPatient,
}: {
  items: Reminder[]
  canEdit: boolean
  day: string
  onOpenPatient: (id: string) => void
}) {
  // A person with several appointments that day gets one call: later rows point to the first.
  const firstRank = new Map<string, number>()
  for (const r of items) if (!firstRank.has(r.appointment.patient.id)) firstRank.set(r.appointment.patient.id, r.rank)
  return (
    <div className="overflow-x-auto rounded-[var(--radius-card)] border border-rule bg-paper">
      <table className="w-full min-w-[56rem] border-collapse text-sm">
        <caption className="sr-only">Citas por recordar, en orden de llamada</caption>
        <thead className="bg-paper-2 text-left text-muted">
          <tr>
            <th scope="col" className="w-10 px-3 py-2 font-medium">N.º</th>
            <th scope="col" className="w-16 px-3 py-2 font-medium">Hora</th>
            <th scope="col" className="px-3 py-2 font-medium">Paciente</th>
            <th scope="col" className="px-3 py-2 font-medium">Por qué</th>
            <th scope="col" className="px-3 py-2 font-medium">Cita</th>
            <th scope="col" className="w-48 px-3 py-2 font-medium"><span className="sr-only">Acciones</span></th>
          </tr>
        </thead>
        {LEVELS.map(({ level, title, hint }) => {
          const group = items.filter((i) => i.level === level)
          if (group.length === 0) return null
          return (
            <tbody key={level}>
              <tr>
                <th scope="colgroup" colSpan={6} className="border-t border-rule bg-paper-2 px-3 py-2 text-left">
                  <span className={`mr-2 inline-flex h-6 items-center rounded px-2 text-xs font-medium ${LEVEL_STYLE[level]}`}>
                    {title} ({group.length})
                  </span>
                  <span className="text-xs font-normal text-muted">{hint}</span>
                </th>
              </tr>
              {group.map((r) => (
                <ReminderRow
                  key={r.appointment.id}
                  reminder={r}
                  sameCallAs={firstRank.get(r.appointment.patient.id) !== r.rank ? firstRank.get(r.appointment.patient.id) : undefined}
                  canEdit={canEdit}
                  day={day}
                  onOpenPatient={onOpenPatient}
                />
              ))}
            </tbody>
          )
        })}
      </table>
    </div>
  )
}

function ReminderRow({
  reminder: r,
  sameCallAs,
  canEdit,
  day,
  onOpenPatient,
}: {
  reminder: Reminder
  sameCallAs?: number
  canEdit: boolean
  day: string
  onOpenPatient: (id: string) => void
}) {
  const change = useChangeStatus()
  const a = r.appointment
  const canConfirm = canEdit && a.allowed_transitions.includes('confirmed')
  return (
    <tr className="border-t border-rule align-top">
      <td className="num px-3 py-3 text-muted">{r.rank}</td>
      <td className="num px-3 py-3 font-medium">{formatTime(a.starts_at)}</td>
      <td className="px-3 py-3">
        <button
          type="button"
          onClick={() => onOpenPatient(a.patient.id)}
          className="cursor-pointer text-left font-medium underline decoration-rule-strong underline-offset-4 hover:decoration-accent"
        >
          {a.patient.full_name}
        </button>
        {sameCallAs ? (
          <p className="text-xs text-muted">Misma persona que el N.º {sameCallAs}: recuérdale ambas citas en una llamada.</p>
        ) : (
          <div>
            <PhoneLink phone={a.patient.phone} />
          </div>
        )}
      </td>
      <td className="px-3 py-3">
        {r.reasons.length === 0 ? (
          <span className="text-muted">Sin faltas recientes, ya confirmada</span>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {r.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={a.status} />
          <span className="text-muted">
            {a.specialty.name}, {a.professional.full_name}
          </span>
        </div>
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-col items-start gap-1.5">
          {canConfirm && (
            <Button
              size="sm"
              variant="primary"
              loading={change.isPending}
              onClick={() =>
                change.mutate({ id: a.id, status: 'confirmed' }, { onSuccess: (res) => announce(res.message) })
              }
            >
              Confirmó
            </Button>
          )}
          <Link
            to={`/?fecha=${day}&cita=${a.id}`}
            className="inline-flex h-8 items-center rounded text-sm text-link underline-offset-2 hover:underline"
          >
            Ver en la agenda
          </Link>
          {change.isError && <p role="alert" className="text-xs text-error">{change.error.message}</p>}
        </div>
      </td>
    </tr>
  )
}
