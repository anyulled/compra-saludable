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
};

export default function RecipesPanel(props: Props) {
  const { data, recipe, setRecipe, importing, importProgress, importJobs, uploadPdf, selectedDraft, setSelectedDraft, suggestions, preview, setPreview, openingDocument, openDocument, setMessage, setPageStatus, reviewDraft, reviewConfirmed, setReviewConfirmed, addRecipe, updateRecipe, chooseIngredientProduct, retryIngredientSearch, resetRecipes } = props;
  const hasResetData = data.recipes.length > 0 || Boolean(data.drafts?.length);
  const openManualByDefault = Boolean(selectedDraft || data.recipes.length === 0 || suggestions);
  return (
    <>
      <div className="eyebrow muted">RECETARIO</div>
      <h1 className="page-title">Vuestras <em>recetas.</em></h1>
      <p className="intro">
        {data.recipes.length > 0
          ? `${data.recipes.length} recetas listas para planificar. Buscad por nombre o tipo de comida, o abrid las secciones de abajo para añadir más.`
          : "Añadid vuestras primeras recetas o importad un recetario en PDF."}
      </p>
      <IngredientProductResolver recipes={data.recipes} onChoose={chooseIngredientProduct} onRetry={retryIngredientSearch} />
      <DraftOriginalCard drafts={data.drafts || []} selectedDraft={selectedDraft} preview={preview} setPreview={setPreview} openingDocument={openingDocument} openDocument={openDocument} setMessage={setMessage} />
      {suggestions && <RecipeSuggestions suggestions={suggestions} setRecipe={setRecipe} />}
      <details className="disclosure-card" open={openManualByDefault}>
        <summary>Añadir o revisar receta manualmente</summary>
        <div className="disclosure-body">
          <RecipeEntryForm recipe={recipe} setRecipe={setRecipe} products={data.products} selectedDraft={selectedDraft} reviewConfirmed={reviewConfirmed} setReviewConfirmed={setReviewConfirmed} addRecipe={addRecipe} />
        </div>
      </details>
      <details className="disclosure-card" open={importing || importJobs.length > 0 || data.recipes.length === 0}>
        <summary>Importar recetario en PDF</summary>
        <div className="disclosure-body">
          <RecipeImportCard importing={importing} progress={importProgress} jobs={importJobs} upload={uploadPdf} />
        </div>
      </details>
      <DraftReviewList drafts={data.drafts || []} recipes={data.recipes} selectedDraft={selectedDraft} review={reviewDraft} setStatus={setPageStatus} setSelectedDraft={setSelectedDraft} />
      <SavedRecipesList recipes={data.recipes} update={updateRecipe} />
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
