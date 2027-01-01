"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useWorkspace } from "../lib/useWorkspace";
import { runClientOptimize } from "../lib/browser-optimizer";
import DashboardLayout, { type DashboardTab } from "../components/DashboardLayout";
import DashboardWorkspaceContent from "../components/DashboardWorkspaceContent";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../components/ui/alert-dialog";
import {
  WorkspaceConflictScreen,
  WorkspaceLoadingScreen,
  WorkspaceSetupScreen,
} from "../components/WorkspaceStatusScreens";
import { planBasis } from "../lib/plan-review.mjs";
import { documentKey, pageStatus } from "../lib/import-status.mjs";
import { importPdf } from "../lib/pdf-import";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import { getSupabaseBrowserClient } from "../lib/supabase/browser";
import { mercadonaResultMessage, requireMercadonaPrice } from "../lib/mercadona-lookup.mjs";
import { isEstimatedSodium, pluralEs } from "../lib/format.mjs";
import {
  applyChosenIngredientBatch,
  clearPendingPlanLocks,
  collectDraftDocumentPaths,
  inferNoticeTone,
  pdfFailureMessages,
  profileObjectivesComplete,
  removeProductById,
  removeRecipeById,
  resetRecipesState,
  restoreDeletedProduct,
  restoreDeletedRecipe,
  restoreMatchingIngredient,
  restoreSingleIngredient,
  restoreUnlinkedIngredients,
  updateChosenIngredient,
  updateFullRecipe,
  withPlanLock,
  withShoppingCheck,
} from "../lib/dashboard-state.mjs";
import { isCurrentPdfPreview, isHouseholdPdfPath } from "../lib/pdf-preview-state.mjs";
import { notifyBatchReady, pdfImportBlockMessage, requestBrowserNotificationPermission, runWithConcurrency } from "../lib/pdf-batch.mjs";
import type { BatchProductAssignment } from "../components/IngredientProductResolver";
import type { PdfImportJobView } from "../components/RecipeReviewPanels";
import { persistSuccessfulPdfBatch, prepareStoredPdfDrafts } from "../lib/pdf-upload-workflow";
import { matchIngredientOptions, matchRecipeIngredients } from "../lib/recipe-product-match.mjs";
import {
  appendApprovedRecipe,
  applyBatchRecipeMatches,
  applyRecipeMatches,
  approvedRecipe,
  buildRecipeFromDraft,
  collectUncachedIngredientQueries,
  processImportedDraftBatch,
  recipeSavedMessage,
  recipeValidationMessage,
} from "../lib/recipe-workflow.mjs";
import {
  initial,
  type State,
  type Profile,
  type Recipe,
  type IngredientProductOption,
  type Product,
  type Meal,
  type OptimizationOptions,
  type RecipeDraft,
} from "../lib/types";

async function resolveBatchIngredientsMercadona(
  autoApproved: Recipe[],
  existingRecipes: Recipe[],
  setProgress: (p: string) => void,
  applyMatches: (results: Array<{ query: string; products: IngredientProductOption[] }>) => void,
): Promise<{ failedCount: number }> {
  if (autoApproved.length === 0) return { failedCount: 0 };
  setProgress("Buscando ingredientes en Mercadona por lotes…");
  const chunks = collectUncachedIngredientQueries(autoApproved, existingRecipes);
  let failedCount = 0;
  for (const chunk of chunks) {
    try {
      const res = await fetch("/api/mercadona/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queries: chunk }),
      });
      if (!res.ok) {
        failedCount += 1;
        continue;
      }
      const { results } = await res.json();
      if (Array.isArray(results)) applyMatches(results);
    } catch {
      failedCount += 1;
    }
  }
  return { failedCount };
}

const id = () => crypto.randomUUID().replaceAll("-", "");

type NoticeTone = "error" | "warning" | "success" | "info";
type NoticeState = { text: string; tone?: NoticeTone; sticky?: boolean };
type PendingSwitchAction = { label: string; run: () => void } | null;

function collectProductLinks(state: State, productId: string): Array<{ recipeId: string; ingredientIndex: number }> {
  const links: Array<{ recipeId: string; ingredientIndex: number }> = [];
  for (const savedRecipe of state.recipes) {
    savedRecipe.ingredients.forEach((ingredient, ingredientIndex) => {
      if (ingredient.productId === productId) {
        links.push({ recipeId: savedRecipe.id, ingredientIndex });
      }
    });
  }
  return links;
}

function buildPdfImportSummary({
  savedCount,
  totalFiles,
  successful,
  failures,
  totalPending,
  estimatedSodiumCount,
  searchFailuresCount,
}: {
  savedCount: number;
  totalFiles: number;
  successful: Array<{ filename: string; pages: number }>;
  failures: string[];
  totalPending: number;
  estimatedSodiumCount: number;
  searchFailuresCount: number;
}) {
  const details = savedCount
    ? ` (${successful.map((item) => `${item.filename}: ${pluralEs(item.pages, "página", "páginas")}`).join("; ")})`
    : "";
  const extra: string[] = [];
  if (totalPending > 0) extra.push(`${pluralEs(totalPending, "pendiente", "pendientes")} de revisar`);
  if (estimatedSodiumCount > 0) extra.push(`${estimatedSodiumCount} con sodio estimado por confirmar`);
  if (searchFailuresCount > 0) {
    extra.push(`${pluralEs(searchFailuresCount, "lote", "lotes")} de búsqueda en Mercadona sin completar`);
  }
  const extraPart = extra.length ? ` ${extra.join(" · ")}.` : "";
  const failurePart = failures.length ? ` Errores: ${failures.join("; ")}` : "";
  return `${savedCount} de ${totalFiles} PDF listos para revisar${details}.${extraPart}${failurePart}`;
}

function pdfSummaryTone(savedCount: number, failuresCount: number, needsAttention: boolean): NoticeTone {
  if (savedCount === 0 && failuresCount > 0) return "error";
  if (failuresCount > 0 || needsAttention) return "warning";
  return "success";
}

async function fetchMercadonaProductOptions(searchTerm: string): Promise<IngredientProductOption[]> {
  const response = await fetch("/api/mercadona/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ queries: [searchTerm] }),
  });
  const payload = await response.json();
  if (!response.ok) throw Error(payload.error || "No se pudo repetir la búsqueda.");
  return payload.results?.[0]?.products || [];
}

