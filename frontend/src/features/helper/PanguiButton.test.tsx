import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { MANAGER, renderPage, SECRETARY } from '../../test/render'
import { PanguiButton } from './PanguiButton'

describe('PanguiButton', () => {
  it('opens with the questions for the open slot and shows an answer', async () => {
    renderPage(<PanguiButton staff={SECRETARY} />, { staff: SECRETARY, path: '/?fecha=2026-12-17&cupo=6' })
    await userEvent.click(screen.getByRole('button', { name: 'Pangui' }))

    const order = await screen.findByText('¿Por qué una persona va antes que otra en la lista?')
    await userEvent.click(order)
    expect(screen.getByText(/Primero va la prioridad clínica/)).toBeVisible()
    expect(screen.getByText('Regla R3 del desafío.')).toBeInTheDocument()
    expect(screen.queryByText('¿Qué son las horas perdidas?')).not.toBeInTheDocument()
  })

  it('smiles when it opens and when it answers, then goes back to its usual face', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderPage(<PanguiButton staff={SECRETARY} />, { staff: SECRETARY, path: '/' })
    await userEvent.click(screen.getByRole('button', { name: 'Pangui' }))
    const dialog = await screen.findByRole('dialog')
    const smile = () => dialog.querySelector('[data-smiling]')
    expect(smile()).not.toBeNull()

    await act(() => vi.advanceTimersByTimeAsync(1000))
    expect(smile()).toBeNull()

    await userEvent.click(screen.getByText('¿Qué significa el triángulo ⚠?'))
    expect(smile()).not.toBeNull()
    vi.useRealTimers()
  })

  it('answers with the default reply when it does not know', async () => {
    renderPage(<PanguiButton staff={MANAGER} />, { staff: MANAGER, path: '/panel' })
    await userEvent.click(screen.getByRole('button', { name: 'Pangui' }))
    await userEvent.type(screen.getByLabelText('¿Qué quieres saber?'), 'estacionamiento')
    expect(screen.getByText(/Eso todavía no lo sé/)).toBeInTheDocument()
  })

  it('tucks into a side tab after a minute without attention, and comes back out on hover', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    renderPage(<PanguiButton staff={SECRETARY} />, { staff: SECRETARY, path: '/' })
    await act(() => vi.advanceTimersByTimeAsync(59_000))
    await userEvent.hover(screen.getByRole('button', { name: 'Pangui' }))
    await act(() => vi.advanceTimersByTimeAsync(59_000))
    expect(screen.getByRole('button', { name: 'Pangui' })).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(2_000))
    const tab = screen.getByRole('button', { name: 'Pregúntale a Pangui' })
    await userEvent.hover(tab)
    expect(screen.getByRole('button', { name: 'Pangui' })).toBeInTheDocument()
    vi.useRealTimers()
  })

  it('tucks away at once when it sits on top of a button', async () => {
    const pager = document.createElement('button')
    document.body.append(pager)
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockReturnValue({ left: 0, top: 0, width: 100, height: 100 } as DOMRect)
    document.elementsFromPoint = () => [pager, document.body]

    renderPage(<PanguiButton staff={SECRETARY} />, { staff: SECRETARY, path: '/' })
    expect(await screen.findByRole('button', { name: 'Pregúntale a Pangui' })).toBeInTheDocument()

    rect.mockRestore()
    pager.remove()
  })
})
