import { screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import type { Schemas } from '../api/client'
import { mockApi } from '../test/api'
import { json, MANAGER, renderWithQuery, SECRETARY } from '../test/render'
import { SessionProvider } from '../lib/session'
import { Header } from './Header'

function renderHeader(staff: Schemas['StaffOut'], path = '/') {
  mockApi((req) =>
    new URL(req.url).pathname === '/api/staff'
      ? json([SECRETARY, MANAGER])
      : json({ now: '2026-12-16T12:00:00-03:00', demo_mode: true }),
  )
  const router = createMemoryRouter([{ path: '*', element: <Header staff={staff} /> }], {
    initialEntries: [path],
  })
  renderWithQuery(
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>,
  )
}

describe('Header', () => {
  it('does not offer the slot panel to a secretary', () => {
    renderHeader(SECRETARY)
    expect(screen.getByRole('link', { name: 'Agenda' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Panel de cupos' })).not.toBeInTheDocument()
  })

  it('offers the slot panel to the manager', () => {
    renderHeader(MANAGER)
    expect(screen.getByRole('link', { name: 'Panel de cupos' })).toBeInTheDocument()
  })

  it('keeps the chosen day between the agenda and the reminders', () => {
    renderHeader(MANAGER, '/?fecha=2026-12-18')
    expect(screen.getByRole('link', { name: 'Recordatorios' })).toHaveAttribute(
      'href',
      '/recordatorios?fecha=2026-12-18',
    )
    expect(screen.getByRole('link', { name: 'Panel de cupos' })).toHaveAttribute('href', '/panel')
  })
})
