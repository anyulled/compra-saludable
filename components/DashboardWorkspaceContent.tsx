import { AlertCircle, AlertTriangle, CheckCircle2, Info, Leaf, X } from "lucide-react";
import { Button } from "./ui/button";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";
import Library from "./Library";
import MenuPlanningPanel from "./MenuPlanningPanel";
import Profiles from "./Profiles";
import ProductsPanel from "./ProductsPanel";
import RecipesPanel, { SwitchConfirmBanner } from "./RecipesPanel";
import ShoppingPanel from "./ShoppingPanel";
import WellnessHome from "./WellnessHome";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import { inferNoticeTone } from "../lib/dashboard-state.mjs";
import type { DashboardTab } from "./DashboardLayout";
import type { Meal, OptimizationOptions, Product, Recipe, RecipeDraft, State } from "../lib/types";
import type { BatchProductAssignment } from "./IngredientProductResolver";
import type { PdfImportJobView } from "./RecipeReviewPanels";

type PageStatus = NonNullable<RecipeDraft["status"]>;
type Preview = { filename: string; url: string; documentId?: string } | null;
type NoticeTone = "error" | "warning" | "success" | "info";
type SubviewOption = { id: DashboardTab; label: string };

const RECIPE_SUBVIEWS: SubviewOption[] = [
  { id: "Recetas", label: "Catálogo" },
  { id: "Biblioteca", label: "Archivos y progreso" },
];

const SETTINGS_SUBVIEWS: SubviewOption[] = [
  { id: "Perfiles", label: "Perfiles" },
  { id: "Productos", label: "Productos y despensa" },
];

type Props = {
  data: State;
  tab: DashboardTab;
  setTab: (tab: DashboardTab) => void;
  storageStatus: string;
  message: string;
  noticeTone?: NoticeTone;
  setMessage: (message: string) => void;
  onNoticeMouseEnter?: () => void;
  onNoticeMouseLeave?: () => void;
  onNoticeFocus?: () => void;
  onNoticeBlur?: () => void;
  undoMessage?: string;
  undoSeconds?: number;
  onUndo?: () => void;
  undoLabel?: string;
  onDismissUndo?: () => void;
  onUndoMouseEnter?: () => void;
  onUndoMouseLeave?: () => void;
  onUndoFocus?: () => void;
  onUndoBlur?: () => void;
  legacyCopy: string | null;
  legacyWarning: string;
  downloadLegacy: () => void;
  updateProfile: (index: number, patch: Partial<State["profiles"][number]>) => void;
  product: Product;
  setProduct: (product: Product) => void;
  mercadonaInput: string;
  setMercadonaInput: (value: string) => void;
  mercadonaBusy: boolean;
  lookupError?: string;
  lookupMercadona: () => void;
  addProduct: () => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct?: (product: Product) => void;
  recipe: Recipe;
  setRecipe: React.Dispatch<React.SetStateAction<Recipe>>;
  editingRecipeId?: string | null;
  recipeEditorDirty?: boolean;
  onEditRecipe?: (recipe: Recipe) => void;
  onConfirmSodium?: (recipe: Recipe) => void;
  onCancelEdit?: () => void;
  onCancelReview?: () => void;
  onReturnToLibrary?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  recipeResetToken?: number;
  pendingSwitchAction?: { label: string; run: () => void } | null;
  onConfirmSwitch?: () => void;
  onCancelSwitch?: () => void;
  onDeleteRecipe?: (recipe: Recipe) => void;
  onRestoreUnlinked?: () => void;
  onRestoreIngredient?: (recipe: Recipe, ingredientIndex: number) => void;
  onRestoreMatching?: (name: string, unit: string) => void;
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
  setPageStatus: (draft: RecipeDraft, status: PageStatus) => void;
  reviewDraft: (draft: RecipeDraft) => void;
  reviewConfirmed: boolean;
  setReviewConfirmed: (value: boolean) => void;
  addRecipe: () => void;
  updateRecipe: (id: string, patch: Partial<Recipe>) => void;
  chooseIngredientProduct: (recipe: Recipe, ingredientIndex: number, product: Product) => void;
  onChooseBatch?: (assignments: BatchProductAssignment[]) => void;
  retryIngredientSearch: (recipe: Recipe, ingredientIndex: number) => void;
  onSearchQuery?: (recipe: Recipe, ingredientIndex: number, queryText?: string) => void;
  ready: boolean;
  busy: boolean;
  calcStatus?: string;
  calcSeconds?: number;
  onCancelGenerate?: () => void;
  stale: boolean;
  dirty: boolean;
  generate: () => void;
  updateOptimizationOptions: (patch: Partial<OptimizationOptions>) => void;
  updateLock: (day: number, meal: Meal, recipeId: string | null) => void;
  discardPendingLocks?: () => void;
  confirmPlan: () => void;
  total: number;
  checkShoppingItem: (id: string, checked: boolean) => void;
  onUncheckAll?: () => void;
  approveDocument: (documentId: string) => void;
  unapproveDocument?: (documentId: string) => void;
  resetRecipes: () => void;
};

