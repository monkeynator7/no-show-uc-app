import { describe, expect, it } from 'vitest'
import { screenFor, searchTopics, TOPICS, topicsFor } from './pangui'

describe('screenFor', () => {
  it('tells the agenda from an open slot, the reminders and the panel', () => {
    expect(screenFor('/', '?fecha=2026-12-17')).toBe('agenda')
    expect(screenFor('/', '?fecha=2026-12-17&cupo=6')).toBe('slot')
    expect(screenFor('/recordatorios', '')).toBe('reminders')
    expect(screenFor('/panel', '?desde=2026-12-14')).toBe('panel')
  })
})

describe('topicsFor', () => {
  it('suggests the questions of the current screen first', () => {
    const [first] = topicsFor('secretary', 'slot')
    expect(first.screens).toContain('slot')
  })

  it('keeps panel questions for the manager and actions for the secretary', () => {
    const secretary = topicsFor('secretary', 'agenda').map((t) => t.id)
    const manager = topicsFor('manager', 'panel').map((t) => t.id)
    expect(secretary).not.toContain('lost')
    expect(manager).toContain('lost')
    expect(manager).not.toContain('no-answer')
  })

  it('gives every topic an answer and at least one role', () => {
    for (const t of TOPICS) {
      expect(t.answer.length).toBeGreaterThan(0)
      expect(t.roles.length).toBeGreaterThan(0)
    }
  })
})

describe('searchTopics', () => {
  it('finds a question from everyday words, ignoring accents and filler', () => {
    const [best] = searchTopics('secretary', 'agenda', '¿Qué es el triángulo de riesgo?')
    expect(best.id).toBe('risk')
  })

  it('returns nothing when no question matches, so Pangui can say it does not know', () => {
    expect(searchTopics('secretary', 'agenda', 'estacionamiento')).toEqual([])
  })
})
