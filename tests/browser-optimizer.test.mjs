import test from "node:test";
import assert from "node:assert/strict";
import { runOptimizerTask } from "../lib/browser-optimizer-runner.mjs";
import { runClientOptimize } from "../lib/browser-optimizer.ts";
import { attachOptimizerWorker, createHighsLoader } from "../lib/browser-optimizer-worker.ts";
import { linearProgram } from "../lib/optimizer-core.mjs";

function makeFeasibleDataset() {
  const profile = { calories: 2000, protein: 100, carbs: 200, fat: 60, restrictions: "" };
  return {
    profiles: [{ ...profile }, { ...profile }],
    products: [{ id: "p", name: "Producto", unit: "g", size: 1000, price: 2, stock: 0 }],
    recipes: ["Desayuno", "Comida", "Cena", "Tentempié"].map((meal, i) => ({
      id: `r${i}`,
      name: `R${i}`,
      meal,
      approved: true,
      calories: 500,
      protein: 25,
      carbs: 50,
      fat: 15,
      sodiumMg: 100,
      ingredients: [{ productId: "p", amount: 100 }],
      rating: 3,
    })),
  };
}

test("linearProgram indexes sparse models in O(nnz) and formats bounds accurately", () => {
  const variables = {};
  const constraints = {};
  for (let i = 0; i < 400; i++) {
    const v = `v_${i}`;
    const c = `c_${i}`;
    variables[v] = { cost: i % 2 === 0 ? 1 : -2, [c]: 3 };
    constraints[c] = i === 0 ? { equal: 3 } : { min: 1, max: 10 };
  }
  const t0 = performance.now();
  const { names, aliases, lp } = linearProgram({
    variables,
    constraints,
    ints: { v_0: 1 },
    binaries: { v_1: 1 },
  });
  const elapsed = performance.now() - t0;
  assert.equal(names.length, 400);
  assert.equal(aliases.v_0, "v0");
  assert.ok(elapsed < 50);
  assert.match(lp, /Minimize\n obj: /);
  assert.match(lp, /= 3/);
  assert.match(lp, />= 1/);
  assert.match(lp, /<= 10/);
});

test("runOptimizerTask ejecuta el MILP estricto primero y usa flexible solo como último recurso", async () => {
  const statuses = [];
  const feasible = makeFeasibleDataset();
  const mockLoadHighs = async () => ({
    solve: (_lp) => {
      const columns = {};
      for (let i = 0; i < 500; i++) columns[`v${i}`] = { Primal: 0 };
      return { Status: "Infeasible", Columns: columns };
    },
  });

  await assert.rejects(
    () => runOptimizerTask(feasible, { loadHighs: mockLoadHighs, onStatus: (m) => statuses.push(m), timeLimit: 2 }),
    /No se ha encontrado un menú/,
  );
  assert.equal(statuses.length, 1);

  const fallbackStatuses = [];
  const fallback = await runOptimizerTask(
    { ...feasible, flexibleFallback: true },
    { loadHighs: mockLoadHighs, onStatus: (m) => fallbackStatuses.push(m), timeLimit: 2 },
  );
  assert.equal(fallback.solutionStatus, "flexible");
  assert.equal(fallback.plan.length, 56);
  assert.equal(fallbackStatuses.length, 2);

  await assert.rejects(
    () => runOptimizerTask({}, { loadHighs: mockLoadHighs, timeLimit: 2 }),
    /dos perfiles/,
  );
});

test("runOptimizerTask devuelve la solución estricta cuando el solver encuentra óptimo", async () => {
  const { default: loadHighs } = await import("highs");
  const statuses = [];
  const result = await runOptimizerTask(makeFeasibleDataset(), {
    loadHighs,
    onStatus: (m) => statuses.push(m),
    timeLimit: 5,
  });
  assert.equal(result.solutionStatus, "optimal");
  assert.equal(result.plan.length, 56);
  assert.equal(statuses.length, 1);
});

