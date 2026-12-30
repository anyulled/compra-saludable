"use client";
import { useState } from "react";
import NutritionExtras from "./NutritionExtras";
import type { Meal, Recipe } from "../lib/types";

const MEAL_FILTERS: Array<"Todas" | Meal> = ["Todas", "Desayuno", "Comida", "Cena", "Tentempié"];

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
          <input type="number" min="0" value={recipe.sodiumMg ?? ""} onChange={(event) => update(recipe.id, { sodiumMg: event.target.value === "" ? undefined : Number(event.target.value) })} />
        </label>
        <label className="field">
          <span>Vitamina D por ración (µg; vacío si se desconoce)</span>
          <input type="number" min="0" step="0.1" value={recipe.vitaminDMcg ?? ""} onChange={(event) => updateVitaminD(recipe.id, event.target.value, update)} />
        </label>
        <label className="field">
          <span>Fuente de vitamina D</span>
          <input value={recipe.vitaminDSource || ""} onChange={(event) => update(recipe.id, { vitaminDSource: event.target.value })} />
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
  return (
    <article className="list-row recipe-card">
      <div className="recipe-card-body">
        <div className="recipe-card-head">
          <div>
            <div className="recipe-title-row">
              <strong>{recipe.name}</strong>
              <span className="meal-pill">{recipe.meal}</span>
            </div>
            <p>
              {recipe.calories} kcal · P {recipe.protein} g · C {recipe.carbs} g · G {recipe.fat} g
              {recipe.sodiumMg !== undefined ? ` · Sodio ${recipe.sodiumMg} mg` : ""}
            </p>
          </div>
          <label className="rating">
            Preferencia{" "}
            <select value={recipe.rating} onChange={(event) => update(recipe.id, { rating: Number(event.target.value) || 0 })}>
              {[1, 2, 3, 4, 5].map((rating) => <option key={rating}>{rating}</option>)}
            </select>
          </label>
          {(onEdit || onDelete) && (
            <div className="row-actions">
              {onEdit && (
                <button type="button" className="secondary" onClick={() => onEdit(recipe)}>
                  Editar
                </button>
              )}
              {onDelete && !confirmingDelete && (
                <button type="button" className="secondary danger-button" onClick={() => setConfirmingDelete(true)}>
                  Eliminar
                </button>
              )}
              {onDelete && confirmingDelete && (
                <span className="confirm-inline">
                  <span>¿Eliminar?</span>
                  <button
                    type="button"
                    className="secondary danger-button"
                    onClick={() => {
                      setConfirmingDelete(false);
                      onDelete(recipe);
                    }}
                  >
                    Confirmar
                  </button>
                  <button type="button" className="secondary" onClick={() => setConfirmingDelete(false)}>
                    Cancelar
                  </button>
                </span>
              )}
            </div>
          )}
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