function NoticeIcon({ tone }: { tone: NoticeTone }) {
  if (tone === "error") return <AlertCircle size={18} />;
  if (tone === "warning") return <AlertTriangle size={18} />;
  if (tone === "success") return <CheckCircle2 size={18} />;
  return <Info size={18} />;
}

function SubviewTabs({ label, options, tab, setTab }: {
  label: string;
  options: SubviewOption[];
  tab: DashboardTab;
  setTab: (tab: DashboardTab) => void;
}) {
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => setTab(value as DashboardTab)}
      className="subview-tabs"
    >
      <TabsList aria-label={label}>
        {options.map((option) => (
          <TabsTrigger
            key={option.id}
            value={option.id}
          >
            {option.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

function UndoToastBanner({
  undoMessage,
  undoSeconds,
  onUndo,
  undoLabel,
  onDismissUndo,
  onUndoMouseEnter,
  onUndoMouseLeave,
  onUndoFocus,
  onUndoBlur,
}: Pick<
  Props,
  | "undoMessage"
  | "undoSeconds"
  | "onUndo"
  | "undoLabel"
  | "onDismissUndo"
  | "onUndoMouseEnter"
  | "onUndoMouseLeave"
  | "onUndoFocus"
  | "onUndoBlur"
>) {
  if (!onUndo || !undoMessage) return null;
  return (
    <div
      className="undo-toast"
      onMouseEnter={onUndoMouseEnter}
      onMouseLeave={onUndoMouseLeave}
      onFocus={onUndoFocus}
      onBlur={onUndoBlur}
    >
      <Info size={16} aria-hidden="true" />
      <span role="status" aria-live="polite">{undoMessage}</span>
      {undoSeconds !== undefined && (
        <span className="undo-countdown" aria-hidden="true">{undoSeconds} s</span>
      )}
      <Button variant="secondary" size="sm" className="undo-toast-action" onClick={onUndo}>
        {undoLabel || "Deshacer"}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="undo-toast-close"
        onClick={() => onDismissUndo?.()}
        aria-label="Cerrar aviso"
      >
        <X size={16} aria-hidden="true" />
      </Button>
    </div>
  );
}

function LegacyCopyWarning({ legacyCopy, legacyWarning, downloadLegacy }: Pick<Props, "legacyCopy" | "legacyWarning" | "downloadLegacy">) {
  if (!legacyCopy && !legacyWarning) return null;
  const legacyText = legacyWarning || "Hay una copia anterior en este navegador distinta del espacio compartido actual. No se ha sobrescrito ni importado automáticamente; descargadla en JSON si queréis conservar un respaldo antes de ignorarla.";
  return (
    <div className="warning" role="alert">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>
        {legacyText}{" "}
        {legacyCopy && (
          <Button variant="link" className="text-button" onClick={downloadLegacy}>
            Descargar copia anterior
          </Button>
        )}
      </span>
    </div>
  );
}

function WorkspaceNotices(
  props: Pick<
    Props,
    | "message"
    | "noticeTone"
    | "setMessage"
    | "onNoticeMouseEnter"
    | "onNoticeMouseLeave"
    | "onNoticeFocus"
    | "onNoticeBlur"
    | "undoMessage"
    | "undoSeconds"
    | "onUndo"
    | "undoLabel"
    | "onDismissUndo"
    | "onUndoMouseEnter"
    | "onUndoMouseLeave"
    | "onUndoFocus"
    | "onUndoBlur"
    | "legacyCopy"
    | "legacyWarning"
    | "downloadLegacy"
  >,
) {
  const { message, noticeTone, setMessage, legacyCopy, legacyWarning, downloadLegacy } = props;
  const tone = noticeTone ?? (inferNoticeTone(message) as NoticeTone);
  const role = tone === "error" || tone === "warning" ? "alert" : "status";
  const hasToast = Boolean(message || (props.onUndo && props.undoMessage));
  return (
    <>
      <LegacyCopyWarning legacyCopy={legacyCopy} legacyWarning={legacyWarning} downloadLegacy={downloadLegacy} />
      {hasToast && (
        <div className="toast-stack">
          {message && (
            <div
              className={`notice notice-${tone}`}
              role={role}
              onMouseEnter={props.onNoticeMouseEnter}
              onMouseLeave={props.onNoticeMouseLeave}
              onFocus={props.onNoticeFocus}
              onBlur={props.onNoticeBlur}
            >
              <NoticeIcon tone={tone} />
              <span>{message}</span>
              <Button variant="ghost" size="icon" onClick={() => setMessage("")} aria-label="Cerrar">
                <X size={16} aria-hidden="true" />
              </Button>
            </div>
          )}
          <UndoToastBanner
            undoMessage={props.undoMessage}
            undoSeconds={props.undoSeconds}
            onUndo={props.onUndo}
            undoLabel={props.undoLabel}
            onDismissUndo={props.onDismissUndo}
            onUndoMouseEnter={props.onUndoMouseEnter}
            onUndoMouseLeave={props.onUndoMouseLeave}
            onUndoFocus={props.onUndoFocus}
            onUndoBlur={props.onUndoBlur}
          />
        </div>
      )}
    </>
  );
}

function ActiveTabHeader({ tab, setTab }: { tab: DashboardTab; setTab: (tab: DashboardTab) => void }) {
  if (tab === "Recetas" || tab === "Biblioteca") {
    return <SubviewTabs label="Secciones de recetas" options={RECIPE_SUBVIEWS} tab={tab} setTab={setTab} />;
  }
  if (tab === "Perfiles" || tab === "Productos") {
    return <SubviewTabs label="Secciones de ajustes" options={SETTINGS_SUBVIEWS} tab={tab} setTab={setTab} />;
  }
  return null;
}

function ActiveTabView(props: Props) {
  const { data, tab } = props;
  switch (tab) {
    case "Inicio":
      return <WellnessHome navigate={props.setTab} data={data} stale={props.stale} dirty={props.dirty} />;
    case "Perfiles":
      return <Profiles profiles={data.profiles} update={props.updateProfile} />;
    case "Productos":
      return <ProductsPanel products={data.products} product={props.product} setProduct={props.setProduct} query={props.mercadonaInput} setQuery={props.setMercadonaInput} busy={props.mercadonaBusy} lookupError={props.lookupError} onLookup={props.lookupMercadona} onAdd={props.addProduct} onUpdate={props.updateProduct} onDelete={props.deleteProduct} />;
    case "Recetas":
      return <RecipesPanel data={data} recipe={props.recipe} setRecipe={props.setRecipe} editingRecipeId={props.editingRecipeId} recipeEditorDirty={props.recipeEditorDirty} onEditRecipe={props.onEditRecipe} onConfirmSodium={props.onConfirmSodium} onCancelEdit={props.onCancelEdit} onCancelReview={props.onCancelReview} onDirtyChange={props.onDirtyChange} resetToken={props.recipeResetToken} pendingSwitchAction={props.pendingSwitchAction} onConfirmSwitch={props.onConfirmSwitch} onCancelSwitch={props.onCancelSwitch} onDeleteRecipe={props.onDeleteRecipe} onRestoreUnlinked={props.onRestoreUnlinked} onRestoreIngredient={props.onRestoreIngredient} onRestoreMatching={props.onRestoreMatching} importing={props.importing} importProgress={props.importProgress} importJobs={props.importJobs} uploadPdf={props.uploadPdf} selectedDraft={props.selectedDraft} setSelectedDraft={props.setSelectedDraft} selectedPage={props.selectedPage} suggestions={props.suggestions} preview={props.preview} setPreview={props.setPreview} openingDocument={props.openingDocument} openDocument={props.openDocument} setMessage={props.setMessage} setPageStatus={props.setPageStatus} reviewDraft={props.reviewDraft} reviewConfirmed={props.reviewConfirmed} setReviewConfirmed={props.setReviewConfirmed} addRecipe={props.addRecipe} updateRecipe={props.updateRecipe} chooseIngredientProduct={props.chooseIngredientProduct} onChooseBatch={props.onChooseBatch} retryIngredientSearch={props.retryIngredientSearch} onSearchQuery={props.onSearchQuery} onGoToLibrary={() => props.setTab("Biblioteca")} onReturnToLibrary={props.onReturnToLibrary} resetRecipes={props.resetRecipes} />;
    case "Menú":
      return <MenuPlanningPanel data={data} ready={props.ready} busy={props.busy} calcStatus={props.calcStatus} calcSeconds={props.calcSeconds} onCancel={props.onCancelGenerate} stale={props.stale} dirty={props.dirty} onGenerate={props.generate} onUpdateOptions={props.updateOptimizationOptions} onUpdateLock={props.updateLock} onDiscardPending={props.discardPendingLocks} onConfirm={props.confirmPlan} onNavigate={props.setTab} />;
    case "Compra":
      return <ShoppingPanel data={data} stale={props.stale} dirty={props.dirty} total={props.total} onCheck={props.checkShoppingItem} onUncheckAll={props.onUncheckAll} onGoToMenu={() => props.setTab("Menú")} onGoToRecipes={() => props.setTab("Recetas")} />;
    case "Biblioteca":
      return (
        <>
          <SwitchConfirmBanner
            pendingSwitchAction={props.pendingSwitchAction}
            onConfirmSwitch={props.onConfirmSwitch}
            onCancelSwitch={props.onCancelSwitch}
          />
          <Library data={data} review={props.reviewDraft} approveDocument={props.approveDocument} unapproveDocument={props.unapproveDocument} onGoToCatalog={() => props.setTab("Recetas")} importing={props.importing} importProgress={props.importProgress} importJobs={props.importJobs} uploadPdf={props.uploadPdf} selectedDraft={props.selectedDraft} setSelectedDraft={props.setSelectedDraft} setPageStatus={props.setPageStatus} />
        </>
      );
  }
}

function ActiveTabContent(props: Props) {
  return (
    <>
      <ActiveTabHeader tab={props.tab} setTab={props.setTab} />
      <ActiveTabView {...props} />
    </>
  );
}

export default function DashboardWorkspaceContent(props: Props) {
  return (
    <div className="content">
      <WorkspaceNotices
        message={props.message}
        noticeTone={props.noticeTone}
        setMessage={props.setMessage}
        onNoticeMouseEnter={props.onNoticeMouseEnter}
        onNoticeMouseLeave={props.onNoticeMouseLeave}
        onNoticeFocus={props.onNoticeFocus}
        onNoticeBlur={props.onNoticeBlur}
        undoMessage={props.undoMessage}
        undoSeconds={props.undoSeconds}
        onUndo={props.onUndo}
        undoLabel={props.undoLabel}
        onDismissUndo={props.onDismissUndo}
        onUndoMouseEnter={props.onUndoMouseEnter}
        onUndoMouseLeave={props.onUndoMouseLeave}
        onUndoFocus={props.onUndoFocus}
        onUndoBlur={props.onUndoBlur}
        legacyCopy={props.legacyCopy}
        legacyWarning={props.legacyWarning}
        downloadLegacy={props.downloadLegacy}
      />
      <ActiveTabContent {...props} />
      <footer>HECHO CON CARIÑO PARA VUESTRA MESA <Leaf size={16} aria-hidden="true" /> &nbsp; Mercadona · CP 08191</footer>
    </div>
  );
}
