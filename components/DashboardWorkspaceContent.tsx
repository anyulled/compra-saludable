import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import Library from "./Library";
import MenuPlanningPanel from "./MenuPlanningPanel";
import Profiles from "./Profiles";
import ProductsPanel from "./ProductsPanel";
import RecipesPanel from "./RecipesPanel";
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
  setMessage: (message: string) => void;
  undoMessage?: string;
  undoSeconds?: number;
  onUndo?: () => void;
  undoLabel?: string;
  onDismissUndo?: () => void;
  legacyCopy: string | null;
  legacyWarning: string;
  downloadLegacy: () => void;
  updateProfile: (index: number, patch: Partial<State["profiles"][number]>) => void;
  product: Product;
  setProduct: (product: Product) => void;
  mercadonaInput: string;
  setMercadonaInput: (value: string) => void;
  mercadonaBusy: boolean;
  lookupMercadona: () => void;
  addProduct: () => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  deleteProduct?: (product: Product) => void;
  recipe: Recipe;
  setRecipe: React.Dispatch<React.SetStateAction<Recipe>>;
  editingRecipeId?: string | null;
  onEditRecipe?: (recipe: Recipe) => void;
  onCancelEdit?: () => void;
  onDeleteRecipe?: (recipe: Recipe) => void;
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
  approveDocument: (documentId: string) => void;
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
    <div className="subview-tabs" role="group" aria-label={label}>
      {options.map((option) => {
        const active = tab === option.id;
        return (
          <button
            key={option.id}
            type="button"
            className={active ? "subview-tab active" : "subview-tab"}
            aria-pressed={active}
            onClick={() => setTab(option.id)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function UndoToastBanner({ undoMessage, undoSeconds, onUndo, undoLabel, onDismissUndo }: Pick<Props, "undoMessage" | "undoSeconds" | "onUndo" | "undoLabel" | "onDismissUndo">) {
  if (!onUndo || !undoMessage) return null;
  return (
    <div className="undo-toast" role="status" aria-live="polite">
      <Info size={16} />
      <span>{undoMessage}</span>
      {undoSeconds !== undefined && <span className="undo-countdown">{undoSeconds} s</span>}
      <button type="button" className="text-button" onClick={onUndo}>{undoLabel || "Deshacer"}</button>
      <button type="button" onClick={() => onDismissUndo?.()} aria-label="Cerrar aviso"><X size={16} /></button>
    </div>
  );
}

function WorkspaceNotices({ message, setMessage, undoMessage, undoSeconds, onUndo, undoLabel, onDismissUndo, legacyCopy, legacyWarning, downloadLegacy }: Pick<Props, "message" | "setMessage" | "undoMessage" | "undoSeconds" | "onUndo" | "undoLabel" | "onDismissUndo" | "legacyCopy" | "legacyWarning" | "downloadLegacy">) {
  const tone = inferNoticeTone(message) as NoticeTone;
  const role = tone === "error" || tone === "warning" ? "alert" : "status";
  return (
    <>
      {(legacyCopy || legacyWarning) && <div className="warning" role="alert"><AlertTriangle size={18} /><span>{legacyWarning || "Hay una copia anterior en este navegador distinta del espacio compartido actual. No se ha sobrescrito ni importado automáticamente."}{" "}{legacyCopy && <button type="button" className="text-button" onClick={downloadLegacy}>Descargar copia anterior</button>}</span></div>}
      {message && (
        <div className={`notice notice-${tone}`} role={role}>
          <NoticeIcon tone={tone} />
          <span>{message}</span>
          <button type="button" onClick={() => setMessage("")} aria-label="Cerrar"><X size={16} /></button>
        </div>
      )}
      <UndoToastBanner
        undoMessage={undoMessage}
        undoSeconds={undoSeconds}
        onUndo={onUndo}
        undoLabel={undoLabel}
        onDismissUndo={onDismissUndo}
      />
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
      return <WellnessHome navigate={props.setTab} data={data} />;
    case "Perfiles":
      return <Profiles profiles={data.profiles} update={props.updateProfile} />;
    case "Productos":
      return <ProductsPanel products={data.products} product={props.product} setProduct={props.setProduct} query={props.mercadonaInput} setQuery={props.setMercadonaInput} busy={props.mercadonaBusy} onLookup={props.lookupMercadona} onAdd={props.addProduct} onUpdate={props.updateProduct} onDelete={props.deleteProduct} />;
    case "Recetas":
      return <RecipesPanel data={data} recipe={props.recipe} setRecipe={props.setRecipe} editingRecipeId={props.editingRecipeId} onEditRecipe={props.onEditRecipe} onCancelEdit={props.onCancelEdit} onDeleteRecipe={props.onDeleteRecipe} importing={props.importing} importProgress={props.importProgress} importJobs={props.importJobs} uploadPdf={props.uploadPdf} selectedDraft={props.selectedDraft} setSelectedDraft={props.setSelectedDraft} selectedPage={props.selectedPage} suggestions={props.suggestions} preview={props.preview} setPreview={props.setPreview} openingDocument={props.openingDocument} openDocument={props.openDocument} setMessage={props.setMessage} setPageStatus={props.setPageStatus} reviewDraft={props.reviewDraft} reviewConfirmed={props.reviewConfirmed} setReviewConfirmed={props.setReviewConfirmed} addRecipe={props.addRecipe} updateRecipe={props.updateRecipe} chooseIngredientProduct={props.chooseIngredientProduct} onChooseBatch={props.onChooseBatch} retryIngredientSearch={props.retryIngredientSearch} resetRecipes={props.resetRecipes} />;
    case "Menú":
      return <MenuPlanningPanel data={data} ready={props.ready} busy={props.busy} calcStatus={props.calcStatus} calcSeconds={props.calcSeconds} onCancel={props.onCancelGenerate} stale={props.stale} dirty={props.dirty} onGenerate={props.generate} onUpdateOptions={props.updateOptimizationOptions} onUpdateLock={props.updateLock} onDiscardPending={props.discardPendingLocks} onConfirm={props.confirmPlan} onNavigate={props.setTab} />;
    case "Compra":
      return <ShoppingPanel data={data} stale={props.stale} dirty={props.dirty} total={props.total} onCheck={props.checkShoppingItem} onGoToMenu={() => props.setTab("Menú")} />;
    case "Biblioteca":
      return <Library data={data} review={props.reviewDraft} approveDocument={props.approveDocument} />;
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
        setMessage={props.setMessage}
        undoMessage={props.undoMessage}
        undoSeconds={props.undoSeconds}
        onUndo={props.onUndo}
        undoLabel={props.undoLabel}
        onDismissUndo={props.onDismissUndo}
        legacyCopy={props.legacyCopy}
        legacyWarning={props.legacyWarning}
        downloadLegacy={props.downloadLegacy}
      />
      <ActiveTabContent {...props} />
      <footer>HECHO CON CARIÑO PARA VUESTRA MESA <span>✳</span> &nbsp; Mercadona · CP 08191</footer>
    </div>
  );
}
