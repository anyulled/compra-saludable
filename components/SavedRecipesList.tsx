"use client";
import { useState } from "react";
import NutritionExtras from "./NutritionExtras";
import type { Meal, Recipe } from "../lib/types";

const MEAL_FILTERS: Array<"Todas" | Meal> = ["Todas", "Desayuno", "Comida", "Cena", "Tentempié"];

const RATING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: "1 · Evitar" },
  { value: 2, label: "2 · Poco" },
  { value: 3, label: "3 · Normal" },
  { value: 4, label: "4 · Gusta" },
  { value: 5, label: "5 · Favorita" },
];

function countUnlinkedIngredients(recipe: Recipe) {
  return (recipe.ingredients || []).filter((ingredient) => !ingredient.productId && ingredient.name?.trim()).length;
}

function isSodiumEstimated(recipe: Recipe) {
  return Number.isFinite(recipe.sodiumMg) && /estimado/i.test(recipe.nutritionExtrasSource || "");
}

function RecipeCompletenessBadges({ recipe }: { recipe: Recipe }) {
  const missingSodium = !Number.isFinite(recipe.sodiumMg);
  const estimatedSodium = isSodiumEstimated(recipe);
  const unlinkedCount = countUnlinkedIngredients(recipe);
  return (
    <div className="badge-row">
      <span className="meal-pill">{recipe.meal}</span>
      {missingSodium && <span className="warn-pill">Falta sodio</span>}
      {estimatedSodium && (
        <span
          className="sodium-estimated-badge"
          title={recipe.nutritionExtrasSource || "Sodio estimado automáticamente"}
        >
          Sodio estimado
        </span>
      )}
      {unlinkedCount > 0 && <span className="warn-pill">{`${unlinkedCount} sin producto`}</span>}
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
        <button
          type="button"
          className="secondary"
          aria-label={`Editar ${recipe.name}`}
          onClick={() => onEdit(recipe)}
        >
          Editar
        </button>
      )}
      {onDelete && !confirmingDelete && (
        <button
          type="button"
          className="secondary danger-button"
          aria-label={`Eliminar ${recipe.name}`}
          onClick={() => setConfirmingDelete(true)}
        >
          Eliminar
        </button>
      )}
      {onDelete && confirmingDelete && (
        <span className="confirm-inline">
          <span>¿Eliminar?</span>
          <button
            type="button"
            className="secondary danger-button"
            aria-label={`Confirmar eliminación de ${recipe.name}`}
            onClick={() => {
              setConfirmingDelete(false);
              onDelete(recipe);
            }}
          >
            Confirmar
          </button>
          <button
            type="button"
            className="secondary"
            aria-label={`Cancelar eliminación de ${recipe.name}`}
            onClick={() => setConfirmingDelete(false)}
          >
            Cancelar
          </button>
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
  return (
    <details className="recipe-details">
      <summary>Nutrición avanzada</summary>
      <div className="recipe-details-body">
        <label className="field">
          <span>Sodio por ración (mg; vacío si se desconoce)</span>
          <input
            type="number"
            min="0"
            aria-label={`Sodio por ración (mg) para ${recipe.name}`}
            value={recipe.sodiumMg ?? ""}
            onChange={(event) => update(recipe.id, { sodiumMg: event.target.value === "" ? undefined : Number(event.target.value) })}
          />
        </label>
        <label className="field">
          <span>Vitamina D por ración (µg; vacío si se desconoce)</span>
          <input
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
          <input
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
  const estimatedSodium = isSodiumEstimated(recipe);
  return (
    <article className="list-row recipe-card">
      <div className="recipe-card-body">
        <div className="recipe-card-head">
          <div>
            <div className="recipe-title-row">
              <strong>{recipe.name}</strong>
              <RecipeCompletenessBadges recipe={recipe} />
            </div>
            <p>
              {recipe.calories} kcal · P {recipe.protein} g · C {recipe.carbs} g · G {recipe.fat} g
              {Number.isFinite(recipe.sodiumMg) ? ` · Sodio ${recipe.sodiumMg} mg${estimatedSodium ? " (estimado)" : ""}` : ""}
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

export default function SavedRecipesList({ recipes, update, onEdit, onDelete }: {
  recipes: Recipe[];
  update: (id: string, patch: Partial<Recipe>) => void;
  onEdit?: (recipe: Recipe) => void;
  onDelete?: (recipe: Recipe) => void;
}) {
  const [query, setQuery] = useState("");
  const [mealFilter, setMealFilter] = useState<"Todas" | Meal>("Todas");
  if (recipes.length === 0) return null;
  const search = query.trim().toLocaleLowerCase("es");
  const visible = recipes.filter(
    (recipe) =>
      (mealFilter === "Todas" || recipe.meal === mealFilter) &&
      (!search || recipe.name.toLocaleLowerCase("es").includes(search)),
  );
  return (
    <section className="card">
      <div className="card-head">
        <h2>Recetas guardadas ({visible.length})</h2>
      </div>
      <div className="filter-bar">
        <input
          type="search"
          aria-label="Buscar receta"
          placeholder="Buscar receta por nombre…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="filter-pills" role="group" aria-label="Filtrar recetas por comida">
          {MEAL_FILTERS.map((meal) => (
            <button
              type="button"
              key={meal}
              aria-pressed={mealFilter === meal}
              className={mealFilter === meal ? "filter-pill active" : "filter-pill"}
              onClick={() => setMealFilter(meal)}
            >
              {meal}
            </button>
          ))}
        </div>
      </div>
      <div className="list">
        {visible.length === 0 ? (
          <p className="help">No hay recetas que coincidan con la búsqueda.</p>
        ) : (
          visible.map((recipe) => <RecipeRow key={recipe.id} recipe={recipe} update={update} onEdit={onEdit} onDelete={onDelete} />)
        )}
      </div>
    </section>
  );
}
