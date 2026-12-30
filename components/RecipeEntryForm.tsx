import { useEffect, useRef, useState } from "react";
import { formatNum } from "../lib/format.mjs";
import { recipeValidationErrors } from "../lib/recipe-workflow.mjs";
import NutritionExtras from "./NutritionExtras";
import type { Ingredient, Meal, Product, Recipe } from "../lib/types";

type RecipeFieldErrors = {
  review?: string;
  name?: string;
  calories?: string;
  macros?: string;
  ingredients?: string;
};

type TouchedField = "name" | "calories" | "macros" | "ingredients";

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

function NumberField({ label, value, onChange, onBlur, allowZero, invalid, errorId, errorMessage }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  onBlur?: () => void;
  allowZero?: boolean;
  invalid?: boolean;
  errorId?: string;
  errorMessage?: string;
}) {
  return (
    <div>
      <Field label={label}>
        <input
          type="number"
          min="0"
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
        <span>Sal (g)</span>
        <input
          type="number"
          min="0"
          step="0.1"
          placeholder="p. ej., 1,5"
          value={saltGrams}
          onChange={(event) => setSaltGrams(event.target.value)}
        />
      </label>
      {sodiumMg !== null && (
        <button type="button" className="secondary" onClick={() => onApply(sodiumMg)}>
          {`Usar ${formatNum(sodiumMg, 0)} mg`}
        </button>
      )}
    </div>
  );
}

function changeVitaminD(raw: string, recipe: Recipe, setRecipe: (recipe: Recipe) => void) {
  if (raw === "") return setRecipe({ ...recipe, vitaminDMcg: undefined });
  const value = Number(raw);
  if (Number.isFinite(value) && value >= 0) setRecipe({ ...recipe, vitaminDMcg: value });
}

function ingredientFieldInvalid(showValidation: boolean, isValid: boolean) {
  return showValidation && !isValid;
}

function IngredientRow({
  ingredient,
  index,
  showValidation,
  onChange,
  onBlur,
  onRemove,
}: {
  ingredient: Ingredient;
  index: number;
  showValidation: boolean;
  onChange: (index: number, patch: Partial<Ingredient>) => void;
  onBlur: () => void;
  onRemove: (index: number) => void;
}) {
  const nameInvalid = ingredientFieldInvalid(showValidation, Boolean(ingredient.name?.trim()));
  const amountInvalid = ingredientFieldInvalid(showValidation, ingredient.amount > 0);
  const nameDescribedBy = nameInvalid ? "recipe-ingredients-error" : undefined;
  const amountDescribedBy = amountInvalid ? "recipe-ingredients-error" : undefined;
  return (
    <div className="ingredient ingredient-edit">
      <Field label={`Ingrediente ${index + 1}`}>
        <input
          aria-label={`Ingrediente ${index + 1}`}
          aria-invalid={nameInvalid || undefined}
          aria-describedby={nameDescribedBy}
          value={ingredient.name || ""}
          placeholder="p. ej., garbanzos cocidos"
          onChange={(event) => onChange(index, { name: event.target.value, productId: undefined, productOptions: undefined })}
          onBlur={onBlur}
        />
      </Field>
      <Field label="Cantidad">
        <input
          aria-label={`Cantidad del ingrediente ${index + 1}`}
          aria-invalid={amountInvalid || undefined}
          aria-describedby={amountDescribedBy}
          type="number"
          min="0"
          value={ingredient.amount || ""}
          onChange={(event) => onChange(index, { amount: Number(event.target.value) || 0 })}
          onBlur={onBlur}
        />
      </Field>
      <Field label="Unidad">
        <select
          aria-label={`Unidad del ingrediente ${index + 1}`}
          value={ingredient.unit || "g"}
          onChange={(event) => onChange(index, { unit: event.target.value, productId: undefined, productOptions: undefined })}
        >
          <option value="g">g</option>
          <option value="ml">ml</option>
          <option value="unidades">unidades</option>
        </select>
      </Field>
      <button type="button" className="secondary" aria-label={`Eliminar ingrediente ${index + 1}`} onClick={() => onRemove(index)}>
        Eliminar
      </button>
    </div>
  );
}

