import { useState } from "react";
import { formatEur, formatNum, normalizeForSearch, pluralEs } from "../lib/format.mjs";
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
  onSearch: (query: string) => void | Promise<void>;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [lastInitialQuery, setLastInitialQuery] = useState(initialQuery);
  const [searching, setSearching] = useState(false);
  if (initialQuery !== lastInitialQuery) {
    setLastInitialQuery(initialQuery);
    setQuery(initialQuery);
  }
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (searching) return;
    setSearching(true);
    try {
      await Promise.resolve(onSearch(query.trim() || initialQuery));
    } finally {
      setSearching(false);
    }
  };
  return (
    <form className="inline-resolver-search" onSubmit={(event) => void handleSubmit(event)}>
      <Input
        type="search"
        aria-label={`Buscar producto para ${ingredientLabel}`}
        placeholder="Editar búsqueda en Mercadona…"
        value={query}
        disabled={searching}
        onChange={(event) => setQuery(event.target.value)}
      />
      <Button type="submit" size="sm" variant="secondary" disabled={searching}>
        {searching ? "Buscando…" : "Buscar"}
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
      {primary.length > 0 ? (
        <div className="form-grid">
          {primary.map((option) => renderOption(option, recipe, ingredient, ingredientIndex, count, onChoose))}
        </div>
      ) : (
        <p className="help">
          {`Hay ${pluralEs(extra.length, "coincidencia", "coincidencias")}, pero ninguna coincide con la unidad de la receta.`}
        </p>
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
  onRetry: (recipe: Recipe, ingredientIndex: number) => void | Promise<void>;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, query: string) => void | Promise<void>;
}) {
  const ingredient = recipe.ingredients[ingredientIndex];
  const options = ingredient.productOptions || [];
  const { primary, extra } = splitOptionsByCompatibility(ingredient);
  const usageLabel = count > 1 ? ` · usado en ${pluralEs(count, "receta", "recetas")}` : "";
  const label = ingredient.name || "ingrediente";
  const handleSearch = (customQuery: string) => {
    if (onSearchQuery) {
      return onSearchQuery(recipe, ingredientIndex, customQuery);
    }
    return onRetry(recipe, ingredientIndex);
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

function shouldPromoteOptions(existing: UnresolvedEntry, candidate: Recipe["ingredients"][number]) {
  return (existing.ingredient.productOptions?.length ?? 0) === 0 && (candidate.productOptions?.length ?? 0) > 0;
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
          if (shouldPromoteOptions(existing, ingredient)) {
            existing.recipe = recipe;
            existing.ingredient = ingredient;
            existing.index = index;
          }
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

function resolverSummaryTitle(unresolvedCount: number, excludedCount: number, collapsible: boolean) {
  if (unresolvedCount > 0) {
    return collapsible
      ? `Productos de Mercadona · ${pluralEs(unresolvedCount, "pendiente de asociar", "pendientes de asociar")}`
      : `Elegir productos de Mercadona (${pluralEs(unresolvedCount, "pendiente", "pendientes")})`;
  }
  return collapsible
    ? `Productos de Mercadona · ${pluralEs(excludedCount, "ingrediente excluido", "ingredientes excluidos")}`
    : "Ingredientes excluidos";
}

function resolverToggleLabel(unresolvedCount: number, expanded: boolean) {
  if (expanded) return unresolvedCount > 0 ? "Ocultar pendientes" : "Ocultar excluidos";
  return unresolvedCount > 0 ? "Resolver pendientes" : "Ver excluidos";
}

function findCleanSingleMatches(unresolved: UnresolvedEntry[]) {
  return unresolved
    .map((entry) => ({ entry, compatible: compatibleOptions(entry.ingredient) }))
    .filter((item) => item.compatible.length === 1 && !item.compatible[0].warning);
}

function ResolverToggleButton({
  unresolvedCount,
  expanded,
  onToggle,
}: {
  unresolvedCount: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      type="button"
      variant={unresolvedCount > 0 ? "outline" : "secondary"}
      size="sm"
      aria-expanded={expanded}
      onClick={onToggle}
    >
      {resolverToggleLabel(unresolvedCount, expanded)}
    </Button>
  );
}

function ExcludedOnlyResolverCard({
  excluded,
  collapsible,
  expanded,
  onToggle,
  onRestoreUnlinked,
  onRestoreIngredient,
  onRestoreMatching,
}: {
  excluded: ExcludedEntry[];
  collapsible: boolean;
  expanded: boolean;
  onToggle: () => void;
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
}) {
  const showBody = !collapsible || expanded;
  return (
    <Card className="mb-4">
      {collapsible && (
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg font-normal">
            {resolverSummaryTitle(0, excluded.length, true)}
          </CardTitle>
          <ResolverToggleButton unresolvedCount={0} expanded={expanded} onToggle={onToggle} />
        </CardHeader>
      )}
      {showBody && (
        <CardContent className={collapsible ? undefined : "pt-5"}>
          <ExcludedIngredientsSection
            excluded={excluded}
            onRestoreUnlinked={onRestoreUnlinked}
            onRestoreIngredient={onRestoreIngredient}
            onRestoreMatching={onRestoreMatching}
          />
        </CardContent>
      )}
    </Card>
  );
}

function SingleMatchPreview({
  matches,
  onApply,
}: {
  matches: Array<{ entry: UnresolvedEntry; compatible: IngredientProductOption[] }>;
  onApply: () => void;
}) {
  if (matches.length === 0) return null;
  return (
    <div className="rounded-lg border border-border bg-secondary/50 p-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-xs font-semibold text-foreground">
          {`Coincidencias únicas listas para revisar (${matches.length})`}
        </strong>
        <Button type="button" size="sm" variant="secondary" onClick={onApply}>
          {`Auto-asociar exactas (${matches.length})`}
        </Button>
      </div>
      <ul className="flex flex-col gap-1 text-xs text-muted-foreground m-0 p-0 list-none">
        {matches.slice(0, 6).map(({ entry, compatible }) => {
          const option = compatible[0];
          const priceLabel = option.price === null ? "sin precio" : formatEur(option.price);
          return (
            <li key={`${entry.recipe.id}-${entry.index}`}>
              {`${entry.ingredient.name || "Ingrediente"} → ${option.name} (${option.size ?? "?"} ${option.unit || ""} · ${priceLabel})`}
            </li>
          );
        })}
        {matches.length > 6 && (
          <li>{`… y ${matches.length - 6} coincidencias más.`}</li>
        )}
      </ul>
    </div>
  );
}

const RESOLVER_PAGE_SIZE = 10;

function sortAndFilterUnresolved(entries: UnresolvedEntry[], query: string) {
  const normalized = normalizeForSearch(query);
  const filtered = normalized
    ? entries.filter((entry) => normalizeForSearch(`${entry.ingredient.name || ""} ${entry.recipeNames.join(" ")}`).includes(normalized))
    : entries;
  return [...filtered].sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return (a.ingredient.name || "").localeCompare(b.ingredient.name || "", "es");
  });
}

function ResolverFilterBar({ query, total, onChange }: {
  query: string;
  total: number;
  onChange: (next: string) => void;
}) {
  if (total <= 5 && !query) return null;
  return (
    <Input
      type="search"
      aria-label="Filtrar ingredientes pendientes"
      placeholder="Filtrar ingrediente o receta…"
      value={query}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function ResolverPaginationButton({ remaining, onShowMore }: { remaining: number; onShowMore: () => void }) {
  if (remaining <= 0) return null;
  return (
    <div className="mt-2">
      <Button type="button" size="sm" variant="outline" onClick={onShowMore}>
        {`Mostrar más (${pluralEs(remaining, "restante", "restantes")})`}
      </Button>
    </div>
  );
}

function ResolverBody({
  singleMatches,
  onApplyExact,
  excluded,
  onRestoreUnlinked,
  onRestoreIngredient,
  onRestoreMatching,
  filterQuery,
  totalUnresolved,
  onFilterChange,
  visibleUnresolved,
  remainingCount,
  onShowMore,
  onChoose,
  onRetry,
  onSearchQuery,
}: {
  singleMatches: Array<{ entry: UnresolvedEntry; compatible: IngredientProductOption[] }>;
  onApplyExact: () => void;
  excluded: ExcludedEntry[];
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
  filterQuery: string;
  totalUnresolved: number;
  onFilterChange: (next: string) => void;
  visibleUnresolved: UnresolvedEntry[];
  remainingCount: number;
  onShowMore: () => void;
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onRetry: (recipe: Recipe, ingredientIndex: number) => void | Promise<void>;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, query: string) => void | Promise<void>;
}) {
  return (
    <CardContent className="flex flex-col gap-3">
      <SingleMatchPreview matches={singleMatches} onApply={onApplyExact} />
      <ExcludedIngredientsSection
        excluded={excluded}
        onRestoreUnlinked={onRestoreUnlinked}
        onRestoreIngredient={onRestoreIngredient}
        onRestoreMatching={onRestoreMatching}
      />
      <p className="help">
        Revisad que el producto, el formato y la unidad coincidan con la receta antes de asociarlo. La asociación no estima la nutrición.
      </p>
      <ResolverFilterBar query={filterQuery} total={totalUnresolved} onChange={onFilterChange} />
      <div className="list">
        {visibleUnresolved.length === 0 ? (
          <p className="help">Ningún ingrediente pendiente coincide con el filtro.</p>
        ) : (
          visibleUnresolved.map(({ recipe, index, count, recipeNames }) => (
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
          ))
        )}
      </div>
      <ResolverPaginationButton remaining={remainingCount} onShowMore={onShowMore} />
    </CardContent>
  );
}

function applyAutoAssignments(
  singleMatches: Array<{ entry: UnresolvedEntry; compatible: IngredientProductOption[] }>,
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void,
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void,
) {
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
  collapsible = false,
}: {
  recipes: Recipe[];
  onChoose: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void;
  onRetry: (recipe: Recipe, ingredientIndex: number) => void | Promise<void>;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, query: string) => void | Promise<void>;
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
  collapsible?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(RESOLVER_PAGE_SIZE);
  const unresolved = collectUnresolved(recipes);
  const excluded = collectExcluded(recipes);
  if (!unresolved.length && excluded.length === 0) return null;
  if (!unresolved.length) {
    return (
      <ExcludedOnlyResolverCard
        excluded={excluded}
        collapsible={collapsible}
        expanded={expanded}
        onToggle={() => setExpanded((prev) => !prev)}
        onRestoreUnlinked={onRestoreUnlinked}
        onRestoreIngredient={onRestoreIngredient}
        onRestoreMatching={onRestoreMatching}
      />
    );
  }
  const singleMatches = findCleanSingleMatches(unresolved);
  const filteredUnresolved = sortAndFilterUnresolved(unresolved, filterQuery);
  const visibleUnresolved = filteredUnresolved.slice(0, visibleCount);
  const remainingCount = filteredUnresolved.length - visibleUnresolved.length;
  const showBody = !collapsible || expanded;
  return (
    <Card className="mb-4">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg font-normal">
          {resolverSummaryTitle(unresolved.length, excluded.length, collapsible)}
        </CardTitle>
        <div className="row-actions">
          {collapsible && !expanded && singleMatches.length > 0 && (
            <Badge variant="secondary">
              {pluralEs(singleMatches.length, "lista para revisar", "listas para revisar")}
            </Badge>
          )}
          {collapsible && (
            <ResolverToggleButton
              unresolvedCount={unresolved.length}
              expanded={expanded}
              onToggle={() => setExpanded((prev) => !prev)}
            />
          )}
        </div>
      </CardHeader>
      {showBody && (
        <ResolverBody
          singleMatches={singleMatches}
          onApplyExact={() => applyAutoAssignments(singleMatches, onChoose, onChooseBatch)}
          excluded={excluded}
          onRestoreUnlinked={onRestoreUnlinked}
          onRestoreIngredient={onRestoreIngredient}
          onRestoreMatching={onRestoreMatching}
          filterQuery={filterQuery}
          totalUnresolved={unresolved.length}
          onFilterChange={(next) => {
            setFilterQuery(next);
            setVisibleCount(RESOLVER_PAGE_SIZE);
          }}
          visibleUnresolved={visibleUnresolved}
          remainingCount={remainingCount}
          onShowMore={() => setVisibleCount((prev) => prev + RESOLVER_PAGE_SIZE)}
          onChoose={onChoose}
          onRetry={onRetry}
          onSearchQuery={onSearchQuery}
        />
      )}
    </Card>
  );
}