test("runClientOptimize usa fetch cuando Worker no está disponible y usa Web Worker cuando existe", async () => {
  const origFetch = globalThis.fetch;
  const origWorker = globalThis.Worker;
  try {
    globalThis.Worker = undefined;
    globalThis.fetch = async () => ({
      ok: true,
      json: async () => ({ solutionStatus: "optimal", plan: [] }),
    });
    const apiRes = await runClientOptimize({ sample: true });
    assert.equal(apiRes.solutionStatus, "optimal");

    globalThis.fetch = async () => ({
      ok: false,
      json: async () => ({ error: "fallo api" }),
    });
    await assert.rejects(() => runClientOptimize({ sample: true }), /fallo api/);

    const events = [];
    let terminated = false;
    class FakeWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        this.listeners.set(type, fn);
      }
      terminate() {
        terminated = true;
      }
      postMessage() {
        this.listeners.get("message")({ data: { type: "status", message: "Trabajando…" } });
        this.listeners.get("message")({ data: { type: "result", ok: true, result: { solutionStatus: "feasible" } } });
      }
    }
    globalThis.Worker = FakeWorker;
    const workerRes = await runClientOptimize({ sample: true }, (m) => events.push(m));
    assert.equal(workerRes.solutionStatus, "feasible");
    assert.deepEqual(events, ["Trabajando…"]);
    assert.equal(terminated, true);

    class ErrorWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        this.listeners.set(type, fn);
      }
      terminate() {}
      postMessage() {
        this.listeners.get("message")({ data: { type: "result", ok: false, error: "fallo worker" } });
      }
    }
    globalThis.Worker = ErrorWorker;
    await assert.rejects(() => runClientOptimize({ sample: true }), /fallo worker/);

    class CrashWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        this.listeners.set(type, fn);
      }
      terminate() {}
      postMessage() {
        this.listeners.get("error")({ message: "boom worker" });
      }
    }
    globalThis.Worker = CrashWorker;
    await assert.rejects(() => runClientOptimize({ sample: true }), /boom worker/);

    let abortedTerminated = false;
    class SlowWorker {
      constructor() {
        this.listeners = new Map();
      }
      addEventListener(type, fn) {
        this.listeners.set(type, fn);
      }
      removeEventListener() {}
      terminate() {
        abortedTerminated = true;
      }
      postMessage() {}
    }
    globalThis.Worker = SlowWorker;
    const preAborted = new AbortController();
    preAborted.abort();
    await assert.rejects(
      () => runClientOptimize({ sample: true }, undefined, preAborted.signal),
      (error) => error.name === "AbortError",
    );
    const liveAbort = new AbortController();
    const pending = runClientOptimize({ sample: true }, undefined, liveAbort.signal);
    liveAbort.abort();
    await assert.rejects(() => pending, (error) => error.name === "AbortError");
    assert.equal(abortedTerminated, true);
  } finally {
    globalThis.fetch = origFetch;
    globalThis.Worker = origWorker;
  }
});

test("attachOptimizerWorker y createHighsLoader enrutan activos WASM y mensajes correctamente", async () => {
  const calls = [];
  let located = "";
  const loader = createHighsLoader("https://mesa.example", async (url) => {
    calls.push(url);
    return {
      default: async (options) => {
        located = options.locateFile("highs.wasm");
        return { solve: () => ({ Status: "Infeasible", Columns: {} }) };
      },
    };
  });
  const posted = [];
  let listener;
  const scope = {
    location: { origin: "https://mesa.example" },
    postMessage: (msg) => posted.push(msg),
    addEventListener: (_type, fn) => { listener = fn; },
  };
  attachOptimizerWorker(scope, loader);
  listener({ data: {} });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(posted[0].type, "status");
  assert.equal(posted[1].type, "result");
  assert.equal(posted[1].ok, false);
  assert.match(posted[1].error, /dos perfiles/);

  const instance = await loader();
  assert.ok(instance);
  assert.equal(calls[0], "https://mesa.example/api/highs-assets/highs.mjs");
  assert.equal(located, "https://mesa.example/api/highs-assets/highs.wasm");
});
