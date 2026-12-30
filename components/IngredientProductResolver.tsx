import { formatEur, formatNum } from "../lib/format.mjs";
import type { IngredientProductOption, Product, Recipe } from "../lib/types";

export type BatchProductAssignment = {
  recipe: Recipe;
  ingredientIndex: number;
  chosen: Product;
};

type UnresolvedEntry = {
  recipe: Recipe;
  ingredient: Recipe["ingredients"][number];
  index: number;
  count: number;
};

function optionIsDisabled(option: IngredientProductOption, ingredientUnit: string) {
  return !option.unit || !option.size || option.price === null || option.unit !== ingredientUnit;
}

function compatibleOptions(ingredient: Recipe["ingredients"][number]) {
  const unit = ingredient.unit || "g";
  return (ingredient.productOptions || []).filter((option) => !optionIsDisabled(option, unit));
}

function toProduct(option: IngredientProductOption): Product {
  return { id: option.id, name: option.name, unit: option.unit || "", size: option.size || 0, price: option.price || 0, stock: 0, source: option.source };
}

function formatMeasure(value: number) {
  return formatNum(value, Number.isInteger(value) ? 0 : 1);
}

function OptionButton({ option, ingredient, recipe, ingredientIndex, count = 1, onChoose }: {
  option: IngredientProductOption;
  ingredient: Recipe["ingredients"][number];
  recipe: Recipe;
  ingredientIndex: number;
  count?: number;
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
}) {
  const unit = ingredient.unit || "g";
  const priceLabel = option.price === null ? "precio sin confirmar" : formatEur(option.price);
  const sizeLabel = option.size === null || option.size === undefined ? "formato por revisar" : formatMeasure(option.size);
  return (
    <button type="button" className="secondary" disabled={optionIsDisabled(option, unit)} onClick={onChoose.bind(null, recipe, ingredientIndex, toProduct(option))}>
      {option.name} · {sizeLabel} {option.unit || ""} · {priceLabel}
      {count > 1 && <small>{` · Asociar a ${count} recetas`}</small>}
      {option.warning && <small> — {option.warning}</small>}
      {option.unit !== unit && <small> — unidad incompatible ({option.unit || "sin formato"}); no se puede asociar automáticamente</small>}
    </button>
  );
}

function renderOption(option: IngredientProductOption, recipe: Recipe, ingredient: Recipe["ingredients"][number], ingredientIndex: number, count: number, onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void) {
  return <OptionButton key={option.id} option={option} recipe={recipe} ingredient={ingredient} ingredientIndex={ingredientIndex} count={count} onChoose={onChoose} />;
}

function ResolverRow({ recipe, ingredientIndex, count = 1, onChoose, onRetry }: {
  recipe: Recipe;
  ingredientIndex: number;
  count?: number;
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onRetry: (recipe: Recipe, ingredientIndex: number) => void;
}) {
  const ingredient = recipe.ingredients[ingredientIndex];
  const options = ingredient.productOptions || [];
  const usageLabel = count > 1 ? ` · usado en ${count} recetas` : "";
  return (
    <div className="list-row">
      <div>
        <strong>{ingredient.name || "Ingrediente sin nombre"}</strong>
        <p>{formatMeasure(ingredient.amount)} {ingredient.unit || "g"}{usageLabel} · {options.length} coincidencias</p>
        {options.length ? (
          <div className="form-grid">{options.map((option) => renderOption(option, recipe, ingredient, ingredientIndex, count, onChoose))}</div>
        ) : (
          <p className="help">No se encontraron coincidencias. Cambia el nombre o intenta buscar de nuevo.</p>
        )}
        <div className="toolbar-actions">
          {!options.length && <button type="button" className="secondary" onClick={() => onRetry(recipe, ingredientIndex)}>Volver a buscar</button>}
          <button type="button" className="text-button" onClick={() => onChoose(recipe, ingredientIndex, { id: "", name: "", unit: "", size: 0, price: 0, stock: 0, source: "" })}>Dejar sin asociar</button>
        </div>
      </div>
    </div>
  );
}

function collectUnresolved(recipes: Recipe[]): UnresolvedEntry[] {
  const unresolvedMap = new Map<string, UnresolvedEntry>();
  for (const recipe of recipes) {
    (recipe.ingredients || []).forEach((ingredient, index) => {
      if (!ingredient.productId && ingredient.name?.trim()) {
        const key = `${ingredient.name.trim().toLocaleLowerCase("es")}|${ingredient.unit || "g"}`;
        const existing = unresolvedMap.get(key);
        if (existing) existing.count += 1;
        else unresolvedMap.set(key, { recipe, ingredient, index, count: 1 });
      }
    });
  }
  return Array.from(unresolvedMap.values());
}

export default function IngredientProductResolver({ recipes, onChoose, onChooseBatch, onRetry }: {
  recipes: Recipe[];
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void;
  onRetry: (recipe: Recipe, ingredientIndex: number) => void;
}) {
  const unresolved = collectUnresolved(recipes);
  if (!unresolved.length) return null;
  const singleMatches = unresolved
    .map((entry) => ({ entry, compatible: compatibleOptions(entry.ingredient) }))
    .filter((item) => item.compatible.length === 1);
  const autoAssignExact = () => {
    const assignments: BatchProductAssignment[] = singleMatches.map(({ entry, compatible }) => ({
      recipe: entry.recipe,
      ingredientIndex: entry.index,
      chosen: toProduct(compatible[0]),
    }));
    if (onChooseBatch) {
      onChooseBatch(assignments);
      return;
    }
    for (const assignment of assignments) {
      onChoose(assignment.recipe, assignment.ingredientIndex, assignment.chosen);
    }
  };
  return (
    <section className="card">
      <div className="card-head">
        <h2>{`Elegir productos de Mercadona (${unresolved.length} pendientes)`}</h2>
        {singleMatches.length > 0 && (
          <button type="button" className="secondary" onClick={autoAssignExact}>
            {`Auto-asociar exactas (${singleMatches.length})`}
          </button>
        )}
      </div>
      <p className="help">Revisa que el producto, el formato y la unidad coincidan con la receta antes de asociarlo. La asociación no estima la nutrición.</p>
      <div className="list">
        {unresolved.map(({ recipe, index, count }) => (
          <ResolverRow key={`${recipe.id}-${index}`} recipe={recipe} ingredientIndex={index} count={count} onChoose={onChoose} onRetry={onRetry} />
        ))}
      </div>
    </section>
  );
}
