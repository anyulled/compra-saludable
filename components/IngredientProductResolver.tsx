import { useState } from "react";
import { formatEur, formatNum, pluralEs } from "../lib/format.mjs";
import type { IngredientProductOption, Product, Recipe } from "../lib/types";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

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
  recipeNames: string[];
};

type ExcludedEntry = {
  recipe: Recipe;
  ingredient: Recipe["ingredients"][number];
  index: number;
};

function optionIsDisabled(option: IngredientProductOption, ingredientUnit: string) {
  return !option.unit || !option.size || option.price === null || option.unit !== ingredientUnit;
}

function compatibleOptions(ingredient: Recipe["ingredients"][number]) {
  const unit = ingredient.unit || "g";
  return (ingredient.productOptions || []).filter((option) => !optionIsDisabled(option, unit));
}

function splitOptionsByCompatibility(ingredient: Recipe["ingredients"][number]) {
  const unit = ingredient.unit || "g";
  const all = ingredient.productOptions || [];
  const compatible = all.filter((option) => !optionIsDisabled(option, unit));
  const incompatible = all.filter((option) => optionIsDisabled(option, unit));
  return {
    primary: compatible.slice(0, 4),
    extra: [...compatible.slice(4), ...incompatible],
  };
}

function toProduct(option: IngredientProductOption): Product {
  return { id: option.id, name: option.name, unit: option.unit || "", size: option.size || 0, price: option.price || 0, stock: 0, source: option.source };
}

function formatMeasure(value: number) {
  return formatNum(value, Number.isInteger(value) ? 0 : 1);
}

function formatUnitPrice(option: IngredientProductOption) {
  if (option.price === null || !option.size || option.size <= 0) return "";
  if (option.unit === "g") return `${formatEur(option.price / (option.size / 1000))} / kg`;
  if (option.unit === "ml") return `${formatEur(option.price / (option.size / 1000))} / l`;
  return "";
}

function affectedRecipesLabel(recipeNames: string[]) {
  if (recipeNames.length === 0) return "";
  const shown = recipeNames.slice(0, 3).join(", ");
  const remaining = recipeNames.length - 3;
  return remaining > 0 ? `Para: ${shown} y ${remaining} más` : `Para: ${shown}`;
}

function formatOptionDescription(option: IngredientProductOption, unit: string, count: number) {
  const priceLabel = option.price === null ? "precio sin confirmar" : formatEur(option.price);
  const unitPriceLabel = formatUnitPrice(option);
  const sizeLabel = option.size === null || option.size === undefined ? "formato por revisar" : formatMeasure(option.size);
  const incompatible = option.unit !== unit;
  return {
    summary: `${option.name} · ${sizeLabel} ${option.unit || ""} · ${priceLabel}`,
    unitPriceLabel,
    batchLabel: count > 1 ? ` · Asociar a ${pluralEs(count, "receta", "recetas")}` : "",
    warning: option.warning ? ` — ${option.warning}` : "",
    incompatibleNote: incompatible ? ` — unidad incompatible (${option.unit || "sin formato"}); no se puede asociar automáticamente` : "",
  };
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
  const description = formatOptionDescription(option, unit, count);
  return (
    <Button
      type="button"
      variant="secondary"
      className="h-auto whitespace-normal py-2 text-left justify-start"
      disabled={optionIsDisabled(option, unit)}
      onClick={() => onChoose(recipe, ingredientIndex, toProduct(option))}
    >
      <span>
        {description.summary}
        {description.unitPriceLabel && <small>{` (${description.unitPriceLabel})`}</small>}
        {description.batchLabel && <small>{description.batchLabel}</small>}
        {description.warning && <small>{description.warning}</small>}
        {description.incompatibleNote && <small>{description.incompatibleNote}</small>}
      </span>
    </Button>
  );
}

function renderOption(
  option: IngredientProductOption,
  recipe: Recipe,
  ingredient: Recipe["ingredients"][number],
  ingredientIndex: number,
  count: number,
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void,
) {
  return (
    <OptionButton
      key={option.id}
      option={option}
      recipe={recipe}
      ingredient={ingredient}
      ingredientIndex={ingredientIndex}
      count={count}
      onChoose={onChoose}
    />
  );
}

