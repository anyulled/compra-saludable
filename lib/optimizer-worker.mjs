import { parentPort, workerData } from "node:worker_threads";
import { createRequire } from "node:module";
import { buildFlexiblePlan, shouldBypassStrictSolver, shouldUseFlexibleFallback } from "./flexible-plan.mjs";

const { optimize } = createRequire(import.meta.url)("./optimizer.cjs");

try {
  const result = shouldBypassStrictSolver(workerData)
    ? buildFlexiblePlan(workerData)
    : await optimize(workerData);
  parentPort.postMessage({ ok: true, result });
} catch (error) {
  if (shouldUseFlexibleFallback(workerData, error)) {
    try {
      parentPort.postMessage({ ok: true, result: buildFlexiblePlan(workerData) });
    } catch (fallbackError) {
      parentPort.postMessage({ ok: false, error: fallbackError instanceof Error ? fallbackError.message : "No se pudo calcular el menú." });
    }
  } else {
    parentPort.postMessage({ ok: false, error: error instanceof Error ? error.message : "No se pudo calcular el menú." });
  }
}
