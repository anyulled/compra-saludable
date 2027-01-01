"use client";

import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { formatNum, normalizeForSearch } from "../lib/format.mjs";
import { cn } from "../lib/utils";
import type { Recipe } from "../lib/types";
import { Button } from "./ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "./ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

export type ExcludedRecipeOption = {
  recipe: Recipe;
  missingLabels?: string[];
};

type ExcludedRecipeInput = Recipe | ExcludedRecipeOption;

type RecipeComboboxProps = {
  value: string;
  recipes: Recipe[];
  excludedRecipes?: ExcludedRecipeInput[];
  fallbackLabel?: string;
  ariaLabel: string;
  ariaDescribedBy?: string;
  onSelect: (recipeId: string) => void;
  disabled?: boolean;
};

function normalizeExcluded(entries: ExcludedRecipeInput[]) {
  return entries.map((entry) => {
    if ("recipe" in entry) {
      const labels = entry.missingLabels && entry.missingLabels.length > 0 ? entry.missingLabels : ["sodio"];
      return { recipe: entry.recipe, missingLabels: labels };
    }
    return { recipe: entry, missingLabels: ["sodio"] };
  });
}

function isSodiumOnlyExclusion(entries: Array<{ recipe: Recipe; missingLabels: string[] }>) {
  return entries.every((entry) => entry.missingLabels.length === 1 && entry.missingLabels[0] === "sodio");
}

function commandSearchFilter(value: string, search: string) {
  return normalizeForSearch(value).includes(normalizeForSearch(search)) ? 1 : 0;
}

function commandSearchValue(recipe: Recipe) {
  return `${recipe.name} ${recipe.meal} ${recipe.id}`;
}

function triggerLabel(hasSelection: boolean, fallbackLabel?: string) {
  if (hasSelection) return "Cambiar receta";
  return fallbackLabel || "Elegir receta";
}

function AvailableRecipeItem({
  recipe,
  selected,
  onPick,
}: {
  recipe: Recipe;
  selected: boolean;
  onPick: (recipeId: string) => void;
}) {
  return (
    <CommandItem
      value={commandSearchValue(recipe)}
      onSelect={() => onPick(recipe.id)}
      className="gap-2"
    >
      <Check
        className={cn("size-3.5 shrink-0 text-primary", selected ? "opacity-100" : "opacity-0")}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate">{recipe.name}</span>
      <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
        {formatNum(recipe.calories, 0)} kcal
      </span>
    </CommandItem>
  );
}

function ExcludedRecipeGroup({ recipes }: { recipes: ExcludedRecipeInput[] }) {
  if (recipes.length === 0) return null;
  const normalized = normalizeExcluded(recipes);
  const sodiumOnly = isSodiumOnlyExclusion(normalized);
  const heading = sodiumOnly ? "Sin sodio (excluidas)" : "Datos incompletos (excluidas)";
  const helper = sodiumOnly
    ? "Confirmad el sodio en Recetas para poder elegirlas."
    : "Completad los nutrientes pendientes en Recetas para poder elegirlas.";
  return (
    <CommandGroup heading={heading}>
      <p className="px-2 py-1 text-[11px] text-muted-foreground">{helper}</p>
      {normalized.map(({ recipe, missingLabels }) => {
        const missingText = missingLabels.join(", ");
        return (
          <CommandItem
            key={recipe.id}
            value={commandSearchValue(recipe)}
            disabled
            title={`Falta ${missingText} en Recetas`}
            className="gap-2"
          >
            <span className="min-w-0 flex-1 truncate">{recipe.name}</span>
            <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
              {sodiumOnly ? `${formatNum(recipe.calories, 0)} kcal` : `Falta: ${missingText}`}
            </span>
          </CommandItem>
        );
      })}
    </CommandGroup>
  );
}

export default function RecipeCombobox({
  value,
  recipes,
  excludedRecipes = [],
  fallbackLabel,
  ariaLabel,
  ariaDescribedBy,
  onSelect,
  disabled = false,
}: RecipeComboboxProps) {
  const [open, setOpen] = useState(false);
  const selectedRecipe = recipes.find((recipe) => recipe.id === value);

  const handlePick = (recipeId: string) => {
    onSelect(recipeId);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          role="combobox"
          aria-expanded={open}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          disabled={disabled}
          className="w-full justify-between font-normal text-xs"
        >
          <span className="truncate">{triggerLabel(Boolean(selectedRecipe), fallbackLabel)}</span>
          <ChevronsUpDown className="size-3.5 shrink-0 opacity-60" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(340px,calc(100vw-24px))]">
        <Command filter={commandSearchFilter}>
          <CommandInput placeholder="Buscar receta…" />
          <CommandList>
            <CommandEmpty>No se encontraron recetas.</CommandEmpty>
            <CommandGroup heading="Disponibles">
              {recipes.map((recipe) => (
                <AvailableRecipeItem
                  key={recipe.id}
                  recipe={recipe}
                  selected={recipe.id === value}
                  onPick={handlePick}
                />
              ))}
            </CommandGroup>
            <ExcludedRecipeGroup recipes={excludedRecipes} />
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
