import { useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { formatNum, isEstimatedSodium, parseNonNegativeOptionalNumber } from "../lib/format.mjs";
import { recipeValidationErrors } from "../lib/recipe-workflow.mjs";
import NutritionExtras from "./NutritionExtras";
import type { Ingredient, Meal, Product, Recipe } from "../lib/types";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import { Input } from "./ui/input";
import { Select } from "./ui/select";

type RecipeFieldErrors = {
  review?: string;
  name?: string;
  calories?: string;
  macros?: string;
  ingredients?: string;
};

type TouchedField = "name" | "calories" | "macros" | "ingredients";

const RATING_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 1, label: "1 · Evitar" },
  { value: 2, label: "2 · Poco" },
  { value: 3, label: "3 · Normal" },
  { value: 4, label: "4 · Gusta" },
  { value: 5, label: "5 · Favorita" },
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function fieldInputValue(value: number, allowZero?: boolean) {
  if (allowZero) return Number.isFinite(value) ? value : "";
  return value || "";
}

function parseNonNegativeNumber(raw: string) {
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : 0;
}

function NumberField({ label, value, onChange, onBlur, allowZero, invalid, errorId, errorMessage, step = "any" }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  allowZero?: boolean;
  invalid?: boolean;
  errorId?: string;
  errorMessage?: string;
  step?: string;
}) {
  return (
    <div>
      <Field label={label}>
        <Input
          type="number"
          min="0"
          step={step}
          value={fieldInputValue(value, allowZero)}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid && errorId ? errorId : undefined}
          onChange={(event) => onChange(parseNonNegativeNumber(event.target.value))}
          onBlur={onBlur}
        />
      </Field>
      {invalid && errorMessage && <p id={errorId} className="field-error">{errorMessage}</p>}
    </div>
  );
}

function SaltConverter({ onApply }: { onApply: (sodiumMg: number) => void }) {
  const [saltGrams, setSaltGrams] = useState("");
  const parsed = Number(saltGrams);
  const valid = saltGrams.trim() !== "" && Number.isFinite(parsed) && parsed >= 0;
  const sodiumMg = valid ? Math.round(parsed * 400) : null;
  return (
    <div className="salt-helper">
      <label className="field">
        <span>Convertir desde sal (g)</span>
        <Input
          type="number"
          min="0"
          step="0.1"
          placeholder="Opcional"
          value={saltGrams}
          onChange={(event) => setSaltGrams(event.target.value)}
        />
      </label>
      <span className="help">Opcional · 1 g ≈ 400 mg sodio</span>
      {sodiumMg !== null && (
        <Button type="button" size="sm" variant="secondary" onClick={() => onApply(sodiumMg)}>
          {`Usar ${formatNum(sodiumMg, 0)} mg`}
        </Button>
      )}
    </div>
  );
}

function formatOptionalNumber(value: number | undefined) {
  return value === undefined ? "" : String(value);
}

function RecipeVitaminDField({
  value,
  onChange,
}: {
  value: number | undefined;
  onChange: (next: number | undefined) => void;
}) {
  const [draft, setDraft] = useState(() => formatOptionalNumber(value));
  const [lastSynced, setLastSynced] = useState(value);
  const [error, setError] = useState("");
  if (value !== lastSynced) {
    setLastSynced(value);
    setDraft(formatOptionalNumber(value));
    setError("");
  }
  const handleChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseNonNegativeOptionalNumber(raw);
    if (!parsed.valid) {
      setError("La vitamina D debe ser 0 o mayor.");
      return;
    }
    setError("");
    onChange(parsed.value);
  };
  const handleBlur = () => {
    if (parseNonNegativeOptionalNumber(draft).valid) return;
    setDraft(formatOptionalNumber(value));
    setError("");
  };
  return (
    <div>
      <Field label="Vitamina D por ración (µg; opcional)">
        <Input
          type="number"
          min="0"
          step="0.1"
          aria-invalid={error ? true : undefined}
          value={draft}
          onChange={(event) => handleChange(event.target.value)}
          onBlur={handleBlur}
        />
      </Field>
      {error && <span className="field-error" role="alert">{error}</span>}
    </div>
  );
}

function ingredientFieldInvalid(showValidation: boolean, isValid: boolean) {
  return showValidation && !isValid;
}

