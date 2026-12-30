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

function ReadinessStrip({
  data,
  hasRestrictions,
  navigate,
}: {
  data?: State;
  hasRestrictions: boolean;
  navigate: Props["navigate"];
}) {
  const profilesReady = Boolean(data && data.profiles.every(profileObjectivesComplete));
  const profileCopy = profileStatusCopy(profilesReady, hasRestrictions);
  const recipesCount = data?.recipes.length ?? 0;
  const planCount = data?.plan.length ?? 0;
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
        <p>{planCount > 0 ? "Revisad los platos y confirmad la lista." : "Generad 14 días de comidas en un clic."}</p>
        <button className="primary" onClick={() => navigate("Menú")}>Explorar el menú <ArrowRight size={14} /></button>
      </article>
    </section>
  );
}

export default function WellnessHome({ navigate, data }: Props) {
  const hasRestrictions = Boolean(data?.profiles.some((p) => p.restrictions?.trim()));
  const readyForMenu = Boolean(
    data && data.profiles.every(profileObjectivesComplete) && !hasRestrictions && data.recipes.length > 0,
  );
  return (
    <div className="wellness-home">
      <section className="wellness-hero">
        <div className="wellness-hero-copy">
          <div className="wellness-kicker">
            <span className="kicker-dot" /> VUESTRA GUÍA PARA COMER MEJOR
          </div>
          <h1>
            Una forma más
            <br />
            <em>tranquila de cuidaros.</em>
          </h1>
          <p>
            Vuestras recetas, una compra inteligente y un plan pensado para las
            dos personas que se sientan a la mesa.
          </p>
          <div className="wellness-actions">
            {readyForMenu ? (
              <button className="primary" onClick={() => navigate("Menú")}>
                Ir a mi menú <ArrowRight size={16} />
              </button>
            ) : (
              <button className="primary" onClick={() => navigate("Perfiles")}>
                Preparar mis perfiles <ArrowRight size={16} />
              </button>
            )}
            {readyForMenu && (
              <button className="secondary" onClick={() => navigate("Perfiles")}>
                Preparar mis perfiles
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
          <span>01 — PENSADO PARA DOS</span>
          <span>02 — MENÚ DE 14 DÍAS</span>
          <span>03 — COMPRA CON SENTIDO</span>
        </div>
      </section>

      <ReadinessStrip data={data} hasRestrictions={hasRestrictions} navigate={navigate} />

      <details className="disclosure-card">
        <summary>Ver criterios de salud y cómo funciona Mesa</summary>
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
              Las alergias todavía no se comprueban automáticamente y las recetas sin sodio conocido quedan fuera del cálculo.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}
