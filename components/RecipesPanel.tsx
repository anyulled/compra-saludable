import { useState } from "react";
import { AlertCircle, ArrowLeft, RotateCcw } from "lucide-react";
import { pluralEs } from "../lib/format.mjs";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import type { Product, Recipe, RecipeDraft, State } from "../lib/types";
import RecipeEntryForm from "./RecipeEntryForm";
import RecipeSuggestions from "./RecipeSuggestions";
import SavedRecipesList from "./SavedRecipesList";
import IngredientProductResolver, { type BatchProductAssignment } from "./IngredientProductResolver";
import { DraftOriginalCard, PdfImportJobView, RecipePdfPreview } from "./RecipeReviewPanels";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";

type PageStatus = NonNullable<RecipeDraft["status"]>;
type Preview = RecipePdfPreview;

type Props = {
  data: State;
  recipe: Recipe;
  setRecipe: React.Dispatch<React.SetStateAction<Recipe>>;
  importing?: boolean;
  importProgress?: string;
  importJobs?: PdfImportJobView[];
  uploadPdf?: (files: File[]) => void;
  selectedDraft: string | null;
  setSelectedDraft?: (id: string | null) => void;
  selectedPage: RecipeDraft | undefined;
  suggestions: ReturnType<typeof extractRecipe> | null;
  preview: Preview;
  setPreview: (preview: Preview) => void;
  openingDocument: string | null;
  openDocument: (draft: RecipeDraft) => void;
  setMessage: (message: string) => void;
  setPageStatus?: (draft: RecipeDraft, status: PageStatus) => void;
  reviewDraft?: (draft: RecipeDraft) => void;
  reviewConfirmed: boolean;
  setReviewConfirmed: (value: boolean) => void;
  addRecipe: () => void;
  updateRecipe: (id: string, patch: Partial<Recipe>) => void;
  chooseIngredientProduct: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void;
  retryIngredientSearch: (recipe: Recipe, ingredientIndex: number) => void;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, query: string) => void;
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
  resetRecipes: () => void;
  editingRecipeId?: string | null;
  recipeEditorDirty?: boolean;
  onEditRecipe?: (recipe: Recipe) => void;
  onConfirmSodium?: (recipe: Recipe) => void;
  onCancelEdit?: () => void;
  onCancelReview?: () => void;
  onDeleteRecipe?: (recipe: Recipe) => void;
  onDirtyChange?: (dirty: boolean) => void;
  resetToken?: number;
  pendingSwitchAction?: { label: string } | null;
  onConfirmSwitch?: () => void;
  onCancelSwitch?: () => void;
  onGoToLibrary?: () => void;
  onReturnToLibrary?: () => void;
};

function ReviewArea({
  split,
  draftCard,
  suggestions,
  setRecipe,
  entryCard,
  onReturnToLibrary,
}: {
  split: boolean;
  draftCard: React.ReactNode;
  suggestions: ReturnType<typeof extractRecipe> | null;
  setRecipe: React.Dispatch<React.SetStateAction<Recipe>>;
  entryCard: React.ReactNode;
  onReturnToLibrary?: () => void;
}) {
  const suggestionsCard = suggestions ? <RecipeSuggestions suggestions={suggestions} setRecipe={setRecipe} /> : null;
  if (split) {
    return (
      <>
        {onReturnToLibrary && (
          <div className="mb-3">
            <Button type="button" variant="ghost" size="sm" onClick={onReturnToLibrary}>
              <ArrowLeft size={15} aria-hidden="true" />
              Volver a Archivos y progreso
            </Button>
          </div>
        )}
        <div className="review-split">
          <div className="review-split-pdf">{draftCard}</div>
          <div className="review-split-form">
            {suggestionsCard}
            {entryCard}
          </div>
        </div>
      </>
    );
  }
  return (
    <>
      {suggestionsCard}
      {entryCard}
    </>
  );
}