function IngredientRow({
  ingredient,
  index,
  showValidation,
  linkCleared,
  onChange,
  onBlur,
  onRemove,
}: {
  ingredient: Ingredient;
  index: number;
  showValidation: boolean;
  linkCleared: boolean;
  onChange: (index: number, patch: Partial<Ingredient>, clearedLink?: boolean) => void;
  onBlur: () => void;
  onRemove: (index: number) => void;
}) {
  const nameInvalid = ingredientFieldInvalid(showValidation, Boolean(ingredient.name?.trim()));
  const amountInvalid = ingredientFieldInvalid(showValidation, ingredient.amount > 0);
  const nameDescribedBy = nameInvalid ? "recipe-ingredients-error" : undefined;
  const amountDescribedBy = amountInvalid ? "recipe-ingredients-error" : undefined;
  return (
    <div>
      <div className="ingredient ingredient-edit">
        <Field label={`Ingrediente ${index + 1}`}>
          <Input
            aria-label={`Ingrediente ${index + 1}`}
            aria-invalid={nameInvalid || undefined}
            aria-describedby={nameDescribedBy}
            value={ingredient.name || ""}
            placeholder="p. ej., garbanzos cocidos"
            onChange={(event) => onChange(
              index,
              { name: event.target.value, productId: undefined, productOptions: undefined },
              Boolean(ingredient.productId),
            )}
            onBlur={onBlur}
          />
        </Field>
        <Field label="Cantidad">
          <Input
            aria-label={`Cantidad del ingrediente ${index + 1}`}
            aria-invalid={amountInvalid || undefined}
            aria-describedby={amountDescribedBy}
            type="number"
            min="0"
            step="any"
            value={ingredient.amount || ""}
            onChange={(event) => onChange(index, { amount: Number(event.target.value) || 0 })}
            onBlur={onBlur}
          />
        </Field>
        <Field label="Unidad">
          <Select
            aria-label={`Unidad del ingrediente ${index + 1}`}
            value={ingredient.unit || "g"}
            onChange={(event) => onChange(
              index,
              { unit: event.target.value, productId: undefined, productOptions: undefined },
              Boolean(ingredient.productId),
            )}
          >
            <option value="g">g</option>
            <option value="ml">ml</option>
            <option value="unidades">unidades</option>
          </Select>
        </Field>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          aria-label={`Eliminar ingrediente ${index + 1}`}
          onClick={() => onRemove(index)}
        >
          Eliminar
        </Button>
      </div>
      {linkCleared && (
        <p className="help">Se volverá a buscar en Mercadona al guardar.</p>
      )}
    </div>
  );
}

function IngredientRows({
  recipe,
  setRecipe,
  showValidation,
  errorMessage,
  resetSignal,
  onBlur,
}: {
  products: Product[];
  recipe: Recipe;
  setRecipe: (recipe: Recipe) => void;
  showValidation: boolean;
  errorMessage?: string;
  resetSignal: string;
  onBlur: () => void;
}) {
  const nextKeyId = useRef(0);
  const makeKey = () => `ing-${nextKeyId.current++}`;
  const [rowKeys, setRowKeys] = useState<string[]>(() => recipe.ingredients.map(makeKey));
  const [clearedKeys, setClearedKeys] = useState<Record<string, boolean>>({});
  const [lastResetSignal, setLastResetSignal] = useState(resetSignal);

  useEffect(() => {
    if (lastResetSignal === resetSignal) return;
    setLastResetSignal(resetSignal);
    setClearedKeys({});
  }, [lastResetSignal, resetSignal]);

  useEffect(() => {
    if (rowKeys.length === recipe.ingredients.length) return;
    setRowKeys((prev) => {
      if (prev.length === recipe.ingredients.length) return prev;
      if (prev.length > recipe.ingredients.length) return prev.slice(0, recipe.ingredients.length);
      return [...prev, ...Array.from({ length: recipe.ingredients.length - prev.length }, makeKey)];
    });
  }, [recipe.ingredients.length, rowKeys.length]);

  const change = (index: number, patch: Partial<Ingredient>, clearedLink?: boolean) => {
    if (clearedLink) {
      const key = rowKeys[index];
      if (key) setClearedKeys((prev) => ({ ...prev, [key]: true }));
    }
    setRecipe({
      ...recipe,
      ingredients: recipe.ingredients.map((ingredient, row) => row === index ? { ...ingredient, ...patch } : ingredient),
    });
  };
  const remove = (index: number) => {
    const removedKey = rowKeys[index];
    setRowKeys((prev) => prev.filter((_, row) => row !== index));
    if (removedKey) {
      setClearedKeys((prev) => {
        const next = { ...prev };
        delete next[removedKey];
        return next;
      });
    }
    setRecipe({ ...recipe, ingredients: recipe.ingredients.filter((_, row) => row !== index) });
  };
  const add = () => {
    setRowKeys((prev) => [...prev, makeKey()]);
    setRecipe({ ...recipe, ingredients: [...recipe.ingredients, { name: "", unit: "g", amount: 0 }] });
  };

  return (
    <div className="list">
      {recipe.ingredients.map((ingredient, index) => {
        const key = rowKeys[index] ?? `ing-slot-${index}`;
        return (
          <IngredientRow
            key={key}
            ingredient={ingredient}
            index={index}
            showValidation={showValidation}
            linkCleared={Boolean(clearedKeys[key])}
            onChange={change}
            onBlur={onBlur}
            onRemove={remove}
          />
        );
      })}
      {showValidation && errorMessage && (
        <p id="recipe-ingredients-error" className="field-error">{errorMessage}</p>
      )}
      <div>
        <Button type="button" size="sm" variant="secondary" onClick={add}>
          Añadir ingrediente
        </Button>
      </div>
    </div>
  );
}

