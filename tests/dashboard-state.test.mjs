import test from "node:test";
import assert from "node:assert/strict";
import {
  clearPendingPlanLocks,
  collectDraftDocumentPaths,
  humanizeCalcStatus,
  inferNoticeTone,
  pdfFailureMessages,
  primaryNavForTab,
  profileObjectivesComplete,
  removeProductById,
  removeRecipeById,
  resetRecipesState,
  uncheckedShoppingCount,
  updateChosenIngredient,
  updateFullRecipe,
  withPlanLock,
  withShoppingCheck,
} from "../lib/dashboard-state.mjs";

test("exige los cuatro objetivos para habilitar la generación del menú", () => {
  const complete = { calories: 1800, protein: 90, carbs: 180, fat: 60 };
  assert.equal(profileObjectivesComplete(complete), true);
  assert.equal(profileObjectivesComplete({ ...complete, fat: 0 }), false);
});

test("reemplaza o quita la fijación de una comida sin alterar el estado previo", () => {
  const state = { plan: [{ day: 1, meal: "Cena", recipeId: "old" }], planLocks: [{ day: 1, meal: "Cena", recipeId: "old" }], confirmed: true, planDirty: false };
  const unchangedLock = withPlanLock(state, 1, "Cena", "old");
  assert.equal(unchangedLock.confirmed, true);
  assert.equal(unchangedLock.planDirty, false);
  const clearedSame = withPlanLock(unchangedLock, 1, "Cena", null);
  assert.deepEqual(clearedSame.planLocks, []);
  assert.equal(clearedSame.confirmed, true);
  assert.equal(clearedSame.planDirty, false);
  const updated = withPlanLock(state, 1, "Cena", "new");
  assert.deepEqual(updated.planLocks, [{ day: 1, meal: "Cena", recipeId: "new" }]);
  assert.equal(updated.confirmed, false);
  assert.equal(updated.planDirty, true);
  assert.equal(state.planLocks[0].recipeId, "old");
  assert.deepEqual(withPlanLock(updated, 1, "Cena", null).planLocks, []);
  const discarded = clearPendingPlanLocks(updated);
  assert.deepEqual(discarded.planLocks, []);
  assert.equal(discarded.planDirty, false);
});

test("clasifica el tono semántico de los avisos", () => {
  assert.equal(inferNoticeTone("No se pudo guardar."), "error");
  assert.equal(inferNoticeTone("Cálculo cancelado."), "info");
  assert.equal(inferNoticeTone("Propuesta flexible aplicada."), "warning");
  assert.equal(inferNoticeTone("Menú de 14 días generado."), "success");
  assert.equal(inferNoticeTone("Guardando cambios."), "info");
  assert.match(humanizeCalcStatus("Ejecutando MILP estricto (WASM)"), /envases/);
  assert.match(humanizeCalcStatus("Buscando plan flexible"), /alternativa aproximada/);
  assert.equal(humanizeCalcStatus("Ajustando porciones"), "Ajustando porciones");
  assert.equal(primaryNavForTab("Biblioteca"), "Recetas");
  assert.equal(primaryNavForTab("Productos"), "Ajustes");
  assert.equal(primaryNavForTab("Compra"), "Compra");
  assert.equal(uncheckedShoppingCount([{ checked: true }, { checked: false }, { checked: false }]), 2);
});

test("actualiza el checkbox de compra preservando el resto de productos", () => {
  const state = { shopping: [{ id: "a", checked: false }, { id: "b", checked: false }] };
  const updated = withShoppingCheck(state, "a", true);
  assert.deepEqual(updated.shopping, [{ id: "a", checked: true }, { id: "b", checked: false }]);
  assert.equal(state.shopping[0].checked, false);
});

test("asocia o deja sin asociar un ingrediente y conserva productos existentes", () => {
  const recipe = { id: "r1", ingredients: [{ name: "tomate", productOptions: [{ id: "p1" }] }] };
  const recipe2 = { id: "r2", ingredients: [{ name: "Tomate", unit: "g", productOptions: [{ id: "p1" }] }] };
  const state = { recipes: [recipe, recipe2], products: [{ id: "old" }] };
  const chosen = { id: "new", name: "Tomate", unit: "g", size: 500, price: 1, stock: 0, source: "Mercadona" };
  const linked = updateChosenIngredient(recipe, 0, chosen, state);
  assert.equal(linked.recipes[0].ingredients[0].productId, "new");
  assert.equal(linked.recipes[1].ingredients[0].productId, "new");
  assert.equal(linked.products.length, 2);
  const unlinked = updateChosenIngredient(recipe, 0, { ...chosen, id: "" }, state);
  assert.equal(unlinked.recipes[0].ingredients[0].productId, undefined);
  assert.equal(unlinked.recipes[1].ingredients[0].productId, undefined);
  assert.equal(unlinked.products.length, 1);
  assert.deepEqual(state.recipes[0].ingredients[0].productOptions, [{ id: "p1" }]);
});

