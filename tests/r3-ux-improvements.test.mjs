import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { JSDOM } from "jsdom";
import { mockOpts } from "./helpers/mock-module.mjs";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
globalThis.window = dom.window;
globalThis.document = dom.window.document;
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true });
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.MutationObserver = dom.window.MutationObserver;
globalThis.localStorage = dom.window.localStorage;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
mock.module("next/image", mockOpts({
  default: ({ src, alt }) => React.createElement("img", { src, alt }),
}));

const { render, screen, fireEvent, cleanup, waitFor } = await import("@testing-library/react");
const { formatEur, formatNum, formatDateEs, formatProductSource } = await import("../lib/format.mjs");
const { applyChosenIngredientBatch, inferNoticeTone } = await import("../lib/dashboard-state.mjs");
const { draftStatusLabel, recipeValidationErrors } = await import("../lib/recipe-workflow.mjs");
const { default: ShoppingPanel } = await import("../components/ShoppingPanel.tsx");
const { default: IngredientProductResolver } = await import("../components/IngredientProductResolver.tsx");
const { default: RecipeEntryForm } = await import("../components/RecipeEntryForm.tsx");
const { default: SavedRecipesList } = await import("../components/SavedRecipesList.tsx");
const { default: Profiles } = await import("../components/Profiles.tsx");
const { default: Dashboard } = await import("../app/dashboard.tsx");

const originalFetch = globalThis.fetch;
const originalClipboard = navigator.clipboard;

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  globalThis.fetch = originalFetch;
  Object.defineProperty(navigator, "clipboard", { value: originalClipboard, configurable: true });
});

test("formatters render es-ES decimals, dates, and legacy Mercadona sources", () => {
  assert.equal(formatEur(12.4), "12,40 €");
  assert.equal(formatEur(Number.NaN), "0,00 €");
  assert.equal(formatNum(1.5, 1), "1,5");
  assert.equal(formatNum(undefined, 1), "0,0");
  assert.equal(formatDateEs(""), "");
  assert.equal(formatDateEs("invalid-date"), "invalid-date");
  assert.match(formatDateEs("2026-11-07T22:18:48.573Z"), /2026/);
  assert.equal(formatProductSource(""), "");
  assert.equal(formatProductSource("Manual"), "Manual");
  const formatted = formatProductSource("Mercadona · producto 5002 · consulta 2026-11-07T22:18:48.573Z");
  assert.match(formatted, /^Mercadona · CP 08191 · /);
  assert.doesNotMatch(formatted, /T22:18|5002/);
});

test("applyChosenIngredientBatch updates matching ingredients in one pass and notice tones match intent", () => {
  const chosenA = { id: "p1", name: "Arroz", unit: "g", size: 1000, price: 2, stock: 0, source: "Manual" };
  const chosenB = { id: "p2", name: "Aceite", unit: "ml", size: 1000, price: 6, stock: 0, source: "Manual" };
  const r1 = { id: "r1", name: "Plato 1", ingredients: [{ name: "Arroz", unit: "g", amount: 100 }, { name: "Aceite", unit: "ml", amount: 10 }] };
  const r2 = { id: "r2", name: "Plato 2", ingredients: [{ name: "arroz", unit: "g", amount: 80 }] };
  const state = { recipes: [r1, r2], products: [chosenA] };
  const next = applyChosenIngredientBatch([
    { recipe: r1, ingredientIndex: 0, chosen: chosenA },
    { recipe: r1, ingredientIndex: 1, chosen: chosenB },
  ], state);
  assert.equal(next.products.length, 2);
  assert.equal(next.recipes[0].ingredients[0].productId, "p1");
  assert.equal(next.recipes[0].ingredients[1].productId, "p2");
  assert.equal(next.recipes[1].ingredients[0].productId, "p1");
  assert.deepEqual(applyChosenIngredientBatch([], state), state);

  assert.equal(inferNoticeTone('Receta "Ensalada" eliminada.'), "info");
  assert.equal(inferNoticeTone("Receta restaurada."), "info");
  assert.equal(inferNoticeTone("Receta guardada. Revisa 2 ingrediente(s) en catálogo."), "warning");
  assert.equal(inferNoticeTone("2 ingredientes asociados automáticamente."), "success");
  assert.equal(draftStatusLabel({ status: "reviewed" }), "Revisada");
  assert.equal(draftStatusLabel({ status: "discarded" }), "Descartada");
  assert.equal(draftStatusLabel({ status: "reviewing" }), "En revisión");
  assert.equal(draftStatusLabel({ status: "pending" }), "Pendiente");
  assert.ok(recipeValidationErrors({ name: "", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [] }, null, false).name);
});