function InlineSearchForm({ initialQuery, ingredientLabel, onSearch }: {
  initialQuery: string;
  ingredientLabel: string;
  onSearch: (query: string) => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearch(query.trim() || initialQuery);
  };
  return (
    <form className="inline-resolver-search" onSubmit={handleSubmit}>
      <Input
        type="search"
        aria-label={`Buscar producto para ${ingredientLabel}`}
        placeholder="Editar búsqueda en Mercadona…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <Button type="submit" size="sm" variant="secondary">
        Buscar
      </Button>
    </form>
  );
}

function ResolverOptions({ primary, extra, hasOptions, recipe, ingredient, ingredientIndex, count, onChoose }: {
  primary: IngredientProductOption[];
  extra: IngredientProductOption[];
  hasOptions: boolean;
  recipe: Recipe;
  ingredient: Recipe["ingredients"][number];
  ingredientIndex: number;
  count: number;
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
}) {
  if (!hasOptions) {
    return <p className="help">No se encontraron coincidencias. Cambiad el nombre o intentad buscar de nuevo.</p>;
  }
  return (
    <>
      {primary.length > 0 && (
        <div className="form-grid">
          {primary.map((option) => renderOption(option, recipe, ingredient, ingredientIndex, count, onChoose))}
        </div>
      )}
      {extra.length > 0 && (
        <details className="recipe-details mt-2">
          <summary>{`Ver más opciones (${extra.length})`}</summary>
          <div className="form-grid mt-2">
            {extra.map((option) => renderOption(option, recipe, ingredient, ingredientIndex, count, onChoose))}
          </div>
        </details>
      )}
    </>
  );
}

