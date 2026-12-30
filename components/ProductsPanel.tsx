"use client";
import { useState } from "react";
import { Plus } from "lucide-react";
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

function ProductEntry({ value, onChange, onAdd }: {
  value: Product;
  onChange: (value: Product) => void;
  onAdd: () => void;
}) {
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
        <Field label="Origen del dato"><input value={value.source} onChange={(e) => onChange({ ...value, source: e.target.value })} /></Field>
      </div>
      <button className="primary" onClick={onAdd}><Plus size={17} /> Añadir producto</button>
    </section>
  );
}

function updatePositiveField(
  id: string,
  field: "size" | "stock" | "price",
  raw: string,
  update: (id: string, patch: Partial<Product>) => void,
) {
  if (raw === "") return;
  const value = Number(raw);
  if (Number.isFinite(value) && value >= 0) update(id, { [field]: value });
}

function ProductRow({ product, update, onDelete }: {
  product: Product;
  update: (id: string, patch: Partial<Product>) => void;
  onDelete?: (product: Product) => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  return (
    <div className="list-row product-card">
      <div className="product-card-body">
        <div className="recipe-card-head">
          <div>
            <strong>{product.name}</strong>
            <p>{product.size} {product.unit} / envase · {product.stock} {product.unit} en casa</p>
          </div>
          <b>{product.price.toFixed(2)} €</b>
        </div>
        <details className="product-details">
          <summary>Editar existencias o precio</summary>
          <div className="product-details-body">
            <div className="form-grid three">
              <Field label="Nombre"><input value={product.name} onChange={(e) => update(product.id, { name: e.target.value })} /></Field>
              <Field label="Tamaño del envase"><input type="number" min="0" step="0.1" value={product.size} onChange={(e) => updatePositiveField(product.id, "size", e.target.value, update)} /></Field>
              <Field label="Unidad"><select value={product.unit} onChange={(e) => update(product.id, { unit: e.target.value })}><option value="g">g</option><option value="ml">ml</option><option value="unidades">unidades</option></select></Field>
              <Field label={`Existencias actuales (${product.unit})`}><input type="number" min="0" step="0.1" value={product.stock} onChange={(e) => updatePositiveField(product.id, "stock", e.target.value, update)} /></Field>
              <Field label="Precio por envase (€)"><input type="number" min="0" step="0.01" value={product.price} onChange={(e) => updatePositiveField(product.id, "price", e.target.value, update)} /></Field>
              <Field label="Caducidad de existencias"><input type="date" value={product.expiresOn || ""} onChange={(e) => update(product.id, { expiresOn: e.target.value || undefined })} /></Field>
            </div>
            {onDelete && (
              <div className="row-actions">
                {!confirmingDelete ? (
                  <button type="button" className="secondary danger-button" onClick={() => setConfirmingDelete(true)}>
                    Eliminar producto
                  </button>
                ) : (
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
                )}
              </div>
            )}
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
            <p className="help">Pega el enlace o identificador de un producto (precios orientativos para 08191).</p>
            <div className="lookup">
              <input aria-label="Identificador o enlace de Mercadona" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ej. 10005" />
              <button className="secondary" disabled={busy} onClick={onLookup}>{busy ? "Consultando…" : "Consultar producto"}</button>
            </div>
          </section>
          <ProductEntry value={product} onChange={setProduct} onAdd={onAdd} />
        </div>
      </details>
      {products.length > 0 && (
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
