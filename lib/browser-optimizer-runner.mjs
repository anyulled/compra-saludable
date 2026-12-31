import { optimizeWithSolver } from "./optimizer-core.mjs";
import { buildFlexiblePlan, shouldUseFlexibleFallback } from "./flexible-plan.mjs";

const DEFAULT_BROWSER_TIME_LIMIT = 45;

export async function runOptimizerTask(payload, deps) {
  const { loadHighs, onStatus, timeLimit = DEFAULT_BROWSER_TIME_LIMIT } = deps;
  onStatus?.("Resolviendo la dieta óptima en vuestro navegador (WASM)…");
  try {
    return await optimizeWithSolver(payload, loadHighs, { timeLimit });
  } catch (error) {
    if (shouldUseFlexibleFallback(payload, error)) {
      onStatus?.("Sin solución estricta en el tiempo límite; generando propuesta flexible de respaldo…");
      return buildFlexiblePlan(payload);
    }
    throw error;
  }
}
