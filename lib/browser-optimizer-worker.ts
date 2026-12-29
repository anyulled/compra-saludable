import { runOptimizerTask } from "./browser-optimizer-runner.mjs";

type HighsOptions = { locateFile: (file: string) => string };
type HighsModule = { default: (options: HighsOptions) => Promise<unknown> };

type WorkerScope = {
  location: { origin: string };
  postMessage: (message: unknown) => void;
  addEventListener: (type: "message", listener: (event: MessageEvent) => void) => void;
};

export function createHighsLoader(
  origin: string,
  importer: (url: string) => Promise<HighsModule> = (url) => import(/* webpackIgnore: true */ url) as Promise<HighsModule>,
) {
  return async () => {
    const moduleUrl = new URL("/api/highs-assets/highs.mjs", origin).href;
    const mod = await importer(moduleUrl);
    return mod.default({
      locateFile: (file: string) => new URL(`/api/highs-assets/${file}`, origin).href,
    });
  };
}

export function attachOptimizerWorker(
  scope: WorkerScope,
  loadHighs: () => Promise<unknown> = createHighsLoader(scope.location.origin),
) {
  scope.addEventListener("message", (event) => {
    void (async () => {
      try {
        const result = await runOptimizerTask(event.data, {
          loadHighs,
          onStatus: (message: string) => scope.postMessage({ type: "status", message }),
          timeLimit: 45,
        });
        scope.postMessage({ type: "result", ok: true, result });
      } catch (error) {
        const message = error instanceof Error ? error.message : "No se pudo generar el menú.";
        scope.postMessage({ type: "result", ok: false, error: message });
      }
    })();
  });
}

if (typeof self !== "undefined" && typeof self.addEventListener === "function") {
  attachOptimizerWorker(self as unknown as WorkerScope);
}
