"use client";
import { useEffect, useRef, useState } from "react";
import { formatNum, isEstimatedSodium, normalizeForSearch, parseNonNegativeOptionalNumber } from "../lib/format.mjs";
import NutritionExtras from "./NutritionExtras";
import type { Meal, Recipe } from "../lib/types";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { Select } from "./ui/select";

const MEAL_FILTERS: Array<"Todas" | Meal> = ["Todas", "Desayuno", "Comida", "Cena", "Tentempié"];

type QualityFilter = "Todas" | "Con avisos" | "Falta sodio" | "Sodio estimado" | "Sin producto";

const QUALITY_FILTERS: QualityFilter[] = [
  "Todas",
  "Con avisos",
  "Falta sodio",
  "Sodio estimado",
  "Sin producto",
];

const RATING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: "1 · Evitar" },
  { value: 2, label: "2 · Poco" },
  { value: 3, label: "3 · Normal" },
  { value: 4, label: "4 · Gusta" },
  { value: 5, label: "5 · Favorita" },
];

function isUnlinkedIngredient(ingredient: Recipe["ingredients"][number]) {
  return [!ingredient.productId, !ingredient.ignoredForMercadona, Boolean(ingredient.name?.trim())].every(Boolean);
}

function countUnlinkedIngredients(recipe: Recipe) {
  return (recipe.ingredients || []).filter(isUnlinkedIngredient).length;
}

function hasMissingSodium(recipe: Recipe) {
  return !Number.isFinite(recipe.sodiumMg);
}

function matchesQualityFilter(recipe: Recipe, qualityFilter: QualityFilter) {
  if (qualityFilter === "Todas") return true;
  const missingSodium = hasMissingSodium(recipe);
  const estimated = isEstimatedSodium(recipe);
  const unlinked = countUnlinkedIngredients(recipe) > 0;
  if (qualityFilter === "Falta sodio") return missingSodium;
  if (qualityFilter === "Sodio estimado") return estimated;
  if (qualityFilter === "Sin producto") return unlinked;
  return missingSodium || estimated || unlinked;
}

function formatMacro(value: number) {
  return formatNum(value, Number.isInteger(value) ? 0 : 1);
}

function RecipeCompletenessBadges({
  recipe,
  inActivePlan,
}: {
  recipe: Recipe;
  inActivePlan: boolean;
}) {
  const missingSodium = hasMissingSodium(recipe);
  const estimatedSodium = isEstimatedSodium(recipe);
  const unlinkedCount = countUnlinkedIngredients(recipe);
  return (
    <div className="badge-row">
      <Badge variant="outline">{recipe.meal}</Badge>
      {inActivePlan && <Badge variant="secondary">En el menú</Badge>}
      {missingSodium && <Badge variant="warning">Falta sodio</Badge>}
      {estimatedSodium && (
        <Badge
          variant="warning"
          title={recipe.nutritionExtrasSource || "Sodio estimado automáticamente"}
        >
          Sodio estimado
        </Badge>
      )}
      {unlinkedCount > 0 && <Badge variant="warning">{`${unlinkedCount} sin producto`}</Badge>}
    </div>
  );
}

