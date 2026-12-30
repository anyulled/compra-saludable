"use client";
import { useRef, useState } from "react";
import { runClientOptimize } from "../lib/browser-optimizer";
import { formatEur } from "../lib/format.mjs";
import { makeScenario, scenarios, summarizeScenario, scenarioBasis } from "../lib/scenarios.mjs";
import type { State } from "../lib/types";

type Row = { id: string; label: string; cost?: number; sodiumDaily?: number[]; error?: string };
type ScenarioResult = {
  plan: State["plan"];
  shopping: State["shopping"];
  leftovers: NonNullable<State["leftovers"]>;
};

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === "AbortError";
}

function isBaseScenario(id: string) {
  return id === "base" || id === "current";
}

function hasValidDeltaCosts(
  baseCost: number | undefined,
  cost: number | undefined,
): baseCost is number {
  return (
    typeof baseCost === "number" &&
    Number.isFinite(baseCost) &&
    baseCost > 0 &&
    typeof cost === "number" &&
    Number.isFinite(cost)
  );
}

function formatScenarioDelta(row: Row, baseCost: number | undefined) {
  if (isBaseScenario(row.id)) return "Base";
  if (!hasValidDeltaCosts(baseCost, row.cost)) return "—";
  const diff = (row.cost as number) - baseCost;
  const pct = Math.round((diff / baseCost) * 100);
  const sign = diff >= 0 ? "+" : "";
  return `${sign}${formatEur(diff)} (${sign}${pct} %)`;
}

function ScenarioTable({
  rows,
  data,
  basis,
  baseCost,
}: {
  rows: Row[];
  data: State;
  basis: string;
  baseCost: number | undefined;
}) {
  const stale = Boolean(basis && basis !== scenarioBasis(data));
  return (
    <>
      {stale && (
        <p className="warning">
          Los datos han cambiado desde esta comparación; vuelve a calcularla.
        </p>
      )}
      <div className="scenario-table-wrap">
        <table className="scenario-table">
          <thead>
            <tr>
              <th>Escenario</th>
              <th>Compra estimada</th>
              <th>Diferencia</th>
              <th>Sodio medio por día</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.label}</th>
                {row.error ? (
                  <td colSpan={3}>{row.error}</td>
                ) : (
                  <>
                    <td>{row.cost !== undefined ? formatEur(row.cost) : "—"}</td>
                    <td>{formatScenarioDelta(row, baseCost)}</td>
                    <td>
                      {row.sodiumDaily
                        ?.map((n, i) => `${data.profiles[i].name}: ${Math.round(n)} mg`)
                        .join(" · ")}
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="help">
        El sodio es un promedio de los 14 días, no un máximo diario. El precio simulado no representa una oferta real.
      </p>
    </>
  );
}

async function runSingleScenario(
  scenario: (typeof scenarios)[number],
  snapshot: State,
  signal: AbortSignal,
): Promise<{ row?: Row; aborted: boolean }> {
  try {
    const result = await runClientOptimize<ScenarioResult>(
      makeScenario(snapshot, scenario.id),
      undefined,
      signal,
    );
    return { row: { ...scenario, ...summarizeScenario(result, snapshot.recipes) }, aborted: false };
  } catch (error) {
    if (isAbortError(error)) return { aborted: true };
    return {
      row: { ...scenario, error: error instanceof Error ? error.message : "No se pudo calcular." },
      aborted: false,
    };
  }
}

export default function ScenarioCompare({ data }: { data: State }) {
  const controllerRef = useRef<AbortController | null>(null);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [basis, setBasis] = useState("");
  const [progress, setProgress] = useState("");
  const [notice, setNotice] = useState("");
  const baseCost = rows.find((row) => isBaseScenario(row.id))?.cost;
  const cancel = () => {
    controllerRef.current?.abort();
  };
  const run = async () => {
    const controller = new AbortController();
    controllerRef.current = controller;
    setRunning(true);
    setRows([]);
    setNotice("");
    const snapshot = structuredClone(data);
    const key = scenarioBasis(snapshot);
    try {
      for (const [index, scenario] of scenarios.entries()) {
        setProgress(`Calculando escenario ${index + 1} de ${scenarios.length}…`);
        const outcome = await runSingleScenario(scenario, snapshot, controller.signal);
        if (outcome.aborted) {
          setNotice("Comparación cancelada.");
          return;
        }
        const nextRow = outcome.row;
        if (nextRow) {
          setRows((current) => [...current.filter((existing) => existing.id !== scenario.id), nextRow]);
        }
      }
      setBasis(key);
    } finally {
      controllerRef.current = null;
      setProgress("");
      setRunning(false);
    }
  };
  return (
    <section className="card scenario-panel">
      <h2>Comparar escenarios</h2>
      <p className="help">
        Simula una compra sin despensa y otra con precios un 10 % mayores. Cada escenario recalcula el menú completo con los límites y recetas fijadas actuales. Los resultados no modifican vuestro menú ni la lista.
      </p>
      <div className="toolbar-actions">
        <button type="button" className="secondary" disabled={running} onClick={() => void run()}>
          {running ? "Calculando…" : "Comparar escenarios"}
        </button>
        {running && (
          <button type="button" className="secondary" onClick={cancel}>
            Cancelar
          </button>
        )}
      </div>
      {running && <p role="status" className="help">{progress}</p>}
      {!running && notice && <p role="status" className="help">{notice}</p>}
      {rows.length > 0 && <ScenarioTable rows={rows} data={data} basis={basis} baseCost={baseCost} />}
    </section>
  );
}