function submitButtonLabel(editingRecipeId: string | null | undefined, selectedDraft: string | null) {
  if (editingRecipeId) return "Guardar cambios";
  return selectedDraft ? "He revisado y quiero guardar" : "Guardar receta";
}

function serializeRecipe(recipe: Recipe) {
  return JSON.stringify(recipe);
}

function RecipeNameField({
  name,
  invalid,
  errorMessage,
  onChange,
  onBlur,
}: {
  name: string;
  invalid: boolean;
  errorMessage?: string;
  onChange: (name: string) => void;
  onBlur: () => void;
}) {
  return (
    <div>
      <Field label="Nombre">
        <Input
          id="recipe-editor-name"
          value={name}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "recipe-name-error" : undefined}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
        />
      </Field>
      {invalid && errorMessage && <p id="recipe-name-error" className="field-error">{errorMessage}</p>}
    </div>
  );
}

function RecipeSodiumField({
  sodiumMg,
  estimated,
  onChange,
  onConfirm,
  onApplySalt,
}: {
  sodiumMg: number | undefined;
  estimated: boolean;
  onChange: (sodiumMg: number | undefined) => void;
  onConfirm: () => void;
  onApplySalt: (sodiumMg: number) => void;
}) {
  const [draft, setDraft] = useState(sodiumMg === undefined ? "" : String(sodiumMg));
  const [lastSynced, setLastSynced] = useState(sodiumMg);
  const [sodiumError, setSodiumError] = useState("");
  if (sodiumMg !== lastSynced) {
    setLastSynced(sodiumMg);
    setDraft(sodiumMg === undefined ? "" : String(sodiumMg));
    setSodiumError("");
  }
  const handleSodiumChange = (raw: string) => {
    setDraft(raw);
    const parsed = parseNonNegativeOptionalNumber(raw);
    if (!parsed.valid) {
      setSodiumError("El sodio debe ser 0 o mayor.");
      return;
    }
    setSodiumError("");
    onChange(parsed.value);
  };
  const handleBlur = () => {
    if (!parseNonNegativeOptionalNumber(draft).valid) {
      setDraft(sodiumMg === undefined ? "" : String(sodiumMg));
      setSodiumError("");
    }
  };
  return (
    <div>
      <Field label="Sodio por ración (mg)">
        <Input
          type="number"
          min="0"
          step="any"
          aria-invalid={sodiumError ? true : undefined}
          value={draft}
          onChange={(event) => handleSodiumChange(event.target.value)}
          onBlur={handleBlur}
        />
      </Field>
      {sodiumError && <span className="field-error" role="alert">{sodiumError}</span>}
      {draft.trim() === "" && !sodiumError && (
        <span className="help">Sin sodio, la receta no entrará en el menú hasta completarlo.</span>
      )}
      {estimated && (
        <div className="badge-row">
          <Badge variant="warning">Sodio estimado</Badge>
          <Button type="button" size="sm" variant="ghost" onClick={onConfirm}>
            Confirmar valor
          </Button>
        </div>
      )}
      <SaltConverter onApply={onApplySalt} />
    </div>
  );
}

