import { useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router'
import type { Schemas } from '../../api/client'
import { Sheet } from '../../components/Sheet'
import { FALLBACK, screenFor, searchTopics } from './pangui'
import { PanguiFace } from './PanguiFace'
import { useSmile } from './useSmile'

/** Pangui: answers about the app's rules, from a fixed set of questions. No AI behind it. */
export function PanguiButton({ staff }: { staff: Schemas['StaffOut'] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-sm font-medium text-brand-ink hover:bg-brand-ink/12"
      >
        <PanguiFace className="size-7" />
        <span className="sr-only xl:not-sr-only">Pangui</span>
      </button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="Pregúntale a Pangui"
        description="Te explico en simple por qué la app hace lo que hace."
      >
        {open && <PanguiPanel role={staff.role} />}
      </Sheet>
    </>
  )
}

function PanguiPanel({ role }: { role: Schemas['StaffRole'] }) {
  const { pathname, search } = useLocation()
  const [query, setQuery] = useState('')
  const inputId = useId()
  const topics = searchTopics(role, screenFor(pathname, search), query)
  const { smiling, smile } = useSmile()
  useEffect(smile, [smile])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <PanguiFace smiling={smiling} className="size-16" />
        <p className="rounded-[var(--radius-card)] bg-paper-2 px-3 py-2 text-sm text-ink-2">
          ¡Hola! Soy Pangui. Elige una pregunta o escribe lo que buscas.
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="text-sm font-medium">
          ¿Qué quieres saber?
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Por ejemplo: riesgo, cancelar, lista"
          className="h-10 rounded-[var(--radius-control)] border border-rule-strong bg-paper px-3 text-[0.9375rem] text-ink placeholder:text-muted"
        />
      </div>

      <div aria-live="polite">
        {topics.length === 0 ? (
          <p className="rounded-[var(--radius-control)] bg-paper-2 p-3 text-sm text-ink-2">{FALLBACK}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {topics.map((t) => (
              <li key={t.id}>
                <details
                  onToggle={(e) => e.currentTarget.open && smile()}
                  className="rounded-[var(--radius-control)] border border-rule bg-paper open:border-accent"
                >
                  <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-medium text-ink hover:bg-paper-3 [&::-webkit-details-marker]:hidden">
                    {t.question}
                  </summary>
                  <div className="flex flex-col gap-2 border-t border-rule px-3 py-3 text-sm text-ink-2">
                    {t.answer.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                    {t.rule && <p className="text-xs text-muted">Regla {t.rule} del desafío.</p>}
                  </div>
                </details>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
