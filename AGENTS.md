<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Operaciones del proyecto

Antes de administrar GitHub, Google Cloud, Vercel, Supabase o migrar datos, consulta [Operaciones de terminal](docs/operaciones-terminal.md). Incluye los flujos autorizados, variables requeridas y precauciones para no exponer secretos ni modificar por error los proyectos de producción.

## Principios del producto y del optimizador

- El optimizador resuelve el problema de la dieta de Stigler combinado con palatabilidad: elegir un conjunto manejable de recetas repetibles durante 14 días sin causar hastío, minimizando el coste total y el desperdicio aprovechando al máximo los envases enteros comprados (reutilizar cada kilo de arroz, pescado o patatas entre recetas).
- El modelo MILP estricto siempre se ejecuta primero; el modo flexible es exclusivamente un último recurso cuando el MILP estricto no obtiene solución verificada.
- Las limitaciones de infraestructura (como el límite de 60 s en Vercel) se resuelven mediante arquitectura (ejecución WASM en cliente, colas o procesos asíncronos), nunca recortando el rigor matemático del modelo.

## Ámbitos de decisión (estrategia vs. táctica)

- El usuario toma las decisiones estratégicas: visión de producto, arquitectura, alcance, compromisos de rigor y cambios sobre producción.
- El agente se encarga de la implementación táctica: diagnosticar, implementar, validar y recomendar alternativas fundamentadas con datos antes de decidir por su cuenta, evitando pisar el ámbito estratégico del usuario.
