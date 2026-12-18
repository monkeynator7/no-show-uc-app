import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { ApiError } from './api/client'
import App from './App'
import { AgendaRoute } from './features/agenda/AgendaPage'
import { DashboardRoute } from './features/dashboard/DashboardPage'
import { RemindersPage } from './features/reminders/RemindersPage'
import './index.css'
import { SessionProvider } from './lib/session'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Client errors (404, 409, 401) will not fix themselves; only retry network or server trouble.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
})

const router = createBrowserRouter([
  {
    element: <App />,
    children: [
      { index: true, element: <AgendaRoute /> },
      { path: 'recordatorios', element: <RemindersPage /> },
      { path: 'panel', element: <DashboardRoute /> },
      { path: '*', element: <AgendaRoute /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>
    </QueryClientProvider>
  </StrictMode>,
)
