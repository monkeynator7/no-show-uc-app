# No-show: cupos que no se pierden

Herramienta para que la secretaria de un centro médico ambulatorio gestione la agenda del día,
registre asistencia y ofrezca cada cupo liberado a la persona correcta de la lista de espera.

> **Estado:** en construcción. Listo: modelo de datos, reglas R1–R7, API HTTP, interfaz de la
> secretaria y pruebas. Pendiente: recordatorios, panel de la jefa, despliegue y este README completo.

Todos los datos son **100 % ficticios** (ver `backend/seed_data/`). Los nombres y teléfonos de
pacientes no venían en los archivos: se generan de forma determinística y no existen.

## Requisitos

- Docker (para PostgreSQL 16)
- [uv](https://docs.astral.sh/uv/) (Python 3.12)
- Node.js 22 o superior

## Cómo ejecutar

```bash
make seed   # levanta Postgres, aplica migraciones y carga los CSV
make test   # pruebas (incluye CA1–CA5 desde ejemplos_aceptacion.json)
make check  # lint + tipos + pruebas
make api    # API en http://localhost:8000 (documentación en /docs)
make web    # interfaz en http://localhost:5173 (en otra terminal; usa la API de arriba)
```

La primera vez: `cd frontend && npm install`. Si cambia la API, `make gen-api` regenera los tipos
de TypeScript desde el OpenAPI; la CI falla si quedaron desactualizados.

## Interfaz

React 19 + TypeScript + Tailwind 4, TanStack Query para los datos y tipos generados desde el
OpenAPI de la API (`frontend/src/api/schema.d.ts`), así el front no puede pedir un campo que no existe.

- **Inicio:** se elige la usuaria (dos secretarias y la jefa, ficticias).
- **Agenda del día:** grilla hora × profesional y box. Cada cita muestra estado con color y texto,
  y el aviso de riesgo de inasistencia (R7). Solo se ofrecen las acciones válidas según R1.
- **Cancelar:** pide confirmación y avisa si el cupo se libera o no (R2). Si se libera, se abre el
  panel del cupo con dos caminos: *Desde lista de espera* o *Citar de 0*.
- **Cupo liberado:** las 5 primeras personas elegibles en orden (R3, R4), con teléfono visible para
  llamar o copiar. Se ofrece a la primera; *No contestó* y *Rechaza atención* la dejan en la lista
  y pasan a la siguiente (R5). *Sale de lista de espera* pide confirmación. Debajo, el registro de
  ofertas, que no se edita.
- **Hoja de contacto:** listas de espera del paciente y cada llamada que se le hizo.
- **Hora simulada:** en modo demo, el reloj del encabezado permite mover el “ahora” y restablecer
  los datos.

Lo que está seleccionado vive en la URL (`?fecha=…&cupo=…&paciente=…`), así se puede recargar o
compartir. Modo claro y oscuro (sigue al sistema y se puede cambiar). Contraste AA verificado en
ambos modos, foco visible, avisos con `aria-live` y controles de al menos 32 px (40 px los principales).

El logo de UC Christus en el encabezado es material de la marca, usado solo para esta postulación.

## API

Documentación interactiva en `/docs` (OpenAPI). Para entrar se elige una usuaria con
`GET /api/staff` y se envía su id en el header `X-Staff-Id` (el login real está fuera de alcance).
Solo las secretarias registran acciones; la jefa solo lee. Cada usuaria ve su propio centro.

| Flujo | Endpoint |
|---|---|
| Agenda del día con riesgo de inasistencia | `GET /api/appointments?date=` |
| Llegó, atendida, cancelada, no asistió (R1, R2) | `POST /api/appointments/{id}/status` |
| Cupos liberados del día | `GET /api/slots?date=` |
| A quién ofrecer y por qué (R3, R4), de a 5 | `GET /api/slots/{id}/candidates?cursor=` |
| Ofrecer a la siguiente persona | `POST /api/slots/{id}/offers` |
| Registrar respuesta y pasar a la siguiente (R5) | `POST /api/offers/{id}/response` |
| Citar de 0 | `POST /api/slots/{id}/appointments` |
| Hoja de contacto | `GET /api/patients/{id}/contact-log` |
| Salir de la lista de espera | `POST /api/waitlist/{id}/opt-out` |
| Demo: hora simulada y reinicio de datos | `PUT /api/demo/clock`, `POST /api/demo/reset` |

Los errores de negocio responden `409` con `{"detail": "<mensaje en español>", "code": "..."}`.
La hora del sistema es fija en la fecha de referencia del desafío (16-12-2026 12:00) y en modo
demo se puede mover para probar los casos (por ejemplo, cancelar 30 minutos antes).

## Dónde vive cada regla

| Regla | Dónde |
|---|---|
| R1 transiciones de estado | `backend/src/noshow_api/domain/appointments.py` |
| R2 cupo liberado (≥ 60 min) | `domain/appointments.py` + `services/appointments.py` |
| R3 orden de la lista | `services/slots.py` (`ORDER BY` prioridad, fecha de ingreso) + índice `ix_waitlist_queue` |
| R4 elegibilidad | `services/slots.py` (mismo centro y especialidad, sin cita a esa hora) |
| R5 registro de ofertas | tablas `slot_offers` y `offer_responses`, solo inserción (trigger en la migración) |
| R6 un box, una cita | restricción de exclusión `ex_appointments_box_overlap` en PostgreSQL |
| R7 riesgo de inasistencia | `services/risk.py` (≥ 2 en 90 días, historial + agenda) |

## Decisiones

Las decisiones de arquitectura están en [`docs/adr/`](docs/adr/README.md).