function RecipeAdvancedSection({ recipe, setRecipe }: { recipe: Recipe; setRecipe: (recipe: Recipe) => void }) {
  return (
    <details className="disclosure-section">
      <summary>Nutrición avanzada, grupos y preparación (opcional)</summary>
      <div className="disclosure-body">
        <RecipeVitaminDField
          value={recipe.vitaminDMcg}
          onChange={(vitaminDMcg) => setRecipe({ ...recipe, vitaminDMcg })}
        />
        <Field label="Fuente de vitamina D (opcional)">
          <Input
            value={recipe.vitaminDSource || ""}
            onChange={(event) => setRecipe({ ...recipe, vitaminDSource: event.target.value })}
            placeholder="Etiqueta, tabla nutricional…"
          />
        </Field>
        <p className="help">
          Registrad el total por ración solo si lo conocéis. Un valor vacío significa desconocido; 0 µg debe estar verificado. Si la fuente usa unidades internacionales (UI), 40 UI = 1 µg.
        </p>
        <NutritionExtras recipe={recipe} update={(patch) => setRecipe({ ...recipe, ...patch })} />
        <Field label="Preparación y fuente nutricional">
          <textarea value={recipe.notes} onChange={(event) => setRecipe({ ...recipe, notes: event.target.value })} />
        </Field>
      </div>
    </details>
  );
}

function recipeIdentityKey(
  editingRecipeId: string | null | undefined,
  selectedDraft: string | null,
  recipeId: string | undefined,
  resetToken = 0,
) {
  return `${editingRecipeId ?? ""}|${selectedDraft ?? ""}|${recipeId ?? ""}|${resetToken}`;
}

function RecipeReviewCheckbox({
  reviewConfirmed,
  invalid,
  errorMessage,
  onChange,
}: {
  reviewConfirmed: boolean;
  invalid: boolean;
  errorMessage?: string;
  onChange: (confirmed: boolean) => void;
}) {
  return (
    <div>
      <label className="review-check">
        <Checkbox
          className="mt-0.5"
          checked={reviewConfirmed}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "recipe-review-error" : undefined}
          onCheckedChange={(checked) => onChange(checked === true)}
        />
        <span>He contrastado el documento original, el número de raciones, todos los ingredientes y los valores por ración.</span>
      </label>
      {invalid && errorMessage && <p id="recipe-review-error" className="field-error">{errorMessage}</p>}
    </div>
  );
}

function CancelEditControl({
  label,
  hasUnsavedChanges,
  confirmingCancel,
  setConfirmingCancel,
  onCancel,
}: {
  label: string;
  hasUnsavedChanges: boolean;
  confirmingCancel: boolean;
  setConfirmingCancel: (value: boolean) => void;
  onCancel: () => void;
}) {
  if (!confirmingCancel) {
    return (
      <Button
        type="button"
        variant="secondary"
        onClick={() => (hasUnsavedChanges ? setConfirmingCancel(true) : onCancel())}
      >
        {label}
      </Button>
    );
  }
  return (
    <span className="confirm-inline">
      <Button
        type="button"
        variant="destructiveOutline"
        onClick={() => {
          setConfirmingCancel(false);
          onCancel();
        }}
      >
        Descartar cambios
      </Button>
      <Button type="button" variant="secondary" onClick={() => setConfirmingCancel(false)}>
        Seguir editando
      </Button>
    </span>
  );
}

function resolveCancelAction(
  editingRecipeId: string | null | undefined,
  selectedDraft: string | null,
  hasUnsavedChanges: boolean,
  onCancelEdit?: () => void,
  onCancelReview?: () => void,
) {
  const shouldShow = Boolean(editingRecipeId || selectedDraft || hasUnsavedChanges);
  if (!shouldShow) return null;
  if (editingRecipeId) {
    return onCancelEdit ? { label: "Cancelar", handler: onCancelEdit } : null;
  }
  const handler = onCancelReview ?? onCancelEdit;
  if (!handler) return null;
  return { label: selectedDraft ? "Cerrar revisión" : "Cancelar", handler };
}

