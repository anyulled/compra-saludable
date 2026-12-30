"use client";
import { useState } from "react";
import { Users } from "lucide-react";
import { formatNum } from "../lib/format.mjs";
import {
  estimateProfile,
  macroCheck,
  recommendGoals,
  recommendationBasis,
} from "../lib/profile-estimates.mjs";
import { nutrients } from "../lib/nutrients.mjs";
import type { Profile, NutritionGoals } from "../lib/types";
function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function NumberField({
  label,
  value,
  onChange,
  step = "1",
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
}) {
  return (
    <Field label={label}>
      <input
        type="number"
        min="0"
        step={step}
        value={value || ""}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </Field>
  );
}

function EstimateSummary({ estimate }: { estimate: ReturnType<typeof estimateProfile> }) {
  return <div className="estimate-box">
    <strong>Estimación orientativa</strong>
    {estimate.errors.length ? <p>Completa los datos para verla: {estimate.errors.join(" ")}</p> : <>
      <p>IMC: <strong>{formatNum(estimate.bmi ?? 0, 1)} kg/m²</strong> · Gasto en reposo: <strong>{estimate.resting} kcal/día</strong></p>
      <p>Mantenimiento aproximado: <strong>{estimate.maintenance} kcal/día</strong></p>
      <p>El IMC no describe por sí solo la composición corporal ni determina un objetivo de pérdida de peso.</p>
    </>}
  </div>;
}

function profileWithSafetyDefaults(profile: Profile): Profile {
  return {
    ...profile,
    medicationRisk: profile.medicationRisk ?? "no",
    otherSafety: profile.otherSafety ?? (profile.clinicalReview === "yes" ? "unknown" : "no"),
  };
}

function needsSafetyQuestions(profile: Profile) {
  return (
    profile.clinicalReview === "yes" ||
    profile.medicationRisk === "unknown" ||
    profile.otherSafety === "unknown"
  );
}

function SafetySelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: "yes" | "no" | "unknown";
  onChange: (next: "yes" | "no" | "unknown") => void;
}) {
  return (
    <Field label={label}>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as "yes" | "no" | "unknown")}
      >
        <option value="unknown">No lo sé</option>
        <option value="no">No</option>
        <option value="yes">Sí</option>
      </select>
    </Field>
  );
}

