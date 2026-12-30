import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { optimizeWithSolver } from "../lib/optimizer-core.mjs";

const { optimize } = createRequire(import.meta.url)("../lib/optimizer.cjs");

function baseProfile() {
  return { calories: 2000, protein: 100, carbs: 200, fat: 60, restrictions: "" };
}

test("evita repeticiones consecutivas cuando maxRecipeRepetitions <= 7", async () => {
  const data = {
    profiles: [baseProfile(), baseProfile()],
    products: [{ id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 }],
    recipes: [
      ...["Desayuno", "Cena", "Tentempié"].map((meal, i) => ({
        id: `base_${i}`,
        meal,
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "p", amount: 100 }],
        rating: 3,
      })),
      ...Array.from({ length: 3 }, (_, i) => ({
        id: `lunch_${i}`,
        meal: "Comida",
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "p", amount: 100 }],
        rating: 3,
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `b_${i}`,
        meal: "Desayuno",
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "p", amount: 100 }],
        rating: 3,
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `c_${i}`,
        meal: "Cena",
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "p", amount: 100 }],
        rating: 3,
      })),
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `t_${i}`,
        meal: "Tentempié",
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "p", amount: 100 }],
        rating: 3,
      })),
    ],
    optimizationOptions: { maxRecipeRepetitions: 6 },
  };
  const result = await optimize(data);
  assert.equal(result.plan.length, 56);
  for (const meal of ["Desayuno", "Comida", "Cena", "Tentempié"]) {
    const seq = result.plan.filter((item) => item.meal === meal).map((item) => item.recipeId);
    for (let day = 1; day < 14; day++) {
      assert.notEqual(seq[day], seq[day - 1]);
    }
  }
});

test("reutiliza envases compartidos antes de abrir ingredientes caros adicionales", async () => {
  const data = {
    profiles: [baseProfile(), baseProfile()],
    products: [
      { id: "shared", name: "Arroz", unit: "g", size: 5000, price: 2, stock: 0 },
      { id: "expensive", name: "Extra caro", unit: "g", size: 5000, price: 80, stock: 0 },
    ],
    recipes: [
      ...["Desayuno", "Cena", "Tentempié"].map((meal, i) => ({
        id: `r_${i}`,
        meal,
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "shared", amount: 100 }],
        rating: 3,
      })),
      {
        id: "cheap_lunch",
        meal: "Comida",
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "shared", amount: 100 }],
        rating: 3,
      },
      {
        id: "expensive_lunch",
        meal: "Comida",
        approved: true,
        calories: 500,
        protein: 25,
        carbs: 50,
        fat: 15,
        sodiumMg: 100,
        ingredients: [{ productId: "expensive", amount: 100 }],
        rating: 3,
      },
    ],
  };
  const result = await optimize(data);
  assert.equal(result.shopping.some((item) => item.id === "expensive"), false);
  assert.ok(result.plan.filter((item) => item.meal === "Comida").every((item) => item.recipeId === "cheap_lunch"));
});

test("suavizado diario intercambia comidas entre semanas respetando mínimos de grupos", async () => {
  const recipe = (id, meal, calories, foodGroups) => ({
    id,
    meal,
    approved: true,
    calories,
    protein: calories / 20,
    carbs: calories / 10,
    fat: calories * 0.03,
    sodiumMg: calories / 5,
    ingredients: [{ productId: "p", amount: calories / 5 }],
    rating: 3,
    ...(foodGroups ? { foodGroups } : {}),
  });
  const data = {
    profiles: [baseProfile(), baseProfile()],
    products: [{ id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 }],
    recipes: [
      recipe("d_0", "Desayuno", 500),
      recipe("d_1", "Desayuno", 500),
      recipe("t_0", "Tentempié", 500),
      recipe("t_1", "Tentempié", 500),
      recipe("a_hi", "Comida", 700, ["legumbres"]),
      recipe("b_lo", "Comida", 300),
      recipe("m_mid", "Comida", 500),
      recipe("c_hi", "Cena", 800),
      recipe("c_mid_a", "Cena", 500),
      recipe("c_mid_b", "Cena", 500),
      recipe("c_lo", "Cena", 200),
    ],
    locks: [
      { day: 0, meal: "Cena", recipeId: "c_hi" },
      { day: 7, meal: "Cena", recipeId: "c_lo" },
      ...[1, 2, 3, 4, 5, 6].map((day) => ({ day, meal: "Cena", recipeId: "c_mid_a" })),
      ...[8, 9, 10, 11, 12, 13].map((day) => ({ day, meal: "Cena", recipeId: "c_mid_b" })),
    ],
    optimizationOptions: { categoryMinimums: { legumbres: 1 }, maxRecipeRepetitions: 7 },
  };
  const result = await optimize(data);
  assert.equal(result.plan.length, 56);
  for (let week = 0; week < 2; week++) {
    const legCount = result.plan.filter((item) => Math.floor(item.day / 7) === week && item.recipeId === "a_hi").length;
    assert.ok(legCount >= 1);
  }
  const lunchSeq = result.plan.filter((item) => item.meal === "Comida").map((item) => item.recipeId);
  for (let day = 1; day < 14; day++) {
    assert.notEqual(lunchSeq[day], lunchSeq[day - 1]);
  }
  const day0Lunch = result.plan.find((item) => item.day === 0 && item.meal === "Comida");
  assert.notEqual(day0Lunch.recipeId, "a_hi");
});