function RecipeRowActions({
  recipe,
  inActivePlan,
  confirmingDelete,
  setConfirmingDelete,
  onEdit,
  onDelete,
}: {
  recipe: Recipe;
  inActivePlan: boolean;
  confirmingDelete: boolean;
  setConfirmingDelete: (confirming: boolean) => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}) {
  if (!onEdit && !onDelete) return null;
  return (
    <div className="row-actions">
      {onEdit && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Editar ${recipe.name}`}
          onClick={() => onEdit(recipe)}
        >
          Editar
        </Button>
      )}
      {onDelete && !confirmingDelete && (
        <Button
          type="button"
          size="sm"
          variant="destructiveOutline"
          aria-label={`Eliminar ${recipe.name}`}
          onClick={() => setConfirmingDelete(true)}
        >
          Eliminar
        </Button>
      )}
      {onDelete && confirmingDelete && (
        <span className="confirm-inline">
          <span>{inActivePlan ? "¿Eliminar? El menú quedará por recalcular." : "¿Eliminar?"}</span>
          <Button
            type="button"
            size="sm"
            variant="destructiveOutline"
            aria-label={`Confirmar eliminación de ${recipe.name}`}
            onClick={() => {
              setConfirmingDelete(false);
              onDelete(recipe);
            }}
          >
            Confirmar
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={`Cancelar eliminación de ${recipe.name}`}
            onClick={() => setConfirmingDelete(false)}
          >
            Cancelar
          </Button>
        </span>
      )}
    </div>
  );
}

function formatOptionalNumber(value: number | undefined) {
  return value === undefined ? "" : String(value);
}

function flushOptionalRecipeNumber(
  raw: string,
  currentValue: number | undefined,
  onValidChange: (next: number | undefined) => void,
) {
  const parsed = parseNonNegativeOptionalNumber(raw);
  if (parsed.valid && parsed.value !== currentValue) onValidChange(parsed.value);
}

function OptionalRecipeNumberInput({
  label,
  ariaLabel,
  step,
  value,
  errorText,
  onValidChange,
}: {
  label: string;
  ariaLabel: string;
  step: string;
  value: number | undefined;
  errorText: string;
  onValidChange: (next: number | undefined) => void;
}) {
  const [draft, setDraft] = useState(() => formatOptionalNumber(value));
  const [lastSynced, setLastSynced] = useState(value);
  const [error, setError] = useState("");
  const timerRef = useRef<number | null>(null);
  const latestRef = useRef({ draft, value, onValidChange });
  latestRef.current = { draft, value, onValidChange };
  if (value !== lastSynced) {
    setLastSynced(value);
    setDraft(formatOptionalNumber(value));
    setError("");
  }
  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };
  useEffect(() => () => {
    if (timerRef.current === null) return;
    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    flushOptionalRecipeNumber(latestRef.current.draft, latestRef.current.value, latestRef.current.onValidChange);
  }, []);
  const commit = (raw: string, restoreOnInvalid: boolean) => {
    clearTimer();
    const parsed = parseNonNegativeOptionalNumber(raw);
    if (!parsed.valid) {
      if (restoreOnInvalid) {
        setDraft(formatOptionalNumber(value));
        setError("");
      }
      return;
    }
    setError("");
    if (parsed.value !== value) onValidChange(parsed.value);
  };
  const handleChange = (raw: string) => {
    setDraft(raw);
    clearTimer();
    const parsed = parseNonNegativeOptionalNumber(raw);
    if (!parsed.valid) {
      setError(errorText);
      return;
    }
    setError("");
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      commit(raw, false);
    }, 500);
  };
  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commit(draft, true);
    }
  };
  return (
    <label className="field">
      <span>{label}</span>
      <Input
        type="number"
        min="0"
        step={step}
        aria-label={ariaLabel}
        aria-invalid={error ? true : undefined}
        value={draft}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={() => commit(draft, true)}
        onKeyDown={handleKeyDown}
      />
      {error && <span className="field-error" role="alert">{error}</span>}
    </label>
  );
}

function RecipeAdvancedDetails({
  recipe,
  update,
}: {
  recipe: Recipe;
  update: (id: string, patch: Partial<Recipe>) => void;
}) {
  return (
    <details className="recipe-details">
      <summary>Nutrición avanzada</summary>
      <div className="recipe-details-body">
        <OptionalRecipeNumberInput
          label="Sodio por ración (mg; vacío si se desconoce)"
          ariaLabel={`Sodio por ración (mg) para ${recipe.name}`}
          step="any"
          value={recipe.sodiumMg}
          errorText="El sodio debe ser 0 o mayor."
          onValidChange={(sodiumMg) =>
            update(recipe.id, {
              sodiumMg,
              sodiumEstimated: false,
              nutritionExtrasSource: sodiumMg === undefined ? undefined : "Confirmado manualmente",
            })
          }
        />
        <OptionalRecipeNumberInput
          label="Vitamina D por ración (µg; vacío si se desconoce)"
          ariaLabel={`Vitamina D por ración (µg) para ${recipe.name}`}
          step="0.1"
          value={recipe.vitaminDMcg}
          errorText="La vitamina D debe ser 0 o mayor."
          onValidChange={(vitaminDMcg) => update(recipe.id, { vitaminDMcg })}
        />
        <label className="field">
          <span>Fuente de vitamina D</span>
          <Input
            aria-label={`Fuente de vitamina D para ${recipe.name}`}
            value={recipe.vitaminDSource || ""}
            onChange={(event) => update(recipe.id, { vitaminDSource: event.target.value })}
          />
        </label>
        <NutritionExtras recipe={recipe} update={(patch) => update(recipe.id, patch)} />
      </div>
    </details>
  );
}

function RecipeRow({ recipe, inActivePlan, update, onConfirmSodium, onEdit, onDelete }: {
  recipe: Recipe;
  inActivePlan: boolean;
  update: (id: string, patch: Partial<Recipe>) => void;
  onConfirmSodium?: (recipe: Recipe) => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const estimatedSodium = isEstimatedSodium(recipe);
  const confirmSodium = () => {
    if (onConfirmSodium) {
      onConfirmSodium(recipe);
      return;
    }
    update(recipe.id, { sodiumEstimated: false, nutritionExtrasSource: "Confirmado manualmente" });
  };
  return (
    <article className="list-row recipe-card">
      <div className="recipe-card-body">
        <div className="recipe-card-head">
          <div>
            <div className="recipe-title-row">
              <strong>{recipe.name}</strong>
              <RecipeCompletenessBadges recipe={recipe} inActivePlan={inActivePlan} />
            </div>
            <p>
              {formatMacro(recipe.calories)} kcal · P {formatMacro(recipe.protein)} g · C {formatMacro(recipe.carbs)} g · G {formatMacro(recipe.fat)} g
              {Number.isFinite(recipe.sodiumMg) ? ` · Sodio ${formatMacro(recipe.sodiumMg ?? 0)} mg${estimatedSodium ? " (estimado)" : ""}` : ""}
            </p>
          </div>
          <label className="rating">
            Preferencia{" "}
            <Select
              aria-label={`Preferencia para ${recipe.name}`}
              className="w-auto min-w-[120px] h-9"
              value={recipe.rating}
              onChange={(event) => update(recipe.id, { rating: Number(event.target.value) || 0 })}
            >
              {recipe.rating === 0 && <option value="0">Sin valorar</option>}
              {RATING_OPTIONS.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </Select>
          </label>
          <RecipeRowActions
            recipe={recipe}
            inActivePlan={inActivePlan}
            confirmingDelete={confirmingDelete}
            setConfirmingDelete={setConfirmingDelete}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <RecipeAdvancedDetails
              recipe={recipe}
              update={update}
            />
          </div>
          {estimatedSodium && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`Confirmar sodio de ${recipe.name}`}
              onClick={confirmSodium}
            >
              Confirmar sodio
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

function qualityFilterCounts(recipes: Recipe[]) {
  return {
    Todas: recipes.length,
    "Con avisos": recipes.filter((recipe) => matchesQualityFilter(recipe, "Con avisos")).length,
    "Falta sodio": recipes.filter(hasMissingSodium).length,
    "Sodio estimado": recipes.filter(isEstimatedSodium).length,
    "Sin producto": recipes.filter((recipe) => countUnlinkedIngredients(recipe) > 0).length,
  };
}

function qualityOptionLabel(quality: QualityFilter, count: number) {
  const base = quality === "Todas" ? "Todos los estados" : quality;
  return `${base} (${count})`;
}

export default function SavedRecipesList({ recipes, activePlanRecipeIds, update, onConfirmSodium, onEdit, onDelete }: {
  recipes: Recipe[];
  activePlanRecipeIds?: Set<string>;
  update: (id: string, patch: Partial<Recipe>) => void;
  onConfirmSodium?: (recipe: Recipe) => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}) {
  const [query, setQuery] = useState("");
  const [mealFilter, setMealFilter] = useState<"Todas" | Meal>("Todas");
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>("Todas");
  if (recipes.length === 0) return null;
  const search = normalizeForSearch(query).trim();
  const isFiltered = Boolean(search || mealFilter !== "Todas" || qualityFilter !== "Todas");
  const qualityCounts = qualityFilterCounts(recipes);
  const clearFilters = () => {
    setQuery("");
    setMealFilter("Todas");
    setQualityFilter("Todas");
  };
  const visible = recipes.filter(
    (recipe) =>
      (mealFilter === "Todas" || recipe.meal === mealFilter) &&
      matchesQualityFilter(recipe, qualityFilter) &&
      (!search || normalizeForSearch(recipe.name).includes(search)),
  );
  const headingCount = isFiltered ? `${visible.length} de ${recipes.length}` : `${recipes.length}`;
  return (
    <Card className="mb-4">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg font-normal">{`Recetas guardadas (${headingCount})`}</CardTitle>
        {isFiltered && (
          <Button type="button" size="sm" variant="outline" onClick={clearFilters}>
            Limpiar filtros
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="filter-bar">
          <Input
            type="search"
            aria-label="Buscar receta"
            placeholder="Buscar receta por nombre…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <Select
            aria-label="Filtrar recetas por aviso"
            className="w-auto min-w-[180px]"
            value={qualityFilter}
            onChange={(event) => setQualityFilter(event.target.value as QualityFilter)}
          >
            {QUALITY_FILTERS.map((quality) => (
              <option key={quality} value={quality}>
                {qualityOptionLabel(quality, qualityCounts[quality])}
              </option>
            ))}
          </Select>
        </div>
        <div className="filter-pills" role="group" aria-label="Filtrar recetas por comida">
          {MEAL_FILTERS.map((meal) => (
            <Button
              type="button"
              size="sm"
              key={meal}
              aria-pressed={mealFilter === meal}
              variant={mealFilter === meal ? "default" : "outline"}
              onClick={() => setMealFilter(meal)}
            >
              {meal}
            </Button>
          ))}
        </div>
        <div className="list">
          {visible.length === 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="help">No hay recetas que coincidan con la búsqueda.</p>
              {isFiltered && (
                <Button type="button" size="sm" variant="outline" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              )}
            </div>
          ) : (
            visible.map((recipe) => (
              <RecipeRow
                key={recipe.id}
                recipe={recipe}
                inActivePlan={Boolean(activePlanRecipeIds?.has(recipe.id))}
                update={update}
                onConfirmSodium={onConfirmSodium}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