function LegacySafetyQuestions({
  profile,
  index,
  update,
}: {
  profile: Profile;
  index: number;
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  if (!needsSafetyQuestions(profile)) return null;
  const safeProfile = profileWithSafetyDefaults(profile);
  return (
    <div className="form-grid">
      <SafetySelect
        label="Riesgo por medicación"
        value={safeProfile.medicationRisk ?? "unknown"}
        onChange={(medicationRisk) => update(index, { medicationRisk })}
      />
      <SafetySelect
        label="Otras condiciones de seguridad"
        value={safeProfile.otherSafety ?? "unknown"}
        onChange={(otherSafety) => update(index, { otherSafety })}
      />
    </div>
  );
}

function GoalProposal({ profile, index, update }: {
  profile: Profile;
  index: number;
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  const safeProfile = profileWithSafetyDefaults(profile);
  const recommendation = recommendGoals(safeProfile);
  const proposal = recommendation.proposal;
  return (
    <>
      <LegacySafetyQuestions profile={profile} index={index} update={update} />
      {proposal ? (
        <div className="estimate-box">
          <strong>Propuesta orientativa, pendiente de confirmar</strong>
          <p>{proposal.calories} kcal/día · déficit estimado: {proposal.deficit} kcal/día (10 % del mantenimiento estimado).</p>
          <p>Proteínas {proposal.protein} g · carbohidratos {proposal.carbs} g · grasas {proposal.fat} g al día.</p>
          <button type="button" className="secondary" onClick={() => update(index, {
            calories: proposal.calories,
            protein: proposal.protein,
            carbs: proposal.carbs,
            fat: proposal.fat,
            medicationRisk: safeProfile.medicationRisk,
            otherSafety: safeProfile.otherSafety,
            objectiveSource: "suggested",
            recommendationBasis: recommendationBasis(safeProfile),
          })}>Confirmar y aplicar propuesta</button>
        </div>
      ) : (
        <p className="help">{recommendation.reason}</p>
      )}
    </>
  );
}

function StaleRecommendation({ profile }: { profile: Profile }) {
  const safeProfile = profileWithSafetyDefaults(profile);
  if (profile.objectiveSource !== "suggested" || profile.recommendationBasis === recommendationBasis(safeProfile)) return null;
  return <div className="warning">El perfil ha cambiado desde que confirmaste la propuesta. Vuelve a confirmarla o introduce objetivos personalizados antes de generar un menú.</div>;
}

function MacroNotice({ macros }: { macros: ReturnType<typeof macroCheck> }) {
  if (!macros.complete) return null;
  const mismatch = Math.abs(macros.difference || 0) > 0.1;
  return <p className={mismatch ? "warning" : "help"}>
    Los macronutrientes suman aproximadamente {Math.round(macros.energy || 0)} kcal/día (4 kcal/g para proteínas y carbohidratos; 9 kcal/g para grasas).
    {mismatch ? " La diferencia con el objetivo energético supera el 10 %; revisa ambos objetivos." : ""}
  </p>;
}

function updateVitaminDGoal(
  index: number,
  raw: string,
  update: (index: number, patch: Partial<Profile>) => void,
) {
  if (raw === "") {
    update(index, { vitaminDGoalMcg: undefined });
    return;
  }
  const value = Number(raw);
  if (Number.isFinite(value) && value >= 0) update(index, { vitaminDGoalMcg: value });
}

function updateNutritionGoal(
  profile: Profile,
  index: number,
  goal: keyof NutritionGoals,
  raw: string,
  update: (index: number, patch: Partial<Profile>) => void,
) {
  if (raw === "") {
    update(index, { nutritionGoals: { ...profile.nutritionGoals, [goal]: undefined } });
    return;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return;
  update(index, { nutritionGoals: { ...profile.nutritionGoals, [goal]: value } });
}

function RestrictionsAlert({
  profile,
  index,
  update,
}: {
  profile: Profile;
  index: number;
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (!profile.restrictions?.trim()) return null;
  return (
    <div className="warning" role="alert">
      <span>
        La generación del menú está bloqueada mientras haya alergias o restricciones escritas ({profile.restrictions.trim()}).
      </span>
      {confirming ? (
        <span className="confirm-inline">
          <span>¿Seguro?</span>
          <button
            type="button"
            className="text-button danger-button"
            onClick={() => {
              setConfirming(false);
              update(index, { restrictions: "" });
            }}
          >
            Sí, borrar
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => setConfirming(false)}
          >
            Cancelar
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="text-button"
          onClick={() => setConfirming(true)}
        >
          Borrar restricciones
        </button>
      )}
    </div>
  );
}

function AdvancedNutritionSection({
  profile,
  index,
  update,
}: {
  profile: Profile;
  index: number;
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  return (
    <>
      <RestrictionsAlert profile={profile} index={index} update={update} />
      <details className="disclosure-section">
        <summary>Opciones nutricionales avanzadas (vitamina D, fibra, alergias)</summary>
        <div className="disclosure-body">
          <div className="subheading">VITAMINA D · REFERENCIA EDITABLE</div>
          <p className="help">
            La EFSA establece para adultos sanos una ingesta adecuada de 15
            µg/día suponiendo síntesis cutánea mínima. Es una referencia
            poblacional, no una dosis de suplemento ni un objetivo
            específico para la menopausia.{" "}
            <a
              href="https://www.efsa.europa.eu/en/press/news/161028"
              target="_blank"
              rel="noreferrer"
            >
              Consultar EFSA ↗
            </a>
          </p>
          <Field label="Referencia de vitamina D (µg/día; opcional)">
            <input
              type="number"
              min="0"
              step="0.1"
              value={profile.vitaminDGoalMcg ?? ""}
              onChange={(e) => updateVitaminDGoal(index, e.target.value, update)}
            />
          </Field>
          <button
            type="button"
            className="secondary"
            onClick={() => update(index, { vitaminDGoalMcg: 15 })}
          >
            Usar referencia EFSA de 15 µg
          </button>
          <Field label="Mínimo estricto de vitamina D (µg/día)">
            <input
              type="number"
              min="0"
              step="0.1"
              value={profile.nutritionGoals?.vitaminDMinMcg ?? ""}
              onChange={(e) =>
                updateNutritionGoal(profile, index, "vitaminDMinMcg", e.target.value, update)
              }
            />
          </Field>
          <p className="help">
            La referencia es informativa, mientras que el mínimo se aplica de
            forma estricta cada día (y detiene la planificación si faltan datos de
            vitamina D en las recetas).
          </p>
          <p className="help">
            El resumen solo refleja los alimentos planificados con datos
            conocidos. No incluye exposición solar, otros alimentos ni
            suplementos.
          </p>
          <div className="subheading">LÍMITES NUTRICIONALES OPCIONALES</div>
          <p className="help">
            Son límites diarios estrictos y opcionales. Activadlos solo si
            todas las recetas tienen esos datos registrados.
          </p>
          <div className="form-grid">
            {nutrients
              .filter((n) => n.goal !== "vitaminDMinMcg")
              .map((n) => {
                const goal = n.goal as keyof NutritionGoals;
                return (
                  <Field
                    label={`${n.direction === "min" ? "Mínimo" : "Máximo"} ${n.label.toLowerCase()} (${n.unit}/día)`}
                    key={n.goal}
                  >
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={profile.nutritionGoals?.[goal] ?? ""}
                      onChange={(e) =>
                        updateNutritionGoal(profile, index, goal, e.target.value, update)
                      }
                    />
                  </Field>
                );
              })}
          </div>
          <Field label="Alergias y restricciones">
            <input
              placeholder="Ej. frutos secos"
              value={profile.restrictions}
              onChange={(e) => update(index, { restrictions: e.target.value })}
            />
          </Field>
          <p className="help">
            La comprobación automática de alergias aún no está disponible:
            si introduces restricciones, la generación del menú se
            bloqueará.
          </p>
        </div>
      </details>
    </>
  );
}

export default function Profiles({
  profiles,
  update,
}: {
  profiles: Profile[];
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  return (
    <>
      <div className="eyebrow muted">01 / VOSOTROS</div>
      <h1 className="page-title">
        Vuestros <em>perfiles.</em>
      </h1>
      <p className="intro">
        Dos perfiles independientes para adaptar los objetivos y las raciones.
      </p>
      <div className="profile-grid">
        {profiles.map((profile, i) => {
          const estimate = estimateProfile(profile);
          const macros = macroCheck(profile);
          const profileLabel = profile.name.trim() || `Perfil ${i + 1}`;
          return (
            <section className="card" key={i}>
              <div className="card-head">
                <div>
                  <small>PERFIL 0{i + 1}</small>
                  <h2>{profileLabel}</h2>
                </div>
                <span className="round-icon">
                  <Users size={20} />
                </span>
              </div>
              <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
                <legend className="sr-only">{profileLabel}</legend>
                <div className="form-grid">
                <Field label="Nombre">
                  <input
                    value={profile.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                </Field>
                <NumberField
                  label="Edad (años)"
                  value={profile.age}
                  onChange={(v) => update(i, { age: v })}
                />
                <NumberField
                  label="Altura (cm)"
                  value={profile.height}
                  onChange={(v) => update(i, { height: v })}
                />
                <NumberField
                  label="Peso (kg)"
                  value={profile.weight}
                  step="0.1"
                  onChange={(v) => update(i, { weight: v })}
                />
                <Field label="Sexo biológico (fórmula Mifflin-St Jeor)">
                  <select
                    value={profile.sex}
                    onChange={(e) =>
                      update(i, { sex: e.target.value as Profile["sex"] })
                    }
                  >
                    <option value="">Selecciona</option>
                    <option value="female">Femenina</option>
                    <option value="male">Masculina</option>
                  </select>
                </Field>
                <Field label="Actividad habitual">
                  <select
                    value={profile.activity}
                    onChange={(e) =>
                      update(i, { activity: Number(e.target.value) })
                    }
                  >
                    <option value="0">Selecciona</option>
                    <option value="1.2">Sedentaria</option>
                    <option value="1.375">Ligera</option>
                    <option value="1.55">Moderada</option>
                    <option value="1.725">Alta</option>
                  </select>
                </Field>
              </div>
              <p className="help">
                La fórmula usa una de dos variantes y estima el gasto en reposo
                a partir de edad, peso y altura. La actividad es una
                aproximación; las necesidades reales pueden ser diferentes.
              </p>
              <EstimateSummary estimate={estimate} />
              <div className="subheading">PROPUESTA PARA BAJAR DE PESO</div>
              <GoalProposal profile={profile} index={i} update={update} />
              <StaleRecommendation profile={profile} />
              <div className="subheading">OBJETIVOS DIARIOS PARA EL MENÚ</div>
              <p className="help">
                Confirma la propuesta o introduce y ajusta los objetivos. Los
                cálculos nunca sustituyen los valores guardados sin tu acción.
              </p>
              <div className="form-grid">
                <NumberField
                  label="Energía (kcal/día)"
                  value={profile.calories}
                  onChange={(v) =>
                    update(i, {
                      calories: v,
                      objectiveSource: "personal",
                      recommendationBasis: undefined,
                    })
                  }
                />
                <NumberField
                  label="Proteínas (g/día)"
                  value={profile.protein}
                  onChange={(v) =>
                    update(i, {
                      protein: v,
                      objectiveSource: "personal",
                      recommendationBasis: undefined,
                    })
                  }
                />
                <NumberField
                  label="Carbohidratos (g/día)"
                  value={profile.carbs}
                  onChange={(v) =>
                    update(i, {
                      carbs: v,
                      objectiveSource: "personal",
                      recommendationBasis: undefined,
                    })
                  }
                />
                <NumberField
                  label="Grasas (g/día)"
                  value={profile.fat}
                  onChange={(v) =>
                    update(i, {
                      fat: v,
                      objectiveSource: "personal",
                      recommendationBasis: undefined,
                    })
                  }
                />
              </div>
              <Field label="Origen de los objetivos">
                <select
                  value={profile.objectiveSource || ""}
                  onChange={(e) =>
                    update(i, {
                      objectiveSource: e.target
                        .value as Profile["objectiveSource"],
                    })
                  }
                >
                  <option value="">Sin indicar</option>
                  <option value="professional">
                    Indicados por un profesional
                  </option>
                  <option value="personal">Introducidos por mí</option>
                  <option value="suggested">
                    Propuesta de la app confirmada
                  </option>
                </select>
              </Field>
                <MacroNotice macros={macros} />
                <AdvancedNutritionSection profile={profile} index={i} update={update} />
              </fieldset>
            </section>
          );
        })}
      </div>
    </>
  );
}
