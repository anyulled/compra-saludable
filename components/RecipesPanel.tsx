import { RotateCcw } from "lucide-react";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import type { Product, Recipe, RecipeDraft, State } from "../lib/types";
import RecipeEntryForm from "./RecipeEntryForm";
import RecipeSuggestions from "./RecipeSuggestions";
import SavedRecipesList from "./SavedRecipesList";
import IngredientProductResolver from "./IngredientProductResolver";
import {
  DraftOriginalCard,
  DraftReviewList,
  RecipeImportCard,
  RecipePdfPreview,
  PdfImportJobView,
} from "./RecipeReviewPanels";

type PageStatus = NonNullable<RecipeDraft["status"]>;
type Preview = RecipePdfPreview;
type Props = {
  data: State;
  recipe: Recipe;
  setRecipe: React.Dispatch<React.SetStateAction<Recipe>>;
  importing: boolean;
  importProgress: string;
  importJobs: PdfImportJobView[];
  uploadPdf: (files: File[]) => void;
  selectedDraft: string | null;
  setSelectedDraft: (id: string | null) => void;
  selectedPage: RecipeDraft | undefined;
  suggestions: ReturnType<typeof extractRecipe> | null;
  preview: Preview;
  setPreview: (preview: Preview) => void;
  openingDocument: string | null;
  openDocument: (draft: RecipeDraft) => void;
  setMessage: (message: string) => void;
  setPageStatus: (draft: RecipeDraft, status: PageStatus) => void;
  reviewDraft: (draft: RecipeDraft) => void;
  reviewConfirmed: boolean;
  setReviewConfirmed: (value: boolean) => void;
  addRecipe: () => void;
  updateRecipe: (id: string, patch: Partial<Recipe>) => void;
  chooseIngredientProduct: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  retryIngredientSearch: (recipe: Recipe, ingredientIndex: number) => void;
  resetRecipes: () => void;
  editingRecipeId?: string | null;
  onEditRecipe?: (recipe: Recipe) => void;
  onCancelEdit?: () => void;
  onDeleteRecipe?: (recipe: Recipe) => void;
};

function ReviewArea({
  split,
  draftCard,
  suggestions,
  setRecipe,
  entryCard,
}: {
  split: boolean;
  draftCard: React.ReactNode;
  suggestions: ReturnType<typeof extractRecipe> | null;
  setRecipe: React.Dispatch<React.SetStateAction<Recipe>>;
  entryCard: React.ReactNode;
}) {
  const suggestionsCard = suggestions ? <RecipeSuggestions suggestions={suggestions} setRecipe={setRecipe} /> : null;
  if (split) {
    return (
      <div className="review-split">
        <div className="review-split-pdf">{draftCard}</div>
        <div className="review-split-form">
          {suggestionsCard}
          {entryCard}
        </div>
      </div>
    );
  }
  return (
    <>
      {draftCard}
      {suggestionsCard}
      {entryCard}
    </>
  );
}

export default function RecipesPanel(props: Props) {
  const { data, recipe, setRecipe, importing, importProgress, importJobs, uploadPdf, selectedDraft, setSelectedDraft, suggestions, preview, setPreview, openingDocument, openDocument, setMessage, setPageStatus, reviewDraft, reviewConfirmed, setReviewConfirmed, addRecipe, updateRecipe, chooseIngredientProduct, retryIngredientSearch, resetRecipes, editingRecipeId, onEditRecipe, onCancelEdit, onDeleteRecipe } = props;
  const drafts = data.drafts || [];
  const hasResetData = data.recipes.length > 0 || drafts.length > 0;
  const openManualByDefault = Boolean(editingRecipeId || selectedDraft || data.recipes.length === 0 || suggestions);
  const draftCard = (
    <DraftOriginalCard
      drafts={drafts}
      selectedDraft={selectedDraft}
      preview={preview}
      setPreview={setPreview}
      openingDocument={openingDocument}
      openDocument={openDocument}
      setMessage={setMessage}
    />
  );
  const entryCard = (
    <details className="disclosure-card" open={openManualByDefault}>
      <summary>Añadir o revisar receta manualmente</summary>
      <div className="disclosure-body">
        <RecipeEntryForm
          recipe={recipe}
          setRecipe={setRecipe}
          products={data.products}
          selectedDraft={selectedDraft}
          reviewConfirmed={reviewConfirmed}
          setReviewConfirmed={setReviewConfirmed}
          addRecipe={addRecipe}
          editingRecipeId={editingRecipeId}
          onCancelEdit={onCancelEdit}
        />
      </div>
    </details>
  );
  return (
    <>
      <div className="eyebrow muted">RECETARIO</div>
      <h1 className="page-title">Vuestras <em>recetas.</em></h1>
      <p className="intro">
        {data.recipes.length > 0
          ? `${data.recipes.length} recetas listas para planificar. Buscad por nombre o tipo de comida, o abrid las secciones de abajo para añadir más.`
          : "Añadid vuestras primeras recetas o importad un recetario en PDF."}
      </p>
      <p className="help">
        Archivos y progreso (antes Biblioteca) está disponible en las pestañas superiores de esta vista.
      </p>
      <IngredientProductResolver recipes={data.recipes} onChoose={chooseIngredientProduct} onRetry={retryIngredientSearch} />
      <ReviewArea
        split={Boolean(selectedDraft || preview)}
        draftCard={draftCard}
        suggestions={suggestions}
        setRecipe={setRecipe}
        entryCard={entryCard}
      />
      <details className="disclosure-card" open={importing || importJobs.length > 0 || data.recipes.length === 0}>
        <summary>Importar recetario en PDF</summary>
        <div className="disclosure-body">
          <RecipeImportCard importing={importing} progress={importProgress} jobs={importJobs} upload={uploadPdf} />
        </div>
      </details>
      <DraftReviewList drafts={drafts} recipes={data.recipes} selectedDraft={selectedDraft} review={reviewDraft} setStatus={setPageStatus} setSelectedDraft={setSelectedDraft} />
      <SavedRecipesList recipes={data.recipes} update={updateRecipe} onEdit={onEditRecipe} onDelete={onDeleteRecipe} />
      <details className="disclosure-card disclosure-danger">
        <summary>Gestión del recetario (zona delicada)</summary>
        <div className="disclosure-body">
          <p className="help">Esta acción borra todas las recetas guardadas, sus borradores importados, el menú actual y la lista de la compra. Solo conserva los perfiles y los productos.</p>
          <button
            type="button"
            className="secondary danger-button"
            disabled={!hasResetData}
            onClick={resetRecipes}
            title="Eliminar todas las recetas y descartar los borradores importados"
            aria-label="Restablecer recetas"
          >
            <RotateCcw size={16} />
            <span>Restablecer recetas</span>
          </button>
        </div>
      </details>
    </>
  );
}
