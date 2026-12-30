"use client";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useWorkspace } from "../lib/useWorkspace";
import { runClientOptimize } from "../lib/browser-optimizer";
import DashboardLayout, { type DashboardTab } from "../components/DashboardLayout";
import DashboardWorkspaceContent from "../components/DashboardWorkspaceContent";
import {
  WorkspaceConflictScreen,
  WorkspaceLoadingScreen,
  WorkspaceSetupScreen,
} from "../components/WorkspaceStatusScreens";
import { planBasis } from "../lib/plan-review.mjs";
import { documentKey } from "../lib/import-status.mjs";
import { importPdf } from "../lib/pdf-import";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import { getSupabaseBrowserClient } from "../lib/supabase/browser";
import { mercadonaResultMessage, requireMercadonaPrice } from "../lib/mercadona-lookup.mjs";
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
) {
  if (autoApproved.length === 0) return;
  setProgress("Buscando ingredientes en Mercadona por lotes…");
  const chunks = collectUncachedIngredientQueries(autoApproved, existingRecipes);
  for (const chunk of chunks) {
    try {
      const res = await fetch("/api/mercadona/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queries: chunk }),
      });
      if (res.ok) {
        const { results } = await res.json();
        if (Array.isArray(results)) applyMatches(results);
      }
    } catch {
      return;
    }
  }
}

const id = () => crypto.randomUUID().replaceAll("-", "");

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
  if (result.solutionStatus === "flexible") return "Menú aproximado listo. Revisa las diferencias en el panel.";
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

