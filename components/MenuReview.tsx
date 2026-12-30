"use client";
import { useState } from "react";
import { nutrients } from "../lib/nutrients.mjs";
import { daySummary } from "../lib/plan-review.mjs";
import type { State, Meal } from "../lib/types";

type ExtraNutrient = (typeof nutrients)[number];
type DailySummary = NonNullable<ReturnType<typeof daySummary>>;
type WeekFilter = "week1" | "week2" | "all";

function ExtraNutrientLine({
  nutrient,
  profile,
  summary,
}: {
  nutrient: ExtraNutrient;
  profile: State["profiles"][number];
  summary: DailySummary;
}) {
  const value = summary.extras[nutrient.key];
  return (
    <span className="extra-line" key={nutrient.key}>
      <br />
      {nutrient.label}: {value.known === value.total
        ? `${value.amount.toFixed(1)} ${nutrient.unit}`
        : `datos de ${value.known}/${value.total} comidas`} · {nutrient.direction === "min" ? "mín." : "máx."} {profile.nutritionGoals?.[nutrient.goal as keyof NonNullable<typeof profile.nutritionGoals>]} {nutrient.unit}/día
    </span>
  );
}

function visibleDayIndexes(filter: WeekFilter) {
  if (filter === "week1") return [0, 1, 2, 3, 4, 5, 6];
  if (filter === "week2") return [7, 8, 9, 10, 11, 12, 13];
  return Array.from({ length: 14 }, (_, index) => index);
}

function validCandidates(data: State, meal: Meal) {
  return data.recipes.filter(
    (r) =>
      r.approved &&
      r.meal === meal &&
      typeof r.sodiumMg === "number" &&
      Number.isFinite(r.sodiumMg) &&
      r.sodiumMg >= 0 &&
      nutrients.every(
        (n) =>
          !data.profiles.some(
            (p) =>
              p.nutritionGoals?.[n.goal as keyof NonNullable<typeof p.nutritionGoals>] != null,
          ) ||
          (typeof r[n.key as keyof typeof r] === "number" &&
            Number.isFinite(r[n.key as keyof typeof r]) &&
            Number(r[n.key as keyof typeof r]) >= 0),
      ),
  );
}

function DayNutrition({ data, day }: { data: State; day: number }) {
  return (
    <div className="daily-nutrition">
      <strong>Resumen diario</strong>
      {data.profiles.map((profile, i) => {
        const sum = daySummary(data.plan, data.recipes, day, i);
        const showVitD = Boolean(sum && (sum.vitaminD.knownMeals > 0 || profile.vitaminDGoalMcg !== undefined));
        return (
          <div key={i}>
            <span>{profile.name}</span>
            {sum ? (
              <p>
                {Math.round(sum.calories)} / {profile.calories} kcal
                <br />P {Math.round(sum.protein)} / {profile.protein} g · C {Math.round(sum.carbs)} / {profile.carbs} g · G {Math.round(sum.fat)} / {profile.fat} g
                {showVitD && (
                  <>
                    <br />
                    Vitamina D: {sum.vitaminD.knownMcg.toFixed(1)} µg
                    {profile.vitaminDGoalMcg !== undefined ? ` · ref. ${profile.vitaminDGoalMcg} µg/día` : ""}
                  </>
                )}
                {nutrients
                  .filter((nutrient) => profile.nutritionGoals?.[nutrient.goal as keyof NonNullable<typeof profile.nutritionGoals>] != null)
                  .map((nutrient) => (
                    <ExtraNutrientLine key={nutrient.key} nutrient={nutrient} profile={profile} summary={sum} />
                  ))}
              </p>
            ) : (
              <p>Datos incompletos; vuelve a generar el menú.</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

type Props = {
  data: State;
  busy: boolean;
  stale: boolean;
  dirty: boolean;
  updateLock: (day: number, meal: Meal, recipeId: string | null) => void;
  onDiscardPending?: () => void;
};

export default function MenuReview({ data, busy, stale, dirty, updateLock, onDiscardPending }: Props) {
  const [week, setWeek] = useState<WeekFilter>("week1");
  const days = visibleDayIndexes(week);
  return (
    <>
      {(dirty || stale) && (
        <div className="warning" role="status">
          <span>
            {stale ? "Los datos usados para este menú han cambiado. " : ""}
            {dirty ? "Hay selecciones pendientes. " : ""}Vuelve a generar el menú antes de confirmar; los resúmenes muestran el plan anterior.
          </span>
          {dirty && onDiscardPending && (
            <button type="button" className="text-button" onClick={onDiscardPending}>
              Descartar cambios
            </button>
          )}
        </div>
      )}
      <div className="week-tabs" role="group" aria-label="Filtrar días del menú">
        <button type="button" aria-pressed={week === "week1"} className={week === "week1" ? "filter-pill active" : "filter-pill"} onClick={() => setWeek("week1")}>Semana 1 (días 1–7)</button>
        <button type="button" aria-pressed={week === "week2"} className={week === "week2" ? "filter-pill active" : "filter-pill"} onClick={() => setWeek("week2")}>Semana 2 (días 8–14)</button>
        <button type="button" aria-pressed={week === "all"} className={week === "all" ? "filter-pill active" : "filter-pill"} onClick={() => setWeek("all")}>Los 14 días</button>
      </div>
      <div className="plan-grid">
        {days.map((day) => (
          <section className="day" key={day}>
            <small>DÍA {String(day + 1).padStart(2, "0")}</small>
            {data.plan
              .filter((x) => x.day === day)
              .map((item) => {
                const lock = (data.planLocks || []).find((l) => l.day === day && l.meal === item.meal);
                const candidates = validCandidates(data, item.meal);
                return (
                  <div className="meal" key={item.meal}>
                    <span>{item.meal}</span>
                    <label className="meal-choice">
                      <span className="sr-only">Receta para día {day + 1}, {item.meal}</span>
                      <select disabled={busy} value={lock?.recipeId || item.recipeId} onChange={(e) => updateLock(day, item.meal, e.target.value)}>
                        {candidates.map((r) => (
                          <option value={r.id} key={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="lock-choice">
                      <input type="checkbox" disabled={busy} checked={!!lock} onChange={(e) => updateLock(day, item.meal, e.target.checked ? item.recipeId : null)} /> Fijar receta
                    </label>
                    <p>{data.profiles.map((p, i) => `${p.name}: ${item.portions[i]} r.`).join(" · ")}</p>
                    {lock && lock.recipeId !== item.recipeId && <p>Selección pendiente de recalcular.</p>}
                  </div>
                );
              })}
            <DayNutrition data={data} day={day} />
          </section>
        ))}
      </div>
    </>
  );
}
