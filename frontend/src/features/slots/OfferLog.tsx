import type { Schemas } from '../../api/client'
import { formatShortDateTime, OUTCOME_LABEL } from '../../lib/format'

/** Every offer made for this slot. Append-only in the database: it cannot be edited or deleted. */
export function OfferLog({ offers, onOpenPatient }: { offers: Schemas['OfferOut'][]; onOpenPatient: (id: string) => void }) {
  if (offers.length === 0) return null
  return (
    <section aria-labelledby="log-title" className="flex flex-col gap-2">
      <div>
        <h3 id="log-title" className="text-sm font-medium">Registro de ofertas</h3>
        <p className="text-xs text-muted">Queda guardado tal cual; no se edita ni se borra.</p>
      </div>
      <ol className="flex flex-col border-l-2 border-rule pl-4">
        {offers.map((o) => (
          <li key={o.id} className="relative py-2">
            <p className="text-sm">
              <button type="button" onClick={() => onOpenPatient(o.patient.id)} className="cursor-pointer font-medium hover:underline">
                {o.patient.full_name}
              </button>
              {': '}
              <span className={o.response ? 'text-ink' : 'text-accent'}>
                {o.response ? OUTCOME_LABEL[o.response.outcome] : 'esperando respuesta'}
              </span>
            </p>
            <p className="num text-xs text-muted">
              Ofrecido {formatShortDateTime(o.offered_at)}
              {o.offered_by ? ` por ${o.offered_by}` : ''}
              {o.response ? `, respondido ${formatShortDateTime(o.response.responded_at)}` : ''}
            </p>
          </li>
        ))}
      </ol>
    </section>
  )
}
