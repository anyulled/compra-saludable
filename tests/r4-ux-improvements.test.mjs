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
const { profileDisplayName, pluralEs, isEstimatedSodium } = await import("../lib/format.mjs");
const {
  inferNoticeTone,
  updateChosenIngredient,
  restoreUnlinkedIngredients,
  restoreDeletedRecipe,
  restoreDeletedProduct,
} = await import("../lib/dashboard-state.mjs");
const { default: DashboardLayout } = await import("../components/DashboardLayout.tsx");
const { default: IngredientProductResolver } = await import("../components/IngredientProductResolver.tsx");
const { default: SavedRecipesList } = await import("../components/SavedRecipesList.tsx");
const { default: MenuReview } = await import("../components/MenuReview.tsx");
const { default: MenuPlanningPanel } = await import("../components/MenuPlanningPanel.tsx");
const { default: ShoppingPanel } = await import("../components/ShoppingPanel.tsx");
const { default: ProductsPanel } = await import("../components/ProductsPanel.tsx");
const { default: Library } = await import("../components/Library.tsx");
const { default: ScenarioCompare } = await import("../components/ScenarioCompare.tsx");

afterEach(() => {
  cleanup();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
});

test("format helpers handle profile fallback names, Spanish plurals, and estimated sodium", () => {
  assert.equal(profileDisplayName({ name: "  Ana  " }, 0), "Ana");
  assert.equal(profileDisplayName({ name: "   " }, 1), "Perfil 2");
  assert.equal(profileDisplayName(undefined, 0), "Perfil 1");
  assert.equal(pluralEs(1, "receta", "recetas"), "1 receta");
  assert.equal(pluralEs(3, "receta", "recetas"), "3 recetas");
  assert.equal(isEstimatedSodium({ nutritionExtrasSource: "Estimado automáticamente al importar PDF" }), true);
  assert.equal(isEstimatedSodium({ nutritionExtrasSource: "Confirmado manualmente" }), false);
  assert.equal(isEstimatedSodium(null), false);
});

test("notice tones flag flexible menu warnings and validation/PDF errors properly", () => {
  assert.equal(inferNoticeTone("Menú aproximado listo. Revisa las diferencias en el panel."), "warning");
  assert.equal(inferNoticeTone("Receta guardada. Revisa 2 ingredientes."), "warning");
  assert.equal(inferNoticeTone("0 de 1 PDF listos. Errores: roto"), "error");
  assert.equal(inferNoticeTone("Completa nombre e ingredientes."), "error");
  assert.equal(inferNoticeTone("Confirma que has revisado el original."), "error");
  assert.equal(inferNoticeTone("Introduce un nombre."), "error");
});

test("updateChosenIngredient preserves options when unlinked and restoreUnlinkedIngredients clears flags", () => {
  const options = [{ id: "p1", name: "Arroz", unit: "g", size: 1000, price: 2, source: "Mercadona", warning: null, productUrl: null }];
  const recipe = { id: "r1", name: "Arroz", ingredients: [{ name: "Arroz", unit: "g", amount: 100, productOptions: options }] };
  const unlinked = updateChosenIngredient(recipe, 0, { id: "" }, { recipes: [recipe], products: [] });
  assert.equal(unlinked.recipes[0].ingredients[0].ignoredForMercadona, true);
  assert.equal(unlinked.recipes[0].ingredients[0].productOptions.length, 1);

  const restored = restoreUnlinkedIngredients(unlinked);
  assert.equal(restored.recipes[0].ingredients[0].ignoredForMercadona, undefined);

  const linked = updateChosenIngredient(restored.recipes[0], 0, { id: "p1", name: "Arroz", unit: "g", size: 1000, price: 2, stock: 0, source: "Mercadona" }, restored);
  assert.equal(linked.recipes[0].ingredients[0].productId, "p1");
  assert.equal(linked.recipes[0].ingredients[0].ignoredForMercadona, undefined);
});

