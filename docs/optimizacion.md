# Modelo de optimización de Mesa

## De la dieta de Stigler a la planificación actual

El problema clásico pregunta qué cantidades de alimentos escoger para minimizar el coste y satisfacer requisitos de nutrientes. Stigler publicó un análisis heurístico en 1945; versiones posteriores formularon el problema como programación lineal y resolvieron el ejemplo histórico de 77 alimentos y 9 nutrientes. Es una demostración de optimización matemática; sus alimentos, precios y requisitos históricos no son los datos que usa Mesa. Consulta la explicación de [Google OR-Tools](https://developers.google.com/optimization/lp/stigler_diet) y la revisión académica [A Review of the Use of Linear Programming to Optimize Diets](https://pmc.ncbi.nlm.nih.gov/articles/PMC6021504/).

Mesa conserva el patrón de «minimizar un objetivo sujeto a restricciones», pero las variables representan **frecuencias quincenales** de recetas aprobadas, porciones totales y envases enteros durante 14 días para dos personas. El solver aplica los objetivos acordados para cada perfil; no genera recomendaciones a partir de un diagnóstico. Los resultados dependen de que recetas, precios y valores nutricionales estén introducidos correctamente.

## Variables y restricciones (modelo compacto por frecuencias)

Para receta `r`, persona `p`, producto `i`:

- `n[r] ∈ Z≥0` indica cuántas veces se sirve la receta durante los 14 días.
- `x[r,p] ∈ Z≥0` mide el total de medios platos asignados a esa receta para la persona `p` en la quincena (una unidad equivale a `0,5` ración; `n[r] ≤ x[r,p] ≤ 4·n[r]`).
- `b[i] ∈ Z≥0` es el número de envases enteros comprados.
- Variables auxiliares representan exceso de repeticiones (`excess[r] ≥ n[r] − 1`), producto sobrante (`remaining[i]`), existencias que caducan (`expired_stock[i]`) y stock utilizable antes de caducar (`usable_stock[i]`).

Restricciones principales:

- Exactamente `14` comidas en cada franja (`Desayuno`, `Comida`, `Cena`, `Tentempié`).
- Para cada persona, energía y macros acumulados en los 14 días deben estar entre el `90 %` y el `110 %` del objetivo quincenal (`14 × objetivo diario`).
- Nutrientes adicionales activos, mínimos semanales de grupos (`2 × mínimo`), límites de repetición por receta (`maxRecipeRepetitions`) y recetas fijadas (`locks`, con prevalidación estricta de intervalos en cada día fijado) se aplican sin relajarse.
- Si están incompletos los datos nutricionales necesarios (incluido el sodio por ración), el optimizador falla de forma explícita en vez de tratar los desconocidos como cero.

La compra usa envases enteros y tiene en cuenta existencias actuales; las fechas de caducidad limitan qué existencias se cuentan como utilizables antes de expirar.

## Función objetivo implementada

El código minimiza una suma ponderada:

```text
coste de envases
+ 0,05 × valor estimado de sobrantes
+ 0,20 × valor estimado de existencias que caducan sin usar
+ 0,0001 × mg de sodio planificados
+ 0,75 × cada repetición adicional de una receta
+ 0,03 × (4 − valoración) por receta elegida
```

Al pagar envases enteros y penalizar sobrantes, el MILP tiende a elegir un grupo reducido y manejable de recetas repetibles que compartan ingredientes (aprovechando cada kilo de arroz, pescado o patatas entre recetas) y controlen el hastío mediante la penalización de repeticiones y el tope opcional `maxRecipeRepetitions`.

## Flujo de resolución y asignación diaria

```mermaid
flowchart TD
  Input[Perfiles, recetas, productos, locks] --> Validate[Validar forma, nutrientes, fechas, objetivos y días fijados]
  Validate --> Build[Construir MILP compacto por frecuencias O(nnz)]
  Build --> Solve[HiGHS WASM en Web Worker del navegador]
  Solve --> Status{¿Solución verificada?}
  Status -->|Optimal / factible verificada| Schedule[Asignar días sin repetir consecutivas y suavizar porciones]
  Schedule --> Totals[Recalcular envases y sobrantes exactos del calendario]
  Totals --> Result[Menú 14 días, envases y sobrantes]
  Status -->|Inviable o sin solución verificada| Error[Devolver motivo; flexible solo como último recurso]
```

El solver se ejecuta primero siempre en modo MILP estricto mediante **HiGHS WASM en un Web Worker del navegador** (evitando el corte de `60 s` de Vercel). La serialización LP indexa únicamente términos no nulos (`O(nnz)`), reduciendo un catálogo de ~467 recetas de `>20 000` variables binarias a `~2 300` variables enteras y unos pocos milisegundos de construcción.

Una vez obtenidas las frecuencias `n[r]` y porciones totales `x[r,p]`:

1. Se reparten las `n[r]` apariciones en los `14` días respetando fijaciones, priorizando stock próximo a caducar, equilibrando grupos semanales entre semana 1 y semana 2, y evitando repeticiones consecutivas siempre que sea posible (`max(n[r]) ≤ 7`).
2. Se distribuyen los medios platos enteros exactos `x[r,p]` entre las `n[r]` apariciones.
3. Un suavizado determinista intercambia días dentro de cada franja únicamente si mantiene la ausencia de repeticiones consecutivas, los grupos semanales y el uso previo a caducidad, reduciendo la desviación diaria de macros.
4. La lista de envases y sobrantes se calcula a partir del calendario final de `56` comidas para garantizar coherencia exacta.

## Limitaciones conocidas

- Las alergias e inocuidad no son variables de este modelo; los perfiles con restricciones textuales se bloquean hasta soportar verificación automática.
- Los límites nutricionales de `±10 %` en el MILP compacto se aplican sobre el acumulado de 14 días y luego el suavizado equilibra cada día.
- Un resultado `Time limit reached` solo se acepta si pasa la comprobación independiente `isFeasibleSolution` y se etiqueta como `feasible` (no como óptimo probado).
- El modo flexible (`lib/flexible-plan.mjs`) es exclusivamente un último recurso cuando el MILP estricto no devuelve solución verificada.

Para ver cómo el optimizador se conecta a la interfaz, los workers y los endpoints, consulta [Arquitectura](arquitectura.md).
