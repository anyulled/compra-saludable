"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, Copy, Eye, EyeOff, MoreHorizontal, RotateCcw, ShoppingBasket, X } from "lucide-react";
import { formatEur, pluralEs } from "../lib/format.mjs";
import { groupShoppingByAisle } from "../lib/shopping-aisles.mjs";
import type { ShoppingItem, State } from "../lib/types";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent } from "./ui/card";
import { Checkbox } from "./ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Progress } from "./ui/progress";

type AisleGroup = {
  aisle: string;
  items: ShoppingItem[];
};

function appendUniqueName(list: string[], name: string) {
  if (!list.includes(name)) list.push(name);
}

function addRecipeToProductMap(map: Map<string, string[]>, productId: string, recipeName: string) {
  const list = map.get(productId) ?? [];
  appendUniqueName(list, recipeName);
  map.set(productId, list);
}

function recipeNamesByProduct(data: State): Map<string, string[]> {
  const recipeById = new Map(data.recipes.map((recipe) => [recipe.id, recipe]));
  const result = new Map<string, string[]>();
  for (const item of data.plan) {
    const recipe = recipeById.get(item.recipeId);
    if (!recipe) continue;
    for (const ingredient of recipe.ingredients) {
      if (ingredient.productId) addRecipeToProductMap(result, ingredient.productId, recipe.name);
    }
  }
  return result;
}

function unlinkedActiveIngredientNames(data: State): string[] {
  const recipeById = new Map(data.recipes.map((recipe) => [recipe.id, recipe]));
  const names = new Set<string>();
  for (const item of data.plan) {
    const recipe = recipeById.get(item.recipeId);
    if (!recipe) continue;
    for (const ingredient of recipe.ingredients) {
      const trimmed = ingredient.name?.trim();
      if (!ingredient.productId && !ingredient.ignoredForMercadona && trimmed) {
        names.add(trimmed);
      }
    }
  }
  return Array.from(names);
}

function formatUsedIn(usedIn: string[]) {
  if (usedIn.length === 0) return "";
  const shown = usedIn.slice(0, 2).join(", ");
  const extra = usedIn.length - 2;
  return extra > 0 ? `${shown} +${extra} más` : shown;
}

function formatUnlinkedPreview(names: string[]) {
  const shown = names.slice(0, 3).join(", ");
  const extra = names.length - 3;
  return extra > 0 ? `${shown} +${extra} más` : shown;
}

function previousListMessage(stale: boolean, dirty: boolean) {
  if (dirty && stale) {
    return "Tenéis cambios pendientes en el menú y en los perfiles o la despensa. Esta lista corresponde al último menú generado.";
  }
  if (dirty) {
    return "Tenéis cambios pendientes en el menú. Esta lista corresponde al último menú generado.";
  }
  return "Habéis cambiado perfiles, productos o recetas desde el último cálculo. Esta lista corresponde al último menú generado.";
}

function formatShoppingText(items: ShoppingItem[]) {
  return items
    .filter((item) => !item.checked)
    .map(
      (item) =>
        `- [ ] ${item.name} (${item.packages} × ${item.size} ${item.unit}) — ${formatEur(item.price * item.packages)}`,
    )
    .join("\n");
}

async function copyPendingList(
  items: ShoppingItem[],
  onSuccess: () => void,
  onError: (message: string) => void,
) {
  const pending = items.filter((item) => !item.checked);
  if (pending.length === 0) return;
  const writeText = navigator.clipboard?.writeText;
  if (!writeText) {
    onError("No se pudo copiar automáticamente en este navegador.");
    return;
  }
  try {
    await writeText.call(navigator.clipboard, formatShoppingText(pending));
    onSuccess();
  } catch {
    onError("No se pudo copiar automáticamente en este navegador.");
  }
}

function ShoppingRows({ items, recipeMap, onCheck }: {
  items: ShoppingItem[];
  recipeMap: Map<string, string[]>;
  onCheck: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="list shopping">
      {items.map((item) => {
        const usedInLabel = formatUsedIn(recipeMap.get(item.id) || []);
        return (
          <label className="list-row cursor-pointer" key={item.id}>
            <Checkbox
              checked={item.checked}
              onCheckedChange={(checked) => onCheck(item.id, checked === true)}
            />
            <div className={item.checked ? "min-w-0 flex-1 crossed" : "min-w-0 flex-1"}>
              <strong>{item.name}</strong>
              <p>{item.packages} × {item.size} {item.unit}</p>
              {usedInLabel && <p className="shopping-usage">Para: {usedInLabel}</p>}
            </div>
            <b className="shrink-0 whitespace-nowrap tabular-nums">
              {formatEur(item.price * item.packages)}
            </b>
          </label>
        );
      })}
    </div>
  );
}