function makeRecipe(id, meal, overrides = {}) {
  return {
    id,
    meal,
    approved: true,
    calories: 500,
    protein: 25,
    carbs: 50,
    fat: 15,
    sodiumMg: 100,
    ingredients: [{ productId: "p", amount: 100 }],
    rating: 3,
    ...overrides,
  };
}

function makeFakeSolver(buildValues) {
  return async () => ({
    solve: (lp) => {
      const modelInfo = buildValues(lp);
      return { Status: modelInfo.status || "Time limit reached", Columns: modelInfo.columns };
    },
  });
}

function solveWithOverrides(data, valuesByVarName, status = "Time limit reached") {
  return optimizeWithSolver(
    data,
    makeFakeSolver((lp) => {
      const varSection = lp.slice(lp.indexOf("\nBounds\n") + 8, lp.indexOf("\nGenerals\n"));
      const varCount = varSection.split("\n").filter(Boolean).length;
      const columns = Object.fromEntries(Array.from({ length: varCount }, (_, i) => [`v${i}`, { Primal: 0 }]));
      const modelKeys = buildExpectedVariableOrder(data);
      const merged = { ...valuesByVarName };
      for (const r of data.recipes) {
        if (merged[`excess_${r.id}`] === undefined) {
          merged[`excess_${r.id}`] = Math.max(0, (merged[`n_${r.id}`] || 0) - 1);
        }
      }
      for (const [name, val] of Object.entries(merged)) {
        const idx = modelKeys.indexOf(name);
        if (idx >= 0) columns[`v${idx}`] = { Primal: val };
      }
      return { status, columns };
    }),
  );
}

function buildExpectedVariableOrder(data) {
  const start = data.optimizationOptions?.startDate ? Date.parse(data.optimizationOptions.startDate + "T00:00:00Z") : null;
  const usableDays = {};
  for (const p of data.products) {
    usableDays[p.id] = p.expiresOn
      ? Math.max(0, Math.min(14, Math.floor((Date.parse(p.expiresOn + "T00:00:00Z") - start) / 86400000) + 1))
      : 14;
  }
  const expiringSet = new Set(data.products.filter((p) => usableDays[p.id] > 0 && usableDays[p.id] < 14 && p.stock > 0).map((p) => p.id));
  const locks = data.locks ?? [];
  const order = [];
  for (const r of data.recipes) {
    order.push(`excess_${r.id}`, `n_${r.id}`, `x_${r.id}_0`, `x_${r.id}_1`);
    const seen = new Set();
    for (const ing of r.ingredients) {
      if (!expiringSet.has(ing.productId) || seen.has(ing.productId)) continue;
      seen.add(ing.productId);
      const usable = usableDays[ing.productId];
      const mealLocked = locks.filter((l) => l.meal === r.meal && l.day < usable).length;
      const lockedBefore = locks.filter((l) => l.recipeId === r.id && l.day < usable).length;
      if (lockedBefore + (usable - mealLocked) > 0) order.push(`eh_${r.id}_${ing.productId}`);
    }
  }
  for (const p of data.products) {
    order.push(`buy_${p.id}`, `remaining_${p.id}`);
    if (usableDays[p.id] < 14 && p.stock > 0) {
      order.push(`expired_stock_${p.id}`);
      if (usableDays[p.id] > 0) order.push(`usable_stock_${p.id}`);
    }
  }
  return order;
}

