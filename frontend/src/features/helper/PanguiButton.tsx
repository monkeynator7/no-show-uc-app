import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import type { Schemas } from '../../api/client'
import { Sheet } from '../../components/Sheet'
import { FALLBACK, screenFor, searchTopics } from './pangui'
import { PanguiFace } from './PanguiFace'
import { useSmile } from './useSmile'

const IDLE_MS = 60_000
/** Slow enough to read as Pangui moving to the side, not a swap. */
const SLIDE = 'motion-safe:transition-[opacity,transform] motion-safe:duration-500 motion-safe:ease-[var(--ease-out)]'

/** Pangui: answers about the app's rules, from a fixed set of questions. No AI behind it.
 * Big in the corner at first; after a minute without attention it tucks into a small side tab. */
export function PanguiButton({ staff }: { staff: Schemas['StaffOut'] }) {
  const [open, setOpen] = useState(false)
  const [tucked, setTucked] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const scheduleTuck = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setTucked(true), IDLE_MS)
  }, [])
  const wake = useCallback(() => {
    setTucked(false)
    scheduleTuck()
  }, [scheduleTuck])
  // Closing the panel brings Pangui back out.
  const onOpenChange = (next: boolean) => {
    setOpen(next)
    if (!next) setTucked(false)
  }

  // The clock runs only while the panel is closed.
  useEffect(() => {
    if (!open) scheduleTuck()
    return () => clearTimeout(timer.current)
  }, [open, scheduleTuck])

  return (
    <>
      {/* Both stay mounted so one can fade and slide into the other. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={wake}
        aria-hidden={!tucked || undefined}
        inert={!tucked}
        className={`group fixed right-0 bottom-6 z-30 inline-flex cursor-pointer items-center gap-2 rounded-l-full border border-r-0 border-rule bg-paper py-1.5 pr-4 pl-1.5 text-sm font-medium text-ink shadow-lg hover:border-accent ${SLIDE} ${tucked ? 'opacity-100 delay-300' : 'pointer-events-none translate-x-full opacity-0'}`}
      >
        <PanguiFace className="size-10" />
        Pregúntale a Pangui
      </button>
      <button
        type="button"
        onClick={() => setOpen(true)}
        onPointerEnter={wake}
        onFocus={wake}
        aria-hidden={tucked || undefined}
        inert={tucked}
        className={`group fixed right-6 bottom-6 z-30 inline-flex size-29 cursor-pointer items-center justify-center rounded-full border border-rule bg-paper shadow-lg hover:border-accent ${SLIDE} ${tucked ? 'pointer-events-none translate-x-10 translate-y-4 scale-50 opacity-0' : 'opacity-100 delay-150 hover:-translate-y-0.5'}`}
      >
        <PanguiFace className="size-26" />
        <span className="sr-only">Pangui</span>
      </button>
      <Sheet
        open={open}
        onOpenChange={onOpenChange}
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