function RecipeFormActions({
  editingRecipeId,
  selectedDraft,
  hasUnsavedChanges,
  confirmingCancel,
  setConfirmingCancel,
  onSubmit,
  onCancelEdit,
  onCancelReview,
}: {
  editingRecipeId?: string | null;
  selectedDraft: string | null;
  hasUnsavedChanges: boolean;
  confirmingCancel: boolean;
  setConfirmingCancel: (value: boolean) => void;
  onSubmit: () => void;
  onCancelEdit?: () => void;
  onCancelReview?: () => void;
}) {
  const cancelAction = resolveCancelAction(editingRecipeId, selectedDraft, hasUnsavedChanges, onCancelEdit, onCancelReview);
  return (
    <div className="toolbar-actions">
      <Button type="button" onClick={onSubmit}>
        {submitButtonLabel(editingRecipeId, selectedDraft)}
      </Button>
      {cancelAction && (
        <CancelEditControl
          label={cancelAction.label}
          hasUnsavedChanges={hasUnsavedChanges}
          confirmingCancel={confirmingCancel}
          setConfirmingCancel={setConfirmingCancel}
          onCancel={cancelAction.handler}
        />
      )}
    </div>
  );
}

function hasAnyErrors(errors: RecipeFieldErrors) {
  return Boolean(errors.review || errors.name || errors.calories || errors.macros || errors.ingredients);
}

function shouldShowFieldError(
  submitted: boolean,
  touched: Partial<Record<TouchedField, boolean>>,
  errors: RecipeFieldErrors,
  field: TouchedField,
) {
  return Boolean((submitted || touched[field]) && errors[field]);
}