test("tolerancia de coma flotante en envases evita comprar un envase extra por redondeo", async () => {
  const prof = { ...baseProfile(), nutritionGoals: { fiberMinG: 40 } };
  const makeData = (stock) => ({
    profiles: [prof, prof],
    products: [{ id: "p", name: "Especia", unit: "g", size: 100, price: 2, stock }],
    recipes: ["Desayuno", "Comida", "Cena", "Tentempié"].map((meal, i) =>
      makeRecipe(`r_${i}`, meal, { fiberG: 10, ingredients: [{ productId: "p", amount: 1.2 }] }),
    ),
  });
  const exact = await optimize(makeData(34.4));
  assert.equal(exact.shopping[0].packages, 1);
  const slightlyShort = await optimize(makeData(34.3));
  assert.equal(slightlyShort.shopping[0].packages, 2);
  const covered = await optimize(makeData(134.4));
  assert.equal(covered.shopping.length, 0);
});

test("el suavizado revisa todos los ingredientes con caducidad antes de intercambiar días", async () => {
  const data = {
    profiles: [baseProfile(), baseProfile()],
    products: [
      { id: "p", name: "Base", unit: "g", size: 1000, price: 1, stock: 0 },
      { id: "early", name: "Fresco", unit: "g", size: 1000, price: 10, stock: 200, expiresOn: "2026-01-01" },
      { id: "mid", name: "Medio", unit: "g", size: 1000, price: 10, stock: 800, expiresOn: "2026-01-07" },
    ],
    recipes: [
      makeRecipe("d_0", "Desayuno"),
      makeRecipe("t_0", "Tentempié"),
      makeRecipe("m_exp", "Comida", {
        calories: 700,
        protein: 35,
        carbs: 70,
        fat: 21,
        ingredients: [
          { productId: "early", amount: 100 },
          { productId: "mid", amount: 100 },
        ],
      }),
      makeRecipe("m_lo", "Comida", { calories: 300, protein: 15, carbs: 30, fat: 9 }),
      makeRecipe("c_hi", "Cena", { calories: 800, protein: 40, carbs: 80, fat: 24 }),
      makeRecipe("c_mid", "Cena", { calories: 500 }),
      makeRecipe("c_lo", "Cena", { calories: 200, protein: 10, carbs: 20, fat: 6 }),
    ],
    locks: [
      { day: 0, meal: "Comida", recipeId: "m_exp" },
      { day: 2, meal: "Cena", recipeId: "c_hi" },
      { day: 9, meal: "Cena", recipeId: "c_lo" },
      ...[0, 1, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13].map((day) => ({ day, meal: "Cena", recipeId: "c_mid" })),
    ],
    optimizationOptions: { startDate: "2026-01-01" },
  };
  const values = {
    n_d_0: 14, x_d_0_0: 28, x_d_0_1: 28,
    n_t_0: 14, x_t_0_0: 28, x_t_0_1: 28,
    n_m_exp: 4, x_m_exp_0: 8, x_m_exp_1: 8, eh_m_exp_early: 4, eh_m_exp_mid: 16,
    n_m_lo: 10, x_m_lo_0: 20, x_m_lo_1: 20,
    n_c_hi: 1, x_c_hi_0: 2, x_c_hi_1: 2,
    n_c_mid: 12, x_c_mid_0: 24, x_c_mid_1: 24,
    n_c_lo: 1, x_c_lo_0: 2, x_c_lo_1: 2,
    buy_p: 11, remaining_p: 600,
    buy_early: 1, remaining_early: 400, expired_stock_early: 0, usable_stock_early: 200,
    expired_stock_mid: 0, usable_stock_mid: 800,
  };
  const res = await solveWithOverrides(data, values);
  const expDays = res.plan.filter((item) => item.recipeId === "m_exp").map((item) => item.day);
  assert.ok(expDays.every((day) => day < 7));
  assert.equal(res.leftovers.find((item) => item.id === "mid").expiredStock, 0);
});

