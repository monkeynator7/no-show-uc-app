import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Schemas } from '../../api/client'
import { mockApi } from '../../test/api'
import { json, renderWithQuery } from '../../test/render'
import { SlotPanel } from './SlotPanel'

const patient = (id: string, full_name: string, phone: string) => ({ id, full_name, phone })

const baseSlot: Schemas['SlotDetailOut'] = {
  id: 6,
  center_id: 'CEN-01',
  starts_at: '2026-12-17T10:00:00-03:00',
  ends_at: '2026-12-17T10:30:00-03:00',
  released_at: '2026-12-16T12:00:00-03:00',
  status: 'open',
  specialty: { code: 7, name: 'Cardiología' },
  professional: { id: 'PROF-01', full_name: 'Dr(a). Ficticia Uno' },
  box: { id: 1, code: 'B1' },
  source_appointment_id: 'CIT-0068',
  recovered_appointment_id: null,
  pending_offer: null,
  offers: [],
}

const offer: Schemas['OfferOut'] = {
  id: 41,
  slot_id: 6,
  offered_at: '2026-12-16T12:00:00-03:00',
  offered_by: 'Paula Ibarra (ficticia)',
  waitlist_entry_id: 22,
  priority: 'high',
  entered_on: '2026-11-28',
  patient: patient('PAC-022', 'Fernanda Díaz Tapia', '+56 9 0000 0022'),
  response: null,
}

const clock = { now: '2026-12-16T12:00:00-03:00', demo_mode: true }

function setup(slot: Schemas['SlotDetailOut']) {
  const calls: { method: string; path: string; body: unknown }[] = []
  mockApi(async (req) => {
    const { pathname } = new URL(req.url)
    const body = req.method === 'GET' ? null : await req.text().then((t) => (t ? JSON.parse(t) : null))
    calls.push({ method: req.method, path: pathname, body })
    if (pathname === '/api/clock') return json(clock)
    if (pathname === '/api/slots/6') return json(slot)
    if (pathname === '/api/slots/6/candidates')
      return json({
        items: [
          { position: 1, waitlist_entry_id: 22, patient: offer.patient, priority: 'high', entered_on: '2026-11-28', days_waiting: 18, reason: '' },
          { position: 2, waitlist_entry_id: 14, patient: patient('PAC-014', 'Sebastián Flores Espinoza', '+56 9 0000 0014'), priority: 'high', entered_on: '2026-12-01', days_waiting: 15, reason: '' },
        ],
        next_cursor: null,
        skipped: [{ waitlist_entry_id: 60, patient: patient('PAC-060', 'Persona Ocupada', '+56 9 0000 0060'), priority: 'high', entered_on: '2026-11-01', reason: 'Tiene la cita CIT-0086 a esa misma hora.' }],
      })
    if (pathname === '/api/slots/6/offers') return json(offer, 201)
    if (pathname === '/api/offers/41/response')
      return json({ offer, appointment_id: null, next_offer: null, message: 'Respuesta registrada.' })
    return new Response('{}', { status: 404 })
  })
  const handlers = { onClose: vi.fn(), onOpenPatient: vi.fn(), onOpenAppointment: vi.fn() }
  renderWithQuery(<SlotPanel id={6} canEdit {...handlers} />)
  return { calls, handlers }
}

describe('SlotPanel', () => {
  it('lists the waitlist in order and offers the slot to the first person', async () => {
    const { calls } = setup(baseSlot)
    const items = await screen.findAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Fernanda Díaz Tapia')
    expect(items[1]).toHaveTextContent('Sebastián Flores Espinoza')
    expect(screen.getByText(/No elegibles para este cupo \(1\)/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Ofrecer el cupo a Fernanda/ }))
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/api/slots/6/offers')).toBe(true))
  })

  it('records "no contestó" in one click', async () => {
    const { calls } = setup({ ...baseSlot, pending_offer: offer, offers: [offer] })
    await userEvent.click(await screen.findByRole('button', { name: 'No contestó' }))
    await waitFor(() =>
      expect(calls).toContainEqual({ method: 'POST', path: '/api/offers/41/response', body: { outcome: 'no_answer' } }),
    )
  })

  it('asks before taking someone off the waitlist', async () => {
    const { calls } = setup({ ...baseSlot, pending_offer: offer, offers: [offer] })
    await userEvent.click(await screen.findByRole('button', { name: 'Sale de lista de espera' }))
    expect(calls.some((c) => c.path === '/api/offers/41/response')).toBe(false)
    expect(screen.getByText(/Solo si lo pidió/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Sí, sale de la lista' }))
    await waitFor(() =>
      expect(calls).toContainEqual({ method: 'POST', path: '/api/offers/41/response', body: { outcome: 'opted_out' } }),
    )
  })

  it('shows the phone of the person being called as a call link', async () => {
    setup({ ...baseSlot, pending_offer: offer, offers: [offer] })
    const link = await screen.findByRole('link', { name: '+56 9 0000 0022' })
    expect(link).toHaveAttribute('href', 'tel:+56900000022')
  })

  it('hides every action from a read-only user', async () => {
    mockApi((req) => {
      const { pathname } = new URL(req.url)
      if (pathname === '/api/clock') return json(clock)
      return json({ ...baseSlot, pending_offer: offer, offers: [offer] })
    })
    renderWithQuery(<SlotPanel id={6} canEdit={false} onClose={vi.fn()} onOpenPatient={vi.fn()} onOpenAppointment={vi.fn()} />)
    await screen.findByText('Ofreciendo el cupo a')
    expect(screen.queryByRole('button', { name: 'Aceptó' })).not.toBeInTheDocument()
  })
})
