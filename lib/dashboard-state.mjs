export function profileObjectivesComplete(profile) {
  return profile.calories > 0 && profile.protein > 0 && profile.carbs > 0 && profile.fat > 0;
}

export function withPlanLock(state, day, meal, recipeId) {
  const previousLocks = state.planLocks || [];
  const currentItem = (state.plan || []).find((item) => item.day === day && item.meal === meal);
  const existingLock = previousLocks.find((lock) => lock.day === day && lock.meal === meal);
  const sameAsPlan = recipeId !== null && currentItem?.recipeId === recipeId;
  const clearingMatchingPlan = recipeId === null && (!existingLock || existingLock.recipeId === currentItem?.recipeId);
  const changedPlan = !(sameAsPlan || clearingMatchingPlan);
  return {
    ...state,
    planLocks: [
      ...previousLocks.filter((lock) => lock.day !== day || lock.meal !== meal),
      ...(recipeId ? [{ day, meal, recipeId }] : []),
    ],
    planDirty: changedPlan ? true : Boolean(state.planDirty),
    confirmed: changedPlan ? false : Boolean(state.confirmed),
  };
}

export function clearPendingPlanLocks(state) {
  const plan = state.plan || [];
  const alignedLocks = (state.planLocks || []).filter((lock) => {
    const item = plan.find((entry) => entry.day === lock.day && entry.meal === lock.meal);
    return item?.recipeId === lock.recipeId;
  });
  return {
    ...state,
    planLocks: alignedLocks,
    planDirty: false,
  };
}

const NOTICE_TONE_RULES = [
  [/^cálculo cancelado|^comparación cancelada|^receta restaurada|^producto restaurado|^receta ".*" eliminada|^producto ".*" eliminado|^no se encontraron coincidencias|^aprobación del archivo retirada/i, "info"],
  [/^propuesta flexible|^menú flexible|^menú aproximado|^atención|^los datos cambiaron|^receta guardada\.\s*(revisa|revisad|no se pudo)|^receta guardada,\s*pero no se pudo/i, "warning"],
  [/^(no se |error|falló|errores:|0 de \d+ pdf|revisa|revisad|falta|indica|indicad|las alergias|una propuesta|completa|completad|confirma|confirmad|introduce|introducid|seleccionad)/i, "error"],
  [/^(se ha|menú generado|menú de 14 días|guardado|receta guardada|producto añadido|producto .* asociado|lista copiada|recetario aprobado|receta ".*"\s+actualizada|\d+\s+ingredientes? asociados?)/i, "success"],
];

export function inferNoticeTone(message) {
  const text = String(message || "").trim();
  const match = NOTICE_TONE_RULES.find(([pattern]) => pattern.test(text));
  return match ? match[1] : "info";
}

export function humanizeCalcStatus(raw) {
  const text = String(raw || "").trim();
  if (/flexible/i.test(text)) {
    return "No hubo opción exacta; buscando la mejor alternativa aproximada…";
  }
  if (/MILP|WASM|HiGHS|Resolviendo|Ejecutando/i.test(text)) {
    return "Buscando la combinación más económica que reutilice envases…";
  }
  return text || "Calculando el menú de 14 días…";
}

const PRIMARY_NAV_BY_TAB = {
  Inicio: "Inicio",
  Menú: "Menú",
  Compra: "Compra",
  Recetas: "Recetas",
  Biblioteca: "Recetas",
  Perfiles: "Ajustes",
  Productos: "Ajustes",
};

export function primaryNavForTab(tab) {
  return PRIMARY_NAV_BY_TAB[tab] || "Inicio";
}

export function uncheckedShoppingCount(shopping) {
  return (shopping || []).filter((item) => !item.checked).length;
}

export function withShoppingCheck(state, itemId, checked) {
  return {
    ...state,
    shopping: state.shopping.map((item) => item.id === itemId ? { ...item, checked } : item),
  };
}

function normalizeKey(name, unit) {
  return `${String(name || "").trim().toLocaleLowerCase("es")}|${unit || "g"}`;
}

