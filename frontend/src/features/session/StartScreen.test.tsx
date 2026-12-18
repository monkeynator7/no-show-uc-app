import { screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'
import { mockApi } from '../../test/api'
import { json, MANAGER, renderWithQuery, SECRETARY } from '../../test/render'
import { SessionProvider } from '../../lib/session'
import { StartScreen } from './StartScreen'

describe('StartScreen', () => {
  it('names each person with the role she has in the challenge', async () => {
    mockApi(() => json([SECRETARY, MANAGER]))
    const router = createMemoryRouter([{ path: '*', element: <StartScreen /> }])
    renderWithQuery(
      <SessionProvider>
        <RouterProvider router={router} />
      </SessionProvider>,
    )

    const secretary = await screen.findByRole('button', { name: /Paula Ibarra/ })
    expect(secretary).toHaveTextContent('Secretaria de admisión')
    expect(screen.getByRole('button', { name: /Carolina Rojas/ })).toHaveTextContent('Jefa del centro')
  })
})
