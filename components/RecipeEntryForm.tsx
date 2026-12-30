import { useEffect, useRef, useState } from "react";
import NutritionExtras from "./NutritionExtras";
import type { Ingredient, Meal, Product, Recipe } from "../lib/types";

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

function NumberField({ label, value, onChange, allowZero, invalid, errorMessage }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  allowZero?: boolean;
  invalid?: boolean;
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
          onChange={(event) => onChange(parseNonNegativeNumber(event.target.value))}
        />
      </Field>
      {invalid && errorMessage && <p className="field-error">{errorMessage}</p>}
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
          placeholder="p. ej., 1.5"
          value={saltGrams}
          onChange={(event) => setSaltGrams(event.target.value)}
        />
      </label>
      {sodiumMg !== null && (
        <button type="button" className="secondary" onClick={() => onApply(sodiumMg)}>
          {`Usar ${sodiumMg} mg`}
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

function IngredientRow({
  ingredient,
  index,
  onChange,
  onRemove,
}: {
  ingredient: Ingredient;
  index: number;
  onChange: (index: number, patch: Partial<Ingredient>) => void;
  onRemove: (index: number) => void;
}) {
  return (
    <div className="ingredient ingredient-edit">
      <Field label={`Ingrediente ${index + 1}`}>
        <input
          aria-label={`Ingrediente ${index + 1}`}
          value={ingredient.name || ""}
          placeholder="p. ej., garbanzos cocidos"
          onChange={(event) => onChange(index, { name: event.target.value, productId: undefined, productOptions: undefined })}
        />
      </Field>
      <Field label="Cantidad">
        <input
          aria-label={`Cantidad del ingrediente ${index + 1}`}
          type="number"
          min="0"
          value={ingredient.amount || ""}
          onChange={(event) => onChange(index, { amount: Number(event.target.value) || 0 })}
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

function IngredientRows({ recipe, setRecipe }: { products: Product[]; recipe: Recipe; setRecipe: (recipe: Recipe) => void }) {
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
          onChange={change}
          onRemove={remove}
        />
      ))}
      <button type="button" className="secondary" onClick={add}>Añadir ingrediente</button>
    </div>
  );
}

function submitButtonLabel(editingRecipeId: string | null | undefined, selectedDraft: string | null) {
  if (editingRecipeId) return "Guardar cambios";
  return selectedDraft ? "He revisado y quiero guardar" : "Guardar receta";
}

function hasValidRecipeBasics(recipe: Recipe) {
  return Boolean(recipe.name.trim()) && Number.isFinite(recipe.calories) && recipe.calories > 0;
}

function RecipeNameField({
  name,
  invalid,
  onChange,
}: {
  name: string;
  invalid: boolean;
  onChange: (name: string) => void;
}) {
  return (
    <div>
      <Field label="Nombre">
        <input
          value={name}
          aria-invalid={invalid || undefined}
          onChange={(event) => onChange(event.target.value)}
        />
      </Field>
      {invalid && <p className="field-error">Introduce un nombre para la receta.</p>}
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

function RecipeFormActions({
  editingRecipeId,
  selectedDraft,
  onSubmit,
  onCancelEdit,
}: {
  editingRecipeId?: string | null;
  selectedDraft: string | null;
  onSubmit: () => void;
  onCancelEdit?: () => void;
}) {
  return (
    <div className="toolbar-actions">
      <button className="primary" onClick={onSubmit}>{submitButtonLabel(editingRecipeId, selectedDraft)}</button>
      {editingRecipeId && onCancelEdit && (
        <button type="button" className="secondary" onClick={onCancelEdit}>Cancelar edición</button>
      )}
    </div>
  );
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
  const [touched, setTouched] = useState(false);
  const nameInvalid = touched && !recipe.name.trim();
  const caloriesInvalid = touched && (!Number.isFinite(recipe.calories) || recipe.calories <= 0);
  const handleSubmit = () => {
    setTouched(!hasValidRecipeBasics(recipe));
    addRecipe();
  };
  return (
    <section className="card">
      <h2>{editingRecipeId ? "Editar receta" : "Nueva receta"}</h2>
      <div className="form-grid three">
        <RecipeNameField name={recipe.name} invalid={nameInvalid} onChange={(name) => setRecipe({ ...recipe, name })} />
        <Field label="Comida"><select value={recipe.meal} onChange={(event) => setRecipe({ ...recipe, meal: event.target.value as Meal })}><option>Desayuno</option><option>Comida</option><option>Cena</option><option>Tentempié</option></select></Field>
        <NumberField
          label="Energía por ración (kcal)"
          value={recipe.calories}
          invalid={caloriesInvalid}
          errorMessage="Introduce una energía mayor que 0 kcal."
          onChange={(value) => setRecipe({ ...recipe, calories: value })}
        />
        <NumberField label="Proteínas por ración (g)" value={recipe.protein} allowZero onChange={(value) => setRecipe({ ...recipe, protein: value })} />
        <NumberField label="Carbohidratos por ración (g)" value={recipe.carbs} allowZero onChange={(value) => setRecipe({ ...recipe, carbs: value })} />
        <NumberField label="Grasas por ración (g)" value={recipe.fat} allowZero onChange={(value) => setRecipe({ ...recipe, fat: value })} />
        <RecipeSodiumField sodiumMg={recipe.sodiumMg} onChange={(sodiumMg) => setRecipe({ ...recipe, sodiumMg })} />
      </div>
      <p className="help">Usa sodio total de todos los ingredientes y la sal añadida, por ración. Un valor desconocido debe quedar vacío; 0 solo si se ha verificado. Si solo conoces la sal en gramos, 1 g de sal equivale aproximadamente a 400 mg de sodio.</p>
      <RecipeAdvancedSection recipe={recipe} setRecipe={setRecipe} />
      <div className="subheading">INGREDIENTES Y CANTIDAD POR RACIÓN</div>
      {products.length === 0 && <p className="help">Al guardar la receta buscaremos cada ingrediente en Mercadona; podrás elegir el producto adecuado.</p>}
      <IngredientRows products={products} recipe={recipe} setRecipe={setRecipe} />
      {selectedDraft && <label className="review-check"><input type="checkbox" checked={reviewConfirmed} onChange={(event) => setReviewConfirmed(event.target.checked)} /><span>He contrastado el documento original, el número de raciones, todos los ingredientes y los valores por ración.</span></label>}
      <RecipeFormActions editingRecipeId={editingRecipeId} selectedDraft={selectedDraft} onSubmit={handleSubmit} onCancelEdit={onCancelEdit} />
    </section>
  );
}
