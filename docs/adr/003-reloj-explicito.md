# ADR-003: El «ahora» se pasa explícito a las reglas

**Estado:** Aceptada · **Fecha:** 2026-12-17

## Contexto
R2 (60 minutos) y R7 (90 días) dependen de la hora actual. Los datos del desafío asumen que
«ahora» es el 16-12-2026 12:00, y las pruebas necesitan horas exactas (09:00, 09:30, 10:00).

## Decisión
Ningún servicio llama a `datetime.now()`. Todos reciben `now` como argumento. La capa HTTP lo
obtendrá de un reloj: `APP_NOW` (con zona horaria obligatoria, validada al arrancar) o la hora real.
En la demo, la hora simulada se guardará en la base (no en memoria) para que funcione con varias
instancias serverless.

## Consecuencias
- Pruebas deterministas sin librerías para «congelar» el tiempo.
- Todas las horas son `timestamptz`; la zona de negocio es `America/Santiago`.