function pendingFirst(items: ShoppingItem[]) {
  return [...items.filter((item) => !item.checked), ...items.filter((item) => item.checked)];
}

function AisleGroups({ items, recipeMap, onCheck }: {
  items: ShoppingItem[];
  recipeMap: Map<string, string[]>;
  onCheck: (id: string, checked: boolean) => void;
}) {
  const groups = groupShoppingByAisle(items) as AisleGroup[];
  return (
    <>
      {groups.map(({ aisle, items: aisleItems }) => (
        <section className="aisle-group" key={aisle} aria-label={aisle}>
          <h2 className="aisle-heading">
            <span>{aisle}</span>
            <Badge variant="secondary">{aisleItems.length}</Badge>
          </h2>
          <ShoppingRows items={pendingFirst(aisleItems)} recipeMap={recipeMap} onCheck={onCheck} />
        </section>
      ))}
    </>
  );
}

function UncheckAllControl({
  checkedCount,
  onUncheckAll,
}: {
  checkedCount: number;
  onUncheckAll?: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (checkedCount === 0) return null;
  if (!confirming) {
    return (
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setConfirming(true)}
      >
        <RotateCcw size={14} aria-hidden="true" />
        Desmarcar todos
      </Button>
    );
  }
  return (
    <span className="confirm-inline">
      <span>¿Desmarcar todos?</span>
      <Button
        variant="destructiveOutline"
        size="sm"
        onClick={() => {
          setConfirming(false);
          onUncheckAll?.();
        }}
      >
        Sí, desmarcar
      </Button>
      <Button variant="secondary" size="sm" onClick={() => setConfirming(false)}>
        Cancelar
      </Button>
    </span>
  );
}

function ShoppingToolbar({
  checkedCount,
  itemCount,
  pendingCount,
  remainingTotal,
  total,
  hideChecked,
  copied,
  onToggleHide,
  onCopy,
  onUncheckAll,
}: {
  checkedCount: number;
  itemCount: number;
  pendingCount: number;
  remainingTotal: number;
  total: number;
  hideChecked: boolean;
  copied: boolean;
  onToggleHide: () => void;
  onCopy: () => void;
  onUncheckAll?: () => void;
}) {
  return (
    <div className="toolbar">
      <span>{checkedCount} de {itemCount} comprados · Faltan {formatEur(remainingTotal)}</span>
      <div className="toolbar-actions">
        <strong>Total: {formatEur(total)}</strong>
        <UncheckAllControl checkedCount={checkedCount} onUncheckAll={onUncheckAll} />
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={hideChecked}
          onClick={onToggleHide}
        >
          {hideChecked ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}
          {hideChecked ? "Mostrar todos" : "Ocultar comprados"}
        </Button>
        <Button variant="secondary" size="sm" disabled={pendingCount === 0} onClick={onCopy}>
          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
          {copied ? "Copiada ✓" : "Copiar lista"}
        </Button>
      </div>
    </div>
  );
}

function UnlinkedWarning({
  names,
  onGoToRecipes,
}: {
  names: string[];
  onGoToRecipes?: () => void;
}) {
  if (names.length === 0) return null;
  return (
    <Alert variant="warning" className="mb-3 flex-wrap items-center justify-between">
      <AlertTriangle size={16} aria-hidden="true" />
      <AlertDescription>
        Hay {pluralEs(names.length, "ingrediente sin vincular", "ingredientes sin vincular")} en vuestro menú activo ({formatUnlinkedPreview(names)}). No se incluyen en esta lista.
      </AlertDescription>
      {onGoToRecipes && (
        <Button variant="secondary" size="sm" onClick={onGoToRecipes}>
          Revisar en Recetas
        </Button>
      )}
    </Alert>
  );
}

function computeShoppingStats(items: ShoppingItem[]) {
  const pendingItems = items.filter((item) => !item.checked);
  const checkedCount = items.length - pendingItems.length;
  const remainingTotal = pendingItems.reduce((sum, item) => sum + item.price * item.packages, 0);
  const progressPct = items.length > 0 ? Math.round((checkedCount / items.length) * 100) : 0;
  return { pendingItems, checkedCount, remainingTotal, progressPct };
}

