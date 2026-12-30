import { ShoppingBasket } from "lucide-react";
import type { ShoppingItem, State } from "../lib/types";

function ShoppingRows({ items, onCheck }: {
  items: ShoppingItem[];
  onCheck: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="list shopping">
      {items.map((item) => (
        <label className="list-row" key={item.id}>
          <input type="checkbox" checked={item.checked} onChange={(event) => onCheck(item.id, event.target.checked)} />
          <div className={item.checked ? "crossed" : ""}>
            <strong>{item.name}</strong>
            <p>{item.packages} × {item.size} {item.unit}</p>
          </div>
          <b>{(item.price * item.packages).toFixed(2)} €</b>
        </label>
      ))}
    </div>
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
  const checkedCount = data.shopping.filter((item) => item.checked).length;
  const progressPct = data.shopping.length > 0 ? Math.round((checkedCount / data.shopping.length) * 100) : 0;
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
        <>
          {showPreviousList && (
            <div className="warning" role="status">
              <span>
                Tenéis cambios pendientes en el menú. Esta lista corresponde al último menú generado.
              </span>
              <button type="button" className="text-button" onClick={onGoToMenu}>Ir al menú</button>
            </div>
          )}
          <div className="toolbar">
            <span>{checkedCount} de {data.shopping.length} productos tachados</span>
            <strong>Estimación: {total.toFixed(2)} €</strong>
          </div>
          <div className="shopping-progress" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${progressPct}%` }} />
          </div>
          <ShoppingRows items={data.shopping} onCheck={onCheck} />
        </>
      )}
    </>
  );
}
