import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SmallScreenNotice } from './SmallScreenNotice'

function screenWidth(small: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: small,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))
}

describe('SmallScreenNotice', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    sessionStorage.clear()
  })

  it('warns on a small screen and stays closed for the rest of the visit', async () => {
    screenWidth(true)
    const { unmount } = render(<SmallScreenNotice />)
    expect(await screen.findByRole('dialog', { name: 'Mejor en un computador' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    unmount()
    render(<SmallScreenNotice />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('says nothing on a desktop screen', () => {
    screenWidth(false)
    render(<SmallScreenNotice />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
