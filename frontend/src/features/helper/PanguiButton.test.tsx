import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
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

  it('answers with the default reply when it does not know', async () => {
    renderPage(<PanguiButton staff={MANAGER} />, { staff: MANAGER, path: '/panel' })
    await userEvent.click(screen.getByRole('button', { name: 'Pangui' }))
    await userEvent.type(screen.getByLabelText('¿Qué quieres saber?'), 'estacionamiento')
    expect(screen.getByText(/Eso todavía no lo sé/)).toBeInTheDocument()
  })
})
