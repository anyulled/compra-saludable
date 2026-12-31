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

type RecipeComboboxProps = {
  value: string;
  recipes: Recipe[];
  excludedRecipes?: Recipe[];
  fallbackLabel?: string;
  ariaLabel: string;
  onSelect: (recipeId: string) => void;
  disabled?: boolean;
};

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

function ExcludedRecipeGroup({ recipes }: { recipes: Recipe[] }) {
  if (recipes.length === 0) return null;
  return (
    <CommandGroup heading="Sin sodio (excluidas)">
      <p className="px-2 py-1 text-[11px] text-muted-foreground">
        Confirmad el sodio en Recetas para poder elegirlas.
      </p>
      {recipes.map((recipe) => (
        <CommandItem
          key={recipe.id}
          value={commandSearchValue(recipe)}
          disabled
          title="Sin sodio confirmado en Recetas"
          className="gap-2"
        >
          <span className="min-w-0 flex-1 truncate">{recipe.name}</span>
          <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
            {formatNum(recipe.calories, 0)} kcal
          </span>
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

export default function RecipeCombobox({
  value,
  recipes,
  excludedRecipes = [],
  fallbackLabel,
  ariaLabel,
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
