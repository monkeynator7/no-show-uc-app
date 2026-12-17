# No-show: cupos que no se pierden

Herramienta para que la secretaria de un centro médico ambulatorio gestione la agenda del día,
registre asistencia y ofrezca cada cupo liberado a la persona correcta de la lista de espera.

> **Estado:** en construcción. Listo: modelo de datos, reglas de negocio R1–R7 y pruebas.
> Pendiente: API HTTP, interfaz, panel de la jefa, despliegue y este README completo.

Todos los datos son **100 % ficticios** (ver `backend/seed_data/`). Los nombres y teléfonos de
pacientes no venían en los archivos: se generan de forma determinística y no existen.

## Requisitos

- Docker (para PostgreSQL 16)
- [uv](https://docs.astral.sh/uv/) (Python 3.12)

## Cómo ejecutar

```bash
make seed   # levanta Postgres, aplica migraciones y carga los CSV
make test   # pruebas (incluye CA1–CA5 desde ejemplos_aceptacion.json)
make check  # lint + tipos + pruebas
```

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