function ResolverRow({ recipe, ingredientIndex, count = 1, recipeNames, onChoose, onRetry, onSearchQuery }: {
  recipe: Recipe;
  ingredientIndex: number;
  count?: number;
  recipeNames: string[];
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onRetry: (recipe: Recipe, ingredientIndex: number) => void;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, query: string) => void;
}) {
  const ingredient = recipe.ingredients[ingredientIndex];
  const options = ingredient.productOptions || [];
  const { primary, extra } = splitOptionsByCompatibility(ingredient);
  const usageLabel = count > 1 ? ` · usado en ${pluralEs(count, "receta", "recetas")}` : "";
  const label = ingredient.name || "ingrediente";
  const handleSearch = (customQuery: string) => {
    if (onSearchQuery) {
      onSearchQuery(recipe, ingredientIndex, customQuery);
      return;
    }
    onRetry(recipe, ingredientIndex);
  };
  return (
    <div className="list-row">
      <div className="w-full">
        <div className="flex flex-wrap items-center gap-2">
          <strong>{ingredient.name || "Ingrediente sin nombre"}</strong>
          <Badge variant="outline">{`${formatMeasure(ingredient.amount)} ${ingredient.unit || "g"}`}</Badge>
          <Badge variant="secondary">{pluralEs(options.length, "coincidencia", "coincidencias")}</Badge>
        </div>
        <p className="help">
          {affectedRecipesLabel(recipeNames)}{usageLabel}
        </p>
        <InlineSearchForm initialQuery={label} ingredientLabel={label} onSearch={handleSearch} />
        <ResolverOptions
          primary={primary}
          extra={extra}
          hasOptions={options.length > 0}
          recipe={recipe}
          ingredient={ingredient}
          ingredientIndex={ingredientIndex}
          count={count}
          onChoose={onChoose}
        />
        <div className="toolbar-actions mt-2">
          {!options.length && (
            <Button type="button" size="sm" variant="secondary" onClick={() => onRetry(recipe, ingredientIndex)}>
              Volver a buscar
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChoose(recipe, ingredientIndex, { id: "", name: "", unit: "", size: 0, price: 0, stock: 0, source: "" })}
          >
            {count > 1 ? `Dejar sin asociar (${pluralEs(count, "receta", "recetas")})` : "Dejar sin asociar"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function collectUnresolved(recipes: Recipe[]): UnresolvedEntry[] {
  const unresolvedMap = new Map<string, UnresolvedEntry>();
  for (const recipe of recipes) {
    (recipe.ingredients || []).forEach((ingredient, index) => {
      if (!ingredient.productId && !ingredient.ignoredForMercadona && ingredient.name?.trim()) {
        const key = `${ingredient.name.trim().toLocaleLowerCase("es")}|${ingredient.unit || "g"}`;
        const existing = unresolvedMap.get(key);
        if (existing) {
          existing.count += 1;
          if (!existing.recipeNames.includes(recipe.name)) existing.recipeNames.push(recipe.name);
        } else {
          unresolvedMap.set(key, { recipe, ingredient, index, count: 1, recipeNames: [recipe.name] });
        }
      }
    });
  }
  return Array.from(unresolvedMap.values());
}

function collectExcluded(recipes: Recipe[]): ExcludedEntry[] {
  const items: ExcludedEntry[] = [];
  for (const recipe of recipes) {
    (recipe.ingredients || []).forEach((ingredient, index) => {
      if (ingredient.ignoredForMercadona === true) {
        items.push({ recipe, ingredient, index });
      }
    });
  }
  return items;
}

function countExcludedByKey(excluded: ExcludedEntry[]) {
  const counts = new Map<string, number>();
  for (const entry of excluded) {
    const key = `${String(entry.ingredient.name || "").trim().toLocaleLowerCase("es")}|${entry.ingredient.unit || "g"}`;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

function ExcludedIngredientsSection({ excluded, onRestoreUnlinked, onRestoreIngredient, onRestoreMatching }: {
  excluded: ExcludedEntry[];
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
}) {
  if (excluded.length === 0) return null;
  const counts = countExcludedByKey(excluded);
  return (
    <details className="recipe-details">
      <summary>{pluralEs(excluded.length, "ingrediente excluido", "ingredientes excluidos")}</summary>
      <div className="flex flex-col gap-2 mt-2">
        {excluded.map((entry) => {
          const name = entry.ingredient.name || "Ingrediente sin nombre";
          const unit = entry.ingredient.unit || "g";
          const key = `${String(entry.ingredient.name || "").trim().toLocaleLowerCase("es")}|${unit}`;
          const sharedCount = counts.get(key) || 1;
          return (
            <div key={`${entry.recipe.id}-${entry.index}`} className="list-row">
              <span>
                <strong>{name}</strong>
                {` · ${entry.recipe.name}`}
              </span>
              <div className="row-actions">
                {onRestoreIngredient && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Reactivar ${name} en ${entry.recipe.name}`}
                    onClick={() => onRestoreIngredient(entry.recipe, entry.index)}
                  >
                    Reactivar solo aquí
                  </Button>
                )}
                {sharedCount > 1 && onRestoreMatching && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onRestoreMatching(entry.ingredient.name || "", unit)}
                  >
                    {`Reactivar en todas (${sharedCount})`}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
        {excluded.length > 1 && onRestoreUnlinked && (
          <div>
            <Button type="button" size="sm" variant="secondary" onClick={onRestoreUnlinked}>
              Reactivar todos
            </Button>
          </div>
        )}
      </div>
    </details>
  );
}

export default function IngredientProductResolver({
  recipes,
  onChoose,
  onChooseBatch,
  onRetry,
  onSearchQuery,
  onRestoreUnlinked,
  onRestoreIngredient,
  onRestoreMatching,
}: {
  recipes: Recipe[];
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void;
  onRetry: (recipe: Recipe, ingredientIndex: number) => void;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, query: string) => void;
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
}) {
  const unresolved = collectUnresolved(recipes);
  const excluded = collectExcluded(recipes);
  if (!unresolved.length && excluded.length === 0) return null;
  if (!unresolved.length) {
    return (
      <Card className="mb-4">
        <CardContent className="pt-5">
          <ExcludedIngredientsSection
            excluded={excluded}
            onRestoreUnlinked={onRestoreUnlinked}
            onRestoreIngredient={onRestoreIngredient}
          />
        </CardContent>
      </Card>
    );
  }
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
    <Card className="mb-4">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg font-normal">
          {`Elegir productos de Mercadona (${pluralEs(unresolved.length, "pendiente", "pendientes")})`}
        </CardTitle>
        {singleMatches.length > 0 && (
          <Button type="button" variant="secondary" onClick={autoAssignExact}>
            {`Auto-asociar exactas (${singleMatches.length})`}
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ExcludedIngredientsSection
          excluded={excluded}
          onRestoreUnlinked={onRestoreUnlinked}
          onRestoreIngredient={onRestoreIngredient}
          onRestoreMatching={onRestoreMatching}
        />
        <p className="help">
          Revisad que el producto, el formato y la unidad coincidan con la receta antes de asociarlo. La asociación no estima la nutrición.
        </p>
        <div className="list">
          {unresolved.map(({ recipe, index, count, recipeNames }) => (
            <ResolverRow
              key={`${recipe.id}-${index}`}
              recipe={recipe}
              ingredientIndex={index}
              count={count}
              recipeNames={recipeNames}
              onChoose={onChoose}
              onRetry={onRetry}
              onSearchQuery={onSearchQuery}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
