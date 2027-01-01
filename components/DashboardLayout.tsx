"use client";
import { useRef } from "react";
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
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import { Progress } from "./ui/progress";
import {
  humanizeCalcStatus,
  primaryNavForTab,
  uncheckedShoppingCount,
} from "../lib/dashboard-state.mjs";
import type { State } from "../lib/types";

export type DashboardTab = "Inicio" | "Perfiles" | "Recetas" | "Biblioteca" | "Productos" | "Menú" | "Compra";

type PrimaryNavId = "Inicio" | "Menú" | "Compra" | "Recetas" | "Ajustes";
type NavItem = { id: PrimaryNavId; target: DashboardTab; label: string; icon: LucideIcon; count?: number; countSuffix?: string; dirty?: boolean };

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
            {item.dirty && (
              <>
                <span
                  aria-hidden="true"
                  title="Cambios sin guardar en el editor"
                  className="inline-block size-2 shrink-0 rounded-full bg-[#b07c16]"
                />
                <span className="sr-only">, cambios sin guardar</span>
              </>
            )}
            {item.count !== undefined && item.count > 0 && (
              <Badge
                variant={active ? "default" : "secondary"}
                className="nav-count"
                title={String(item.count)}
              >
                {item.count > 99 ? "99+" : item.count}
                {item.countSuffix && <span className="sr-only"> {item.countSuffix}</span>}
              </Badge>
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
    <div className="calc-banner">
      <div className="calc-banner-row">
        <span>
          <span role="status" aria-live="polite">{humanizeCalcStatus(calcStatus)}</span>
          <span aria-hidden="true"> · {seconds} s</span>
        </span>
        <Button variant="secondary" size="sm" onClick={() => onCancelCalc?.()}>
          Cancelar
        </Button>
      </div>
      <Progress indeterminate aria-label="Progreso del cálculo" />
    </div>
  );
}

function blockingOverlayLabel(persistingUpload: boolean, importProgress: string, blockingLabel?: string) {
  if (blockingLabel) return blockingLabel;
  if (persistingUpload) return "Guardando el borrador compartido…";
  return importProgress || "Procesando…";
}

const TAB_DISPLAY_LABELS: Record<DashboardTab, string> = {
  Inicio: "Inicio",
  Perfiles: "Perfiles",
  Recetas: "Recetas",
  Biblioteca: "Archivos y progreso",
  Productos: "Productos y despensa",
  Menú: "Menú",
  Compra: "Compra",
};

function LayoutTopbar({ tab, email, isSaving, downloadCurrent }: {
  tab: DashboardTab;
  email: string;
  isSaving: boolean;
  downloadCurrent: () => void;
}) {
  const signOutFormRef = useRef<HTMLFormElement | null>(null);
  const avatarInitial = email.slice(0, 1).toUpperCase() || "M";
  return (
    <header className="topbar">
      <div className="mobile-brand">
        <span className="brand-icon"><Leaf size={16} aria-hidden="true" /></span>
        <strong>Mesa</strong>
      </div>
      <span className="topbar-breadcrumb">VUESTRO ESPACIO <span className="slash">/</span> {TAB_DISPLAY_LABELS[tab].toUpperCase()}</span>
      <div className="topbar-actions">
        <Badge
          variant={isSaving ? "warning" : "success"}
          className={`save-pill${isSaving ? " saving" : ""}`}
        >
          {isSaving ? "Guardando…" : "Guardado"}
        </Badge>
        <span className="location topbar-secondary" title="Precios orientativos de la tienda Mercadona 08191">Mercadona · CP 08191</span>
        <form ref={signOutFormRef} action="/auth/signout" method="post" className="hidden" aria-hidden="true" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="icon"
              className="avatar"
              title={email}
              aria-label={email ? `Menú de cuenta (${email})` : "Menú de cuenta"}
            >
              {avatarInitial}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{email || "Cuenta"}</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={downloadCurrent}>
              Descargar copia (JSON)
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => signOutFormRef.current?.requestSubmit()}>
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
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
      {importing && !isBlocking && tab !== "Biblioteca" && (
        <div className="import-status-banner" role="status" aria-live="polite">
          {importProgress || "Importando PDF…"}
        </div>
      )}
    </>
  );
}