function RecipesResetSection({ hasResetData, resetRecipes }: { hasResetData: boolean; resetRecipes: () => void }) {
  return (
    <details className="disclosure-card disclosure-danger">
      <summary>Gestión del recetario (zona delicada)</summary>
      <div className="disclosure-body">
        <p className="help">
          Esta acción borra todas las recetas guardadas, sus borradores importados, el menú actual y la lista de la compra. Solo conserva los perfiles y los productos.
        </p>
        <Button
          type="button"
          variant="destructiveOutline"
          disabled={!hasResetData}
          onClick={resetRecipes}
          title="Eliminar todas las recetas y descartar los borradores importados"
          aria-label="Restablecer recetas"
        >
          <RotateCcw size={16} aria-hidden="true" />
          <span>Restablecer recetas</span>
        </Button>
      </div>
    </details>
  );
}

function ManualEntryDisclosure({ defaultOpen, dirty, recipe, setRecipe, products, selectedDraft, reviewConfirmed, setReviewConfirmed, addRecipe, editingRecipeId, onCancelEdit, onCancelReview, onDirtyChange, resetToken }: {
  defaultOpen: boolean;
  dirty?: boolean;
  recipe: Recipe;
  setRecipe: (recipe: Recipe) => void;
  products: State["products"];
  selectedDraft: string | null;
  reviewConfirmed: boolean;
  setReviewConfirmed: (confirmed: boolean) => void;
  addRecipe: () => void;
  editingRecipeId?: string | null;
  onCancelEdit?: () => void;
  onCancelReview?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  resetToken?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [lastDefaultOpen, setLastDefaultOpen] = useState(defaultOpen);
  if (defaultOpen !== lastDefaultOpen) {
    setLastDefaultOpen(defaultOpen);
    if (defaultOpen) setOpen(true);
  }
  const summaryLabel = editingRecipeId ? "Editando receta" : "Añadir o revisar receta manualmente";
  return (
    <details
      className="disclosure-card"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>{summaryLabel}</span>
          {dirty && !open && <Badge variant="warning">Cambios sin guardar</Badge>}
        </span>
      </summary>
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
          onCancelReview={onCancelReview}
          onDirtyChange={onDirtyChange}
          resetToken={resetToken}
        />
      </div>
    </details>
  );
}

export function SwitchConfirmBanner({
  pendingSwitchAction,
  onConfirmSwitch,
  onCancelSwitch,
}: {
  pendingSwitchAction?: { label: string } | null;
  onConfirmSwitch?: () => void;
  onCancelSwitch?: () => void;
}) {
  if (!pendingSwitchAction) return null;
  return (
    <Alert variant="warning" role="alert" className="switch-confirm-banner">
      <AlertCircle size={16} aria-hidden="true" />
      <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
        <span>{`Tenéis cambios sin guardar en la receta actual. ¿Descartarlos para ${pendingSwitchAction.label}?`}</span>
        <div className="toolbar-actions">
          <Button type="button" size="sm" variant="destructiveOutline" onClick={onConfirmSwitch}>
            Descartar y continuar
          </Button>
          <Button type="button" size="sm" variant="secondary" onClick={onCancelSwitch}>
            Seguir editando
          </Button>
        </div>
      </AlertDescription>
    </Alert>
  );
}

function recipesIntro(recipeCount: number) {
  return recipeCount > 0
    ? `${pluralEs(recipeCount, "receta lista", "recetas listas")} para planificar. Buscad por nombre, comida o calidad, o abrid las secciones de abajo para añadir más.`
    : "Añadid vuestras primeras recetas o importad un recetario en PDF desde Archivos y progreso.";
}

export default function RecipesPanel(props: Props) {
  const {
    data,
    recipe,
    setRecipe,
    selectedDraft,
    suggestions,
    preview,
    setPreview,
    openingDocument,
    openDocument,
    setMessage,
    reviewConfirmed,
    setReviewConfirmed,
    addRecipe,
    updateRecipe,
    chooseIngredientProduct,
    onChooseBatch,
    retryIngredientSearch,
    onSearchQuery,
    onRestoreUnlinked,
    onRestoreIngredient,
    resetRecipes,
    editingRecipeId,
    recipeEditorDirty,
    onEditRecipe,
    onConfirmSodium,
    onCancelEdit,
    onCancelReview,
    onDeleteRecipe,
    onDirtyChange,
    resetToken,
    pendingSwitchAction,
    onConfirmSwitch,
    onCancelSwitch,
    onGoToLibrary,
    onReturnToLibrary,
  } = props;
  const drafts = data.drafts || [];
  const recipeCount = data.recipes.length;
  const pendingDraftCount = drafts.filter((draft) => draft.status !== "reviewed" && draft.status !== "discarded").length;
  const activePlanRecipeIds = new Set(data.plan.map((item) => item.recipeId));
  const hasResetData = recipeCount > 0 || drafts.length > 0;
  const openManualByDefault = [editingRecipeId, selectedDraft, recipeCount === 0, suggestions].some(Boolean);
  const split = Boolean(selectedDraft || preview);
  const draftCard = split ? (
    <DraftOriginalCard
      drafts={drafts}
      selectedDraft={selectedDraft}
      preview={preview}
      setPreview={setPreview}
      openingDocument={openingDocument}
      openDocument={openDocument}
      setMessage={setMessage}
    />
  ) : null;
  const entryCard = (
    <ManualEntryDisclosure
      defaultOpen={openManualByDefault}
      dirty={recipeEditorDirty}
      recipe={recipe}
      setRecipe={setRecipe}
      products={data.products}
      selectedDraft={selectedDraft}
      reviewConfirmed={reviewConfirmed}
      setReviewConfirmed={setReviewConfirmed}
      addRecipe={addRecipe}
      editingRecipeId={editingRecipeId}
      onCancelEdit={onCancelEdit}
      onCancelReview={onCancelReview}
      onDirtyChange={onDirtyChange}
      resetToken={resetToken}
    />
  );
  return (
    <>
      <div className="eyebrow muted">RECETARIO</div>
      <h1 className="page-title">Vuestras <em>recetas.</em></h1>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="intro mb-0">{recipesIntro(recipeCount)}</p>
        {recipeCount === 0 && (
          <Button type="button" variant="secondary" onClick={() => onGoToLibrary?.()}>
            {pendingDraftCount > 0
              ? `Revisar ${pluralEs(pendingDraftCount, "página pendiente", "páginas pendientes")} en Archivos y progreso`
              : "Importar PDFs en Archivos y progreso"}
          </Button>
        )}
      </div>
      <IngredientProductResolver
        collapsible
        recipes={data.recipes}
        onChoose={chooseIngredientProduct}
        onChooseBatch={onChooseBatch}
        onRetry={retryIngredientSearch}
        onSearchQuery={onSearchQuery}
        onRestoreUnlinked={onRestoreUnlinked}
        onRestoreIngredient={onRestoreIngredient}
        onRestoreMatching={props.onRestoreMatching}
      />
      <SwitchConfirmBanner
        pendingSwitchAction={pendingSwitchAction}
        onConfirmSwitch={onConfirmSwitch}
        onCancelSwitch={onCancelSwitch}
      />
      <ReviewArea
        split={split}
        draftCard={draftCard}
        suggestions={suggestions}
        setRecipe={setRecipe}
        entryCard={entryCard}
        onReturnToLibrary={onReturnToLibrary ?? onGoToLibrary}
      />
      <SavedRecipesList
        recipes={data.recipes}
        activePlanRecipeIds={activePlanRecipeIds}
        update={updateRecipe}
        onConfirmSodium={onConfirmSodium}
        onEdit={onEditRecipe}
        onDelete={onDeleteRecipe}
      />
      <RecipesResetSection hasResetData={hasResetData} resetRecipes={resetRecipes} />
    </>
  );
}
