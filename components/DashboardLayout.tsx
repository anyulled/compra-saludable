import {
  CalendarDays,
  ChefHat,
  Home,
  Leaf,
  ShoppingBasket,
  SlidersHorizontal,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  humanizeCalcStatus,
  primaryNavForTab,
  uncheckedShoppingCount,
} from "../lib/dashboard-state.mjs";
import type { State } from "../lib/types";

export type DashboardTab = "Inicio" | "Perfiles" | "Recetas" | "Biblioteca" | "Productos" | "Menú" | "Compra";

type PrimaryNavId = "Inicio" | "Menú" | "Compra" | "Recetas" | "Ajustes";
type NavItem = { id: PrimaryNavId; target: DashboardTab; label: string; icon: LucideIcon; count?: number; countSuffix?: string };

function NavButtons({ items, activeNav, onTabChange }: {
  items: NavItem[];
  activeNav: PrimaryNavId;
  onTabChange: (tab: DashboardTab) => void;
}) {
  return (
    <>
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeNav === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={active ? "nav active" : "nav"}
            aria-current={active ? "page" : undefined}
            onClick={() => onTabChange(item.target)}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{item.label}</span>
            {item.count !== undefined && item.count > 0 && (
              <span className="nav-count">
                {item.count}
                {item.countSuffix && <span className="sr-only"> {item.countSuffix}</span>}
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}

function CalcBanner({ calcStatus, calcSeconds, onCancelCalc }: {
  calcStatus?: string;
  calcSeconds?: number;
  onCancelCalc?: () => void;
}) {
  const seconds = calcSeconds ?? 0;
  return (
    <div className="calc-banner" role="status" aria-live="polite">
      <div className="calc-banner-row">
        <span>{humanizeCalcStatus(calcStatus)} · {seconds} s</span>
        <button type="button" className="secondary" onClick={() => onCancelCalc?.()}>
          Cancelar
        </button>
      </div>
      <div className="calc-progress calc-progress-indeterminate" role="progressbar" aria-label="Cálculo en curso">
        <span />
      </div>
    </div>
  );
}

function blockingOverlayLabel(persistingUpload: boolean, importProgress: string) {
  if (persistingUpload) return "Guardando el borrador compartido…";
  return importProgress || "Procesando…";
}

function LayoutTopbar({ tab, email, isSaving, downloadCurrent }: {
  tab: DashboardTab;
  email: string;
  isSaving: boolean;
  downloadCurrent: () => void;
}) {
  return (
    <header className="topbar">
      <div className="mobile-brand">
        <span className="brand-icon"><Leaf size={16} aria-hidden="true" /></span>
        <strong>mesa</strong>
      </div>
      <span className="topbar-breadcrumb">VUESTRO ESPACIO <span className="slash">/</span> {tab.toUpperCase()}</span>
      <div className="topbar-actions">
        <span className={`save-pill${isSaving ? " saving" : ""}`} role="status" aria-live="polite">
          {isSaving ? "Guardando…" : "Guardado"}
        </span>
        <button type="button" className="text-button topbar-secondary" onClick={downloadCurrent}>Descargar copia</button>
        <span className="location topbar-secondary" title="Precios orientativos de la tienda Mercadona 08191">Mercadona · CP 08191</span>
        <details className="account-menu">
          <summary className="avatar" title={email} aria-label={email || "Cuenta"}>
            {email.slice(0, 1).toUpperCase() || "M"}
          </summary>
          <div className="account-menu-panel">
            <span className="account-menu-email">{email || "Cuenta"}</span>
            <button type="button" className="text-button" onClick={downloadCurrent}>Descargar copia</button>
          </div>
        </details>
        <form action="/auth/signout" method="post" className="signout-form"><button className="text-button" type="submit">Cerrar sesión</button></form>
      </div>
    </header>
  );
}

function LayoutBanners({ tab, calcBusy, calcStatus, calcSeconds, onCancelCalc, importing, isBlocking, importProgress }: {
  tab: DashboardTab;
  calcBusy?: boolean;
  calcStatus?: string;
  calcSeconds?: number;
  onCancelCalc?: () => void;
  importing: boolean;
  isBlocking: boolean;
  importProgress: string;
}) {
  return (
    <>
      {calcBusy && tab !== "Menú" && <CalcBanner calcStatus={calcStatus} calcSeconds={calcSeconds} onCancelCalc={onCancelCalc} />}
      {importing && !isBlocking && (
        <div className="import-status-banner" role="status" aria-live="polite">
          {importProgress || "Importando PDF…"}
        </div>
      )}
    </>
  );
}

function buildNavItems(data: State): NavItem[] {
  return [
    { id: "Inicio", target: "Inicio", label: "Inicio", icon: Home },
    { id: "Menú", target: "Menú", label: "Menú", icon: CalendarDays },
    { id: "Compra", target: "Compra", label: "Compra", icon: ShoppingBasket, count: uncheckedShoppingCount(data.shopping), countSuffix: "pendientes" },
    { id: "Recetas", target: "Recetas", label: "Recetas", icon: ChefHat, count: data.recipes.length },
    { id: "Ajustes", target: "Perfiles", label: "Ajustes", icon: SlidersHorizontal },
  ];
}

export default function DashboardLayout({
  children,
  email,
  tab,
  onTabChange,
  data,
  downloadCurrent,
  importing,
  persistingUpload,
  importProgress,
  blocking,
  storageStatus,
  calcBusy,
  calcStatus,
  calcSeconds,
  onCancelCalc,
}: {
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
  storageStatus?: string;
  calcBusy?: boolean;
  calcStatus?: string;
  calcSeconds?: number;
  onCancelCalc?: () => void;
}) {
  const isBlocking = blocking ?? persistingUpload;
  const activeNav = primaryNavForTab(tab) as PrimaryNavId;
  const navItems = buildNavItems(data);
  return (
    <>
      <div className="shell" inert={isBlocking || undefined}>
        <aside className="sidebar">
          <div className="brand"><span className="brand-icon"><Leaf size={19} /></span><div><strong>mesa</strong><small>COMER BIEN, JUNTOS</small></div></div>
          <nav aria-label="Navegación principal">
            <NavButtons items={navItems} activeNav={activeNav} onTabChange={onTabChange} />
          </nav>
          <div className="side-note"><span className="side-spark"><Sparkles size={17} /></span><strong>Un poco de planificación,</strong><p>mucho más tiempo para disfrutar.</p></div>
          <div className="side-bottom">HECHO PARA VUESTRA MESA <span>♥</span></div>
        </aside>
        <main className="main">
          <LayoutTopbar tab={tab} email={email} isSaving={storageStatus === "saving"} downloadCurrent={downloadCurrent} />
          <LayoutBanners
            tab={tab}
            calcBusy={calcBusy}
            calcStatus={calcStatus}
            calcSeconds={calcSeconds}
            onCancelCalc={onCancelCalc}
            importing={importing}
            isBlocking={isBlocking}
            importProgress={importProgress}
          />
          {children}
        </main>
        <nav className="bottom-nav" aria-label="Navegación móvil">
          <NavButtons items={navItems} activeNav={activeNav} onTabChange={onTabChange} />
        </nav>
      </div>
      {isBlocking && (
        <div className="workspace-save-overlay" role="status">
          {blockingOverlayLabel(persistingUpload, importProgress)}
        </div>
      )}
    </>
  );
}