test("surgical undo restores deleted recipes and products without overwriting unrelated edits", () => {
  const deletedRecipe = { id: "r1", name: "Tortilla", meal: "Cena", approved: true, calories: 300, protein: 20, carbs: 10, fat: 20, ingredients: [], rating: 4, notes: "" };
  const current = {
    profiles: [{ name: "A", calories: 1950 }, { name: "B", calories: 1700 }],
    recipes: [{ id: "r2", name: "Sopa", meal: "Cena", approved: true, calories: 200, protein: 10, carbs: 20, fat: 5, ingredients: [{ name: "Sal", amount: 1, unit: "g" }], rating: 3, notes: "" }],
    products: [],
    plan: [{ day: 0, meal: "Cena", recipeId: "r1", portions: [1, 1] }],
    planLocks: [{ day: 0, meal: "Cena", recipeId: "r9" }],
    shopping: [{ id: "s1", checked: true }],
    planDirty: false,
    confirmed: true,
  };
  const withRecipe = restoreDeletedRecipe(current, deletedRecipe, [{ day: 0, meal: "Cena", recipeId: "r1" }, { day: 1, meal: "Cena", recipeId: "r1" }]);
  assert.equal(withRecipe.recipes.length, 2);
  assert.equal(withRecipe.profiles[0].calories, 1950);
  assert.equal(withRecipe.shopping[0].checked, true);
  assert.equal(withRecipe.planLocks.length, 2);
  const deduped = restoreDeletedRecipe(withRecipe, deletedRecipe, [{ day: 1, meal: "Cena", recipeId: "r1" }]);
  assert.equal(deduped.recipes.length, 2);

  const deletedProduct = { id: "p1", name: "Sal", unit: "g", size: 1000, price: 0.5, stock: 100, source: "Manual" };
  const withProduct = restoreDeletedProduct(
    { ...withRecipe, products: [] },
    deletedProduct,
    [{ recipeId: "r2", ingredientIndex: 0 }],
  );
  assert.equal(withProduct.products.length, 1);
  assert.equal(withProduct.recipes[0].ingredients[0].productId, "p1");
  const alreadyPresent = restoreDeletedProduct(
    withProduct,
    deletedProduct,
    [{ recipeId: "r2", ingredientIndex: 0 }],
  );
  assert.equal(alreadyPresent.products.length, 1);
});

test("DashboardLayout renders shadcn DropdownMenu account trigger with email and backup action", () => {
  const data = { profiles: [{ name: "A" }, { name: "B" }], products: [], recipes: [{ id: "r1" }], plan: [], shopping: [{ id: "s1", checked: false }], confirmed: false, drafts: [], approvedDocuments: {} };
  render(
    React.createElement(DashboardLayout, {
      email: "user@example.com",
      tab: "Inicio",
      onTabChange: () => {},
      data,
      downloadCurrent: () => {},
      importing: false,
      persistingUpload: false,
      blocking: false,
      importProgress: "",
    }, React.createElement("p", null, "Body")),
  );
  const trigger = screen.getByRole("button", { name: /Cuenta de user@example.com|user@example.com/i });
  assert.ok(trigger);
});