test("ShoppingPanel copyPendingList handles success, rejection, unsupported clipboard, and empty pending list", async () => {
  const baseData = {
    profiles: [{ name: "A" }, { name: "B" }],
    recipes: [],
    products: [],
    plan: [],
    shopping: [{ id: "s1", name: "Lentejas", packages: 2, size: 500, unit: "g", price: 1.5, checked: false }],
    confirmed: true,
    drafts: [],
    approvedDocuments: {},
  };

  let copied = "";
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (text) => { copied = text; } },
    configurable: true,
  });
  const view = render(React.createElement(ShoppingPanel, {
    data: baseData, stale: false, dirty: false, total: 3, onCheck: () => {}, onGoToMenu: () => {},
  }));
  fireEvent.click(screen.getByRole("button", { name: /Copiar lista/ }));
  await waitFor(() => assert.ok(screen.getByText(/Copiada/)));
  assert.match(copied, /3,00 €/);

  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async () => { throw new Error("denied"); } },
    configurable: true,
  });
  fireEvent.click(screen.getByRole("button", { name: /Copiada|Copiar/ }));
  await waitFor(() => assert.ok(screen.getByText(/No se pudo copiar automáticamente/)));

  Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
  fireEvent.click(screen.getByRole("button", { name: /Copiada|Copiar/ }));
  await waitFor(() => assert.ok(screen.getByText(/No se pudo copiar automáticamente/)));

  view.rerender(React.createElement(ShoppingPanel, {
    data: { ...baseData, shopping: [{ ...baseData.shopping[0], checked: true }] },
    stale: false, dirty: false, total: 3, onCheck: () => {}, onGoToMenu: () => {},
  }));
  assert.equal(screen.getByRole("button", { name: /Copiada|Copiar/ }).disabled, true);
});

test("IngredientProductResolver calls onChooseBatch once for exact matches", () => {
  const recipes = [
    {
      id: "r1",
      name: "Bol",
      ingredients: [
        {
          name: "Avena",
          unit: "g",
          amount: 50,
          productOptions: [{ id: "p1", name: "Avena", unit: "g", size: 500, price: 1.2, compatible: true, source: "Mercadona" }],
        },
        {
          name: "Leche",
          unit: "ml",
          amount: 200,
          productOptions: [{ id: "p2", name: "Leche", unit: "ml", size: 1000, price: 0.9, compatible: true, source: "Mercadona" }],
        },
      ],
    },
  ];
  let batchCalls = 0;
  let received = [];
  render(React.createElement(IngredientProductResolver, {
    recipes,
    onChoose: () => { throw new Error("single handler should not run"); },
    onChooseBatch: (assignments) => { batchCalls += 1; received = assignments; },
    onRetry: () => {},
  }));
  fireEvent.click(screen.getByRole("button", { name: "Auto-asociar exactas (2)" }));
  assert.equal(batchCalls, 1);
  assert.equal(received.length, 2);
});

test("RecipeEntryForm shows inline errors on blur and SavedRecipesList labels estimated sodium and legacy rating", () => {
  const recipe = { id: "r1", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [{ name: "", amount: 0, unit: "g" }], rating: 3, notes: "" };
  render(React.createElement(RecipeEntryForm, {
    recipe,
    setRecipe: () => {},
    products: [],
    selectedDraft: null,
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    editingRecipeId: null,
    onCancelEdit: () => {},
  }));
  fireEvent.blur(screen.getByLabelText("Nombre"));
  fireEvent.blur(screen.getByLabelText("Energía por ración (kcal)"));
  assert.ok(screen.getAllByText(/nombre|energía|kcal|mayor que 0|positivo/i).length > 0);
  assert.equal(screen.getByLabelText("Nombre").getAttribute("aria-invalid"), "true");
  cleanup();

  render(React.createElement(SavedRecipesList, {
    recipes: [{
      id: "r2",
      name: "Crema de calabaza",
      meal: "Cena",
      approved: true,
      calories: 250,
      protein: 5,
      carbs: 30,
      fat: 10,
      sodiumMg: 150,
      nutritionExtrasSource: "Estimado automáticamente al importar PDF",
      rating: 0,
      ingredients: [],
      notes: "",
    }],
    update: () => {},
  }));
  assert.ok(screen.getByText("Sodio estimado"));
  assert.ok(screen.getByRole("option", { name: "Sin valorar" }));
});

test("Dashboard batch auto-assigns exact matches in a single save", async () => {
  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 75, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let revision = 1;
  let stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [],
    recipes: [{
      id: "r1",
      name: "Gachas",
      meal: "Desayuno",
      approved: true,
      calories: 300,
      protein: 10,
      carbs: 50,
      fat: 5,
      sodiumMg: 50,
      rating: 3,
      notes: "",
      ingredients: [{
        name: "Avena",
        unit: "g",
        amount: 60,
        productOptions: [{ id: "p1", name: "Copos de avena", unit: "g", size: 500, price: 1.1, compatible: true, source: "Mercadona" }],
      }],
    }],
    plan: [],
    shopping: [],
    confirmed: false,
    drafts: [],
    approvedDocuments: {},
  };
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      stored = JSON.parse(init.body).state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
  fireEvent.click(screen.getByRole("button", { name: "Auto-asociar exactas (1)" }));
  assert.ok(await screen.findByText(/1 ingrediente asociado automáticamente/));
  await waitFor(() => assert.equal(stored.recipes[0].ingredients[0].productId, "p1"), { timeout: 3000 });
});

test("Profiles renders safety selectors for legacy clinicalReview profiles", () => {
  const updates = [];
  const legacy = {
    name: "A",
    age: 42,
    height: 175,
    weight: 85,
    sex: "male",
    activity: 1.2,
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    restrictions: "",
    clinicalReview: "yes",
    medicationRisk: "unknown",
    otherSafety: "unknown",
  };
  render(React.createElement(Profiles, {
    profiles: [legacy, { ...legacy, name: "B", clinicalReview: "no", medicationRisk: "no", otherSafety: "no" }],
    update: (index, patch) => updates.push([index, patch]),
  }));
  const medSelect = screen.getByLabelText("Riesgo por medicación");
  fireEvent.change(medSelect, { target: { value: "no" } });
  assert.deepEqual(updates[0], [0, { medicationRisk: "no" }]);
});