function RecipeRatingField({ rating, onChange }: { rating: number; onChange: (rating: number) => void }) {
  return (
    <Field label="Preferencia">
      <Select
        aria-label="Preferencia de la receta"
        value={String(rating)}
        onChange={(event) => onChange(Number(event.target.value) || 0)}
      >
        {rating === 0 && <option value="0">Sin valorar</option>}
        {RATING_OPTIONS.map((option) => (
          <option key={option.value} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

export default function RecipeEntryForm({ recipe, setRecipe, products, selectedDraft, reviewConfirmed, setReviewConfirmed, addRecipe, editingRecipeId, onCancelEdit, onDirtyChange, onCancelReview, resetToken = 0 }: {
  recipe: Recipe;
  setRecipe: (recipe: Recipe) => void;
  products: Product[];
  selectedDraft: string | null;
  reviewConfirmed: boolean;
  setReviewConfirmed: (confirmed: boolean) => void;
  addRecipe: () => void;
  editingRecipeId?: string | null;
  onCancelEdit?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onCancelReview?: () => void;
  resetToken?: number;
}) {
  const identityKey = recipeIdentityKey(editingRecipeId, selectedDraft, recipe.id, resetToken);
  const editorRef = useRef<HTMLDivElement | null>(null);
  const focusInvalidRef = useRef(false);
  const [baselineKey, setBaselineKey] = useState(identityKey);
  const [baselineSnapshot, setBaselineSnapshot] = useState(() => serializeRecipe(recipe));
  const [submitted, setSubmitted] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<TouchedField, boolean>>>({});
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  useEffect(() => {
    if (baselineKey === identityKey) return;
    setBaselineKey(identityKey);
    setBaselineSnapshot(serializeRecipe(recipe));
    setSubmitted(false);
    setTouched({});
    setConfirmingCancel(false);
  }, [baselineKey, identityKey, recipe]);

  useEffect(() => {
    if (!submitted || !focusInvalidRef.current) return;
    focusInvalidRef.current = false;
    const firstInvalid = editorRef.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    firstInvalid?.focus();
  }, [submitted, recipe, reviewConfirmed]);

  const errors = recipeValidationErrors(recipe, selectedDraft, reviewConfirmed) as RecipeFieldErrors;
  const markTouched = (field: TouchedField) => setTouched((prev) => ({ ...prev, [field]: true }));
  const showFieldError = (field: TouchedField) => shouldShowFieldError(submitted, touched, errors, field);
  const showMacrosError = showFieldError("macros");
  const showReviewError = Boolean(submitted && errors.review);
  const hasUnsavedChanges = serializeRecipe(recipe) !== baselineSnapshot;
  const heading = editingRecipeId ? "Editar receta" : "Nueva receta";
  const estimatedSodium = isEstimatedSodium(recipe);

  useEffect(() => {
    onDirtyChange?.(hasUnsavedChanges);
  }, [hasUnsavedChanges, onDirtyChange]);

  const handleSubmit = () => {
    const invalid = hasAnyErrors(errors);
    if (invalid) {
      focusInvalidRef.current = true;
      setSubmitted(true);
    } else {
      setSubmitted(false);
      setTouched({});
      setConfirmingCancel(false);
    }
    addRecipe();
  };

  return (
    <Card id="recipe-editor" ref={editorRef}>
      <CardHeader>
        <CardTitle className="text-lg font-normal">{heading}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="form-grid three">
          <RecipeNameField
            name={recipe.name}
            invalid={showFieldError("name")}
            errorMessage={errors.name}
            onChange={(name) => setRecipe({ ...recipe, name })}
            onBlur={() => markTouched("name")}
          />
          <Field label="Comida">
            <Select value={recipe.meal} onChange={(event) => setRecipe({ ...recipe, meal: event.target.value as Meal })}>
              <option>Desayuno</option>
              <option>Comida</option>
              <option>Cena</option>
              <option>Tentempié</option>
            </Select>
          </Field>
          <RecipeRatingField
            rating={recipe.rating}
            onChange={(rating) => setRecipe({ ...recipe, rating })}
          />
          <NumberField
            label="Energía por ración (kcal)"
            value={recipe.calories}
            invalid={showFieldError("calories")}
            errorId="recipe-calories-error"
            errorMessage={errors.calories}
            onChange={(value) => setRecipe({ ...recipe, calories: value })}
            onBlur={() => markTouched("calories")}
          />
          <NumberField
            label="Proteínas por ración (g)"
            value={recipe.protein}
            allowZero
            invalid={showMacrosError}
            errorId="recipe-macros-error"
            onChange={(value) => setRecipe({ ...recipe, protein: value })}
            onBlur={() => markTouched("macros")}
          />
          <NumberField
            label="Carbohidratos por ración (g)"
            value={recipe.carbs}
            allowZero
            invalid={showMacrosError}
            errorId="recipe-macros-error"
            onChange={(value) => setRecipe({ ...recipe, carbs: value })}
            onBlur={() => markTouched("macros")}
          />
          <NumberField
            label="Grasas por ración (g)"
            value={recipe.fat}
            allowZero
            invalid={showMacrosError}
            errorId="recipe-macros-error"
            onChange={(value) => setRecipe({ ...recipe, fat: value })}
            onBlur={() => markTouched("macros")}
          />
          <RecipeSodiumField
            sodiumMg={recipe.sodiumMg}
            estimated={estimatedSodium}
            onChange={(sodiumMg) => setRecipe({
              ...recipe,
              sodiumMg,
              sodiumEstimated: false,
              nutritionExtrasSource: sodiumMg === undefined ? undefined : "Confirmado manualmente",
            })}
            onConfirm={() => setRecipe({
              ...recipe,
              sodiumEstimated: false,
              nutritionExtrasSource: "Confirmado manualmente",
            })}
            onApplySalt={(sodiumMg) => setRecipe({
              ...recipe,
              sodiumMg,
              sodiumEstimated: false,
              nutritionExtrasSource: "Convertido desde sal",
            })}
          />
        </div>
        {showMacrosError && errors.macros && (
          <Alert variant="destructive" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <AlertDescription id="recipe-macros-error">{errors.macros}</AlertDescription>
          </Alert>
        )}
        <p className="help">
          Usad sodio total de todos los ingredientes y la sal añadida, por ración. Un valor desconocido debe quedar vacío; 0 solo si se ha verificado. Si solo conocéis la sal en gramos, 1 g de sal equivale aproximadamente a 400 mg de sodio.
        </p>
        <RecipeAdvancedSection recipe={recipe} setRecipe={setRecipe} />
        <div className="subheading">INGREDIENTES Y CANTIDAD POR RACIÓN</div>
        {products.length === 0 && (
          <p className="help">Al guardar la receta buscaremos cada ingrediente en Mercadona; podréis elegir el producto adecuado.</p>
        )}
        <IngredientRows
          products={products}
          recipe={recipe}
          setRecipe={setRecipe}
          showValidation={submitted || Boolean(touched.ingredients)}
          errorMessage={errors.ingredients}
          resetSignal={identityKey}
          onBlur={() => markTouched("ingredients")}
        />
        {selectedDraft && (
          <RecipeReviewCheckbox
            reviewConfirmed={reviewConfirmed}
            invalid={showReviewError}
            errorMessage={errors.review}
            onChange={setReviewConfirmed}
          />
        )}
        <RecipeFormActions
          editingRecipeId={editingRecipeId}
          selectedDraft={selectedDraft}
          hasUnsavedChanges={hasUnsavedChanges}
          confirmingCancel={confirmingCancel}
          setConfirmingCancel={setConfirmingCancel}
          onSubmit={handleSubmit}
          onCancelEdit={onCancelEdit}
          onCancelReview={onCancelReview}
        />
      </CardContent>
    </Card>
  );
}
