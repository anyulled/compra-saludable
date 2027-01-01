import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { JSDOM } from "jsdom";
import { mockOpts } from "./helpers/mock-module.mjs";
import { applyDomPolyfills } from "./helpers/dom-polyfills.mjs";

const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
applyDomPolyfills(dom);
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
mock.module("next/image", mockOpts({
  default: ({ src, alt }) => React.createElement("img", { src, alt }),
}));

const { render, screen, fireEvent, cleanup, waitFor, within } = await import("@testing-library/react");
const { classifyShoppingAisle } = await import("../lib/shopping-aisles.mjs");
const { isEstimatedSodium } = await import("../lib/format.mjs");
const { Alert, AlertDescription } = await import("../components/ui/alert.tsx");
const { default: DashboardLayout } = await import("../components/DashboardLayout.tsx");
const { default: ShoppingPanel } = await import("../components/ShoppingPanel.tsx");
const { default: MenuReview } = await import("../components/MenuReview.tsx");
const { default: MenuPlanningPanel } = await import("../components/MenuPlanningPanel.tsx");
const { default: Profiles } = await import("../components/Profiles.tsx");
const { default: NutritionExtras } = await import("../components/NutritionExtras.tsx");
const { default: RecipeEntryForm } = await import("../components/RecipeEntryForm.tsx");
const { default: SavedRecipesList } = await import("../components/SavedRecipesList.tsx");
const { default: IngredientProductResolver } = await import("../components/IngredientProductResolver.tsx");
const { default: RecipesPanel } = await import("../components/RecipesPanel.tsx");
const { default: ProductsPanel } = await import("../components/ProductsPanel.tsx");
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