test("reserva cuota de grupos para la segunda semana y repara desequilibrios entre semanas", async () => {
  const data = {
    profiles: [baseProfile(), baseProfile()],
    products: [
      { id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 },
      { id: "exp", name: "Perecedero", unit: "g", size: 1000, price: 5, stock: 400, expiresOn: "2026-01-01" },
    ],
    recipes: [
      makeRecipe("d_0", "Desayuno"),
      makeRecipe("d_1", "Desayuno"),
      makeRecipe("c_0", "Cena"),
      makeRecipe("c_1", "Cena"),
      makeRecipe("t_0", "Tentempié"),
      makeRecipe("t_1", "Tentempié"),
      makeRecipe("leg_exp", "Comida", {
        foodGroups: ["legumbres"],
        ingredients: [{ productId: "exp", amount: 100 }],
      }),
      makeRecipe("leg_std", "Comida", { foodGroups: ["legumbres"] }),
      makeRecipe("plain", "Comida"),
    ],
    optimizationOptions: { categoryMinimums: { legumbres: 3 }, startDate: "2026-01-01", maxRecipeRepetitions: 8 },
  };
  const real = await optimize(data);
  for (let week = 0; week < 2; week++) {
    const count = real.plan.filter(
      (item) => Math.floor(item.day / 7) === week && (item.recipeId === "leg_exp" || item.recipeId === "leg_std"),
    ).length;
    assert.ok(count >= 3);
  }
  const injected = await solveWithOverrides(data, {
    n_d_0: 7, x_d_0_0: 14, x_d_0_1: 14,
    n_d_1: 7, x_d_1_0: 14, x_d_1_1: 14,
    n_c_0: 7, x_c_0_0: 14, x_c_0_1: 14,
    n_c_1: 7, x_c_1_0: 14, x_c_1_1: 14,
    n_t_0: 7, x_t_0_0: 14, x_t_0_1: 14,
    n_t_1: 7, x_t_1_0: 14, x_t_1_1: 14,
    n_leg_exp: 4, x_leg_exp_0: 8, x_leg_exp_1: 8, eh_leg_exp_exp: 1,
    n_leg_std: 2, x_leg_std_0: 4, x_leg_std_1: 4,
    n_plain: 8, x_plain_0: 16, x_plain_1: 16,
    buy_p: 11, remaining_p: 600,
    buy_exp: 1, remaining_exp: 600, expired_stock_exp: 350, usable_stock_exp: 50,
  });
  for (let week = 0; week < 2; week++) {
    const count = injected.plan.filter(
      (item) => Math.floor(item.day / 7) === week && (item.recipeId === "leg_exp" || item.recipeId === "leg_std"),
    ).length;
    assert.ok(count >= 3);
  }

  const repairData = {
    profiles: [baseProfile(), baseProfile()],
    products: [{ id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 }],
    recipes: [
      makeRecipe("d_0", "Desayuno"),
      makeRecipe("d_1", "Desayuno"),
      makeRecipe("c_0", "Cena"),
      makeRecipe("c_1", "Cena"),
      makeRecipe("t_0", "Tentempié"),
      makeRecipe("t_1", "Tentempié"),
      makeRecipe("leg_c", "Comida", { foodGroups: ["legumbres"] }),
      makeRecipe("ver_c", "Comida", { foodGroups: ["verduras"] }),
      makeRecipe("plain_c", "Comida"),
    ],
    locks: [7, 9, 11].map((day) => ({ day, meal: "Comida", recipeId: "plain_c" })),
    optimizationOptions: { categoryMinimums: { legumbres: 3, verduras: 1 }, maxRecipeRepetitions: 7 },
  };
  const repaired = await solveWithOverrides(repairData, {
    n_d_0: 7, x_d_0_0: 14, x_d_0_1: 14,
    n_d_1: 7, x_d_1_0: 14, x_d_1_1: 14,
    n_c_0: 7, x_c_0_0: 14, x_c_0_1: 14,
    n_c_1: 7, x_c_1_0: 14, x_c_1_1: 14,
    n_t_0: 7, x_t_0_0: 14, x_t_0_1: 14,
    n_t_1: 7, x_t_1_0: 14, x_t_1_1: 14,
    n_leg_c: 6, x_leg_c_0: 12, x_leg_c_1: 12,
    n_ver_c: 2, x_ver_c_0: 4, x_ver_c_1: 4,
    n_plain_c: 6, x_plain_c_0: 12, x_plain_c_1: 12,
    buy_p: 12, remaining_p: 800,
  });
  for (let week = 0; week < 2; week++) {
    const legCount = repaired.plan.filter(
      (item) => Math.floor(item.day / 7) === week && item.recipeId === "leg_c",
    ).length;
    const verCount = repaired.plan.filter(
      (item) => Math.floor(item.day / 7) === week && item.recipeId === "ver_c",
    ).length;
    assert.ok(legCount >= 3);
    assert.ok(verCount >= 1);
  }
});

