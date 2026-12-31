"use client";
import { useRef, useState } from "react";
import { AlertTriangle, Users } from "lucide-react";
import { profileObjectivesComplete } from "../lib/dashboard-state.mjs";
import { formatNum, profileDisplayName } from "../lib/format.mjs";
import {
  estimateProfile,
  macroCheck,
  recommendGoals,
  recommendationBasis,
} from "../lib/profile-estimates.mjs";
import { nutrients } from "../lib/nutrients.mjs";
import type { Profile, NutritionGoals } from "../lib/types";
import { Alert, AlertDescription } from "./ui/alert";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";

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
  allowZero = false,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: string;
  allowZero?: boolean;
}) {
  const displayValue = allowZero ? (Number.isFinite(value) ? value : "") : value || "";
  return (
    <Field label={label}>
      <Input
        type="number"
        min="0"
        step={step}
        value={displayValue}
        onChange={(e) => onChange(Number(e.target.value) || 0)}
      />
    </Field>
  );
}

function EstimateSummary({ estimate }: { estimate: ReturnType<typeof estimateProfile> }) {
  return (
    <div className="estimate-box">
      <strong>Estimación orientativa</strong>
      {estimate.errors.length ? (
        <p>Completad los datos para verla: {estimate.errors.join(" ")}</p>
      ) : (
        <>
          <p>
            IMC: <strong>{formatNum(estimate.bmi ?? 0, 1)} kg/m²</strong> · Gasto en reposo:{" "}
            <strong>{formatNum(estimate.resting ?? 0, 0)} kcal/día</strong>
          </p>
          <p>
            Mantenimiento aproximado: <strong>{formatNum(estimate.maintenance ?? 0, 0)} kcal/día</strong>
          </p>
          <p>El IMC no describe por sí solo la composición corporal ni determina un objetivo de pérdida de peso.</p>
        </>
      )}
    </div>
  );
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
  example,
  value,
  onChange,
}: {
  label: string;
  example?: string;
  value: "yes" | "no" | "unknown";
  onChange: (next: "yes" | "no" | "unknown") => void;
}) {
  return (
    <div className="flex flex-col gap-1">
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
      {example && <span className="help">{example}</span>}
    </div>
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
        example="p. ej., insulina, anticoagulantes o enfermedad renal"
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
  const [appliedBasis, setAppliedBasis] = useState<string | null>(null);
  const safeProfile = profileWithSafetyDefaults(profile);
  const basis = recommendationBasis(safeProfile);
  const recommendation = recommendGoals(safeProfile);
  const proposal = recommendation.proposal;
  const showApplied = appliedBasis !== null && appliedBasis === basis;
  return (
    <>
      <LegacySafetyQuestions profile={profile} index={index} update={update} />
      {proposal ? (
        <div className="estimate-box">
          <strong>Propuesta orientativa, pendiente de confirmar</strong>
          <p>{formatNum(proposal.calories, 0)} kcal/día · déficit estimado: {formatNum(proposal.deficit, 0)} kcal/día (10 % del mantenimiento estimado).</p>
          <p>Proteínas {formatNum(proposal.protein, 0)} g · carbohidratos {formatNum(proposal.carbs, 0)} g · grasas {formatNum(proposal.fat, 0)} g al día.</p>
          <div className="row-actions">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setAppliedBasis(basis);
                update(index, {
                  calories: proposal.calories,
                  protein: proposal.protein,
                  carbs: proposal.carbs,
                  fat: proposal.fat,
                  medicationRisk: safeProfile.medicationRisk,
                  otherSafety: safeProfile.otherSafety,
                  objectiveSource: "suggested",
                  recommendationBasis: basis,
                });
              }}
            >
              Confirmar y aplicar propuesta
            </Button>
            {showApplied && <Badge variant="success" role="status">Propuesta aplicada ✓</Badge>}
          </div>
        </div>
      ) : (
        <p className="help">{recommendation.reason}</p>
      )}
    </>
  );
}

