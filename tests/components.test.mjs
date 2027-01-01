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
let uploadedPaths = [];
let downloadedPaths = [];
let removedPaths = [];
let downloadFailure = false;
mock.module("../lib/pdf-import.ts", mockOpts({
  importPdf: async (file) => [{ id: `mock-${file.name}`, documentId: file.name === "Cocina.pdf" ? "11111111-1111-4111-8111-111111111111" : file.name === "A.pdf" ? "33333333-3333-4333-8333-333333333333" : file.name === "B.pdf" ? "44444444-4444-4444-8444-444444444444" : "22222222-2222-4222-8222-222222222222", filename: file.name, page: 1, status: "pending", method: "text", text: "ENSALADA\n100 g tomate\n1. Mezclar." }],
}));
mock.module("../lib/supabase/browser.ts", mockOpts({
  getSupabaseBrowserClient: () => ({ storage: { from: () => ({
    upload: async (path) => { uploadedPaths.push(path); return { error: null }; },
    remove: async (paths) => { if (paths) removedPaths.push(...(Array.isArray(paths) ? paths : [paths])); return { error: null }; },
    download: async (path) => { downloadedPaths.push(path); return downloadFailure ? { data: null, error: new Error("private storage unavailable") } : { data: new Blob(["%PDF-1.4"]), error: null }; },
  }) } }),
}));

const { render, screen, within, fireEvent, cleanup, waitFor } = await import("@testing-library/react");
const { default: NutritionExtras } = await import("../components/NutritionExtras.tsx");
const { default: OptimizationSettings } = await import("../components/OptimizationSettings.tsx");
const { default: DashboardLayout } = await import("../components/DashboardLayout.tsx");
const { default: ProductsPanel } = await import("../components/ProductsPanel.tsx");
const { default: SavedRecipesList } = await import("../components/SavedRecipesList.tsx");
const { default: Library } = await import("../components/Library.tsx");
const { default: MenuReview } = await import("../components/MenuReview.tsx");
const { default: MenuPlanningPanel } = await import("../components/MenuPlanningPanel.tsx");
const { default: ShoppingPanel } = await import("../components/ShoppingPanel.tsx");
const { default: Profiles } = await import("../components/Profiles.tsx");
const { default: WellnessHome } = await import("../components/WellnessHome.tsx");
const { default: Dashboard } = await import("../app/dashboard.tsx");
const { default: RecipeEntryForm } = await import("../components/RecipeEntryForm.tsx");
const { default: IngredientProductResolver } = await import("../components/IngredientProductResolver.tsx");
const { default: RecipesPanel } = await import("../components/RecipesPanel.tsx");
const { DraftOriginalCard } = await import("../components/RecipeReviewPanels.tsx");
const { RecipeImportCard } = await import("../components/RecipeReviewPanels.tsx");
const { WorkspaceConflictScreen } = await import("../components/WorkspaceStatusScreens.tsx");

afterEach(() => {
  cleanup();
  window.history.replaceState(null, "", "/");
});

test("la importación presenta estados de los PDF por cada trabajo", () => {
  render(React.createElement(RecipeImportCard, { importing: true, progress: "Procesando", upload: () => {}, jobs: [
    { id: "q", name: "cola.pdf", status: "queued", progress: "" },
    { id: "p", name: "proceso.pdf", status: "processing", progress: "OCR" },
    { id: "s", name: "guardado.pdf", status: "saving", progress: "" },
    { id: "d", name: "listo.pdf", status: "done", progress: "" },
    { id: "e", name: "error.pdf", status: "error", progress: "falló" },
  ] }));
  assert.match(screen.getByText("OCR").textContent, /OCR/);
  assert.ok(screen.getByText("Listo para revisar"));
  assert.ok(screen.getByText("Guardando en el espacio compartido…"));
  assert.ok(screen.getByText("No se pudo importar"));
});

test("el formulario de receta conserva la vitamina D vacía, acepta cero y rechaza negativos", () => {
  const calls = [];
  const recipe = { name: "Plato", meal: "Comida", calories: 300, protein: 20, carbs: 25, fat: 10, notes: "", ingredients: [], vitaminDMcg: 4 };
  render(React.createElement(RecipeEntryForm, { recipe, setRecipe: (next) => calls.push(next), products: [], selectedDraft: null, reviewConfirmed: false, setReviewConfirmed: () => {}, addRecipe: () => {} }));
  const field = screen.getByLabelText(/Vitamina D por ración/);
  fireEvent.change(field, { target: { value: "" } });
  fireEvent.change(field, { target: { value: "0" } });
  fireEvent.change(field, { target: { value: "-1" } });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].vitaminDMcg, undefined);
  assert.equal(calls[1].vitaminDMcg, 0);
});

test("el formulario de receta muestra cero en macros permitidos y descarta valores negativos", () => {
  const calls = [];
  const recipe = { name: "Solomillo", meal: "Comida", calories: 260, protein: 32, carbs: 0, fat: 0, notes: "", ingredients: [] };
  render(React.createElement(RecipeEntryForm, { recipe, setRecipe: (next) => calls.push(next), products: [], selectedDraft: null, reviewConfirmed: false, setReviewConfirmed: () => {}, addRecipe: () => {} }));
  const carbs = screen.getByLabelText(/Carbohidratos por ración/);
  const fat = screen.getByLabelText(/Grasas por ración/);
  const energy = screen.getByLabelText(/Energía por ración/);
  assert.equal(carbs.value, "0");
  assert.equal(fat.value, "0");
  assert.equal(energy.value, "260");
  fireEvent.change(carbs, { target: { value: "-5" } });
  fireEvent.change(fat, { target: { value: "7" } });
  fireEvent.change(energy, { target: { value: "" } });
  assert.equal(calls[0].carbs, 0);
  assert.equal(calls[1].fat, 7);
  assert.equal(calls[2].calories, 0);
});

test("permite elegir una de varias alternativas compatibles de Mercadona", () => {
  const chosen = [];
  const recipe = { id: "r1", name: "Ensalada", ingredients: [{ name: "tomate", amount: 100, unit: "g", productOptions: [
    { id: "p1", name: "Tomate pera", unit: "g", size: 500, price: 1, source: "Mercadona", warning: null, productUrl: null },
    { id: "p2", name: "Tomate rama", unit: "g", size: 700, price: 1.5, source: "Mercadona", warning: null, productUrl: null },
  ] }] };
  render(React.createElement(IngredientProductResolver, { recipes: [recipe], onChoose: (...args) => chosen.push(args), onRetry: () => {} }));
  fireEvent.click(screen.getByRole("button", { name: /Tomate pera/ }));
  assert.equal(chosen[0][0].id, "r1");
  assert.equal(chosen[0][1], 0);
  assert.equal(chosen[0][2].id, "p1");
});