test("evita repeticiones consecutivas cuando una receta con caducidad ocupa 7 de 14 días", async () => {
  const data = {
    profiles: [baseProfile(), baseProfile()],
    products: [
      { id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 },
      { id: "exp", name: "Fresco", unit: "g", size: 1000, price: 5, stock: 200, expiresOn: "2026-01-01" },
    ],
    recipes: [
      makeRecipe("d_0", "Desayuno"),
      makeRecipe("d_1", "Desayuno"),
      makeRecipe("c_0", "Cena"),
      makeRecipe("c_1", "Cena"),
      makeRecipe("t_0", "Tentempié"),
      makeRecipe("t_1", "Tentempié"),
      makeRecipe("e_meal", "Comida", { ingredients: [{ productId: "exp", amount: 100 }] }),
      makeRecipe("a_meal", "Comida"),
      makeRecipe("b_meal", "Comida"),
    ],
    optimizationOptions: { maxRecipeRepetitions: 7, startDate: "2026-01-01" },
  };
  const res = await solveWithOverrides(data, {
    n_d_0: 7, x_d_0_0: 14, x_d_0_1: 14,
    n_d_1: 7, x_d_1_0: 14, x_d_1_1: 14,
    n_c_0: 7, x_c_0_0: 14, x_c_0_1: 14,
    n_c_1: 7, x_c_1_0: 14, x_c_1_1: 14,
    n_t_0: 7, x_t_0_0: 14, x_t_0_1: 14,
    n_t_1: 7, x_t_1_0: 14, x_t_1_1: 14,
    n_e_meal: 7, x_e_meal_0: 14, x_e_meal_1: 14, eh_e_meal_exp: 2,
    n_a_meal: 4, x_a_meal_0: 8, x_a_meal_1: 8,
    n_b_meal: 3, x_b_meal_0: 6, x_b_meal_1: 6,
    buy_p: 10, remaining_p: 200,
    buy_exp: 2, remaining_exp: 800, expired_stock_exp: 100, usable_stock_exp: 100,
  });
  const lunchSeq = res.plan.filter((item) => item.meal === "Comida").map((item) => item.recipeId);
  for (let day = 1; day < 14; day++) {
    assert.notEqual(lunchSeq[day], lunchSeq[day - 1]);
  }
});

test("exige cumplimiento diario estricto de nutrientes opcionales al repartir medias raciones", async () => {
  const prof0 = { ...baseProfile(), nutritionGoals: { saturatedFatMaxG: 9 } };
  const makeBase = () => ({
    profiles: [prof0, baseProfile()],
    products: [{ id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 }],
    recipes: [
      makeRecipe("d_hi", "Desayuno", { saturatedFatG: 3 }),
      makeRecipe("d_lo", "Desayuno", { saturatedFatG: 1 }),
      makeRecipe("c_0", "Cena", { saturatedFatG: 2 }),
      makeRecipe("t_0", "Tentempié", { saturatedFatG: 2 }),
      makeRecipe("m_0", "Comida", { saturatedFatG: 2 }),
    ],
    locks: [
      { day: 0, meal: "Desayuno", recipeId: "d_hi" },
      ...Array.from({ length: 13 }, (_, i) => ({ day: i + 1, meal: "Desayuno", recipeId: "d_lo" })),
    ],
  });
  const okRes = await solveWithOverrides(makeBase(), {
    n_d_hi: 1, x_d_hi_0: 2, x_d_hi_1: 2,
    n_d_lo: 13, x_d_lo_0: 26, x_d_lo_1: 26,
    n_c_0: 14, x_c_0_0: 28, x_c_0_1: 28,
    n_t_0: 14, x_t_0_0: 28, x_t_0_1: 28,
    n_m_0: 14, x_m_0_0: 29, x_m_0_1: 28,
    buy_p: 12, remaining_p: 750,
  });
  assert.equal(okRes.solutionStatus, "feasible");
  const fatById = new Map(makeBase().recipes.map((r) => [r.id, r.saturatedFatG]));
  for (let day = 0; day < 14; day++) {
    const satFat = okRes.plan
      .filter((item) => item.day === day)
      .reduce((sum, item) => sum + fatById.get(item.recipeId) * item.portions[0], 0);
    assert.ok(satFat <= 9 + 1e-6);
  }

  const badData = {
    profiles: [prof0, baseProfile()],
    products: [{ id: "p", name: "Base", unit: "g", size: 1000, price: 2, stock: 0 }],
    recipes: [
      makeRecipe("d_0", "Desayuno", { saturatedFatG: 0 }),
      makeRecipe("c_0", "Cena", { saturatedFatG: 0 }),
      makeRecipe("t_0", "Tentempié", { saturatedFatG: 0 }),
      makeRecipe("m_fat", "Comida", { saturatedFatG: 12 }),
      makeRecipe("m_lean", "Comida", { saturatedFatG: 0 }),
    ],
  };
  await assert.rejects(
    solveWithOverrides(badData, {
      n_d_0: 14, x_d_0_0: 28, x_d_0_1: 28,
      n_c_0: 14, x_c_0_0: 28, x_c_0_1: 28,
      n_t_0: 14, x_t_0_0: 28, x_t_0_1: 28,
      n_m_fat: 1, x_m_fat_0: 2, x_m_fat_1: 2,
      n_m_lean: 13, x_m_lean_0: 26, x_m_lean_1: 26,
      buy_p: 12, remaining_p: 800,
    }),
    /Time limit reached/,
  );
  await assert.rejects(
    solveWithOverrides(
      badData,
      {
        n_d_0: 14, x_d_0_0: 28, x_d_0_1: 28,
        n_c_0: 14, x_c_0_0: 28, x_c_0_1: 28,
        n_t_0: 14, x_t_0_0: 28, x_t_0_1: 28,
        n_m_fat: 1, x_m_fat_0: 2, x_m_fat_1: 2,
        n_m_lean: 13, x_m_lean_0: 26, x_m_lean_1: 26,
        buy_p: 12, remaining_p: 800,
      },
      "Optimal",
    ),
    /No se ha encontrado/,
  );
});

