import { AlertTriangle, ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { formatEur, formatNum } from "../lib/format.mjs";
import MenuReview from "./MenuReview";
import OptimizationSettings from "./OptimizationSettings";
import ScenarioCompare from "./ScenarioCompare";
import type { Meal, State } from "../lib/types";

type Options = NonNullable<State["optimizationOptions"]>;

function leftoverUsagePercent(item: NonNullable<State["leftovers"]>[number]) {
  const available = item.stock + item.purchased;
  if (available <= 0) return 0;
  return Math.min(100, Math.round((item.used / available) * 100));
}

function LeftoverSummary({ items }: { items: NonNullable<State["leftovers"]> }) {
  const sorted = [...items].sort((a, b) => Number(b.expiredStock > 0) - Number(a.expiredStock > 0));
  return (
    <details className="disclosure-card">
      <summary>Aprovechamiento estimado de la despensa ({items.length} productos)</summary>
      <div className="disclosure-body">
        <p className="help">Se supone que las existencias se usan antes que las compras.</p>
        {sorted.map((item) => (
          <div className="list-row" key={item.id}>
            <div>
              <strong>{item.name}</strong>
              <p>
                En casa: {formatNum(item.stock, 1)} {item.unit} · Compra: {formatNum(item.purchased, 1)} {item.unit} · Uso: {formatNum(item.used, 1)} {item.unit}
              </p>
              <p>
                Sobrante: {formatNum(item.remaining, 1)} {item.unit} · Aprovechado: {leftoverUsagePercent(item)}%
                {item.expiredStock > 0 ? ` · Podrían caducar: ${formatNum(item.expiredStock, 1)} ${item.unit}` : ""}
              </p>
            </div>
          </div>
        ))}
      </div>
    </details>
  );
}

function PlanNoticeBanner({
  notice,
  onNavigate,
}: {
  notice?: string;
  onNavigate?: (tab: "Perfiles" | "Recetas") => void;
}) {
  if (!notice) return null;
  return (
    <div className="warning warning-strong" role="status">
      <AlertTriangle size={18} />
      <div>
        <div>{notice}</div>
        {onNavigate && (
          <div className="prereq-actions">
            <button type="button" className="secondary" onClick={() => onNavigate("Perfiles")}>
              Ir a Perfiles
            </button>
            <button type="button" className="secondary" onClick={() => onNavigate("Recetas")}>
              Ir a Recetas
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function computeLeftoverCost(leftovers: State["leftovers"], products: State["products"]) {
  const byId = new Map(products.map((p) => [p.id, p]));
  let total = 0;
  for (const item of leftovers || []) {
    const product = byId.get(item.id);
    if (product && product.size > 0 && product.price > 0) {
      total += Math.max(0, item.remaining) * (product.price / product.size);
    }
  }
  return total;
}

function MenuKpiStrip({ data }: { data: State }) {
  const totalCost = data.shopping.reduce((sum, item) => sum + item.price * item.packages, 0);
  const uniqueRecipes = new Set(data.plan.map((item) => item.recipeId)).size;
  const hasPrices = data.products.some((p) => p.price > 0 && p.size > 0);
  const leftoverEur = computeLeftoverCost(data.leftovers, data.products);
  return (
    <div className="kpi-strip">
      <div className="kpi-card">
        <small>Coste 14 días</small>
        <strong>{formatEur(totalCost)}</strong>
        <span>{formatEur(totalCost / 28)} / persona y día</span>
      </div>
      <div className="kpi-card">
        <small>Recetas únicas</small>
        <strong>{uniqueRecipes}</strong>
        <span>de 56 comidas · se repiten sin aburrir</span>
      </div>
      <div className="kpi-card">
        <small>Envases y despensa</small>
        <strong>{data.shopping.length} productos</strong>
        <span>{hasPrices ? `sobrante est. ${formatEur(leftoverEur)}` : "envases enteros optimizados"}</span>
      </div>
    </div>
  );
}

function hasProfileRestrictions(data: State) {
  return data.profiles.some((profile) => Boolean(profile.restrictions?.trim()));
}

function menuPrerequisiteIssues(data: State, ready: boolean) {
  const issues: string[] = [];
  if (!ready) issues.push("Faltan los objetivos diarios de ambos perfiles.");
  if (hasProfileRestrictions(data)) {
    issues.push("Hay alergias o restricciones escritas en Perfiles; el menú automático está bloqueado hasta resolverlas.");
  }
  if (data.recipes.length === 0) {
    issues.push("Añadid al menos una receta revisada para poder generar el menú.");
  }
  return issues;
}

function MenuPrerequisitesBanner({
  issues,
  ready,
  hasRestrictions,
  hasRecipes,
  onNavigate,
}: {
  issues: string[];
  ready: boolean;
  hasRestrictions: boolean;
  hasRecipes: boolean;
  onNavigate?: (tab: "Perfiles" | "Recetas") => void;
}) {
  if (issues.length === 0) return null;
  const showProfiles = !ready || hasRestrictions;
  const showRecipes = !hasRecipes;
  return (
    <div className="warning" role="status">
      <div>
        {issues.map((issue) => (
          <div key={issue}>{issue}</div>
        ))}
        {onNavigate && (showProfiles || showRecipes) && (
          <div className="prereq-actions">
            {showProfiles && (
              <button type="button" className="secondary" onClick={() => onNavigate("Perfiles")}>
                Ir a Perfiles
              </button>
            )}
            {showRecipes && (
              <button type="button" className="secondary" onClick={() => onNavigate("Recetas")}>
                Ir a Recetas
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function generateButtonLabel(busy: boolean, hasPlan: boolean) {
  if (busy) return "Calculando…";
  return hasPlan ? "Volver a generar menú" : "Generar menú";
}

function TopConfirmShortcut({ show, onConfirm }: { show: boolean; onConfirm: () => void }) {
  if (!show) return null;
  return (
    <div className="row-actions" style={{ marginBottom: 16 }}>
      <button type="button" className="primary confirm" onClick={onConfirm}>
        Confirmar y ver la compra <ArrowRight size={17} />
      </button>
    </div>
  );
}

function PlanContent({ data, busy, stale, dirty, onGenerate, onUpdateLock, onDiscardPending, onConfirm }: {
  data: State;
  busy: boolean;
  stale: boolean;
  dirty: boolean;
  onGenerate: () => void;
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
      <MenuKpiStrip data={data} />
      <TopConfirmShortcut show={!busy && !dirty && !stale} onConfirm={onConfirm} />
      <MenuReview
        data={data}
        busy={busy}
        stale={stale}
        dirty={dirty}
        updateLock={onUpdateLock}
        onGenerate={onGenerate}
        onDiscardPending={onDiscardPending}
      />
      <button className="primary confirm" disabled={busy || dirty || stale} onClick={onConfirm}>
        Confirmar y ver la compra <ArrowRight size={17} />
      </button>
      {data.leftovers && data.leftovers.length > 0 && <LeftoverSummary items={data.leftovers} />}
    </>
  );
}

function CalcStatusBanner({
  busy,
  calcStatus,
  calcSeconds,
  onCancel,
}: {
  busy: boolean;
  calcStatus?: string;
  calcSeconds?: number;
  onCancel?: () => void;
}) {
  if (!busy || !onCancel) return null;
  return (
    <div className="calc-status" role="status" aria-live="polite">
      <span>{calcStatus || "Calculando el menú óptimo…"} · {calcSeconds ?? 0} s</span>
      <button type="button" className="secondary" onClick={onCancel}>
        Cancelar
      </button>
    </div>
  );
}

export default function MenuPlanningPanel({ data, ready, busy, calcStatus, calcSeconds, onCancel, stale, dirty, onGenerate, onUpdateOptions, onUpdateLock, onDiscardPending, onConfirm, onNavigate }: {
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
  onNavigate?: (tab: "Perfiles" | "Recetas") => void;
}) {
  const hasRestrictions = hasProfileRestrictions(data);
  const issues = menuPrerequisiteIssues(data, ready);
  const canGenerate = issues.length === 0;
  return (
    <>
      <div className="eyebrow muted">VUESTRO PLAN</div>
      <h1 className="page-title">Una quincena <em>para vosotros.</em></h1>
      <p className="intro">Generad un menú de 14 días, cambiad lo que no os apetezca y confirmad la lista de la compra.</p>
      <div className="toolbar">
        <span>{ready ? "Perfiles listos" : "Completad los objetivos de ambos perfiles"} · {data.recipes.length} recetas</span>
        <div className="toolbar-actions">
          <button className="primary" disabled={busy || !canGenerate} onClick={onGenerate}>
            {generateButtonLabel(busy, data.plan.length > 0)} <Sparkles size={17} />
          </button>
        </div>
      </div>
      {!canGenerate && !busy && (
        <MenuPrerequisitesBanner
          issues={issues}
          ready={ready}
          hasRestrictions={hasRestrictions}
          hasRecipes={data.recipes.length > 0}
          onNavigate={onNavigate}
        />
      )}
      <CalcStatusBanner busy={busy} calcStatus={calcStatus} calcSeconds={calcSeconds} onCancel={onCancel} />
      <PlanNoticeBanner notice={data.planNotice} onNavigate={onNavigate} />
      <PlanContent data={data} busy={busy} stale={stale} dirty={dirty} onGenerate={onGenerate} onUpdateLock={onUpdateLock} onDiscardPending={onDiscardPending} onConfirm={onConfirm} />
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
