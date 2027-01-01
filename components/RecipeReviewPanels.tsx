import { useMemo, useState } from "react";
import { AlertCircle, Upload } from "lucide-react";
import { normalizeForSearch, pluralEs } from "../lib/format.mjs";
import { pageStatus } from "../lib/import-status.mjs";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import { draftStatusLabel } from "../lib/recipe-workflow.mjs";
import type { RecipeDraft, State } from "../lib/types";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

export { draftStatusLabel };

export type RecipePdfPreview = { filename: string; url: string; documentId?: string } | null;
type PageState = NonNullable<RecipeDraft["status"]>;
export type PdfImportJobView = { id: string; name: string; status: "queued" | "processing" | "saving" | "done" | "error"; progress: string };

function importJobStatus(job: PdfImportJobView) {
  switch (job.status) {
    case "done": return "Listo para revisar";
    case "error": return job.progress || "No se pudo importar";
    case "saving": return "Guardando en el espacio compartido…";
    case "processing": return job.progress || "Procesando…";
    default: return "En cola";
  }
}

function extractPdfFiles(fileList: FileList | null): File[] {
  if (!fileList) return [];
  return Array.from(fileList).filter(
    (file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
  );
}

function ImportJobRow({ job }: { job: PdfImportJobView }) {
  if (job.status === "error") {
    const detail = job.progress && job.progress !== "No se pudo importar" ? job.progress : "";
    return (
      <li data-status={job.status} className="import-job-error">
        <strong>{job.name}</strong>
        <span>
          <AlertCircle size={15} aria-hidden="true" />
          {" "}
          <span>No se pudo importar</span>
          {detail && (
            <>
              {" — "}
              <span>{detail}</span>
            </>
          )}
        </span>
      </li>
    );
  }
  return <li data-status={job.status}><strong>{job.name}</strong><span>{importJobStatus(job)}</span></li>;
}

function renderImportJob(job: PdfImportJobView) {
  return <ImportJobRow key={job.id} job={job} />;
}

export function RecipeImportCard({ importing, progress, jobs, upload }: {
  importing: boolean;
  progress: string;
  jobs: PdfImportJobView[];
  upload: (files: File[]) => void;
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [dropError, setDropError] = useState("");

  const handleDragOver = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (!importing) setIsDragging(true);
  };
  const handleDragLeave = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setIsDragging(false);
    }
  };
  const handleDrop = (event: React.DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (importing) return;
    const dropped = event.dataTransfer.files;
    const files = extractPdfFiles(dropped);
    if (files.length) {
      setDropError("");
      upload(files);
      return;
    }
    if (dropped && dropped.length > 0) {
      setDropError("Solo se admiten archivos PDF (.pdf).");
    }
  };

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-lg font-normal">Importar un recetario</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="help">
          Seleccionad o arrastrad uno o varios PDF. Se procesan hasta dos archivos a la vez; mantened esta página abierta hasta que termine y recibiréis una notificación si el navegador la permite. Cada página queda pendiente de revisión.
        </p>
        <label
          className={isDragging ? "file-drop-label is-dragging" : "file-drop-label"}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <Upload size={16} className="pointer-events-none" aria-hidden="true" />
          <span className="pointer-events-none">{isDragging ? "Soltad los PDF aquí" : "Seleccionar o soltar PDF"}</span>
          <input
            className="sr-only"
            type="file"
            accept="application/pdf,.pdf"
            multiple
            disabled={importing}
            onChange={(event) => {
              const files = Array.from(event.target.files || []);
              event.target.value = "";
              if (files.length) {
                setDropError("");
                upload(files);
              }
            }}
          />
        </label>
        {dropError && (
          <Alert variant="warning" role="alert">
            <AlertDescription>{dropError}</AlertDescription>
          </Alert>
        )}
        {importing && <p role="status">{progress || "Leyendo el documento…"}</p>}
        {jobs.length > 0 && <ul className="import-job-list" aria-label="Estado de importación">{jobs.map(renderImportJob)}</ul>}
        <p className="help">
          El PDF y la lectura automática se procesan en este navegador. Los borradores y el original se guardan en vuestro espacio privado. Revisad manualmente el texto y las recetas detectadas.
        </p>
      </CardContent>
    </Card>
  );
}

