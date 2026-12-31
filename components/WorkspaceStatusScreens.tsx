"use client";
import { useState } from "react";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Progress } from "./ui/progress";
import type { State } from "../lib/types";

export function WorkspaceLoadingScreen() {
  return (
    <main className="storage-screen" role="status" aria-busy="true">
      <Card className="w-full max-w-xl">
        <CardContent className="flex flex-col gap-3 p-6">
          <h1>Abriendo vuestro espacio…</h1>
          <p>Preparando vuestras recetas, perfiles y lista de la compra.</p>
          <Progress indeterminate aria-label="Cargando espacio" />
        </CardContent>
      </Card>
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
      <Card className="w-full max-w-xl">
        <CardContent className="flex flex-col gap-4 p-6">
          <h1>Espacio pendiente de preparación.</h1>
          <p>Este hogar compartido aún no tiene datos cargados. Quien gestiona la cuenta debe completar la configuración inicial o importar una copia antes de guardar cambios. Esta sesión no modificará el espacio vacío.</p>
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="storage-actions">
            {legacySeed && (
              <Button variant="secondary" onClick={downloadLegacySeed}>
                Descargar la copia local para migrarla
              </Button>
            )}
            {legacyCopy && (
              <Button variant="secondary" onClick={downloadLegacy}>
                Descargar copia antigua
              </Button>
            )}
            <Button variant="default" onClick={() => window.location.reload()}>
              Comprobar de nuevo
            </Button>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}

function ConflictDiscardActions({ confirmDiscard, onRequest, onCancel }: {
  confirmDiscard: boolean;
  onRequest: () => void;
  onCancel: () => void;
}) {
  if (!confirmDiscard) {
    return (
      <Button variant="ghost" onClick={onRequest}>
        Descartar cambios de esta pestaña y cargar la versión compartida
      </Button>
    );
  }
  return (
    <div className="discard-confirm" role="group" aria-label="Confirmar descarte">
      <span>Se perderán los cambios sin guardar de esta pestaña.</span>
      <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
      <Button variant="destructive" onClick={() => window.location.reload()}>
        Sí, descartar y recargar
      </Button>
    </div>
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
      <Card className="w-full max-w-xl">
        <CardContent className="flex flex-col gap-4 p-6">
          <h1>Hay cambios que revisar.</h1>
          <p>{error}</p>
          {message && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}
          <p>Los cambios de esta pestaña se conservan mientras permanezca abierta. Os recomendamos descargarlos primero antes de volver a cargar.</p>
          <div className="storage-actions">
            <div className="storage-recommended">
              <Button variant="default" onClick={downloadCurrent}>
                Descargar copia (JSON)
              </Button>
              <Badge variant="success" className="recommended-badge">
                Opción recomendada
              </Badge>
            </div>
            {legacyCopy && (
              <Button variant="secondary" onClick={downloadLegacy}>
                Descargar copia anterior del navegador
              </Button>
            )}
            <Button variant="secondary" onClick={retry}>
              Volver a intentar
            </Button>
            {status === "conflict" && (
              <ConflictDiscardActions
                confirmDiscard={confirmDiscard}
                onRequest={() => setConfirmDiscard(true)}
                onCancel={() => setConfirmDiscard(false)}
              />
            )}
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