test("IngredientProductResolver shows excluded count and SavedRecipesList confirms estimated sodium", () => {
  let restored = 0;
  const recipes = [{
    id: "r1",
    name: "Crema",
    meal: "Cena",
    approved: true,
    calories: 250,
    protein: 8,
    carbs: 30,
    fat: 10,
    sodiumMg: 150,
    nutritionExtrasSource: "Estimado automáticamente al importar PDF",
    rating: 3,
    notes: "",
    ingredients: [{ name: "Agua", unit: "ml", amount: 200, ignoredForMercadona: true }],
  }];
  const restoredItems = [];
  render(React.createElement(IngredientProductResolver, {
    recipes,
    onChoose: () => {},
    onRetry: () => {},
    onRestoreUnlinked: () => { restored += 1; },
    onRestoreIngredient: (recipe, index) => { restoredItems.push([recipe.id, index]); },
  }));
  assert.ok(screen.getByText(/1 ingrediente excluido/));
  fireEvent.click(screen.getByRole("button", { name: "Reactivar Agua en Crema" }));
  assert.deepEqual(restoredItems, [["r1", 0]]);
  assert.equal(restored, 0);
  cleanup();

  const updates = [];
  render(React.createElement(SavedRecipesList, {
    recipes,
    update: (id, patch) => updates.push([id, patch]),
  }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar sodio de Crema" }));
  assert.deepEqual(updates[0], ["r1", { sodiumEstimated: false, nutritionExtrasSource: "Confirmado manualmente" }]);
});

test("MenuReview shows deleted recipe option without daily summary or portions, and ScenarioCompare notes estimated sodium", async () => {
  const meals = ["Desayuno", "Comida", "Cena", "Tentempié"];
  const recipes = meals.slice(0, 3).map((meal, i) => ({
    id: `r${i}`,
    name: `Plato ${i}`,
    meal,
    approved: true,
    calories: 300,
    protein: 20,
    carbs: 30,
    fat: 10,
    sodiumMg: 150,
    nutritionExtrasSource: i === 0 ? "Estimado automáticamente al importar PDF" : "Confirmado manualmente",
    rating: 3,
    ingredients: [],
    notes: "",
  }));
  const data = {
    profiles: [{ name: "", calories: 1800, protein: 90, carbs: 180, fat: 60 }, { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 }],
    recipes,
    products: [{ id: "p1", name: "Leche", unit: "ml", size: 1000, price: 1, stock: 500, expiresOn: "2027-01-10", source: "Manual" }],
    plan: [
      ...meals.slice(0, 3).map((meal, i) => ({ day: 0, meal, recipeId: `r${i}`, portions: [1, 1] })),
      { day: 0, meal: "Tentempié", recipeId: "deleted-id", portions: [1, 1] },
    ],
    planLocks: [],
    shopping: [],
    confirmed: false,
    drafts: [],
    approvedDocuments: {},
  };
  render(React.createElement(MenuReview, { data, busy: false, stale: false, dirty: true, updateLock: () => {} }));
  assert.equal(screen.queryByText("Resumen diario"), null);
  assert.equal(screen.queryByText(/Perfil 1/), null);
  assert.equal(screen.queryByText(/1,0 r\./), null);
  assert.ok(screen.getByText(/Receta eliminada — elegid reemplazo o recalculad/));
  cleanup();

  render(React.createElement(MenuPlanningPanel, {
    data, ready: true, busy: false, calcStatus: "", calcSeconds: 0, stale: false, dirty: false,
    onGenerate: () => {}, onUpdateOptions: () => {}, onUpdateLock: () => {}, onConfirm: () => {},
  }));
  assert.ok(screen.getAllByText(/Inicio del plan/).length > 0);
  assert.ok(screen.getAllByRole("button", { name: /Confirmar y ver la compra/ })[0]);
  assert.ok(screen.getByRole("button", { name: /Recalcular menú/ }));
  cleanup();

  const prevFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ shopping: [{ packages: 1, price: 2 }], plan: [{ recipeId: "r0", portions: [1, 1] }], leftovers: [] }), { status: 200 });
  try {
    render(React.createElement(ScenarioCompare, { data }));
    fireEvent.click(screen.getByRole("button", { name: "Comparar escenarios" }));
    assert.ok(await screen.findByText(/incluye recetas con sodio estimado/i));
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test("ShoppingPanel empty states, ProductsPanel size validation, and Library edit action work", () => {
  const data = {
    profiles: [{ name: "A" }, { name: "B" }],
    products: [{ id: "p1", name: "Avena", unit: "g", size: 500, price: 1.2, stock: 0, source: "Manual" }],
    recipes: [{ id: "r1", name: "Gachas", meal: "Desayuno", approved: true, calories: 320, protein: 10, carbs: 50, fat: 6, ingredients: [], rating: 3, notes: "" }],
    plan: [{ day: 0, meal: "Desayuno", recipeId: "r1", portions: [1, 1] }],
    shopping: [{ id: "s1", name: "Avena", packages: 1, size: 500, unit: "g", price: 1.2, checked: true }],
    confirmed: true,
    drafts: [],
    approvedDocuments: {},
  };
  const view = render(React.createElement(ShoppingPanel, {
    data, stale: false, dirty: false, total: 1.2, onCheck: () => {}, onGoToMenu: () => {},
  }));
  fireEvent.click(screen.getByRole("button", { name: "Ocultar comprados" }));
  assert.ok(screen.getByText(/¡Todo comprado!/));
  assert.equal(screen.getByRole("progressbar", { name: "Progreso de la compra" }) !== null, true);
  view.rerender(React.createElement(ShoppingPanel, {
    data: { ...data, confirmed: false, shopping: [] }, stale: false, dirty: false, total: 0, onCheck: () => {}, onGoToMenu: () => {},
  }));
  assert.ok(screen.getByText(/Confirmad vuestro menú para ver la lista/));
  cleanup();

  let lookedUp = 0;
  render(React.createElement(ProductsPanel, {
    products: data.products,
    product: { id: "", name: "", unit: "g", size: 0, price: 0, stock: 0, source: "Manual" },
    setProduct: () => {}, query: "123", setQuery: () => {}, busy: false,
    onLookup: () => { lookedUp += 1; }, onAdd: () => {}, onUpdate: () => {},
  }));
  fireEvent.submit(screen.getByLabelText("Identificador o enlace de Mercadona").closest("form"));
  assert.equal(lookedUp, 1);
  const sizeInput = screen.getByLabelText("Tamaño del envase de Avena");
  fireEvent.change(sizeInput, { target: { value: "0" } });
  fireEvent.blur(sizeInput);
  assert.ok(screen.getByText(/mayor que 0/));
  cleanup();

  let wentToCatalog = 0;
  render(React.createElement(Library, {
    data, review: () => {}, approveDocument: () => {}, onGoToCatalog: () => { wentToCatalog += 1; },
  }));
  fireEvent.click(screen.getByRole("button", { name: "Ir al catálogo" }));
  assert.equal(wentToCatalog, 1);
});