function draftPreviewText(text: string) {
  if (!text) return "Revisad el documento original";
  return text.length > 80 ? `${text.slice(0, 80)}…` : text;
}

function draftStatusBadgeVariant(status: PageState) {
  if (status === "reviewed") return "success";
  if (status === "discarded") return "outline";
  if (status === "reviewing") return "warning";
  return "secondary";
}

function DiscardDraftButton({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-label={`Marcar como no receta ${label}`}
        onClick={() => setConfirming(true)}
      >
        No es receta
      </Button>
    );
  }
  return (
    <span className="confirm-inline">
      <Button
        type="button"
        size="sm"
        variant="destructiveOutline"
        aria-label={`Confirmar descarte de ${label}`}
        onClick={() => {
          setConfirming(false);
          onConfirm();
        }}
      >
        Confirmar descarte
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Cancelar descarte de ${label}`}
        onClick={() => setConfirming(false)}
      >
        Cancelar
      </Button>
    </span>
  );
}

function DraftActions({ draft, hasRecipe, selected, review, setStatus, clearSelected }: {
  draft: RecipeDraft;
  hasRecipe: boolean;
  selected: boolean;
  review: (draft: RecipeDraft) => void;
  setStatus: (draft: RecipeDraft, status: PageState) => void;
  clearSelected: () => void;
}) {
  const status = pageStatus(draft);
  const pending = status !== "reviewed" && status !== "discarded";
  const resolved = status === "reviewed" || status === "discarded";
  const targetLabel = `${draft.filename}, página ${draft.page}`;
  return (
    <div className="row-actions">
      <Button
        type="button"
        size="sm"
        variant="secondary"
        aria-label={`${selected ? "Revisando" : "Revisar"} ${targetLabel}`}
        onClick={() => review(draft)}
      >
        {selected ? "Revisando" : "Revisar"}
      </Button>
      {pending && hasRecipe && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={`Completar revisión de ${targetLabel}`}
          onClick={() => setStatus(draft, "reviewed")}
        >
          Completar revisión
        </Button>
      )}
      {pending && !hasRecipe && (
        <DiscardDraftButton
          label={targetLabel}
          onConfirm={() => { setStatus(draft, "discarded"); clearSelected(); }}
        />
      )}
      {resolved && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label={`Reabrir ${targetLabel}`}
          onClick={() => setStatus(draft, "pending")}
        >
          Reabrir
        </Button>
      )}
    </div>
  );
}

function DraftRow({ draft, warningCount, recipes, selectedDraft, review, setStatus, setSelectedDraft }: {
  draft: RecipeDraft;
  warningCount: number;
  recipes: State["recipes"];
  selectedDraft: string | null;
  review: (draft: RecipeDraft) => void;
  setStatus: (draft: RecipeDraft, status: PageState) => void;
  setSelectedDraft: (id: string | null) => void;
}) {
  const hasRecipe = recipes.some((recipe) => recipe.sourceDraftId === draft.id);
  const status = pageStatus(draft);
  return (
    <div className="list-row">
      <div>
        <div className="recipe-title-row">
          <strong>{draft.filename}</strong>
          <div className="badge-row">
            <Badge variant="outline">{`Página ${draft.page}`}</Badge>
            <Badge variant={draftStatusBadgeVariant(status)}>{draftStatusLabel(draft)}</Badge>
            {warningCount > 0 && (
              <Badge variant="warning">
                {pluralEs(warningCount, "aviso", "avisos")}
              </Badge>
            )}
          </div>
        </div>
        <p className="help">{draftPreviewText(draft.text)}</p>
      </div>
      <DraftActions
        draft={draft}
        hasRecipe={hasRecipe}
        selected={selectedDraft === draft.id}
        review={review}
        setStatus={setStatus}
        clearSelected={() => selectedDraft === draft.id && setSelectedDraft(null)}
      />
    </div>
  );
}

function countDraftStatuses(drafts: RecipeDraft[]) {
  let pending = 0;
  let reviewed = 0;
  let discarded = 0;
  for (const d of drafts) {
    const s = pageStatus(d);
    if (s === "reviewed") reviewed++;
    else if (s === "discarded") discarded++;
    else pending++;
  }
  return { pending, reviewed, discarded };
}

type DraftFilter = "pending" | "all" | "reviewed" | "discarded";

const DRAFT_FILTER_OPTIONS: Array<{ value: DraftFilter; label: string }> = [
  { value: "pending", label: "Pendientes" },
  { value: "all", label: "Todas" },
  { value: "reviewed", label: "Revisadas" },
  { value: "discarded", label: "Descartadas" },
];

function matchesDraftFilter(draft: RecipeDraft, filter: DraftFilter) {
  if (filter === "all") return true;
  const status = pageStatus(draft);
  if (filter === "pending") return status !== "reviewed" && status !== "discarded";
  return status === filter;
}

function matchesDraftQuery(draft: RecipeDraft, search: string) {
  if (!search) return true;
  return normalizeForSearch(`${draft.filename} ${draft.text}`).includes(normalizeForSearch(search));
}

function draftHeadingSummary(total: number, reviewed: number, discarded: number, pending: number) {
  const parts: string[] = [];
  if (reviewed > 0) parts.push(pluralEs(reviewed, "revisada", "revisadas"));
  if (discarded > 0) parts.push(pluralEs(discarded, "descartada", "descartadas"));
  if (pending > 0) parts.push(pluralEs(pending, "pendiente", "pendientes"));
  return parts.length > 0
    ? `Páginas importadas (${total}: ${parts.join(", ")})`
    : `Páginas importadas (${total})`;
}

export function DraftReviewList({ drafts, recipes, selectedDraft, review, setStatus, setSelectedDraft }: {
  drafts: RecipeDraft[];
  recipes: State["recipes"];
  selectedDraft: string | null;
  review: (draft: RecipeDraft) => void;
  setStatus: (draft: RecipeDraft, status: PageState) => void;
  setSelectedDraft: (id: string | null) => void;
  onReset?: () => void;
}) {
  const [userFilter, setUserFilter] = useState<DraftFilter | null>(null);
  const [query, setQuery] = useState("");
  const warningCountsById = useMemo(() => {
    const map = new Map<string, number>();
    for (const draft of drafts) {
      const extracted = extractRecipe(draft.text, {
        filename: draft.filename,
        pageNumber: draft.page,
        method: draft.method,
      });
      map.set(draft.id, extracted.reviewReasons.length);
    }
    return map;
  }, [drafts]);
  if (drafts.length === 0) return null;
  const { pending: pendingCount, reviewed: reviewedCount, discarded: discardedCount } = countDraftStatuses(drafts);
  const defaultFilter: DraftFilter = pendingCount > 0 ? "pending" : "all";
  const statusFilter: DraftFilter = userFilter ?? defaultFilter;
  const search = query.trim().toLocaleLowerCase("es");
  const visibleDrafts = drafts.filter(
    (draft) => matchesDraftFilter(draft, statusFilter) && matchesDraftQuery(draft, search),
  );
  const isFiltered = statusFilter !== "all" || search.length > 0;

  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-lg font-normal">
          {draftHeadingSummary(drafts.length, reviewedCount, discardedCount, pendingCount)}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {pendingCount === 0 && (
          <Alert variant="success">
            <AlertDescription>
              {`Todas las páginas importadas han sido procesadas (${pluralEs(drafts.length, "página", "páginas")}: ${pluralEs(reviewedCount, "página revisada", "páginas revisadas")}, ${pluralEs(discardedCount, "descartada", "descartadas")}). No quedan páginas pendientes de revisión.`}
            </AlertDescription>
          </Alert>
        )}
        <div className="filter-bar">
          <Input
            type="search"
            aria-label="Buscar borrador"
            placeholder="Buscar por archivo o texto…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="filter-pills" role="group" aria-label="Filtrar borradores por estado">
            {DRAFT_FILTER_OPTIONS.map((option) => (
              <Button
                type="button"
                size="sm"
                key={option.value}
                aria-pressed={statusFilter === option.value}
                variant={statusFilter === option.value ? "default" : "outline"}
                onClick={() => setUserFilter(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </div>
        <p className="help">
          Cuando hayáis añadido las recetas de una página, marcadla como revisada; si no contiene recetas, marcadla como descartada.
        </p>
        <div className="draft-list">
          {visibleDrafts.length === 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="help">No hay borradores que coincidan con el filtro.</p>
              {isFiltered && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setUserFilter("all");
                  }}
                >
                  Limpiar filtros
                </Button>
              )}
            </div>
          ) : (
            visibleDrafts.map((draft) => (
              <DraftRow
                key={draft.id}
                draft={draft}
                warningCount={warningCountsById.get(draft.id) ?? 0}
                recipes={recipes}
                selectedDraft={selectedDraft}
                review={review}
                setStatus={setStatus}
                setSelectedDraft={setSelectedDraft}
              />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ExistingPdfPreview({ draft, preview, openDocument, openingDocument }: {
  draft: RecipeDraft;
  preview: RecipePdfPreview;
  openDocument: (draft: RecipeDraft) => void;
  openingDocument: string | null;
}) {
  const documentId = draft.storedDocumentId || draft.documentId;
  if (preview && preview.documentId === documentId && preview.filename === draft.filename) {
    return (
      <div className="flex flex-col gap-2">
        <a
          href={preview.url}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold underline underline-offset-2 self-start"
        >
          Abrir PDF en pestaña nueva
        </a>
        <iframe title={`PDF original, página ${draft.page}`} className="pdf-preview" src={`${preview.url}#page=${draft.page}`} />
      </div>
    );
  }
  if (!draft.documentPath) return null;
  const isOpening = openingDocument === documentId;
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="help">El original privado está guardado en el hogar y solo se abre con una sesión autorizada.</p>
      <Button type="button" variant="secondary" disabled={isOpening} onClick={() => openDocument(draft)}>
        {isOpening ? "Abriendo PDF…" : "Abrir PDF original"}
      </Button>
    </div>
  );
}

