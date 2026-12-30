import { RotateCcw } from "lucide-react";
import { pageStatus } from "../lib/import-status.mjs";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import type { Product, Recipe, RecipeDraft, State } from "../lib/types";
import RecipeEntryForm from "./RecipeEntryForm";
import RecipeSuggestions from "./RecipeSuggestions";
import SavedRecipesList from "./SavedRecipesList";
import IngredientProductResolver, { type BatchProductAssignment } from "./IngredientProductResolver";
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
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void;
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

function importSectionSummary(draftCount: number, pendingCount: number) {
  if (draftCount === 0) return "Importar recetario en PDF";
  if (pendingCount > 0) return `Importar recetario en PDF y borradores (${pendingCount} pendientes)`;
  return `Importar recetario en PDF y borradores (${draftCount} páginas)`;
}

function pendingDraftCountOf(drafts: RecipeDraft[]) {
  return drafts.filter((draft) => {
    const status = pageStatus(draft);
    return status !== "reviewed" && status !== "discarded";
  }).length;
}

function ImportSection({ drafts, recipes, importing, importProgress, importJobs, uploadPdf, selectedDraft, setSelectedDraft, reviewDraft, setPageStatus, defaultOpen }: {
  drafts: RecipeDraft[];
  recipes: State["recipes"];
  importing: boolean;
  importProgress: string;
  importJobs: Props["importJobs"];
  uploadPdf: Props["uploadPdf"];
  selectedDraft: string | null;
  setSelectedDraft: (id: string | null) => void;
  reviewDraft: (draft: RecipeDraft) => void;
  setPageStatus: Props["setPageStatus"];
  defaultOpen: boolean;
}) {
  const pendingCount = pendingDraftCountOf(drafts);
  return (
    <details className="disclosure-card" open={defaultOpen}>
      <summary>{importSectionSummary(drafts.length, pendingCount)}</summary>
      <div className="disclosure-body">
        <RecipeImportCard importing={importing} progress={importProgress} jobs={importJobs} upload={uploadPdf} />
        <DraftReviewList drafts={drafts} recipes={recipes} selectedDraft={selectedDraft} review={reviewDraft} setStatus={setPageStatus} setSelectedDraft={setSelectedDraft} />
      </div>
    </details>
  );
}

function RecipesResetSection({ hasResetData, resetRecipes }: { hasResetData: boolean; resetRecipes: () => void }) {
  return (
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
  );
}

function ManualEntryDisclosure({ defaultOpen, recipe, setRecipe, products, selectedDraft, reviewConfirmed, setReviewConfirmed, addRecipe, editingRecipeId, onCancelEdit }: {
  defaultOpen: boolean;
  recipe: Recipe;
  setRecipe: (recipe: Recipe) => void;
  products: State["products"];
  selectedDraft: string | null;
  reviewConfirmed: boolean;
  setReviewConfirmed: (confirmed: boolean) => void;
  addRecipe: () => void;
  editingRecipeId?: string | null;
  onCancelEdit?: () => void;
}) {
  return (
    <details className="disclosure-card" open={defaultOpen}>
      <summary>Añadir o revisar receta manualmente</summary>
      <div className="disclosure-body">
        <RecipeEntryForm
          recipe={recipe}
          setRecipe={setRecipe}
          products={products}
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
}

function recipesIntro(recipeCount: number) {
  return recipeCount > 0
    ? `${recipeCount} recetas listas para planificar. Buscad por nombre o tipo de comida, o abrid las secciones de abajo para añadir más.`
    : "Añadid vuestras primeras recetas o importad un recetario en PDF.";
}

function computeRecipesFlags(props: Props) {
  const drafts = props.data.drafts || [];
  const recipeCount = props.data.recipes.length;
  const pendingCount = pendingDraftCountOf(drafts);
  return {
    drafts,
    hasResetData: recipeCount > 0 || drafts.length > 0,
    openManualByDefault: [props.editingRecipeId, props.selectedDraft, recipeCount === 0, props.suggestions].some(Boolean),
    openImportByDefault: [props.importing, props.importJobs.length > 0, recipeCount === 0, pendingCount > 0, props.selectedDraft].some(Boolean),
  };
}

export default function RecipesPanel(props: Props) {
  const { data, recipe, setRecipe, importing, importProgress, importJobs, uploadPdf, selectedDraft, setSelectedDraft, suggestions, preview, setPreview, openingDocument, openDocument, setMessage, setPageStatus, reviewDraft, reviewConfirmed, setReviewConfirmed, addRecipe, updateRecipe, chooseIngredientProduct, onChooseBatch, retryIngredientSearch, resetRecipes, editingRecipeId, onEditRecipe, onCancelEdit, onDeleteRecipe } = props;
  const { drafts, hasResetData, openManualByDefault, openImportByDefault } = computeRecipesFlags(props);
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
    <ManualEntryDisclosure
      defaultOpen={openManualByDefault}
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
  );
  return (
    <>
      <div className="eyebrow muted">RECETARIO</div>
      <h1 className="page-title">Vuestras <em>recetas.</em></h1>
      <p className="intro">{recipesIntro(data.recipes.length)}</p>
      <IngredientProductResolver
        recipes={data.recipes}
        onChoose={chooseIngredientProduct}
        onChooseBatch={onChooseBatch}
        onRetry={retryIngredientSearch}
      />
      <ReviewArea
        split={Boolean(selectedDraft || preview)}
        draftCard={draftCard}
        suggestions={suggestions}
        setRecipe={setRecipe}
        entryCard={entryCard}
      />
      <ImportSection
        drafts={drafts}
        recipes={data.recipes}
        importing={importing}
        importProgress={importProgress}
        importJobs={importJobs}
        uploadPdf={uploadPdf}
        selectedDraft={selectedDraft}
        setSelectedDraft={setSelectedDraft}
        reviewDraft={reviewDraft}
        setPageStatus={setPageStatus}
        defaultOpen={openImportByDefault}
      />
      <SavedRecipesList recipes={data.recipes} update={updateRecipe} onEdit={onEditRecipe} onDelete={onDeleteRecipe} />
      <RecipesResetSection hasResetData={hasResetData} resetRecipes={resetRecipes} />
    </>
  );
}
