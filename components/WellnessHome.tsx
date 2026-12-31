"use client";
import Image from "next/image";
import {
  ArrowRight,
  CalendarDays,
  ChefHat,
  Droplets,
  Heart,
  Info,
  Sprout,
  Users,
  Wheat,
} from "lucide-react";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card } from "./ui/card";
import { profileObjectivesComplete } from "../lib/dashboard-state.mjs";
import { formatEur, pluralEs } from "../lib/format.mjs";
import type { State } from "../lib/types";

type Destination = "Perfiles" | "Recetas" | "Menú" | "Biblioteca" | "Compra";
type Props = {
  navigate: (destination: Destination) => void;
  data?: State;
  stale?: boolean;
  dirty?: boolean;
};

const evidence = [
  {
    icon: Heart,
    color: "salmon",
    tag: "SALUD HEPÁTICA",
    title: "Un progreso gradual",
    body: "Si hay sobrepeso u obesidad, una pérdida gradual del 3–5 % del peso corporal puede reducir la grasa del hígado; el objetivo y el ritmo deben acordarse individualmente.",
    source: "NIDDK · tratamiento del hígado graso",
    url: "https://www.niddk.nih.gov/health-information/liver-disease/nafld-nash/treatment",
  },
  {
    icon: Wheat,
    color: "sage",
    tag: "SALUD METABÓLICA",
    title: "La calidad también cuenta",
    body: "Las verduras, legumbres y cereales integrales aportan fibra. No existe un reparto ideal único para todas las personas.",
    source: "ADA · consenso de nutrición",
    url: "https://diabetesjournals.org/care/article/42/5/731/40480/Nutrition-Therapy-for-Adults-With-Diabetes-or",
  },
  {
    icon: Droplets,
    color: "butter",
    tag: "MENOS SODIO",
    title: "Una referencia, no una garantía",
    body: "La OMS recomienda en adultos menos de 2.000 mg de sodio al día, contando todos los alimentos.",
    source: "OMS · reducción de sodio",
    url: "https://www.who.int/news-room/fact-sheets/detail/sodium-reduction",
  },
  {
    icon: Sprout,
    color: "lavender",
    tag: "MENOPAUSIA Y HUESOS",
    title: "Cuidar la salud ósea",
    body: "Una alimentación equilibrada con fuentes de calcio, junto con actividad física de fuerza, contribuye al cuidado de los huesos.",
    source: "NHS · menopausia y bienestar",
    url: "https://www.nhs.uk/conditions/menopause-and-perimenopause/things-you-can-do/",
  },
];

function readyRecipesCount(data?: State) {
  return (data?.recipes ?? []).filter(
    (recipe) => recipe.approved && Number.isFinite(recipe.sodiumMg),
  ).length;
}

function profileStatusCopy(profilesReady: boolean, hasRestrictions: boolean) {
  if (hasRestrictions) {
    return {
      title: "Restricciones bloquean el menú",
      description: "Quitad o revisad alergias en Perfiles para poder generar el menú.",
    };
  }
  if (profilesReady) {
    return {
      title: "Objetivos listos",
      description: "Los dos perfiles están preparados.",
    };
  }
  return {
    title: "Faltan objetivos",
    description: "Configurad edad, peso y objetivos diarios.",
  };
}

function heroCta(
  profilesReady: boolean,
  hasRestrictions: boolean,
  recipesCount: number,
  planCount: number,
  needsRecalc: boolean,
  totalRecipes = 0,
): {
  primary: { label: string; destination: Destination };
  secondary?: { label: string; destination: Destination };
} {
  if (!profilesReady || hasRestrictions) {
    return { primary: { label: "Configurar perfiles", destination: "Perfiles" } };
  }
  if (recipesCount === 0) {
    return {
      primary: {
        label: totalRecipes > 0 ? "Completar recetas" : "Añadir recetas",
        destination: "Recetas",
      },
    };
  }
  if (planCount === 0) {
    return { primary: { label: "Generar menú de 14 días", destination: "Menú" } };
  }
  if (needsRecalc) {
    return {
      primary: { label: "Revisar menú", destination: "Menú" },
      secondary: { label: "Ver lista de la compra", destination: "Compra" },
    };
  }
  return {
    primary: { label: "Ver lista de la compra", destination: "Compra" },
    secondary: { label: "Revisar menú", destination: "Menú" },
  };
}

function planStatusTitle(planCount: number, needsRecalc: boolean) {
  if (planCount === 0) return "Por generar";
  if (needsRecalc) return "Menú por recalcular";
  return "Menú creado";
}

function recipeCardCopy(readyCount: number, totalCount: number) {
  if (readyCount > 0) {
    return {
      title: pluralEs(readyCount, "receta lista", "recetas listas"),
      description: "Ya podéis armar un menú con vuestras recetas.",
    };
  }
  if (totalCount > 0) {
    return {
      title: "Recetas por completar",
      description: `${pluralEs(totalCount, "receta guardada", "recetas guardadas")} aún necesitan aprobación o sodio confirmado.`,
    };
  }
  return {
    title: "Sin recetas aún",
    description: "Añadid o importad recetas para empezar.",
  };
}