function ShoppingAlerts({
  showPreviousList,
  stale,
  dirty,
  unlinkedNames,
  onGoToMenu,
  onGoToRecipes,
}: {
  showPreviousList: boolean;
  stale: boolean;
  dirty: boolean;
  unlinkedNames: string[];
  onGoToMenu: () => void;
  onGoToRecipes?: () => void;
}) {
  return (
    <>
      {showPreviousList && (
        <Alert variant="warning" className="mb-3 flex-wrap items-center justify-between">
          <AlertTriangle size={16} aria-hidden="true" />
          <AlertDescription>{previousListMessage(stale, dirty)}</AlertDescription>
          <Button variant="link" size="sm" onClick={onGoToMenu}>Ir al menú</Button>
        </Alert>
      )}
      <UnlinkedWarning names={unlinkedNames} onGoToRecipes={onGoToRecipes} />
    </>
  );
}

function ShoppingListContent({
  hideChecked,
  hasItems,
  visibleItems,
  recipeMap,
  onCheck,
  onShowAll,
}: {
  hideChecked: boolean;
  hasItems: boolean;
  visibleItems: ShoppingItem[];
  recipeMap: Map<string, string[]>;
  onCheck: (id: string, checked: boolean) => void;
  onShowAll: () => void;
}) {
  if (hideChecked && visibleItems.length === 0 && hasItems) {
    return (
      <div className="flex flex-col items-start gap-2">
        <p className="help m-0">¡Todo comprado! Ya tenéis toda la compra.</p>
        <Button type="button" size="sm" variant="secondary" onClick={onShowAll}>
          Mostrar todos
        </Button>
      </div>
    );
  }
  return <AisleGroups items={visibleItems} recipeMap={recipeMap} onCheck={onCheck} />;
}

function latestHiddenCheckedId(items: ShoppingItem[], hideChecked: boolean, stack: string[]) {
  if (!hideChecked) return null;
  for (let i = stack.length - 1; i >= 0; i -= 1) {
    const id = stack[i];
    if (items.some((item) => item.id === id && item.checked)) return id;
  }
  return null;
}

function ShoppingUndoInline({
  show,
  undoSeconds,
  className,
  onUndo,
  onDismiss,
  onPauseChange,
}: {
  show: boolean;
  undoSeconds: number;
  className: string;
  onUndo: () => void;
  onDismiss: () => void;
  onPauseChange: (paused: boolean) => void;
}) {
  if (!show) return null;
  return (
    <Alert
      className={className}
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
      onFocus={() => onPauseChange(true)}
      onBlur={() => onPauseChange(false)}
    >
      <AlertDescription>Artículo marcado como comprado.</AlertDescription>
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground tabular-nums" aria-hidden="true">
          {`${undoSeconds} s`}
        </span>
        <Button size="sm" variant="secondary" onClick={onUndo}>
          Deshacer
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Cerrar aviso de deshacer"
          onClick={onDismiss}
        >
          <X size={15} aria-hidden="true" />
        </Button>
      </div>
    </Alert>
  );
}