function formatIngredientSearchMessage(ingredientName: string | undefined, searchTerm: string, optionsCount: number) {
  const label = ingredientName || searchTerm;
  if (optionsCount > 0) {
    return `Se encontraron ${pluralEs(optionsCount, "alternativa", "alternativas")}. Elegid la adecuada para ${label}.`;
  }
  return `No se encontraron coincidencias para ${searchTerm}.`;
}

function matchingIngredientKey(name: string | undefined, unit: string | undefined) {
  return `${String(name || "").trim().toLocaleLowerCase("es")}|${unit || "g"}`;
}

function countMatchingUnresolvedRecipes(recipes: Recipe[], targetKey: string) {
  let count = 0;
  for (const savedRecipe of recipes) {
    const hasMatch = savedRecipe.ingredients.some(
      (entry) =>
        !entry.productId &&
        !entry.ignoredForMercadona &&
        matchingIngredientKey(entry.name, entry.unit) === targetKey,
    );
    if (hasMatch) count += 1;
  }
  return count;
}

function formatLinkedProductMessage(productName: string, recipeName: string, affectedCount: number) {
  if (affectedCount > 1) {
    return `Producto ${productName} asociado en ${pluralEs(affectedCount, "receta", "recetas")}.`;
  }
  return `Producto ${productName} asociado a ${recipeName}.`;
}

function formatUnlinkedIngredientMessage(ingredientName: string, affectedCount: number) {
  if (affectedCount > 1) {
    return `El ingrediente “${ingredientName}” queda sin asociar en ${pluralEs(affectedCount, "receta", "recetas")}.`;
  }
  return `El ingrediente “${ingredientName}” queda sin asociar.`;
}

function appendNextPendingDraftNote(message: string, nextDraft: RecipeDraft | undefined) {
  if (!nextDraft) return message;
  return `${message} Siguiente página pendiente: ${nextDraft.filename}, pág. ${nextDraft.page}.`;
}

function savedRecipeNoticeTone(missingSodium: boolean, unresolvedCount: number): NoticeTone {
  return missingSodium || unresolvedCount > 0 ? "warning" : "success";
}

function emptySodiumFallbackMessage(savedMessage: string, missingSodium: boolean) {
  return missingSodium ? `${savedMessage} Falta sodio: no entrará en el menú hasta indicarlo.` : savedMessage;
}

function applyOptionsToMatchingIngredients(
  recipes: Recipe[],
  targetKey: string,
  productOptions: IngredientProductOption[],
) {
  return recipes.map((savedRecipe) => ({
    ...savedRecipe,
    ingredients: savedRecipe.ingredients.map((entry) =>
      !entry.productId &&
      !entry.ignoredForMercadona &&
      matchingIngredientKey(entry.name, entry.unit) === targetKey
        ? { ...entry, productOptions }
        : entry,
    ),
  }));
}

function restoreIngredientKey(recipes: Recipe[], prevRecipes: Recipe[], targetKey: string) {
  const prevMap = new Map(prevRecipes.map((entry) => [entry.id, entry]));
  return recipes.map((entry) => {
    const old = prevMap.get(entry.id);
    if (!old) return entry;
    return {
      ...entry,
      ingredients: entry.ingredients.map((ing, idx) =>
        matchingIngredientKey(ing.name, ing.unit) === targetKey && old.ingredients[idx]
          ? old.ingredients[idx]
          : ing,
      ),
    };
  });
}

function rollbackBatchProducts(
  current: State,
  prevRecipes: Recipe[],
  addedProductIds: Set<string>,
): State {
  const prevRecipeMap = new Map(prevRecipes.map((entry) => [entry.id, entry]));
  const recipes = current.recipes.map((entry) => prevRecipeMap.get(entry.id) ?? entry);
  const stillReferenced = new Set(
    recipes.flatMap((entry) => entry.ingredients.map((ing) => ing.productId).filter(Boolean)),
  );
  const products = current.products.filter(
    (entry) => !addedProductIds.has(entry.id) || stillReferenced.has(entry.id),
  );
  return { ...current, recipes, products };
}

function resolveIngredientSearchTerm(ingredient: Recipe["ingredients"][number] | undefined, queryText?: string) {
  return (queryText ?? ingredient?.name ?? "").trim();
}

function formatSearchErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo repetir la búsqueda.";
}

function resetOverlayLabel(resetting: boolean) {
  return resetting ? "Restableciendo el recetario…" : undefined;
}

function ingredientRestoredNotice(targetRecipe: Recipe, ingredientIndex: number) {
  const ingredientName = targetRecipe.ingredients[ingredientIndex]?.name || "Ingrediente";
  return `${ingredientName} reactivado para revisar.`;
}

function matchingRestoredNotice(name: string) {
  return `${name || "Ingrediente"} reactivado en todas las recetas.`;
}

function finalizePdfBatchNotice({
  savedCount,
  totalFiles,
  successful,
  failures,
  totalApproved,
  totalPending,
  estimatedSodiumCount,
  searchFailuresCount,
  notificationsEnabled,
}: {
  savedCount: number;
  totalFiles: number;
  successful: Array<{ filename: string; pages: number }>;
  failures: string[];
  totalApproved: number;
  totalPending: number;
  estimatedSodiumCount: number;
  searchFailuresCount: number;
  notificationsEnabled: boolean;
}): { message: string; tone: NoticeTone } {
  const summary = buildPdfImportSummary({
    savedCount,
    totalFiles,
    successful,
    failures,
    totalPending,
    estimatedSodiumCount,
    searchFailuresCount,
  });
  const needsAttention = totalPending > 0 || estimatedSodiumCount > 0 || searchFailuresCount > 0;
  const tone = pdfSummaryTone(savedCount, failures.length, needsAttention);
  const failureSuffix = failures.length ? ` ${failures.length} con errores.` : "";
  const notified = savedCount > 0 && notifyBatchReady(
    "Recetarios listos para revisar",
    `${pluralEs(savedCount, "PDF procesado", "PDF procesados")}; ${pluralEs(totalApproved, "receta lista", "recetas listas")}.${failureSuffix}`,
  );
  const canPromptNotifications = typeof Notification !== "undefined" && Notification.permission === "default";
  const message = !notified && !notificationsEnabled && canPromptNotifications
    ? `${summary} Activad las notificaciones del navegador para recibir avisos de próximos lotes.`
    : summary;
  return { message, tone };
}

function generateErrorMessage(error: unknown): string {
  if (error instanceof Error && error.name === "AbortError") return "Cálculo cancelado.";
  return error instanceof Error ? error.message : "No se pudo generar el menú.";
}

const ALLOWED_TABS: DashboardTab[] = ["Inicio", "Perfiles", "Recetas", "Biblioteca", "Productos", "Menú", "Compra"];

