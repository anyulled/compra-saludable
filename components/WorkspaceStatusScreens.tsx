"use client";
import { useState } from "react";
import type { State } from "../lib/types";

export function WorkspaceLoadingScreen() {
  return (
    <main className="storage-screen" role="status" aria-busy="true">
      <h1>Abriendo vuestro espacio…</h1>
      <p>Preparando vuestras recetas, perfiles y lista de la compra.</p>
    </main>
  );
}

export function WorkspaceSetupScreen({ error, legacySeed, legacyCopy, downloadLegacySeed, downloadLegacy }: {
  error: string;
  legacySeed: State | null;
  legacyCopy: string | null;
  downloadLegacySeed: () => void;
  downloadLegacy: () => void;
}) {
  return (
    <main className="storage-screen">
      <h1>Espacio pendiente de preparación.</h1>
      <p>Este hogar compartido aún no tiene datos cargados. Quien gestiona la cuenta debe completar la configuración inicial o importar una copia antes de guardar cambios. Esta sesión no modificará el espacio vacío.</p>
      {error && <p role="alert">{error}</p>}
      <div className="storage-actions">
        {legacySeed && <button className="secondary" onClick={downloadLegacySeed}>Descargar la copia local para migrarla</button>}
        {legacyCopy && <button className="secondary" onClick={downloadLegacy}>Descargar copia antigua</button>}
        <button className="primary" onClick={() => window.location.reload()}>Comprobar de nuevo</button>
      </div>
    </main>
  );
}

export function WorkspaceConflictScreen({ error, message, legacyCopy, status, downloadCurrent, downloadLegacy, retry }: {
  error: string;
  message: string;
  legacyCopy: string | null;
  status: "conflict" | "error";
  downloadCurrent: () => void;
  downloadLegacy: () => void;
  retry: () => void;
}) {
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  return (
    <main className="storage-screen">
      <h1>Hay cambios que revisar.</h1>
      <p>{error}</p>
      {message && <p role="alert">{message}</p>}
      <p>Los cambios de esta pestaña se conservan mientras permanezca abierta. Te recomendamos descargarlos primero antes de volver a cargar.</p>
      <div className="storage-actions">
        <div className="storage-recommended">
          <button className="primary" onClick={downloadCurrent}>Descargar cambios de esta pestaña</button>
          <span className="recommended-badge">Opción recomendada</span>
        </div>
        {legacyCopy && <button className="secondary" onClick={downloadLegacy}>Descargar copia anterior del navegador</button>}
        <button className="secondary" onClick={retry}>Volver a intentar</button>
        {status === "conflict" && !confirmDiscard && (
          <button className="text-button" onClick={() => setConfirmDiscard(true)}>
            Descartar cambios de esta pestaña y cargar la versión compartida
          </button>
        )}
        {status === "conflict" && confirmDiscard && (
          <div className="discard-confirm" role="group" aria-label="Confirmar descarte">
            <span>Se perderán los cambios sin guardar de esta pestaña.</span>
            <button type="button" className="secondary" onClick={() => setConfirmDiscard(false)}>Cancelar</button>
            <button type="button" className="primary danger-button" onClick={() => window.location.reload()}>Sí, descartar y recargar</button>
          </div>
        )}
      </div>
    </main>
  );
}