test("el MILP descuenta existencias caducables solo cuando las fijaciones permiten consumirlas a tiempo", async () => {
  const lockedLateData = {
    profiles: [baseProfile(), baseProfile()],
    products: [
      { id: "p", name: "Base", unit: "g", size: 1000, price: 1, stock: 0 },
      { id: "exp", name: "Pescado", unit: "g", size: 100, price: 5, stock: 1000, expiresOn: "2026-01-07" },
    ],
    recipes: [
      makeRecipe("d_0", "Desayuno"),
      makeRecipe("d_1", "Desayuno"),
      makeRecipe("c_0", "Cena"),
      makeRecipe("c_1", "Cena"),
      makeRecipe("t_0", "Tentempié"),
      makeRecipe("t_1", "Tentempié"),
      makeRecipe("m_exp", "Comida", { ingredients: [{ productId: "exp", amount: 200 }] }),
      makeRecipe("m_plain", "Comida"),
    ],
    locks: Array.from({ length: 7 }, (_, i) => ({ day: i + 7, meal: "Comida", recipeId: "m_exp" })),
    optimizationOptions: { startDate: "2026-01-01", maxRecipeRepetitions: 7 },
  };
  const lateRes = await optimize(lockedLateData);
  const expShop = lateRes.shopping.find((item) => item.id === "exp");
  assert.equal(expShop.packages, 14);
  assert.equal(lateRes.leftovers.find((item) => item.id === "exp").expiredStock, 1000);

  const pairedData = {
    profiles: [baseProfile(), baseProfile()],
    products: [
      { id: "p", name: "Base", unit: "g", size: 100, price: 15, stock: 0 },
      { id: "exp", name: "Pescado", unit: "g", size: 100, price: 20, stock: 1000, expiresOn: "2026-01-07" },
    ],
    recipes: [
      makeRecipe("d_early", "Desayuno", { sodiumMg: 120, ingredients: [{ productId: "exp", amount: 100 }] }),
      makeRecipe("d_plain", "Desayuno"),
      makeRecipe("m_late", "Comida", { sodiumMg: 100, ingredients: [{ productId: "exp", amount: 100 }] }),
      makeRecipe("m_plain", "Comida"),
      makeRecipe("c_0", "Cena"),
      makeRecipe("t_0", "Tentempié"),
    ],
    locks: Array.from({ length: 7 }, (_, i) => ({ day: i, meal: "Comida", recipeId: "m_plain" })),
    optimizationOptions: { startDate: "2026-01-01" },
  };
  const pairedRes = await optimize(pairedData);
  const earlyCount = pairedRes.plan.filter((item) => item.recipeId === "d_early").length;
  const lateCount = pairedRes.plan.filter((item) => item.recipeId === "m_late").length;
  assert.ok(earlyCount > lateCount);
  assert.equal(lateCount, 0);
});