function IngredientRows({
  recipe,
  setRecipe,
  showValidation,
  errorMessage,
  onBlur,
}: {
  products: Product[];
  recipe: Recipe;
  setRecipe: (recipe: Recipe) => void;
  showValidation: boolean;
  errorMessage?: string;
  onBlur: () => void;
}) {
  const nextKeyId = useRef(0);
  const makeKey = () => `ing-${nextKeyId.current++}`;
  const [rowKeys, setRowKeys] = useState<string[]>(() => recipe.ingredients.map(makeKey));

  useEffect(() => {
    if (rowKeys.length === recipe.ingredients.length) return;
    setRowKeys((prev) => {
      if (prev.length === recipe.ingredients.length) return prev;
      if (prev.length > recipe.ingredients.length) return prev.slice(0, recipe.ingredients.length);
      return [...prev, ...Array.from({ length: recipe.ingredients.length - prev.length }, makeKey)];
    });
  }, [recipe.ingredients.length, rowKeys.length]);

  const change = (index: number, patch: Partial<Ingredient>) => setRecipe({
    ...recipe,
    ingredients: recipe.ingredients.map((ingredient, row) => row === index ? { ...ingredient, ...patch } : ingredient),
  });
  const remove = (index: number) => {
    setRowKeys((prev) => prev.filter((_, row) => row !== index));
    setRecipe({ ...recipe, ingredients: recipe.ingredients.filter((_, row) => row !== index) });
  };
  const add = () => {
    setRowKeys((prev) => [...prev, makeKey()]);
    setRecipe({ ...recipe, ingredients: [...recipe.ingredients, { name: "", unit: "g", amount: 0 }] });
  };

  return (
    <div className="list">
      {recipe.ingredients.map((ingredient, index) => (
        <IngredientRow
          key={rowKeys[index] ?? `ing-slot-${index}`}
          ingredient={ingredient}
          index={index}
          showValidation={showValidation}
          onChange={change}
          onBlur={onBlur}
          onRemove={remove}
        />
      ))}
      {showValidation && errorMessage && (
        <p id="recipe-ingredients-error" className="field-error">{errorMessage}</p>
      )}
      <button type="button" className="secondary" onClick={add}>Añadir ingrediente</button>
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
        <input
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
  onChange,
}: {
  sodiumMg: number | undefined;
  onChange: (sodiumMg: number | undefined) => void;
}) {
  return (
    <div>
      <Field label="Sodio por ración (mg)">
        <input
          type="number"
          min="0"
          value={sodiumMg ?? ""}
          onChange={(event) => onChange(event.target.value === "" ? undefined : Number(event.target.value))}
        />
      </Field>
      <SaltConverter onApply={onChange} />
    </div>
  );
}

function RecipeAdvancedSection({ recipe, setRecipe }: { recipe: Recipe; setRecipe: (recipe: Recipe) => void }) {
  return (
    <details className="disclosure-section">
      <summary>Nutrición avanzada, grupos y preparación (opcional)</summary>
      <div className="disclosure-body">
        <Field label="Vitamina D por ración (µg; opcional)">
          <input
            type="number"
            min="0"
            step="0.1"
            value={recipe.vitaminDMcg ?? ""}
            onChange={(event) => changeVitaminD(event.target.value, recipe, setRecipe)}
          />
        </Field>
        <Field label="Fuente de vitamina D (opcional)">
          <input
            value={recipe.vitaminDSource || ""}
            onChange={(event) => setRecipe({ ...recipe, vitaminDSource: event.target.value })}
            placeholder="Etiqueta, tabla nutricional…"
          />
        </Field>
        <p className="help">Registra el total por ración solo si lo conoces. Un valor vacío significa desconocido; 0 µg debe estar verificado. Si la fuente usa unidades internacionales (UI), 40 UI = 1 µg.</p>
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
) {
  return `${editingRecipeId ?? ""}|${selectedDraft ?? ""}|${recipeId ?? ""}`;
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
        <input
          type="checkbox"
          checked={reviewConfirmed}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "recipe-review-error" : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>He contrastado el documento original, el número de raciones, todos los ingredientes y los valores por ración.</span>
      </label>
      {invalid && errorMessage && <p id="recipe-review-error" className="field-error">{errorMessage}</p>}
    </div>
  );
}

function CancelEditControl({
  hasUnsavedChanges,
  confirmingCancel,
  setConfirmingCancel,
  onCancelEdit,
}: {
  hasUnsavedChanges: boolean;
  confirmingCancel: boolean;
  setConfirmingCancel: (value: boolean) => void;
  onCancelEdit: () => void;
}) {
  if (!confirmingCancel) {
    return (
      <button
        type="button"
        className="secondary"
        onClick={() => (hasUnsavedChanges ? setConfirmingCancel(true) : onCancelEdit())}
      >
        Cancelar
      </button>
    );
  }
  return (
    <span className="confirm-inline">
      <button
        type="button"
        className="secondary danger-button"
        onClick={() => {
          setConfirmingCancel(false);
          onCancelEdit();
        }}
      >
        Descartar cambios
      </button>
      <button type="button" className="secondary" onClick={() => setConfirmingCancel(false)}>
        Seguir editando
      </button>
    </span>
  );
}

