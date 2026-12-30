"use client";
import Image from "next/image";
import {
  ArrowRight,
  CalendarDays,
  ChefHat,
  Check,
  Droplets,
  Heart,
  Sprout,
  Users,
  Wheat,
} from "lucide-react";
import { profileObjectivesComplete } from "../lib/dashboard-state.mjs";
import { formatEur } from "../lib/format.mjs";
import type { State } from "../lib/types";

type Destination = "Perfiles" | "Recetas" | "Menú" | "Biblioteca" | "Compra";
type Props = { navigate: (destination: Destination) => void; data?: State };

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

const howItWorksSteps = [
  {
    step: "01",
    title: "Definid objetivos",
    body: "Calorías, macros y restricciones para las dos personas.",
  },
  {
    step: "02",
    title: "Reunid vuestro recetario",
    body: "Importad PDFs o añadid recetas y vinculad productos de Mercadona.",
  },
  {
    step: "03",
    title: "Optimizad 14 días",
    body: "Calculamos porciones para aprovechar cada envase entero sin desperdicio.",
  },
];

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

function heroCta(profilesReady: boolean, hasRestrictions: boolean, recipesCount: number, planCount: number): {
  primary: { label: string; destination: Destination };
  secondary?: { label: string; destination: Destination };
} {
  if (!profilesReady || hasRestrictions) {
    return { primary: { label: "Configurar perfiles", destination: "Perfiles" } };
  }
  if (recipesCount === 0) {
    return { primary: { label: "Añadir recetas", destination: "Recetas" } };
  }
  if (planCount === 0) {
    return { primary: { label: "Generar menú de 14 días", destination: "Menú" } };
  }
  return {
    primary: { label: "Ver lista de la compra", destination: "Compra" },
    secondary: { label: "Revisar menú", destination: "Menú" },
  };
}

function ReadinessStrip({
  data,
  profilesReady,
  hasRestrictions,
  navigate,
}: {
  data?: State;
  profilesReady: boolean;
  hasRestrictions: boolean;
  navigate: Props["navigate"];
}) {
  const profileCopy = profileStatusCopy(profilesReady, hasRestrictions);
  const recipesCount = data?.recipes.length ?? 0;
  const plan = data?.plan ?? [];
  const planCount = plan.length;
  const uniqueRecipes = new Set(plan.map((item) => item.recipeId)).size;
  const planTotal = (data?.shopping ?? []).reduce((sum, item) => sum + item.price * item.packages, 0);
  const planDescription = planCount > 0
    ? `${uniqueRecipes} recetas distintas · ${formatEur(planTotal)} estimados.`
    : "Generad 14 días de comidas en un clic.";
  return (
    <section className="status-grid" aria-label="Resumen de vuestra mesa">
      <article className="status-card">
        <span className="status-icon"><Users size={18} /></span>
        <small>01 · PERFILES</small>
        <h3>{profileCopy.title}</h3>
        <p>{profileCopy.description}</p>
        <button className="secondary" onClick={() => navigate("Perfiles")}>Revisar perfiles <ArrowRight size={14} /></button>
      </article>
      <article className="status-card">
        <span className="status-icon"><ChefHat size={18} /></span>
        <small>02 · RECETARIO</small>
        <h3>{recipesCount > 0 ? `${recipesCount} recetas listas` : "Sin recetas aún"}</h3>
        <p>{recipesCount > 0 ? "Ya podéis armar un menú con vuestras recetas." : "Añadid o importad recetas para empezar."}</p>
        <button className="secondary" onClick={() => navigate("Recetas")}>Preparar recetas <ArrowRight size={14} /></button>
      </article>
      <article className="status-card">
        <span className="status-icon"><CalendarDays size={18} /></span>
        <small>03 · MENÚ Y COMPRA</small>
        <h3>{planCount > 0 ? "Menú creado" : "Por generar"}</h3>
        <p>{planDescription}</p>
        <button className="primary" onClick={() => navigate("Menú")}>Explorar el menú <ArrowRight size={14} /></button>
      </article>
    </section>
  );
}

export default function WellnessHome({ navigate, data }: Props) {
  const hasRestrictions = Boolean(data?.profiles.some((p) => p.restrictions?.trim()));
  const profilesReady = Boolean(data && data.profiles.every(profileObjectivesComplete));
  const recipesCount = data?.recipes.length ?? 0;
  const planCount = data?.plan.length ?? 0;
  const cta = heroCta(profilesReady, hasRestrictions, recipesCount, planCount);
  const secondaryCta = cta.secondary;
  return (
    <div className="wellness-home">
      <section className="wellness-hero">
        <div className="wellness-hero-copy">
          <div className="wellness-kicker">
            <span className="kicker-dot" /> PANEL OPERATIVO DEL HOGAR
          </div>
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
            <button className="primary" onClick={() => navigate(cta.primary.destination)}>
              {cta.primary.label} <ArrowRight size={16} />
            </button>
            {secondaryCta && (
              <button className="secondary" onClick={() => navigate(secondaryCta.destination)}>
                {secondaryCta.label}
              </button>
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
        navigate={navigate}
      />

      <section className="how-it-works" aria-label="Cómo funciona Mesa">
        <div className="how-it-works-grid">
          {howItWorksSteps.map((item) => (
            <article className="how-step" key={item.step}>
              <small>{item.step}</small>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </section>

      <details className="disclosure-card">
        <summary>Ver criterios nutricionales y referencias médicas</summary>
        <div className="disclosure-body">
          <div className="evidence-grid">
            {evidence.map((item) => {
              const Icon = item.icon;
              return (
                <article className="evidence-card" key={item.tag}>
                  <div className={`wellness-icon ${item.color}`}>
                    <Icon size={19} />
                  </div>
                  <div className="evidence-tag">{item.tag}</div>
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                  <a href={item.url} target="_blank" rel="noreferrer">
                    {item.source} <span aria-hidden="true">↗</span>
                  </a>
                </article>
              );
            })}
          </div>
          <div className="honesty-strip">
            <Check size={17} />
            <p>
              Las alergias todavía no se comprueban automáticamente. Las recetas sin sodio conocido quedan fuera del cálculo, y las importadas de PDF usan una estimación base marcada («Sodio estimado») hasta que la confirméis.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}
