# ADR-004: Despliegue provisorio en Vercel + Neon

**Estado:** Aceptada · **Fecha:** 2026-12-17

## Contexto
Una URL para que el equipo evaluador pruebe la app, gratis, por unas semanas.

## Opciones consideradas
| | Vercel + Neon (elegida) | Render / Railway / Fly.io | AWS (App Runner/ECS + RDS) |
|---|---|---|---|
| Costo | Gratis | Gratis con «sueño» o pago | Pago por hora |
| Setup | Bajo | Bajo | Alto (IAM, VPC, RDS) |
| Primera carga | Rápida | Render gratis tarda ~50 s | Rápida |
| Modelo | Funciones serverless | Contenedor | Contenedor |

## Consecuencias
- Usar la URL *pooled* de Neon; revisar sentencias preparadas de psycopg con el pooler.
- Migraciones con un comando explícito antes de cada despliegue, no al arrancar la función.
- Plan B: el mismo backend en un contenedor (Render/Fly) si FastAPI en Vercel da problemas.