test("globals.css declares font variables, mobile shopping bar cascade, toast offset, hero flex flow, and aisle spacing", () => {
  const css = fs.readFileSync(path.resolve("app/globals.css"), "utf8");
  assert.match(css, /--font-sans:\s*var\(--font-dm-sans\)/);
  assert.match(css, /--font-serif:\s*var\(--font-dm-serif\)/);

  const mobileBarNoneIndex = css.indexOf(".shopping-mobile-bar {\n  display: none;\n}");
  const mobileBarFlexIndex = css.indexOf(".shopping-mobile-bar {\n    position: fixed;");
  assert.ok(mobileBarNoneIndex !== -1 && mobileBarFlexIndex !== -1);
  assert.ok(mobileBarNoneIndex < mobileBarFlexIndex);

  assert.match(css, /--mobile-bar-offset:\s*84px/);
  assert.match(css, /data-expanded="true"/);
  assert.match(css, /var\(--mobile-bar-offset,\s*0px\)/);
  assert.match(css, /\.aisle-group\s+\.list\s*\{\s*margin-top:\s*0;\s*\}/);
  assert.match(css, /\.wellness-hero-bottom\s*\{\s*position:\s*relative;/);
  assert.match(css, /\.google-button\s*\{\s*width:\s*100%;/);
});

test("classifyShoppingAisle routes plant milks to drinks and dairy with nuts to dairy while keeping nut butter in pantry", () => {
  assert.equal(classifyShoppingAisle("Leche de almendras"), "Bebidas e infusiones");
  assert.equal(classifyShoppingAisle("Leche de avena"), "Bebidas e infusiones");
  assert.equal(classifyShoppingAisle("Leche de soja"), "Bebidas e infusiones");
  assert.equal(classifyShoppingAisle("Queso con nueces"), "Lácteos y huevos");
  assert.equal(classifyShoppingAisle("Yogur griego con almendras"), "Lácteos y huevos");
  assert.equal(classifyShoppingAisle("Mantequilla de cacahuete"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Pan de semillas"), "Panadería y cereales");
  assert.equal(classifyShoppingAisle("Pechuga de pollo con especias"), "Carnes y pescados");
  assert.equal(classifyShoppingAisle("Ensalada con nueces"), "Frutas y verduras");
});

test("Alert defaults to no live role and DashboardLayout exposes skip link and separates header from main", () => {
  const alertView = render(
    React.createElement(Alert, null, React.createElement(AlertDescription, null, "Texto informativo")),
  );
  assert.equal(alertView.container.querySelector("[data-slot='alert']")?.getAttribute("role"), null);
  cleanup();

  const layout = render(
    React.createElement(DashboardLayout, {
      email: "user@example.com",
      tab: "Inicio",
      onTabChange: () => {},
      data: {
        profiles: [],
        products: [],
        recipes: [],
        plan: [],
        shopping: [],
        confirmed: false,
        drafts: [],
        approvedDocuments: {},
      },
      downloadCurrent: () => {},
      importing: false,
      persistingUpload: false,
      importProgress: "",
    }, React.createElement("p", null, "Principal")),
  );
  const skipLink = screen.getByRole("link", { name: "Saltar al contenido principal" });
  assert.equal(skipLink.getAttribute("href"), "#main-content");
  const main = layout.container.querySelector("main#main-content");
  assert.ok(main);
  assert.equal(main.querySelector("header"), null);
  assert.ok(layout.container.querySelector("header.topbar"));
});

test("ShoppingPanel mobile quick-bar displays total, copies pending items, and resets checked items with confirmation", async () => {
  let uncheckedAll = 0;
  let copiedText = "";
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async (text) => { copiedText = text; } },
    configurable: true,
  });
  const data = {
    profiles: [{ name: "A" }, { name: "B" }],
    products: [],
    recipes: [],
    plan: [],
    shopping: [
      { id: "s1", name: "Arroz integral", packages: 1, size: 1000, unit: "g", price: 2.5, checked: false },
      { id: "s2", name: "Leche de avena", packages: 1, size: 1000, unit: "ml", price: 1.5, checked: true },
    ],
    confirmed: true,
    drafts: [],
    approvedDocuments: {},
  };
  render(React.createElement(ShoppingPanel, {
    data,
    stale: false,
    dirty: false,
    total: 4,
    onCheck: () => {},
    onGoToMenu: () => {},
    onUncheckAll: () => { uncheckedAll += 1; },
  }));
  const bar = screen.getByLabelText("Resumen rápido de compra");
  assert.ok(within(bar).getByText("Total 4,00 €"));

  const actionsButton = within(bar).getByRole("button", { name: "Acciones de la lista" });
  fireEvent.pointerDown(actionsButton, { button: 0, ctrlKey: false });
  fireEvent.click(actionsButton);
  const copyItem = await screen.findByRole("menuitem", { name: "Copiar pendientes" });
  fireEvent.click(copyItem);
  await waitFor(() => assert.match(copiedText, /Arroz integral/));

  fireEvent.pointerDown(actionsButton, { button: 0, ctrlKey: false });
  fireEvent.click(actionsButton);
  const resetItem = await screen.findByRole("menuitem", { name: "Desmarcar todos" });
  fireEvent.click(resetItem);
  fireEvent.click(within(bar).getByRole("button", { name: "Sí, desmarcar" }));
  assert.equal(uncheckedAll, 1);
});

test("MenuReview labels non-sodium missing nutrients, disables recalculation without prerequisites, blocks locking deleted recipes, and links combobox aria-describedby", () => {
  const data = {
    profiles: [
      { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60, nutritionGoals: { fiberMinG: 25 } },
      { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 },
    ],
    products: [],
    recipes: [
      {
        id: "r1",
        name: "Ensalada completa",
        meal: "Comida",
        approved: true,
        calories: 350,
        protein: 20,
        carbs: 30,
        fat: 12,
        sodiumMg: 120,
        fiberG: 8,
        ingredients: [],
        rating: 3,
        notes: "",
      },
      {
        id: "r2",
        name: "Pasta sin fibra",
        meal: "Comida",
        approved: true,
        calories: 400,
        protein: 15,
        carbs: 60,
        fat: 8,
        sodiumMg: 140,
        ingredients: [],
        rating: 3,
        notes: "",
      },
    ],
    plan: [
      { day: 0, meal: "Comida", recipeId: "r1", portions: [1, 1] },
      { day: 0, meal: "Cena", recipeId: "missing-id", portions: [1, 1] },
    ],
    planLocks: [],
    shopping: [],
    confirmed: false,
    drafts: [],
    approvedDocuments: {},
  };

  render(React.createElement(MenuReview, {
    data,
    busy: false,
    stale: true,
    dirty: false,
    canGenerate: false,
    updateLock: () => {},
    onGenerate: () => {},
  }));

  const recalcButton = screen.getByRole("button", { name: "Recalcular menú" });
  assert.equal(recalcButton.disabled, true);

  const lunchCombo = screen.getByRole("combobox", { name: "Receta para día 1, Comida" });
  const describedById = lunchCombo.getAttribute("aria-describedby");
  assert.ok(describedById);
  assert.equal(document.getElementById(describedById)?.textContent, "Ensalada completa");

  fireEvent.click(lunchCombo);
  assert.ok(screen.getByText("Datos incompletos (excluidas)"));
  assert.ok(screen.getByText("Falta: fibra"));

  const dinnerCheckboxes = screen.getAllByRole("checkbox");
  assert.equal(dinnerCheckboxes[1].disabled, true);
});

test("MenuPlanningPanel surfaces out-of-range error count on collapsed disclosure summary and renders troubleshooting guide", () => {
  const data = {
    profiles: [
      { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60 },
      { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 },
    ],
    products: [],
    recipes: [{ id: "r1", name: "Sopa", meal: "Cena", approved: true, calories: 200, protein: 10, carbs: 20, fat: 5, sodiumMg: 100, ingredients: [], rating: 3, notes: "" }],
    plan: [],
    shopping: [],
    confirmed: false,
    drafts: [],
    approvedDocuments: {},
    planNotice: "Menú aproximado",
  };
  render(React.createElement(MenuPlanningPanel, {
    data,
    ready: true,
    busy: false,
    stale: false,
    dirty: false,
    onGenerate: () => {},
    onUpdateOptions: () => {},
    onUpdateLock: () => {},
    onConfirm: () => {},
  }));
  assert.ok(screen.getByText("¿Por qué puede tardar o usar un menú aproximado?"));
  assert.equal(screen.queryByText(/\(MILP\)/), null);
  const repInput = screen.getByLabelText(/Máximo de apariciones/i);
  fireEvent.change(repInput, { target: { value: "99" } });
  assert.ok(screen.getByText("1 valor fuera de rango"));
  assert.equal(screen.getByRole("button", { name: /Generar menú/ }).disabled, true);
  fireEvent.click(screen.getByRole("button", { name: "Abrir ajustes" }));
  assert.equal(document.getElementById("advanced-plan-settings")?.open, true);
});

test("Profiles defers macro and biometric commits, notifies on suggested edits, uses vosotros/gender copy, and holds invalid vitamin D draft", () => {
  const updates = [];
  const profile = {
    name: "A",
    age: 35,
    height: 175,
    weight: 80,
    sex: "male",
    activity: 1.2,
    calories: 2000,
    protein: 100,
    carbs: 200,
    fat: 65,
    restrictions: "nueces",
    objectiveSource: "suggested",
    recommendationBasis: "basis-1",
  };
  render(React.createElement(Profiles, {
    profiles: [profile],
    update: (i, patch) => updates.push([i, patch]),
  }));

  assert.ok(screen.getByRole("option", { name: "Femenino" }));
  assert.ok(screen.getByRole("option", { name: "Masculino" }));
  fireEvent.click(screen.getByRole("button", { name: "Borrar restricciones" }));
  assert.ok(screen.getByText("¿Seguros?"));

  const kcal = screen.getByLabelText("Energía (kcal/día)");
  fireEvent.change(kcal, { target: { value: "180" } });
  assert.equal(updates.length, 0);
  fireEvent.change(kcal, { target: { value: "1800" } });
  fireEvent.keyDown(kcal, { key: "Enter" });
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0], [0, { calories: 1800, objectiveSource: "personal", recommendationBasis: undefined }]);
  assert.ok(screen.getByText(/Origen actualizado a «Introducidos por vosotros»/));

  const vitD = screen.getByLabelText("Referencia de vitamina D (µg/día; opcional)");
  fireEvent.change(vitD, { target: { value: "-5" } });
  assert.equal(vitD.value, "-5");
  assert.ok(screen.getByText("La referencia de vitamina D no puede ser negativa."));
  fireEvent.blur(vitD);
  assert.equal(vitD.value, "");
  const fiberGoal = screen.getByLabelText("Mínimo fibra (g/día)");
  fireEvent.change(fiberGoal, { target: { value: "-3" } });
  assert.equal(fiberGoal.value, "-3");
  assert.ok(screen.getByText("El límite no puede ser negativo."));
  fireEvent.blur(fiberGoal);
  assert.equal(fiberGoal.value, "");
});

