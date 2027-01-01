"use client";
import { useState } from "react";
import { isEstimatedSodium, parseNonNegativeOptionalNumber } from "../lib/format.mjs";
import { nutrients, foodGroups } from "../lib/nutrients.mjs";
import type { Recipe } from "../lib/types";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";

function ExtraNutrientInput({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number | undefined;
  onCommit: (next: number | undefined) => void;
}) {
  const formatted = value === undefined ? "" : String(value);
  const [draft, setDraft] = useState(formatted);
  const [lastSynced, setLastSynced] = useState(value);
  const [error, setError] = useState("");
  if (value !== lastSynced) {
    setLastSynced(value);
    setDraft(value === undefined ? "" : String(value));
    setError("");
  }
  const handleChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseNonNegativeOptionalNumber(raw);
    if (!parsed.valid) {
      setError("El valor debe ser 0 o mayor.");
      return;
    }
    setError("");
    onCommit(parsed.value);
  };
  const handleBlur = () => {
    const parsed = parseNonNegativeOptionalNumber(draft);
    if (parsed.valid) return;
    setDraft(value === undefined ? "" : String(value));
    setError("");
  };
  return (
    <label className="field">
      {label}
      <Input
        type="number"
        min="0"
        step="0.1"
        aria-invalid={error ? true : undefined}
        value={draft}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
      />
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

export default function NutritionExtras({
  recipe,
  update,
}: {
  recipe: Recipe;
  update: (patch: Partial<Recipe>) => void;
}) {
  return (
    <div className="extras">
      <div className="subheading">NUTRIENTES Y GRUPOS · POR RACIÓN</div>
      <p className="help">
        Introducid datos revisados del total de la receta divididos por el número
        de raciones. Un valor vacío es desconocido; cero debe estar verificado.
        Los azúcares libres no son necesariamente los azúcares totales de la
        etiqueta.
      </p>
      <div className="form-grid three">
        {nutrients
          .filter((n) => n.key !== "vitaminDMcg")
          .map((n) => (
            <ExtraNutrientInput
              key={n.key}
              label={`${n.label} (${n.unit})`}
              value={recipe[n.key as keyof Recipe] as number | undefined}
              onCommit={(next) => update({ [n.key]: next })}
            />
          ))}
      </div>
      <label className="field">
        Fuente de los nutrientes
        <Input
          value={recipe.nutritionExtrasSource || ""}
          onChange={(e) =>
            update({
              nutritionExtrasSource: e.target.value,
              ...(recipe.sodiumEstimated === undefined
                ? { sodiumEstimated: isEstimatedSodium(recipe) }
                : {}),
            })
          }
        />
      </label>
      <div className="subheading">GRUPOS PRESENTES · REVISAR MANUALMENTE</div>
      <div className="group-checkboxes">
        {foodGroups.map((g) => (
          <label key={g.key} className="cursor-pointer">
            <Checkbox
              checked={(recipe.foodGroups || []).includes(g.key)}
              onCheckedChange={(checked) =>
                update({
                  foodGroups: checked === true
                    ? [...(recipe.foodGroups || []), g.key]
                    : (recipe.foodGroups || []).filter((x) => x !== g.key),
                })
              }
            />
            <span>{g.label}</span>
          </label>
        ))}
      </div>
      <p className="help">
        La clasificación solo cuenta apariciones de recetas; no garantiza
        cantidades mínimas por grupo.
      </p>
    </div>
  );
}