function ReadinessStrip({
  data,
  profilesReady,
  hasRestrictions,
  needsRecalc,
  navigate,
}: {
  data?: State;
  profilesReady: boolean;
  hasRestrictions: boolean;
  needsRecalc: boolean;
  navigate: Props["navigate"];
}) {
  const profileCopy = profileStatusCopy(profilesReady, hasRestrictions);
  const readyCount = readyRecipesCount(data);
  const totalRecipes = data?.recipes.length ?? 0;
  const recipeCopy = recipeCardCopy(readyCount, totalRecipes);
  const plan = data?.plan ?? [];
  const planCount = plan.length;
  const uniqueRecipes = new Set(plan.map((item) => item.recipeId)).size;
  const planTotal = (data?.shopping ?? []).reduce((sum, item) => sum + item.price * item.packages, 0);
  const planDescription = planCount > 0
    ? `${pluralEs(uniqueRecipes, "receta distinta", "recetas distintas")} · ${formatEur(planTotal)} estimados.`
    : "Generad 14 días de comidas en un clic.";
  return (
    <section className="status-grid" aria-label="Resumen de vuestra mesa">
      <h2 className="sr-only">Resumen de vuestra mesa</h2>
      <Card className="status-card">
        <span className="status-icon"><Users size={18} /></span>
        <small>01 · PERFILES</small>
        <h3>{profileCopy.title}</h3>
        <p>{profileCopy.description}</p>
        <Button variant="secondary" onClick={() => navigate("Perfiles")}>
          Revisar perfiles <ArrowRight size={14} />
        </Button>
      </Card>
      <Card className="status-card">
        <span className="status-icon"><ChefHat size={18} /></span>
        <small>02 · RECETARIO</small>
        <h3>{recipeCopy.title}</h3>
        <p>{recipeCopy.description}</p>
        <Button variant="secondary" onClick={() => navigate("Recetas")}>
          Preparar recetas <ArrowRight size={14} />
        </Button>
      </Card>
      <Card className="status-card">
        <span className="status-icon"><CalendarDays size={18} /></span>
        <small>03 · MENÚ Y COMPRA</small>
        <h3>{planStatusTitle(planCount, needsRecalc)}</h3>
        <p>{planDescription}</p>
        <Button variant="secondary" onClick={() => navigate("Menú")}>
          {planCount === 0 ? "Generar menú" : "Explorar el menú"} <ArrowRight size={14} />
        </Button>
      </Card>
    </section>
  );
}

export default function WellnessHome({ navigate, data, stale, dirty }: Props) {
  const hasRestrictions = Boolean(data?.profiles.some((p) => p.restrictions?.trim()));
  const profilesReady = Boolean(data && data.profiles.every(profileObjectivesComplete));
  const readyCount = readyRecipesCount(data);
  const totalRecipes = data?.recipes.length ?? 0;
  const planCount = data?.plan.length ?? 0;
  const needsRecalc = planCount > 0 && Boolean(stale || dirty);
  const cta = heroCta(profilesReady, hasRestrictions, readyCount, planCount, needsRecalc, totalRecipes);
  const secondaryCta = cta.secondary;
  return (
    <div className="wellness-home">
      <section className="wellness-hero">
        <div className="wellness-hero-copy">
          <Badge variant="secondary" className="wellness-kicker">
            <span className="kicker-dot" /> PLANIFICACIÓN DE 14 DÍAS
          </Badge>
          <h1>
            Vuestra mesa,
            <br />
            <em>sin improvisar ni tirar comida.</em>
          </h1>
          <p>
            Elegimos recetas repetibles para aprovechar cada envase entero de
            Mercadona durante 14 días, equilibrando coste y nutrición para dos.
          </p>
          <div className="wellness-actions">
            <Button variant="default" size="lg" onClick={() => navigate(cta.primary.destination)}>
              {cta.primary.label} <ArrowRight size={16} />
            </Button>
            {secondaryCta && (
              <Button variant="secondary" size="lg" onClick={() => navigate(secondaryCta.destination)}>
                {secondaryCta.label}
              </Button>
            )}
          </div>
        </div>
        <div className="wellness-hero-art">
          <Image
            src="/images/mesa-saludable.jpg"
            alt="Una mesa para dos con verduras, legumbres y pan integral"
            fill
            sizes="(max-width: 650px) 100vw, (max-width: 1050px) 35vw, 40vw"
            preload
          />
        </div>
        <div className="wellness-hero-bottom">
          <span>01 — ENVASES APROVECHADOS</span>
          <span>02 — MENÚ DE 14 DÍAS</span>
          <span>03 — COSTE Y NUTRICIÓN</span>
        </div>
      </section>

      <ReadinessStrip
        data={data}
        profilesReady={profilesReady}
        hasRestrictions={hasRestrictions}
        needsRecalc={needsRecalc}
        navigate={navigate}
      />

      <details className="disclosure-card">
        <summary>Ver criterios nutricionales y referencias médicas</summary>
        <div className="disclosure-body">
          <h2 className="sr-only">Criterios nutricionales y referencias médicas</h2>
          <div className="evidence-grid">
            {evidence.map((item) => {
              const Icon = item.icon;
              return (
                <Card className="evidence-card" key={item.tag}>
                  <div className={`wellness-icon ${item.color}`}>
                    <Icon size={19} />
                  </div>
                  <div className="evidence-tag">{item.tag}</div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.source} <span aria-hidden="true">↗</span>
                  </a>
                </Card>
              );
            })}
          </div>
          <Alert variant="default" className="honesty-strip">
            <Info size={17} aria-hidden="true" />
            <AlertDescription>
              Las alergias todavía no se comprueban automáticamente. Las recetas sin sodio conocido quedan fuera del cálculo, y las importadas de PDF usan una estimación base marcada («Sodio estimado») hasta que la confirméis.
            </AlertDescription>
          </Alert>
        </div>
      </details>
    </div>
  );
}
