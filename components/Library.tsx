"use client";
import { useState } from "react";
import { extractRecipe } from "../lib/recipe-extraction.mjs";
import { documentKey, summarizeImports, pageStatus } from "../lib/import-status.mjs";
import type { Recipe, RecipeDraft, State } from "../lib/types";

type Props = {
  data: State;
  review: (draft: RecipeDraft) => void;
  approveDocument: (id: string) => void;
};

const labels: Record<string, string> = {
  pending: "Pendiente",
  reviewing: "En revisión",
  ready: "Revisado · pendiente de aprobar",
  approved: "Aprobado",
};

function draftStatusText(draft: RecipeDraft) {
  const status = pageStatus(draft);
  if (status === "discarded") return "Descartada";
  if (status === "reviewing") return "En revisión";
  if (status === "reviewed") return "Revisada · pendiente de aprobar";
  return "Pendiente";
}

function isDraftVisible(
  draft: RecipeDraft,
  filter: string,
  approvedDocuments: Record<string, boolean>,
) {
  const status = pageStatus(draft);
  if (filter === "all") return status !== "reviewed";
  if (filter === "ready") return status === "reviewed" && approvedDocuments[documentKey(draft)] !== true;
  return status === filter;
}

function isRecipeVisible(recipe: Recipe, filter: string) {
  if (filter === "all") return true;
  return filter === (recipe.approved ? "approved" : "pending");
}

function DraftRow({ draft, review }: { draft: RecipeDraft; review: (draft: RecipeDraft) => void }) {
  return (
    <div className="list-row">
      <div>
        <strong>{extractRecipe(draft.text).title || `Página ${draft.page}`}</strong>
        <p>{`${draft.filename} · página ${draft.page} · ${draftStatusText(draft)}`}</p>
      </div>
      <button type="button" className="secondary" onClick={() => review(draft)}>
        Abrir
      </button>
    </div>
  );
}

function RecipeStatusRow({ recipe }: { recipe: Recipe }) {
  return (
    <div className="list-row">
      <div>
        <strong>{recipe.name}</strong>
        <p>{`${recipe.meal} · ${recipe.calories} kcal por ración`}</p>
      </div>
      <span className="status-pill">{recipe.approved ? "Aprobada" : "Pendiente"}</span>
    </div>
  );
}

function LibraryResults({
  visibleDrafts,
  visibleRecipes,
  review,
}: {
  visibleDrafts: RecipeDraft[];
  visibleRecipes: Recipe[];
  review: (draft: RecipeDraft) => void;
}) {
  if (!visibleDrafts.length && !visibleRecipes.length) {
    return (
      <>
        <p className="help">No hay resultados para este filtro.</p>
        <p className="help">Probad a cambiar el estado o limpiar el texto de búsqueda.</p>
      </>
    );
  }
  const pendingRecipes = visibleRecipes.filter((recipe) => !recipe.approved);
  const approvedRecipes = visibleRecipes.filter((recipe) => recipe.approved);
  return (
    <>
      {visibleDrafts.length > 0 && (
        <>
          <div className="subheading">PÁGINAS Y BORRADORES</div>
          {visibleDrafts.map((draft) => (
            <DraftRow key={draft.id} draft={draft} review={review} />
          ))}
        </>
      )}
      {pendingRecipes.length > 0 && (
        <>
          <div className="subheading">RECETAS PENDIENTES</div>
          {pendingRecipes.map((recipe) => (
            <RecipeStatusRow key={recipe.id} recipe={recipe} />
          ))}
        </>
      )}
      {approvedRecipes.length > 0 && (
        <>
          <div className="subheading">RECETAS APROBADAS</div>
          {approvedRecipes.map((recipe) => (
            <RecipeStatusRow key={recipe.id} recipe={recipe} />
          ))}
        </>
      )}
    </>
  );
}

export default function Library({ data, review, approveDocument }: Props) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const approvedDocuments = data.approvedDocuments || {};
  const documents = summarizeImports(data.drafts || [], approvedDocuments);
  const search = query.trim().toLocaleLowerCase("es");
  const match = (s: string) => s.toLocaleLowerCase("es").includes(search);
  const visibleDrafts = (data.drafts || []).filter(
    (d) =>
      isDraftVisible(d, filter, approvedDocuments) &&
      match(`${d.filename} ${extractRecipe(d.text).title} ${d.text.slice(0, 200)}`),
  );
  const visibleRecipes = data.recipes.filter(
    (r) => isRecipeVisible(r, filter) && match(r.name),
  );
  return (
    <>
      <div className="eyebrow muted">VUESTRA COLECCIÓN</div>
      <h1 className="page-title">
        Biblioteca de <em>recetas.</em>
      </h1>
      <p className="intro">
        Consulta el avance de cada PDF y filtra las recetas y páginas que quedan
        por revisar.
      </p>
      <section className="card">
        <div className="card-head">
          <div>
            <h2>Recetarios importados</h2>
            <p className="help">
              Un archivo puede aprobarse cuando todas sus páginas estén revisadas o
              marcadas como no receta. El estado del archivo no sustituye la
              revisión de cada receta.
            </p>
          </div>
        </div>
        {documents.length === 0 ? (
          <p className="help">
            Todavía no hay archivos importados. Subid un PDF desde Recetas para seguir su revisión aquí.
          </p>
        ) : (
          documents.map((doc) => (
            <div className="list-row" key={doc.id}>
              <div>
                <strong>{doc.filename}</strong>
                <p>
                  {labels[doc.status]} · {doc.pages.length} páginas ·{" "}
                  {doc.pending} pendientes · {doc.reviewing} en revisión ·{" "}
                  {doc.reviewed} revisadas · {doc.discarded} descartadas
                </p>
              </div>
              {doc.status === "ready" && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => approveDocument(doc.id)}
                >
                  Aprobar archivo
                </button>
              )}
              {doc.status === "approved" && (
                <span className="status-pill">Aprobado</span>
              )}
            </div>
          ))
        )}
      </section>
      <section className="card">
        <h2>Recetas y páginas</h2>
        <div className="form-grid">
          <label className="field">
            <span>Buscar por nombre o archivo</span>
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label className="field">
            <span>Estado</span>
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">Todos</option>
              <option value="pending">Pendientes</option>
              <option value="reviewing">En revisión</option>
              <option value="ready">Revisados · pendientes de aprobar</option>
              <option value="approved">Recetas aprobadas</option>
              <option value="discarded">Descartadas</option>
            </select>
          </label>
        </div>
        <p className="help">
          Las páginas pendientes son borradores: pueden contener varias recetas
          o ninguna. Las recetas aprobadas se muestran por separado.
        </p>
        <LibraryResults
          visibleDrafts={visibleDrafts}
          visibleRecipes={visibleRecipes}
          review={review}
        />
      </section>
    </>
  );
}
