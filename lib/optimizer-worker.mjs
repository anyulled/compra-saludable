import { parentPort, workerData } from "node:worker_threads";
import { createRequire } from "node:module";
import { buildFlexiblePlan } from "./flexible-plan.mjs";

const { optimize } = createRequire(import.meta.url)("./optimizer.cjs");

function shouldUseFlexibleFallback(data, error) {
  return Boolean(
    data?.flexibleFallback &&
      error instanceof Error &&
      error.message.startsWith("No se ha encontrado un menú"),
  );
}

try {
  parentPort.postMessage({ ok: true, result: await optimize(workerData) });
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
