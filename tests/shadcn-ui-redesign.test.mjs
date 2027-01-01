import test, { afterEach, mock } from "node:test";
import assert from "node:assert/strict";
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

const { render, screen, fireEvent, cleanup, within } = await import("@testing-library/react");
const { classifyShoppingAisle, groupShoppingByAisle } = await import("../lib/shopping-aisles.mjs");
const { default: RecipeCombobox } = await import("../components/RecipeCombobox.tsx");
const { default: MenuReview } = await import("../components/MenuReview.tsx");
const { default: ShoppingPanel } = await import("../components/ShoppingPanel.tsx");
const { default: IngredientProductResolver } = await import("../components/IngredientProductResolver.tsx");
const { default: WellnessHome } = await import("../components/WellnessHome.tsx");
const { default: OptimizationSettings } = await import("../components/OptimizationSettings.tsx");
const { default: RecipeSuggestions } = await import("../components/RecipeSuggestions.tsx");
const { default: DashboardLayout } = await import("../components/DashboardLayout.tsx");
const { RecipeImportCard } = await import("../components/RecipeReviewPanels.tsx");
const { default: Library } = await import("../components/Library.tsx");
const { default: Profiles } = await import("../components/Profiles.tsx");
const { default: SavedRecipesList } = await import("../components/SavedRecipesList.tsx");
const { default: RecipeEntryForm } = await import("../components/RecipeEntryForm.tsx");
const { default: ProductsPanel } = await import("../components/ProductsPanel.tsx");
const { DraftReviewList } = await import("../components/RecipeReviewPanels.tsx");
const { restoreDeletedRecipe, restoreMatchingIngredient, restoreSingleIngredient, inferNoticeTone } = await import("../lib/dashboard-state.mjs");
const { normalizeForSearch, parseNonNegativeOptionalNumber } = await import("../lib/format.mjs");

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

