import test from "node:test";
import assert from "node:assert/strict";
import { buildFlexiblePlan, shouldBypassStrictSolver, shouldUseFlexibleFallback } from "../lib/flexible-plan.mjs";

function makeInfeasibleDataset() {
  return {
    profiles: [
      { name: "Persona 1", calories: 2117, protein: 106, carbs: 265, fat: 71, restrictions: "" },
      { name: "Persona 2", calories: 1700, protein: 85, carbs: 213, fat: 57, restrictions: "" },
    ],
    products: [
      { id: "p1", name: "Avena", unit: "g", size: 500, price: 1.5, stock: 200 },
      { id: "p2", name: "Pollo", unit: "g", size: 500, price: 4.0, stock: 0 },
      { id: "p3", name: "Verdura", unit: "g", size: 1000, price: 2.0, stock: 0, expiresOn: "2026-01-03" },
    ],
    recipes: [
      { id: "d1", name: "Tostada", meal: "Desayuno", approved: true, calories: 180, protein: 8, carbs: 18, fat: 8, sodiumMg: 200, rating: 4, ingredients: [{ productId: "p1", amount: 40 }] },
      { id: "c1", name: "Pollo A", meal: "Comida", approved: true, calories: 350, protein: 35, carbs: 15, fat: 15, sodiumMg: 400, rating: 5, ingredients: [{ productId: "p2", amount: 150 }] },
      { id: "c2", name: "Pollo B", meal: "Comida", approved: true, calories: 380, protein: 30, carbs: 25, fat: 16, sodiumMg: 420, rating: 3, ingredients: [{ productId: "p2", amount: 140 }] },
      { id: "n1", name: "Crema", meal: "Cena", approved: true, calories: 200, protein: 6, carbs: 12, fat: 12, sodiumMg: 350, rating: 4, ingredients: [{ productId: "p3", amount: 250 }] },
      { id: "t1", name: "Snack", meal: "Tentempié", approved: true, calories: 120, protein: 4, carbs: 10, fat: 6, sodiumMg: 100, rating: 3, ingredients: [{ productId: "p1", amount: 30 }] },
    ],
    optimizationOptions: { startDate: "2026-01-01", maxRecipeRepetitions: 10 },
    locks: [{ day: 0, meal: "Comida", recipeId: "c2" }],
  };
}

test("genera un menú flexible de 14 días, respeta fijaciones y calcula compra y sobrantes", () => {
  const result = buildFlexiblePlan(makeInfeasibleDataset());
  assert.equal(result.solutionStatus, "flexible");
  assert.equal(result.plan.length, 56);
  assert.equal(result.plan.find((item) => item.day === 0 && item.meal === "Comida").recipeId, "c2");
  assert.ok(result.shopping.length > 0);
  assert.ok(result.shopping.every((item) => Number.isInteger(item.packages) && item.packages > 0));
  assert.ok(result.leftovers.length > 0);
  assert.match(result.gapSummary, /Propuesta flexible/);
});

test("informa cuando el menú flexible cubre aproximadamente los objetivos", () => {
  const balanced = makeInfeasibleDataset();
  balanced.profiles = [
    { name: "A", calories: 1000, protein: 50, carbs: 100, fat: 40 },
    { name: "B", calories: 1000, protein: 50, carbs: 100, fat: 40 },
  ];
  balanced.recipes = ["Desayuno", "Comida", "Cena", "Tentempié"].map((meal, i) => ({
    id: `r${i}`, name: `R${i}`, meal, approved: true, calories: 250, protein: 12.5, carbs: 25, fat: 10, sodiumMg: 100, rating: 3, ingredients: [{ productId: "p1", amount: 50 }],
  }));
  balanced.locks = [];
  const result = buildFlexiblePlan(balanced);
  assert.match(result.gapSummary, /cubre vuestros objetivos/);
});

