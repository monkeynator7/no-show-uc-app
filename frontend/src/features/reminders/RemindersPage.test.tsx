import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Schemas } from '../../api/client'
import { mockApi } from '../../test/api'
import { json, MANAGER, renderPage, SECRETARY } from '../../test/render'
import { RemindersPage } from './RemindersPage'

const appointment = (
  id: string,
  name: string,
  status: Schemas['AppointmentStatus'],
  time: string,
  recent = 0,
): Schemas['AppointmentOut'] => ({
  id,
  center_id: 'CEN-01',
  starts_at: `2026-12-17T${time}:00-03:00`,
  ends_at: `2026-12-17T${time}:00-03:00`,
  status,
  allowed_transitions: status === 'scheduled' ? ['confirmed', 'arrived', 'cancelled', 'no_show'] : ['arrived', 'cancelled', 'no_show'],
  source: 'imported',
  professional: { id: 'PROF-01', full_name: 'Dr(a). Ficticia Uno' },
  box: { id: 1, code: 'B1' },
  specialty: { code: 7, name: 'Cardiología' },
  consultation_type: { code: 2, name: 'Consulta de seguimiento' },
  patient: { id: `PAC-${id.slice(-3)}`, full_name: name, phone: '+56 9 0000 0000', recent_no_shows: recent, no_show_risk: recent >= 2 },
  released_slot_id: null,
})

const reminders: Schemas['RemindersOut'] = {
  date: '2026-12-17',
  items: [
    { rank: 1, level: 'high', reasons: ['Riesgo de inasistencia: 2 faltas en 90 días', 'Sin confirmar'], appointment: appointment('CIT-0071', 'Rosa Muñoz', 'scheduled', '11:00', 2) },
    { rank: 2, level: 'medium', reasons: ['Faltó a 1 de 4 citas en 6 meses'], appointment: appointment('CIT-0072', 'Iván Soto', 'confirmed', '09:00') },
    { rank: 3, level: 'low', reasons: [], appointment: appointment('CIT-0073', 'Ana Reyes', 'confirmed', '08:30') },
  ],
}

function setup() {
  const calls: { method: string; path: string; search: string; body: unknown }[] = []
  mockApi(async (req) => {
    const url = new URL(req.url)
    const body = req.method === 'GET' ? null : await req.json()
    calls.push({ method: req.method, path: url.pathname, search: url.search, body })
    if (url.pathname === '/api/clock') return json({ now: '2026-12-16T12:00:00-03:00', demo_mode: true })
    if (url.pathname === '/api/reminders') return json(reminders)
    if (url.pathname === '/api/appointments/CIT-0071/status')
      return json({ appointment: { ...reminders.items[0].appointment, status: 'confirmed' }, released_slot: null, message: 'Cita CIT-0071 confirmada.' })
    return json({ detail: 'no mock' }, 404)
  })
  return calls
}

describe('RemindersPage', () => {
  it('asks for tomorrow and lists people in call order, grouped, with the reason', async () => {
    const calls = setup()
    renderPage(<RemindersPage />, { staff: SECRETARY, path: '/recordatorios' })

    const rows = await screen.findAllByRole('row')
    const names = rows.map((r) => r.textContent ?? '').filter((t) => /Rosa|Iván|Ana/.test(t))
    expect(names.map((t) => t.match(/Rosa|Iván|Ana/)?.[0])).toEqual(['Rosa', 'Iván', 'Ana'])
    expect(screen.getByRole('columnheader', { name: /Recordar primero \(1\)/ })).toBeInTheDocument()
    expect(screen.getByText('Riesgo de inasistencia: 2 faltas en 90 días')).toBeInTheDocument()
    expect(screen.getByText('Sin faltas recientes, ya confirmada')).toBeInTheDocument()
    expect(calls.find((c) => c.path === '/api/reminders')?.search).toBe('?date=2026-12-17')
  })

  it('records a confirmation from the list', async () => {
    const calls = setup()
    renderPage(<RemindersPage />, { staff: SECRETARY, path: '/recordatorios?fecha=2026-12-17' })

    const row = (await screen.findByText('Rosa Muñoz')).closest('tr')!
    await userEvent.click(within(row).getByRole('button', { name: 'Confirmó' }))
    await waitFor(() =>
      expect(calls).toContainEqual(
        expect.objectContaining({ method: 'POST', path: '/api/appointments/CIT-0071/status', body: { status: 'confirmed' } }),
      ),
    )
    // Already confirmed appointments offer no confirm button.
    const confirmed = screen.getByText('Iván Soto').closest('tr')!
    expect(within(confirmed).queryByRole('button', { name: 'Confirmó' })).not.toBeInTheDocument()
  })

  it('points a second appointment of the same person to the first call', async () => {
    const second = { ...reminders.items[2], rank: 4, appointment: { ...reminders.items[0].appointment, id: 'CIT-0074', starts_at: '2026-12-17T15:00:00-03:00' } }
    mockApi((req) => {
      const { pathname } = new URL(req.url)
      if (pathname === '/api/clock') return json({ now: '2026-12-16T12:00:00-03:00', demo_mode: true })
      return json({ ...reminders, items: [...reminders.items, second] })
    })
    renderPage(<RemindersPage />, { staff: SECRETARY, path: '/recordatorios?fecha=2026-12-17' })
    expect(await screen.findByText(/Misma persona que el N.º 1/)).toBeInTheDocument()
    expect(screen.getAllByText('Rosa Muñoz')).toHaveLength(2)
  })

  it('is read-only for the manager', async () => {
    setup()
    renderPage(<RemindersPage />, { staff: MANAGER, path: '/recordatorios?fecha=2026-12-17' })
    await screen.findByText('Rosa Muñoz')
    expect(screen.queryByRole('button', { name: 'Confirmó' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Ver en la agenda' })[0]).toHaveAttribute('href', '/?fecha=2026-12-17&cita=CIT-0071')
  })
})