function MobileBarResetConfirm({
  show,
  onConfirm,
  onCancel,
}: {
  show: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!show) return null;
  return (
    <div className="confirm-inline justify-between">
      <span>¿Desmarcar todos?</span>
      <div className="flex items-center gap-1.5">
        <Button variant="destructiveOutline" size="sm" onClick={onConfirm}>
          Sí, desmarcar
        </Button>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

function ShoppingMobileBar({
  pendingCount,
  checkedCount,
  remainingTotal,
  total,
  hideChecked,
  copied,
  copyError,
  showUndoHidden,
  undoSeconds,
  mobileConfirmReset,
  setMobileConfirmReset,
  onToggleHide,
  onCopy,
  onUndoHide,
  onDismissUndo,
  onPauseUndo,
  onResetChecked,
}: {
  pendingCount: number;
  checkedCount: number;
  remainingTotal: number;
  total: number;
  hideChecked: boolean;
  copied: boolean;
  copyError: string;
  showUndoHidden: boolean;
  undoSeconds: number;
  mobileConfirmReset: boolean;
  setMobileConfirmReset: (next: boolean) => void;
  onToggleHide: () => void;
  onCopy: () => void;
  onUndoHide: () => void;
  onDismissUndo: () => void;
  onPauseUndo: (paused: boolean) => void;
  onResetChecked: () => void;
}) {
  const expanded = mobileConfirmReset || showUndoHidden || Boolean(copyError);
  const toggleIcon = hideChecked ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />;
  const toggleLabel = hideChecked ? "Ver todos" : "Ver pendientes";
  return (
    <div
      className="shopping-mobile-bar"
      aria-label="Resumen rápido de compra"
      data-expanded={expanded ? "true" : undefined}
    >
      {copyError && (
        <p className="m-0 text-xs font-medium text-destructive" role="alert">
          {copyError}
        </p>
      )}
      <ShoppingUndoInline
        show={showUndoHidden}
        undoSeconds={undoSeconds}
        className="hidden flex-wrap items-center justify-between gap-2 py-1.5 max-[650px]:flex"
        onUndo={onUndoHide}
        onDismiss={onDismissUndo}
        onPauseChange={onPauseUndo}
      />
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-sm font-semibold tabular-nums text-foreground">
            {`${pendingCount} pendientes · ${formatEur(remainingTotal)}`}
          </span>
          <span className="block text-xs tabular-nums text-muted-foreground">
            {`Total ${formatEur(total)}`}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button variant="secondary" size="sm" aria-pressed={hideChecked} onClick={onToggleHide}>
            {toggleIcon}
            {toggleLabel}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Acciones de la lista">
                <MoreHorizontal size={14} aria-hidden="true" />
                Acciones
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem disabled={pendingCount === 0} onSelect={onCopy}>
                {copied ? "Lista copiada ✓" : "Copiar pendientes"}
              </DropdownMenuItem>
              {checkedCount > 0 && (
                <DropdownMenuItem onSelect={() => setMobileConfirmReset(true)}>
                  Desmarcar todos
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <MobileBarResetConfirm
        show={mobileConfirmReset && checkedCount > 0}
        onConfirm={onResetChecked}
        onCancel={() => setMobileConfirmReset(false)}
      />
    </div>
  );
}

function ShoppingBody({
  data,
  showPreviousList,
  stale,
  dirty,
  total,
  onCheck,
  onGoToMenu,
  onGoToRecipes,
  onUncheckAll,
}: {
  data: State;
  showPreviousList: boolean;
  stale: boolean;
  dirty: boolean;
  total: number;
  onCheck: (id: string, checked: boolean) => void;
  onGoToMenu: () => void;
  onGoToRecipes?: () => void;
  onUncheckAll?: () => void;
}) {
  const [hideChecked, setHideChecked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const [hiddenStack, setHiddenStack] = useState<string[]>([]);
  const [undoSeconds, setUndoSeconds] = useState(12);
  const [undoPaused, setUndoPaused] = useState(false);
  const [mobileConfirmReset, setMobileConfirmReset] = useState(false);
  const timerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);
  const { pendingItems, checkedCount, remainingTotal, progressPct } = computeShoppingStats(data.shopping);
  const visibleItems = hideChecked ? pendingItems : data.shopping;
  const recipeMap = recipeNamesByProduct(data);
  const unlinkedNames = unlinkedActiveIngredientNames(data);
  const lastHiddenId = latestHiddenCheckedId(data.shopping, hideChecked, hiddenStack);
  const showUndoHidden = Boolean(lastHiddenId);
  useEffect(() => {
    if (!showUndoHidden || undoPaused) return undefined;
    if (undoSeconds <= 0) {
      const expire = window.setTimeout(() => setHiddenStack([]), 0);
      return () => window.clearTimeout(expire);
    }
    const tick = window.setTimeout(() => setUndoSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(tick);
  }, [showUndoHidden, undoPaused, undoSeconds]);

  const handleCheck = (id: string, checked: boolean) => {
    if (hideChecked && checked) {
      setUndoPaused(false);
      setUndoSeconds(12);
      setHiddenStack((prev) => [...prev.filter((item) => item !== id), id]);
    } else if (!checked) {
      setHiddenStack((prev) => prev.filter((item) => item !== id));
    }
    onCheck(id, checked);
  };

  const handleUndoHide = () => {
    if (!lastHiddenId) return;
    setHiddenStack((prev) => prev.filter((item) => item !== lastHiddenId));
    onCheck(lastHiddenId, false);
  };

  const handleToggleHide = () => {
    setHideChecked((prev) => {
      if (prev) setHiddenStack([]);
      return !prev;
    });
  };

  const handleCopy = () => {
    setCopyError("");
    void copyPendingList(
      data.shopping,
      () => {
        setCopied(true);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          setCopied(false);
        }, 2000);
      },
      (message) => {
        setCopied(false);
        setCopyError(message);
      },
    );
  };

  return (
    <>
      <ShoppingAlerts
        showPreviousList={showPreviousList}
        stale={stale}
        dirty={dirty}
        unlinkedNames={unlinkedNames}
        onGoToMenu={onGoToMenu}
        onGoToRecipes={onGoToRecipes}
      />
      <div className="shopping-desktop-toolbar">
        <ShoppingToolbar
          checkedCount={checkedCount}
          itemCount={data.shopping.length}
          pendingCount={pendingItems.length}
          remainingTotal={remainingTotal}
          total={total}
          hideChecked={hideChecked}
          copied={copied}
          onToggleHide={handleToggleHide}
          onCopy={handleCopy}
          onUncheckAll={() => {
            setHiddenStack([]);
            onUncheckAll?.();
          }}
        />
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {copied ? "Lista copiada al portapapeles." : showUndoHidden ? "Artículo marcado como comprado. Disponible opción para deshacer." : ""}
      </span>
      {copyError && (
        <Alert variant="destructive" role="alert" className="mb-3 max-[650px]:hidden">
          <AlertDescription>{copyError}</AlertDescription>
        </Alert>
      )}
      <ShoppingUndoInline
        show={showUndoHidden}
        undoSeconds={undoSeconds}
        className="mb-3 flex-wrap items-center justify-between gap-2 py-2 max-[650px]:hidden"
        onUndo={handleUndoHide}
        onDismiss={() => setHiddenStack([])}
        onPauseChange={setUndoPaused}
      />
      <div className="mb-1 hidden items-center justify-between text-xs text-muted-foreground tabular-nums max-[650px]:flex">
        <span>{`${checkedCount} de ${data.shopping.length} comprados`}</span>
        <span>{`${progressPct} %`}</span>
      </div>
      <Progress value={progressPct} aria-label="Progreso de la compra" className="my-3" />
      <div className="shopping-mobile-content">
        <ShoppingListContent
          hideChecked={hideChecked}
          hasItems={data.shopping.length > 0}
          visibleItems={visibleItems}
          recipeMap={recipeMap}
          onCheck={handleCheck}
          onShowAll={handleToggleHide}
        />
      </div>
      <ShoppingMobileBar
        pendingCount={pendingItems.length}
        checkedCount={checkedCount}
        remainingTotal={remainingTotal}
        total={total}
        hideChecked={hideChecked}
        copied={copied}
        copyError={copyError}
        showUndoHidden={showUndoHidden}
        undoSeconds={undoSeconds}
        mobileConfirmReset={mobileConfirmReset}
        setMobileConfirmReset={setMobileConfirmReset}
        onToggleHide={handleToggleHide}
        onCopy={handleCopy}
        onUndoHide={handleUndoHide}
        onDismissUndo={() => setHiddenStack([])}
        onPauseUndo={setUndoPaused}
        onResetChecked={() => {
          setMobileConfirmReset(false);
          setHiddenStack([]);
          onUncheckAll?.();
        }}
      />
    </>
  );
}

function emptyShoppingPrompt(data: State) {
  if (data.shopping.length === 0 && (data.plan || []).length > 0) {
    return "Confirmad vuestro menú para ver la lista.";
  }
  return "Generad o recalculad y confirmad primero vuestro menú.";
}

export default function ShoppingPanel({
  data,
  stale,
  dirty,
  total,
  onCheck,
  onGoToMenu,
  onGoToRecipes,
  onUncheckAll,
}: {
  data: State;
  stale: boolean;
  dirty: boolean;
  total: number;
  onCheck: (id: string, checked: boolean) => void;
  onGoToMenu: () => void;
  onGoToRecipes?: () => void;
  onUncheckAll?: () => void;
}) {
  const hasItems = data.shopping.length > 0;
  const ready = data.confirmed && !stale && !dirty;
  const showPreviousList = hasItems && !ready && (dirty || stale);
  return (
    <>
      <div className="shopping-page-header">
        <div className="eyebrow muted">VUESTRA LISTA</div>
        <h1 className="page-title">Todo listo <em>para comprar.</em></h1>
        <p className="intro">Una lista compartida y sincronizada entre vosotros dos para ir al súper sin olvidar nada.</p>
      </div>
      {!ready && !showPreviousList ? (
        <Card className="empty">
          <CardContent className="flex flex-col items-center gap-2 pt-6">
            <ShoppingBasket size={28} aria-hidden="true" />
            <h2>La lista llegará después.</h2>
            <p>{emptyShoppingPrompt(data)}</p>
            <Button variant="secondary" onClick={onGoToMenu}>Ir al menú</Button>
          </CardContent>
        </Card>
      ) : (
        <ShoppingBody
          data={data}
          showPreviousList={showPreviousList}
          stale={stale}
          dirty={dirty}
          total={total}
          onCheck={onCheck}
          onGoToMenu={onGoToMenu}
          onGoToRecipes={onGoToRecipes}
          onUncheckAll={onUncheckAll}
        />
      )}
    </>
  );
}