function parsePositiveMacroInput(raw: string): number | null {
  if (raw.trim() === "") return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function MacroTargetField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void;
}) {
  const [draft, setDraft] = useState(value > 0 ? String(value) : "");
  const [lastSynced, setLastSynced] = useState(value);
  const [notice, setNotice] = useState("");
  if (value !== lastSynced) {
    setLastSynced(value);
    setDraft(value > 0 ? String(value) : "");
    setNotice("");
  }
  const handleChange = (raw: string) => {
    setDraft(raw);
    setNotice("");
    const parsed = parsePositiveMacroInput(raw);
    if (parsed !== null) onCommit(parsed);
  };
  const handleBlur = () => {
    if (parsePositiveMacroInput(draft) === null && value > 0) {
      setDraft(String(value));
      setNotice("Valor restaurado; debe ser mayor que 0.");
    }
  };
  return (
    <Field label={label}>
      <Input
        type="number"
        min="0"
        step="1"
        value={draft}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
      />
      {notice && <span className="help" role="status">{notice}</span>}
    </Field>
  );
}

function StaleRecommendation({
  profile,
  onOpenBiometrics,
}: {
  profile: Profile;
  onOpenBiometrics: () => void;
}) {
  const safeProfile = profileWithSafetyDefaults(profile);
  if (profile.objectiveSource !== "suggested" || profile.recommendationBasis === recommendationBasis(safeProfile)) return null;
  return (
    <Alert variant="warning" className="my-3 flex-wrap items-center justify-between gap-2">
      <AlertTriangle size={16} aria-hidden="true" />
      <AlertDescription>
        El perfil ha cambiado desde que confirmasteis la propuesta. Volved a confirmarla o introducid objetivos personalizados antes de generar un menú.
      </AlertDescription>
      <Button type="button" variant="secondary" size="sm" onClick={onOpenBiometrics}>
        Ver propuesta
      </Button>
    </Alert>
  );
}

function MacroNotice({ macros }: { macros: ReturnType<typeof macroCheck> }) {
  if (!macros.complete) return null;
  const energyLabel = formatNum(Math.round(macros.energy || 0), 0);
  const mismatch = Math.abs(macros.difference || 0) > 0.1;
  if (mismatch) {
    return (
      <Alert variant="warning" role="status">
        <AlertTriangle size={16} aria-hidden="true" />
        <AlertDescription>
          Los macronutrientes suman aproximadamente {energyLabel} kcal/día (4 kcal/g para proteínas y carbohidratos; 9 kcal/g para grasas). La diferencia con el objetivo energético supera el 10 %; revisad ambos objetivos.
        </AlertDescription>
      </Alert>
    );
  }
  return (
    <p className="help">
      Los macronutrientes suman aproximadamente {energyLabel} kcal/día (4 kcal/g para proteínas y carbohidratos; 9 kcal/g para grasas).
    </p>
  );
}

function parseNonNegativeGoal(raw: string): { ok: boolean; value: number | undefined; negative: boolean } {
  if (raw === "") return { ok: true, value: undefined, negative: false };
  const value = Number(raw);
  if (!Number.isFinite(value)) return { ok: false, value: undefined, negative: false };
  if (value < 0) return { ok: false, value: undefined, negative: true };
  return { ok: true, value, negative: false };
}

function updateNutritionGoal(
  profile: Profile,
  index: number,
  goal: keyof NutritionGoals,
  raw: string,
  update: (index: number, patch: Partial<Profile>) => void,
) {
  const parsed = parseNonNegativeGoal(raw);
  if (!parsed.ok) return;
  update(index, { nutritionGoals: { ...profile.nutritionGoals, [goal]: parsed.value } });
}

