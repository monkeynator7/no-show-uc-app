import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router'
import type { Schemas } from '../api/client'

export function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Renders a page inside a router, with the signed-in staff member the app shell provides. */
export function renderPage(page: ReactElement, { staff, path = '/' }: { staff: Schemas['StaffOut']; path?: string }) {
  const router = createMemoryRouter(
    [{ element: <Outlet context={staff} />, children: [{ path: '*', element: page }] }],
    { initialEntries: [path] },
  )
  return { router, ...renderWithQuery(<RouterProvider router={router} />) }
}

export const SECRETARY: Schemas['StaffOut'] = { id: 1, full_name: 'Paula Ibarra (ficticia)', role: 'secretary', center_id: 'CEN-01' }
export const MANAGER: Schemas['StaffOut'] = { id: 3, full_name: 'Carolina Rojas (ficticia)', role: 'manager', center_id: 'CEN-01' }