test("sodiumEstimated boolean stays independent of free-text source edits and invalid sodium drafts stay visible until blur", () => {
  assert.equal(isEstimatedSodium({ sodiumEstimated: true, nutritionExtrasSource: "Tabla BEDCA" }), true);
  assert.equal(isEstimatedSodium({ sodiumEstimated: false, nutritionExtrasSource: "Estimado anteriormente" }), false);

  const extrasUpdates = [];
  render(React.createElement(NutritionExtras, {
    recipe: {
      id: "r1",
      name: "Crema",
      meal: "Cena",
      calories: 200,
      protein: 8,
      carbs: 20,
      fat: 8,
      sodiumMg: 120,
      nutritionExtrasSource: "Estimado automáticamente al importar PDF",
      ingredients: [],
      rating: 3,
      notes: "",
      approved: true,
    },
    update: (patch) => extrasUpdates.push(patch),
  }));
  fireEvent.change(screen.getByLabelText("Fuente de los nutrientes"), { target: { value: "Tabla fibra BEDCA" } });
  assert.deepEqual(extrasUpdates[0], {
    nutritionExtrasSource: "Tabla fibra BEDCA",
    sodiumEstimated: true,
  });
  const fiberExtra = screen.getByLabelText("Fibra (g)");
  fireEvent.change(fiberExtra, { target: { value: "-1" } });
  assert.ok(screen.getByText("El valor debe ser 0 o mayor."));
  fireEvent.blur(fiberExtra);
  assert.equal(fiberExtra.value, "");
  cleanup();

  let formRecipe = {
    id: "r2",
    name: "Sopa",
    meal: "Cena",
    calories: 200,
    protein: 8,
    carbs: 20,
    fat: 8,
    sodiumMg: 100,
    sodiumEstimated: true,
    ingredients: [],
    rating: 3,
    notes: "",
    approved: true,
  };
  render(React.createElement(RecipeEntryForm, {
    recipe: formRecipe,
    setRecipe: (next) => { formRecipe = next; },
    products: [],
    selectedDraft: null,
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
  }));
  const sodiumInput = screen.getByLabelText("Sodio por ración (mg)");
  fireEvent.change(sodiumInput, { target: { value: "-15" } });
  assert.equal(sodiumInput.value, "-15");
  assert.equal(formRecipe.sodiumMg, 100);
  fireEvent.blur(sodiumInput);
  assert.equal(sodiumInput.value, "100");
  const vitDRecipeInput = screen.getByLabelText("Vitamina D por ración (µg; opcional)");
  fireEvent.change(vitDRecipeInput, { target: { value: "-2" } });
  assert.equal(vitDRecipeInput.value, "-2");
  fireEvent.blur(vitDRecipeInput);
  assert.equal(vitDRecipeInput.value, "");
  cleanup();

  render(React.createElement(SavedRecipesList, {
    recipes: [formRecipe],
    update: () => {},
  }));
  const listSodium = screen.getByLabelText("Sodio por ración (mg) para Sopa");
  fireEvent.change(listSodium, { target: { value: "-3" } });
  assert.equal(listSodium.value, "-3");
  fireEvent.blur(listSodium);
  assert.equal(listSodium.value, "100");
  assert.ok(screen.getByRole("option", { name: "Sodio estimado (1)" }));
  assert.ok(screen.getByRole("option", { name: "Todos los estados (1)" }));
  assert.equal(screen.queryByRole("button", { name: "1 con sodio estimado" }), null);
});

