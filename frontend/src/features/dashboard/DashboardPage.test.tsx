import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Schemas } from '../../api/client'
import { mockApi } from '../../test/api'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import { json, MANAGER, renderPage, renderWithQuery, SECRETARY } from '../../test/render'
import { DashboardPage, DashboardRoute } from './DashboardPage'

const dashboard: Schemas['DashboardOut'] = {
  from_date: '2026-12-14',
  to_date: '2026-12-20',
  now: '2026-12-16T12:00:00-03:00',
  totals: { released: 6, recovered: 1, open: 5, unrecovered: 0, no_shows: 4, late_cancellations: 1, recovery_rate: 1 / 6 },
  offers: { total: 2, accepted: 1, declined: 0, no_answer: 1, opted_out: 0, pending: 0 },
  by_specialty: [
    { specialty: { code: 7, name: 'Cardiología' }, released: 2, recovered: 1, open: 1, unrecovered: 0, no_shows: 3, late_cancellations: 1 },
    { specialty: { code: 3, name: 'Dermatología' }, released: 4, recovered: 0, open: 4, unrecovered: 0, no_shows: 1, late_cancellations: 0 },
  ],
}

const offerRow = (id: number, outcome: Schemas['OfferOutcome'] | null): Schemas['OfferHistoryRow'] => ({
  offer_id: id,
  offered_at: '2026-12-16T12:00:00-03:00',
  offered_by: 'Paula Ibarra (ficticia)',
  slot_id: 6,
  slot_starts_at: '2026-12-17T10:00:00-03:00',
  specialty: { code: 7, name: 'Cardiología' },
  professional: { id: 'PROF-01', full_name: 'Dr(a). Ficticia Uno' },
  patient: { id: `PAC-0${id}`, full_name: `Persona ${id}`, phone: '+56 9 0000 0000' },
  priority: 'high',
  response: outcome ? { outcome, responded_at: '2026-12-16T12:05:00-03:00', responded_by: 'Paula Ibarra (ficticia)' } : null,
})

function setup() {
  const requests: URL[] = []
  mockApi((req) => {
    const url = new URL(req.url)
    requests.push(url)
    if (url.pathname === '/api/dashboard') return json(dashboard)
    if (url.pathname === '/api/offers/export')
      return new Response('\ufeffoferta\n1\n', { headers: { 'Content-Type': 'text/csv' } })
    if (url.pathname === '/api/offers') {
      const outcome = url.searchParams.get('outcome')
      const cursor = url.searchParams.get('cursor')
      if (outcome === 'pending') return json({ items: [offerRow(30, null)], next_cursor: null })
      if (cursor) return json({ items: [offerRow(10, 'no_answer')], next_cursor: null })
      return json({ items: [offerRow(20, 'accepted')], next_cursor: 'abc' })
    }
    return json({ detail: 'no mock' }, 404)
  })
  return requests
}

afterEach(() => vi.restoreAllMocks())

describe('DashboardPage', () => {
  it('leads with recovered slots and draws one labelled bar per specialty', async () => {
    setup()
    renderPage(<DashboardPage />, { staff: MANAGER, path: '/panel' })

    expect(await screen.findByText('de 6 liberados')).toBeInTheDocument()
    expect(screen.getByText(/17\s?%\s?recuperado/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Cardiología: 1 recuperado, 1 por recuperar, 0 liberado sin recuperar, 3 no asistió, 1 cancelación tardía/ })).toBeInTheDocument()
    // The table view repeats every number.
    expect(screen.getByRole('rowheader', { name: 'Dermatología' })).toBeInTheDocument()
  })

  it('pages and filters the offer history', async () => {
    const requests = setup()
    renderPage(<DashboardPage />, { staff: MANAGER, path: '/panel' })

    expect(await screen.findByText('Persona 20')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Más antiguas' }))
    expect(await screen.findByText('Persona 10')).toBeInTheDocument()
    expect(requests.some((u) => u.pathname === '/api/offers' && u.searchParams.get('cursor') === 'abc')).toBe(true)

    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Respuesta' }), 'pending')
    expect(await screen.findByText('Persona 30')).toBeInTheDocument()
    expect(screen.getByText('Página 1')).toBeInTheDocument()
  })

  it('downloads the CSV through the API with the same filters', async () => {
    const requests = setup()
    const createUrl = vi.fn(() => 'blob:offers')
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderPage(<DashboardPage />, { staff: MANAGER, path: '/panel' })

    await userEvent.click(await screen.findByRole('button', { name: 'Descargar CSV' }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    const exportUrl = requests.find((u) => u.pathname === '/api/offers/export')!
    expect(exportUrl.searchParams.get('from')).toBe('2026-12-14')
    expect(exportUrl.searchParams.get('to')).toBe('2026-12-20')
    expect(createUrl).toHaveBeenCalled()
  })
})

describe('DashboardRoute', () => {
  it('sends a secretary back to the agenda without asking for the panel', async () => {
    const requests = setup()
    const router = createMemoryRouter(
      [
        {
          element: <Outlet context={SECRETARY} />,
          children: [
            { path: '/', element: <p>Agenda</p> },
            { path: '/panel', element: <DashboardRoute /> },
          ],
        },
      ],
      { initialEntries: ['/panel'] },
    )
    renderWithQuery(<RouterProvider router={router} />)

    expect(await screen.findByText('Agenda')).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
    expect(requests.some((u) => u.pathname === '/api/dashboard')).toBe(false)
  })
})