test("valida precondiciones y datos de recetas antes de calcular un menú flexible", () => {
  assert.throws(() => buildFlexiblePlan({}), /dos perfiles/);
  const missingMeal = makeInfeasibleDataset();
  missingMeal.recipes = missingMeal.recipes.filter((r) => r.meal !== "Desayuno");
  assert.throws(() => buildFlexiblePlan(missingMeal), /Desayuno/);
  const missingSodium = makeInfeasibleDataset();
  delete missingSodium.recipes[0].sodiumMg;
  assert.throws(() => buildFlexiblePlan(missingSodium), /Desayuno/);
});

test("activa el plan flexible ante inviabilidad o límite de tiempo del solver cuando está habilitado", () => {
  assert.equal(shouldUseFlexibleFallback({ flexibleFallback: true }, new Error("No se ha encontrado un menú que cumpla todos los objetivos.")), true);
  assert.equal(shouldUseFlexibleFallback({ flexibleFallback: true }, new Error("El cálculo no ha terminado con una solución verificada (Time limit reached).")), true);
  assert.equal(shouldUseFlexibleFallback({ flexibleFallback: false }, new Error("No se ha encontrado un menú que cumpla todos los objetivos.")), false);
  assert.equal(shouldUseFlexibleFallback({ flexibleFallback: true }, "No se ha encontrado un menú"), false);
  assert.equal(shouldUseFlexibleFallback({ flexibleFallback: true }, new Error("Se necesitan dos perfiles.")), false);
});

test("omite el solver estricto cuando el modo flexible está activo y hay más de 120 recetas aprobadas", () => {
  const approved = (count) => Array.from({ length: count }, (_, i) => ({ id: `r${i}`, approved: true }));
  const unapproved = (count) => Array.from({ length: count }, (_, i) => ({ id: `u${i}`, approved: false }));
  assert.equal(shouldBypassStrictSolver({ flexibleFallback: true, recipes: approved(121) }), true);
  assert.equal(shouldBypassStrictSolver({ flexibleFallback: true, recipes: approved(120) }), false);
  assert.equal(shouldBypassStrictSolver({ flexibleFallback: false, recipes: approved(150) }), false);
  assert.equal(shouldBypassStrictSolver({ flexibleFallback: true, recipes: [...approved(50), ...unapproved(100)] }), false);
  assert.equal(shouldBypassStrictSolver({ flexibleFallback: true }), false);
});

test("prioriza recetas más cercanas a los macros objetivo de cada comida cuando la valoración es igual", () => {
  const data = makeInfeasibleDataset();
  data.locks = [];
  data.recipes = [
    ...Array.from({ length: 14 }, (_, i) => ({
      id: `low-${i}`, name: `Baja ${i}`, meal: "Comida", approved: true, calories: 120, protein: 4, carbs: 5, fat: 8, sodiumMg: 100, rating: 3, ingredients: [{ productId: "p2", amount: 50 }],
    })),
    { id: "fit-comida", name: "Equilibrada", meal: "Comida", approved: true, calories: 460, protein: 24, carbs: 56, fat: 16, sodiumMg: 300, rating: 3, ingredients: [{ productId: "p2", amount: 150 }] },
    { id: "d1", name: "Desayuno", meal: "Desayuno", approved: true, calories: 280, protein: 14, carbs: 35, fat: 10, sodiumMg: 150, rating: 3, ingredients: [{ productId: "p1", amount: 40 }] },
    { id: "n1", name: "Cena", meal: "Cena", approved: true, calories: 350, protein: 18, carbs: 45, fat: 12, sodiumMg: 250, rating: 3, ingredients: [{ productId: "p3", amount: 250 }] },
    { id: "t1", name: "Tentempié", meal: "Tentempié", approved: true, calories: 180, protein: 9, carbs: 22, fat: 6, sodiumMg: 80, rating: 3, ingredients: [{ productId: "p1", amount: 30 }] },
  ];
  const result = buildFlexiblePlan(data);
  const firstLunch = result.plan.find((item) => item.day === 0 && item.meal === "Comida");
  assert.equal(firstLunch.recipeId, "fit-comida");
});
