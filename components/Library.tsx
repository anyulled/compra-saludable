"use client";
import { pluralEs } from "../lib/format.mjs";
import { summarizeImports } from "../lib/import-status.mjs";
import type { Recipe, RecipeDraft, State } from "../lib/types";
import { DraftReviewList, RecipeImportCard, type PdfImportJobView } from "./RecipeReviewPanels";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

type PageStatus = NonNullable<RecipeDraft["status"]>;

type Props = {
  data: State;
  review: (draft: RecipeDraft) => void;
  approveDocument: (id: string) => void;
  unapproveDocument?: (id: string) => void;
  onGoToCatalog?: () => void;
  importing?: boolean;
  importProgress?: string;
  importJobs?: PdfImportJobView[];
  uploadPdf?: (files: File[]) => void;
  selectedDraft?: string | null;
  setSelectedDraft?: (id: string | null) => void;
  setPageStatus?: (draft: RecipeDraft, status: PageStatus) => void;
};

const labels: Record<string, string> = {
  pending: "Pendiente",
  reviewing: "En revisión",
  ready: "Revisado · pendiente de aprobar",
  approved: "Aprobado",
};

type DocumentSummary = ReturnType<typeof summarizeImports>[number];

function docStatusSummary(doc: DocumentSummary) {
  const parts = [
    labels[doc.status] || doc.status,
    pluralEs(doc.pages.length, "página", "páginas"),
  ];
  if (doc.pending > 0) parts.push(pluralEs(doc.pending, "pendiente", "pendientes"));
  if (doc.reviewing > 0) parts.push(`${doc.reviewing} en revisión`);
  if (doc.reviewed > 0) parts.push(pluralEs(doc.reviewed, "revisada", "revisadas"));
  if (doc.discarded > 0) parts.push(pluralEs(doc.discarded, "descartada", "descartadas"));
  return parts.join(" · ");
}

function DocumentRow({
  doc,
  approveDocument,
  unapproveDocument,
}: {
  doc: DocumentSummary;
  approveDocument: (id: string) => void;
  unapproveDocument?: (id: string) => void;
}) {
  return (
    <div className="list-row">
      <div>
        <strong>{doc.filename}</strong>
        <p>{docStatusSummary(doc)}</p>
      </div>
      <div className="row-actions">
        {doc.status === "ready" && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            aria-label={`Aprobar archivo ${doc.filename}`}
            onClick={() => approveDocument(doc.id)}
          >
            Aprobar archivo
          </Button>
        )}
        {doc.status === "approved" && (
          <>
            <Badge variant="success">Aprobado</Badge>
            {unapproveDocument && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Desaprobar archivo ${doc.filename}`}
                onClick={() => unapproveDocument(doc.id)}
              >
                Desaprobar archivo
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function LibraryDocumentsCard({
  documents,
  hasUpload,
  approveDocument,
  unapproveDocument,
}: {
  documents: DocumentSummary[];
  hasUpload: boolean;
  approveDocument: (id: string) => void;
  unapproveDocument?: (id: string) => void;
}) {
  const emptyText = hasUpload
    ? "Todavía no hay archivos importados. Subid un PDF arriba para seguir su revisión aquí."
    : "Todavía no hay archivos importados. Subid un PDF desde Archivos y progreso para seguir su revisión aquí.";
  return (
    <Card className="mb-4">
      <CardHeader>
        <CardTitle className="text-lg font-normal">Recetarios importados</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="help">
          Un archivo puede aprobarse cuando todas sus páginas estén revisadas o
          marcadas como no receta. El estado del archivo no sustituye la
          revisión de cada receta.
        </p>
        {documents.length === 0 ? (
          <p className="help">{emptyText}</p>
        ) : (
          documents.map((doc) => (
            <DocumentRow
              key={doc.id}
              doc={doc}
              approveDocument={approveDocument}
              unapproveDocument={unapproveDocument}
            />
          ))
        )}
      </CardContent>
    </Card>
  );
}

function CatalogShortcutCard({
  recipes,
  onGoToCatalog,
}: {
  recipes: Recipe[];
  onGoToCatalog?: () => void;
}) {
  if (!recipes.length || !onGoToCatalog) return null;
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
        <p className="help m-0">
          {`Tenéis ${pluralEs(recipes.length, "receta guardada", "recetas guardadas")} en el catálogo para buscar, filtrar o editar.`}
        </p>
        <Button type="button" size="sm" variant="secondary" onClick={onGoToCatalog}>
          Ir al catálogo
        </Button>
      </CardContent>
    </Card>
  );
}

export default function Library({
  data,
  review,
  approveDocument,
  unapproveDocument,
  onGoToCatalog,
  importing = false,
  importProgress = "",
  importJobs = [],
  uploadPdf,
  selectedDraft = null,
  setSelectedDraft,
  setPageStatus,
}: Props) {
  const approvedDocuments = data.approvedDocuments || {};
  const drafts = data.drafts || [];
  const documents = summarizeImports(drafts, approvedDocuments);
  const showDraftQueue = Boolean(uploadPdf) || drafts.length > 0;
  return (
    <>
      <div className="eyebrow muted">VUESTRA COLECCIÓN</div>
      <h1 className="page-title">
        Archivos y <em>progreso.</em>
      </h1>
      <p className="intro">
        Importad recetarios en PDF, revisad las páginas pendientes y consultad el
        avance de cada archivo.
      </p>
      {uploadPdf && (
        <RecipeImportCard
          importing={importing}
          progress={importProgress}
          jobs={importJobs}
          upload={uploadPdf}
        />
      )}
      {showDraftQueue && (
        <DraftReviewList
          drafts={drafts}
          recipes={data.recipes}
          selectedDraft={selectedDraft}
          review={review}
          setStatus={setPageStatus ?? (() => {})}
          setSelectedDraft={setSelectedDraft ?? (() => {})}
        />
      )}
      <LibraryDocumentsCard
        documents={documents}
        hasUpload={Boolean(uploadPdf)}
        approveDocument={approveDocument}
        unapproveDocument={unapproveDocument}
      />
      <CatalogShortcutCard recipes={data.recipes} onGoToCatalog={onGoToCatalog} />
    </>
  );
}
