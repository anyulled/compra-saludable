"use client";
import { useEffect, useRef, useState } from "react";
import { PackagePlus, Plus } from "lucide-react";
import { formatDateEs, formatEur, formatProductSource, normalizeForSearch } from "../lib/format.mjs";
import type { Product } from "../lib/types";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function NumberField({ label, value, onChange, step = "1" }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: string;
}) {
  return (
    <Field label={label}>
      <Input
        type="number"
        min="0"
        step={step}
        value={value || ""}
        onChange={(event) => onChange(Number(event.target.value) || 0)}
      />
    </Field>
  );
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

function parseDraftNumber(raw: string, minPositive: boolean): { value: number | null; error: string } {
  if (raw.trim() === "") return { value: null, error: "" };
  const parsed = parseNonNegative(raw);
  if (parsed === null || (minPositive && parsed <= 0)) {
    return {
      value: null,
      error: minPositive ? "El tamaño del envase debe ser mayor que 0." : "",
    };
  }
  return { value: parsed, error: "" };
}

function validateNewProduct(value: Product): string[] {
  const errors: string[] = [];
  if (!value.name.trim()) errors.push("Indicad un nombre para el producto.");
  if (!Number.isFinite(value.size) || value.size <= 0) {
    errors.push("El tamaño del envase debe ser mayor que 0.");
  }
  if (!Number.isFinite(value.price) || value.price <= 0) {
    errors.push("El precio por envase debe ser mayor que 0.");
  }
  return errors;
}

function DraftNumberInput({
  value,
  step = "0.1",
  className,
  ariaLabel,
  fallback = 0,
  minPositive = false,
  onCommit,
}: {
  value: number;
  step?: string;
  className?: string;
  ariaLabel?: string;
  fallback?: number;
  minPositive?: boolean;
  onCommit: (next: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  const [lastSynced, setLastSynced] = useState(value);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const timerRef = useRef<number | null>(null);

  if (value !== lastSynced) {
    setLastSynced(value);
    setDraft(String(value));
    setError("");
    setNotice("");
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
    const result = parseDraftNumber(raw, minPositive);
    if (useFallback && result.error) {
      setError("");
      setDraft(String(fallback));
      setNotice(`Valor restaurado: ${fallback} (debe ser mayor que 0).`);
      return;
    }
    setError(result.error);
    if (result.value !== null) setNotice("");
    const next = result.value ?? (useFallback ? fallback : null);
    if (next === null) return;
    if (useFallback) setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  const handleChange = (raw: string) => {
    setDraft(raw);
    setNotice("");
    if (error && parseDraftNumber(raw, minPositive).value !== null) setError("");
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
    <>
      <Input
        type="number"
        min={minPositive ? "0.01" : "0"}
        step={step}
        className={className}
        aria-label={ariaLabel}
        aria-invalid={error ? true : undefined}
        value={draft}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={() => commitDraft(draft, true)}
        onKeyDown={handleKeyDown}
      />
      {error && <span className="field-error" role="alert">{error}</span>}
      {notice && <span className="help" role="status">{notice}</span>}
    </>
  );
}

function ProductEntry({ value, onChange, onAdd }: {
  value: Product;
  onChange: (value: Product) => void;
  onAdd: () => void;
}) {
  const [errors, setErrors] = useState<string[]>([]);
  const formattedSource = formatProductSource(value.source);
  const showSourcePreview = Boolean(formattedSource && formattedSource !== value.source.trim());

  const handleChange = (next: Product) => {
    if (errors.length > 0) setErrors(validateNewProduct(next));
    onChange(next);
  };

  const handleAdd = () => {
    const validationErrors = validateNewProduct(value);
    if (validationErrors.length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors([]);
    onAdd();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Añadir producto</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="form-grid three">
          <Field label="Nombre">
            <Input
              value={value.name}
              aria-invalid={errors.length > 0 && !value.name.trim() ? true : undefined}
              onChange={(e) => handleChange({ ...value, name: e.target.value })}
              placeholder="Ej. Garbanzos cocidos"
            />
          </Field>
          <Field label="Unidad">
            <select value={value.unit} onChange={(e) => handleChange({ ...value, unit: e.target.value })}>
              <option>g</option>
              <option>ml</option>
              <option>unidades</option>
            </select>
          </Field>
          <NumberField label="Tamaño del envase" value={value.size} onChange={(size) => handleChange({ ...value, size })} />
          <NumberField label="Precio por envase (€)" value={value.price} onChange={(price) => handleChange({ ...value, price })} step="0.01" />
          <NumberField label="Existencias en casa" value={value.stock} onChange={(stock) => handleChange({ ...value, stock })} />
          <Field label="Caducidad de existencias (opcional)">
            <Input type="date" value={value.expiresOn || ""} onChange={(e) => handleChange({ ...value, expiresOn: e.target.value || undefined })} />
          </Field>
          <Field label="Origen del dato">
            <Input value={value.source} onChange={(e) => handleChange({ ...value, source: e.target.value })} />
            {showSourcePreview && <span className="help">{formattedSource}</span>}
          </Field>
        </div>
        {errors.length > 0 && (
          <Alert variant="destructive" role="alert">
            <AlertDescription>{errors.join(" ")}</AlertDescription>
          </Alert>
        )}
        <div>
          <Button onClick={handleAdd}><Plus size={17} aria-hidden="true" /> Añadir producto</Button>
        </div>
      </CardContent>
    </Card>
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
        <Button
          variant="destructiveOutline"
          size="sm"
          aria-label={`Eliminar producto ${product.name}`}
          onClick={() => setConfirmingDelete(true)}
        >
          Eliminar producto
        </Button>
      </div>
    );
  }
  return (
    <div className="row-actions">
      <span className="confirm-inline">
        <span>¿Eliminar?</span>
        <Button
          variant="destructiveOutline"
          size="sm"
          aria-label={`Confirmar eliminación de ${product.name}`}
          onClick={() => {
            setConfirmingDelete(false);
            onDelete(product);
          }}
        >
          Confirmar
        </Button>
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Cancelar eliminación de ${product.name}`}
          onClick={() => setConfirmingDelete(false)}
        >
          Cancelar
        </Button>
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
              <Badge variant="warning" className="mt-1">Cad. {formatDateEs(product.expiresOn)}</Badge>
            )}
          </div>
          <div className="row-actions">
            <label className="field" style={{ marginBottom: 0 }}>
              <span>Existencias ({product.unit})</span>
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
          <summary>Editar producto o precio</summary>
          <div className="product-details-body">
            <div className="form-grid three">
              <Field label="Nombre"><Input aria-label={`Nombre de ${product.name}`} value={product.name} onChange={(e) => update(product.id, { name: e.target.value })} /></Field>
              <Field label="Tamaño del envase"><DraftNumberInput ariaLabel={`Tamaño del envase de ${product.name}`} value={product.size} fallback={product.size} minPositive onCommit={(size) => update(product.id, { size })} /></Field>
              <Field label="Unidad"><select aria-label={`Unidad de ${product.name}`} value={product.unit} onChange={(e) => update(product.id, { unit: e.target.value })}><option value="g">g</option><option value="ml">ml</option><option value="unidades">unidades</option></select></Field>
              <Field label="Precio por envase (€)"><DraftNumberInput ariaLabel={`Precio por envase de ${product.name} (€)`} value={product.price} step="0.01" onCommit={(price) => update(product.id, { price })} /></Field>
              <Field label="Caducidad de existencias"><Input type="date" aria-label={`Caducidad de existencias de ${product.name}`} value={product.expiresOn || ""} onChange={(e) => update(product.id, { expiresOn: e.target.value || undefined })} /></Field>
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
  const search = normalizeForSearch(filter).trim();
  const visible = search
    ? products.filter((item) => normalizeForSearch(item.name).includes(search))
    : products;
  return (
    <>
      <div className="eyebrow muted">VUESTRA DESPENSA</div>
      <h1 className="page-title">Productos <em>y envases.</em></h1>
      <p className="intro">Solo tenéis que tocar aquí si queréis descontar lo que ya tenéis en casa o actualizar algún precio.</p>
      <details className="disclosure-card" open={products.length === 0 || Boolean(product.name)}>
        <summary>Añadir producto o consultar en Mercadona</summary>
        <div className="disclosure-body">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Consultar Mercadona</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="help">Pegad el enlace de tienda.mercadona.es o el número final del producto (precios orientativos de Mercadona · CP 08191).</p>
              <form
                className="lookup"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!query.trim()) return;
                  onLookup();
                }}
              >
                <Input aria-label="Identificador o enlace de Mercadona" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej. 10005" />
                <Button type="submit" variant="secondary" disabled={busy || !query.trim()}>{busy ? "Consultando…" : "Consultar producto"}</Button>
              </form>
            </CardContent>
          </Card>
          <ProductEntry value={product} onChange={setProduct} onAdd={onAdd} />
        </div>
      </details>
      {products.length === 0 ? (
        <Card className="empty">
          <CardContent className="flex flex-col items-center gap-2 pt-6">
            <PackagePlus size={28} aria-hidden="true" />
            <h2>Vuestra despensa está vacía.</h2>
            <p>
              Añadid productos manualmente o consultad precios en Mercadona arriba para empezar a calcular el coste real y aprovechar lo que ya tenéis en casa.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2 pb-3">
            <CardTitle className="text-base">En el catálogo</CardTitle>
            <Badge variant="secondary">{visible.length}</Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <div className="filter-bar">
              <Input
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
          </CardContent>
        </Card>
      )}
    </>
  );
}
