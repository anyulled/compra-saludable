"use client";
import { useEffect, useRef, useState } from "react";
import { runClientOptimize } from "../lib/browser-optimizer";
import { formatEur, formatNum, isEstimatedSodium, profileDisplayName } from "../lib/format.mjs";
import { makeScenario, scenarios, summarizeScenario, scenarioBasis } from "../lib/scenarios.mjs";
import type { State } from "../lib/types";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Progress } from "./ui/progress";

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
  running,
}: {
  rows: Row[];
  data: State;
  basis: string;
  baseCost: number | undefined;
  running: boolean;
}) {
  const stale = Boolean(basis && basis !== scenarioBasis(data));
  const hasEstimatedSodium = data.recipes.some((recipe) => isEstimatedSodium(recipe));
  return (
    <>
      {stale && (
        <Alert variant="warning" className="mt-3">
          <AlertDescription>
            Los datos han cambiado desde esta comparación; volved a calcularla.
          </AlertDescription>
        </Alert>
      )}
      <div className="scenario-table-wrap" aria-busy={running}>
        <table className="scenario-table">
          <thead>
            <tr>
              <th scope="col">Escenario</th>
              <th scope="col">Compra estimada</th>
              <th scope="col">Diferencia</th>
              <th scope="col">Sodio medio por día</th>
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
                        ?.map((amount, index) => `${profileDisplayName(data.profiles[index], index)}: ${formatNum(Math.round(amount), 0)} mg`)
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
      {hasEstimatedSodium && (
        <p className="help">
          El sodio medio incluye recetas con sodio estimado.
        </p>
      )}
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

export default function ScenarioCompare({
  data,
  canGenerate = true,
}: {
  data: State;
  canGenerate?: boolean;
}) {
  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => {
    controllerRef.current?.abort();
  }, []);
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
    <Card className="scenario-panel">
      <section aria-busy={running}>
        <CardHeader>
          <CardTitle className="text-lg">Comparar escenarios</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="help">
            Simula una compra sin despensa y otra con precios un 10 % mayores. Cada escenario recalcula el menú completo con los límites y recetas fijadas actuales. Los resultados no modifican vuestro menú ni la lista.
          </p>
          {!canGenerate && (
            <Alert variant="default" className="mb-3">
              <AlertDescription>
                Completad los objetivos de ambos perfiles antes de comparar escenarios.
              </AlertDescription>
            </Alert>
          )}
          <div className="toolbar-actions">
            <Button variant="secondary" disabled={running || !canGenerate} onClick={() => void run()}>
              {running ? "Calculando…" : "Comparar escenarios"}
            </Button>
            {running && (
              <Button variant="secondary" onClick={cancel}>
                Cancelar
              </Button>
            )}
          </div>
          {running && (
            <div className="mt-3 flex flex-col gap-2">
              <p role="status" className="help m-0">{progress}</p>
              <Progress indeterminate aria-label="Calculando escenarios" />
            </div>
          )}
          {!running && notice && <p role="status" className="help">{notice}</p>}
          {rows.length > 0 && (
            <ScenarioTable rows={rows} data={data} basis={basis} baseCost={baseCost} running={running} />
          )}
        </CardContent>
      </section>
    </Card>
  );
}