function VitaminDReferenceControl({
  profile,
  index,
  update,
}: {
  profile: Profile;
  index: number;
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  const [error, setError] = useState("");
  const isEfsaApplied = profile.vitaminDGoalMcg === 15;

  const handleReferenceChange = (raw: string) => {
    const parsed = parseNonNegativeGoal(raw);
    if (parsed.negative) {
      setError("La referencia de vitamina D no puede ser negativa.");
      return;
    }
    setError("");
    if (parsed.ok) update(index, { vitaminDGoalMcg: parsed.value });
  };

  return (
    <div className="flex flex-col gap-2">
      <Field label="Referencia de vitamina D (µg/día; opcional)">
        <Input
          type="number"
          min="0"
          step="0.1"
          aria-invalid={error ? true : undefined}
          value={profile.vitaminDGoalMcg ?? ""}
          onChange={(e) => handleReferenceChange(e.target.value)}
        />
      </Field>
      {error && <span className="field-error" role="alert">{error}</span>}
      <div className="row-actions">
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={isEfsaApplied}
          onClick={() => {
            setError("");
            update(index, { vitaminDGoalMcg: 15 });
          }}
        >
          Usar referencia EFSA de 15 µg
        </Button>
        {isEfsaApplied && <Badge variant="success">Referencia EFSA aplicada</Badge>}
      </div>
    </div>
  );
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
    <Alert variant="warning" role="alert" className="my-3 flex-wrap items-center justify-between">
      <AlertTriangle size={16} aria-hidden="true" />
      <AlertDescription>
        La generación del menú está bloqueada mientras haya alergias o restricciones escritas ({profile.restrictions.trim()}).
      </AlertDescription>
      {confirming ? (
        <span className="confirm-inline">
          <span>¿Seguro?</span>
          <Button
            variant="destructiveOutline"
            size="sm"
            onClick={() => {
              setConfirming(false);
              update(index, { restrictions: "" });
            }}
          >
            Sí, borrar
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirming(false)}
          >
            Cancelar
          </Button>
        </span>
      ) : (
        <Button
          variant="link"
          size="sm"
          onClick={() => setConfirming(true)}
        >
          Borrar restricciones
        </Button>
      )}
    </Alert>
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
              className="inline-ref-link"
              href="https://www.efsa.europa.eu/en/press/news/161028"
              target="_blank"
              rel="noreferrer"
            >
              Consultar EFSA ↗
            </a>
          </p>
          <VitaminDReferenceControl profile={profile} index={index} update={update} />
          <Field label="Mínimo estricto de vitamina D (µg/día)">
            <Input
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
                    <Input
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
            <Input
              placeholder="Ej. frutos secos"
              value={profile.restrictions}
              onChange={(e) => update(index, { restrictions: e.target.value })}
            />
          </Field>
          <p className="help">
            La comprobación automática de alergias aún no está disponible:
            si introducís restricciones, la generación del menú se
            bloqueará.
          </p>
        </div>
      </details>
    </>
  );
}

function BiometricFields({
  profile,
  index,
  estimate,
  update,
  proposalRef,
}: {
  profile: Profile;
  index: number;
  estimate: ReturnType<typeof estimateProfile>;
  update: (index: number, patch: Partial<Profile>) => void;
  proposalRef?: React.RefObject<HTMLDivElement | null>;
}) {
  return (
    <>
      <div className="form-grid">
        <Field label="Nombre">
          <Input
            value={profile.name}
            onChange={(e) => update(index, { name: e.target.value })}
          />
        </Field>
        <NumberField
          label="Edad (años)"
          value={profile.age}
          onChange={(v) => update(index, { age: v })}
        />
        <NumberField
          label="Altura (cm)"
          value={profile.height}
          onChange={(v) => update(index, { height: v })}
        />
        <NumberField
          label="Peso (kg)"
          value={profile.weight}
          step="0.1"
          onChange={(v) => update(index, { weight: v })}
        />
        <Field label="Sexo biológico (fórmula Mifflin-St Jeor)">
          <select
            value={profile.sex}
            onChange={(e) =>
              update(index, { sex: e.target.value as Profile["sex"] })
            }
          >
            <option value="">Seleccionad</option>
            <option value="female">Femenina</option>
            <option value="male">Masculina</option>
          </select>
        </Field>
        <Field label="Actividad habitual">
          <select
            value={profile.activity}
            onChange={(e) =>
              update(index, { activity: Number(e.target.value) })
            }
          >
            <option value="0">Seleccionad</option>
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
      <div ref={proposalRef} tabIndex={-1} className="outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
        <div className="subheading">PROPUESTA PARA BAJAR DE PESO</div>
        <GoalProposal profile={profile} index={index} update={update} />
      </div>
    </>
  );
}

