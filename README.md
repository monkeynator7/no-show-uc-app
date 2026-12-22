# Desafío UC Christus

## No-show: cupos que no se pierden

**Autora:** Monica Carvajal Romero · [LinkedIn](https://www.linkedin.com/in/monicarvajalr) · [mcarvajalrm@gmail.com](mailto:mcarvajalrm@gmail.com)

Herramienta para que la secretaria de un centro médico ambulatorio gestione la agenda del día,
registre asistencia y ofrezca cada cupo liberado a la persona correcta de la lista de espera. La
jefa del centro ve cuántos cupos se recuperan y por qué se pierden.

**Demo:** <https://no-show-uc-app.vercel.app>

Todos los datos son **100 % ficticios** (`backend/src/noshow_api/seed_data/`). Los archivos no
traían nombres ni teléfonos de pacientes: se generan de forma determinística y no existen.

## Contenido

- [Probarlo en dos minutos](#probarlo-en-dos-minutos)
- [Cómo ejecutar en local](#cómo-ejecutar-en-local)
- [Qué hace](#qué-hace)
- [Reglas de negocio y criterios de aceptación](#reglas-de-negocio-y-criterios-de-aceptación)
- [Lista de espera: contacto y correo semanal](#lista-de-espera-contacto-y-correo-semanal)
- [Recordatorios: cómo se calcula el riesgo](#recordatorios-cómo-se-calcula-el-riesgo)
- [Panel de la jefa: qué cuenta cada número](#panel-de-la-jefa-qué-cuenta-cada-número)
- [¿Y si la lista de espera tuviera 5.000 personas?](#y-si-la-lista-de-espera-tuviera-5000-personas)
- [Stack y decisiones](#stack-y-decisiones)
- [Qué quedó fuera](#qué-quedó-fuera)
- [Cómo usé y validé la IA](#cómo-usé-y-validé-la-ia)
- [Despliegue](#despliegue)
- [Marca](#marca)

## Probarlo en dos minutos

La hora del sistema está fija en la fecha de referencia del desafío, **miércoles 16-12-2026 a las
12:00**. Los cupos que todavía se pueden recuperar están en la agenda de mañana.

1. En la pantalla inicial cada persona aparece con su rol. Entrar como **Paula Ibarra** (nombres ficticios),
secretaria de admisión.
2. Ir al **jueves 17 de diciembre** con la flecha de la agenda.
3. Abrir la cita de las 10:00 de Cardiología (Dr(a). Francisca Fuentes) y **cancelarla**. Faltan
más de 60 minutos, así que el cupo se libera (R2) y se abre la lista de espera.
4. Primero aparece **Fernanda Díaz Tapia** (PAC-022): prioridad Alta y la fecha de ingreso más
antigua (R3, el caso CA1). **Ofrecer el cupo** y registrar *Rechaza atención*: pasa a la
siguiente persona y las dos ofertas quedan en el registro (R5, CA2).
5. Registrar *Aceptó* con alguien: se crea la cita nueva en ese mismo box.
6. Salir y entrar como **Marcela Vidal**, jefa del centro: el **Panel de cupos**, que solo ella
ve, ya cuenta ese cupo recuperado.

Para el caso CA3, mover la hora con el reloj del encabezado a las 09:35 del 17-12 y cancelar una
cita de las 10:00: el sistema avisa que el cupo no se libera. El mismo reloj tiene **Restablecer
datos**, que deja la demo como al principio.

## Cómo ejecutar en local

Requisitos: Docker (PostgreSQL 16), [uv](https://docs.astral.sh/uv/) (Python 3.12) y Node.js 22
o superior.

```bash
cd frontend && npm install && cd ..
```

```bash
make seed
```

```bash
make api
```

```bash
make web
```

`make seed` levanta Postgres en Docker (puerto 5433), aplica las migraciones y carga los CSV.
`make api` deja la API en <http://localhost:8000> (documentación en `/api/docs`) y `make web` la
interfaz en <http://localhost:5173>; cada una en su propia terminal.

```bash
make check
```

Corre lint, tipos y pruebas de las dos partes (la CI de GitHub corre lo mismo en cada push). Si
cambia la API, `make gen-api` regenera los tipos de TypeScript desde el OpenAPI; la CI falla si
quedaron desactualizados.

## Qué hace

### Para la secretaria

- **Agenda del día:** grilla hora por profesional y box. Cada cita muestra su estado con color y
texto, y la marca de riesgo de inasistencia (R7). Solo se ofrecen las acciones válidas según R1.
- **Cancelar:** pide confirmación y avisa si el cupo se libera o no (R2). Si se libera, el panel
del cupo da dos caminos: *Desde lista de espera* o *Citar de 0*.
- **Cupo liberado:** las 5 primeras personas elegibles en orden (R3, R4), cada una con el motivo de
su lugar y el teléfono visible para llamar o copiar, con paginación para ver las siguientes.
Quienes ya tienen una cita a esa hora aparecen aparte, con la cita que lo impide.
- **Hoja de contacto:** listas de espera del paciente y cada llamada que se le hizo.
- **Recordatorios:** las citas de mañana en el orden en que conviene llamar, agrupadas en
*Recordar primero*, *Después* y *Al final*, con el motivo de cada lugar. Si una persona tiene
varias citas ese día, una sola llamada.

### Para la jefa

- **Panel de cupos:** por defecto la semana en curso. Cupos recuperados de los liberados, los que
todavía se pueden recuperar y las horas perdidas; un gráfico por especialidad de qué pasó con
cada hora, con su tabla de detalle; y el historial de ofertas, filtrable por respuesta, paginado
y descargable en CSV. El panel es solo de la jefa (la historia 5 del desafío): la secretaria
no lo ve en el menú y la API le responde 403. A la vez, la jefa solo lee: puede ver la agenda y
los recordatorios, pero no cambiar citas ni ofertas.

### Pangui, el asistente (extra)

El botón con la cara de **Pangui**, abajo a la derecha, abre preguntas frecuentes sobre las
reglas de la app: por qué alguien va primero en la lista, qué significa la marca de riesgo,
cuándo se libera un cupo o qué cuenta cada número del panel. Sugiere primero las preguntas de la
pantalla abierta y del rol de la usuaria, y tiene un buscador que ignora tildes y palabras de
relleno. Si pasa un minuto sin que nadie le pase el mouse, o si queda encima de un botón o un enlace,
se recoge y solo asoma su cara en el borde derecho. Pangui sonríe un momento al abrirse y cada vez que responde (`frontend/public/brand/pangui/`, recortadas de
`docs/asistente/pangui-original.webp`).

Hoy no usa inteligencia artificial: las respuestas están escritas de antemano a partir de las
reglas (`frontend/src/features/helper/pangui.ts`), así que nunca inventa ni contradice una regla.
Si no encuentra la pregunta, lo dice. Se podría incorporar IA más adelante; las indicaciones
completas para ese asistente están en [`docs/asistente/pangui.md`](docs/asistente/pangui.md). Pangui es el
asistente de la UC; aquí es una adaptación para la postulación, no un producto oficial.

### Detalles de interfaz

- Lo seleccionado vive en la URL (`?fecha=…&cupo=…&paciente=…`, `/panel?desde=…&hasta=…`): se
puede recargar o compartir.
- Modo claro y oscuro (sigue al sistema y se puede cambiar), con contraste AA verificado en ambos.
- Enlace *Saltar al contenido* para teclado, foco visible, avisos con `aria-live`, controles de al menos 32 px (40 px los principales) y
animaciones que respetan *reducir movimiento*.
- Los colores del gráfico son una paleta validada para daltonismo (deuteranopía, protanopía y
tritanopía) en los dos modos. En modo claro algunas series quedan bajo 3:1 de contraste, así
que cada segmento tiene su etiqueta y la tabla repite cada número.

### API

Documentación interactiva en `/api/docs`. Para entrar se elige una usuaria con `GET /api/staff` y
se envía su id en el header `X-Staff-Id` (el login real está fuera de alcance). Solo las
secretarias registran acciones, solo la jefa ve el panel y el historial de ofertas, y cada usuaria
ve su propio centro, también al buscar pacientes o abrir su hoja de contacto.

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
| Recordatorios priorizados (por defecto, mañana) | `GET /api/reminders?date=` |
| Panel: liberados, recuperados y perdidos (jefa) | `GET /api/dashboard?from=&to=` |
| Historial de ofertas (jefa) | `GET /api/offers?from=&to=&outcome=&cursor=` |
| Historial de ofertas en CSV (jefa; UTF-8 con BOM, abre bien en Excel) | `GET /api/offers/export?from=&to=&outcome=` |
| Demo: hora simulada y reinicio de datos | `PUT /api/demo/clock`, `POST /api/demo/reset` |

Los errores de negocio responden `409` con `{"detail": "<mensaje en español>", "code": "..."}`,
así la interfaz muestra el motivo tal cual.

## Reglas de negocio y criterios de aceptación

| Regla | Dónde vive |
|---|---|
| R1 transiciones de estado | `backend/src/noshow_api/domain/appointments.py` |
| R2 cupo liberado (≥ 60 min) | `domain/appointments.py` + `services/appointments.py` |
| R3 orden de la lista | `services/slots.py` (`ORDER BY` prioridad, fecha de ingreso, id) + índice `ix_waitlist_queue` |
| R4 elegibilidad | `services/slots.py` (mismo centro y especialidad, sin cita a esa hora) |
| R5 registro de ofertas | tablas `slot_offers` y `offer_responses`: solo inserción, garantizado por un trigger |
| R6 un box, una cita | restricción de exclusión `ex_appointments_box_overlap` en PostgreSQL |
| R7 riesgo de inasistencia | `services/risk.py` (2 o más en 90 días, historial + agenda) |

Las reglas que no se pueden corregir después (R5 y R6) se validan en el dominio, con mensajes
claros, **y** en la base de datos, que las garantiza aunque dos secretarias actúen a la vez o un
script se salte la API ([ADR-001](docs/adr/001-invariantes-en-postgres.md)).

Los cinco criterios se prueban con los casos de `ejemplos_aceptacion.json`, tal como vienen, en
`backend/tests/test_acceptance.py`:

| Criterio | Qué se comprueba |
|---|---|
| CA1 | Con PAC-014, PAC-022 y PAC-031 esperando Cardiología, aparece primero PAC-022 |
| CA2 | Si PAC-022 rechaza, el cupo pasa a PAC-014 y quedan registradas las dos ofertas |
| CA3 | Una cita cancelada 30 minutos antes no libera cupo |
| CA4 | Una cita `atendida` no puede pasar a `no_asistio` |
| CA5 | PAC-052, con inasistencias el 05-10 y el 20-11, aparece con riesgo el 16-12 |

El resto de las pruebas cubre cada transición de R1, los bordes de R2 (60 minutos justos, 59 y después de la hora),
desempates de R3, R4 con citas que se cruzan, la inmutabilidad de R5 y R6 directamente contra
PostgreSQL, que una oferta no se responda dos veces ni una entrada termine en dos citas, los endpoints, los recordatorios y el panel. La interfaz
tiene pruebas de los flujos principales con Testing Library.

## Lista de espera: contacto y correo semanal

**Estados de contacto.** Se mantuvieron los cuatro del spec, cada uno con un efecto claro:

| Respuesta | Qué pasa con la persona | Qué pasa con el cupo |
|---|---|---|
| Aceptó | Sale de la lista (ya tiene su cita) | Se crea la cita |
| Rechaza atención | **Sigue en la lista**, en su mismo lugar | Pasa a la siguiente |
| No contestó | **Sigue en la lista**, en su mismo lugar | Pasa a la siguiente |
| Sale de lista de espera | Sale de la lista (pide confirmación) | Pasa a la siguiente |

Rechazar un cupo no saca a nadie de la lista: la persona puede no poder ese día y seguir
necesitando la hora. Solo sale si lo pide explícitamente. Esto no contradice R5: R5 dice que el
cupo pasa a la siguiente, no que la persona pierda su lugar. Cada intento queda en la hoja de
contacto del paciente y en el historial de ofertas, y no se puede borrar.

Mientras alguien tiene una oferta sin responder, no se le ofrece otro cupo: así una misma entrada
de la lista no puede terminar en dos citas.

**Correo semanal (diseño, no implementado).** Cada lunes, cada persona activa en la lista recibe
un correo: en qué especialidad y centro espera, desde cuándo, y dos enlaces, *Sigo esperando* y
*Ya no necesito la hora*. El segundo llama al mismo caso de uso que la secretaria usa hoy
(`POST /api/waitlist/{id}/opt-out`), con un enlace firmado y de un solo uso, y queda en la hoja de
contacto como *Sale de lista de espera*. Quien no contesta varias semanas seguidas puede marcarse
para que la secretaria lo confirme por teléfono. Así la lista se mantiene al día sin llamadas
inútiles. Para construirlo faltan el correo del paciente (los datos no lo traen), un proveedor de
envío y una tarea programada.

## Recordatorios: cómo se calcula el riesgo

El spec deja abierta la pregunta de cómo calcular el riesgo. La respuesta usa solo lo que ya está
en la hoja de vida del paciente (historial importado más la agenda), sin modelos opacos, para que
la secretaria pueda explicar el orden. Para las citas de un día:

1. **Riesgo de inasistencia (R7):** 2 o más faltas en los últimos 90 días. Va primero.
2. **Sin confirmar** antes que confirmada.
3. **Tasa de faltas en 6 meses** (faltas sobre citas con resultado), de mayor a menor.
4. **Primera consulta** antes que control: no hay historial con ese equipo.
5. **Hora de la cita**, la más temprana primero.

El nivel es *alto* con R7; *medio* si faltó alguna vez en 6 meses o es primera consulta sin
confirmar; *bajo* en el resto. La regla vive en `backend/src/noshow_api/domain/reminders.py`, sin
base de datos, y se prueba en `backend/tests/test_reports.py`.

## Panel de la jefa: qué cuenta cada número

Todo se cuenta por la fecha de la cita o del cupo, en hora de Chile, y en la base de datos, no en
el navegador.

- **Liberados:** cancelaciones con 60 minutos o más de anticipación (R2).
- **Recuperados:** liberados que terminaron en una cita nueva.
- **Por recuperar:** liberados abiertos con hora futura. **Sin recuperar:** abiertos cuya hora ya
pasó.
- **Cancelación tardía:** cancelación sin cupo liberado (menos de 60 minutos): esa hora se perdió.
- **Horas perdidas:** no asistió + cancelación tardía + liberado sin recuperar.
- **Ofertas:** cada llamada registrada, por respuesta, más las que esperan respuesta.

## ¿Y si la lista de espera tuviera 5.000 personas?

**El rendimiento no cambia.** La regla es un `ORDER BY prioridad, fecha de ingreso, id` sobre un
índice parcial que ya está en ese orden y solo incluye a quienes siguen esperando
(`ix_waitlist_queue`: centro, especialidad, prioridad, fecha, id, `WHERE status = 'active'`). La
consulta recorre el índice y se detiene en las 5 personas que muestra; R4 se revisa solo para
ellas, con otro índice. La paginación es por cursor (*keyset*), no por `OFFSET`: la página 100
cuesta lo mismo que la primera.

Lo medí con 5.009 personas esperando la misma especialidad en el mismo centro, en PostgreSQL
local: **0,16 ms** dentro de la base, unos **2 ms** de punta a punta, igual en la primera página
y en la página 100. El plan de ejecución lee 5 filas del índice, no 5.000.

**Lo que sí cambia es la regla misma, y eso es una decisión clínica, no técnica:**

- **Inanición.** Con 5.000 personas, si siempre hay alguien de prioridad Alta, quien entró con
prioridad Baja hace un año nunca llega al principio. Una salida habitual es el
*envejecimiento*: subir la prioridad efectiva después de cierto tiempo de espera, o fijar un
plazo máximo por prioridad. Cabe en la misma consulta (una columna calculada en el índice) sin
perder rendimiento, pero el criterio lo tiene que definir el equipo clínico.
- **Empates.** La fecha de ingreso es un día: con 5.000 personas hay muchas del mismo día y
prioridad. Hoy desempata el id (el orden de ingreso al sistema), que es determinístico pero no
está en la regla. Lo correcto sería guardar la hora de ingreso.
- **La lista envejece.** Con 5.000 personas, muchas de las primeras ya se atendieron en otro lado
o cambiaron de teléfono, y la secretaria pierde el día llamando. Por eso importa el correo
semanal: limpia la lista antes de que alguien tenga que llamar.
- **Una llamada a la vez no alcanza.** Si en vez de llamar se ofreciera el cupo por SMS a las 5
primeras a la vez y lo toma quien responda primero, el cupo se recupera en minutos. El modelo
actual ya lo permite: una oferta por persona, el cupo bloqueado al aceptar y la base desempatando
si dos aceptan a la vez.

## Stack y decisiones

El stack propuesto (FastAPI, React, Tailwind y PostgreSQL) es el que uso habitualmente. Lo
complementé con lo siguiente:

| Pieza | Para qué |
|---|---|
| SQLAlchemy 2 + Alembic | Modelo y migraciones versionadas; el esquema se crea igual en local, en la CI y en Neon |
| PostgreSQL con `btree_gist` | R6 como restricción de exclusión sobre rangos de tiempo |
| uv, ruff y mypy estricto | Dependencias bloqueadas, formato y tipos revisados en cada push |
| TanStack Query + tipos generados desde el OpenAPI | El front no puede pedir un campo que la API no tiene |
| Vitest + Testing Library, pytest contra un Postgres real | Las reglas se prueban contra la misma base que en producción |
| GitHub Actions | Lint, tipos, pruebas y build de las dos partes en cada push |
| Docker Compose | Un solo comando para la base local |

Decisiones principales, con su registro completo en [`docs/adr/`](docs/adr/README.md):

- **Las invariantes críticas viven también en PostgreSQL** (R5 con triggers, R6 con una
restricción de exclusión), porque su violación no se corrige después ([ADR-001](docs/adr/001-invariantes-en-postgres.md)).
- **SQLAlchemy síncrono**: con este volumen, el código síncrono es más simple de leer y probar, y
FastAPI ya corre esos endpoints en un pool de hilos ([ADR-002](docs/adr/002-sqlalchemy-sincrono.md)).
- **El «ahora» se pasa explícito a las reglas**: las pruebas fijan la hora y la demo puede moverla
sin tocar el reloj del servidor ([ADR-003](docs/adr/003-reloj-explicito.md)).
- **Los códigos de la Norma Técnica N°231** (especialidad, tipo de consulta, tipo de
identificador) son catálogos en la base, cargados sin cambios desde los archivos del desafío;
las citas y la lista de espera los referencian con clave foránea.
- **Despliegue en Vercel + Neon** ([ADR-004](docs/adr/004-despliegue-vercel-neon.md)).

Estructura:

```text
backend/
  src/noshow_api/
    domain/     reglas puras, sin base de datos (R1, R2, recordatorios)
    services/   casos de uso con la base (R3, R4, R5, R7)
    api/        rutas FastAPI, esquemas y dependencias
    seed_data/  CSV del desafío y catálogos N°231
  migrations/   Alembic (incluye R5 y R6 en SQL)
  tests/
frontend/src/
  features/     agenda, cupos, recordatorios, panel
  api/          cliente y tipos generados
docs/adr/       decisiones de arquitectura
```

## Qué quedó fuera

Por alcance del desafío:

- Login real: se elige la usuaria de una lista y su id viaja en un header.
- Llamadas, SMS y correos reales; el correo semanal está diseñado, no construido.
- Integración con la ficha clínica.

Por tiempo, y lo próximo que haría:

- **Volver a ofrecer el mismo cupo a quien no contestó.** Hoy, quien no contesta sigue en la
lista pero no vuelve a aparecer para ese mismo cupo; con pocas personas elegibles, convendría
intentarlo de nuevo al final de la ronda.
- **Ofertas que vencen.** Una oferta sin respuesta bloquea el cupo hasta que alguien la registra;
debería vencer sola después de un tiempo.
- **Cancelar después de la hora.** R1 permite cancelar una cita `agendada` aunque su hora ya haya
pasado; no libera cupo (R2), pero debería marcarse como no asistió.
- **Hora de ingreso a la lista** para desempatar sin depender del id (ver la sección de 5.000).
- Pruebas end-to-end en el navegador (Playwright) y monitoreo de errores en producción.
- Interfaz para pantallas chicas: la agenda está pensada para el escritorio de la secretaria. Por
ahora, bajo 1024 px de ancho la app avisa que se ve mejor en un computador.

## Cómo usé y validé la IA

Construí la app con **Claude Code** como par de programación, por fases: modelo de datos y reglas,
API, interfaz de la secretaria, recordatorios y panel, despliegue y documentación. En cada fase la
IA proponía un plan, yo lo revisaba y decidía, y recién ahí se escribía el código.

**Lo que decidí yo**, entre otras cosas: que rechazar un cupo no saca a nadie de la lista, mantener
los estados de contacto del spec, SQLAlchemy síncrono en vez de asíncrono, Vercel + Neon para el
despliegue, y revisar cada fase antes de pasar a la siguiente.

**Cómo validé lo que escribió:**

- **Pruebas primero en lo que importa:** los criterios CA1–CA5 se prueban con los casos de
`ejemplos_aceptacion.json` sin tocarlos, y las reglas R5 y R6 se prueban contra PostgreSQL, no
contra un mock.
- **Herramientas que no dependen de la IA:** mypy estricto, ruff, oxlint, TypeScript y la CI en
cada push. Los tipos del front se generan desde la API, así que un desajuste no compila.
- **Revisiones dedicadas** con criterios de arquitectura y de buenas prácticas de FastAPI, que
encontraron problemas reales. El más serio: una persona con ofertas en dos cupos podía aceptar
ambos y quedar con dos citas desde una sola entrada de la lista. Se corrigió y tiene su prueba.
- **Revisión en el navegador** de cada pantalla, en modo claro y oscuro, recorriendo los flujos.
Así apareció, por ejemplo, que una misma persona tenía varios recordatorios el mismo día, lo que
llevó a agruparlos en una sola llamada.
- **La paleta del gráfico se validó con un script** (contraste y daltonismo), no a ojo.
- **La demo publicada se probó** de punta a punta: cancelar, ofrecer, aceptar y ver el resultado
en el panel.

Los datos de pacientes son ficticios y nunca se usaron datos reales en ningún paso.

## Despliegue

Un solo proyecto en **Vercel** con dos servicios (`vercel.json`): la app de Vite (`frontend/`) y
la API FastAPI (`backend/`, como Vercel Function). `/api/*` va a la API y el resto a la app, así el
navegador habla con un solo origen y no hace falta CORS. Cada push a `main` despliega solo.

La base es **Neon** (PostgreSQL 18 serverless, `us-east-1`, la misma región de las funciones). La
API se conecta al endpoint con pooler (PgBouncer en modo transacción); por eso psycopg no usa
sentencias preparadas en ese host y las conexiones inactivas se reciclan
(`backend/src/noshow_api/db.py`).

Variables del proyecto en Vercel:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | URL con pooler de Neon (sensible) |
| `APP_NOW` | `2026-12-16T12:00:00-03:00`, la fecha de referencia del desafío |
| `DEMO_MODE` | `true`: habilita mover la hora y restablecer los datos |

Las migraciones y los datos se cargan desde una máquina con la URL directa (sin pooler):

```bash
cd backend && DATABASE_URL="<url directa de Neon>" uv run alembic upgrade head
```

```bash
cd backend && DATABASE_URL="<url directa de Neon>" uv run python -m noshow_api.seed
```

## Marca

Los colores salen de la paleta de UC Christus entregada con el desafío, como variables de diseño
para los modos claro y oscuro. El logo del encabezado es material de la marca y se usa solo para
esta postulación; no es un producto oficial de UC Christus.
