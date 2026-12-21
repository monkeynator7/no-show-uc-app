import { Clock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useClock, useResetDemo, useSetDemoClock } from '../../api/hooks'
import { Sheet } from '../../components/Sheet'
import { Button, ErrorState } from '../../components/ui'
import { clinicLocalToIso, formatClock, isoToClinicLocal } from '../../lib/format'

const PRESETS = [
  { label: 'Fecha de referencia del desafío', value: '2026-12-16T12:00' },
  { label: 'Jueves 17 a primera hora', value: '2026-12-17T08:30' },
  { label: 'Viernes 18 a primera hora', value: '2026-12-18T08:30' },
]

/** The demo runs on a simulated clock so the business rules can be shown on fixed data. */
export function DemoClock() {
  const clock = useClock()
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [confirmReset, setConfirmReset] = useState(false)
  const setClock = useSetDemoClock()
  const reset = useResetDemo()

  if (!clock.data) return null
  const label = formatClock(clock.data.now)
  if (!clock.data.demo_mode) {
    return <p className="num hidden px-3 text-sm md:block">{label}</p>
  }

  const openSheet = () => {
    setValue(isoToClinicLocal(clock.data.now))
    setConfirmReset(false)
    setClock.reset()
    reset.reset()
    setOpen(true)
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!value) return
    setClock.mutate(clinicLocalToIso(value), { onSuccess: () => setOpen(false) })
  }

  return (
    <>
      <button
        type="button"
        onClick={openSheet}
        className="num inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[var(--radius-control)] px-3 text-sm hover:bg-brand-ink/12"
        aria-label={`Hora simulada: ${label}. Cambiar`}
      >
        <Clock aria-hidden className="size-4" />
        {label}
      </button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        side="center"
        title="Hora simulada"
        description="Las reglas usan esta hora como “ahora”. Solo existe en modo demo."
      >
        <form onSubmit={submit} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Fecha y hora (Santiago)
            <input
              type="datetime-local"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="num h-10 rounded-[var(--radius-control)] border border-rule-strong bg-paper px-3 font-normal text-ink"
            />
          </label>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm font-medium">Atajos</legend>
            {PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setValue(p.value)}
                aria-pressed={value === p.value}
                className="flex h-10 cursor-pointer items-center justify-between rounded-[var(--radius-control)] px-3 text-left text-sm hover:bg-paper-3 aria-pressed:bg-accent-soft aria-pressed:text-accent"
              >
                <span>{p.label}</span>
                <span className="num text-muted">{p.value.slice(8, 10)}-12 {p.value.slice(11)}</span>
              </button>
            ))}
          </fieldset>
          {setClock.isError && <ErrorState message={setClock.error.message} />}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setOpen(false)}>Volver</Button>
            <Button type="submit" variant="primary" loading={setClock.isPending}>
              Usar esta hora
            </Button>
          </div>
        </form>
        <div className="mt-6 border-t border-rule pt-4">
          <p className="text-sm font-medium">Datos de la demo</p>
          <p className="mt-1 text-sm text-muted">
            Vuelve a cargar la agenda y la lista de espera originales. Se borra todo lo registrado.
          </p>
          {reset.isError && <div className="mt-2"><ErrorState message={reset.error.message} /></div>}
          {confirmReset ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="danger"
                loading={reset.isPending}
                onClick={() => reset.mutate(undefined, { onSuccess: () => setOpen(false) })}
              >
                Sí, restablecer
              </Button>
              <Button onClick={() => setConfirmReset(false)}>No</Button>
            </div>
          ) : (
            <Button className="mt-3" variant="danger" onClick={() => setConfirmReset(true)}>
              Restablecer datos
            </Button>
          )}
        </div>
      </Sheet>
    </>
  )
}
