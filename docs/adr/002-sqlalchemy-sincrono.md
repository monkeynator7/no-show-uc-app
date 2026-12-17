# ADR-002: SQLAlchemy síncrono con FastAPI

**Estado:** Aceptada · **Fecha:** 2026-12-17

## Contexto
La guía habitual de FastAPI recomienda async de punta a punta. FastAPI también soporta
endpoints `def`, que ejecuta en un pool de hilos. Esta app tiene pocas usuarias concurrentes
(secretarias de un centro), transacciones cortas con bloqueos de fila, y se desplegará como
funciones serverless.

## Opciones consideradas

### A. Síncrono (`Session`, endpoints `def`) — actual
| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja: sin `await` en cada acceso, sin errores de carga perezosa (`MissingGreenlet`) |
| Rendimiento | Sobrado para decenas de usuarias; el pool de hilos de FastAPI (40) absorbe la carga |
| Pruebas | pytest simple, transacción por prueba |
| Percepción | Se aparta del «FastAPI async» que muchos esperan ver |

### B. Async (`AsyncSession`, `asyncpg` o `psycopg` async)
| Dimensión | Evaluación |
|---|---|
| Complejidad | Media: `await` en todo, `selectinload` explícito, `pytest-asyncio` |
| Rendimiento | Mejor con miles de conexiones concurrentes de I/O; aquí no se nota |
| Pruebas | Fixtures async, más ceremonia |
| Percepción | Idiomático; alineado con la guía de la mayoría de equipos FastAPI |

## Análisis
El cuello de botella son los bloqueos de fila en PostgreSQL, no los hilos. Async no cambia eso.
Migrar hoy es barato (aún no existe la capa HTTP: son ~4 archivos de servicios y las pruebas);
después cuesta más.

## Decisión
Mantener síncrono. Se explica en la defensa: el límite real son los bloqueos de fila en
PostgreSQL, no los hilos, y FastAPI soporta oficialmente endpoints `def`.

## Consecuencias
- Endpoints declarados con `def` (no `async def`) para no bloquear el event loop.
- Revisar si el volumen crece a cientos de usuarias concurrentes por instancia.