function countPendingRecipeItems(data: State) {
  const pendingDrafts = (data.drafts || []).filter(
    (draft) => draft.status !== "reviewed" && draft.status !== "discarded",
  ).length;
  const missingSodium = data.recipes.filter((recipe) => !Number.isFinite(recipe.sodiumMg)).length;
  const unresolvedKeys = new Set<string>();
  for (const recipe of data.recipes) {
    for (const ingredient of recipe.ingredients || []) {
      if (!ingredient.productId && !ingredient.ignoredForMercadona && ingredient.name?.trim()) {
        unresolvedKeys.add(`${ingredient.name.trim().toLocaleLowerCase("es")}|${ingredient.unit || "g"}`);
      }
    }
  }
  return pendingDrafts + missingSodium + unresolvedKeys.size;
}

function buildNavItems(data: State, hasUnsavedRecipe = false): NavItem[] {
  const pendingCount = uncheckedShoppingCount(data.shopping);
  const pendingRecipeCount = countPendingRecipeItems(data);
  return [
    { id: "Inicio", target: "Inicio", label: "Inicio", icon: Home },
    { id: "Menú", target: "Menú", label: "Menú", icon: CalendarDays },
    { id: "Compra", target: "Compra", label: "Compra", icon: ShoppingBasket, count: pendingCount, countSuffix: pendingCount === 1 ? "pendiente" : "pendientes" },
    { id: "Recetas", target: "Recetas", label: "Recetas", icon: ChefHat, count: pendingRecipeCount, countSuffix: pendingRecipeCount === 1 ? "pendiente" : "pendientes", dirty: hasUnsavedRecipe },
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
  blockingLabel,
  storageStatus,
  calcBusy,
  calcStatus,
  calcSeconds,
  onCancelCalc,
  hasUnsavedRecipe = false,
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
  blockingLabel?: string;
  storageStatus?: string;
  calcBusy?: boolean;
  calcStatus?: string;
  calcSeconds?: number;
  onCancelCalc?: () => void;
  hasUnsavedRecipe?: boolean;
}) {
  const isBlocking = blocking ?? persistingUpload;
  const activeNav = primaryNavForTab(tab) as PrimaryNavId;
  const navItems = buildNavItems(data, hasUnsavedRecipe);
  return (
    <>
      <a href="#main-content" className="skip-link">Saltar al contenido principal</a>
      <div className="shell" inert={isBlocking || undefined}>
        <aside className="sidebar">
          <div className="brand"><span className="brand-icon"><Leaf size={19} /></span><div><strong>Mesa</strong><small>COMER BIEN, JUNTOS</small></div></div>
          <nav aria-label="Navegación principal">
            <NavButtons items={navItems} activeNav={activeNav} onTabChange={onTabChange} />
          </nav>
          <div className="side-note"><span className="side-spark"><Sparkles size={17} /></span><strong>Un poco de planificación,</strong><p>mucho más tiempo para disfrutar.</p></div>
          <div className="side-bottom">HECHO PARA VUESTRA MESA <Leaf size={16} aria-hidden="true" /></div>
        </aside>
        <div className="main-column">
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
          <main id="main-content" tabIndex={-1} className="main outline-none">
            {children}
          </main>
        </div>
        <nav className="bottom-nav" aria-label="Navegación móvil">
          <NavButtons items={navItems} activeNav={activeNav} onTabChange={onTabChange} />
        </nav>
      </div>
      {isBlocking && (
        <div className="workspace-save-overlay" role="status">
          {blockingOverlayLabel(persistingUpload, importProgress, blockingLabel)}
        </div>
      )}
    </>
  );
}
