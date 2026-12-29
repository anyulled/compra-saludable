type WorkerResultMessage =
  | { type: "status"; message: string }
  | { type: "result"; ok: true; result: unknown }
  | { type: "result"; ok: false; error: string };

async function optimizeViaApi(payload: unknown): Promise<unknown> {
  const response = await fetch("/api/optimize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result = (await response.json()) as { error?: string };
  if (!response.ok) throw Error(result.error || "No se pudo generar el menú.");
  return result;
}

function optimizeViaWorker(
  payload: unknown,
  onStatus?: (message: string) => void,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./browser-optimizer-worker.ts", import.meta.url),
      { type: "module" },
    );
    const cleanup = () => {
      worker.terminate();
    };
    worker.addEventListener("message", (event: MessageEvent<WorkerResultMessage>) => {
      const data = event.data;
      if (data.type === "status") {
        onStatus?.(data.message);
        return;
      }
      cleanup();
      if (data.ok) resolve(data.result);
      else reject(Error(data.error));
    });
    worker.addEventListener("error", (event) => {
      cleanup();
      reject(Error(event.message || "Falló el cálculo del menú en el navegador."));
    });
    worker.postMessage(payload);
  });
}

export async function runClientOptimize<T>(
  payload: unknown,
  onStatus?: (message: string) => void,
): Promise<T> {
  const result =
    typeof Worker !== "undefined"
      ? await optimizeViaWorker(payload, onStatus)
      : await optimizeViaApi(payload);
  return result as T;
}