test("IngredientProductResolver skips warned single matches, keeps onRestoreMatching when empty, and RecipesPanel collapses resolver", () => {
  const restoredAll = [];
  const recipesOnlyExcluded = [
    { id: "r1", name: "Bowl", ingredients: [{ name: "Sal", unit: "g", amount: 2, ignoredForMercadona: true }] },
    { id: "r2", name: "Sopa", ingredients: [{ name: "Sal", unit: "g", amount: 3, ignoredForMercadona: true }] },
  ];
  render(React.createElement(IngredientProductResolver, {
    recipes: recipesOnlyExcluded,
    onChoose: () => {},
    onRetry: () => {},
    onRestoreMatching: (name, unit) => restoredAll.push([name, unit]),
  }));
  fireEvent.click(screen.getAllByRole("button", { name: "Reactivar en todas (2)" })[0]);
  assert.deepEqual(restoredAll, [["Sal", "g"]]);
  cleanup();

  const recipesWithWarning = [
    {
      id: "r1",
      name: "Bol",
      ingredients: [
        {
          name: "Harina",
          unit: "g",
          amount: 100,
          productOptions: [
            { id: "p1", name: "Harina", unit: "g", size: 1000, price: 1, source: "Mercadona", warning: "Revisar formato", productUrl: null },
          ],
        },
      ],
    },
  ];
  render(React.createElement(IngredientProductResolver, {
    recipes: recipesWithWarning,
    onChoose: () => {},
    onRetry: () => {},
  }));
  assert.equal(screen.queryByRole("button", { name: /Auto-asociar/ }), null);
  cleanup();

  render(React.createElement(RecipesPanel, {
    data: {
      profiles: [],
      products: [],
      recipes: recipesWithWarning,
      plan: [],
      shopping: [],
      confirmed: false,
      drafts: [],
      approvedDocuments: {},
    },
    recipe: { id: "", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [], rating: 3, notes: "", approved: false },
    setRecipe: () => {},
    selectedDraft: null,
    selectedPage: undefined,
    suggestions: null,
    preview: null,
    setPreview: () => {},
    openingDocument: null,
    openDocument: () => {},
    setMessage: () => {},
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    updateRecipe: () => {},
    chooseIngredientProduct: () => {},
    retryIngredientSearch: () => {},
    resetRecipes: () => {},
  }));
  assert.equal(screen.queryByText(/Revisad que el producto, el formato/), null);
  assert.equal(screen.queryByRole("button", { name: "Importar PDFs en Archivos y progreso" }), null);
  fireEvent.click(screen.getByRole("button", { name: "Resolver pendientes" }));
  assert.ok(screen.getByText(/Revisad que el producto, el formato/));
  cleanup();

  render(React.createElement(ProductsPanel, {
    products: [{ id: "p1", name: "Avena", unit: "g", size: 500, price: 1, stock: 0, source: "Manual" }],
    product: { id: "", name: "", unit: "g", size: 0, price: 0, stock: 0, source: "Manual" },
    setProduct: () => {},
    query: "",
    setQuery: () => {},
    busy: false,
    onLookup: () => {},
    onAdd: () => {},
    onUpdate: () => {},
  }));
  const disclosure = screen.getByText("Añadir producto o consultar en Mercadona").closest("details");
  assert.ok(disclosure);
  disclosure.open = true;
  fireEvent(disclosure, new dom.window.Event("toggle"));
  assert.equal(disclosure.open, true);
});

