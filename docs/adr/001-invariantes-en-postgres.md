# ADR-001: Las invariantes críticas también viven en PostgreSQL

**Estado:** Aceptada · **Fecha:** 2026-12-17

## Contexto
R5 (el registro de ofertas no se puede borrar) y R6 (un box no puede tener dos citas a la misma
hora) son reglas cuya violación no se puede corregir después: una oferta borrada es evidencia
perdida; un box doble es un paciente que no se atiende. Varias secretarias trabajan a la vez.

## Decisión
Validar en el dominio (mensajes claros en español) **y** garantizar en la base:
- R6: `EXCLUDE USING gist (box_id WITH =, tstzrange(starts_at, ends_at) WITH &&)` solo sobre
  citas activas. Rangos semiabiertos `[inicio, fin)`: citas consecutivas no chocan.
- R5: `slot_offers`, `offer_responses` y `appointment_status_events` rechazan UPDATE y DELETE
  con un trigger. La respuesta es una fila aparte (una por oferta), así nada se edita nunca.
- Concurrencia: `SELECT … FOR UPDATE` sobre el cupo al ofrecer o responder; la clave única
  `offer_responses.offer_id` es la red de seguridad.

## Opciones consideradas
| | Solo en la aplicación | Aplicación + base (elegida) |
|---|---|---|
| Complejidad | Baja | Media (SQL en la migración) |
| Garantía ante bugs o scripts | Ninguna | Total |
| Concurrencia | Requiere locks perfectos | La base desempata |
| Portabilidad | Cualquier motor | Atado a PostgreSQL |

## Consecuencias
- Más fácil: confiar en los datos para el panel de la jefa; defender la solución.
- Más difícil: cambiar de motor; corregir un registro erróneo exige una fila compensatoria,
  no una edición (es lo correcto para una auditoría).
- `TRUNCATE` sí está permitido: lo usa solo el reinicio de datos de la demo.
