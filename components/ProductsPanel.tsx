"use client";
import { useEffect, useRef, useState } from "react";
import { PackagePlus, Plus } from "lucide-react";
import { formatDateEs, formatEur, formatProductSource } from "../lib/format.mjs";
import type { Product } from "../lib/types";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function NumberField({ label, value, onChange, step = "1" }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: string;
}) {
  return <Field label={label}><input type="number" min="0" step={step} value={value || ""} onChange={(event) => onChange(Number(event.target.value) || 0)} /></Field>;
}

function positiveOrZero(value: number): number | null {
  if (value >= 0) return value;
  return null;
}

function parseFiniteNonNegative(value: number): number | null {
  if (Number.isFinite(value)) return positiveOrZero(value);
  return null;
}

function parseNonNegative(raw: string): number | null {
  if (raw.trim() === "") return null;
  return parseFiniteNonNegative(Number(raw));
}

function DraftNumberInput({
  value,
  step = "0.1",
  className,
  ariaLabel,
  fallback = 0,
  onCommit,
}: {
  value: number;
  step?: string;
  className?: string;
  ariaLabel?: string;
  fallback?: number;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [lastSynced, setLastSynced] = useState(value);
  const timerRef = useRef<number | null>(null);

  if (value !== lastSynced) {
    setLastSynced(value);
    setDraft(String(value));
  }

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const commitDraft = (raw: string, useFallback: boolean) => {
    clearTimer();
    const parsed = parseNonNegative(raw);
    const next = parsed ?? (useFallback ? fallback : null);
    if (next === null) return;
    if (useFallback) setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  const handleChange = (raw: string) => {
    setDraft(raw);
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      commitDraft(raw, false);
    }, 500);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft(draft, true);
    }
  };

  return (
    <input
      type="number"
      min="0"
      step={step}
      className={className}
      aria-label={ariaLabel}
      value={draft}
      onChange={(event) => handleChange(event.target.value)}
      onBlur={() => commitDraft(draft, true)}
      onKeyDown={handleKeyDown}
    />
  );
}

function ProductEntry({ value, onChange, onAdd }: {
  value: Product;
  onChange: (value: Product) => void;
  onAdd: () => void;
}) {
  const formattedSource = formatProductSource(value.source);
  const showSourcePreview = Boolean(formattedSource && formattedSource !== value.source.trim());
  return (
    <section className="card">
      <h2>Añadir producto</h2>
      <div className="form-grid three">
        <Field label="Nombre"><input value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} placeholder="Ej. Garbanzos cocidos" /></Field>
        <Field label="Unidad"><select value={value.unit} onChange={(e) => onChange({ ...value, unit: e.target.value })}><option>g</option><option>ml</option><option>unidades</option></select></Field>
        <NumberField label="Tamaño del envase" value={value.size} onChange={(size) => onChange({ ...value, size })} />
        <NumberField label="Precio por envase (€)" value={value.price} onChange={(price) => onChange({ ...value, price })} step="0.01" />
        <NumberField label="Existencias en casa" value={value.stock} onChange={(stock) => onChange({ ...value, stock })} />
        <Field label="Caducidad de existencias (opcional)"><input type="date" value={value.expiresOn || ""} onChange={(e) => onChange({ ...value, expiresOn: e.target.value || undefined })} /></Field>
        <Field label="Origen del dato">
          <input value={value.source} onChange={(e) => onChange({ ...value, source: e.target.value })} />
          {showSourcePreview && <span className="help">{formattedSource}</span>}
        </Field>
      </div>
      <button className="primary" onClick={onAdd}><Plus size={17} /> Añadir producto</button>
    </section>
  );
}

