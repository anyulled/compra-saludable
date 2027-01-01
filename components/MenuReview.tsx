"use client";
import { useState } from "react";
import { pluralEs } from "../lib/format.mjs";
import { nutrients } from "../lib/nutrients.mjs";
import type { Meal, PlanItem, PlanLock, Recipe, State } from "../lib/types";
import type { ExcludedRecipeOption } from "./RecipeCombobox";
import RecipeCombobox from "./RecipeCombobox";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";

type WeekFilter = "week1" | "week2" | "all";
type NutrientGoalKey = keyof NonNullable<State["profiles"][number]["nutritionGoals"]>;

const DELETED_RECIPE_LABEL = "Receta eliminada — elegid reemplazo o recalculad";

function visibleDayIndexes(filter: WeekFilter) {
  if (filter === "week1") return [0, 1, 2, 3, 4, 5, 6];
  if (filter === "week2") return [7, 8, 9, 10, 11, 12, 13];
  return Array.from({ length: 14 }, (_, index) => index);
}

function hasValidNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isNutrientRequired(data: State, goalKey: string) {
  return data.profiles.some(
    (profile) => profile.nutritionGoals?.[goalKey as NutrientGoalKey] != null,
  );
}

function missingRequiredNutrients(data: State, recipe: Recipe): string[] {
  const missing: string[] = [];
  if (!hasValidNumber(recipe.sodiumMg)) missing.push("sodio");
  for (const nutrient of nutrients) {
    if (isNutrientRequired(data, nutrient.goal) && !hasValidNumber(recipe[nutrient.key as keyof Recipe])) {
      missing.push(nutrient.label.toLocaleLowerCase("es"));
    }
  }
  return missing;
}

export function hasRequiredNutrients(data: State, recipe: Recipe) {
  return missingRequiredNutrients(data, recipe).length === 0;
}

function isApprovedForMeal(recipe: Recipe, meal: Meal) {
  return recipe.approved && recipe.meal === meal;
}

function validCandidates(data: State, meal: Meal) {
  return data.recipes.filter((recipe) => isApprovedForMeal(recipe, meal) && hasRequiredNutrients(data, recipe));
}

function excludedCandidates(data: State, meal: Meal): ExcludedRecipeOption[] {
  return data.recipes
    .filter((recipe) => isApprovedForMeal(recipe, meal) && !hasRequiredNutrients(data, recipe))
    .map((recipe) => ({ recipe, missingLabels: missingRequiredNutrients(data, recipe) }));
}

function lockCheckboxLabel(lock: PlanLock | undefined, recipeId: string) {
  if (lock && lock.recipeId !== recipeId) return "Cambio pendiente · desmarcar revierte";
  return "Fijar receta";
}

function selectedRecipeName(data: State, activeId: string) {
  return data.recipes.find((recipe) => recipe.id === activeId)?.name || DELETED_RECIPE_LABEL;
}

type MealRowProps = {
  data: State;
  day: number;
  item: PlanItem;
  busy: boolean;
  updateLock: (day: number, meal: Meal, recipeId: string | null) => void;
};

function MealRow({ data, day, item, busy, updateLock }: MealRowProps) {
  const lock = (data.planLocks || []).find((entry) => entry.day === day && entry.meal === item.meal);
  const candidates = validCandidates(data, item.meal);
  const excluded = excludedCandidates(data, item.meal);
  const activeId = lock?.recipeId || item.recipeId;
  const pendingChange = Boolean(lock && lock.recipeId !== item.recipeId);
  const recipeTitle = selectedRecipeName(data, activeId);
  const hasCurrentRecipe = data.recipes.some((recipe) => recipe.id === activeId);
  const lockDisabled = busy || (!hasCurrentRecipe && !lock);
  const titleId = `meal-title-${day}-${item.meal}`;

  return (
    <div className="meal">
      <div className="flex items-center justify-between gap-2">
        <span>{item.meal}</span>
        {pendingChange && <Badge variant="warning">Pendiente</Badge>}
      </div>
      <h3 id={titleId} className="meal-recipe-title">{recipeTitle}</h3>
      <div className="meal-choice">
        <RecipeCombobox
          value={activeId}
          recipes={candidates}
          excludedRecipes={excluded}
          fallbackLabel={hasCurrentRecipe ? undefined : "Elegir reemplazo"}
          ariaLabel={`Receta para día ${day + 1}, ${item.meal}`}
          ariaDescribedBy={titleId}
          disabled={busy}
          onSelect={(recipeId) => updateLock(day, item.meal, recipeId)}
        />
      </div>
      <label className="lock-choice cursor-pointer">
        <Checkbox
          disabled={lockDisabled}
          checked={Boolean(lock)}
          onCheckedChange={(checked) => updateLock(day, item.meal, checked === true ? item.recipeId : null)}
        />
        <span>{lockCheckboxLabel(lock, item.recipeId)}</span>
      </label>
      {pendingChange && <p>Selección pendiente de recalcular.</p>}
    </div>
  );
}

function DiscardConfirmButton({ onDiscardPending }: { onDiscardPending: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        Descartar cambios
      </Button>
    );
  }
  return (
    <span className="confirm-inline">
      <span>¿Seguros?</span>
      <Button
        variant="destructiveOutline"
        size="sm"
        onClick={() => {
          setConfirming(false);
          onDiscardPending();
        }}
      >
        Sí, descartar
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Cancelar
      </Button>
    </span>
  );
}

