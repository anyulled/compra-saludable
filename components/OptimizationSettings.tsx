"use client";
import { useEffect, useState } from "react";
import { foodGroups } from "../lib/nutrients.mjs";
import type { OptimizationOptions } from "../lib/types";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

function isIntegerInRange(raw: string, min: number, max: number) {
  const num = Number(raw);
  return Number.isInteger(num) && num >= min && num <= max;
}

function hasAnyPreference(options: OptimizationOptions, drafts: Record<string, string>) {
  const hasCategories = Object.keys(options.categoryMinimums || {}).length > 0;
  return Boolean(
    options.startDate ||
      options.maxRecipeRepetitions !== undefined ||
      hasCategories ||
      Object.keys(drafts).length > 0,
  );
}

function omitKey(record: Record<string, string>, key: string) {
  const next = { ...record };
  delete next[key];
  return next;
}

export default function OptimizationSettings({
  options,
  update,
  onErrorCountChange,
}: {
  options: OptimizationOptions;
  update: (patch: Partial<OptimizationOptions>) => void;
  onErrorCountChange?: (count: number) => void;
}) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmingReset, setConfirmingReset] = useState(false);
  const errorCount = Object.keys(errors).length;
  const categoryErrorCount = Object.keys(errors).filter((key) => key.startsWith("cat:")).length;

  useEffect(() => {
    onErrorCountChange?.(errorCount);
  }, [errorCount, onErrorCountChange]);

  const clearField = (key: string) => {
    setDrafts((current) => omitKey(current, key));
    setErrors((current) => omitKey(current, key));
  };

  const flagFieldError = (key: string, raw: string, message: string) => {
    setDrafts((current) => ({ ...current, [key]: raw }));
    setErrors((current) => ({ ...current, [key]: message }));
  };

  const handleMaxRepetitions = (raw: string) => {
    if (raw === "") {
      clearField("maxRecipeRepetitions");
      update({ maxRecipeRepetitions: undefined });
      return;
    }
    if (!isIntegerInRange(raw, 1, 14)) {
      flagFieldError("maxRecipeRepetitions", raw, "Introducid un entero entre 1 y 14.");
      return;
    }
    clearField("maxRecipeRepetitions");
    update({ maxRecipeRepetitions: Number(raw) });
  };

  const handleCategoryMinimum = (groupKey: string, raw: string) => {
    const fieldKey = `cat:${groupKey}`;
    if (raw === "") {
      clearField(fieldKey);
      const next = { ...options.categoryMinimums };
      delete next[groupKey];
      update({ categoryMinimums: next });
      return;
    }
    if (!isIntegerInRange(raw, 0, 28)) {
      flagFieldError(fieldKey, raw, "Introducid un entero entre 0 y 28.");
      return;
    }
    clearField(fieldKey);
    update({ categoryMinimums: { ...options.categoryMinimums, [groupKey]: Number(raw) } });
  };

  const resetAll = () => {
    setConfirmingReset(false);
    setDrafts({});
    setErrors({});
    update({ startDate: undefined, maxRecipeRepetitions: undefined, categoryMinimums: {} });
  };

  const maxValue = drafts.maxRecipeRepetitions ?? options.maxRecipeRepetitions ?? "";
  const canReset = hasAnyPreference(options, drafts);
  const activeWeeklyMinimums = Object.values(options.categoryMinimums || {}).filter(
    (value) => typeof value === "number" && value > 0,
  ).length;

  return (
    <Card className="mb-4">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg">Preferencias del plan</CardTitle>
        {confirmingReset ? (
          <span className="confirm-inline">
            <span>¿Restablecer todas las preferencias?</span>
            <Button variant="destructiveOutline" size="sm" onClick={resetAll}>
              Sí, restablecer
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setConfirmingReset(false)}>
              Cancelar
            </Button>
          </span>
        ) : (
          <Button variant="secondary" size="sm" disabled={!canReset} onClick={() => setConfirmingReset(true)}>
            Restablecer preferencias
          </Button>
        )}
      </CardHeader>
      <CardContent>
        <p className="help">
          El cálculo favorece cierta variedad. Los límites siguientes son opcionales y obligatorios cuando se activan; pueden hacer que no encontremos un menú que cumpla todas las reglas a la vez.
        </p>
        <div className="form-grid">
          <label className="field">
            Inicio del plan
            <Input
              id="plan-start-date-input"
              type="date"
              value={options.startDate || ""}
              onChange={(event) => update({ startDate: event.target.value || undefined })}
            />
          </label>
          <label className="field">
            Máximo de apariciones de una receta en 14 días
            <Input
              type="number"
              min="1"
              max="14"
              step="1"
              aria-invalid={Boolean(errors.maxRecipeRepetitions)}
              value={maxValue}
              onChange={(event) => handleMaxRepetitions(event.target.value)}
            />
            {errors.maxRecipeRepetitions && (
              <span className="field-error" role="alert">{errors.maxRecipeRepetitions}</span>
            )}
          </label>
        </div>
        <p className="help">
          La fecha es necesaria si hay existencias con caducidad. El máximo cuenta cada plato compartido una vez, no por persona.
        </p>
        <details className="disclosure-section mt-3">
          <summary>
            <span className="inline-flex flex-wrap items-center gap-2">
              <span>Mínimo de recetas por semana</span>
              {activeWeeklyMinimums > 0 && (
                <Badge variant="secondary">{activeWeeklyMinimums}</Badge>
              )}
              {categoryErrorCount > 0 && (
                <Badge variant="destructive">{categoryErrorCount} con error</Badge>
              )}
            </span>
          </summary>
          <div className="disclosure-body">
            <div className="form-grid">
              {foodGroups.map((group) => {
                const fieldKey = `cat:${group.key}`;
                const value = drafts[fieldKey] ?? options.categoryMinimums?.[group.key] ?? "";
                const error = errors[fieldKey];
                return (
                  <label className="field" key={group.key}>
                    {group.label} · apariciones/semana
                    <Input
                      type="number"
                      min="0"
                      max="28"
                      step="1"
                      aria-invalid={Boolean(error)}
                      value={value}
                      onChange={(event) => handleCategoryMinimum(group.key, event.target.value)}
                    />
                    {error && <span className="field-error" role="alert">{error}</span>}
                  </label>
                );
              })}
            </div>
            <p className="help">
              Depende de cómo clasifiquéis las recetas; una receta puede contar en varios grupos. No evalúa la cantidad de cada alimento.
            </p>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
