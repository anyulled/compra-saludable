import { useMemo, useState } from "react";
import { AlertCircle } from "lucide-react";
import type { Ingredient, Recipe } from "../lib/types";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import { formatNum } from "../lib/format.mjs";
import { Alert, AlertDescription } from "./ui/alert";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type Suggestions = ReturnType<typeof extractRecipe>;
type Props = { suggestions: Suggestions; setRecipe: React.Dispatch<React.SetStateAction<Recipe>> };
type NumericKey = "calories" | "protein" | "carbs" | "fat" | "sodiumMg";

function hasApplicableNutrition(suggestions: Suggestions) {
  if (suggestions.per100) return false;
  const { calories, protein, carbs, fat, sodiumMg } = suggestions.nutrition;
  return [calories, protein, carbs, fat, sodiumMg].some((value) => value !== undefined);
}

function canApplyAll(suggestions: Suggestions) {
  return Boolean(
    suggestions.title ||
    hasApplicableNutrition(suggestions) ||
    suggestions.structuredIngredients.length > 0,
  );
}

function applyNutritionPatch(recipe: Recipe, suggestions: Suggestions): Partial<Recipe> {
  if (suggestions.per100) return {};
  const patch: Partial<Recipe> = {};
  const { calories, protein, carbs, fat, sodiumMg } = suggestions.nutrition;
  if (calories !== undefined) patch.calories = calories;
  if (protein !== undefined) patch.protein = protein;
  if (carbs !== undefined) patch.carbs = carbs;
  if (fat !== undefined) patch.fat = fat;
  if (sodiumMg !== undefined) {
    patch.sodiumMg = sodiumMg;
    patch.sodiumEstimated = true;
    patch.nutritionExtrasSource = "Estimado desde sugerencia del PDF";
  }
  return patch;
}

function applyAllSuggestions(recipe: Recipe, suggestions: Suggestions): Recipe {
  const next: Recipe = { ...recipe, ...applyNutritionPatch(recipe, suggestions) };
  if (suggestions.title) next.name = suggestions.title;
  if (suggestions.structuredIngredients.length > 0) {
    next.ingredients = suggestions.structuredIngredients.map((item: Ingredient) => ({ ...item }));
  }
  return next;
}

function SuggestedTitle({ title, setRecipe }: { title: string; setRecipe: Props["setRecipe"] }) {
  return (
    <div className="suggestion">
      <span><strong>Nombre posible:</strong> {title}</span>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => setRecipe((recipe) => ({ ...recipe, name: title }))}
      >
        Usar nombre
      </Button>
    </div>
  );
}

function SuggestedIngredients({ ingredients }: { ingredients: string[] }) {
  return (
    <>
      <div className="subheading">INGREDIENTES DETECTADOS · REVISAD LA LISTA COMPLETA</div>
      <ul className="suggestion-list">
        {ingredients.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}
      </ul>
      <p className="help">
        Asociad manualmente cada ingrediente con un producto y ajustad la cantidad por ración en el formulario. No se seleccionan productos automáticamente.
      </p>
    </>
  );
}

function SuggestedPreparation({ preparation }: { preparation: string }) {
  return (
    <>
      <div className="subheading">PREPARACIÓN DETECTADA</div>
      <pre className="suggestion-text">{preparation}</pre>
    </>
  );
}

function NutrientSuggestion({ value, keyName, label, unit, disabled, setRecipe }: {
  value: number;
  keyName: NumericKey;
  label: string;
  unit: string;
  disabled: boolean;
  setRecipe: Props["setRecipe"];
}) {
  const applyValue = () => setRecipe((recipe) => (
    keyName === "sodiumMg"
      ? {
          ...recipe,
          sodiumMg: value,
          sodiumEstimated: true,
          nutritionExtrasSource: "Estimado desde sugerencia del PDF",
        }
      : { ...recipe, [keyName]: value }
  ));
  return (
    <div className="suggestion">
      <span>{label}: <strong>{formatNum(value, Number.isInteger(value) ? 0 : 1)} {unit}</strong></span>
      <Button type="button" size="sm" variant="secondary" disabled={disabled} onClick={applyValue}>
        Usar valor
      </Button>
    </div>
  );
}