function LocalPdfPicker({ draft, setPreview, setMessage }: {
  draft: RecipeDraft;
  setPreview: (preview: RecipePdfPreview) => void;
  setMessage: (message: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p className="help">Este borrador antiguo no tiene un original privado. Podéis elegir de nuevo el PDF para compararlo; no se volverá a importar.</p>
      <label className="file-drop-label">
        <Upload size={16} className="pointer-events-none" aria-hidden="true" />
        <span className="pointer-events-none">Abrir PDF original</span>
        <input
          className="sr-only"
          type="file"
          accept="application/pdf,.pdf"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            if (file.name !== draft.filename) {
              setMessage("Error: seleccionad el PDF con el mismo nombre que el borrador.");
              return;
            }
            setPreview({ filename: file.name, url: URL.createObjectURL(file), documentId: draft.storedDocumentId || draft.documentId });
          }}
        />
      </label>
    </div>
  );
}

export function DraftOriginalCard({ drafts, selectedDraft, preview, setPreview, openingDocument, openDocument, setMessage }: {
  drafts: RecipeDraft[];
  selectedDraft: string | null;
  preview: RecipePdfPreview;
  setPreview: (preview: RecipePdfPreview) => void;
  openingDocument: string | null;
  openDocument: (draft: RecipeDraft) => void;
  setMessage: (message: string) => void;
}) {
  const draft = drafts.find((item) => item.id === selectedDraft);
  if (!draft) return null;
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-lg font-normal">Comprobar el original</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ExistingPdfPreview draft={draft} preview={preview} openingDocument={openingDocument} openDocument={openDocument} />
        {!draft.documentPath && <LocalPdfPicker draft={draft} setPreview={setPreview} setMessage={setMessage} />}
      </CardContent>
    </Card>
  );
}

export function RecipeWarning() {
  return (
    <Alert variant="warning">
      <AlertCircle size={18} aria-hidden="true" />
      <AlertDescription>
        Los PDF se procesan en este navegador. Revisad el texto, las raciones y los valores nutricionales antes de guardar. Las sugerencias son orientativas y no validan las recetas ni sus valores nutricionales.
      </AlertDescription>
    </Alert>
  );
}
