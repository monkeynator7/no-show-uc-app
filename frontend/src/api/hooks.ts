import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, unwrap, type Schemas } from './client'

export const keys = {
  staff: ['staff'] as const,
  clock: ['clock'] as const,
  agenda: (day: string) => ['agenda', day] as const,
  appointment: (id: string) => ['appointment', id] as const,
  slots: (day: string) => ['slots', day] as const,
  slot: (id: number) => ['slot', id] as const,
  candidates: (id: number, cursor: string | null) => ['candidates', id, cursor] as const,
  contactLog: (patientId: string) => ['contact-log', patientId] as const,
  patients: (q: string) => ['patients', q] as const,
}

export function useStaff() {
  return useQuery({ queryKey: keys.staff, queryFn: () => unwrap(api.GET('/api/staff')) })
}

export function useClock() {
  return useQuery({ queryKey: keys.clock, queryFn: () => unwrap(api.GET('/api/clock')) })
}

export function useAgenda(day: string | null) {
  return useQuery({
    queryKey: keys.agenda(day ?? ''),
    queryFn: () => unwrap(api.GET('/api/appointments', { params: { query: { date: day } } })),
    enabled: day !== null,
    placeholderData: keepPreviousData,
  })
}

export function useAppointment(id: string) {
  return useQuery({
    queryKey: keys.appointment(id),
    queryFn: () =>
      unwrap(api.GET('/api/appointments/{appointment_id}', { params: { path: { appointment_id: id } } })),
  })
}

export function useDaySlots(day: string | null) {
  return useQuery({
    queryKey: keys.slots(day ?? ''),
    queryFn: () => unwrap(api.GET('/api/slots', { params: { query: { date: day } } })),
    enabled: day !== null,
  })
}

export function useSlot(id: number | null) {
  return useQuery({
    queryKey: keys.slot(id ?? 0),
    queryFn: () => unwrap(api.GET('/api/slots/{slot_id}', { params: { path: { slot_id: id! } } })),
    enabled: id !== null,
  })
}

export function useCandidates(slotId: number, cursor: string | null, enabled: boolean) {
  return useQuery({
    queryKey: keys.candidates(slotId, cursor),
    queryFn: () =>
      unwrap(
        api.GET('/api/slots/{slot_id}/candidates', {
          params: { path: { slot_id: slotId }, query: { limit: 5, cursor } },
        }),
      ),
    enabled,
    placeholderData: keepPreviousData,
  })
}

export function useContactLog(patientId: string | null) {
  return useQuery({
    queryKey: keys.contactLog(patientId ?? ''),
    queryFn: () =>
      unwrap(
        api.GET('/api/patients/{patient_id}/contact-log', {
          params: { path: { patient_id: patientId! } },
        }),
      ),
    enabled: patientId !== null,
  })
}

export function usePatientSearch(q: string) {
  return useQuery({
    queryKey: keys.patients(q),
    queryFn: () => unwrap(api.GET('/api/patients', { params: { query: { q, limit: 8 } } })),
    enabled: q.trim().length >= 2,
    placeholderData: keepPreviousData,
  })
}

/** After any change, everything that shows schedule or slot state is refetched. */
function useInvalidateSchedule() {
  const client = useQueryClient()
  return () =>
    Promise.all(
      ['agenda', 'appointment', 'slots', 'slot', 'candidates', 'contact-log'].map((k) =>
        client.invalidateQueries({ queryKey: [k] }),
      ),
    )
}

export function useChangeStatus() {
  const invalidate = useInvalidateSchedule()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: Schemas['AppointmentStatus'] }) =>
      unwrap(
        api.POST('/api/appointments/{appointment_id}/status', {
          params: { path: { appointment_id: id } },
          body: { status },
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useOfferNext() {
  const invalidate = useInvalidateSchedule()
  return useMutation({
    mutationFn: (slotId: number) =>
      unwrap(api.POST('/api/slots/{slot_id}/offers', { params: { path: { slot_id: slotId } } })),
    onSuccess: invalidate,
  })
}

export function useRespond() {
  const invalidate = useInvalidateSchedule()
  return useMutation({
    mutationFn: ({ offerId, outcome }: { offerId: number; outcome: Schemas['OfferOutcome'] }) =>
      unwrap(
        api.POST('/api/offers/{offer_id}/response', {
          params: { path: { offer_id: offerId } },
          body: { outcome },
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useBookManually() {
  const invalidate = useInvalidateSchedule()
  return useMutation({
    mutationFn: ({ slotId, ...body }: { slotId: number } & Schemas['ManualBookingIn']) =>
      unwrap(
        api.POST('/api/slots/{slot_id}/appointments', {
          params: { path: { slot_id: slotId } },
          body,
        }),
      ),
    onSuccess: invalidate,
  })
}

export function useOptOut() {
  const invalidate = useInvalidateSchedule()
  return useMutation({
    mutationFn: (entryId: number) =>
      unwrap(
        api.POST('/api/waitlist/{entry_id}/opt-out', { params: { path: { entry_id: entryId } } }),
      ),
    onSuccess: invalidate,
  })
}

export function useSetDemoClock() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (now: string) => unwrap(api.PUT('/api/demo/clock', { body: { now } })),
    onSuccess: () => client.invalidateQueries(),
  })
}

export function useResetDemo() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => unwrap(api.POST('/api/demo/reset')),
    onSuccess: () => client.invalidateQueries(),
  })
}
