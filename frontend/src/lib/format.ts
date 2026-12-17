import type { Schemas } from '../api/client'

export const CLINIC_TZ = 'America/Santiago'

export type AppointmentStatus = Schemas['AppointmentStatus']
export type Priority = Schemas['Priority']
export type OfferOutcome = Schemas['OfferOutcome']

const time = new Intl.DateTimeFormat('es-CL', { timeZone: CLINIC_TZ, hour: '2-digit', minute: '2-digit', hour12: false })
const longDate = new Intl.DateTimeFormat('es-CL', { timeZone: CLINIC_TZ, weekday: 'long', day: 'numeric', month: 'long' })
const shortDateTime = new Intl.DateTimeFormat('es-CL', {
  timeZone: CLINIC_TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
})
const isoDate = new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit' })

export const formatTime = (iso: string) => time.format(new Date(iso))
export const formatShortDateTime = (iso: string) => shortDateTime.format(new Date(iso))
/** YYYY-MM-DD of an instant, in clinic time. */
export const clinicDate = (iso: string) => isoDate.format(new Date(iso))

export function formatLongDate(day: string): string {
  // Noon avoids any timezone edge when turning a calendar date into an instant.
  const text = longDate.format(new Date(`${day}T12:00:00-03:00`))
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** A calendar date "YYYY-MM-DD" as dd-mm-yyyy, the way the clinic writes it. */
export const formatDay = (day: string) => day.split('-').reverse().join('-')

export function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + delta)
  return d.toISOString().slice(0, 10)
}

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  scheduled: 'Agendada',
  confirmed: 'Confirmada',
  arrived: 'Llegó',
  attended: 'Atendida',
  cancelled: 'Cancelada',
  no_show: 'No asistió',
}

/** Verb for the button that moves an appointment to each status. */
export const STATUS_ACTION: Record<AppointmentStatus, string> = {
  scheduled: 'Agendar',
  confirmed: 'Confirmar',
  arrived: 'Registrar llegada',
  attended: 'Marcar atendida',
  cancelled: 'Cancelar cita',
  no_show: 'Marcar inasistencia',
}

export const PRIORITY_LABEL: Record<Priority, string> = { high: 'Alta', medium: 'Media', low: 'Baja' }

export const OUTCOME_LABEL: Record<OfferOutcome, string> = {
  accepted: 'Aceptó',
  declined: 'Rechaza atención',
  no_answer: 'No contestó',
  opted_out: 'Sale de lista de espera',
}

export const CONSULTATION_SHORT: Record<number, string> = { 1: 'Primera consulta', 2: 'Consulta de seguimiento' }

/** Phone without spaces for tel: links. */
export const telHref = (phone: string) => `tel:${phone.replace(/\s+/g, '')}`

const offsetFmt = new Intl.DateTimeFormat('en-US', { timeZone: CLINIC_TZ, timeZoneName: 'longOffset' })

/** Turns a wall-clock "YYYY-MM-DDTHH:mm" in clinic time into an ISO instant with its offset. */
export function clinicLocalToIso(local: string): string {
  // The offset at that wall time; Chile changes it twice a year.
  const guess = new Date(`${local}:00Z`)
  const name = offsetFmt.formatToParts(guess).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT-03:00'
  const offset = name === 'GMT' ? '+00:00' : name.replace('GMT', '')
  return `${local}:00${offset}`
}

const localInput = new Intl.DateTimeFormat('sv-SE', {
  timeZone: CLINIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
})

/** An instant as the "YYYY-MM-DDTHH:mm" value a datetime-local input expects, in clinic time. */
export const isoToClinicLocal = (iso: string) => localInput.format(new Date(iso)).replace(' ', 'T')

const clockLabel = new Intl.DateTimeFormat('es-CL', {
  timeZone: CLINIC_TZ, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
})
export const formatClock = (iso: string) => clockLabel.format(new Date(iso))