function updateIngredientWithChoice(ingredient, chosen) {
  if (!chosen.id) {
    return {
      ...ingredient,
      productId: undefined,
      ignoredForMercadona: true,
    };
  }
  return {
    ...ingredient,
    productId: chosen.id,
    ignoredForMercadona: undefined,
    productOptions: undefined,
  };
}

function clearIgnoredIngredientFlag(ingredient) {
  return ingredient.ignoredForMercadona
    ? { ...ingredient, ignoredForMercadona: undefined }
    : ingredient;
}

export function restoreUnlinkedIngredients(state) {
  const recipes = (state.recipes || []).map((recipe) => ({
    ...recipe,
    ingredients: (recipe.ingredients || []).map(clearIgnoredIngredientFlag),
  }));
  return { ...state, recipes };
}

export function restoreSingleIngredient(state, recipeId, ingredientIndex) {
  const recipes = (state.recipes || []).map((recipe) => {
    if (recipe.id !== recipeId) return recipe;
    return {
      ...recipe,
      ingredients: (recipe.ingredients || []).map((ingredient, index) =>
        index === ingredientIndex ? clearIgnoredIngredientFlag(ingredient) : ingredient,
      ),
    };
  });
  return { ...state, recipes };
}

export function restoreMatchingIngredient(state, name, unit) {
  const targetKey = normalizeKey(name, unit);
  const recipes = (state.recipes || []).map((recipe) => ({
    ...recipe,
    ingredients: (recipe.ingredients || []).map((ingredient) =>
      normalizeKey(ingredient.name, ingredient.unit) === targetKey
        ? clearIgnoredIngredientFlag(ingredient)
        : ingredient,
    ),
  }));
  return { ...state, recipes };
}

function updateRecipeIngredients(saved, targetKey, chosen) {
  return saved.ingredients.map((ingredient) => {
    const key = normalizeKey(ingredient.name, ingredient.unit);
    return key === targetKey ? updateIngredientWithChoice(ingredient, chosen) : ingredient;
  });
}

export function updateChosenIngredient(selectedRecipe, ingredientIndex, chosen, state) {
  const target = selectedRecipe?.ingredients?.[ingredientIndex];
  const targetKey = target ? normalizeKey(target.name, target.unit) : null;
  const recipes = state.recipes.map((saved) => ({
    ...saved,
    ingredients: updateRecipeIngredients(saved, targetKey, chosen),
  }));
  const hasProduct = !chosen.id || state.products.some((product) => product.id === chosen.id);
  const products = hasProduct ? state.products : [...state.products, chosen];
  return { ...state, recipes, products };
}

export function applyChosenIngredientBatch(assignments, state) {
  let next = state;
  for (const item of assignments || []) {
    next = updateChosenIngredient(item.recipe, item.ingredientIndex, item.chosen, next);
  }
  return next;
}

export function pdfFailureMessages(results, files, batchFailure) {
  const failures = [];
  for (let index = 0; index < results.length; index += 1) {
    const result = results[index];
    if (result.status !== "rejected") continue;
    const reason = result.reason instanceof Error ? result.reason.message : "error desconocido";
    failures.push(`${files[index].name}: ${reason}`);
  }
  if (batchFailure) failures.push(batchFailure);
  return failures;
}

export function collectDraftDocumentPaths(drafts) {
  return [
    ...new Set(
      (drafts || [])
        .map((d) => d?.documentPath)
        .filter((p) => Boolean(p)),
    ),
  ];
}

export function resetRecipesState(state) {
  return {
    ...state,
    recipes: [],
    drafts: [],
    approvedDocuments: {},
    planLocks: [],
    plan: [],
    shopping: [],
    confirmed: false,
    planBasis: undefined,
    planNotice: undefined,
    planDirty: false,
    leftovers: [],
  };
}

export function removeRecipeById(state, recipeId) {
  const recipes = (state.recipes || []).filter((r) => r.id !== recipeId);
  const planLocks = (state.planLocks || []).filter((lock) => lock.recipeId !== recipeId);
  const usedInPlan = (state.plan || []).some((item) => item.recipeId === recipeId);
  return {
    ...state,
    recipes,
    planLocks,
    planDirty: usedInPlan ? true : Boolean(state.planDirty),
    confirmed: usedInPlan ? false : Boolean(state.confirmed),
  };
}

