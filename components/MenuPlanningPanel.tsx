"use client";
import { useState } from "react";
import { AlertTriangle, ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { humanizeCalcStatus } from "../lib/dashboard-state.mjs";
import { formatEur, formatNum, pluralEs } from "../lib/format.mjs";
import type { Meal, State } from "../lib/types";
import MenuReview, { hasRequiredNutrients, ReviewPendingWarning } from "./MenuReview";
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

function MenuKpiStrip({ data, isOutdated = false }: { data: State; isOutdated?: boolean }) {
  const totalCost = data.shopping.reduce((sum, item) => sum + item.price * item.packages, 0);
  const uniqueRecipes = new Set(data.plan.map((item) => item.recipeId)).size;
  const hasPrices = data.products.some((product) => product.price > 0 && product.size > 0);
  const leftoverEur = computeLeftoverCost(data.leftovers, data.products);
  return (
    <div className="kpi-strip">
      <Card className="kpi-card">
        <div className="flex items-center justify-between gap-2">
          <small className="kpi-label">Coste 14 días</small>
          {isOutdated && <Badge variant="warning">Plan anterior</Badge>}
        </div>
        <strong className={isOutdated ? "kpi-value opacity-75" : "kpi-value"}>{formatEur(totalCost)}</strong>
        <span className="kpi-sub">{formatEur(totalCost / 28)} / persona y día</span>
      </Card>
      <Card className="kpi-card">
        <small className="kpi-label">Recetas únicas</small>
        <strong className="kpi-value">{uniqueRecipes}</strong>
        <span className="kpi-sub">{`de ${data.plan.length} comidas · se repiten sin aburrir`}</span>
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

function readyRecipeCount(data: State) {
  return data.recipes.filter((recipe) => recipe.approved && hasRequiredNutrients(data, recipe)).length;
}

function menuPrerequisiteIssues(data: State, ready: boolean, settingsErrorCount: number) {
  const issues: string[] = [];
  if (!ready) issues.push("Faltan los objetivos diarios de ambos perfiles.");
  if (hasProfileRestrictions(data)) {
    issues.push("Hay alergias o restricciones escritas en Perfiles; el menú automático está bloqueado hasta resolverlas.");
  }
  if (data.recipes.length === 0) {
    issues.push("Añadid al menos una receta revisada para poder generar el menú.");
  } else if (readyRecipeCount(data) === 0) {
    issues.push("Ninguna receta está lista aún: aprobad y completad el sodio o los nutrientes requeridos en Recetas.");
  }
  if (settingsErrorCount > 0) {
    issues.push("Hay valores fuera de rango en «Ajustes avanzados»; corregidlos o restablecedlos antes de calcular.");
  }
  return issues;
}

function PrerequisiteActions({
  showProfiles,
  showRecipes,
  showSettings,
  onNavigate,
  onOpenSettings,
}: {
  showProfiles: boolean;
  showRecipes: boolean;
  showSettings: boolean;
  onNavigate?: (tab: "Perfiles" | "Recetas") => void;
  onOpenSettings?: () => void;
}) {
  const buttons: Array<{ key: string; label: string; onClick: () => void }> = [];
  if (onNavigate && showProfiles) {
    buttons.push({ key: "profiles", label: "Ir a Perfiles", onClick: () => onNavigate("Perfiles") });
  }
  if (onNavigate && showRecipes) {
    buttons.push({ key: "recipes", label: "Ir a Recetas", onClick: () => onNavigate("Recetas") });
  }
  if (showSettings && onOpenSettings) {
    buttons.push({ key: "settings", label: "Abrir ajustes", onClick: onOpenSettings });
  }
  if (buttons.length === 0) return null;
  return (
    <div className="prereq-actions">
      {buttons.map((item) => (
        <Button key={item.key} variant="secondary" size="sm" onClick={item.onClick}>
          {item.label}
        </Button>
      ))}
    </div>
  );
}

function MenuPrerequisitesBanner({
  issues,
  ready,
  hasRestrictions,
  hasRecipes,
  settingsErrorCount,
  onNavigate,
  onOpenSettings,
}: {
  issues: string[];
  ready: boolean;
  hasRestrictions: boolean;
  hasRecipes: boolean;
  settingsErrorCount: number;
  onNavigate?: (tab: "Perfiles" | "Recetas") => void;
  onOpenSettings?: () => void;
}) {
  if (issues.length === 0) return null;
  return (
    <Alert variant="warning" className="mb-3">
      <AlertDescription>
        {issues.map((issue) => (
          <div key={issue}>{issue}</div>
        ))}
        <PrerequisiteActions
          showProfiles={!ready || hasRestrictions}
          showRecipes={!hasRecipes}
          showSettings={settingsErrorCount > 0}
          onNavigate={onNavigate}
          onOpenSettings={onOpenSettings}
        />
      </AlertDescription>
    </Alert>
  );
}

function hasExpiringStockWithoutStartDate(data: State) {
  return !data.optimizationOptions?.startDate && data.products.some((product) => product.stock > 0 && Boolean(product.expiresOn));
}

function MissingStartDateNotice({ data, onOpenSettings }: { data: State; onOpenSettings?: () => void }) {
  if (!hasExpiringStockWithoutStartDate(data)) return null;
  return (
    <Alert variant="warning" className="mb-3 flex-wrap items-center justify-between gap-2">
      <AlertTriangle size={16} aria-hidden="true" />
      <AlertDescription>
        Tenéis productos en casa con fecha de caducidad. Indicad «Inicio del plan» en «Ajustes avanzados» para priorizarlos antes de que caduquen.
      </AlertDescription>
      {onOpenSettings && (
        <Button variant="secondary" size="sm" onClick={onOpenSettings}>
          Abrir ajustes
        </Button>
      )}
    </Alert>
  );
}

function isPositiveLimit(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

function countActiveLimits(options?: Options) {
  if (!options) return 0;
  const dateCount = options.startDate ? 1 : 0;
  const maxCount = options.maxRecipeRepetitions !== undefined ? 1 : 0;
  const categoryCount = Object.values(options.categoryMinimums || {}).filter(isPositiveLimit).length;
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
  canGenerate,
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
  canGenerate: boolean;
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
  const confirmDisabled = busy || dirty || stale;
  return (
    <>
      <ReviewPendingWarning
        plan={data.plan}
        planLocks={data.planLocks}
        stale={stale}
        dirty={dirty}
        busy={busy}
        canGenerate={canGenerate}
        onGenerate={onGenerate}
        onDiscardPending={onDiscardPending}
      />
      <MenuKpiStrip data={data} isOutdated={stale || dirty} />
      <TopConfirmShortcut show={showTopConfirm} onConfirm={onConfirm} />
      <MenuReview
        data={data}
        busy={busy}
        stale={stale}
        dirty={dirty}
        canGenerate={canGenerate}
        hidePendingWarning
        updateLock={onUpdateLock}
        onGenerate={onGenerate}
        onDiscardPending={onDiscardPending}
      />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={confirmDisabled} onClick={onConfirm}>
          Confirmar y ver la compra <ArrowRight size={17} />
        </Button>
        {(dirty || stale) && !busy && (
          <span className="text-xs text-muted-foreground">Recalculad el menú para confirmar.</span>
        )}
      </div>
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

function OptimizerHelpDisclosure({ defaultOpen }: { defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [lastDefaultOpen, setLastDefaultOpen] = useState(defaultOpen);
  if (defaultOpen !== lastDefaultOpen) {
    setLastDefaultOpen(defaultOpen);
    if (defaultOpen) setOpen(true);
  }
  return (
    <details
      className="disclosure-card"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>¿Por qué puede tardar o usar un menú aproximado?</summary>
      <div className="disclosure-body">
        <p className="help">
          El optimizador busca primero una combinación exacta que cumpla todos vuestros objetivos diarios. Si tarda o usa un menú aproximado, podéis ajustar estas cuatro palancas:
        </p>
        <ul className="list-disc pl-5 text-[13px] leading-relaxed text-muted-foreground">
          <li>Revisad platos con «Fijar receta» que puedan chocar con los objetivos diarios.</li>
          <li>Confirmad el sodio o nutrientes pendientes de más recetas en Recetas para dar margen al motor.</li>
          <li>Relajad el máximo de repeticiones o los mínimos semanales en Ajustes avanzados.</li>
          <li>Comprobad que las calorías y macronutrientes diarios de Perfiles sean alcanzables con vuestro catálogo actual.</li>
        </ul>
      </div>
    </details>
  );
}

function AdvancedSettingsDisclosure({
  options,
  data,
  ready,
  open,
  onOpenChange,
  errorCount,
  onErrorCountChange,
  onUpdateOptions,
}: {
  options: Options;
  data: State;
  ready: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  errorCount: number;
  onErrorCountChange: (count: number) => void;
  onUpdateOptions: (patch: Partial<Options>) => void;
}) {
  const activeLimits = countActiveLimits(options);
  return (
    <details
      id="advanced-plan-settings"
      className="disclosure-card"
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
    >
      <summary>
        <span className="inline-flex flex-wrap items-center gap-2">
          <span>Ajustes avanzados y comparador de precios</span>
          {activeLimits > 0 && (
            <Badge variant="secondary">
              {pluralEs(activeLimits, "límite activo", "límites activos")}
            </Badge>
          )}
          {errorCount > 0 && (
            <Badge variant="destructive">
              {pluralEs(errorCount, "valor fuera de rango", "valores fuera de rango")}
            </Badge>
          )}
        </span>
      </summary>
      <div className="disclosure-body">
        <OptimizationSettings
          options={options}
          update={onUpdateOptions}
          onErrorCountChange={onErrorCountChange}
        />
        <ScenarioCompare data={data} canGenerate={ready} />
      </div>
    </details>
  );
}

function PlanToolbar({
  ready,
  readyCount,
  recipeCount,
  showTopConfirm,
  busy,
  hasPlan,
  canGenerate,
  onGenerate,
}: {
  ready: boolean;
  readyCount: number;
  recipeCount: number;
  showTopConfirm: boolean;
  busy: boolean;
  hasPlan: boolean;
  canGenerate: boolean;
  onGenerate: () => void;
}) {
  const statusText = ready ? "Perfiles listos" : "Completad los objetivos de ambos perfiles";
  const recipeText = readyCount < recipeCount
    ? `${readyCount} listas de ${pluralEs(recipeCount, "receta", "recetas")}`
    : pluralEs(recipeCount, "receta", "recetas");
  return (
    <div className="toolbar">
      <span>{statusText} · {recipeText}</span>
      <div className="toolbar-actions">
        <Button variant={showTopConfirm ? "secondary" : "default"} disabled={busy || !canGenerate} onClick={onGenerate}>
          {generateButtonLabel(busy, hasPlan)} <Sparkles size={17} />
        </Button>
      </div>
    </div>
  );
}

function focusAdvancedStartDate() {
  const target = document.getElementById("plan-start-date-input") || document.getElementById("advanced-plan-settings");
  target?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  target?.focus();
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
  const [settingsErrorCount, setSettingsErrorCount] = useState(0);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const hasRestrictions = hasProfileRestrictions(data);
  const issues = menuPrerequisiteIssues(data, ready, settingsErrorCount);
  const canGenerate = issues.length === 0;
  const hasPlan = data.plan.length > 0;
  const showTopConfirm = hasPlan && !busy && !dirty && !stale;
  const openAdvancedSettings = () => {
    setAdvancedOpen(true);
    window.requestAnimationFrame?.(focusAdvancedStartDate);
  };

  return (
    <>
      <div className="eyebrow muted">VUESTRO PLAN</div>
      <h1 className="page-title">Una quincena <em>para vosotros.</em></h1>
      <p className="intro">Generad un menú de 14 días, cambiad lo que no os apetezca y confirmad la lista de la compra.</p>
      <PlanToolbar
        ready={ready}
        readyCount={readyRecipeCount(data)}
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
          hasRecipes={readyRecipeCount(data) > 0}
          settingsErrorCount={settingsErrorCount}
          onNavigate={onNavigate}
          onOpenSettings={openAdvancedSettings}
        />
      )}
      <MissingStartDateNotice data={data} onOpenSettings={openAdvancedSettings} />
      <CalcStatusBanner busy={busy} calcStatus={calcStatus} calcSeconds={calcSeconds} onCancel={onCancel} />
      <PlanNoticeBanner notice={data.planNotice} onNavigate={onNavigate} />
      <PlanContent
        data={data}
        busy={busy}
        stale={stale}
        dirty={dirty}
        canGenerate={canGenerate}
        showTopConfirm={showTopConfirm}
        onGenerate={onGenerate}
        onUpdateLock={onUpdateLock}
        onDiscardPending={onDiscardPending}
        onConfirm={onConfirm}
      />
      <OptimizerHelpDisclosure defaultOpen={Boolean(data.planNotice)} />
      <AdvancedSettingsDisclosure
        options={data.optimizationOptions || {}}
        data={data}
        ready={ready}
        open={advancedOpen}
        onOpenChange={setAdvancedOpen}
        errorCount={settingsErrorCount}
        onErrorCountChange={setSettingsErrorCount}
        onUpdateOptions={onUpdateOptions}
      />
    </>
  );
}
