"use client";
import { useState } from "react";
import { formatNum, isEstimatedSodium, normalizeForSearch, parseNonNegativeOptionalNumber } from "../lib/format.mjs";
import NutritionExtras from "./NutritionExtras";
import type { Meal, Recipe } from "../lib/types";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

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
  onConfirmSodium,
}: {
  recipe: Recipe;
  onConfirmSodium: () => void;
}) {
  const missingSodium = hasMissingSodium(recipe);
  const estimatedSodium = isEstimatedSodium(recipe);
  const unlinkedCount = countUnlinkedIngredients(recipe);
  return (
    <div className="badge-row">
      <Badge variant="outline">{recipe.meal}</Badge>
      {missingSodium && <Badge variant="warning">Falta sodio</Badge>}
      {estimatedSodium && (
        <>
          <Badge
            variant="warning"
            title={recipe.nutritionExtrasSource || "Sodio estimado automáticamente"}
          >
            Sodio estimado
          </Badge>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label={`Confirmar sodio de ${recipe.name}`}
            onClick={onConfirmSodium}
          >
            Confirmar sodio
          </Button>
        </>
      )}
      {unlinkedCount > 0 && <Badge variant="warning">{`${unlinkedCount} sin producto`}</Badge>}
    </div>
  );
}

function RecipeRowActions({
  recipe,
  confirmingDelete,
  setConfirmingDelete,
  onEdit,
  onDelete,
}: {
  recipe: Recipe;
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
          <span>¿Eliminar?</span>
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

function updateVitaminD(
  id: string,
  raw: string,
  update: (id: string, patch: Partial<Recipe>) => void,
) {
  if (raw === "") return update(id, { vitaminDMcg: undefined });
  const value = Number(raw);
  if (Number.isFinite(value) && value >= 0) update(id, { vitaminDMcg: value });
}

function RecipeAdvancedDetails({ recipe, update }: {
  recipe: Recipe;
  update: (id: string, patch: Partial<Recipe>) => void;
}) {
  const [sodiumError, setSodiumError] = useState("");
  const handleSodiumChange = (raw: string) => {
    const parsed = parseNonNegativeOptionalNumber(raw);
    if (!parsed.valid) {
      setSodiumError("El sodio debe ser 0 o mayor.");
      return;
    }
    setSodiumError("");
    update(recipe.id, {
      sodiumMg: parsed.value,
      nutritionExtrasSource: parsed.value === undefined ? undefined : "Confirmado manualmente",
    });
  };
  return (
    <details className="recipe-details">
      <summary>Nutrición avanzada</summary>
      <div className="recipe-details-body">
        <label className="field">
          <span>Sodio por ración (mg; vacío si se desconoce)</span>
          <Input
            type="number"
            min="0"
            step="any"
            aria-label={`Sodio por ración (mg) para ${recipe.name}`}
            aria-invalid={sodiumError ? true : undefined}
            value={recipe.sodiumMg ?? ""}
            onChange={(event) => handleSodiumChange(event.target.value)}
          />
          {sodiumError && <span className="field-error" role="alert">{sodiumError}</span>}
        </label>
        <label className="field">
          <span>Vitamina D por ración (µg; vacío si se desconoce)</span>
          <Input
            type="number"
            min="0"
            step="0.1"
            aria-label={`Vitamina D por ración (µg) para ${recipe.name}`}
            value={recipe.vitaminDMcg ?? ""}
            onChange={(event) => updateVitaminD(recipe.id, event.target.value, update)}
          />
        </label>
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

function RecipeRow({ recipe, update, onEdit, onDelete }: {
  recipe: Recipe;
  update: (id: string, patch: Partial<Recipe>) => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const estimatedSodium = isEstimatedSodium(recipe);
  const confirmSodium = () => update(recipe.id, { nutritionExtrasSource: "Confirmado manualmente" });
  return (
    <article className="list-row recipe-card">
      <div className="recipe-card-body">
        <div className="recipe-card-head">
          <div>
            <div className="recipe-title-row">
              <strong>{recipe.name}</strong>
              <RecipeCompletenessBadges recipe={recipe} onConfirmSodium={confirmSodium} />
            </div>
            <p>
              {formatMacro(recipe.calories)} kcal · P {formatMacro(recipe.protein)} g · C {formatMacro(recipe.carbs)} g · G {formatMacro(recipe.fat)} g
              {Number.isFinite(recipe.sodiumMg) ? ` · Sodio ${formatMacro(recipe.sodiumMg ?? 0)} mg${estimatedSodium ? " (estimado)" : ""}` : ""}
            </p>
          </div>
          <label className="rating">
            Preferencia{" "}
            <select
              aria-label={`Preferencia para ${recipe.name}`}
              value={recipe.rating}
              onChange={(event) => update(recipe.id, { rating: Number(event.target.value) || 0 })}
            >
              {recipe.rating === 0 && <option value="0">Sin valorar</option>}
              {RATING_OPTIONS.map((option) => (
                <option key={option.value} value={String(option.value)}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <RecipeRowActions
            recipe={recipe}
            confirmingDelete={confirmingDelete}
            setConfirmingDelete={setConfirmingDelete}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        </div>
        <RecipeAdvancedDetails recipe={recipe} update={update} />
      </div>
    </article>
  );
}

function SodiumSummaryChips({
  missingCount,
  estimatedCount,
  onSelect,
}: {
  missingCount: number;
  estimatedCount: number;
  onSelect: (filter: QualityFilter) => void;
}) {
  if (missingCount === 0 && estimatedCount === 0) return null;
  return (
    <div className="badge-row">
      {missingCount > 0 && (
        <Button type="button" size="sm" variant="outline" onClick={() => onSelect("Falta sodio")}>
          {`${missingCount} sin sodio`}
        </Button>
      )}
      {estimatedCount > 0 && (
        <Button type="button" size="sm" variant="outline" onClick={() => onSelect("Sodio estimado")}>
          {`${estimatedCount} con sodio estimado`}
        </Button>
      )}
    </div>
  );
}

export default function SavedRecipesList({ recipes, update, onEdit, onDelete }: {
  recipes: Recipe[];
  update: (id: string, patch: Partial<Recipe>) => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}) {
  const [query, setQuery] = useState("");
  const [mealFilter, setMealFilter] = useState<"Todas" | Meal>("Todas");
  const [qualityFilter, setQualityFilter] = useState<QualityFilter>("Todas");
  if (recipes.length === 0) return null;
  const search = normalizeForSearch(query).trim();
  const isFiltered = Boolean(search || mealFilter !== "Todas" || qualityFilter !== "Todas");
  const missingSodiumCount = recipes.filter(hasMissingSodium).length;
  const estimatedSodiumCount = recipes.filter(isEstimatedSodium).length;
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
          <select
            aria-label="Filtrar recetas por aviso"
            className="h-9 max-[650px]:min-h-11 rounded-lg border border-input bg-card px-3 text-sm text-foreground w-auto min-w-[180px]"
            value={qualityFilter}
            onChange={(event) => setQualityFilter(event.target.value as QualityFilter)}
          >
            {QUALITY_FILTERS.map((quality) => (
              <option key={quality} value={quality}>
                {quality === "Todas" ? "Todos los estados" : quality}
              </option>
            ))}
          </select>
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
        <SodiumSummaryChips
          missingCount={missingSodiumCount}
          estimatedCount={estimatedSodiumCount}
          onSelect={setQualityFilter}
        />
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
                update={update}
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