function detachProductFromIngredient(ingredient, productId) {
  return ingredient.productId === productId
    ? { ...ingredient, productId: undefined }
    : ingredient;
}

export function removeProductById(state, productId) {
  const products = (state.products || []).filter((p) => p.id !== productId);
  const recipes = (state.recipes || []).map((recipe) => ({
    ...recipe,
    ingredients: (recipe.ingredients || []).map((ingredient) =>
      detachProductFromIngredient(ingredient, productId),
    ),
  }));
  return { ...state, products, recipes };
}

export function updateFullRecipe(state, updatedRecipe) {
  const recipes = (state.recipes || []).map((item) =>
    item.id === updatedRecipe.id ? { ...updatedRecipe, approved: true } : item,
  );
  return { ...state, recipes };
}

function sameLockSlot(first, second) {
  return first.day === second.day && first.meal === second.meal;
}

function mergeRestoredLocks(currentLocks, prevLocks, recipeId) {
  const base = currentLocks || [];
  const toRestore = (prevLocks || []).filter(
    (lock) => lock.recipeId === recipeId && !base.some((existing) => sameLockSlot(existing, lock)),
  );
  return [...base, ...toRestore];
}

function hasPlanLockDiff(plan, planLocks) {
  const entries = plan || [];
  return (planLocks || []).some((lock) => {
    const match = entries.find((item) => item.day === lock.day && item.meal === lock.meal);
    return match?.recipeId !== lock.recipeId;
  });
}

function shouldRestorePlanFlags(state, restoredLocks, prevPlanFlags) {
  if (!prevPlanFlags) return false;
  if (prevPlanFlags.postDeleteLocksKey === undefined) return true;
  if (JSON.stringify(state.planLocks || []) !== prevPlanFlags.postDeleteLocksKey) return false;
  return !hasPlanLockDiff(state.plan, restoredLocks);
}

export function restoreDeletedRecipe(state, deletedRecipe, prevLocks = [], prevPlanFlags) {
  if (!deletedRecipe) return state;
  const existing = state.recipes || [];
  const alreadyPresent = existing.some((item) => item.id === deletedRecipe.id);
  const recipes = alreadyPresent ? existing : [...existing, deletedRecipe];
  const planLocks = mergeRestoredLocks(state.planLocks, prevLocks, deletedRecipe.id);
  const canRestore = shouldRestorePlanFlags(state, planLocks, prevPlanFlags);
  return {
    ...state,
    recipes,
    planLocks,
    planDirty: canRestore ? Boolean(prevPlanFlags.planDirty) : Boolean(state.planDirty),
    confirmed: canRestore ? Boolean(prevPlanFlags.confirmed) : Boolean(state.confirmed),
  };
}

function reattachProductLinks(recipe, productId, linkSet) {
  return (recipe.ingredients || []).map((ingredient, index) => {
    if (!linkSet.has(`${recipe.id}|${index}`) || ingredient.productId) return ingredient;
    return { ...ingredient, productId };
  });
}

export function restoreDeletedProduct(state, deletedProduct, affectedLinks = []) {
  if (!deletedProduct) return state;
  const existing = state.products || [];
  const alreadyPresent = existing.some((item) => item.id === deletedProduct.id);
  const products = alreadyPresent ? existing : [...existing, deletedProduct];
  const linkSet = new Set((affectedLinks || []).map((link) => `${link.recipeId}|${link.ingredientIndex}`));
  const recipeIds = new Set((affectedLinks || []).map((link) => link.recipeId));
  const recipes = (state.recipes || []).map((recipe) => {
    if (!recipeIds.has(recipe.id)) return recipe;
    return {
      ...recipe,
      ingredients: reattachProductLinks(recipe, deletedProduct.id, linkSet),
    };
  });
  return { ...state, products, recipes };
}