function ProductDeleteControls({ product, onDelete }: {
  product: Product;
  onDelete?: (product: Product) => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  if (!onDelete) return null;
  if (!confirmingDelete) {
    return (
      <div className="row-actions">
        <button type="button" className="secondary danger-button" onClick={() => setConfirmingDelete(true)}>
          Eliminar producto
        </button>
      </div>
    );
  }
  return (
    <div className="row-actions">
      <span className="confirm-inline">
        <span>¿Eliminar?</span>
        <button
          type="button"
          className="secondary danger-button"
          onClick={() => {
            setConfirmingDelete(false);
            onDelete(product);
          }}
        >
          Confirmar
        </button>
        <button type="button" className="secondary" onClick={() => setConfirmingDelete(false)}>
          Cancelar
        </button>
      </span>
    </div>
  );
}

function productMeta(product: Product) {
  const parts = [
    `${product.size} ${product.unit} / envase`,
    `${product.stock} ${product.unit} en casa`,
  ];
  const sourceLabel = formatProductSource(product.source);
  if (sourceLabel) parts.push(sourceLabel);
  return parts.join(" · ");
}

function ProductRow({ product, update, onDelete }: {
  product: Product;
  update: (id: string, patch: Partial<Product>) => void;
  onDelete?: (product: Product) => void;
}) {
  return (
    <div className="list-row product-card">
      <div className="product-card-body">
        <div className="recipe-card-head">
          <div>
            <strong>{product.name}</strong>
            <p>{productMeta(product)}</p>
            {product.expiresOn && (
              <span className="expiry-badge">Cad. {formatDateEs(product.expiresOn)}</span>
            )}
          </div>
          <div className="row-actions">
            <label className="field" style={{ marginBottom: 0 }}>
              <span>Existencias</span>
              <DraftNumberInput
                value={product.stock}
                className="inline-stock-input"
                ariaLabel={`Existencias de ${product.name} (${product.unit})`}
                onCommit={(stock) => update(product.id, { stock })}
              />
            </label>
            <b>{formatEur(product.price)}</b>
          </div>
        </div>
        <details className="product-details">
          <summary>Editar existencias o precio</summary>
          <div className="product-details-body">
            <div className="form-grid three">
              <Field label="Nombre"><input aria-label={`Nombre de ${product.name}`} value={product.name} onChange={(e) => update(product.id, { name: e.target.value })} /></Field>
              <Field label="Tamaño del envase"><DraftNumberInput ariaLabel={`Tamaño del envase de ${product.name}`} value={product.size} fallback={product.size} onCommit={(size) => update(product.id, { size })} /></Field>
              <Field label="Unidad"><select aria-label={`Unidad de ${product.name}`} value={product.unit} onChange={(e) => update(product.id, { unit: e.target.value })}><option value="g">g</option><option value="ml">ml</option><option value="unidades">unidades</option></select></Field>
              <Field label={`Existencias actuales (${product.unit})`}><DraftNumberInput ariaLabel={`Existencias actuales de ${product.name} (${product.unit})`} value={product.stock} onCommit={(stock) => update(product.id, { stock })} /></Field>
              <Field label="Precio por envase (€)"><DraftNumberInput ariaLabel={`Precio por envase de ${product.name} (€)`} value={product.price} step="0.01" onCommit={(price) => update(product.id, { price })} /></Field>
              <Field label="Caducidad de existencias"><input type="date" aria-label={`Caducidad de existencias de ${product.name}`} value={product.expiresOn || ""} onChange={(e) => update(product.id, { expiresOn: e.target.value || undefined })} /></Field>
            </div>
            <ProductDeleteControls product={product} onDelete={onDelete} />
          </div>
        </details>
      </div>
    </div>
  );
}

export default function ProductsPanel({ products, product, setProduct, query, setQuery, busy, onLookup, onAdd, onUpdate, onDelete }: {
  products: Product[];
  product: Product;
  setProduct: (product: Product) => void;
  query: string;
  setQuery: (query: string) => void;
  busy: boolean;
  onLookup: () => void;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<Product>) => void;
  onDelete?: (product: Product) => void;
}) {
  const [filter, setFilter] = useState("");
  const search = filter.trim().toLocaleLowerCase("es");
  const visible = search
    ? products.filter((item) => item.name.toLocaleLowerCase("es").includes(search))
    : products;
  return (
    <>
      <div className="eyebrow muted">VUESTRA DESPENSA</div>
      <h1 className="page-title">Productos <em>y envases.</em></h1>
      <p className="intro">Solo tenéis que tocar aquí si queréis descontar lo que ya tenéis en casa o actualizar algún precio.</p>
      <details className="disclosure-card" open={products.length === 0 || Boolean(product.name)}>
        <summary>Añadir producto o consultar en Mercadona</summary>
        <div className="disclosure-body">
          <section className="card">
            <h2>Consultar Mercadona</h2>
            <p className="help">Pega el enlace de tienda.mercadona.es o el número final del producto (precios orientativos de Mercadona · CP 08191).</p>
            <div className="lookup">
              <input aria-label="Identificador o enlace de Mercadona" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej. 10005" />
              <button className="secondary" disabled={busy} onClick={onLookup}>{busy ? "Consultando…" : "Consultar producto"}</button>
            </div>
          </section>
          <ProductEntry value={product} onChange={setProduct} onAdd={onAdd} />
        </div>
      </details>
      {products.length === 0 ? (
        <div className="empty">
          <PackagePlus size={28} />
          <h2>Vuestra despensa está vacía.</h2>
          <p>
            Añadid productos manualmente o consultad precios en Mercadona arriba para empezar a calcular el coste real y aprovechar lo que ya tenéis en casa.
          </p>
        </div>
      ) : (
        <section className="card">
          <div className="card-head">
            <h2>En el catálogo ({visible.length})</h2>
          </div>
          <div className="filter-bar">
            <input
              type="search"
              aria-label="Buscar producto"
              placeholder="Buscar producto por nombre…"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          <div className="list">
            {visible.length === 0 ? (
              <p className="help">No hay productos que coincidan con la búsqueda.</p>
            ) : (
              visible.map((item) => <ProductRow key={item.id} product={item} update={onUpdate} onDelete={onDelete} />)
            )}
          </div>
        </section>
      )}
    </>
  );
}
