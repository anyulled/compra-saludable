"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy, Eye, EyeOff, ShoppingBasket } from "lucide-react";
import { formatEur } from "../lib/format.mjs";
import type { ShoppingItem, State } from "../lib/types";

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
        const usedIn = recipeMap.get(item.id) || [];
        return (
          <label className="list-row" key={item.id}>
            <input type="checkbox" checked={item.checked} onChange={(event) => onCheck(item.id, event.target.checked)} />
            <div className={item.checked ? "crossed" : ""}>
              <strong>{item.name}</strong>
              <p>{item.packages} × {item.size} {item.unit}</p>
              {usedIn.length > 0 && <p>Para: {usedIn.join(", ")}</p>}
            </div>
            <b>{formatEur(item.price * item.packages)}</b>
          </label>
        );
      })}
    </div>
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
}) {
  return (
    <div className="toolbar">
      <span>{checkedCount} de {itemCount} tachados · Faltan {formatEur(remainingTotal)}</span>
      <div className="toolbar-actions">
        <strong>Total: {formatEur(total)}</strong>
        <button
          type="button"
          className="secondary"
          aria-pressed={hideChecked}
          onClick={onToggleHide}
        >
          {hideChecked ? <Eye size={15} /> : <EyeOff size={15} />}
          {hideChecked ? "Mostrar todos" : "Ocultar tachados"}
        </button>
        <button type="button" className="secondary" disabled={pendingCount === 0} onClick={onCopy}>
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "Copiada ✓" : "Copiar lista"}
        </button>
      </div>
    </div>
  );
}

function ShoppingBody({ data, showPreviousList, total, onCheck, onGoToMenu }: {
  data: State;
  showPreviousList: boolean;
  total: number;
  onCheck: (id: string, checked: boolean) => void;
  onGoToMenu: () => void;
}) {
  const [hideChecked, setHideChecked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const timerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);
  const pendingItems = data.shopping.filter((item) => !item.checked);
  const checkedCount = data.shopping.length - pendingItems.length;
  const remainingTotal = pendingItems.reduce((sum, item) => sum + item.price * item.packages, 0);
  const progressPct = data.shopping.length > 0 ? Math.round((checkedCount / data.shopping.length) * 100) : 0;
  const visibleItems = hideChecked ? pendingItems : data.shopping;
  const recipeMap = recipeNamesByProduct(data);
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
      {showPreviousList && (
        <div className="warning" role="status">
          <span>
            Tenéis cambios pendientes en el menú. Esta lista corresponde al último menú generado.
          </span>
          <button type="button" className="text-button" onClick={onGoToMenu}>Ir al menú</button>
        </div>
      )}
      <ShoppingToolbar
        checkedCount={checkedCount}
        itemCount={data.shopping.length}
        pendingCount={pendingItems.length}
        remainingTotal={remainingTotal}
        total={total}
        hideChecked={hideChecked}
        copied={copied}
        onToggleHide={() => setHideChecked((prev) => !prev)}
        onCopy={handleCopy}
      />
      {copyError && <p className="warning" role="alert">{copyError}</p>}
      <div className="shopping-progress" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
        <span style={{ width: `${progressPct}%` }} />
      </div>
      <ShoppingRows items={visibleItems} recipeMap={recipeMap} onCheck={onCheck} />
    </>
  );
}

export default function ShoppingPanel({ data, stale, dirty, total, onCheck, onGoToMenu }: {
  data: State;
  stale: boolean;
  dirty: boolean;
  total: number;
  onCheck: (id: string, checked: boolean) => void;
  onGoToMenu: () => void;
}) {
  const hasItems = data.shopping.length > 0;
  const ready = data.confirmed && !stale && !dirty;
  const showPreviousList = hasItems && !ready && (dirty || stale);
  return (
    <>
      <div className="eyebrow muted">VUESTRA LISTA</div>
      <h1 className="page-title">Todo listo <em>para comprar.</em></h1>
      <p className="intro">Una lista compartida y sincronizada entre vosotros dos para ir al súper sin olvidar nada.</p>
      {!ready && !showPreviousList ? (
        <div className="empty">
          <ShoppingBasket size={28} />
          <h2>La lista llegará después.</h2>
          <p>Generad o recalculad y confirmad primero vuestro menú.</p>
          <button className="secondary" onClick={onGoToMenu}>Ir al menú</button>
        </div>
      ) : (
        <ShoppingBody data={data} showPreviousList={showPreviousList} total={total} onCheck={onCheck} onGoToMenu={onGoToMenu} />
      )}
    </>
  );
}
