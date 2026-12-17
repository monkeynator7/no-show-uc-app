import { describe, expect, it } from 'vitest'
import { clinicDate, clinicLocalToIso, formatDay, formatTime, isoToClinicLocal, shiftDay } from './format'

describe('clinic time helpers', () => {
  it('reads instants in Santiago time, whatever the offset they come with', () => {
    expect(formatTime('2026-12-17T13:00:00Z')).toBe('10:00')
    expect(clinicDate('2026-12-17T02:30:00Z')).toBe('2026-12-16')
  })

  it('turns a wall-clock input into an instant with the summer offset', () => {
    expect(clinicLocalToIso('2026-12-17T09:30')).toBe('2026-12-17T09:30:00-03:00')
    expect(clinicLocalToIso('2026-07-01T09:30')).toBe('2026-07-01T09:30:00-04:00')
  })

  it('round-trips between the API and a datetime-local input', () => {
    expect(isoToClinicLocal('2026-12-16T12:00:00-03:00')).toBe('2026-12-16T12:00')
  })

  it('moves across month ends and writes dates the Chilean way', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01')
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30')
    expect(formatDay('2026-11-28')).toBe('28-11-2026')
  })
})