function SuggestedNutrition({ suggestions, setRecipe }: Props) {
  const entries = useMemo(() => [
    ["calories", "Energía", "kcal"],
    ["protein", "Proteínas", "g"],
    ["carbs", "Carbohidratos", "g"],
    ["fat", "Grasas", "g"],
    ["sodiumMg", "Sodio (estimado)", "mg"],
  ] as const, []);
  const hasValues = Object.keys(suggestions.nutrition).length > 0 || suggestions.ambiguous.length > 0;
  if (!hasValues) return null;
  return (
    <>
      <div className="subheading">NUTRICIÓN DETECTADA</div>
      {suggestions.per100 && (
        <Alert variant="warning">
          <AlertCircle size={16} aria-hidden="true" />
          <AlertDescription>
            El texto menciona valores por 100 g o ml. No se pueden aplicar automáticamente como valores por ración.
          </AlertDescription>
        </Alert>
      )}
      {suggestions.ambiguous.length > 0 && (
        <Alert variant="warning">
          <AlertCircle size={16} aria-hidden="true" />
          <AlertDescription>
            Hay valores repetidos o ambiguos; consultadlos en el original.
          </AlertDescription>
        </Alert>
      )}
      <div className="suggestion-nutrients">
        {entries.map(([keyName, label, unit]) => {
          const value = suggestions.nutrition[keyName];
          return value === undefined ? null : (
            <NutrientSuggestion
              key={keyName}
              value={value}
              keyName={keyName}
              label={label}
              unit={unit}
              disabled={suggestions.per100}
              setRecipe={setRecipe}
            />
          );
        })}
      </div>
    </>
  );
}

function hasAnySuggestions(suggestions: Suggestions) {
  return [
    suggestions.title,
    suggestions.ingredients.length,
    suggestions.preparation,
    Object.keys(suggestions.nutrition).length,
    suggestions.ambiguous.length,
  ].some(Boolean);
}

function AppliedUndoBanner({
  show,
  onUndo,
}: {
  show: boolean;
  onUndo: () => void;
}) {
  if (!show) return null;
  return (
    <Alert role="status" className="items-center justify-between gap-2 py-2">
      <AlertDescription>Valores detectados aplicados.</AlertDescription>
      <Button type="button" size="sm" variant="ghost" onClick={onUndo}>
        Deshacer
      </Button>
    </Alert>
  );
}

export default function RecipeSuggestions({ suggestions, setRecipe }: Props) {
  const [previousRecipe, setPreviousRecipe] = useState<Recipe | null>(null);
  if (!hasAnySuggestions(suggestions)) return null;
  const showApplyAll = canApplyAll(suggestions);
  const handleApplyAll = () => {
    setRecipe((recipe) => {
      setPreviousRecipe(recipe);
      return applyAllSuggestions(recipe, suggestions);
    });
  };
  const handleUndoApplyAll = () => {
    if (!previousRecipe) return;
    setRecipe(previousRecipe);
    setPreviousRecipe(null);
  };
  return (
    <Card className="mb-4">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg font-normal">Datos detectados</CardTitle>
        {showApplyAll && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={handleApplyAll}
          >
            Usar todos los valores
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <AppliedUndoBanner show={Boolean(previousRecipe)} onUndo={handleUndoApplyAll} />
        <p className="help">
          Son sugerencias del texto de una página, no datos verificados. Elegid solo los valores que correspondan a esta receta y a una ración. Comprobad cantidades y pasos en el original.
        </p>
        {suggestions.title && <SuggestedTitle title={suggestions.title} setRecipe={setRecipe} />}
        {suggestions.ingredients.length > 0 && <SuggestedIngredients ingredients={suggestions.ingredients} />}
        {suggestions.preparation && <SuggestedPreparation preparation={suggestions.preparation} />}
        <SuggestedNutrition suggestions={suggestions} setRecipe={setRecipe} />
      </CardContent>
    </Card>
  );
}