function RecipeFormActions({
  editingRecipeId,
  selectedDraft,
  hasUnsavedChanges,
  confirmingCancel,
  setConfirmingCancel,
  onSubmit,
  onCancelEdit,
}: {
  editingRecipeId?: string | null;
  selectedDraft: string | null;
  hasUnsavedChanges: boolean;
  confirmingCancel: boolean;
  setConfirmingCancel: (value: boolean) => void;
  onSubmit: () => void;
  onCancelEdit?: () => void;
}) {
  return (
    <div className="toolbar-actions">
      <button type="button" className="primary" onClick={onSubmit}>{submitButtonLabel(editingRecipeId, selectedDraft)}</button>
      {editingRecipeId && onCancelEdit && (
        <CancelEditControl
          hasUnsavedChanges={hasUnsavedChanges}
          confirmingCancel={confirmingCancel}
          setConfirmingCancel={setConfirmingCancel}
          onCancelEdit={onCancelEdit}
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

export default function RecipeEntryForm({ recipe, setRecipe, products, selectedDraft, reviewConfirmed, setReviewConfirmed, addRecipe, editingRecipeId, onCancelEdit }: {
  recipe: Recipe;
  setRecipe: (recipe: Recipe) => void;
  products: Product[];
  selectedDraft: string | null;
  reviewConfirmed: boolean;
  setReviewConfirmed: (confirmed: boolean) => void;
  addRecipe: () => void;
  editingRecipeId?: string | null;
  onCancelEdit?: () => void;
}) {
  const identityKey = recipeIdentityKey(editingRecipeId, selectedDraft, recipe.id);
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

  const errors = recipeValidationErrors(recipe, selectedDraft, reviewConfirmed) as RecipeFieldErrors;
  const markTouched = (field: TouchedField) => setTouched((prev) => ({ ...prev, [field]: true }));
  const showFieldError = (field: TouchedField) => shouldShowFieldError(submitted, touched, errors, field);
  const showMacrosError = showFieldError("macros");
  const showReviewError = Boolean(submitted && errors.review);
  const hasUnsavedChanges = serializeRecipe(recipe) !== baselineSnapshot;
  const heading = editingRecipeId ? "Editar receta" : "Nueva receta";

  const handleSubmit = () => {
    setSubmitted(hasAnyErrors(errors));
    addRecipe();
  };

  return (
    <section className="card" id="recipe-editor">
      <h2>{heading}</h2>
      <div className="form-grid three">
        <RecipeNameField
          name={recipe.name}
          invalid={showFieldError("name")}
          errorMessage={errors.name}
          onChange={(name) => setRecipe({ ...recipe, name })}
          onBlur={() => markTouched("name")}
        />
        <Field label="Comida"><select value={recipe.meal} onChange={(event) => setRecipe({ ...recipe, meal: event.target.value as Meal })}><option>Desayuno</option><option>Comida</option><option>Cena</option><option>Tentempié</option></select></Field>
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
        <RecipeSodiumField sodiumMg={recipe.sodiumMg} onChange={(sodiumMg) => setRecipe({ ...recipe, sodiumMg })} />
      </div>
      {showMacrosError && errors.macros && <p id="recipe-macros-error" className="field-error">{errors.macros}</p>}
      <p className="help">Usa sodio total de todos los ingredientes y la sal añadida, por ración. Un valor desconocido debe quedar vacío; 0 solo si se ha verificado. Si solo conoces la sal en gramos, 1 g de sal equivale aproximadamente a 400 mg de sodio.</p>
      <RecipeAdvancedSection recipe={recipe} setRecipe={setRecipe} />
      <div className="subheading">INGREDIENTES Y CANTIDAD POR RACIÓN</div>
      {products.length === 0 && <p className="help">Al guardar la receta buscaremos cada ingrediente en Mercadona; podrás elegir el producto adecuado.</p>}
      <IngredientRows
        products={products}
        recipe={recipe}
        setRecipe={setRecipe}
        showValidation={submitted || Boolean(touched.ingredients)}
        errorMessage={errors.ingredients}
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
      />
    </section>
  );
}