function readInitialTab(): DashboardTab {
  if (typeof window === "undefined") return "Inicio";
  const param = new URLSearchParams(window.location.search).get("tab") as DashboardTab | null;
  return param && ALLOWED_TABS.includes(param) ? param : "Inicio";
}

function planResultMessage(result: { solutionStatus?: string }) {
  if (result.solutionStatus === "flexible") return "Menú aproximado listo. Revisad las diferencias en el panel.";
  if (result.solutionStatus === "feasible") return "Menú generado con restricciones verificadas.";
  return "Menú de 14 días generado.";
}

function focusRecipeEditor() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  window.requestAnimationFrame?.(() => {
    const target = document.getElementById("recipe-editor") || document.getElementById("recipe-editor-name");
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
    document.getElementById("recipe-editor-name")?.focus();
  });
}

function ResetRecipesModal({ open, recipeCount, draftCount, onCancel, onConfirm }: {
  open: boolean;
  recipeCount: number;
  draftCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>¿Restablecer todo el recetario?</AlertDialogTitle>
          <AlertDialogDescription>
            Se eliminarán {pluralEs(recipeCount, "receta guardada", "recetas guardadas")}, {pluralEs(draftCount, "borrador importado", "borradores importados")}, el menú actual y la lista de la compra. Los perfiles y productos se conservarán.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Sí, restablecer</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function emptyRecipeState(): Recipe {
  return {
    id: "", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0,
    ingredients: [], rating: 3, notes: "", approved: false,
  };
}

async function removeHouseholdDocuments(documentPaths: string[]): Promise<string | null> {
  if (documentPaths.length === 0) return null;
  try {
    const storage = getSupabaseBrowserClient().storage.from("household-documents");
    const { error } = await storage.remove(documentPaths);
    if (error) {
      return `No se pudieron eliminar ${pluralEs(documentPaths.length, "archivo original", "archivos originales")} del almacenamiento.`;
    }
    return null;
  } catch {
    return `No se pudieron eliminar ${pluralEs(documentPaths.length, "archivo original", "archivos originales")} del almacenamiento.`;
  }
}

function StorageGateScreen(props: {
  storageStatus: string;
  storageError: string;
  legacySeed: State | null;
  legacyCopy: string | null;
  downloadLegacySeed: () => void;
  downloadLegacy: () => void;
  message: string;
  downloadCurrent: () => void;
  retry: () => void;
}) {
  const { storageStatus, storageError, legacySeed, legacyCopy, downloadLegacySeed, downloadLegacy, message, downloadCurrent, retry } = props;
  if (storageStatus === "loading") return <WorkspaceLoadingScreen />;
  if (storageStatus === "setup") return <WorkspaceSetupScreen error={storageError} legacySeed={legacySeed} legacyCopy={legacyCopy} downloadLegacySeed={downloadLegacySeed} downloadLegacy={downloadLegacy} />;
  if (storageStatus === "conflict" || storageStatus === "error") return <WorkspaceConflictScreen error={storageError} message={message} legacyCopy={legacyCopy} status={storageStatus} downloadCurrent={downloadCurrent} downloadLegacy={downloadLegacy} retry={retry} />;
  return null;
}

export default function Dashboard({
  email,
  householdId,
}: {
  email: string;
  householdId: string;
}) {
  const {
    data,
    setData,
    status: storageStatus,
    error: storageError,
    legacySeed,
    legacyCopy,
    legacyWarning,
    retry,
    persistWorkspace,
    downloadCurrent,
    downloadLegacy,
    downloadLegacySeed,
  } = useWorkspace();
  const [tab, setTab] = useState<DashboardTab>(readInitialTab);
  const [busy, setBusy] = useState(false);
  const [calcStatus, setCalcStatus] = useState("");
  const [calcSeconds, setCalcSeconds] = useState(0);
  const calcControllerRef = useRef<AbortController | null>(null);
  const [notice, setNotice] = useState<NoticeState>({ text: "" });
  const [noticePaused, setNoticePaused] = useState(false);
  const message = notice.text;
  const noticeTone = notice.tone;
  const setMessage = (text: string) => {
    setNoticePaused(false);
    setNotice({ text, tone: undefined, sticky: false });
  };
  const notify = (text: string, tone?: NoticeTone, sticky = false) => {
    setNoticePaused(false);
    setNotice({ text, tone, sticky });
  };
  const [undoAction, setUndoAction] = useState<{ label: string; message: string; run: () => void } | null>(null);
  const [undoSeconds, setUndoSeconds] = useState(0);
  const [undoPaused, setUndoPaused] = useState(false);
  const startUndo = (next: { label: string; message: string; run: () => void }) => {
    setUndoPaused(false);
    setUndoSeconds(12);
    setUndoAction(next);
  };
  const dismissUndo = () => {
    setUndoAction(null);
    setUndoSeconds(0);
    setUndoPaused(false);
  };
  const isFirstTabSyncRef = useRef(true);
  const fromPopStateRef = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onPopState = () => {
      fromPopStateRef.current = true;
      setTab(readInitialTab());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (tab === "Inicio") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    const nextUrl = url.pathname + url.search + url.hash;
    if (isFirstTabSyncRef.current || fromPopStateRef.current) {
      isFirstTabSyncRef.current = false;
      fromPopStateRef.current = false;
      window.history.replaceState(null, "", nextUrl);
      return;
    }
    window.history.pushState(null, "", nextUrl);
  }, [tab]);
  useEffect(() => {
    if (!message || noticePaused || notice.sticky) return undefined;
    const tone = noticeTone ?? inferNoticeTone(message);
    if (tone === "error" || tone === "warning") return undefined;
    const timer = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [message, noticeTone, noticePaused, notice.sticky]);
  useEffect(() => {
    if (!undoAction || undoPaused) return undefined;
    if (undoSeconds <= 0) {
      const expire = window.setTimeout(dismissUndo, 0);
      return () => window.clearTimeout(expire);
    }
    const tick = window.setTimeout(() => setUndoSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(tick);
  }, [undoAction, undoPaused, undoSeconds]);
  useEffect(() => {
    if (!busy) return undefined;
    const timer = window.setInterval(() => setCalcSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [recipeEditorDirty, setRecipeEditorDirty] = useState(false);
  const [recipeResetToken, setRecipeResetToken] = useState(0);
  useEffect(() => {
    if (!recipeEditorDirty) return undefined;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [recipeEditorDirty]);
  const [pendingSwitchAction, setPendingSwitchAction] = useState<PendingSwitchAction>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [persistingUpload, setPersistingUpload] = useState(false);
  const [resettingRecipes, setResettingRecipes] = useState(false);
  const [importProgress, setImportProgress] = useState("");
  const [importJobs, setImportJobs] = useState<PdfImportJobView[]>([]);
  const [selectedDraft, setSelectedDraft] = useState<string | null>(null);
  const [draftReviewOrigin, setDraftReviewOrigin] = useState<{
    draftId: string;
    previousStatus: NonNullable<RecipeDraft["status"]>;
    fromLibrary: boolean;
  } | null>(null);
  const [preview, setPreview] = useState<{
    filename: string;
    url: string;
    documentId?: string;
  } | null>(null);
  const [openingDocument, setOpeningDocument] = useState<string | null>(null);
  const [mercadonaInput, setMercadonaInput] = useState("");
  const [mercadonaBusy, setMercadonaBusy] = useState(false);
  const [mercadonaError, setMercadonaError] = useState("");
  const [product, setProduct] = useState<Product>({
    id: "",
    name: "",
    unit: "g",
    size: 0,
    price: 0,
    stock: 0,
    source: "Manual",
  });
  const [recipe, setRecipe] = useState<Recipe>({
    id: "",
    name: "",
    meal: "Comida",
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    ingredients: [],
    rating: 3,
    notes: "",
    approved: false,
  });
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview.url);
    },
    [preview],
  );
  const updateProfile = (i: number, patch: Partial<Profile>) =>
    setData((s) => ({
      ...s,
      profiles: s.profiles.map((p, j) => (j === i ? { ...p, ...patch } : p)),
    }));
  const lookupMercadona = async () => {
    setMercadonaBusy(true);
    setMercadonaError("");
    setMessage("");
    try {
      const response = await fetch("/api/mercadona", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: mercadonaInput }),
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error);
      const result = requireMercadonaPrice(payload);
      setProduct({
        ...product,
        name: result.name,
        price: result.price,
        size: result.size ?? 0,
        unit: result.unit ?? "g",
        source: result.source,
      });
      setMessage(mercadonaResultMessage(result));
    } catch (e) {
      const errorText = e instanceof Error ? e.message : "No se pudo consultar Mercadona.";
      setMercadonaError(errorText);
    } finally {
      setMercadonaBusy(false);
    }
  };
  const addProduct = () => {
    if (!product.name.trim() || product.size <= 0 || product.price <= 0) {
      notify("Indicad nombre, tamaño del envase y precio mayores que 0.", "error");
      return;
    }
    setData((s) => ({
      ...s,
      products: [...s.products, { ...product, id: id() }],
    }));
    setProduct({
      id: "",
      name: "",
      unit: "g",
      size: 0,
      price: 0,
      stock: 0,
      source: "Manual",
    });
    setMessage("Producto añadido.");
  };
  const updateProduct = (productId: string, patch: Partial<Product>) =>
    setData((state) => ({
      ...state,
      products: state.products.map((item) =>
        item.id === productId ? { ...item, ...patch } : item,
      ),
    }));
  const uploadPdf = async (files: File[]) => {
    if (resettingRecipes) return;
    const blockedMessage = pdfImportBlockMessage(files.length, storageStatus);
    if (blockedMessage) { notify(blockedMessage, "error"); return; }
    const notificationsEnabled = await requestBrowserNotificationPermission();
    flushSync(() => setImporting(true));
    setMessage("");
    setImportJobs(files.map((file, index) => ({ id: `${index}-${file.name}`, name: file.name, status: "queued", progress: "" })));
    const updateJob = (index: number, patch: Partial<PdfImportJobView>) => setImportJobs((jobs) => jobs.map((job, jobIndex) => jobIndex === index ? { ...job, ...patch } : job));
    try {
      setImportProgress(`Procesando hasta dos archivos a la vez · ${files.length} en cola.`);
      const results = await runWithConcurrency(files, 2, async (file: File, index: number) => {
        updateJob(index, { status: "processing", progress: "Iniciando PDF y lectura automática…" });
        try {
          const rawDrafts = await importPdf(file, (progress) => updateJob(index, { status: "processing", progress }));
          const batchResult = processImportedDraftBatch({
            drafts: rawDrafts,
            existingRecipes: dataRef.current.recipes,
            createId: id,
          });
          const prepared = prepareStoredPdfDrafts(batchResult.classifiedDrafts, householdId, dataRef.current, batchResult.autoApprovedRecipes);
          return {
            file,
            drafts: prepared.storedDrafts,
            documentPath: prepared.documentPath,
            filename: file.name,
            pages: rawDrafts.length,
            autoApprovedRecipes: batchResult.autoApprovedRecipes,
            approvedCount: batchResult.summary.approvedCount,
            pendingCount: batchResult.summary.pendingCount,
          };
        } catch (error) {
          updateJob(index, { status: "error", progress: error instanceof Error ? error.message : "No se pudo leer el PDF." });
          throw error;
        }
      });
      const successful = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
      const storage = getSupabaseBrowserClient().storage.from("household-documents");
      const batchFailure = await persistSuccessfulPdfBatch({ successful, files, updateJob, setImportProgress, setPersistingUpload, storage, getLatestWorkspace: () => dataRef.current, persist: persistWorkspace });
      const failures = pdfFailureMessages(results, files, batchFailure);
      const savedCount = batchFailure ? 0 : successful.length;
      const allAutoApproved = batchFailure ? [] : successful.flatMap((s) => s.autoApprovedRecipes || []);
      const totalApproved = batchFailure ? 0 : successful.reduce((sum, s) => sum + (s.approvedCount || 0), 0);
      const totalPending = batchFailure ? 0 : successful.reduce((sum, s) => sum + (s.pendingCount || 0), 0);

      const { failedCount: searchFailuresCount } = await resolveBatchIngredientsMercadona(
        allAutoApproved,
        dataRef.current.recipes,
        setImportProgress,
        (searchResults) =>
          setData((currentState) =>
            applyBatchRecipeMatches(
              allAutoApproved.map((r) => r.id),
              searchResults,
              currentState,
            ),
          ),
      );

      const estimatedSodiumCount = allAutoApproved.filter(isEstimatedSodium).length;
      const notice = finalizePdfBatchNotice({
        savedCount,
        totalFiles: files.length,
        successful,
        failures,
        totalApproved,
        totalPending,
        estimatedSodiumCount,
        searchFailuresCount,
        notificationsEnabled,
      });
      notify(notice.message, notice.tone);
    } finally {
      setImportProgress("");
      setImporting(false);
    }
  };
  const setPageStatus = (
    draft: RecipeDraft,
    status: NonNullable<RecipeDraft["status"]>,
  ) => {
    if (resettingRecipes) return;
    setData((s) => ({
      ...s,
      drafts: (s.drafts || []).map((d) =>
        d.id === draft.id ? { ...d, status } : d,
      ),
      approvedDocuments: {
        ...s.approvedDocuments,
        [documentKey(draft)]: false,
      },
    }));
  };
  const approveDocument = (documentId: string) => {
    if (resettingRecipes) return;
    setData((s) => ({
      ...s,
      approvedDocuments: { ...s.approvedDocuments, [documentId]: true },
    }));
    notify("Recetario aprobado.", "success");
  };
  const unapproveDocument = (documentId: string) => {
    if (resettingRecipes) return;
    setData((s) => ({
      ...s,
      approvedDocuments: { ...s.approvedDocuments, [documentId]: false },
    }));
    notify("Aprobación del archivo retirada.", "info");
  };
  const openDocument = async (draft: RecipeDraft) => {
    const documentId = draft.storedDocumentId || draft.documentId;
    if (isCurrentPdfPreview(preview, documentId)) return;
    if (!documentId || !draft.documentPath) return;
    if (!isHouseholdPdfPath(draft.documentPath, householdId, documentId)) {
      notify("La ruta del documento no corresponde al hogar actual.", "error");
      return;
    }
    setOpeningDocument(documentId);
    setMessage("");
    try {
      const { data: blob, error } = await getSupabaseBrowserClient()
        .storage.from("household-documents")
        .download(draft.documentPath);
      if (error || !blob) throw Error("No se pudo abrir el PDF privado.");
      setPreview({
        filename: draft.filename,
        documentId,
        url: URL.createObjectURL(blob),
      });
    } catch (error) {
      notify(error instanceof Error ? error.message : "No se pudo abrir el PDF privado.", "error");
    } finally {
      setOpeningDocument(null);
    }
  };
  const applyReviewDraft = (draft: RecipeDraft) => {
    if (selectedDraft && selectedDraft !== draft.id) {
      revertUntouchedDraftIfPending(selectedDraft);
    }
    const previousStatus = pageStatus(draft);
    setDraftReviewOrigin({
      draftId: draft.id,
      previousStatus,
      fromLibrary: tab === "Biblioteca",
    });
    setEditingRecipeId(null);
    if (previousStatus === "pending") {
      setPageStatus(draft, "reviewing");
    }
    setTab("Recetas");
    setReviewConfirmed(false);
    setRecipeEditorDirty(false);
    setSelectedDraft(draft.id);
    void openDocument(draft);
    setRecipe(buildRecipeFromDraft(draft, id()));
    focusRecipeEditor();
  };
  const applyStartEditRecipe = (saved: Recipe) => {
    revertUntouchedDraftIfPending(selectedDraft);
    setDraftReviewOrigin(null);
    setSelectedDraft(null);
    setReviewConfirmed(false);
    setRecipeEditorDirty(false);
    setEditingRecipeId(saved.id);
    setRecipe({
      ...saved,
      ingredients: saved.ingredients.map((ingredient) => ({ ...ingredient })),
      foodGroups: saved.foodGroups ? [...saved.foodGroups] : undefined,
    });
    setTab("Recetas");
    focusRecipeEditor();
  };
  const guardRecipeSwitch = (label: string, run: () => void) => {
    if (recipeEditorDirty) {
      setPendingSwitchAction({ label, run });
      return;
    }
    run();
  };
  const reviewDraft = (draft: RecipeDraft) => {
    if (resettingRecipes) return;
    const title = extractRecipe(draft.text).title || `página ${draft.page}`;
    guardRecipeSwitch(`revisar "${title}"`, () => applyReviewDraft(draft));
  };
  const startEditRecipe = (saved: Recipe) => {
    if (resettingRecipes) return;
    guardRecipeSwitch(`editar "${saved.name}"`, () => applyStartEditRecipe(saved));
  };
  const confirmPendingSwitch = () => {
    const pending = pendingSwitchAction;
    setPendingSwitchAction(null);
    setRecipeEditorDirty(false);
    pending?.run();
  };
  const cancelPendingSwitch = () => setPendingSwitchAction(null);
  const cancelEditRecipe = () => {
    setEditingRecipeId(null);
    setRecipeEditorDirty(false);
    setRecipeResetToken((n) => n + 1);
    setRecipe(emptyRecipeState());
  };
  const revertUntouchedDraftIfPending = (draftId: string | null) => {
    if (!draftId || !draftReviewOrigin || draftReviewOrigin.draftId !== draftId) return;
    if (draftReviewOrigin.previousStatus !== "pending") return;
    const targetDraft = (dataRef.current.drafts || []).find((d) => d.id === draftId);
    if (targetDraft && pageStatus(targetDraft) === "reviewing") {
      setPageStatus(targetDraft, "pending");
    }
  };
  const resetDraftReview = (navigateToLibrary: boolean) => {
    revertUntouchedDraftIfPending(selectedDraft);
    setDraftReviewOrigin(null);
    if (preview) {
      URL.revokeObjectURL(preview.url);
      setPreview(null);
    }
    setSelectedDraft(null);
    setReviewConfirmed(false);
    setRecipeEditorDirty(false);
    setRecipeResetToken((n) => n + 1);
    setRecipe(emptyRecipeState());
    if (navigateToLibrary) setTab("Biblioteca");
  };
  const cancelDraftReview = () => resetDraftReview(Boolean(draftReviewOrigin?.fromLibrary));
  const returnToLibraryFromReview = () =>
    guardRecipeSwitch("volver a Archivos y progreso", () => resetDraftReview(true));
  const deleteRecipe = (saved: Recipe) => {
    if (resettingRecipes) return;
    const currentRecipe = dataRef.current.recipes.find((item) => item.id === saved.id) || saved;
    const prevLocks = (dataRef.current.planLocks || []).filter((lock) => lock.recipeId === currentRecipe.id);
    const nextAfterDelete = removeRecipeById(dataRef.current, currentRecipe.id);
    const prevPlanFlags = {
      planDirty: Boolean(dataRef.current.planDirty),
      confirmed: Boolean(dataRef.current.confirmed),
      postDeleteLocksKey: JSON.stringify(nextAfterDelete.planLocks || []),
    };
    setData((state) => removeRecipeById(state, currentRecipe.id));
    if (editingRecipeId === currentRecipe.id) cancelEditRecipe();
    startUndo({
      label: "Deshacer",
      message: `Receta "${currentRecipe.name}" eliminada.`,
      run: () => {
        setData((current) => restoreDeletedRecipe(current, currentRecipe, prevLocks, prevPlanFlags));
        dismissUndo();
        notify("Receta restaurada.", "info");
      },
    });
  };
  const deleteProduct = (saved: Product) => {
    if (resettingRecipes) return;
    const currentProduct = dataRef.current.products.find((item) => item.id === saved.id) || saved;
    const affectedLinks = collectProductLinks(dataRef.current, currentProduct.id);
    setData((state) => removeProductById(state, currentProduct.id));
    startUndo({
      label: "Deshacer",
      message: `Producto "${currentProduct.name}" eliminado.`,
      run: () => {
        setData((current) => restoreDeletedProduct(current, currentProduct, affectedLinks));
        dismissUndo();
        setMessage("Producto restaurado.");
      },
    });
  };
  const restoreUnlinked = () => {
    if (resettingRecipes) return;
    setData((state) => restoreUnlinkedIngredients(state));
    notify("Ingredientes ignorados restaurados para revisar.", "info");
  };
  const restoreIngredient = (targetRecipe: Recipe, ingredientIndex: number) => {
    if (resettingRecipes) return;
    setData((state) => restoreSingleIngredient(state, targetRecipe.id, ingredientIndex));
    notify(ingredientRestoredNotice(targetRecipe, ingredientIndex), "info");
  };
  const restoreMatching = (name: string, unit: string) => {
    if (resettingRecipes) return;
    setData((state) => restoreMatchingIngredient(state, name, unit));
    notify(matchingRestoredNotice(name), "info");
  };
  const syncRecipeIngredients = async (
    targetRecipe: Recipe,
    savedMessage: string,
    sourceWasSelected: boolean,
    nextPending?: RecipeDraft,
  ) => {
    const missingSodium = !Number.isFinite(targetRecipe.sodiumMg);
    const names = [...new Set(targetRecipe.ingredients.filter((i) => !i.productId && i.name?.trim()).map((i) => i.name!.trim()))];
    if (names.length === 0) {
      notify(
        appendNextPendingDraftNote(emptySodiumFallbackMessage(savedMessage, missingSodium), nextPending),
        savedRecipeNoticeTone(missingSodium, 0),
      );
      return;
    }
    try {
      const response = await fetch("/api/mercadona/search", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ queries: names }),
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || "No se pudieron buscar los ingredientes en Mercadona.");
      const matches = matchRecipeIngredients(targetRecipe.ingredients, payload.results || []);
      setData(applyRecipeMatches.bind(null, targetRecipe.id, matches));
      notify(
        appendNextPendingDraftNote(recipeSavedMessage(matches.unresolvedCount, sourceWasSelected, missingSodium), nextPending),
        savedRecipeNoticeTone(missingSodium, matches.unresolvedCount),
      );
    } catch (error) {
      notify(error instanceof Error ? `Receta guardada. No se pudo completar la búsqueda: ${error.message}` : "Receta guardada, pero no se pudo buscar en Mercadona.", "warning");
    }
  };
  const saveEditedRecipe = async () => {
    const validation = recipeValidationMessage(recipe, null, true);
    if (validation) { notify(validation, "error"); return; }
    const updated: Recipe = { ...recipe, id: editingRecipeId!, approved: true };
    setData((state) => updateFullRecipe(state, updated));
    setEditingRecipeId(null);
    setRecipeEditorDirty(false);
    setPendingSwitchAction(null);
    setRecipeResetToken((n) => n + 1);
    setRecipe(emptyRecipeState());
    notify("Receta actualizada. Buscando sus ingredientes en Mercadona…", "info", true);
    await syncRecipeIngredients(updated, `Receta "${updated.name}" actualizada.`, false);
  };
  const addRecipe = async () => {
    if (resettingRecipes) return;
    if (editingRecipeId) {
      await saveEditedRecipe();
      return;
    }
    const validation = recipeValidationMessage(recipe, selectedDraft, reviewConfirmed);
    if (validation) { notify(validation, "error"); return; }
    const sourceWasSelected = Boolean(selectedDraft);
    const shouldReturnToLibrary = Boolean(sourceWasSelected && draftReviewOrigin?.fromLibrary);
    const nextPending = sourceWasSelected
      ? (dataRef.current.drafts || []).find((d) => d.id !== selectedDraft && pageStatus(d) === "pending")
      : undefined;
    const newRecipe: Recipe = approvedRecipe(recipe, id(), selectedDraft);
    setData(appendApprovedRecipe.bind(null, newRecipe, selectedDraft));
    setDraftReviewOrigin(null);
    setReviewConfirmed(false);
    setRecipeResetToken((n) => n + 1);
    setRecipe(emptyRecipeState());
    setSelectedDraft(null);
    setRecipeEditorDirty(false);
    setPendingSwitchAction(null);
    if (shouldReturnToLibrary) setTab("Biblioteca");
    notify("Receta revisada y guardada. Buscando sus ingredientes en Mercadona…", "info", true);
    await syncRecipeIngredients(newRecipe, recipeSavedMessage(0, sourceWasSelected, !Number.isFinite(newRecipe.sodiumMg)), sourceWasSelected, nextPending);
  };
  const updateRecipe = (recipeId: string, patch: Partial<Recipe>) => {
    if (resettingRecipes) return;
    setData((state) => ({
      ...state,
      recipes: state.recipes.map((item) =>
        item.id === recipeId ? { ...item, ...patch } : item,
      ),
    }));
  };
  const confirmRecipeSodium = (targetRecipe: Recipe) => {
    if (resettingRecipes) return;
    const prevSodiumEstimated = targetRecipe.sodiumEstimated;
    const prevSource = targetRecipe.nutritionExtrasSource;
    updateRecipe(targetRecipe.id, { sodiumEstimated: false, nutritionExtrasSource: "Confirmado manualmente" });
    startUndo({
      label: "Deshacer",
      message: `Sodio confirmado para "${targetRecipe.name}".`,
      run: () => {
        updateRecipe(targetRecipe.id, { sodiumEstimated: prevSodiumEstimated, nutritionExtrasSource: prevSource });
        dismissUndo();
        notify("Confirmación de sodio deshecha.", "info");
      },
    });
  };
  const chooseIngredientProduct = (selectedRecipe: Recipe, ingredientIndex: number, chosen: Product) => {
    if (resettingRecipes) return;
    const prevRecipes = dataRef.current.recipes;
    const targetIngredient = selectedRecipe.ingredients[ingredientIndex];
    const ingredientName = targetIngredient?.name || "";
    const targetKey = matchingIngredientKey(targetIngredient?.name, targetIngredient?.unit);
    const affectedCount = countMatchingUnresolvedRecipes(prevRecipes, targetKey);
    setData(updateChosenIngredient.bind(null, selectedRecipe, ingredientIndex, chosen));
    if (chosen.id) {
      notify(formatLinkedProductMessage(chosen.name, selectedRecipe.name, affectedCount), "success");
      return;
    }
    startUndo({
      label: "Deshacer",
      message: formatUnlinkedIngredientMessage(ingredientName, affectedCount),
      run: () => {
        setData((current) => ({
          ...current,
          recipes: restoreIngredientKey(current.recipes, prevRecipes, targetKey),
        }));
        dismissUndo();
        notify("Ingrediente reactivado para asociar.", "info");
      },
    });
  };
  const chooseIngredientBatch = (assignments: BatchProductAssignment[]) => {
    if (resettingRecipes || !assignments.length) return;
    const prevRecipes = dataRef.current.recipes;
    const prevProductIds = new Set(dataRef.current.products.map((entry) => entry.id));
    const addedProductIds = new Set(
      assignments.map((item) => item.chosen.id).filter((pid) => pid && !prevProductIds.has(pid)),
    );
    setData((state) => applyChosenIngredientBatch(assignments, state));
    const count = assignments.length;
    const text = count === 1 ? "1 ingrediente asociado automáticamente." : `${count} ingredientes asociados automáticamente.`;
    startUndo({
      label: "Deshacer",
      message: text,
      run: () => {
        setData((current) => rollbackBatchProducts(current, prevRecipes, addedProductIds));
        dismissUndo();
        notify("Asociación automática deshecha.", "info");
      },
    });
  };
  const searchIngredientQuery = async (
    selectedRecipe: Recipe,
    ingredientIndex: number,
    queryText?: string,
  ) => {
    const ingredient = selectedRecipe.ingredients[ingredientIndex];
    const searchTerm = resolveIngredientSearchTerm(ingredient, queryText);
    if (!ingredient || !searchTerm) return;
    setMessage(`Buscando ${searchTerm} en Mercadona…`);
    try {
      const options = await fetchMercadonaProductOptions(searchTerm);
      const match = matchIngredientOptions(ingredient, options);
      const key = matchingIngredientKey(ingredient.name, ingredient.unit);
      const nextOptions = match.ingredient.productOptions || [];
      setData((state) => ({
        ...state,
        recipes: applyOptionsToMatchingIngredients(state.recipes, key, nextOptions),
      }));
      if (match.product) {
        notify(`Se encontró una coincidencia única para ${ingredient.name || searchTerm}. Revisadla y elegidla.`, "info");
        return;
      }
      notify(formatIngredientSearchMessage(ingredient.name, searchTerm, options.length), "info");
    } catch (error) {
      notify(formatSearchErrorMessage(error), "error");
    }
  };
  const retryIngredientSearch = async (selectedRecipe: Recipe, ingredientIndex: number) =>
    searchIngredientQuery(selectedRecipe, ingredientIndex);
  const clearRecipeEditorState = () => {
    if (preview) {
      URL.revokeObjectURL(preview.url);
      setPreview(null);
    }
    setSelectedDraft(null);
    setDraftReviewOrigin(null);
    setEditingRecipeId(null);
    setRecipeEditorDirty(false);
    setPendingSwitchAction(null);
    setReviewConfirmed(false);
    setOpeningDocument(null);
    setRecipeResetToken((n) => n + 1);
    setRecipe(emptyRecipeState());
    setImportJobs([]);
    setImportProgress("");
  };
  const requestResetRecipes = () => {
    if (resettingRecipes) return;
    setResetDialogOpen(true);
  };
  const executeResetRecipes = async () => {
    setResetDialogOpen(false);
    if (resettingRecipes) return;
    setResettingRecipes(true);
    clearRecipeEditorState();
    const documentPaths = collectDraftDocumentPaths(dataRef.current.drafts);
    try {
      await persistWorkspace(resetRecipesState(dataRef.current));
      const storageWarning = await removeHouseholdDocuments(documentPaths);
      if (storageWarning) {
        notify(`Se han restablecido los datos de recetas y borradores. ${storageWarning}`, "warning");
      } else {
        setMessage("Se han restablecido los datos de recetas y borradores.");
      }
    } catch (error) {
      notify(
        error instanceof Error
          ? error.message
          : "No se pudo restablecer el espacio compartido.",
        "error",
      );
    } finally {
      setResettingRecipes(false);
    }
  };
  const cancelGenerate = () => {
    calcControllerRef.current?.abort();
  };
  const generate = async () => {
    const controller = new AbortController();
    calcControllerRef.current = controller;
    setBusy(true);
    setCalcSeconds(0);
    setCalcStatus("Buscando la combinación más económica que reutilice envases…");
    setMessage("");
    const basis = planBasis(data);
    const locks = data.planLocks || [];
    const lockSnapshot = JSON.stringify(locks);
    try {
      const result = await runClientOptimize<{
        plan: State["plan"];
        shopping: State["shopping"];
        leftovers: State["leftovers"];
        solutionStatus?: "optimal" | "feasible" | "flexible";
        gapSummary?: string;
      }>(
        { ...data, locks, flexibleFallback: true },
        (status) => setCalcStatus(status),
        controller.signal,
      );
      if (
        planBasis(dataRef.current) !== basis ||
        JSON.stringify(dataRef.current.planLocks || []) !== lockSnapshot
      )
        throw Error(
          "Los datos cambiaron durante el cálculo. Volved a generar el menú.",
        );
      const notice = result.solutionStatus === "flexible" ? result.gapSummary : undefined;
      setData((s) => ({
        ...s,
        plan: result.plan,
        shopping: result.shopping,
        leftovers: result.leftovers,
        planBasis: basis,
        planNotice: notice,
        planDirty: false,
        confirmed: false,
      }));
      setTab("Menú");
      notify(planResultMessage(result), result.solutionStatus === "flexible" ? "warning" : "success");
    } catch (e) {
      const cancelled = e instanceof Error && e.name === "AbortError";
      notify(generateErrorMessage(e), cancelled ? "info" : "error");
    } finally {
      calcControllerRef.current = null;
      setCalcStatus("");
      setBusy(false);
    }
  };
  const updateLock = (day: number, meal: Meal, recipeId: string | null) =>
    setData((state) => withPlanLock(state, day, meal, recipeId));
  const discardPendingLocks = () =>
    setData((state) => clearPendingPlanLocks(state));
  const updateOptimizationOptions = (patch: Partial<OptimizationOptions>) =>
    setData((state) => ({
      ...state,
      optimizationOptions: { ...state.optimizationOptions, ...patch },
      confirmed: false,
    }));
  const confirmPlan = () => {
    setData((state) => ({ ...state, confirmed: true }));
    setTab("Compra");
  };
  const checkShoppingItem = (itemId: string, checked: boolean) =>
    setData((state) => withShoppingCheck(state, itemId, checked));
  const uncheckAllShopping = () =>
    setData((state) => ({
      ...state,
      shopping: state.shopping.map((item) => (item.checked ? { ...item, checked: false } : item)),
    }));
  const stale =
    data.plan.length > 0 &&
    (!data.planBasis || data.planBasis !== planBasis(data));
  const dirty = !!data.planDirty;
  const ready = data.profiles.every(profileObjectivesComplete);
  const selectedPage = (data.drafts || []).find((d) => d.id === selectedDraft);
  const suggestions = selectedPage
    ? extractRecipe(selectedPage.text, {
        filename: selectedPage.filename,
        pageNumber: selectedPage.page,
        method: selectedPage.method,
      })
    : null;
  const recipeById = (rid: string) => data.recipes.find((r) => r.id === rid);
  const total = data.shopping.reduce((n, p) => n + p.price * p.packages, 0);
  const gateScreen = StorageGateScreen({ storageStatus, storageError, legacySeed, legacyCopy, downloadLegacySeed, downloadLegacy, message, downloadCurrent, retry: () => void retry() });
  if (gateScreen) return gateScreen;
  return (
    <DashboardLayout
      email={email}
      tab={tab}
      onTabChange={setTab}
      data={data}
      downloadCurrent={downloadCurrent}
      importing={importing}
      persistingUpload={persistingUpload}
      blocking={persistingUpload || resettingRecipes}
      blockingLabel={resetOverlayLabel(resettingRecipes)}
      importProgress={importProgress}
      storageStatus={storageStatus}
      calcBusy={busy}
      calcStatus={calcStatus}
      calcSeconds={calcSeconds}
      onCancelCalc={cancelGenerate}
      hasUnsavedRecipe={recipeEditorDirty}
    >
      <ResetRecipesModal
        open={resetDialogOpen}
        recipeCount={data.recipes.length}
        draftCount={data.drafts?.length || 0}
        onCancel={() => setResetDialogOpen(false)}
        onConfirm={() => void executeResetRecipes()}
      />
      <DashboardWorkspaceContent
        data={data}
        tab={tab}
        setTab={setTab}
        storageStatus={storageStatus}
        message={message}
        noticeTone={noticeTone}
        setMessage={setMessage}
        onNoticeMouseEnter={() => setNoticePaused(true)}
        onNoticeMouseLeave={() => setNoticePaused(false)}
        onNoticeFocus={() => setNoticePaused(true)}
        onNoticeBlur={() => setNoticePaused(false)}
        undoMessage={undoAction?.message}
        undoSeconds={undoAction ? undoSeconds : undefined}
        onUndo={undoAction?.run}
        undoLabel={undoAction?.label}
        onDismissUndo={dismissUndo}
        onUndoMouseEnter={() => setUndoPaused(true)}
        onUndoMouseLeave={() => setUndoPaused(false)}
        onUndoFocus={() => setUndoPaused(true)}
        onUndoBlur={() => setUndoPaused(false)}
        legacyCopy={legacyCopy}
        legacyWarning={legacyWarning}
        downloadLegacy={downloadLegacy}
        updateProfile={updateProfile}
        product={product}
        setProduct={setProduct}
        mercadonaInput={mercadonaInput}
        setMercadonaInput={(value) => {
          setMercadonaError("");
          setMercadonaInput(value);
        }}
        mercadonaBusy={mercadonaBusy}
        lookupError={mercadonaError}
        lookupMercadona={lookupMercadona}
        addProduct={addProduct}
        updateProduct={updateProduct}
        deleteProduct={deleteProduct}
        recipe={recipe}
        setRecipe={setRecipe}
        editingRecipeId={editingRecipeId}
        recipeEditorDirty={recipeEditorDirty}
        onEditRecipe={startEditRecipe}
        onConfirmSodium={confirmRecipeSodium}
        onCancelEdit={cancelEditRecipe}
        onCancelReview={cancelDraftReview}
        onReturnToLibrary={returnToLibraryFromReview}
        onDirtyChange={setRecipeEditorDirty}
        recipeResetToken={recipeResetToken}
        pendingSwitchAction={pendingSwitchAction}
        onConfirmSwitch={confirmPendingSwitch}
        onCancelSwitch={cancelPendingSwitch}
        onDeleteRecipe={deleteRecipe}
        onRestoreUnlinked={restoreUnlinked}
        onRestoreIngredient={restoreIngredient}
        onRestoreMatching={restoreMatching}
        importing={importing || resettingRecipes}
        importProgress={importProgress}
        importJobs={importJobs}
        uploadPdf={uploadPdf}
        selectedDraft={selectedDraft}
        setSelectedDraft={setSelectedDraft}
        selectedPage={selectedPage}
        suggestions={suggestions}
        preview={preview}
        setPreview={setPreview}
        openingDocument={openingDocument}
        openDocument={openDocument}
        setPageStatus={setPageStatus}
        reviewDraft={reviewDraft}
        reviewConfirmed={reviewConfirmed}
        setReviewConfirmed={setReviewConfirmed}
        addRecipe={addRecipe}
        updateRecipe={updateRecipe}
        chooseIngredientProduct={chooseIngredientProduct}
        onChooseBatch={chooseIngredientBatch}
        retryIngredientSearch={retryIngredientSearch}
        onSearchQuery={searchIngredientQuery}
        ready={ready}
        busy={busy}
        calcStatus={calcStatus}
        calcSeconds={calcSeconds}
        onCancelGenerate={cancelGenerate}
        stale={stale}
        dirty={dirty}
        generate={generate}
        updateOptimizationOptions={updateOptimizationOptions}
        updateLock={updateLock}
        discardPendingLocks={discardPendingLocks}
        confirmPlan={confirmPlan}
        total={total}
        checkShoppingItem={checkShoppingItem}
        onUncheckAll={uncheckAllShopping}
        approveDocument={approveDocument}
        unapproveDocument={unapproveDocument}
        resetRecipes={requestResetRecipes}
      />
    </DashboardLayout>
  );
}
