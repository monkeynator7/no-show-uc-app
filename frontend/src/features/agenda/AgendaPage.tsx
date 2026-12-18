import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect } from 'react'
import type { Schemas } from '../../api/client'
import { useAgenda, useClock, useDaySlots } from '../../api/hooks'
import { Button, EmptyState, ErrorState, Skeleton } from '../../components/ui'
import { clinicDate, formatLongDate, shiftDay } from '../../lib/format'
import { AppointmentPanel } from '../appointments/AppointmentPanel'
import { ContactSheet } from '../contact/ContactSheet'
import { SlotList } from '../slots/SlotList'
import { SlotPanel } from '../slots/SlotPanel'
import { useCurrentStaff } from '../../lib/useStaff'
import { AgendaGrid } from './AgendaGrid'
import { useAgendaUrl } from './selection'

export function AgendaRoute() {
  return <AgendaPage staff={useCurrentStaff()} />
}

export function AgendaPage({ staff }: { staff: Schemas['StaffOut'] }) {
  const clock = useClock()
  const url = useAgendaUrl()
  const today = clock.data ? clinicDate(clock.data.now) : null
  const day = url.day ?? today

  useEffect(() => {
    if (!url.day && today) url.ensureDay(today)
  }, [url, today])

  const agenda = useAgenda(day)
  const slots = useDaySlots(day)
  const canEdit = staff.role === 'secretary'
  const now = clock.data?.now ?? null

  return (
    <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
      <main className="flex min-h-0 min-w-0 flex-1 flex-col" aria-labelledby="agenda-title">
        <div className="flex flex-wrap items-center gap-2 border-b border-rule px-4 py-3 lg:px-6">
          <h1 id="agenda-title" className="mr-auto text-xl font-semibold">
            {day ? formatLongDate(day) : 'Agenda'}
            {day && day === today && <span className="ml-2 align-middle text-sm font-normal text-muted">hoy</span>}
          </h1>
          {!canEdit && <p className="text-sm text-muted">Vista de solo lectura</p>}
          <nav aria-label="Cambiar de día" className="flex items-center gap-1">
            <Button size="sm" variant="ghost" disabled={!day} onClick={() => day && url.setDay(shiftDay(day, -1))} aria-label="Día anterior" icon={<ChevronLeft aria-hidden className="size-4" />} />
            <Button size="sm" disabled={!today || day === today} onClick={() => today && url.setDay(today)}>
              Hoy
            </Button>
            <Button size="sm" variant="ghost" disabled={!day} onClick={() => day && url.setDay(shiftDay(day, 1))} aria-label="Día siguiente" icon={<ChevronRight aria-hidden className="size-4" />} />
          </nav>
        </div>

        {agenda.isPending ? (
          <GridSkeleton />
        ) : agenda.isError ? (
          <div className="p-6"><ErrorState message={agenda.error.message} onRetry={() => agenda.refetch()} /></div>
        ) : agenda.data.appointments.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No hay citas agendadas este día.">
              Los datos de la demo cubren del miércoles 16 al viernes 18 de diciembre.
            </EmptyState>
          </div>
        ) : (
          <AgendaGrid
            appointments={agenda.data.appointments}
            slots={slots.data ?? []}
            selection={url.selection}
            onSelectAppointment={url.selectAppointment}
            onSelectSlot={url.selectSlot}
          />
        )}
      </main>

      <aside
        aria-label="Detalle"
        className="flex max-h-[55dvh] min-h-0 flex-col border-t border-rule bg-paper-2 lg:max-h-none lg:w-[26rem] lg:shrink-0 lg:border-t-0 lg:border-l"
      >
        {url.selection.kind === 'appointment' ? (
          <AppointmentPanel
            key={url.selection.id}
            id={url.selection.id}
            now={now}
            canEdit={canEdit}
            onClose={url.clearSelection}
            onOpenSlot={url.selectSlot}
            onOpenPatient={url.openPatient}
          />
        ) : url.selection.kind === 'slot' ? (
          <SlotPanel
            key={url.selection.id}
            id={url.selection.id}
            canEdit={canEdit}
            onClose={url.clearSelection}
            onOpenPatient={url.openPatient}
            onOpenAppointment={url.selectAppointment}
          />
        ) : (
          <SlotList query={slots} onSelect={url.selectSlot} />
        )}
      </aside>

      <ContactSheet patientId={url.patientId} canEdit={canEdit} onClose={url.closePatient} />
    </div>
  )
}

function GridSkeleton() {
  return (
    <div aria-busy aria-label="Cargando agenda" className="grid flex-1 grid-cols-[4rem_repeat(5,minmax(0,1fr))] gap-2 p-4">
      {Array.from({ length: 36 }, (_, i) => (
        <Skeleton key={i} className={i % 6 === 0 ? 'h-6 w-12' : 'h-16'} />
      ))}
    </div>
  )
}
