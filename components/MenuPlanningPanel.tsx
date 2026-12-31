import { AlertTriangle, ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { humanizeCalcStatus } from "../lib/dashboard-state.mjs";
import { formatEur, formatNum, pluralEs } from "../lib/format.mjs";
import type { Meal, State } from "../lib/types";
import MenuReview from "./MenuReview";
import OptimizationSettings from "./OptimizationSettings";
import ScenarioCompare from "./ScenarioCompare";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { Progress } from "./ui/progress";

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
      <summary>Aprovechamiento estimado de la despensa ({pluralEs(items.length, "producto", "productos")})</summary>
      <div className="disclosure-body">
        <p className="help">Se supone que las existencias se usan antes que las compras.</p>
        {sorted.map((item) => (
          <div className="list-row" key={item.id}>
            <div>
              <strong>{item.name}</strong>
              <p>
                En casa: {formatNum(item.stock, 1)} {item.unit} · Compra: {formatNum(item.purchased, 1)} {item.unit} · Uso: {formatNum(item.used, 1)} {item.unit}
              </p>
              <p className="flex flex-wrap items-center gap-1.5">
                <span>
                  Sobrante: {formatNum(item.remaining, 1)} {item.unit} · Aprovechado: {formatNum(leftoverUsagePercent(item), 0)}%
                </span>
                {item.expiredStock > 0 && (
                  <Badge variant="warning">
                    Podrían caducar: {formatNum(item.expiredStock, 1)} {item.unit}
                  </Badge>
                )}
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
    <Alert variant="warning" className="mb-3">
      <AlertTriangle size={18} aria-hidden="true" />
      <AlertDescription>
        <div>{notice}</div>
        {onNavigate && (
          <div className="prereq-actions">
            <Button variant="secondary" size="sm" onClick={() => onNavigate("Perfiles")}>
              Ir a Perfiles
            </Button>
            <Button variant="secondary" size="sm" onClick={() => onNavigate("Recetas")}>
              Ir a Recetas
            </Button>
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}

function computeLeftoverCost(leftovers: State["leftovers"], products: State["products"]) {
  const byId = new Map(products.map((product) => [product.id, product]));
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
  const hasPrices = data.products.some((product) => product.price > 0 && product.size > 0);
  const leftoverEur = computeLeftoverCost(data.leftovers, data.products);
  return (
    <div className="kpi-strip">
      <Card className="kpi-card">
        <small className="kpi-label">Coste 14 días</small>
        <strong className="kpi-value">{formatEur(totalCost)}</strong>
        <span className="kpi-sub">{formatEur(totalCost / 28)} / persona y día</span>
      </Card>
      <Card className="kpi-card">
        <small className="kpi-label">Recetas únicas</small>
        <strong className="kpi-value">{uniqueRecipes}</strong>
        <span className="kpi-sub">de 56 comidas · se repiten sin aburrir</span>
      </Card>
      <Card className="kpi-card">
        <small className="kpi-label">Envases y despensa</small>
        <strong className="kpi-value">{pluralEs(data.shopping.length, "producto", "productos")}</strong>
        <span className="kpi-sub">{hasPrices ? `sobrante est. ${formatEur(leftoverEur)}` : "envases enteros optimizados"}</span>
      </Card>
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
    <Alert variant="warning" className="mb-3">
      <AlertDescription>
        {issues.map((issue) => (
          <div key={issue}>{issue}</div>
        ))}
        {onNavigate && (showProfiles || showRecipes) && (
          <div className="prereq-actions">
            {showProfiles && (
              <Button variant="secondary" size="sm" onClick={() => onNavigate("Perfiles")}>
                Ir a Perfiles
              </Button>
            )}
            {showRecipes && (
              <Button variant="secondary" size="sm" onClick={() => onNavigate("Recetas")}>
                Ir a Recetas
              </Button>
            )}
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
}

function hasExpiringStockWithoutStartDate(data: State) {
  return !data.optimizationOptions?.startDate && data.products.some((product) => product.stock > 0 && Boolean(product.expiresOn));
}

function MissingStartDateNotice({ data }: { data: State }) {
  if (!hasExpiringStockWithoutStartDate(data)) return null;
  return (
    <Alert variant="warning" className="mb-3">
      <AlertTriangle size={16} aria-hidden="true" />
      <AlertDescription>
        Tenéis productos en casa con fecha de caducidad. Indicad «Inicio del plan» en «Ajustes avanzados» para priorizarlos antes de que caduquen.
      </AlertDescription>
    </Alert>
  );
}

function countActiveLimits(options?: Options) {
  if (!options) return 0;
  const dateCount = options.startDate ? 1 : 0;
  const maxCount = options.maxRecipeRepetitions !== undefined ? 1 : 0;
  const categoryCount = Object.values(options.categoryMinimums || {}).filter(
    (value) => typeof value === "number" && Number.isFinite(value),
  ).length;
  return dateCount + maxCount + categoryCount;
}

function generateButtonLabel(busy: boolean, hasPlan: boolean) {
  if (busy) return "Calculando…";
  return hasPlan ? "Recalcular menú" : "Generar menú";
}

function TopConfirmShortcut({ show, onConfirm }: { show: boolean; onConfirm: () => void }) {
  if (!show) return null;
  return (
    <div className="row-actions" style={{ marginBottom: 16 }}>
      <Button className="confirm" onClick={onConfirm}>
        Confirmar y ver la compra <ArrowRight size={17} />
      </Button>
    </div>
  );
}

function PlanContent({
  data,
  busy,
  stale,
  dirty,
  showTopConfirm,
  onGenerate,
  onUpdateLock,
  onDiscardPending,
  onConfirm,
}: {
  data: State;
  busy: boolean;
  stale: boolean;
  dirty: boolean;
  showTopConfirm: boolean;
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
      <TopConfirmShortcut show={showTopConfirm} onConfirm={onConfirm} />
      <MenuReview
        data={data}
        busy={busy}
        stale={stale}
        dirty={dirty}
        updateLock={onUpdateLock}
        onGenerate={onGenerate}
        onDiscardPending={onDiscardPending}
      />
      <Button variant="secondary" className="confirm" disabled={busy || dirty || stale} onClick={onConfirm}>
        Confirmar y ver la compra <ArrowRight size={17} />
      </Button>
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
    <Alert className="calc-status flex-col gap-2">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <span>
          <span role="status" aria-live="polite">{humanizeCalcStatus(calcStatus)}</span>
          <span aria-hidden="true"> · {calcSeconds ?? 0} s</span>
        </span>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      <Progress indeterminate aria-label="Progreso del cálculo" />
    </Alert>
  );
}

function AdvancedSettingsDisclosure({
  options,
  data,
  ready,
  onUpdateOptions,
}: {
  options: Options;
  data: State;
  ready: boolean;
  onUpdateOptions: (patch: Partial<Options>) => void;
}) {
  const activeLimits = countActiveLimits(options);
  return (
    <details className="disclosure-card">
      <summary>
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>Ajustes avanzados y comparador de precios</span>
          {activeLimits > 0 && (
            <Badge variant="secondary">
              {pluralEs(activeLimits, "límite activo", "límites activos")}
            </Badge>
          )}
        </span>
      </summary>
      <div className="disclosure-body">
        <OptimizationSettings options={options} update={onUpdateOptions} />
        <ScenarioCompare data={data} canGenerate={ready} />
      </div>
    </details>
  );
}

function PlanToolbar({
  ready,
  recipeCount,
  showTopConfirm,
  busy,
  hasPlan,
  canGenerate,
  onGenerate,
}: {
  ready: boolean;
  recipeCount: number;
  showTopConfirm: boolean;
  busy: boolean;
  hasPlan: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
}) {
  const statusText = ready ? "Perfiles listos" : "Completad los objetivos de ambos perfiles";
  return (
    <div className="toolbar">
      <span>{statusText} · {pluralEs(recipeCount, "receta", "recetas")}</span>
      <div className="toolbar-actions">
        <Button variant={showTopConfirm ? "secondary" : "default"} disabled={busy || !canGenerate} onClick={onGenerate}>
          {generateButtonLabel(busy, hasPlan)} <Sparkles size={17} />
        </Button>
      </div>
    </div>
  );
}

export default function MenuPlanningPanel({
  data,
  ready,
  busy,
  calcStatus,
  calcSeconds,
  onCancel,
  stale,
  dirty,
  onGenerate,
  onUpdateOptions,
  onUpdateLock,
  onDiscardPending,
  onConfirm,
  onNavigate,
}: {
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
  const hasPlan = data.plan.length > 0;
  const showTopConfirm = hasPlan && !busy && !dirty && !stale;

  return (
    <>
      <div className="eyebrow muted">VUESTRO PLAN</div>
      <h1 className="page-title">Una quincena <em>para vosotros.</em></h1>
      <p className="intro">Generad un menú de 14 días, cambiad lo que no os apetezca y confirmad la lista de la compra.</p>
      <PlanToolbar
        ready={ready}
        recipeCount={data.recipes.length}
        showTopConfirm={showTopConfirm}
        busy={busy}
        hasPlan={hasPlan}
        canGenerate={canGenerate}
        onGenerate={onGenerate}
      />
      {!canGenerate && !busy && (
        <MenuPrerequisitesBanner
          issues={issues}
          ready={ready}
          hasRestrictions={hasRestrictions}
          hasRecipes={data.recipes.length > 0}
          onNavigate={onNavigate}
        />
      )}
      <MissingStartDateNotice data={data} />
      <CalcStatusBanner busy={busy} calcStatus={calcStatus} calcSeconds={calcSeconds} onCancel={onCancel} />
      <PlanNoticeBanner notice={data.planNotice} onNavigate={onNavigate} />
      <PlanContent
        data={data}
        busy={busy}
        stale={stale}
        dirty={dirty}
        showTopConfirm={showTopConfirm}
        onGenerate={onGenerate}
        onUpdateLock={onUpdateLock}
        onDiscardPending={onDiscardPending}
        onConfirm={onConfirm}
      />
      <AdvancedSettingsDisclosure
        options={data.optimizationOptions || {}}
        data={data}
        ready={ready}
        onUpdateOptions={onUpdateOptions}
      />
    </>
  );
}
