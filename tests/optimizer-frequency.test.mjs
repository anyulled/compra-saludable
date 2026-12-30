import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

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
  const day0Lunch = result.plan.find((item) => item.day === 0 && item.meal === "Comida");
  const day7Lunch = result.plan.find((item) => item.day === 7 && item.meal === "Comida");
  assert.equal(day0Lunch.recipeId, "b_lo");
  assert.equal(day7Lunch.recipeId, "a_hi");
});