function trapModalTab(event: KeyboardEvent, container: HTMLElement | null) {
  if (event.key !== "Tab" || !container) return;
  const selector = "button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled])";
  const focusable = Array.from(container.querySelectorAll<HTMLElement>(selector));
  if (focusable.length === 0) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function ResetRecipesModal({ open, recipeCount, draftCount, onCancel, onConfirm }: {
  open: boolean;
  recipeCount: number;
  draftCount: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    cancelRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCancel();
      trapModalTab(event, cardRef.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, onCancel]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        ref={cardRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reset-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="reset-dialog-title">¿Restablecer todo el recetario?</h2>
        <p>
          Se eliminarán {recipeCount} recetas guardadas, {draftCount} borradores importados, el menú actual y la lista de la compra. Los perfiles y productos se conservarán.
        </p>
        <div className="modal-actions">
          <button ref={cancelRef} type="button" className="secondary" onClick={onCancel}>Cancelar</button>
          <button type="button" className="primary danger-button" onClick={onConfirm}>Sí, restablecer</button>
        </div>
      </div>
    </div>
  );
}

function emptyRecipeState(): Recipe {
  return {
    id: "", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0,
    ingredients: [], rating: 3, notes: "", approved: false,
  };
}

async function removeHouseholdDocuments(documentPaths: string[]): Promise<void> {
  if (documentPaths.length === 0) return;
  try {
    const storage = getSupabaseBrowserClient().storage.from("household-documents");
    await storage.remove(documentPaths);
  } catch {
    return;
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
  const [message, setMessage] = useState("");
  const [undoAction, setUndoAction] = useState<{ label: string; message: string; run: () => void } | null>(null);
  const [undoSeconds, setUndoSeconds] = useState(0);
  const startUndo = (next: { label: string; message: string; run: () => void }) => {
    setUndoSeconds(7);
    setUndoAction(next);
  };
  const dismissUndo = () => {
    setUndoAction(null);
    setUndoSeconds(0);
  };
  useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (tab === "Inicio") url.searchParams.delete("tab");
    else url.searchParams.set("tab", tab);
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, [tab]);
  useEffect(() => {
    if (!message) return undefined;
    const tone = inferNoticeTone(message);
    if (tone === "error" || tone === "warning") return undefined;
    const timer = window.setTimeout(() => setMessage(""), 5000);
    return () => window.clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!undoAction) return undefined;
    const tick = window.setInterval(() => setUndoSeconds((s) => Math.max(0, s - 1)), 1000);
    const expire = window.setTimeout(dismissUndo, 7000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(expire);
    };
  }, [undoAction]);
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
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [persistingUpload, setPersistingUpload] = useState(false);
  const [resettingRecipes, setResettingRecipes] = useState(false);
  const [importProgress, setImportProgress] = useState("");
  const [importJobs, setImportJobs] = useState<PdfImportJobView[]>([]);
  const [selectedDraft, setSelectedDraft] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    filename: string;
    url: string;
    documentId?: string;
  } | null>(null);
  const [openingDocument, setOpeningDocument] = useState<string | null>(null);
  const [mercadonaInput, setMercadonaInput] = useState("");
  const [mercadonaBusy, setMercadonaBusy] = useState(false);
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
      if (!response.ok) throw Error(result.error);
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
      setMessage(
        e instanceof Error ? e.message : "No se pudo consultar Mercadona.",
      );
    } finally {
      setMercadonaBusy(false);
    }
  };
  const addProduct = () => {
    if (!product.name.trim() || product.size <= 0 || product.price < 0) {
      setMessage("Introduce nombre, tamaño del envase y un precio válido.");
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
    if (blockedMessage) { setMessage(blockedMessage); return; }
    const notificationsEnabled = await requestBrowserNotificationPermission();
    flushSync(() => setImporting(true));
    setMessage("");
    setImportJobs(files.map((file, index) => ({ id: `${index}-${file.name}`, name: file.name, status: "queued", progress: "" })));
    const updateJob = (index: number, patch: Partial<PdfImportJobView>) => setImportJobs((jobs) => jobs.map((job, jobIndex) => jobIndex === index ? { ...job, ...patch } : job));
    try {
      setImportProgress(`Procesando hasta dos archivos a la vez · ${files.length} en cola.`);
      const results = await runWithConcurrency(files, 2, async (file: File, index: number) => {
        updateJob(index, { status: "processing", progress: "Iniciando PDF y OCR…" });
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
      const allAutoApproved = successful.flatMap((s) => s.autoApprovedRecipes || []);
      const totalApproved = successful.reduce((sum, s) => sum + (s.approvedCount || 0), 0);
      const totalPending = successful.reduce((sum, s) => sum + (s.pendingCount || 0), 0);

      await resolveBatchIngredientsMercadona(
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

      const summary = `${savedCount} de ${files.length} PDF listos para revisar${savedCount ? ` (${successful.map((item) => `${item.filename}: ${item.pages} páginas`).join("; ")})` : ""}.${failures.length ? ` Errores: ${failures.join("; ")}` : ""}`;
      setMessage(summary);
      const notified = savedCount > 0 && notifyBatchReady("Recetarios listos para revisar", `${savedCount} PDF procesados; ${totalApproved} recetas listas.${failures.length ? ` ${failures.length} con errores.` : ""}`);
      if (!notified && !notificationsEnabled) setMessage(`${summary} Activa las notificaciones del navegador para recibir avisos de próximos lotes.`);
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
    setMessage("Recetario aprobado.");
  };
  const openDocument = async (draft: RecipeDraft) => {
    const documentId = draft.storedDocumentId || draft.documentId;
    if (isCurrentPdfPreview(preview, documentId)) return;
    if (!documentId || !draft.documentPath) return;
    if (!isHouseholdPdfPath(draft.documentPath, householdId, documentId)) {
      setMessage("La ruta del documento no corresponde al hogar actual.");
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
      setMessage(error instanceof Error ? error.message : "No se pudo abrir el PDF privado.");
    } finally {
      setOpeningDocument(null);
    }
  };
  const reviewDraft = (draft: RecipeDraft) => {
    if (resettingRecipes) return;
    setEditingRecipeId(null);
    setPageStatus(draft, "reviewing");
    setTab("Recetas");
    setReviewConfirmed(false);
    setSelectedDraft(draft.id);
    void openDocument(draft);
    setRecipe(buildRecipeFromDraft(draft, id()));
    focusRecipeEditor();
  };
  const startEditRecipe = (saved: Recipe) => {
    if (resettingRecipes) return;
    setSelectedDraft(null);
    setReviewConfirmed(false);
    setEditingRecipeId(saved.id);
    setRecipe({
      ...saved,
      ingredients: saved.ingredients.map((ingredient) => ({ ...ingredient })),
      foodGroups: saved.foodGroups ? [...saved.foodGroups] : undefined,
    });
    setTab("Recetas");
    focusRecipeEditor();
  };
  const cancelEditRecipe = () => {
    setEditingRecipeId(null);
    setRecipe(emptyRecipeState());
  };
  const deleteRecipe = (saved: Recipe) => {
    if (resettingRecipes) return;
    const snapshot = dataRef.current;
    setData((state) => removeRecipeById(state, saved.id));
    if (editingRecipeId === saved.id) cancelEditRecipe();
    startUndo({
      label: "Deshacer",
      message: `Receta "${saved.name}" eliminada.`,
      run: () => {
        setData(snapshot);
        dismissUndo();
        setMessage("Receta restaurada.");
      },
    });
  };
  const deleteProduct = (saved: Product) => {
    if (resettingRecipes) return;
    const snapshot = dataRef.current;
    setData((state) => removeProductById(state, saved.id));
    startUndo({
      label: "Deshacer",
      message: `Producto "${saved.name}" eliminado.`,
      run: () => {
        setData(snapshot);
        dismissUndo();
        setMessage("Producto restaurado.");
      },
    });
  };
  const syncRecipeIngredients = async (targetRecipe: Recipe, savedMessage: string, sourceWasSelected: boolean) => {
    const names = [...new Set(targetRecipe.ingredients.filter((i) => !i.productId && i.name?.trim()).map((i) => i.name!.trim()))];
    if (names.length === 0) {
      setMessage(savedMessage);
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
      setMessage(recipeSavedMessage(matches.unresolvedCount, sourceWasSelected));
    } catch (error) {
      setMessage(error instanceof Error ? `Receta guardada. No se pudo completar la búsqueda: ${error.message}` : "Receta guardada, pero no se pudo buscar en Mercadona.");
    }
  };
  const saveEditedRecipe = async () => {
    const validation = recipeValidationMessage(recipe, null, true);
    if (validation) { setMessage(validation); return; }
    const updated: Recipe = { ...recipe, id: editingRecipeId!, approved: true };
    setData((state) => updateFullRecipe(state, updated));
    setEditingRecipeId(null);
    setRecipe(emptyRecipeState());
    await syncRecipeIngredients(updated, `Receta "${updated.name}" actualizada.`, false);
  };
  const addRecipe = async () => {
    if (resettingRecipes) return;
    if (editingRecipeId) {
      await saveEditedRecipe();
      return;
    }
    const validation = recipeValidationMessage(recipe, selectedDraft, reviewConfirmed);
    if (validation) { setMessage(validation); return; }
    const sourceWasSelected = Boolean(selectedDraft);
    const newRecipe: Recipe = approvedRecipe(recipe, id(), selectedDraft);
    setData(appendApprovedRecipe.bind(null, newRecipe, selectedDraft));
    setRecipe(emptyRecipeState());
    setSelectedDraft(null);
    setMessage("Receta revisada y guardada. Buscando sus ingredientes en Mercadona…");
    await syncRecipeIngredients(newRecipe, recipeSavedMessage(0, sourceWasSelected), sourceWasSelected);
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
  const chooseIngredientProduct = (selectedRecipe: Recipe, ingredientIndex: number, chosen: Product) => {
    if (resettingRecipes) return;
    setData(updateChosenIngredient.bind(null, selectedRecipe, ingredientIndex, chosen));
    setMessage(chosen.id ? `Producto ${chosen.name} asociado a ${selectedRecipe.name}.` : `El ingrediente “${selectedRecipe.ingredients[ingredientIndex]?.name || ""}” queda sin asociar.`);
  };
  const chooseIngredientBatch = (assignments: BatchProductAssignment[]) => {
    if (resettingRecipes || !assignments.length) return;
    setData((state) => applyChosenIngredientBatch(assignments, state));
    const count = assignments.length;
    setMessage(count === 1 ? "1 ingrediente asociado automáticamente." : `${count} ingredientes asociados automáticamente.`);
  };
  const retryIngredientSearch = async (selectedRecipe: Recipe, ingredientIndex: number) => {
    const ingredient = selectedRecipe.ingredients[ingredientIndex];
    if (!ingredient?.name) return;
    setMessage(`Buscando ${ingredient.name} en Mercadona…`);
    try {
      const response = await fetch("/api/mercadona/search", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ queries: [ingredient.name] }),
      });
      const payload = await response.json();
      if (!response.ok) throw Error(payload.error || "No se pudo repetir la búsqueda.");
      const options: IngredientProductOption[] = payload.results?.[0]?.products || [];
      const match = matchIngredientOptions(ingredient, options);
      if (match.product) {
        chooseIngredientProduct(selectedRecipe, ingredientIndex, match.product);
      } else {
        updateRecipe(selectedRecipe.id, { ingredients: selectedRecipe.ingredients.map((entry, index) => index === ingredientIndex ? match.ingredient : entry) });
        setMessage(options.length ? `Se encontraron ${options.length} alternativas. Elige la adecuada para ${ingredient.name}.` : `No se encontraron coincidencias para ${ingredient.name}.`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo repetir la búsqueda.");
    }
  };
  const clearRecipeEditorState = () => {
    if (preview) {
      URL.revokeObjectURL(preview.url);
      setPreview(null);
    }
    setSelectedDraft(null);
    setEditingRecipeId(null);
    setReviewConfirmed(false);
    setOpeningDocument(null);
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
      await removeHouseholdDocuments(documentPaths);
      setMessage("Se han restablecido los datos de recetas y borradores.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "No se pudo restablecer el espacio compartido.",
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
          "Los datos cambiaron durante el cálculo. Vuelve a generar el menú.",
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
      setMessage(planResultMessage(result));
    } catch (e) {
      setMessage(generateErrorMessage(e));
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
      importProgress={importProgress}
      storageStatus={storageStatus}
      calcBusy={busy}
      calcStatus={calcStatus}
      calcSeconds={calcSeconds}
      onCancelCalc={cancelGenerate}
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
        setMessage={setMessage}
        undoMessage={undoAction?.message}
        undoSeconds={undoAction ? undoSeconds : undefined}
        onUndo={undoAction?.run}
        undoLabel={undoAction?.label}
        onDismissUndo={dismissUndo}
        legacyCopy={legacyCopy}
        legacyWarning={legacyWarning}
        downloadLegacy={downloadLegacy}
        updateProfile={updateProfile}
        product={product}
        setProduct={setProduct}
        mercadonaInput={mercadonaInput}
        setMercadonaInput={setMercadonaInput}
        mercadonaBusy={mercadonaBusy}
        lookupMercadona={lookupMercadona}
        addProduct={addProduct}
        updateProduct={updateProduct}
        deleteProduct={deleteProduct}
        recipe={recipe}
        setRecipe={setRecipe}
        editingRecipeId={editingRecipeId}
        onEditRecipe={startEditRecipe}
        onCancelEdit={cancelEditRecipe}
        onDeleteRecipe={deleteRecipe}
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
        approveDocument={approveDocument}
        resetRecipes={requestResetRecipes}
      />
    </DashboardLayout>
  );
}