function ProfileCard({
  profile,
  index,
  update,
}: {
  profile: Profile;
  index: number;
  update: (index: number, patch: Partial<Profile>) => void;
}) {
  const estimate = estimateProfile(profile);
  const macros = macroCheck(profile);
  const profileLabel = profileDisplayName(profile, index);
  const complete = profileObjectivesComplete(profile);
  const [biometricsOpen, setBiometricsOpen] = useState(!complete);
  const [professionalEdited, setProfessionalEdited] = useState(false);
  const proposalRef = useRef<HTMLDivElement | null>(null);
  const openAndFocusProposal = () => {
    setBiometricsOpen(true);
    requestAnimationFrame(() => {
      proposalRef.current?.scrollIntoView?.({ block: "nearest" });
      proposalRef.current?.focus();
    });
  };
  const commitMacroField = (field: "calories" | "protein" | "carbs" | "fat", value: number) => {
    if (profile.objectiveSource === "professional") setProfessionalEdited(true);
    update(index, {
      [field]: value,
      objectiveSource: "personal",
      recommendationBasis: undefined,
    });
  };
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <div>
          <small className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            PERFIL 0{index + 1}
          </small>
          <CardTitle className="text-xl font-normal">{profileLabel}</CardTitle>
        </div>
        <span className="round-icon">
          <Users size={20} aria-hidden="true" />
        </span>
      </CardHeader>
      <CardContent>
        <fieldset style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <legend className="sr-only">{profileLabel}</legend>
          <StaleRecommendation
            profile={profile}
            onOpenBiometrics={openAndFocusProposal}
          />
          <details
            className="disclosure-section"
            open={biometricsOpen}
            onToggle={(e) => setBiometricsOpen(e.currentTarget.open)}
          >
            <summary>Datos biométricos y recálculo</summary>
            <div className="disclosure-body">
              <BiometricFields
                profile={profile}
                index={index}
                estimate={estimate}
                update={update}
                proposalRef={proposalRef}
              />
            </div>
          </details>
          <div className="subheading">OBJETIVOS DIARIOS PARA EL MENÚ</div>
          <p className="help">
            Confirmad la propuesta o introducid y ajustad los objetivos. Los
            cálculos nunca sustituyen los valores guardados sin vuestra acción.
          </p>
          <div className="form-grid">
            <MacroTargetField label="Energía (kcal/día)" value={profile.calories} onCommit={(v) => commitMacroField("calories", v)} />
            <MacroTargetField label="Proteínas (g/día)" value={profile.protein} onCommit={(v) => commitMacroField("protein", v)} />
            <MacroTargetField label="Carbohidratos (g/día)" value={profile.carbs} onCommit={(v) => commitMacroField("carbs", v)} />
            <MacroTargetField label="Grasas (g/día)" value={profile.fat} onCommit={(v) => commitMacroField("fat", v)} />
          </div>
          <Field label="Origen de los objetivos">
            <select
              value={profile.objectiveSource || ""}
              onChange={(e) => {
                setProfessionalEdited(false);
                update(index, {
                  objectiveSource: e.target
                    .value as Profile["objectiveSource"],
                });
              }}
            >
              <option value="">Sin indicar</option>
              <option value="professional">
                Indicados por un profesional
              </option>
              <option value="personal">Introducidos por vosotros</option>
              <option value="suggested">
                Propuesta de la app confirmada
              </option>
            </select>
            {professionalEdited && (
              <span className="help" role="status">
                Origen actualizado a «Introducidos por vosotros» al editar.
              </span>
            )}
          </Field>
          <MacroNotice macros={macros} />
          <AdvancedNutritionSection profile={profile} index={index} update={update} />
        </fieldset>
      </CardContent>
    </Card>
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
      <div className="eyebrow muted">VUESTROS PERFILES</div>
      <h1 className="page-title">
        Vuestros <em>perfiles.</em>
      </h1>
      <p className="intro">
        Dos perfiles independientes para adaptar los objetivos y las raciones.
      </p>
      <div className="profile-grid">
        {profiles.map((profile, i) => (
          <ProfileCard key={i} profile={profile} index={i} update={update} />
        ))}
      </div>
    </>
  );
}
