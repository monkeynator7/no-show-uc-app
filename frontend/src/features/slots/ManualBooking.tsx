import { Search } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import type { Schemas } from '../../api/client'
import { useBookManually, usePatientSearch } from '../../api/hooks'
import { Button, ErrorState } from '../../components/ui'
import { announce } from '../../lib/announcer'
import { CONSULTATION_SHORT } from '../../lib/format'
import { useDebounced } from '../../lib/useDebounced'

/** "Citar de 0": book any patient into the slot, skipping the waitlist. */
export function ManualBooking({ slot, onBooked }: { slot: Schemas['SlotDetailOut']; onBooked: (appointmentId: string) => void }) {
  const [q, setQ] = useState('')
  const [patient, setPatient] = useState<Schemas['PatientRef'] | null>(null)
  const [type, setType] = useState(1)
  const search = usePatientSearch(useDebounced(q))
  const book = useBookManually()
  const ids = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!patient) return
    book.mutate(
      { slotId: slot.id, patient_id: patient.id, consultation_type_code: type },
      {
        onSuccess: (a) => {
          announce(`Cita ${a.id} agendada para ${a.patient.full_name}.`)
          onBooked(a.id)
        },
      },
    )
  }

  const results = q.trim().length >= 2 ? search.data : undefined

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" aria-label="Citar a un paciente nuevo">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${ids}-q`} className="text-sm font-medium">
          Paciente
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            id={`${ids}-q`}
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPatient(null)
            }}
            placeholder="Nombre o código, como PAC-120"
            autoComplete="off"
            aria-describedby={`${ids}-hint`}
            className="h-10 w-full rounded-[var(--radius-control)] border border-rule-strong bg-paper pr-3 pl-9 text-ink placeholder:text-muted"
          />
        </div>
        <p id={`${ids}-hint`} className="text-xs text-muted">Escribe al menos 2 letras.</p>
      </div>

      {results && (
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">Resultados</legend>
          {results.length === 0 ? (
            <p className="text-sm text-muted">Sin resultados para “{q.trim()}”.</p>
          ) : (
            results.map((p) => (
              <label
                key={p.id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-control)] border border-rule bg-paper px-3 py-2 has-checked:border-accent has-checked:bg-accent-soft"
              >
                <input type="radio" name={`${ids}-patient`} checked={patient?.id === p.id} onChange={() => setPatient(p)} className="accent-accent" />
                <span className="flex-1">
                  <span className="block font-medium">{p.full_name}</span>
                  <span className="num block text-xs text-muted">
                    {p.id}, {p.phone}
                  </span>
                </span>
              </label>
            ))
          )}
        </fieldset>
      )}
      {search.isError && <ErrorState message={search.error.message} />}

      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium">Tipo de consulta</legend>
        {Object.entries(CONSULTATION_SHORT).map(([code, label]) => (
          <label key={code} className="flex h-10 cursor-pointer items-center gap-3 text-sm">
            <input type="radio" name={`${ids}-type`} checked={type === Number(code)} onChange={() => setType(Number(code))} className="accent-accent" />
            {label}
          </label>
        ))}
      </fieldset>

      {book.isError && <ErrorState message={book.error.message} />}
      <Button type="submit" variant="primary" disabled={!patient} loading={book.isPending}>
        {patient ? `Agendar a ${patient.full_name}` : 'Elige un paciente'}
      </Button>
    </form>
  )
}