test("resume errores de OCR y de guardado sin duplicarlos", () => {
  const results = [
    { status: "fulfilled", value: {} },
    { status: "rejected", reason: new Error("OCR falló") },
    { status: "rejected", reason: "sin detalle" },
  ];
  const failures = pdfFailureMessages(results, [{ name: "A.pdf" }, { name: "B.pdf" }, { name: "C.pdf" }], "No se guardó el lote.");
  assert.deepEqual(failures, ["B.pdf: OCR falló", "C.pdf: error desconocido", "No se guardó el lote."]);
});

test("restablece recetas, borradores, documentos aprobados y planes conservando perfiles y productos", () => {
  const profile = { name: "P1", calories: 2000, protein: 100, carbs: 200, fat: 70 };
  const product = { id: "prod1", name: "Aceite", unit: "ml", size: 1000, price: 5, stock: 1, source: "Manual" };
  const state = {
    profiles: [profile, { ...profile, name: "P2" }],
    products: [product],
    recipes: [{ id: "r1", name: "Ensalada", meal: "Comida", calories: 200, protein: 5, carbs: 10, fat: 15, ingredients: [], rating: 3, notes: "", approved: true }],
    drafts: [{ id: "d1", filename: "recetas.pdf", page: 1, text: "receta" }],
    approvedDocuments: { "doc-1": true },
    planLocks: [{ day: 0, meal: "Comida", recipeId: "r1" }],
    plan: [{ day: 0, meal: "Comida", recipeId: "r1", portions: [1, 1] }],
    shopping: [{ id: "s1", name: "Tomate", packages: 1, size: 500, unit: "g", price: 2, checked: false }],
    confirmed: true,
    planBasis: "snap",
    planDirty: false,
    leftovers: [{ id: "prod1", name: "Aceite", unit: "ml", stock: 1, purchased: 0, used: 10, remaining: 990, expiredStock: 0 }],
  };
  const reset = resetRecipesState(state);
  assert.equal(reset.recipes.length, 0);
  assert.equal(reset.drafts.length, 0);
  assert.deepEqual(reset.approvedDocuments, {});
  assert.equal(reset.planLocks.length, 0);
  assert.equal(reset.plan.length, 0);
  assert.equal(reset.shopping.length, 0);
  assert.equal(reset.confirmed, false);
  assert.equal(reset.planBasis, undefined);
  assert.equal(reset.planDirty, false);
  assert.equal(reset.products.length, 1);
  assert.equal(reset.profiles.length, 2);
});

test("collectDraftDocumentPaths extrae y deduplica rutas de documentos válidas", () => {
  assert.deepEqual(collectDraftDocumentPaths(undefined), []);
  assert.deepEqual(collectDraftDocumentPaths([]), []);
  assert.deepEqual(
    collectDraftDocumentPaths([
      { documentPath: "h1/doc1.pdf" },
      { documentPath: "h1/doc1.pdf" },
      { documentPath: undefined },
      { documentPath: "" },
      null,
      { documentPath: "h1/doc2.pdf" },
    ]),
    ["h1/doc1.pdf", "h1/doc2.pdf"],
  );
});

test("edita o elimina recetas y productos individuales preservando integridad", () => {
  const state = {
    products: [{ id: "p1", name: "Arroz" }, { id: "p2", name: "Sal" }],
    recipes: [
      { id: "r1", name: "Arroz con sal", approved: true, ingredients: [{ name: "Arroz", productId: "p1" }, { name: "Sal", productId: "p2" }] },
      { id: "r2", name: "Sopa", approved: true, ingredients: [{ name: "Sal", productId: "p2" }] },
    ],
    plan: [{ day: 0, meal: "Comida", recipeId: "r1", portions: [1, 1] }],
    planLocks: [{ day: 0, meal: "Comida", recipeId: "r1" }, { day: 1, meal: "Cena", recipeId: "r2" }],
    planDirty: false,
    confirmed: true,
  };
  const updated = updateFullRecipe(state, { ...state.recipes[0], name: "Arroz mejorado", approved: false });
  assert.equal(updated.recipes[0].name, "Arroz mejorado");
  assert.equal(updated.recipes[0].approved, true);

  const removedUnused = removeRecipeById(state, "r2");
  assert.equal(removedUnused.recipes.length, 1);
  assert.equal(removedUnused.planLocks.length, 1);
  assert.equal(removedUnused.planDirty, false);
  assert.equal(removedUnused.confirmed, true);

  const removedUsed = removeRecipeById(state, "r1");
  assert.equal(removedUsed.recipes.length, 1);
  assert.equal(removedUsed.planDirty, true);
  assert.equal(removedUsed.confirmed, false);

  const removedProduct = removeProductById(state, "p1");
  assert.deepEqual(removedProduct.products.map((p) => p.id), ["p2"]);
  assert.equal(removedProduct.recipes[0].ingredients[0].productId, undefined);
  assert.equal(removedProduct.recipes[0].ingredients[1].productId, "p2");
});