test("Dashboard returns to Biblioteca and reverts untouched pending draft when closing review", async () => {
  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 75, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let revision = 1;
  let stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [],
    recipes: [],
    plan: [],
    shopping: [],
    confirmed: false,
    drafts: [{ id: "d1", documentId: "doc-1", filename: "Cocina.pdf", page: 1, status: "pending", method: "text", text: "SOPA\nINGREDIENTES\n100 g agua" }],
    approvedDocuments: {},
  };
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      stored = JSON.parse(init.body).state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Unexpected fetch: ${url}`);
  };

  render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
  const libraryTab = screen.getByRole("tab", { name: "Archivos y progreso" });
  fireEvent.pointerDown(libraryTab);
  fireEvent.click(libraryTab);
  fireEvent.click(screen.getByRole("button", { name: /^Revisar .*Cocina\.pdf/ }));
  const backButton = await screen.findByRole("button", { name: /Volver a Archivos y progreso/ });
  fireEvent.click(backButton);
  await screen.findByText(/Páginas importadas/);
  await waitFor(() => assert.equal(stored.drafts[0].status, "pending"), { timeout: 3000 });
});

test("Run 9 regressions: RecipeSuggestions keeps sodiumEstimated, RecipeEntryForm resets touched, and ProductsPanel rejects zero price and keeps focused filtered row", async () => {
  const { default: RecipeSuggestions } = await import("../components/RecipeSuggestions.tsx");
  let draftRecipe = {
    id: "r-sug",
    name: "",
    meal: "Comida",
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    sodiumMg: 0,
    sodiumEstimated: false,
    ingredients: [],
    rating: 3,
    notes: "",
    approved: false,
  };
  render(React.createElement(RecipeSuggestions, {
    suggestions: {
      pageType: "recipe",
      title: "Sopa",
      meal: "Comida",
      mealSource: "default",
      mealConfidence: "default",
      servings: 1,
      nutrition: { sodiumMg: 210 },
      ingredients: [],
      structuredIngredients: [],
      unparsedIngredients: [],
      seasoningNotes: [],
      preparation: "",
      per100: false,
      ambiguous: [],
      reviewReasons: [],
    },
    setRecipe: (updater) => {
      draftRecipe = typeof updater === "function" ? updater(draftRecipe) : updater;
    },
  }));
  fireEvent.click(screen.getByRole("button", { name: "Usar valor" }));
  assert.equal(draftRecipe.sodiumMg, 210);
  assert.equal(draftRecipe.sodiumEstimated, true);
  cleanup();

  let formState = {
    id: "",
    name: "Tortilla",
    meal: "Cena",
    calories: 250,
    protein: 15,
    carbs: 5,
    fat: 18,
    ingredients: [{ name: "Huevo", amount: 2, unit: "unidades" }],
    rating: 3,
    notes: "",
    approved: false,
  };
  const view = render(React.createElement(RecipeEntryForm, {
    recipe: formState,
    setRecipe: (next) => { formState = next; },
    products: [],
    selectedDraft: null,
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
  }));
  fireEvent.blur(screen.getByLabelText("Nombre"));
  fireEvent.click(screen.getByRole("button", { name: "Guardar receta" }));
  view.rerender(React.createElement(RecipeEntryForm, {
    recipe: { ...formState, name: "", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [] },
    setRecipe: () => {},
    products: [],
    selectedDraft: null,
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    resetToken: 1,
  }));
  assert.equal(screen.getByLabelText("Nombre").getAttribute("aria-invalid"), null);
  cleanup();

  let prodState = [{ id: "p1", name: "Arroz basmati", unit: "g", size: 1000, price: 2.1, stock: 0, source: "Manual" }];
  function StatefulProducts() {
    const [items, setItems] = React.useState(prodState);
    return React.createElement(ProductsPanel, {
      products: items,
      product: { id: "", name: "", unit: "g", size: 0, price: 0, stock: 0, source: "Manual" },
      setProduct: () => {},
      query: "",
      setQuery: () => {},
      busy: false,
      lookupError: "No se encontró el producto.",
      onLookup: () => {},
      onAdd: () => {},
      onUpdate: (pid, patch) => {
        prodState = items.map((entry) => (entry.id === pid ? { ...entry, ...patch } : entry));
        setItems(prodState);
      },
    });
  }
  render(React.createElement(StatefulProducts));
  assert.ok(screen.getByText("No se encontró el producto."));
  const priceInput = screen.getByLabelText("Precio por envase de Arroz basmati (€)");
  fireEvent.change(priceInput, { target: { value: "0" } });
  fireEvent.blur(priceInput);
  assert.equal(prodState[0].price, 2.1);
  assert.ok(screen.getByText(/Valor restaurado/));

  fireEvent.change(screen.getByLabelText("Buscar producto"), { target: { value: "arroz" } });
  const nameInput = screen.getByLabelText("Nombre de Arroz basmati");
  fireEvent.focus(nameInput);
  fireEvent.change(nameInput, { target: { value: "Quinoa blanca" } });
  assert.ok(screen.getByDisplayValue("Quinoa blanca"));
});

test("Run 10 regressions: aisle sauces, MenuPlanningPanel ready gate, RecipeSuggestions undo, Profiles professional undo, and ProductsPanel negative stock", async () => {
  assert.equal(classifyShoppingAisle("Salsa de tomate"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Tomate triturado"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Pechuga de pollo con salsa de tomate"), "Carnes y pescados");

  render(React.createElement(MenuPlanningPanel, {
    data: {
      profiles: [
        { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60 },
        { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 },
      ],
      products: [],
      recipes: [{ id: "r1", name: "Sin sodio", meal: "Comida", approved: true, calories: 300, protein: 15, carbs: 30, fat: 10, ingredients: [], rating: 3, notes: "" }],
      plan: [{ day: 0, meal: "Comida", recipeId: "r1", portions: [1, 1] }],
      shopping: [],
      confirmed: false,
      drafts: [],
      approvedDocuments: {},
    },
    ready: true,
    busy: false,
    stale: true,
    dirty: false,
    onGenerate: () => {},
    onUpdateOptions: () => {},
    onUpdateLock: () => {},
    onConfirm: () => {},
  }));
  for (const button of screen.getAllByRole("button", { name: /Recalcular menú/ })) {
    assert.equal(button.disabled, true);
  }
  assert.ok(screen.getByText(/Ninguna receta está lista aún/));
  assert.ok(screen.getByText("Recalculad el menú para confirmar."));
  cleanup();

  const { default: RecipeSuggestions } = await import("../components/RecipeSuggestions.tsx");
  let recipeState = {
    id: "r1",
    name: "Original",
    meal: "Comida",
    calories: 100,
    protein: 5,
    carbs: 10,
    fat: 4,
    sodiumMg: 50,
    sodiumEstimated: false,
    ingredients: [],
    rating: 3,
    notes: "",
    approved: false,
  };
  render(React.createElement(RecipeSuggestions, {
    suggestions: {
      pageType: "recipe",
      title: "Detectado",
      meal: "Comida",
      mealSource: "default",
      mealConfidence: "default",
      servings: 1,
      nutrition: { calories: 320, sodiumMg: 180 },
      ingredients: [],
      structuredIngredients: [],
      unparsedIngredients: [],
      seasoningNotes: [],
      preparation: "",
      per100: false,
      ambiguous: [],
      reviewReasons: [],
    },
    setRecipe: (updater) => {
      recipeState = typeof updater === "function" ? updater(recipeState) : updater;
    },
  }));
  assert.ok(screen.getByText(/Sodio \(estimado\)/));
  fireEvent.click(screen.getByRole("button", { name: "Usar todos los valores" }));
  assert.equal(recipeState.name, "Detectado");
  assert.equal(recipeState.sodiumEstimated, true);
  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
  assert.equal(recipeState.name, "Original");
  assert.equal(recipeState.sodiumEstimated, false);
  cleanup();

  const profileUpdates = [];
  render(React.createElement(Profiles, {
    profiles: [{
      name: "A", age: 35, height: 175, weight: 80, sex: "male", activity: 1.2,
      calories: 2000, protein: 100, carbs: 200, fat: 65, restrictions: "",
      objectiveSource: "professional",
    }],
    update: (i, patch) => profileUpdates.push([i, patch]),
  }));
  const kcal = screen.getByLabelText("Energía (kcal/día)");
  fireEvent.change(kcal, { target: { value: "1900" } });
  fireEvent.blur(kcal);
  assert.deepEqual(profileUpdates[0], [0, { calories: 1900, objectiveSource: "personal", recommendationBasis: undefined }]);
  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
  assert.equal(profileUpdates[1][1].objectiveSource, "professional");
  assert.equal(profileUpdates[1][1].calories, 2000);
  cleanup();

  let newProduct = { id: "", name: "Avena", unit: "g", size: 500, price: 1.2, stock: 0, source: "Manual" };
  render(React.createElement(ProductsPanel, {
    products: [],
    product: newProduct,
    setProduct: (next) => { newProduct = next; },
    query: "",
    setQuery: () => {},
    busy: false,
    onLookup: () => {},
    onAdd: () => {},
    onUpdate: () => {},
  }));
  fireEvent.change(screen.getByLabelText("Existencias en casa"), { target: { value: "-5" } });
  assert.equal(newProduct.stock, 0);
  cleanup();

  render(React.createElement(MenuPlanningPanel, {
    data: {
      profiles: [
        { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60 },
        { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 },
      ],
      products: [],
      recipes: [{ id: "r1", name: "Sopa", meal: "Cena", approved: true, calories: 200, protein: 10, carbs: 20, fat: 5, sodiumMg: 100, ingredients: [], rating: 3, notes: "" }],
      plan: [],
      shopping: [],
      confirmed: false,
      drafts: [],
      approvedDocuments: {},
      optimizationOptions: { categoryMinimums: { pescado: 2, legumbres: 0 } },
    },
    ready: true,
    busy: false,
    stale: false,
    dirty: false,
    onGenerate: () => {},
    onUpdateOptions: () => {},
    onUpdateLock: () => {},
    onConfirm: () => {},
  }));
  assert.ok(screen.getByText("1 límite activo"));
  cleanup();

  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 75, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let revision = 1;
  let stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [],
    recipes: [{
      id: "r1",
      name: "Bol",
      meal: "Comida",
      approved: true,
      calories: 300,
      protein: 15,
      carbs: 30,
      fat: 10,
      sodiumMg: 100,
      rating: 3,
      notes: "",
      ingredients: [{ name: "Curry", unit: "g", amount: 5, productOptions: [] }],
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
    throw Error(`Unexpected fetch: ${url}`);
  };
  render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
  fireEvent.click(screen.getByRole("button", { name: "Resolver pendientes" }));
  fireEvent.click(screen.getByRole("button", { name: "Dejar sin asociar" }));
  await waitFor(() => assert.equal(stored.recipes[0].ingredients[0].ignoredForMercadona, true), { timeout: 3000 });
  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
  await waitFor(() => assert.equal(stored.recipes[0].ingredients[0].ignoredForMercadona, undefined), { timeout: 3000 });
});

test("debounced numeric inputs in Profiles, ProductsPanel, and SavedRecipesList flush pending valid values on unmount", () => {
  const profileUpdates = [];
  const profileView = render(React.createElement(Profiles, {
    profiles: [{
      name: "A",
      age: 30,
      height: 170,
      weight: 70,
      sex: "female",
      activity: 1.2,
      calories: 1800,
      protein: 90,
      carbs: 180,
      fat: 60,
      restrictions: "",
    }],
    update: (index, patch) => profileUpdates.push([index, patch]),
  }));
  fireEvent.change(screen.getByLabelText("Edad (años)"), { target: { value: "36" } });
  fireEvent.change(screen.getByLabelText("Energía (kcal/día)"), { target: { value: "1950" } });
  assert.equal(profileUpdates.length, 0);
  profileView.unmount();
  assert.ok(profileUpdates.some(([, patch]) => patch.age === 36));
  assert.ok(profileUpdates.some(([, patch]) => patch.calories === 1950));

  const productUpdates = [];
  const productView = render(React.createElement(ProductsPanel, {
    products: [{ id: "p1", name: "Arroz", unit: "g", size: 1000, price: 2.1, stock: 0, source: "Manual" }],
    product: { id: "", name: "", unit: "g", size: 0, price: 0, stock: 0, source: "Manual" },
    setProduct: () => {},
    query: "",
    setQuery: () => {},
    busy: false,
    onLookup: () => {},
    onAdd: () => {},
    onUpdate: (id, patch) => productUpdates.push([id, patch]),
  }));
  fireEvent.change(screen.getByLabelText("Existencias de Arroz (g)"), { target: { value: "500" } });
  assert.equal(productUpdates.length, 0);
  productView.unmount();
  assert.deepEqual(productUpdates, [["p1", { stock: 500 }]]);

  const recipeUpdates = [];
  const recipeView = render(React.createElement(SavedRecipesList, {
    recipes: [{
      id: "r1",
      name: "Crema",
      meal: "Cena",
      calories: 200,
      protein: 8,
      carbs: 20,
      fat: 8,
      sodiumMg: 120,
      ingredients: [],
      rating: 3,
      notes: "",
      approved: true,
    }],
    update: (id, patch) => recipeUpdates.push([id, patch]),
  }));
  fireEvent.change(screen.getByLabelText("Sodio por ración (mg) para Crema"), { target: { value: "180" } });
  assert.equal(recipeUpdates.length, 0);
  recipeView.unmount();
  assert.deepEqual(recipeUpdates, [["r1", { sodiumMg: 180, sodiumEstimated: false, nutritionExtrasSource: "Confirmado manualmente" }]]);
});

test("IngredientProductResolver sorts by recipe count, paginates 10 rows at a time, and filters pending ingredients", () => {
  const uniqueIngredients = Array.from({ length: 11 }, (_, i) => ({
    name: `Especia ${String(i + 1).padStart(2, "0")}`,
    unit: "g",
    amount: 5,
    productOptions: [],
  }));
  const sharedIngredient = { name: "Zanahoria común", unit: "g", amount: 100, productOptions: [] };
  const recipes = [
    { id: "r1", name: "Uno", meal: "Comida", approved: true, calories: 300, protein: 10, carbs: 30, fat: 10, sodiumMg: 100, rating: 3, notes: "", ingredients: [sharedIngredient, ...uniqueIngredients] },
    { id: "r2", name: "Dos", meal: "Comida", approved: true, calories: 300, protein: 10, carbs: 30, fat: 10, sodiumMg: 100, rating: 3, notes: "", ingredients: [sharedIngredient] },
    { id: "r3", name: "Tres", meal: "Cena", approved: true, calories: 300, protein: 10, carbs: 30, fat: 10, sodiumMg: 100, rating: 3, notes: "", ingredients: [sharedIngredient] },
  ];
  const view = render(React.createElement(IngredientProductResolver, {
    recipes,
    onChoose: () => {},
    onRetry: () => {},
  }));
  const initialRows = view.container.querySelectorAll(".list > .list-row");
  assert.equal(initialRows.length, 10);
  assert.match(initialRows[0].textContent || "", /Zanahoria común/);

  fireEvent.click(screen.getByRole("button", { name: "Mostrar más (2 restantes)" }));
  assert.equal(view.container.querySelectorAll(".list > .list-row").length, 12);

  const filterInput = screen.getByLabelText("Filtrar ingredientes pendientes");
  fireEvent.change(filterInput, { target: { value: "zanahoria" } });
  assert.equal(view.container.querySelectorAll(".list > .list-row").length, 1);

  fireEvent.change(filterInput, { target: { value: "inexistente" } });
  assert.ok(screen.getByText("Ningún ingrediente pendiente coincide con el filtro."));
});

test("compound shopping aisle rules, RecipesPanel collapsed dirty badge, and Dashboard confirmRecipeSodium undo work together", async () => {
  assert.equal(classifyShoppingAisle("Pasta al huevo"), "Legumbres, pasta y arroces");
  assert.equal(classifyShoppingAisle("Arroz con leche"), "Legumbres, pasta y arroces");
  assert.equal(classifyShoppingAisle("Tortilla de patatas"), "Panadería y cereales");

  const panelView = render(React.createElement(RecipesPanel, {
    data: {
      profiles: [],
      products: [],
      recipes: [{ id: "r1", name: "Guiso", meal: "Comida", approved: true, calories: 400, protein: 20, carbs: 40, fat: 12, sodiumMg: 200, ingredients: [], rating: 3, notes: "" }],
      plan: [],
      shopping: [],
      confirmed: false,
      drafts: [],
      approvedDocuments: {},
    },
    recipe: { id: "r1", name: "Guiso", meal: "Comida", approved: true, calories: 400, protein: 20, carbs: 40, fat: 12, sodiumMg: 200, ingredients: [], rating: 3, notes: "" },
    setRecipe: () => {},
    selectedDraft: null,
    selectedPage: undefined,
    suggestions: null,
    preview: null,
    setPreview: () => {},
    openingDocument: null,
    openDocument: () => {},
    setMessage: () => {},
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    updateRecipe: () => {},
    chooseIngredientProduct: () => {},
    retryIngredientSearch: () => {},
    resetRecipes: () => {},
    editingRecipeId: "r1",
    recipeEditorDirty: true,
  }));
  const disclosure = panelView.container.querySelector("details.disclosure-card");
  assert.ok(disclosure);
  disclosure.open = false;
  fireEvent(disclosure, new Event("toggle"));
  assert.ok(screen.getByText("Editando receta"));
  assert.ok(screen.getByText("Cambios sin guardar"));
  cleanup();

  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 75, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let revision = 1;
  let stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [],
    recipes: [{
      id: "r1",
      name: "Crema de calabaza",
      meal: "Cena",
      approved: true,
      calories: 220,
      protein: 8,
      carbs: 28,
      fat: 7,
      sodiumMg: 140,
      sodiumEstimated: true,
      nutritionExtrasSource: "Estimado al importar PDF",
      rating: 3,
      notes: "",
      ingredients: [],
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
    throw Error(`Unexpected fetch: ${url}`);
  };
  render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
  await screen.findByText(/Vuestra mesa,/);
  fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar sodio de Crema de calabaza" }));
  await waitFor(() => assert.equal(stored.recipes[0].sodiumEstimated, false), { timeout: 3000 });
  fireEvent.click(screen.getByRole("button", { name: "Deshacer" }));
  await waitFor(() => assert.equal(stored.recipes[0].sodiumEstimated, true), { timeout: 3000 });
});