test("el original PDF local valida el nombre y permite previsualizar el archivo correcto", () => {
  const previews = [], messages = [];
  const draft = { id: "d1", filename: "Recetas.pdf", page: 1, text: "", documentId: "doc-1" };
  render(React.createElement(DraftOriginalCard, { drafts: [draft], selectedDraft: "d1", preview: null, setPreview: (preview) => previews.push(preview), openingDocument: null, openDocument: () => {}, setMessage: (message) => messages.push(message) }));
  const input = screen.getByLabelText("Abrir PDF original");
  fireEvent.change(input, { target: { files: [new File(["pdf"], "otro.pdf", { type: "application/pdf" })] } });
  assert.match(messages[0], /mismo nombre/);
  fireEvent.change(input, { target: { files: [new File(["pdf"], "Recetas.pdf", { type: "application/pdf" })] } });
  assert.equal(previews[0].filename, "Recetas.pdf");
  assert.equal(previews[0].documentId, "doc-1");
});

test("la pantalla de conflicto expone descarga, reintento y descarte según su estado", () => {
  const calls = [];
  render(React.createElement(WorkspaceConflictScreen, { error: "Conflicto", message: "Revisa cambios", legacyCopy: "{}", status: "conflict", downloadCurrent: () => calls.push("current"), downloadLegacy: () => calls.push("legacy"), retry: () => calls.push("retry") }));
  fireEvent.click(screen.getByRole("button", { name: "Descargar copia (JSON)" }));
  fireEvent.click(screen.getByRole("button", { name: "Descargar copia anterior del navegador" }));
  fireEvent.click(screen.getByRole("button", { name: "Volver a intentar" }));
  assert.ok(screen.getByRole("button", { name: /Descartar cambios/ }));
  assert.equal(screen.getByRole("alert").textContent, "Revisa cambios");
  assert.deepEqual(calls, ["current", "legacy", "retry"]);
});