function pendingLocks(plan: State["plan"], locks: State["planLocks"]) {
  return (locks || []).filter((lock) => {
    const item = plan.find((entry) => entry.day === lock.day && entry.meal === lock.meal);
    return !item || item.recipeId !== lock.recipeId;
  });
}

function formatDayList(days: number[]) {
  if (days.length === 1) return `día ${days[0]}`;
  return `días ${days.slice(0, -1).join(", ")} y ${days[days.length - 1]}`;
}

function pendingChangeSummary(plan: State["plan"], locks: State["planLocks"]) {
  const pending = pendingLocks(plan, locks);
  if (pending.length === 0) return "";
  const days = [...new Set(pending.map((lock) => lock.day + 1))].sort((a, b) => a - b);
  return `${pluralEs(pending.length, "cambio pendiente", "cambios pendientes")}: ${formatDayList(days)}. `;
}

export function ReviewPendingWarning({
  plan,
  planLocks,
  stale,
  dirty,
  busy,
  canGenerate = true,
  onGenerate,
  onDiscardPending,
}: {
  plan: State["plan"];
  planLocks: State["planLocks"];
  stale: boolean;
  dirty: boolean;
  busy: boolean;
  canGenerate?: boolean;
  onGenerate?: () => void;
  onDiscardPending?: () => void;
}) {
  if (!dirty && !stale) return null;
  const changesText = dirty ? pendingChangeSummary(plan, planLocks) || "Hay selecciones pendientes. " : "";
  return (
    <Alert variant="warning" className="mb-3 flex-wrap items-center justify-between gap-3">
      <AlertDescription>
        {stale ? "Los datos usados para este menú han cambiado. " : ""}
        {changesText}
        Recalculad el menú antes de confirmar; los resúmenes muestran el plan anterior.
      </AlertDescription>
      <div className="row-actions">
        {onGenerate && (
          <Button variant="secondary" size="sm" disabled={busy || !canGenerate} onClick={onGenerate}>
            Recalcular menú
          </Button>
        )}
        {dirty && onDiscardPending && <DiscardConfirmButton onDiscardPending={onDiscardPending} />}
      </div>
    </Alert>
  );
}

type Props = {
  data: State;
  busy: boolean;
  stale: boolean;
  dirty: boolean;
  canGenerate?: boolean;
  hidePendingWarning?: boolean;
  updateLock: (day: number, meal: Meal, recipeId: string | null) => void;
  onGenerate?: () => void;
  onDiscardPending?: () => void;
};

export default function MenuReview({
  data,
  busy,
  stale,
  dirty,
  canGenerate = true,
  hidePendingWarning = false,
  updateLock,
  onGenerate,
  onDiscardPending,
}: Props) {
  const [week, setWeek] = useState<WeekFilter>("week1");
  const days = visibleDayIndexes(week);
  const pending = pendingLocks(data.plan, data.planLocks);
  const week1Pending = pending.filter((lock) => lock.day < 7).length;
  const week2Pending = pending.filter((lock) => lock.day >= 7).length;
  return (
    <>
      {!hidePendingWarning && (
        <ReviewPendingWarning
          plan={data.plan}
          planLocks={data.planLocks}
          stale={stale}
          dirty={dirty}
          busy={busy}
          canGenerate={canGenerate}
          onGenerate={onGenerate}
          onDiscardPending={onDiscardPending}
        />
      )}
      <Tabs value={week} onValueChange={(next) => setWeek(next as WeekFilter)} className="mb-2">
        <TabsList className="week-tabs" aria-label="Filtrar días del menú">
          <TabsTrigger value="week1" aria-describedby={week1Pending > 0 ? "week1-pending-count" : undefined}>
            Semana 1 (días 1–7)
            {week1Pending > 0 && (
              <Badge variant="warning" aria-hidden="true" className="ml-1.5 px-1.5 py-0 text-[10px]">
                {week1Pending}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="week2" aria-describedby={week2Pending > 0 ? "week2-pending-count" : undefined}>
            Semana 2 (días 8–14)
            {week2Pending > 0 && (
              <Badge variant="warning" aria-hidden="true" className="ml-1.5 px-1.5 py-0 text-[10px]">
                {week2Pending}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="all">Los 14 días</TabsTrigger>
        </TabsList>
        {week1Pending > 0 && (
          <span id="week1-pending-count" className="sr-only">
            {pluralEs(week1Pending, "cambio pendiente", "cambios pendientes")}
          </span>
        )}
        {week2Pending > 0 && (
          <span id="week2-pending-count" className="sr-only">
            {pluralEs(week2Pending, "cambio pendiente", "cambios pendientes")}
          </span>
        )}
      </Tabs>
      <p className="help">Cambiar un plato lo fija para el próximo recálculo.</p>
      <div className="plan-grid">
        {days.map((day) => (
          <Card className="day" key={day}>
            <h2 className="m-0 font-sans text-[11px] font-bold tracking-[1.1px] text-accent-foreground uppercase">
              DÍA {String(day + 1).padStart(2, "0")}
            </h2>
            {data.plan
              .filter((item) => item.day === day)
              .map((item) => (
                <MealRow key={item.meal} data={data} day={day} item={item} busy={busy} updateLock={updateLock} />
              ))}
          </Card>
        ))}
      </div>
    </>
  );
}
