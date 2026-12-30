import { BookOpen, CalendarDays, Check, ChefHat, Leaf, ShoppingBasket, Sparkles, Users } from "lucide-react";
import type { State } from "../lib/types";

export type DashboardTab = "Inicio" | "Perfiles" | "Recetas" | "Biblioteca" | "Productos" | "Menú" | "Compra";

type NavItem = { id: DashboardTab; label: string; icon: typeof Leaf; count?: number };

function NavGroup({ label, items, tab, onTabChange }: {
  label: string;
  items: NavItem[];
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
}) {
  return (
    <div className="nav-group">
      <div className="nav-group-label">{label}</div>
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button key={item.id} aria-label={item.label} className={tab === item.id ? "nav active" : "nav"} onClick={() => onTabChange(item.id)}>
            <Icon size={18} />
            {item.label}
            {item.count !== undefined && item.count > 0 && <span className="nav-count" aria-hidden="true">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

function blockingOverlayLabel(persistingUpload: boolean, importProgress: string) {
  if (persistingUpload) return "Guardando el borrador compartido…";
  return importProgress || "Procesando…";
}

export default function DashboardLayout({ children, email, tab, onTabChange, data, downloadCurrent, importing, persistingUpload, importProgress, blocking }: {
  children: React.ReactNode;
  email: string;
  tab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  data: State;
  downloadCurrent: () => void;
  importing: boolean;
  persistingUpload: boolean;
  importProgress: string;
  blocking?: boolean;
}) {
  const isBlocking = blocking ?? persistingUpload;
  const dailyItems: NavItem[] = [
    { id: "Inicio", label: "Inicio", icon: Leaf },
    { id: "Menú", label: "Menú", icon: CalendarDays },
    { id: "Compra", label: "Compra", icon: Check, count: data.shopping.length },
  ];
  const libraryItems: NavItem[] = [
    { id: "Recetas", label: "Recetas", icon: ChefHat, count: data.recipes.length },
    { id: "Perfiles", label: "Perfiles", icon: Users },
    { id: "Productos", label: "Productos", icon: ShoppingBasket },
    { id: "Biblioteca", label: "Biblioteca", icon: BookOpen },
  ];
  return (
    <>
      <div className="shell" inert={isBlocking || undefined}>
        <aside className="sidebar">
          <div className="brand"><span className="brand-icon"><Leaf size={19} /></span><div><strong>mesa</strong><small>COMER BIEN, JUNTOS</small></div></div>
          <nav>
            <NavGroup label="DÍA A DÍA" items={dailyItems} tab={tab} onTabChange={onTabChange} />
            <NavGroup label="RECETARIO Y AJUSTES" items={libraryItems} tab={tab} onTabChange={onTabChange} />
          </nav>
          <div className="side-note"><span className="side-spark"><Sparkles size={17} /></span><strong>Un poco de planificación,</strong><p>mucho más tiempo para disfrutar.</p></div>
          <div className="side-bottom">HECHO PARA VUESTRA MESA <span>♥</span></div>
        </aside>
        <main className="main">
          <header className="topbar">
            <span className="topbar-breadcrumb">VUESTRO ESPACIO <span className="slash">/</span> {tab.toUpperCase()}</span>
            <div className="topbar-actions">
              <button className="text-button topbar-secondary" onClick={downloadCurrent}>Descargar copia</button>
              <span className="location topbar-secondary">◉ &nbsp; 08191</span>
              <span className="avatar" title={email} aria-label={email || "Cuenta"}>{email.slice(0, 1).toUpperCase() || "M"}</span>
              <form action="/auth/signout" method="post" className="signout-form"><button className="text-button" type="submit">Cerrar sesión</button></form>
            </div>
          </header>
          {importing && !isBlocking && (
            <div className="import-status-banner" role="status" aria-live="polite">
              {importProgress || "Importando PDF…"}
            </div>
          )}
          {children}
        </main>
      </div>
      {isBlocking && (
        <div className="workspace-save-overlay" role="status">
          {blockingOverlayLabel(persistingUpload, importProgress)}
        </div>
      )}
    </>
  );
}