test("los nutrientes distinguen entre cero revisado y dato desconocido, y clasifican grupos", () => {
  const patches = [];
  const recipe = { fiberG: 4, foodGroups: ["pescado"], nutritionExtrasSource: "Etiqueta" };
  render(React.createElement(NutritionExtras, { recipe, update: (patch) => patches.push(patch) }));
  const fiber = screen.getByLabelText("Fibra (g)");
  fireEvent.change(fiber, { target: { value: "0" } });
  fireEvent.change(fiber, { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Fuente de los nutrientes"), { target: { value: "Recetario" } });
  fireEvent.click(screen.getByRole("checkbox", { name: "Legumbres" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Pescado" }));
  assert.deepEqual(patches, [
    { fiberG: 0 }, { fiberG: undefined }, { nutritionExtrasSource: "Recetario", sodiumEstimated: false },
    { foodGroups: ["pescado", "legumbres"] }, { foodGroups: [] },
  ]);
});

test("preferencias del plan rechazan límites inválidos y permiten desactivarlos", () => {
  const patches = [];
  const options = { startDate: "2026-11-08", maxRecipeRepetitions: 4, categoryMinimums: { pescado: 2 } };
  render(React.createElement(OptimizationSettings, { options, update: (patch) => patches.push(patch) }));
  const max = screen.getByLabelText("Máximo de apariciones de una receta en 14 días");
  fireEvent.change(max, { target: { value: "15" } });
  assert.equal(patches.length, 0);
  fireEvent.change(max, { target: { value: "6" } });
  fireEvent.change(max, { target: { value: "" } });
  const fish = screen.getByLabelText("Pescado · apariciones/semana");
  fireEvent.change(fish, { target: { value: "29" } });
  fireEvent.change(fish, { target: { value: "3" } });
  fireEvent.change(fish, { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Inicio del plan"), { target: { value: "" } });
  assert.deepEqual(patches, [
    { maxRecipeRepetitions: 6 }, { maxRecipeRepetitions: undefined },
    { categoryMinimums: { pescado: 3 } }, { categoryMinimums: {} }, { startDate: undefined },
  ]);
});

function clickTab(name) {
  const tab = screen.getByRole("tab", { name });
  fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
  fireEvent.click(tab);
}

test("la biblioteca gestiona páginas, aprueba y desaprueba un documento y enlaza al catálogo", () => {
  const opened = [], approved = [], unapproved = [];
  let wentToCatalog = 0;
  const page = { id: "page-1", documentId: "doc-1", filename: "Cocina.pdf", page: 1, text: "ENSALADA DE LENTEJAS\n100 g de lentejas", status: "pending" };
  const recipe = { id: "r1", name: "Salmón al horno", meal: "Cena", calories: 300, approved: true };
  const data = { drafts: [page], approvedDocuments: {}, recipes: [recipe] };
  const view = render(React.createElement(Library, {
    data,
    review: (d) => opened.push(d),
    approveDocument: (id) => approved.push(id),
    unapproveDocument: (id) => unapproved.push(id),
    onGoToCatalog: () => { wentToCatalog += 1; },
  }));
  fireEvent.click(screen.getByRole("button", { name: /^Revisar Cocina\.pdf, página 1/ }));
  assert.equal(opened[0].id, "page-1");
  fireEvent.click(screen.getByRole("button", { name: "Ir al catálogo" }));
  assert.equal(wentToCatalog, 1);
  view.rerender(React.createElement(Library, {
    data: { ...data, drafts: [{ ...page, status: "reviewed" }] },
    review: () => {},
    approveDocument: (id) => approved.push(id),
    unapproveDocument: (id) => unapproved.push(id),
    onGoToCatalog: () => {},
  }));
  fireEvent.click(screen.getByRole("button", { name: /Aprobar archivo/ }));
  assert.deepEqual(approved, ["doc-1"]);
  view.rerender(React.createElement(Library, {
    data: { ...data, drafts: [{ ...page, status: "reviewed" }], approvedDocuments: { "doc-1": true } },
    review: () => {},
    approveDocument: (id) => approved.push(id),
    unapproveDocument: (id) => unapproved.push(id),
    onGoToCatalog: () => {},
  }));
  fireEvent.click(screen.getByRole("button", { name: /Desaprobar archivo/ }));
  assert.deepEqual(unapproved, ["doc-1"]);
});

test("el menú oculta el resumen diario y las raciones por comida y envía la selección fijada", () => {
  const meals = ["Desayuno", "Comida", "Cena", "Tentempié"];
  const recipes = meals.map((meal, i) => ({ id: `r${i}`, name: `Plato ${i}`, meal, approved: true, calories: 300, protein: 20, carbs: 30, fat: 10, sodiumMg: 100, vitaminDMcg: 1, fiberG: 5 }));
  recipes.push({ ...recipes[1], id: "alternative", name: "Alternativa" });
  const data = { recipes, profiles: [{ name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60, nutritionGoals: { fiberMinG: 25 } }, { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50 }], plan: meals.map((meal, i) => ({ day: 0, meal, recipeId: `r${i}`, portions: [1, 0.5] })), planLocks: [] };
  const calls = [];
  render(React.createElement(MenuReview, { data, busy: false, stale: true, dirty: false, updateLock: (...args) => calls.push(args) }));
  assert.equal(screen.queryByText("Resumen diario"), null);
  assert.equal(screen.queryByText(/1200 \/ 1800 kcal/), null);
  assert.equal(screen.queryByText(/Fibra:/), null);
  assert.equal(screen.queryByText(/0,5 r\./), null);
  assert.ok(screen.getByText(/Los datos usados para este menú han cambiado/));
  fireEvent.click(screen.getByRole("combobox", { name: "Receta para día 1, Comida" }));
  fireEvent.click(screen.getByText("Alternativa"));
  const lunch = screen.getByRole("combobox", { name: "Receta para día 1, Comida" }).closest(".meal");
  fireEvent.click(within(lunch).getByRole("checkbox", { name: "Fijar receta" }));
  assert.deepEqual(calls, [[0, "Comida", "alternative"], [0, "Comida", "r1"]]);
});

test("los perfiles omiten las preguntas respondidas y aplican la propuesta con ambas respuestas negativas", () => {
  const p = { name: "Persona 1", age: 43, height: 184, weight: 102, sex: "male", activity: 1.2, calories: 0, protein: 0, carbs: 0, fat: 0, restrictions: "" };
  const calls = [];
  render(React.createElement(Profiles, { profiles: [p, { ...p, name: "Persona 2" }], update: (i, patch) => calls.push([i, patch]) }));
  assert.equal(screen.queryByText(/¿Usas insulina/), null);
  assert.equal(screen.queryByText(/¿Tienes enfermedad renal/), null);
  assert.equal(screen.queryByText(/La estimación no es una prescripción/), null);
  const apply = screen.getAllByRole("button", { name: "Confirmar y aplicar propuesta" });
  fireEvent.click(apply[0]);
  assert.equal(calls[0][0], 0);
  assert.equal(calls[0][1].medicationRisk, "no");
  assert.equal(calls[0][1].otherSafety, "no");
  assert.ok(calls[0][1].calories > 0);
  const weightInput = screen.getAllByLabelText("Peso (kg)")[0];
  fireEvent.change(weightInput, { target: { value: "98" } });
  fireEvent.blur(weightInput);
  const kcalInput = screen.getAllByLabelText("Energía (kcal/día)")[0];
  fireEvent.change(kcalInput, { target: { value: "1900" } });
  fireEvent.blur(kcalInput);
  fireEvent.change(screen.getAllByLabelText("Mínimo fibra (g/día)")[0], { target: { value: "25" } });
  fireEvent.change(screen.getAllByLabelText("Referencia de vitamina D (µg/día; opcional)")[0], { target: { value: "20" } });
  fireEvent.click(screen.getAllByRole("button", { name: "Usar referencia EFSA de 15 µg" })[0]);
  assert.deepEqual(calls.slice(1), [
    [0, { weight: 98 }],
    [0, { calories: 1900, objectiveSource: "personal", recommendationBasis: undefined }],
    [0, { nutritionGoals: { fiberMinG: 25 } }],
    [0, { vitaminDGoalMcg: 20 }],
    [0, { vitaminDGoalMcg: 15 }],
  ]);
});

test("inicio muestra la imagen y permite navegar a perfiles, menú y recetas", () => {
  const destinations = [];
  render(React.createElement(WellnessHome, { navigate: (destination) => destinations.push(destination) }));
  assert.ok(screen.getByAltText("Una mesa para dos con verduras, legumbres y pan integral"));
  assert.equal(screen.queryByText(/Esta información es general/), null);
  fireEvent.click(screen.getByRole("button", { name: /Configurar perfiles/ }));
  fireEvent.click(screen.getByRole("button", { name: /Generar menú/ }));
  fireEvent.click(screen.getByRole("button", { name: /Preparar recetas/ }));
  assert.deepEqual(destinations, ["Perfiles", "Menú", "Recetas"]);
});

test("dashboard carga el hogar y guarda un producto añadido manualmente", async () => {
  const previousFetch = globalThis.fetch;
  const profile = { name: "Persona", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  const meals = ["Desayuno", "Comida", "Cena", "Tentempié"];
  const recipes = meals.map((meal, i) => ({ id: `r${i}`, name: `Receta ${i}`, meal, approved: true, calories: 300, protein: 20, carbs: 30, fat: 10, sodiumMg: 100, ingredients: [], rating: 3, notes: "" }));
  let stored = { profiles: [profile, { ...profile, name: "Persona 2" }], recipes, products: [], plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {} };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      const payload = JSON.parse(init.body);
      assert.equal(payload.expectedRevision, revision);
      stored = payload.state;
      revision++;
      return new Response(JSON.stringify({ ok: true, revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    if (url === "/api/mercadona/search") {
      const { queries } = JSON.parse(init.body);
      return Response.json({ results: queries.map((query) => ({ query, products: [{ id: "mercadona-1", name: "Producto local", unit: "g", size: 500, price: 2.5, source: "Mercadona", warning: null, productUrl: null }] })) });
    }
    if (url === "/api/optimize") return new Response(JSON.stringify({ plan: meals.map((meal, i) => ({ day: 0, meal, recipeId: `r${i}`, portions: [1, 1] })), shopping: [{ id: "local", name: "Producto local", packages: 1, size: 500, unit: "g", price: 2.5, checked: false }], leftovers: [] }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId: "00000000-0000-4000-8000-000000000001" }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: "Ajustes" })[0]);
    clickTab("Productos y despensa");
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Producto local" } });
    fireEvent.change(screen.getByLabelText("Tamaño del envase"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Precio por envase (€)"), { target: { value: "2.5" } });
    fireEvent.click(screen.getByRole("button", { name: "Añadir producto" }));
    assert.ok(screen.getByText("Producto local"));
    await waitFor(() => assert.equal(stored.products.length, 1), { timeout: 3000 });
    assert.equal(stored.products[0].size, 500);
    assert.equal(stored.products[0].price, 2.5);
    fireEvent.click(screen.getAllByRole("button", { name: "Ajustes" })[0]);
    clickTab("Perfiles");
    assert.ok(screen.getByText(/Dos perfiles independientes/));
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    const form = screen.getByRole("heading", { name: "Nueva receta" }).closest('[data-slot="card"]');
    fireEvent.change(within(form).getByLabelText("Nombre"), { target: { value: "Plato casero" } });
    fireEvent.change(within(form).getByLabelText("Energía por ración (kcal)"), { target: { value: "300" } });
    fireEvent.change(within(form).getByLabelText("Proteínas por ración (g)"), { target: { value: "20" } });
    fireEvent.change(within(form).getByLabelText("Carbohidratos por ración (g)"), { target: { value: "30" } });
    fireEvent.change(within(form).getByLabelText("Grasas por ración (g)"), { target: { value: "10" } });
    fireEvent.change(within(form).getByLabelText("Sodio por ración (mg)"), { target: { value: "100" } });
    fireEvent.click(within(form).getByRole("button", { name: "Añadir ingrediente" }));
    fireEvent.change(within(form).getByLabelText("Ingrediente 1"), { target: { value: "Producto local" } });
    fireEvent.change(within(form).getByLabelText("Cantidad del ingrediente 1"), { target: { value: "100" } });
    fireEvent.click(within(form).getByRole("button", { name: "Guardar receta" }));
    await waitFor(() => assert.equal(stored.recipes.length, 5), { timeout: 3000 });
    await waitFor(() => assert.equal(stored.recipes[4].ingredients[0].productId, "mercadona-1"), { timeout: 3000 });
    assert.equal(stored.recipes[4].ingredients[0].amount, 100);
    const addedRecipe = screen.getByText("Plato casero").closest(".list-row");
    const sodiumEdit = within(addedRecipe).getByLabelText("Sodio por ración (mg; vacío si se desconoce)");
    fireEvent.change(sodiumEdit, { target: { value: "90" } });
    fireEvent.blur(sodiumEdit);
    const vitDEdit = within(addedRecipe).getByLabelText("Vitamina D por ración (µg; vacío si se desconoce)");
    fireEvent.change(vitDEdit, { target: { value: "1.5" } });
    fireEvent.blur(vitDEdit);
    fireEvent.change(within(addedRecipe).getByLabelText("Fuente de vitamina D"), { target: { value: "Etiqueta" } });
    fireEvent.change(within(addedRecipe).getByLabelText("Preferencia"), { target: { value: "5" } });
    await waitFor(() => assert.equal(stored.recipes[4].rating, 5), { timeout: 3000 });
    assert.equal(stored.recipes[4].sodiumMg, 90);
    assert.equal(stored.recipes[4].vitaminDMcg, 1.5);
    assert.equal(stored.recipes[4].vitaminDSource, "Etiqueta");
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    assert.ok(screen.getByRole("button", { name: "Ir al catálogo" }));
    fireEvent.click(screen.getByRole("button", { name: "Ir al catálogo" }));
    assert.ok(screen.getByText("Plato casero"));
    fireEvent.click(screen.getAllByRole("button", { name: /^Compra/ })[0]);
    assert.ok(screen.getByText("La lista llegará después."));
    fireEvent.click(screen.getAllByRole("button", { name: "Menú" })[0]);
    fireEvent.click(screen.getByRole("button", { name: /Generar menú/ }));
    const confirmButtons = await screen.findAllByRole("button", { name: /Confirmar y ver la compra/ });
    const confirm = confirmButtons[0];
    assert.equal(confirm.disabled, false);
    fireEvent.click(confirm);
    const item = screen.getByText("Producto local").closest("label");
    fireEvent.click(within(item).getByRole("checkbox"));
    await waitFor(() => assert.equal(stored.shopping[0]?.checked, true), { timeout: 3000 });
    assert.equal(stored.confirmed, true);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("reintenta la búsqueda de un ingrediente y permite asociar una alternativa", async () => {
  const previousFetch = globalThis.fetch;
  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, medicationRisk: "no", otherSafety: "no" };
  let revision = 1;
  let stored = { profiles: [profile, { ...profile, name: "B" }], products: [], recipes: [{ id: "r1", name: "Plato", meal: "Comida", approved: true, calories: 300, protein: 20, carbs: 30, fat: 10, ingredients: [{ name: "garbanzos", amount: 100, unit: "g", productOptions: [] }], rating: 3, notes: "" }], plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {} };
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") { stored = JSON.parse(init.body).state; return Response.json({ ok: true, revision: ++revision }); }
    if (url === "/api/workspace") return Response.json({ state: stored, revision });
    if (url === "/api/mercadona/search") return Response.json({ results: [{ query: "garbanzos", products: [
      { id: "p1", name: "Garbanzos cocidos", unit: "g", size: 500, price: 1, source: "Mercadona", warning: null, productUrl: null },
      { id: "p2", name: "Garbanzos secos", unit: "g", size: 1, price: 2, source: "Mercadona", warning: null, productUrl: null },
    ] }] });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Resolver pendientes" }));
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    assert.ok(await screen.findByText(/Se encontraron 2 alternativas/));
    fireEvent.click(screen.getByRole("button", { name: /Garbanzos cocidos/ }));
    assert.ok(await screen.findByText(/Producto Garbanzos cocidos asociado/));
    await waitFor(() => assert.equal(stored.recipes[0].ingredients[0].productId, "p1"));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("revisar una página importada permite usar sugerencias y aprobar el recetario", async () => {
  const previousFetch = globalThis.fetch;
  const profile = { name: "Persona", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  const page = { id: "page-1", documentId: "doc-1", filename: "Cocina.pdf", page: 1, method: "text", status: "pending", text: "ENSALADA DE LENTEJAS\nINGREDIENTES\n150 g lentejas cocidas\n1. Mezcla y sirve.\nINFORMACIÓN NUTRICIONAL\nCalorías: 300 kcal\nProteínas: 20 g\nCarbohidratos: 30 g\nGrasas: 10 g" };
  let stored = { profiles: [profile, { ...profile, name: "Persona 2" }], recipes: [{ id: "r1", sourceDraftId: "page-1", name: "Lentejas", meal: "Comida", calories: 300, protein: 20, carbs: 30, fat: 10, sodiumMg: 100, ingredients: [], rating: 3, notes: "", approved: true }], products: [], plan: [], shopping: [], confirmed: false, drafts: [page], approvedDocuments: {} };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      const payload = JSON.parse(init.body);
      assert.equal(payload.expectedRevision, revision);
      stored = payload.state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId: "00000000-0000-4000-8000-000000000001" }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    fireEvent.click(screen.getByRole("button", { name: /^Revisar .*Cocina\.pdf/ }));
    assert.ok(screen.getByRole("heading", { name: "Datos detectados" }));
    assert.ok(screen.getByText(/Este borrador antiguo no tiene un original privado/));
    fireEvent.click(screen.getByRole("button", { name: "Usar nombre" }));
    const form = screen.getByRole("heading", { name: "Nueva receta" }).closest('[data-slot="card"]');
    assert.equal(within(form).getByLabelText("Nombre").value, "ENSALADA DE LENTEJAS");
    clickTab("Archivos y progreso");
    fireEvent.click(screen.getByRole("button", { name: /^Completar revisión de Cocina\.pdf/ }));
    await waitFor(() => assert.equal(stored.drafts[0].status, "reviewed"), { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: /^Aprobar archivo/ }));
    await waitFor(() => assert.equal(stored.approvedDocuments["doc-1"], true), { timeout: 3000 });
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("el dashboard comunica los errores al añadir un producto o generar el menú", async () => {
  const previousFetch = globalThis.fetch;
  const p = { name: "A", age: 0, height: 0, weight: 0, sex: "", activity: 0, calories: 0, protein: 0, carbs: 0, fat: 0, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  const state = { profiles: [p, { ...p, name: "B" }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [] };
  globalThis.fetch = async (url) => {
    if (url === "/api/workspace") return new Response(JSON.stringify({ state, revision: 1 }), { status: 200 });
    if (url === "/api/optimize") return new Response(JSON.stringify({ error: "Completa los objetivos para generar el menú." }), { status: 422 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId: "00000000-0000-4000-8000-000000000001" }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: "Ajustes" })[0]);
    clickTab("Productos y despensa");
    fireEvent.click(screen.getByRole("button", { name: "Añadir producto" }));
    assert.ok(await screen.findByText(/nombre para el producto/i));
    fireEvent.click(screen.getAllByRole("button", { name: "Menú" })[0]);
    const generateBtn = screen.getByRole("button", { name: /Generar menú/ });
    assert.equal(generateBtn.disabled, true);
    assert.ok(screen.getByText(/Faltan los objetivos diarios/));
    assert.ok(screen.getByRole("button", { name: "Ir a Perfiles" }));
    assert.ok(screen.getByRole("button", { name: "Ir a Recetas" }));
    assert.ok(screen.getByText("Vuestra mesa está por preparar."));
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("un espacio sin inicializar no se sobrescribe automáticamente", async () => {
  const previousFetch = globalThis.fetch;
  const methods = [];
  globalThis.fetch = async (url, init = {}) => {
    methods.push(init.method || "GET");
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: null, revision: 0 }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId: "00000000-0000-4000-8000-000000000001" }));
    assert.ok(await screen.findByText(/pendiente de preparación/i));
    assert.deepEqual(methods, ["GET"]);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("importar un PDF guarda el original privado y permite revisar sus páginas", async () => {
  const previousFetch = globalThis.fetch;
  const previousCreate = URL.createObjectURL, previousRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => "blob:pdf-test";
  URL.revokeObjectURL = () => {};
  uploadedPaths = [];
  const p = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let stored = { profiles: [p, { ...p, name: "B" }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {} };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      const payload = JSON.parse(init.body);
      assert.equal(payload.expectedRevision, revision);
      stored = payload.state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    const householdId = "00000000-0000-4000-8000-000000000001";
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    const file = new dom.window.File(["%PDF-1.4"], "Cocina.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText(/Seleccionar.*PDF/), { target: { files: [file] } });
    assert.ok(await screen.findByText(/1 de 1 PDF listos para revisar/));
    assert.equal(stored.drafts.length, 1);
    assert.equal(stored.drafts[0].documentPath, `${householdId}/11111111-1111-4111-8111-111111111111.pdf`);
    assert.deepEqual(uploadedPaths, [stored.drafts[0].documentPath]);
    fireEvent.click(screen.getByRole("button", { name: /^Revisar .*Cocina\.pdf/ }));
    assert.ok(await screen.findByTitle("PDF original, página 1"));
    clickTab("Archivos y progreso");
    fireEvent.click(screen.getByRole("button", { name: /^Marcar como no receta Cocina\.pdf/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Confirmar descarte/ }));
    await waitFor(() => assert.equal(stored.drafts[0].status, "discarded"), { timeout: 3000 });
    fireEvent.click(screen.getByRole("button", { name: /^Reabrir/ }));
    await waitFor(() => assert.equal(stored.drafts[0].status, "pending"), { timeout: 3000 });
  } finally {
    globalThis.fetch = previousFetch;
    URL.createObjectURL = previousCreate;
    URL.revokeObjectURL = previousRevoke;
  }
});

test("importa varios PDF con trabajos visibles y mantiene cada original privado", async () => {
  const previousFetch = globalThis.fetch;
  uploadedPaths = [];
  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, medicationRisk: "no", otherSafety: "no" };
  let stored = { profiles: [profile, { ...profile, name: "B" }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {} };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      const payload = JSON.parse(init.body);
      assert.equal(payload.expectedRevision, revision);
      stored = payload.state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    const files = ["A.pdf", "B.pdf"].map((name) => new dom.window.File(["%PDF-1.4"], name, { type: "application/pdf" }));
    fireEvent.change(screen.getByLabelText(/Seleccionar.*PDF/), { target: { files } });
    assert.ok(await screen.findByText(/2 de 2 PDF listos para revisar/));
    assert.equal(stored.drafts.length, 2);
    assert.deepEqual(uploadedPaths, [
      `${householdId}/33333333-3333-4333-8333-333333333333.pdf`,
      `${householdId}/44444444-4444-4444-8444-444444444444.pdf`,
    ]);
    assert.equal(screen.getAllByText("Listo para revisar").length, 2);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("una página ya guardada abre su PDF privado tras recargar", async () => {
  const previousFetch = globalThis.fetch;
  const previousCreate = URL.createObjectURL, previousRevoke = URL.revokeObjectURL;
  URL.createObjectURL = () => "blob:pdf-reloaded";
  URL.revokeObjectURL = () => {};
  downloadedPaths = [];
  const householdId = "00000000-0000-4000-8000-000000000001";
  const documentId = "11111111-1111-4111-8111-111111111111";
  const p = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let stored = { profiles: [p, { ...p, name: "B" }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [{ id: "page-1", documentId, documentPath: `${householdId}/${documentId}.pdf`, filename: "Cocina.pdf", page: 1, status: "pending", method: "text", text: "ENSALADA\n100 g tomate\n1. Mezclar." }], approvedDocuments: {} };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      stored = JSON.parse(init.body).state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    fireEvent.click(screen.getByRole("button", { name: /^Revisar .*Cocina\.pdf/ }));
    assert.ok(await screen.findByTitle("PDF original, página 1"));
    assert.deepEqual(downloadedPaths, [`${householdId}/${documentId}.pdf`]);
  } finally {
    globalThis.fetch = previousFetch;
    URL.createObjectURL = previousCreate;
    URL.revokeObjectURL = previousRevoke;
  }
});

test("rechaza abrir un PDF guardado bajo una ruta de otro hogar", async () => {
  const previousFetch = globalThis.fetch;
  downloadedPaths = [];
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, medicationRisk: "no", otherSafety: "no" };
  const stored = { profiles: [profile, { ...profile, name: "B" }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [{ id: "page-1", documentId: "11111111-1111-4111-8111-111111111111", documentPath: "another-household/11111111-1111-4111-8111-111111111111.pdf", filename: "Cocina.pdf", page: 1, status: "pending", method: "text", text: "ENSALADA" }], approvedDocuments: {} };
  globalThis.fetch = async () => new Response(JSON.stringify({ state: stored, revision: 1 }), { status: 200 });
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId: "00000000-0000-4000-8000-000000000001" }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    fireEvent.click(screen.getByRole("button", { name: /^Revisar .*Cocina\.pdf/ }));
    assert.ok(await screen.findByText("La ruta del documento no corresponde al hogar actual."));
    assert.deepEqual(downloadedPaths, []);
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("muestra el fallo al abrir un PDF privado y termina el estado de carga", async () => {
  const previousFetch = globalThis.fetch;
  downloadFailure = true;
  const householdId = "00000000-0000-4000-8000-000000000001";
  const documentId = "11111111-1111-4111-8111-111111111111";
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, medicationRisk: "no", otherSafety: "no" };
  const stored = { profiles: [profile, { ...profile, name: "B" }], recipes: [], products: [], plan: [], shopping: [], confirmed: false, drafts: [{ id: "page-1", documentId, documentPath: `${householdId}/${documentId}.pdf`, filename: "Cocina.pdf", page: 1, status: "pending", method: "text", text: "ENSALADA" }], approvedDocuments: {} };
  globalThis.fetch = async () => new Response(JSON.stringify({ state: stored, revision: 1 }), { status: 200 });
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    clickTab("Archivos y progreso");
    fireEvent.click(screen.getByRole("button", { name: /^Revisar .*Cocina\.pdf/ }));
    assert.ok(await screen.findByText("No se pudo abrir el PDF privado."));
    assert.ok(screen.getByRole("button", { name: "Abrir PDF original" }).disabled === false);
  } finally {
    downloadFailure = false;
    globalThis.fetch = previousFetch;
  }
});

test("RecipesPanel deshabilita el botón de restablecer si no hay recetas ni borradores y lo habilita si los hay", () => {
  const recipe = { id: "", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [], rating: 3, notes: "", approved: false };
  const emptyData = { profiles: [], products: [], recipes: [], plan: [], shopping: [], confirmed: false, drafts: [] };
  const { rerender } = render(React.createElement(RecipesPanel, {
    data: emptyData,
    recipe,
    setRecipe: () => {},
    importing: false,
    importProgress: "",
    importJobs: [],
    uploadPdf: () => {},
    selectedDraft: null,
    setSelectedDraft: () => {},
    selectedPage: undefined,
    suggestions: null,
    preview: null,
    setPreview: () => {},
    openingDocument: null,
    openDocument: () => {},
    setMessage: () => {},
    setPageStatus: () => {},
    reviewDraft: () => {},
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    updateRecipe: () => {},
    chooseIngredientProduct: () => {},
    retryIngredientSearch: () => {},
    resetRecipes: () => {},
  }));
  const resetButton = screen.getByRole("button", { name: "Restablecer recetas" });
  assert.equal(resetButton.disabled, true);

  const dataWithDrafts = { ...emptyData, drafts: [{ id: "d1", filename: "test.pdf", page: 1, text: "receta" }] };
  rerender(React.createElement(RecipesPanel, {
    data: dataWithDrafts,
    recipe,
    setRecipe: () => {},
    importing: false,
    importProgress: "",
    importJobs: [],
    uploadPdf: () => {},
    selectedDraft: null,
    setSelectedDraft: () => {},
    selectedPage: undefined,
    suggestions: null,
    preview: null,
    setPreview: () => {},
    openingDocument: null,
    openDocument: () => {},
    setMessage: () => {},
    setPageStatus: () => {},
    reviewDraft: () => {},
    reviewConfirmed: false,
    setReviewConfirmed: () => {},
    addRecipe: () => {},
    updateRecipe: () => {},
    chooseIngredientProduct: () => {},
    retryIngredientSearch: () => {},
    resetRecipes: () => {},
  }));
  assert.equal(screen.getByRole("button", { name: "Restablecer recetas" }).disabled, false);
});

test("restablecer recetas en el dashboard elimina recetas y borradores tras confirmación", async () => {
  const previousFetch = globalThis.fetch;
  const previousConfirm = globalThis.window.confirm;
  removedPaths = [];
  const householdId = "00000000-0000-4000-8000-000000000001";
  const documentId = "11111111-1111-4111-8111-111111111111";
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, medicationRisk: "no", otherSafety: "no" };
  let stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [{ id: "p1", name: "Tomate", unit: "g", size: 500, price: 1.5, stock: 0, source: "Manual" }],
    recipes: [{ id: "r1", name: "Ensalada", meal: "Comida", calories: 200, protein: 5, carbs: 10, fat: 15, ingredients: [], rating: 3, notes: "", approved: true }],
    plan: [{ day: 0, meal: "Comida", recipeId: "r1", portions: [1, 1] }],
    shopping: [{ id: "p1", name: "Tomate", packages: 1, size: 500, unit: "g", price: 1.5, checked: false }],
    confirmed: true,
    drafts: [{ id: "d1", documentId, documentPath: `${householdId}/${documentId}.pdf`, filename: "Cocina.pdf", page: 1, status: "reviewed", method: "text", text: "ENSALADA" }],
    approvedDocuments: { [documentId]: true },
  };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      const payload = JSON.parse(init.body);
      stored = payload.state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };

  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    assert.ok(screen.getByText("Ensalada"));
    fireEvent.click(screen.getByRole("button", { name: "Restablecer recetas" }));
    const dialog = screen.getByRole("alertdialog");
    assert.ok(within(dialog).getByText(/1 receta guardada, 1 borrador importado/));
    const cancelBtn = within(dialog).getByRole("button", { name: "Cancelar" });
    fireEvent.click(cancelBtn);
    assert.equal(screen.queryByRole("alertdialog"), null);
    assert.equal(stored.recipes.length, 1);
    assert.equal(stored.drafts.length, 1);

    fireEvent.click(screen.getByRole("button", { name: "Restablecer recetas" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sí, restablecer" }));
    await waitFor(() => assert.equal(stored.recipes.length, 0), { timeout: 3000 });
    assert.equal(stored.drafts.length, 0);
    assert.deepEqual(stored.approvedDocuments, {});
    assert.equal(stored.plan.length, 0);
    assert.equal(stored.shopping.length, 0);
    assert.equal(stored.products.length, 1);
    assert.deepEqual(removedPaths, [`${householdId}/${documentId}.pdf`]);
    assert.ok(await screen.findByText("Se han restablecido los datos de recetas y borradores."));
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.window.confirm = previousConfirm;
  }
});

test("restablecer recetas no elimina archivos si falla el guardado en el servidor", async () => {
  const previousFetch = globalThis.fetch;
  const previousConfirm = globalThis.window.confirm;
  removedPaths = [];
  const householdId = "00000000-0000-4000-8000-000000000001";
  const documentId = "11111111-1111-4111-8111-111111111111";
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, medicationRisk: "no", otherSafety: "no" };
  const stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [],
    recipes: [{ id: "r1", name: "Ensalada", meal: "Comida", calories: 200, protein: 5, carbs: 10, fat: 15, ingredients: [], rating: 3, notes: "", approved: true }],
    plan: [],
    shopping: [],
    confirmed: false,
    drafts: [{ id: "d1", documentId, documentPath: `${householdId}/${documentId}.pdf`, filename: "Cocina.pdf", page: 1, status: "reviewed", method: "text", text: "ENSALADA" }],
    approvedDocuments: { [documentId]: true },
  };
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      return new Response(JSON.stringify({ error: "conflict" }), { status: 409 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision: 1 }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };

  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    assert.ok(screen.getByText("Ensalada"));
    fireEvent.click(screen.getByRole("button", { name: "Restablecer recetas" }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Sí, restablecer" }));
    await waitFor(() => assert.equal(removedPaths.length, 0), { timeout: 1000 });
    assert.equal(removedPaths.length, 0);
  } finally {
    globalThis.fetch = previousFetch;
    globalThis.window.confirm = previousConfirm;
  }
});

test("la interfaz simplificada oculta Descartar experimentos, filtra recetas y cambia semanas en el menú", () => {
  const meals = ["Desayuno", "Comida", "Cena", "Tentempié"];
  const recipes = [
    { id: "r1", name: "Tortilla de espinacas", meal: "Desayuno", approved: true, calories: 200, protein: 12, carbs: 4, fat: 12, sodiumMg: 300, rating: 4, ingredients: [], notes: "" },
    { id: "r2", name: "Lentejas estofadas", meal: "Comida", approved: true, calories: 380, protein: 22, carbs: 55, fat: 8, sodiumMg: 800, rating: 5, ingredients: [], notes: "" },
  ];
  const emptyRecipe = { id: "", name: "", meal: "Comida", calories: 0, protein: 0, carbs: 0, fat: 0, ingredients: [], rating: 3, notes: "", approved: false };
  const data = {
    profiles: [
      { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "" },
      { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50, restrictions: "" },
    ],
    products: [],
    recipes,
    plan: Array.from({ length: 14 }, (_, day) => meals.map((meal) => ({ day, meal, recipeId: "r1", portions: [1, 1] }))).flat(),
    shopping: [],
    confirmed: false,
    drafts: [{ id: "d1", filename: "Cocina.pdf", page: 1, text: "TORTILLA", status: "reviewed" }],
    approvedDocuments: {},
    planNotice: "Propuesta flexible lista.",
  };

  render(React.createElement(RecipesPanel, {
    data, recipe: emptyRecipe, setRecipe: () => {}, importing: false, importProgress: "", importJobs: [],
    uploadPdf: () => {}, selectedDraft: null, setSelectedDraft: () => {}, selectedPage: undefined,
    suggestions: null, preview: null, setPreview: () => {}, openingDocument: null, openDocument: () => {},
    setMessage: () => {}, setPageStatus: () => {}, reviewDraft: () => {}, reviewConfirmed: false,
    setReviewConfirmed: () => {}, addRecipe: () => {}, updateRecipe: () => {}, chooseIngredientProduct: () => {},
    retryIngredientSearch: () => {}, resetRecipes: () => {},
  }));
  assert.equal(screen.queryByRole("button", { name: "Descartar experimentos" }), null);
  fireEvent.click(screen.getByRole("button", { name: "Comida" }));
  assert.ok(screen.getByText("Lentejas estofadas"));
  assert.equal(screen.queryByText("Tortilla de espinacas"), null);
  fireEvent.change(screen.getByLabelText("Buscar receta"), { target: { value: "inexistente" } });
  assert.ok(screen.getByText("No hay recetas que coincidan con la búsqueda."));
  cleanup();

  render(React.createElement(MenuReview, { data, busy: false, stale: false, dirty: false, updateLock: () => {} }));
  assert.ok(screen.getByText("DÍA 01"));
  assert.equal(screen.queryByText("DÍA 08"), null);
  fireEvent.pointerDown(screen.getByRole("tab", { name: "Semana 2 (días 8–14)" }));
  fireEvent.click(screen.getByRole("tab", { name: "Semana 2 (días 8–14)" }));
  assert.ok(screen.getByText("DÍA 08"));
  assert.equal(screen.queryByText("DÍA 01"), null);
  fireEvent.pointerDown(screen.getByRole("tab", { name: "Los 14 días" }));
  fireEvent.click(screen.getByRole("tab", { name: "Los 14 días" }));
  assert.ok(screen.getByText("DÍA 01"));
  assert.ok(screen.getByText("DÍA 14"));
  cleanup();

  render(React.createElement(WellnessHome, { navigate: () => {}, data }));
  assert.ok(screen.getByText("Objetivos listos"));
  assert.ok(screen.getByText("2 recetas listas"));
  assert.ok(screen.getByText("Menú creado"));
});

test("mantiene la lista previa con cambios pendientes, permite descartarlos y cancelar el cálculo", () => {
  const meals = ["Desayuno", "Comida", "Cena", "Tentempié"];
  const data = {
    profiles: [
      { name: "A", calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "" },
      { name: "B", calories: 1500, protein: 75, carbs: 150, fat: 50, restrictions: "" },
    ],
    products: [],
    recipes: [{ id: "r1", name: "Tortilla", meal: "Desayuno", approved: true, calories: 200, protein: 12, carbs: 4, fat: 12, sodiumMg: 300, rating: 4, ingredients: [], notes: "" }],
    plan: Array.from({ length: 14 }, (_, day) => meals.map((meal) => ({ day, meal, recipeId: "r1", portions: [1, 1] }))).flat(),
    shopping: [{ id: "p1", name: "Huevos", packages: 2, size: 12, unit: "ud", price: 2.5, checked: false }],
    confirmed: false,
    drafts: [],
    approvedDocuments: {},
  };

  let discarded = false;
  render(React.createElement(MenuReview, {
    data, busy: false, stale: false, dirty: true, updateLock: () => {}, onDiscardPending: () => { discarded = true; },
  }));
  const tablist = screen.getByRole("tablist", { name: "Filtrar días del menú" });
  assert.equal(within(tablist).getByRole("tab", { name: "Semana 1 (días 1–7)" }).getAttribute("aria-selected"), "true");
  fireEvent.click(screen.getByRole("button", { name: "Descartar cambios" }));
  fireEvent.click(screen.getByRole("button", { name: "Sí, descartar" }));
  assert.equal(discarded, true);
  cleanup();

  render(React.createElement(ShoppingPanel, {
    data, stale: false, dirty: true, total: 5, onCheck: () => {}, onGoToMenu: () => {},
  }));
  assert.ok(screen.getByText(/Tenéis cambios pendientes en el menú/));
  assert.ok(screen.getByText("Huevos"));
  cleanup();

  let cancelled = false;
  render(React.createElement(MenuPlanningPanel, {
    data, ready: true, busy: true, calcStatus: "Resolviendo MILP…", calcSeconds: 7,
    onCancel: () => { cancelled = true; }, stale: false, dirty: false,
    onGenerate: () => {}, onUpdateOptions: () => {}, onUpdateLock: () => {}, onConfirm: () => {},
  }));
  assert.ok(screen.getByText(/Buscando la combinación más económica/));
  assert.ok(screen.getByText(/7 s/).getAttribute("aria-hidden") === "true");
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  assert.equal(cancelled, true);
});

test("soporta importación no bloqueante, edición/borrado individual, vitamina D única y aviso de alergias", () => {
  const emptyData = {
    profiles: [
      { name: "A", age: 35, height: 170, weight: 70, sex: "female", activity: 1.375, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "nueces" },
      { name: "B", age: 36, height: 180, weight: 80, sex: "male", activity: 1.375, calories: 2100, protein: 105, carbs: 210, fat: 70, restrictions: "" },
    ],
    products: [{ id: "p1", name: "Arroz", unit: "g", size: 1000, price: 2, stock: 500, source: "Manual" }],
    recipes: [{ id: "r1", name: "Arroz", meal: "Comida", approved: true, calories: 400, protein: 10, carbs: 80, fat: 4, sodiumMg: 100, rating: 4, ingredients: [], notes: "" }],
    plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {},
  };

  const layout = render(React.createElement(DashboardLayout, {
    email: "a@example.com", tab: "Recetas", onTabChange: () => {}, data: emptyData,
    downloadCurrent: () => {}, importing: true, persistingUpload: false, blocking: false, importProgress: "Procesando 1/2…",
  }, React.createElement("p", null, "Contenido visible")));
  assert.ok(screen.getByText("Procesando 1/2…"));
  assert.equal(layout.container.querySelector(".shell").hasAttribute("inert"), false);
  cleanup();

  let edited = null;
  let deletedRecipe = null;
  render(React.createElement(SavedRecipesList, {
    recipes: emptyData.recipes, update: () => {}, onEdit: (r) => { edited = r.id; }, onDelete: (r) => { deletedRecipe = r.id; },
  }));
  fireEvent.click(screen.getByRole("button", { name: "Editar Arroz" }));
  assert.equal(edited, "r1");
  fireEvent.click(screen.getByRole("button", { name: "Eliminar Arroz" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar eliminación de Arroz" }));
  assert.equal(deletedRecipe, "r1");
  cleanup();

  let deletedProduct = null;
  const prodUpdates = [];
  render(React.createElement(ProductsPanel, {
    products: emptyData.products, product: { id: "", name: "", unit: "g", size: 0, price: 0, stock: 0, source: "Manual" },
    setProduct: () => {}, query: "", setQuery: () => {}, busy: false, onLookup: () => {}, onAdd: () => {},
    onUpdate: (id, patch) => prodUpdates.push([id, patch]), onDelete: (p) => { deletedProduct = p.id; },
  }));
  const productCard = screen.getByText("Arroz").closest(".product-card");
  fireEvent.change(within(productCard).getByLabelText("Nombre"), { target: { value: "Arroz integral" } });
  fireEvent.click(within(productCard).getByRole("button", { name: "Eliminar producto Arroz" }));
  fireEvent.click(within(productCard).getByRole("button", { name: "Confirmar eliminación de Arroz" }));
  assert.equal(deletedProduct, "p1");
  assert.deepEqual(prodUpdates[0], ["p1", { name: "Arroz integral" }]);
  cleanup();

  const profileUpdates = [];
  render(React.createElement(Profiles, {
    profiles: emptyData.profiles, update: (i, patch) => profileUpdates.push([i, patch]),
  }));
  assert.equal(screen.queryAllByLabelText(/Mínimo vitamina d/i).length, 0);
  assert.equal(screen.getAllByLabelText("Mínimo estricto de vitamina D (µg/día)").length, 2);
  assert.ok(screen.getByText(/La generación del menú está bloqueada/));
  fireEvent.click(screen.getByRole("button", { name: "Borrar restricciones" }));
  fireEvent.click(screen.getByRole("button", { name: "Sí, borrar" }));
  assert.deepEqual(profileUpdates[0], [0, { restrictions: "" }]);
  cleanup();

  render(React.createElement(WellnessHome, { navigate: () => {}, data: emptyData }));
  assert.ok(screen.getByText("Restricciones bloquean el menú"));
});

test("dashboard edita y elimina una receta y un producto individualmente", async () => {
  const previousFetch = globalThis.fetch;
  const householdId = "00000000-0000-4000-8000-000000000001";
  const profile = { name: "A", age: 40, height: 170, weight: 80, sex: "female", activity: 1.2, calories: 1800, protein: 90, carbs: 180, fat: 60, restrictions: "", medicationRisk: "no", otherSafety: "no" };
  let stored = {
    profiles: [profile, { ...profile, name: "B" }],
    products: [{ id: "p1", name: "Tomate", unit: "g", size: 500, price: 1.5, stock: 0, source: "Manual" }],
    recipes: [{ id: "r1", name: "Ensalada", meal: "Comida", calories: 200, protein: 5, carbs: 10, fat: 15, sodiumMg: 80, ingredients: [{ name: "Tomate", unit: "g", amount: 100, productId: "p1" }], rating: 3, notes: "", approved: true }],
    plan: [], shopping: [], confirmed: false, drafts: [], approvedDocuments: {},
  };
  let revision = 1;
  globalThis.fetch = async (url, init = {}) => {
    if (url === "/api/workspace" && init.method === "PUT") {
      stored = JSON.parse(init.body).state;
      return new Response(JSON.stringify({ ok: true, revision: ++revision }), { status: 200 });
    }
    if (url === "/api/workspace") return new Response(JSON.stringify({ state: stored, revision }), { status: 200 });
    throw Error(`Petición inesperada: ${url}`);
  };
  try {
    render(React.createElement(Dashboard, { email: "user@example.com", householdId }));
    await screen.findByText(/Vuestra mesa,/);
    fireEvent.click(screen.getAllByRole("button", { name: /^Recetas/ })[0]);
    const card = screen.getByText("Ensalada").closest(".recipe-card");
    fireEvent.click(within(card).getByRole("button", { name: "Editar Ensalada" }));
    const form = screen.getByRole("heading", { name: "Editar receta" }).closest('[data-slot="card"]');
    fireEvent.change(within(form).getByLabelText("Nombre"), { target: { value: "Ensalada templada" } });
    fireEvent.click(within(form).getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => assert.equal(stored.recipes[0].name, "Ensalada templada"), { timeout: 3000 });
    const updatedCard = screen.getByText("Ensalada templada").closest(".recipe-card");
    fireEvent.click(within(updatedCard).getByRole("button", { name: "Eliminar Ensalada templada" }));
    fireEvent.click(within(updatedCard).getByRole("button", { name: "Confirmar eliminación de Ensalada templada" }));
    await waitFor(() => assert.equal(stored.recipes.length, 0), { timeout: 3000 });
    fireEvent.click(screen.getAllByRole("button", { name: "Ajustes" })[0]);
    clickTab("Productos y despensa");
    const prodCard = screen.getByText("Tomate").closest(".product-card");
    fireEvent.click(within(prodCard).getByRole("button", { name: "Eliminar producto Tomate" }));
    fireEvent.click(within(prodCard).getByRole("button", { name: "Confirmar eliminación de Tomate" }));
    await waitFor(() => assert.equal(stored.products.length, 0), { timeout: 3000 });
  } finally {
    globalThis.fetch = previousFetch;
  }
});
