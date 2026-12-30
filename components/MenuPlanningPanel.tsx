import { ArrowRight, CalendarDays, Info, Sparkles } from "lucide-react";
import MenuReview from "./MenuReview";
import OptimizationSettings from "./OptimizationSettings";
import ScenarioCompare from "./ScenarioCompare";
import type { Meal, State } from "../lib/types";

type Options = NonNullable<State["optimizationOptions"]>;

function LeftoverSummary({ items }: { items: NonNullable<State["leftovers"]> }) {
  return (
    <details className="disclosure-card">
      <summary>Aprovechamiento estimado de la despensa ({items.length} productos)</summary>
      <div className="disclosure-body">
        <p className="help">Se supone que las existencias se usan antes que las compras.</p>
        {items.map((item) => (
          <div className="list-row" key={item.id}>
            <div>
              <strong>{item.name}</strong>
              <p>
                En casa: {Math.round(item.stock * 10) / 10} {item.unit} · Compra: {Math.round(item.purchased * 10) / 10} {item.unit} · Uso: {Math.round(item.used * 10) / 10} {item.unit}
              </p>
              <p>
                Sobrante: {Math.round(item.remaining * 10) / 10} {item.unit}
                {item.expiredStock > 0 ? ` · Podrían caducar: ${Math.round(item.expiredStock * 10) / 10} ${item.unit}` : ""}
              </p>
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}

function PlanNoticeBanner({ notice }: { notice?: string }) {
  if (!notice) return null;
  return (
    <div className="info-banner" role="status">
      <Info size={18} />
      <span>{notice}</span>
    </div>
  );
}

function generateButtonLabel(busy: boolean, hasPlan: boolean) {
  if (busy) return "Calculando…";
  return hasPlan ? "Volver a generar menú" : "Generar menú";
}

function PlanContent({ data, busy, stale, dirty, onUpdateLock, onDiscardPending, onConfirm }: {
  data: State;
  busy: boolean;
  stale: boolean;
  dirty: boolean;
  onUpdateLock: (day: number, meal: Meal, recipeId: string | null) => void;
  onDiscardPending?: () => void;
  onConfirm: () => void;
}) {
  if (data.plan.length === 0) {
    return (
      <div className="empty">
        <CalendarDays size={28} />
        <h2>Vuestra mesa está por preparar.</h2>
        <p>Pulsad «Generar menú» para crear una propuesta de 14 días con vuestras recetas.</p>
      </div>
    );
  }
  return (
    <>
      <MenuReview data={data} busy={busy} stale={stale} dirty={dirty} updateLock={onUpdateLock} onDiscardPending={onDiscardPending} />
      <button className="primary confirm" disabled={busy || dirty || stale} onClick={onConfirm}>
        Confirmar y ver la compra <ArrowRight size={17} />
      </button>
      {data.leftovers && data.leftovers.length > 0 && <LeftoverSummary items={data.leftovers} />}
    </>
  );
}

export default function MenuPlanningPanel({ data, ready, busy, calcStatus, calcSeconds, onCancel, stale, dirty, onGenerate, onUpdateOptions, onUpdateLock, onDiscardPending, onConfirm }: {
  data: State;
  ready: boolean;
  busy: boolean;
  calcStatus?: string;
  calcSeconds?: number;
  onCancel?: () => void;
  stale: boolean;
  dirty: boolean;
  onGenerate: () => void;
  onUpdateOptions: (patch: Partial<Options>) => void;
  onUpdateLock: (day: number, meal: Meal, recipeId: string | null) => void;
  onDiscardPending?: () => void;
  onConfirm: () => void;
}) {
  return (
    <>
      <div className="eyebrow muted">VUESTRO PLAN</div>
      <h1 className="page-title">Una quincena <em>para vosotros.</em></h1>
      <p className="intro">Generad un menú de 14 días, cambiad lo que no os apetezca y confirmad la lista de la compra.</p>
      <div className="toolbar">
        <span>{ready ? "Perfiles listos" : "Completad los objetivos de ambos perfiles"} · {data.recipes.length} recetas</span>
        <div className="toolbar-actions">
          <button className="primary" disabled={busy} onClick={onGenerate}>
            {generateButtonLabel(busy, data.plan.length > 0)} <Sparkles size={17} />
          </button>
        </div>
      </div>
      {busy && (
        <div className="calc-status" role="status" aria-live="polite">
          <span>{calcStatus || "Calculando el menú óptimo…"} · {calcSeconds ?? 0} s</span>
          {onCancel && (
            <button type="button" className="secondary" onClick={onCancel}>
              Cancelar
            </button>
          )}
        </div>
      )}
      <PlanNoticeBanner notice={data.planNotice} />
      <PlanContent data={data} busy={busy} stale={stale} dirty={dirty} onUpdateLock={onUpdateLock} onDiscardPending={onDiscardPending} onConfirm={onConfirm} />
      <details className="disclosure-card">
        <summary>Ajustes avanzados y comparador de precios</summary>
        <div className="disclosure-body">
          <OptimizationSettings options={data.optimizationOptions || {}} update={onUpdateOptions} />
          <ScenarioCompare data={data} />
        </div>
      </details>
    </>
  );
}
