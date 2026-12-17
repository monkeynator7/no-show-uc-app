import { Undo2 } from 'lucide-react'
import { useMemo } from 'react'
import type { Schemas } from '../../api/client'
import { RiskBadge, StatusBadge } from '../../components/ui'
import { formatTime } from '../../lib/format'
import type { Selection } from './selection'

type Appointment = Schemas['AppointmentOut']
type Slot = Schemas['SlotOut']

interface Column {
  professional: Schemas['ProfessionalRef']
  box: Schemas['BoxRef']
  specialty: string
}

const minutes = (iso: string) => new Date(iso).getTime() / 60_000

/** Active appointments first, so a recovered slot shows the new booking on top. */
const ACTIVE_FIRST = (a: Appointment, b: Appointment) =>
  Number(a.status === 'cancelled' || a.status === 'no_show') -
  Number(b.status === 'cancelled' || b.status === 'no_show')

export function AgendaGrid({
  appointments,
  slots,
  selection,
  onSelectAppointment,
  onSelectSlot,
}: {
  appointments: Appointment[]
  slots: Slot[]
  selection: Selection
  onSelectAppointment: (id: string) => void
  onSelectSlot: (id: number) => void
}) {
  const { columns, rows, cells } = useMemo(() => {
    const byProfessional = new Map<string, Column>()
    const starts = new Map<number, string>()
    const cells = new Map<string, Appointment[]>()
    for (const a of appointments) {
      if (!byProfessional.has(a.professional.id)) {
        byProfessional.set(a.professional.id, { professional: a.professional, box: a.box, specialty: a.specialty.name })
      }
      starts.set(minutes(a.starts_at), a.starts_at)
      const key = `${a.professional.id}|${minutes(a.starts_at)}`
      cells.set(key, [...(cells.get(key) ?? []), a])
    }
    for (const list of cells.values()) list.sort(ACTIVE_FIRST)
    const columns = [...byProfessional.values()].sort((a, b) => a.box.code.localeCompare(b.box.code, 'es', { numeric: true }))
    const sorted = [...starts.entries()].sort(([a], [b]) => a - b)
    // A gap longer than one block (lunch) gets a visible break instead of empty rows.
    const rows = sorted.map(([m, iso], i) => ({ m, iso, breakBefore: i > 0 && m - sorted[i - 1][0] > 30 }))
    return { columns, rows, cells }
  }, [appointments])

  const slotBySource = useMemo(() => new Map(slots.map((s) => [s.source_appointment_id, s])), [slots])

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <table className="w-max min-w-full border-separate border-spacing-0 text-sm">
        <caption className="sr-only">Agenda del día por profesional y box. Elige una cita para ver sus acciones.</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky top-0 left-0 z-20 w-16 border-r border-b border-rule bg-paper-2 px-3 py-2 text-left font-medium text-muted">
              Hora
            </th>
            {columns.map((c) => (
              <th key={c.professional.id} scope="col" className="sticky top-0 z-10 w-44 min-w-44 border-b border-rule bg-paper-2 px-3 py-2 text-left align-top font-normal">
                <span className="block font-medium text-ink">{c.professional.full_name}</span>
                <span className="block text-xs text-muted">
                  {c.specialty}, box {c.box.code}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.m} className={row.breakBefore ? '[&>*]:border-t-8 [&>*]:border-t-paper-3' : undefined}>
              <th scope="row" className="num sticky left-0 z-10 border-r border-b border-rule bg-paper-2 px-3 py-2 text-left align-top font-medium text-ink-2">
                {formatTime(row.iso)}
              </th>
              {columns.map((c) => {
                const list = cells.get(`${c.professional.id}|${row.m}`) ?? []
                return (
                  <td key={c.professional.id} className="h-[4.75rem] border-b border-l border-rule p-1 align-top first-of-type:border-l-0">
                    <div className="flex flex-col gap-1">
                      {list.map((a) => (
                        <Cell
                          key={a.id}
                          appointment={a}
                          slot={slotBySource.get(a.id)}
                          selection={selection}
                          onSelectAppointment={onSelectAppointment}
                          onSelectSlot={onSelectSlot}
                          compact={list.length > 1}
                        />
                      ))}
                    </div>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Cell({
  appointment: a,
  slot,
  selection,
  onSelectAppointment,
  onSelectSlot,
  compact,
}: {
  appointment: Appointment
  slot: Slot | undefined
  selection: Selection
  onSelectAppointment: (id: string) => void
  onSelectSlot: (id: number) => void
  compact: boolean
}) {
  const selected = selection.kind === 'appointment' && selection.id === a.id
  const slotSelected = slot && selection.kind === 'slot' && selection.id === slot.id
  const ended = a.status === 'cancelled' || a.status === 'no_show'
  const openSlot = slot?.status === 'open'

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => onSelectAppointment(a.id)}
        aria-pressed={selected}
        className={`flex w-full cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-control)] border px-2 py-1.5 text-left hover:border-rule-strong active:bg-paper-3 ${
          selected ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-transparent bg-paper-2'
        } ${ended ? 'opacity-80' : ''}`}
      >
        <span className={`w-full truncate font-medium ${ended ? 'text-muted' : 'text-ink'}`}>{a.patient.full_name}</span>
        {!(compact && ended) && (
          <span className="flex flex-wrap items-center gap-1">
            <StatusBadge status={a.status} />
            {a.patient.no_show_risk && !ended && <RiskBadge count={a.patient.recent_no_shows} compact />}
            {a.source === 'waitlist' && (
              <span className="inline-flex h-6 items-center gap-1 rounded bg-released-bg px-1.5 text-xs text-released-ink" title="Agendada desde la lista de espera">
                <Undo2 aria-hidden className="size-3.5" />
                <span className="sr-only">Agendada desde la lista de espera</span>
              </span>
            )}
          </span>
        )}
      </button>
      {openSlot && (
        <button
          type="button"
          onClick={() => onSelectSlot(slot.id)}
          aria-pressed={!!slotSelected}
          className={`inline-flex h-8 w-full cursor-pointer items-center rounded-[var(--radius-control)] border px-2 text-xs font-medium active:translate-y-px ${
            slotSelected ? 'border-accent bg-accent text-accent-ink' : 'border-dashed border-released-ink/60 bg-released-bg text-released-ink hover:border-solid'
          }`}
        >
          {slot.pending_offer ? 'Cupo ofrecido' : 'Cupo libre, recuperar'}
        </button>
      )}
    </div>
  )
}
