import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

export type Selection =
  | { kind: 'none' }
  | { kind: 'appointment'; id: string }
  | { kind: 'slot'; id: number }

/** Day, selected appointment or slot, and open contact sheet all live in the URL. */
export function useAgendaUrl() {
  const [params, setParams] = useSearchParams()
  const day = params.get('fecha')
  const cita = params.get('cita')
  const cupo = params.get('cupo')
  const patientId = params.get('paciente')

  const selection: Selection = cita
    ? { kind: 'appointment', id: cita }
    : cupo && /^\d+$/.test(cupo)
      ? { kind: 'slot', id: Number(cupo) }
      : { kind: 'none' }

  const update = useCallback(
    (changes: Record<string, string | null>, replace = false) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          for (const [k, v] of Object.entries(changes)) {
            if (v === null) next.delete(k)
            else next.set(k, v)
          }
          return next
        },
        { replace },
      ),
    [setParams],
  )

  return {
    day,
    selection,
    patientId,
    setDay: (d: string) => update({ fecha: d, cita: null, cupo: null }),
    selectAppointment: (id: string) => update({ cita: id, cupo: null }),
    selectSlot: (id: number) => update({ cupo: String(id), cita: null }),
    clearSelection: () => update({ cita: null, cupo: null }),
    openPatient: (id: string) => update({ paciente: id }),
    closePatient: () => update({ paciente: null }),
    ensureDay: (d: string) => update({ fecha: d }, true),
  }
}