test("groupShoppingByAisle classifies Mercadona products in aisle order", () => {
  assert.equal(classifyShoppingAisle("Tomate cherry"), "Frutas y verduras");
  assert.equal(classifyShoppingAisle("Salmón fresco"), "Carnes y pescados");
  assert.equal(classifyShoppingAisle("Yogur natural"), "Lácteos y huevos");
  assert.equal(classifyShoppingAisle("Arroz basmati"), "Legumbres, pasta y arroces");
  assert.equal(classifyShoppingAisle("Aceite de oliva virgen extra"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Pechuga de pollo con salsa de tomate"), "Carnes y pescados");
  assert.equal(classifyShoppingAisle("Caldo de pollo"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Yogur de fresa"), "Lácteos y huevos");
  assert.equal(classifyShoppingAisle("Aceite de aguacate"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Ajo en polvo"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Té de limón"), "Bebidas e infusiones");
  assert.equal(classifyShoppingAisle("Bebida de soja"), "Bebidas e infusiones");
  assert.equal(classifyShoppingAisle("Ajo granulado"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Canónigos"), "Frutas y verduras");
  assert.equal(classifyShoppingAisle("Batata"), "Frutas y verduras");
  assert.equal(classifyShoppingAisle("Naranjas"), "Frutas y verduras");
  assert.equal(classifyShoppingAisle("Aceitunas verdes"), "Aceites, especias y despensa");
  assert.equal(classifyShoppingAisle("Artículo misterioso XYZ"), "Otros");

  const groups = groupShoppingByAisle([
    { id: "1", name: "Arroz integral" },
    { id: "2", name: "Pechuga de pollo" },
    { id: "3", name: "Espinacas frescas" },
  ]);
  assert.deepEqual(
    groups.map((group) => group.aisle),
    ["Frutas y verduras", "Carnes y pescados", "Legumbres, pasta y arroces"],
  );
});

test("RecipeCombobox filters recipes via Command input and selects a replacement", () => {
  const recipes = [
    { id: "r1", name: "Tortilla de espinacas", meal: "Cena", calories: 320, approved: true, sodiumMg: 200 },
    { id: "r2", name: "Crema de calabacín", meal: "Cena", calories: 210, approved: true, sodiumMg: 180 },
  ];
  const excluded = [
    { id: "r3", name: "Sopa sin sodio", meal: "Cena", calories: 150, approved: true },
  ];
  let selected = "";
  render(React.createElement(RecipeCombobox, {
    value: "r1",
    recipes,
    excludedRecipes: excluded,
    ariaLabel: "Receta para día 1, Cena",
    onSelect: (id) => { selected = id; },
  }));
  fireEvent.click(screen.getByRole("combobox", { name: "Receta para día 1, Cena" }));
  const search = screen.getByPlaceholderText("Buscar receta…");
  fireEvent.change(search, { target: { value: "calabacín" } });
  fireEvent.click(screen.getByText("Crema de calabacín"));
  assert.equal(selected, "r2");
});

test("ShoppingPanel groups by aisle, warns on unlinked ingredients, undoes hideChecked, and unchecks all", () => {
  const checks = [];
  let wentToRecipes = 0;
  let uncheckedAll = 0;
  const data = {
    profiles: [{ name: "A" }, { name: "B" }],
    products: [],
    recipes: [
      { id: "r1", name: "Bowl", meal: "Comida", approved: true, ingredients: [{ name: "Aguacate", amount: 1, unit: "ud" }, { name: "Tomate", productId: "s1", amount: 100, unit: "g" }] },
      { id: "r2", name: "Ensalada", meal: "Cena", approved: true, ingredients: [{ name: "Tomate", productId: "s1", amount: 150, unit: "g" }] },
      { id: "r3", name: "Tostada", meal: "Desayuno", approved: true, ingredients: [{ name: "Tomate", productId: "s1", amount: 80, unit: "g" }] },
    ],
    plan: [
      { day: 0, meal: "Comida", recipeId: "r1", portions: [1, 1] },
      { day: 0, meal: "Cena", recipeId: "r2", portions: [1, 1] },
      { day: 0, meal: "Desayuno", recipeId: "r3", portions: [1, 1] },
    ],
    shopping: [
      { id: "s1", name: "Tomate pera", packages: 1, size: 1000, unit: "g", price: 2.1, checked: false },
      { id: "s2", name: "Pollo pechuga", packages: 1, size: 500, unit: "g", price: 4.5, checked: true },
    ],
    confirmed: true,
    drafts: [],
    approvedDocuments: {},
  };
  function StatefulShopping() {
    const [state, setState] = React.useState(data);
    return React.createElement(ShoppingPanel, {
      data: state,
      stale: false,
      dirty: false,
      total: 6.6,
      onCheck: (id, checked) => {
        checks.push([id, checked]);
        setState((prev) => ({
          ...prev,
          shopping: prev.shopping.map((item) => (item.id === id ? { ...item, checked } : item)),
        }));
      },
      onGoToMenu: () => {},
      onGoToRecipes: () => { wentToRecipes += 1; },
      onUncheckAll: () => { uncheckedAll += 1; },
    });
  }
  render(React.createElement(StatefulShopping));
  assert.ok(screen.getByText("Frutas y verduras"));
  assert.ok(screen.getByText("Carnes y pescados"));
  assert.ok(screen.getByText(/\+1 más/));
  fireEvent.click(screen.getByRole("button", { name: "Revisar en Recetas" }));
  assert.equal(wentToRecipes, 1);

  fireEvent.click(screen.getByRole("button", { name: "Ocultar comprados" }));
  const tomatoRow = screen.getByText("Tomate pera").closest("label");
  fireEvent.click(within(tomatoRow).getByRole("checkbox"));
  assert.deepEqual(checks[0], ["s1", true]);
  fireEvent.click(screen.getAllByRole("button", { name: "Deshacer" })[0]);
  assert.deepEqual(checks[1], ["s1", false]);

  fireEvent.click(screen.getByRole("button", { name: "Desmarcar todos" }));
  fireEvent.click(screen.getByRole("button", { name: "Sí, desmarcar" }));
  assert.equal(uncheckedAll, 1);
});

test("IngredientProductResolver supports inline search query and per-item reactivation", () => {
  const searched = [];
  const restoredIds = [];
  const recipes = [
    {
      id: "r1",
      name: "Bol verde",
      ingredients: [
        { name: "Espinaca", unit: "g", amount: 100, productOptions: [] },
        { name: "Sal marina", unit: "g", amount: 5, ignoredForMercadona: true },
      ],
    },
  ];
  render(React.createElement(IngredientProductResolver, {
    recipes,
    onChoose: () => {},
    onRetry: () => {},
    onSearchQuery: (_recipe, idx, query) => searched.push([idx, query]),
    onRestoreIngredient: (_recipe, idx) => restoredIds.push(idx),
  }));
  const searchInput = screen.getByDisplayValue("Espinaca");
  fireEvent.change(searchInput, { target: { value: "espinacas baby" } });
  fireEvent.submit(searchInput.closest("form"));
  assert.deepEqual(searched[0], [0, "espinacas baby"]);

  fireEvent.click(screen.getByRole("button", { name: /Reactivar.*Sal marina|^Reactivar$/ }));
  assert.deepEqual(restoredIds, [1]);
});

test("WellnessHome reflects stale menu state and OptimizationSettings validates ranges and resets", () => {
  const data = {
    profiles: [
      { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "" },
      { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50, restrictions: "" },
    ],
    products: [],
    recipes: [{ id: "r1", name: "Sopa", meal: "Cena", approved: true, sodiumMg: 100, calories: 200, protein: 10, carbs: 20, fat: 5, ingredients: [], rating: 3, notes: "" }],
    plan: [{ day: 0, meal: "Cena", recipeId: "r1", portions: [1, 1] }],
    shopping: [],
    confirmed: false,
    drafts: [],
    approvedDocuments: {},
  };
  let navigated = "";
  render(React.createElement(WellnessHome, { data, stale: true, dirty: false, navigate: (tab) => { navigated = tab; } }));
  assert.ok(screen.getByText("Menú por recalcular"));
  fireEvent.click(screen.getByRole("button", { name: /Revisar menú/ }));
  assert.equal(navigated, "Menú");
  cleanup();

  const updated = [];
  render(React.createElement(OptimizationSettings, {
    options: { maxRecipeRepetitions: 3, categoryMinimums: { fish: 2 } },
    update: (patch) => updated.push(patch),
  }));
  const repInput = screen.getByLabelText(/Máximo de apariciones/i);
  fireEvent.change(repInput, { target: { value: "20" } });
  assert.ok(screen.getByRole("alert"));
  fireEvent.click(screen.getByRole("button", { name: "Restablecer preferencias" }));
  fireEvent.click(screen.getByRole("button", { name: "Sí, restablecer" }));
  assert.deepEqual(updated.at(-1), { startDate: undefined, maxRecipeRepetitions: undefined, categoryMinimums: {} });
});

test("RecipeSuggestions applies all detected values at once", () => {
  let state = { id: "", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [], rating: 3, notes: "", approved: false };
  const setRecipe = (updater) => { state = typeof updater === "function" ? updater(state) : updater; };
  const suggestions = {
    pageType: "recipe",
    title: "Gazpacho andaluz",
    meal: "Comida",
    mealSource: "default",
    mealConfidence: "default",
    servings: 2,
    nutrition: { calories: 180, protein: 4, carbs: 16, fat: 10, sodiumMg: 220 },
    ingredients: ["1 kg tomate"],
    structuredIngredients: [{ name: "Tomate", amount: 1000, unit: "g" }],
    unparsedIngredients: [],
    seasoningNotes: [],
    preparation: "",
    per100: false,
    ambiguous: [],
    reviewReasons: [],
  };
  render(React.createElement(RecipeSuggestions, { suggestions, setRecipe }));
  fireEvent.click(screen.getByRole("button", { name: "Usar todos los valores" }));
  assert.equal(state.name, "Gazpacho andaluz");
  assert.equal(state.calories, 180);
  assert.equal(state.sodiumMg, 220);
  assert.equal(state.ingredients.length, 1);
});

test("DashboardLayout opens account DropdownMenu and triggers downloadCurrent", async () => {
  let downloaded = 0;
  render(React.createElement(DashboardLayout, {
    tab: "Inicio",
    onTabChange: () => {},
    email: "test@example.com",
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
    downloadCurrent: () => { downloaded += 1; },
    importing: false,
    persistingUpload: false,
    importProgress: "",
    children: React.createElement("div", null, "Contenido"),
  }));
  const trigger = screen.getByRole("button", { name: "Menú de cuenta (test@example.com)" });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
  const downloadItem = await screen.findByRole("menuitem", { name: "Descargar copia (JSON)" });
  assert.ok(screen.getByRole("menuitem", { name: "Cerrar sesión" }));
  fireEvent.click(downloadItem);
  assert.equal(downloaded, 1);
});

test("RecipeImportCard accepts dragged PDF files and ignores non-PDF drops", () => {
  const uploaded = [];
  render(React.createElement(RecipeImportCard, {
    importing: false,
    progress: "",
    jobs: [],
    upload: (files) => uploaded.push(...files),
  }));
  const dropZone = screen.getByText("Seleccionar o soltar PDF").closest("label");
  fireEvent.dragOver(dropZone);
  assert.ok(screen.getByText("Soltad los PDF aquí"));
  fireEvent.dragLeave(dropZone);
  assert.ok(screen.getByText("Seleccionar o soltar PDF"));
  const txt = new dom.window.File(["hola"], "nota.txt", { type: "text/plain" });
  const pdf = new dom.window.File(["%PDF-1.4"], "recetas.pdf", { type: "application/pdf" });
  fireEvent.drop(dropZone, { dataTransfer: { files: [txt] } });
  assert.equal(uploaded.length, 0);
  fireEvent.drop(dropZone, { dataTransfer: { files: [pdf, txt] } });
  assert.deepEqual(uploaded.map((file) => file.name), ["recetas.pdf"]);
});

test("RecipeCombobox matches without accents and explains excluded sodium recipes", () => {
  const recipes = [
    { id: "r1", name: "Atún con brócoli", meal: "Comida", calories: 380, approved: true, sodiumMg: 210 },
    { id: "r2", name: "Puré de calabaza", meal: "Cena", calories: 220, approved: true, sodiumMg: 180 },
  ];
  const excluded = [
    { id: "r3", name: "Sopa sin confirmar", meal: "Cena", calories: 140, approved: true },
  ];
  let selected = "";
  render(React.createElement(RecipeCombobox, {
    value: "r2",
    recipes,
    excludedRecipes: excluded,
    ariaLabel: "Receta para día 1, Comida",
    onSelect: (id) => { selected = id; },
  }));
  fireEvent.click(screen.getByRole("combobox", { name: "Receta para día 1, Comida" }));
  assert.ok(screen.getByText(/Confirmad el sodio en Recetas/));
  fireEvent.change(screen.getByPlaceholderText("Buscar receta…"), { target: { value: "brocoli" } });
  fireEvent.click(screen.getByText("Atún con brócoli"));
  assert.equal(selected, "r1");
});

test("ShoppingPanel supports LIFO multi-item undo when hideChecked is active", () => {
  const data = {
    profiles: [{ name: "A" }, { name: "B" }],
    products: [],
    recipes: [],
    plan: [],
    shopping: [
      { id: "s1", name: "Tomate pera", packages: 1, size: 1000, unit: "g", price: 2.1, checked: false },
      { id: "s2", name: "Pollo pechuga", packages: 1, size: 500, unit: "g", price: 4.5, checked: false },
    ],
    confirmed: true,
    drafts: [],
    approvedDocuments: {},
  };
  function Wrapper() {
    const [state, setState] = React.useState(data);
    return React.createElement(ShoppingPanel, {
      data: state,
      stale: false,
      dirty: false,
      total: 6.6,
      onCheck: (id, checked) => setState((prev) => ({
        ...prev,
        shopping: prev.shopping.map((item) => (item.id === id ? { ...item, checked } : item)),
      })),
      onGoToMenu: () => {},
    });
  }
  render(React.createElement(Wrapper));
  fireEvent.click(screen.getByRole("button", { name: "Ocultar comprados" }));
  fireEvent.click(within(screen.getByText("Tomate pera").closest("label")).getByRole("checkbox"));
  fireEvent.click(within(screen.getByText("Pollo pechuga").closest("label")).getByRole("checkbox"));
  assert.ok(screen.getByText(/¡Todo comprado!/));
  fireEvent.click(screen.getAllByRole("button", { name: "Deshacer" })[0]);
  assert.ok(screen.getByText("Pollo pechuga"));
  fireEvent.click(screen.getAllByRole("button", { name: "Deshacer" })[0]);
  assert.ok(screen.getByText("Tomate pera"));
});

test("restoreSingleIngredient, restoreDeletedRecipe flags, and inferNoticeTone work precisely", () => {
  const base = {
    recipes: [
      { id: "r1", name: "A", ingredients: [{ name: "Sal", ignoredForMercadona: true }, { name: "Ajo", ignoredForMercadona: true }] },
      { id: "r2", name: "B", ingredients: [{ name: "Pimienta", ignoredForMercadona: true }] },
    ],
    planLocks: [],
    planDirty: false,
    confirmed: true,
  };
  const single = restoreSingleIngredient(base, "r1", 0);
  assert.equal(single.recipes[0].ingredients[0].ignoredForMercadona, undefined);
  assert.equal(single.recipes[0].ingredients[1].ignoredForMercadona, true);
  assert.equal(single.recipes[1].ingredients[0].ignoredForMercadona, true);

  const deletedState = { ...base, recipes: [base.recipes[1]], planDirty: true, confirmed: false };
  const restored = restoreDeletedRecipe(deletedState, base.recipes[0], [], { planDirty: false, confirmed: true });
  assert.equal(restored.planDirty, false);
  assert.equal(restored.confirmed, true);

  assert.equal(inferNoticeTone("No se encontraron coincidencias para tofu."), "info");
  assert.equal(inferNoticeTone("Aprobación del archivo retirada."), "info");
  assert.equal(inferNoticeTone("Producto añadido."), "success");
  assert.equal(inferNoticeTone("Introducid un nombre."), "error");
});

test("Profiles buffers empty macro input and opens biometrics from StaleRecommendation", () => {
  const updates = [];
  const profile = {
    name: "Persona 1",
    age: 35,
    height: 175,
    weight: 95,
    sex: "male",
    activity: 1.2,
    calories: 2100,
    protein: 110,
    carbs: 220,
    fat: 70,
    restrictions: "",
    medicationRisk: "no",
    otherSafety: "no",
    objectiveSource: "suggested",
    recommendationBasis: "outdated-basis",
  };
  render(React.createElement(Profiles, {
    profiles: [profile],
    update: (i, patch) => updates.push([i, patch]),
  }));
  const kcalInput = screen.getByLabelText("Energía (kcal/día)");
  fireEvent.change(kcalInput, { target: { value: "" } });
  assert.equal(updates.length, 0);
  fireEvent.blur(kcalInput);
  assert.equal(kcalInput.value, "2100");
  fireEvent.click(screen.getByRole("button", { name: "Ver propuesta" }));
  assert.ok(screen.getByRole("button", { name: "Confirmar y aplicar propuesta" }));
});

test("Library never falls back to approveDocument when unapproveDocument is absent", () => {
  const approved = [];
  const data = {
    profiles: [],
    products: [],
    recipes: [],
    plan: [],
    shopping: [],
    confirmed: false,
    drafts: [{ id: "d1", documentId: "doc-1", filename: "Cocina.pdf", page: 1, text: "Receta", status: "reviewed" }],
    approvedDocuments: { "doc-1": true },
  };
  render(React.createElement(Library, {
    data,
    review: () => {},
    approveDocument: (id) => approved.push(id),
  }));
  assert.equal(screen.queryByRole("button", { name: /Desaprobar archivo/ }), null);
  assert.deepEqual(approved, []);
});

test("restoreDeletedRecipe protects subsequent plan locks, and sodium rejects negatives", () => {
  const recipeA = { id: "rA", name: "A", meal: "Comida", approved: true, calories: 300, protein: 10, carbs: 30, fat: 10, sodiumMg: 120, ingredients: [], rating: 3, notes: "" };
  const recipeB = { id: "rB", name: "B", meal: "Cena", approved: true, calories: 320, protein: 15, carbs: 25, fat: 10, sodiumMg: 140, ingredients: [], rating: 3, notes: "" };
  const afterEditState = {
    recipes: [recipeB],
    plan: [{ day: 0, meal: "Cena", recipeId: "rB", portions: [1, 1] }],
    planLocks: [{ day: 0, meal: "Cena", recipeId: "rC" }],
    planDirty: true,
    confirmed: false,
  };
  const restored = restoreDeletedRecipe(afterEditState, recipeA, [], {
    planDirty: false,
    confirmed: true,
    postDeleteLocksKey: "[]",
  });
  assert.equal(restored.planDirty, true);
  assert.equal(restored.confirmed, false);

  const restoredUnchanged = restoreDeletedRecipe(
    { ...afterEditState, planLocks: [] },
    recipeA,
    [{ day: 0, meal: "Cena", recipeId: "rB" }],
    { planDirty: false, confirmed: true, postDeleteLocksKey: "[]" },
  );
  assert.equal(restoredUnchanged.planDirty, false);
  assert.equal(restoredUnchanged.confirmed, true);

  assert.deepEqual(parseNonNegativeOptionalNumber("-10"), { valid: false, value: undefined });
  assert.deepEqual(parseNonNegativeOptionalNumber("0"), { valid: true, value: 0 });
  assert.deepEqual(parseNonNegativeOptionalNumber(""), { valid: true, value: undefined });
  assert.equal(normalizeForSearch("Atún y Brócoli"), "atun y brocoli");

  const listUpdates = [];
  render(React.createElement(SavedRecipesList, {
    recipes: [recipeA],
    update: (id, patch) => listUpdates.push([id, patch]),
  }));
  const sodiumListInput = screen.getByLabelText("Sodio por ración (mg) para A");
  fireEvent.change(sodiumListInput, { target: { value: "-50" } });
  assert.equal(listUpdates.length, 0);
  assert.ok(screen.getByText("El sodio debe ser 0 o mayor."));
  cleanup();

  let formRecipe = { ...recipeA, sodiumMg: 100 };
  render(React.createElement(RecipeEntryForm, {
    recipe: formRecipe,
    products: [],
    setRecipe: (next) => { formRecipe = next; },
    selectedDraft: null,
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    setMessage: () => {},
  }));
  fireEvent.change(screen.getByLabelText("Sodio por ración (mg)"), { target: { value: "-15" } });
  assert.equal(formRecipe.sodiumMg, 100);
  assert.ok(screen.getByText("El sodio debe ser 0 o mayor."));
});

test("non-PDF drop shows warning, accent-insensitive search works in Recetas/Productos/Borradores, and professional edit shows notice", () => {
  render(React.createElement(RecipeImportCard, {
    importing: false,
    progress: "",
    jobs: [],
    upload: () => {},
  }));
  const dropZone = screen.getByText("Seleccionar o soltar PDF").closest("label");
  fireEvent.drop(dropZone, { dataTransfer: { files: [new dom.window.File(["x"], "foto.jpg", { type: "image/jpeg" })] } });
  assert.ok(screen.getByText("Solo se admiten archivos PDF (.pdf)."));
  cleanup();

  render(React.createElement(SavedRecipesList, {
    recipes: [{ id: "r1", name: "Salmón al horno", meal: "Cena", approved: true, calories: 300, protein: 25, carbs: 5, fat: 15, ingredients: [], rating: 3, notes: "" }],
    update: () => {},
  }));
  fireEvent.change(screen.getByLabelText("Buscar receta"), { target: { value: "salmon" } });
  assert.ok(screen.getByText("Salmón al horno"));
  cleanup();

  render(React.createElement(ProductsPanel, {
    products: [{ id: "p1", name: "Brócoli fresco", unit: "g", size: 500, price: 1.4, stock: 0, source: "Manual" }],
    product: { id: "", name: "", unit: "g", size: 0, price: 0, stock: 0, source: "Manual" },
    setProduct: () => {}, query: "", setQuery: () => {}, busy: false,
    onLookup: () => {}, onAdd: () => {}, onUpdate: () => {},
  }));
  fireEvent.change(screen.getByLabelText("Buscar producto"), { target: { value: "brocoli" } });
  assert.ok(screen.getByText("Brócoli fresco"));
  cleanup();

  render(React.createElement(DraftReviewList, {
    drafts: [{ id: "d1", documentId: "doc1", filename: "Cocina.pdf", page: 1, status: "pending", text: "Puré de calabacín" }],
    recipes: [],
    selectedDraft: null,
    review: () => {},
    setStatus: () => {},
    setSelectedDraft: () => {},
  }));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "pure" } });
  assert.ok(screen.getByText("Cocina.pdf"));
  cleanup();

  const updates = [];
  render(React.createElement(Profiles, {
    profiles: [{
      name: "A", age: 35, height: 175, weight: 80, sex: "male", activity: 1.2,
      calories: 2000, protein: 100, carbs: 200, fat: 65, restrictions: "",
      objectiveSource: "professional",
    }],
    update: (i, patch) => updates.push([i, patch]),
  }));
  const kcal = screen.getByLabelText("Energía (kcal/día)");
  fireEvent.change(kcal, { target: { value: "0" } });
  fireEvent.blur(kcal);
  assert.equal(kcal.value, "2000");
  assert.ok(screen.getByText(/Valor restaurado/));
  fireEvent.change(kcal, { target: { value: "1950" } });
  fireEvent.blur(kcal);
  assert.ok(screen.getByText(/Origen actualizado a «Introducidos por vosotros»/));
});

test("IngredientProductResolver displays explicit bulk exclude and dual restore actions", () => {
  const restoredAll = [];
  const recipes = [
    { id: "r1", name: "Bowl", ingredients: [{ name: "Sal", unit: "g", amount: 2, ignoredForMercadona: true }] },
    { id: "r2", name: "Sopa", ingredients: [{ name: "Sal", unit: "g", amount: 3, ignoredForMercadona: true }, { name: "Curry", unit: "g", amount: 1, productOptions: [] }] },
    { id: "r3", name: "Crema", ingredients: [{ name: "Curry", unit: "g", amount: 2, productOptions: [] }] },
  ];
  render(React.createElement(IngredientProductResolver, {
    recipes,
    onChoose: () => {},
    onRetry: () => {},
    onRestoreIngredient: () => {},
    onRestoreMatching: (name, unit) => restoredAll.push([name, unit]),
  }));
  assert.ok(screen.getByRole("button", { name: "Dejar sin asociar (2 recetas)" }));
  const restoreButtons = screen.getAllByRole("button", { name: "Reactivar en todas (2)" });
  fireEvent.click(restoreButtons[0]);
  assert.deepEqual(restoredAll, [["Sal", "g"]]);

  const matched = restoreMatchingIngredient({ recipes }, "Sal", "g");
  assert.equal(matched.recipes[0].ingredients[0].ignoredForMercadona, undefined);
  assert.equal(matched.recipes[1].ingredients[0].ignoredForMercadona, undefined);
});

test("ShoppingPanel and MenuReview render uniform shadcn checkboxes and keep prices single-line", () => {
  const meals = ["Desayuno", "Comida"];
  const recipes = meals.map((meal, i) => ({
    id: `r${i}`,
    name: `Plato muy largo número ${i} con verduras asadas`,
    meal,
    approved: true,
    calories: 300,
    protein: 20,
    carbs: 30,
    fat: 10,
    sodiumMg: 100,
    ingredients: [{ name: "Aceite", productId: "s1", amount: 15, unit: "ml" }],
  }));
  const data = {
    profiles: [{ name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60 }, { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 }],
    products: [],
    recipes,
    plan: meals.map((meal, i) => ({ day: 0, meal, recipeId: `r${i}`, portions: [2, 1.5] })),
    planLocks: [],
    shopping: [
      { id: "s1", name: "Aceite de oliva virgen extra", packages: 1, size: 1000, unit: "ml", price: 4, checked: false },
      { id: "s2", name: "Lima", packages: 4, size: 100, unit: "g", price: 0.48, checked: false },
    ],
    confirmed: true,
    drafts: [],
    approvedDocuments: {},
  };

  render(React.createElement(ShoppingPanel, {
    data,
    stale: false,
    dirty: false,
    total: 5.92,
    onCheck: () => {},
    onGoToMenu: () => {},
  }));
  const shoppingCheckboxes = screen.getAllByRole("checkbox");
  assert.equal(shoppingCheckboxes.length, 2);
  for (const checkbox of shoppingCheckboxes) {
    assert.equal(checkbox.getAttribute("data-slot"), "checkbox");
    assert.match(checkbox.className, /\bsize-5\b/);
    assert.match(checkbox.className, /\bshrink-0\b/);
  }
  const priceTag = screen.getByText("4,00 €");
  assert.match(priceTag.className, /\bwhitespace-nowrap\b/);
  assert.match(priceTag.className, /\bshrink-0\b/);
  cleanup();

  render(React.createElement(MenuReview, {
    data,
    busy: false,
    stale: false,
    dirty: false,
    updateLock: () => {},
  }));
  const menuCheckboxes = screen.getAllByRole("checkbox");
  assert.equal(menuCheckboxes.length, 2);
  for (const checkbox of menuCheckboxes) {
    assert.equal(checkbox.getAttribute("data-slot"), "checkbox");
    assert.match(checkbox.className, /\bsize-5\b/);
    assert.match(checkbox.className, /\bshrink-0\b/);
  }
  assert.equal(screen.queryByText("Resumen diario"), null);
  assert.equal(screen.queryByText(/r\./), null);
});
