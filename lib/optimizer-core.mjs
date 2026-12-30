import { recommendationBasis, recommendGoals } from "./profile-estimates.mjs";
import { nutrients, foodGroups } from "./nutrients.mjs";

const meals = ["Desayuno", "Comida", "Cena", "Tentempié"];
const MACRO_KEYS = ["calories", "protein", "carbs", "fat"];
const DAYS = 14;
const DEFAULT_TIME_LIMIT = 8;
const INFEASIBLE_MESSAGE =
  "No se ha encontrado un menú que cumpla todos los objetivos. Revisa los objetivos nutricionales, límites de repetición, grupos, recetas fijadas y fechas de la despensa. Prueba a ajustar los valores elegidos; no se han relajado automáticamente.";

function validVariableValue(name, model, value) {
  if (!Number.isFinite(value) || value < -1e-6) return false;
  const integer = name in model.ints || name in model.binaries;
  if (integer && Math.abs(value - Math.round(value)) > 1e-6) return false;
  return !(name in model.binaries) || value <= 1 + 1e-6;
}

function addColumnToTotals(model, name, value, totals) {
  for (const [key, coefficient] of Object.entries(model.variables[name])) {
    if (key !== "cost" && key in totals) totals[key] += value * coefficient;
  }
}

function calculateConstraintTotals(model, names, aliases, columns) {
  const totals = Object.fromEntries(Object.keys(model.constraints).map((key) => [key, 0]));
  for (const name of names) {
    const value = columns[aliases[name]]?.Primal;
    if (!validVariableValue(name, model, value)) return null;
    addColumnToTotals(model, name, value, totals);
  }
  return totals;
}

function boundContains(value, bound, lower) {
  const tolerance = 1e-6 * Math.max(1, Math.abs(bound));
  return lower ? value >= bound - tolerance : value <= bound + tolerance;
}

function constraintContains(value, bounds) {
  if (bounds.equal !== undefined && !boundContains(value, bounds.equal, true)) return false;
  if (bounds.equal !== undefined && !boundContains(value, bounds.equal, false)) return false;
  if (bounds.min !== undefined && !boundContains(value, bounds.min, true)) return false;
  return bounds.max === undefined || boundContains(value, bounds.max, false);
}

function constraintsContainTotals(model, totals) {
  for (const [name, bounds] of Object.entries(model.constraints)) {
    if (!constraintContains(totals[name], bounds)) return false;
  }
  return true;
}

export function isFeasibleSolution(model, names, aliases, columns) {
  if (!columns) return false;
  const totals = calculateConstraintTotals(model, names, aliases, columns);
  return totals !== null && constraintsContainTotals(model, totals);
}

function validateInputShape(profiles, recipes, products) {
  if (
    !Array.isArray(profiles) ||
    profiles.length !== 2 ||
    !Array.isArray(recipes) ||
    !Array.isArray(products)
  ) {
    throw new Error("Se necesitan dos perfiles, recetas y productos.");
  }
}

function hasValidProduct(product, ids) {
  return Boolean(
    product &&
      typeof product.id === "string" &&
      product.id &&
      !ids.has(product.id) &&
      Number.isFinite(product.size) &&
      product.size > 0 &&
      Number.isFinite(product.stock) &&
      product.stock >= 0 &&
      Number.isFinite(product.price) &&
      product.price >= 0,
  );
}

function validateProducts(products) {
  const ids = new Set();
  for (const product of products) {
    if (!hasValidProduct(product, ids)) {
      throw new Error("Revisa los productos: identificadores únicos, tamaño positivo, precio y existencias no negativos.");
    }
    ids.add(product.id);
  }
}

function validateRecipes(recipes) {
  const ids = new Set();
  for (const recipe of recipes) {
    if (!recipe || typeof recipe.id !== "string" || !recipe.id || ids.has(recipe.id)) {
      throw new Error("Revisa que cada receta tenga un identificador único.");
    }
    ids.add(recipe.id);
  }
}

function hasAvailableIngredient(ingredient, productIds) {
  return Number.isFinite(ingredient.amount) && ingredient.amount > 0 && productIds.has(ingredient.productId);
}

function recipeHasIngredients(recipe, productIds) {
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) return false;
  return recipe.ingredients.every((ingredient) => hasAvailableIngredient(ingredient, productIds));
}

function recipeHasPositiveMacros(recipe) {
  if (!Number.isFinite(recipe?.calories) || recipe.calories <= 0) return false;
  const nonNegative = ["protein", "carbs", "fat"].every(
    (key) => Number.isFinite(recipe[key]) && recipe[key] >= 0,
  );
  const macroSum = (recipe.protein || 0) + (recipe.carbs || 0) + (recipe.fat || 0);
  return nonNegative && macroSum > 0;
}

function isCompleteRecipe(recipe, productIds) {
  return recipe.approved && meals.includes(recipe.meal) && recipeHasPositiveMacros(recipe) && recipeHasIngredients(recipe, productIds);
}

function completeRecipes(recipes, productIds) {
  return recipes.filter((recipe) => isCompleteRecipe(recipe, productIds));
}

function validateProfileGoals(profiles) {
  for (const profile of profiles) {
    for (const key of MACRO_KEYS) {
      if (!Number.isFinite(profile[key]) || profile[key] <= 0) {
        throw new Error("Introduce objetivos positivos para ambas personas.");
      }
    }
  }
}

function hasStaleRecommendation(profile) {
  return profile.objectiveSource === "suggested" &&
    (profile.recommendationBasis !== recommendationBasis(profile) || !recommendGoals(profile).proposal);
}

function validateProfiles(profiles) {
  if (profiles.some(hasStaleRecommendation)) {
    throw new Error("Una propuesta nutricional ya no corresponde al perfil. Revisa y confirma los objetivos antes de generar el menú.");
  }
  if (profiles.some((profile) => profile.restrictions && profile.restrictions.trim())) {
    throw new Error("Las alergias y restricciones todavía no se pueden verificar automáticamente. No generes un plan hasta que estén soportadas y revisadas.");
  }
  validateProfileGoals(profiles);
}

function collectActiveNutrients(profiles) {
  const active = [];
  for (const nutrient of nutrients) {
    for (let person = 0; person < profiles.length; person++) {
      const value = profiles[person].nutritionGoals?.[nutrient.goal];
      if (value === undefined || value === null) continue;
      if (!Number.isFinite(value) || value < 0) {
        throw new Error("El objetivo de " + nutrient.label + " debe ser un número no negativo.");
      }
      active.push({ n: nutrient, person, value });
    }
  }
  return active;
}

function validateMaxRecipeRepetitions(value) {
  if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > DAYS)) {
    throw new Error("El máximo de repeticiones debe estar entre 1 y 14.");
  }
}

function validateGroupGoal(group, value) {
  return foodGroups.some((item) => item.key === group) &&
    Number.isInteger(value) && value >= 0 && value <= 28;
}

function validateGroupGoals(groupGoals) {
  if (!groupGoals || typeof groupGoals !== "object" || Array.isArray(groupGoals)) {
    throw new Error("Los objetivos de grupos no son válidos.");
  }
  for (const [group, value] of Object.entries(groupGoals)) {
    if (!validateGroupGoal(group, value)) {
      throw new Error("Los mínimos semanales de grupos deben estar entre 0 y 28.");
    }
  }
}

function validateOptimizationOptions(options) {
  validateMaxRecipeRepetitions(options.maxRecipeRepetitions);
  const groupGoals = options.categoryMinimums || {};
  validateGroupGoals(groupGoals);
  return groupGoals;
}

function dateValue(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const millis = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(millis) && new Date(millis).toISOString().slice(0, 10) === value ? millis : null;
}

function usableDaysForProduct(product, start) {
  if (!product.expiresOn) return DAYS;
  const expiration = dateValue(product.expiresOn);
  if (start === null || expiration === null) {
    throw new Error("Indica una fecha de inicio válida y revisa las fechas de caducidad de la despensa.");
  }
  return Math.max(0, Math.min(DAYS, Math.floor((expiration - start) / 86400000) + 1));
}

function calculateUsableDays(products, startDate) {
  const start = dateValue(startDate);
  const usableDays = {};
  for (const product of products) usableDays[product.id] = usableDaysForProduct(product, start);
  return usableDays;
}

function isNutritionallyComplete(recipe, activeNutrients) {
  return Number.isFinite(recipe.sodiumMg) && recipe.sodiumMg >= 0 &&
    activeNutrients.every((nutrient) => Number.isFinite(recipe[nutrient.key]) && recipe[nutrient.key] >= 0);
}

function missingNutrients(choices, activeNutrients) {
  const sodiumMissing = choices.some((recipe) => !Number.isFinite(recipe.sodiumMg) || recipe.sodiumMg < 0);
  const otherMissing = activeNutrients
    .filter((nutrient) => choices.some((recipe) => !Number.isFinite(recipe[nutrient.key]) || recipe[nutrient.key] < 0))
    .map((nutrient) => nutrient.label.toLowerCase());
  return [...(sodiumMissing ? ["sodio por ración"] : []), ...otherMissing];
}

function assertCompleteMeals(recipes) {
  for (const meal of meals) {
    if (!recipes.some((recipe) => recipe.meal === meal)) {
      throw new Error("Falta al menos una receta revisada y completa para " + meal + ".");
    }
  }
}

function validRecipes(complete, activeNutrients) {
  const valid = complete.filter((recipe) => isNutritionallyComplete(recipe, activeNutrients));
  for (const meal of meals) {
    if (valid.some((recipe) => recipe.meal === meal)) continue;
    const choices = complete.filter((recipe) => recipe.meal === meal);
    const missing = missingNutrients(choices, activeNutrients);
    throw new Error(
      "Falta una receta de " + meal + " con datos revisados de sodio por ración y de todos los nutrientes con objetivos activos" +
      (missing.length ? ": " + missing.join(", ") : "") + ". Los valores desconocidos no se consideran cero.",
    );
  }
  return valid;
}

function isValidLock(lock, valid) {
  return Boolean(lock && Number.isInteger(lock.day) && lock.day >= 0 && lock.day < DAYS &&
    meals.includes(lock.meal) && typeof lock.recipeId === "string" &&
    valid.some((recipe) => recipe.id === lock.recipeId && recipe.meal === lock.meal));
}

function validateLocks(locks, valid) {
  if (!Array.isArray(locks) || locks.length > 56) throw new Error("Las recetas fijadas no son válidas.");
  const seen = new Set();
  for (const lock of locks) {
    if (!isValidLock(lock, valid)) {
      throw new Error("Una receta fijada ya no está disponible o no corresponde a esa comida. Revísala antes de recalcular.");
    }
    const key = lock.day + "_" + lock.meal;
    if (seen.has(key)) throw new Error("Hay más de una receta fijada para una misma comida.");
    seen.add(key);
  }
}

function prepareOptimization(data) {
  const { profiles, recipes, products } = data;
  validateInputShape(profiles, recipes, products);
  validateProducts(products);
  validateRecipes(recipes);
  validateProfiles(profiles);
  const productIds = new Set(products.map((product) => product.id));
  const complete = completeRecipes(recipes, productIds);
  assertCompleteMeals(complete);
  const active = collectActiveNutrients(profiles);
  const activeNutrients = nutrients.filter((nutrient) => active.some((item) => item.n.key === nutrient.key));
  const options = data.optimizationOptions || {};
  const groupGoals = validateOptimizationOptions(options);
  const usableDays = calculateUsableDays(products, options.startDate);
  const valid = validRecipes(complete, activeNutrients);
  const locks = data.locks ?? [];
  validateLocks(locks, valid);
  return { profiles, recipes: valid, products, locks, active, activeNutrients, options, groupGoals, usableDays };
}

function metricBoundsForRecipes(candidates, key) {
  let min = Infinity;
  let max = -Infinity;
  for (const recipe of candidates) {
    const value = recipe[key];
    if (value * 0.5 < min) min = value * 0.5;
    if (value * 2 > max) max = value * 2;
  }
  return { min, max };
}

function otherMealsBounds(boundsByMeal, meal, key) {
  let min = 0;
  let max = 0;
  for (const other of meals) {
    if (other === meal) continue;
    min += boundsByMeal[other][key].min;
    max += boundsByMeal[other][key].max;
  }
  return { min, max };
}

function recipeSatisfiesPersonDay(recipe, boundsByMeal, profile, active, person) {
  for (const key of MACRO_KEYS) {
    const rest = otherMealsBounds(boundsByMeal, recipe.meal, key);
    const min = recipe[key] * 0.5 + rest.min;
    const max = recipe[key] * 2 + rest.max;
    if (max < profile[key] * 0.9 - 1e-6 || min > profile[key] * 1.1 + 1e-6) return false;
  }
  for (const nutrient of active) {
    if (nutrient.person !== person) continue;
    const key = nutrient.n.key;
    const rest = otherMealsBounds(boundsByMeal, recipe.meal, key);
    const min = recipe[key] * 0.5 + rest.min;
    const max = recipe[key] * 2 + rest.max;
    if (nutrient.n.direction === "min" && max < nutrient.value - 1e-6) return false;
    if (nutrient.n.direction === "max" && min > nutrient.value + 1e-6) return false;
  }
  return true;
}

function filterDayCompatibleRecipes(context) {
  const keys = [...MACRO_KEYS, ...context.activeNutrients.map((item) => item.key)];
  const boundsByMeal = Object.fromEntries(
    meals.map((meal) => {
      const pool = context.recipes.filter((recipe) => recipe.meal === meal);
      return [meal, Object.fromEntries(keys.map((key) => [key, metricBoundsForRecipes(pool, key)]))];
    }),
  );
  const lockedIds = new Set(context.locks.map((lock) => lock.recipeId));
  const recipes = context.recipes.filter((recipe) =>
    lockedIds.has(recipe.id) ||
    [0, 1].every((person) =>
      recipeSatisfiesPersonDay(recipe, boundsByMeal, context.profiles[person], context.active, person),
    ),
  );
  for (const meal of meals) {
    if (!recipes.some((recipe) => recipe.meal === meal)) throw new Error(INFEASIBLE_MESSAGE);
  }
  return { ...context, recipes };
}

function dayIntervalForMetric(dayLocks, byMeal, recipeMap, key) {
  let min = 0;
  let max = 0;
  for (const meal of meals) {
    const lock = dayLocks.find((item) => item.meal === meal);
    const pool = lock ? [recipeMap.get(lock.recipeId)] : byMeal[meal];
    const bounds = metricBoundsForRecipes(pool, key);
    min += bounds.min;
    max += bounds.max;
  }
  return { min, max };
}

function checkLockedDayMacros(dayLocks, byMeal, recipeMap, profile) {
  for (const key of MACRO_KEYS) {
    const { min, max } = dayIntervalForMetric(dayLocks, byMeal, recipeMap, key);
    const lower = profile[key] * 0.9 - 1e-6;
    const upper = profile[key] * 1.1 + 1e-6;
    if (max < lower || min > upper) throw new Error(INFEASIBLE_MESSAGE);
  }
}

function checkLockedDayExtras(dayLocks, byMeal, recipeMap, active, person) {
  for (const nutrient of active) {
    if (nutrient.person !== person) continue;
    const { min, max } = dayIntervalForMetric(dayLocks, byMeal, recipeMap, nutrient.n.key);
    if (nutrient.n.direction === "min" && max < nutrient.value - 1e-6) throw new Error(INFEASIBLE_MESSAGE);
    if (nutrient.n.direction === "max" && min > nutrient.value + 1e-6) throw new Error(INFEASIBLE_MESSAGE);
  }
}

function validateLockedDays(context) {
  if (context.locks.length === 0) return;
  const recipeMap = new Map(context.recipes.map((recipe) => [recipe.id, recipe]));
  const byMeal = Object.fromEntries(meals.map((meal) => [meal, context.recipes.filter((r) => r.meal === meal)]));
  const days = new Set(context.locks.map((lock) => lock.day));
  for (const day of days) {
    const dayLocks = context.locks.filter((lock) => lock.day === day);
    for (let person = 0; person < 2; person++) {
      checkLockedDayMacros(dayLocks, byMeal, recipeMap, context.profiles[person]);
      checkLockedDayExtras(dayLocks, byMeal, recipeMap, context.active, person);
    }
  }
}

function newModel() {
  return { optimize: "cost", opType: "min", constraints: {}, variables: {}, ints: {}, binaries: {} };
}

function countLockedRecipes(locks) {
  const counts = new Map();
  for (const lock of locks) {
    counts.set(lock.recipeId, (counts.get(lock.recipeId) || 0) + 1);
  }
  return counts;
}

function addFortnightNutritionConstraints(model, profiles, active) {
  for (const meal of meals) model.constraints["meal_" + meal] = { equal: DAYS };
  for (let person = 0; person < 2; person++) {
    for (const key of MACRO_KEYS) {
      model.constraints[`n_${person}_${key}`] = {
        min: profiles[person][key] * 0.9 * DAYS,
        max: profiles[person][key] * 1.1 * DAYS,
      };
    }
  }
  for (const nutrient of active) {
    model.constraints[`extra_${nutrient.person}_${nutrient.n.key}`] = {
      [nutrient.n.direction]: nutrient.value * DAYS,
    };
  }
}

function addFortnightGroupConstraints(model, groupGoals) {
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum > 0) model.constraints["group_" + group] = { min: minimum * 2 };
  }
}

function addCompactIngredientCoefficients(coefficients, ingredients) {
  for (const ingredient of ingredients) {
    const pid = ingredient.productId;
    const half = ingredient.amount / 2;
    coefficients["product_" + pid] = (coefficients["product_" + pid] || 0) + half;
    coefficients["surplus_" + pid] = (coefficients["surplus_" + pid] || 0) + half;
  }
}

function compactPortionCoefficients(recipe, person, hiKey, loKey, context) {
  const coefficients = { cost: (recipe.sodiumMg * 0.0001) / 2, [hiKey]: 1, [loKey]: 1 };
  for (const key of MACRO_KEYS) {
    coefficients[`n_${person}_${key}`] = recipe[key] / 2;
  }
  for (const nutrient of context.active) {
    if (nutrient.person === person) {
      coefficients[`extra_${person}_${nutrient.n.key}`] = recipe[nutrient.n.key] / 2;
    }
  }
  addCompactIngredientCoefficients(coefficients, recipe.ingredients);
  return coefficients;
}

function expiringProductsList(products, usableDays) {
  return products.filter((product) => {
    const usable = usableDays[product.id];
    return usable > 0 && usable < DAYS && product.stock > 0;
  });
}

function countLocks(locks, predicate) {
  let count = 0;
  for (const lock of locks) {
    if (predicate(lock)) count += 1;
  }
  return count;
}

function aggregateExpiringAmounts(ingredients, expiringSet) {
  const amounts = new Map();
  for (const ingredient of ingredients) {
    if (!expiringSet.has(ingredient.productId)) continue;
    amounts.set(ingredient.productId, (amounts.get(ingredient.productId) || 0) + ingredient.amount);
  }
  return amounts;
}

function addExpiringIngredientConstraints(model, recipe, pid, amount, context) {
  const usable = context.usableDays[pid];
  const mealLocked = countLocks(context.locks, (lock) => lock.meal === recipe.meal && lock.day < usable);
  const lockedBefore = countLocks(context.locks, (lock) => lock.recipeId === recipe.id && lock.day < usable);
  const lockedAfter = countLocks(context.locks, (lock) => lock.recipeId === recipe.id && lock.day >= usable);
  const maxBefore = lockedBefore + (usable - mealLocked);
  if (maxBefore <= 0) return;
  const ehVar = `eh_${recipe.id}_${pid}`;
  const totKey = `eh_tot_${recipe.id}_${pid}`;
  const aftKey = `eh_aft_${recipe.id}_${pid}`;
  const maxKey = `eh_max_${recipe.id}_${pid}`;
  model.constraints[totKey] = { max: 0 };
  model.constraints[aftKey] = { max: lockedAfter > 0 ? -8 * lockedAfter : 0 };
  model.constraints[maxKey] = { max: 8 * maxBefore };
  model.variables[ehVar] = {
    [`early_cap_${pid}`]: -amount / 2,
    [totKey]: 1,
    [aftKey]: 1,
    [maxKey]: 1,
  };
  model.variables[`n_${recipe.id}`][aftKey] = -8;
  for (const person of [0, 1]) {
    model.variables[`x_${recipe.id}_${person}`][totKey] = -1;
  }
  if (lockedBefore === 0) {
    const uniKey = `eh_uni_${recipe.id}_${pid}`;
    model.constraints[uniKey] = { max: 0 };
    model.variables[ehVar][uniKey] = 1;
    for (const person of [0, 1]) {
      model.variables[`x_${recipe.id}_${person}`][uniKey] = -(maxBefore / DAYS);
    }
  }
}

function addCompactRecipeGroupGoals(model, recipe, countVar, groupGoals) {
  const groups = Array.isArray(recipe.foodGroups) ? recipe.foodGroups : [];
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum > 0 && groups.includes(group)) {
      model.variables[countVar]["group_" + group] = 1;
    }
  }
}

function addCompactRecipe(model, recipe, context, lockedCounts, expiringSet) {
  const repeatKey = "repeats_" + recipe.id;
  const countVar = "n_" + recipe.id;
  model.constraints[repeatKey] = { min: -1 };
  model.variables["excess_" + recipe.id] = { cost: 0.75, [repeatKey]: 1 };
  model.variables[countVar] = {
    ["meal_" + recipe.meal]: 1,
    [repeatKey]: -1,
    cost: Math.max(0, 4 - (recipe.rating || 0)) * 0.03,
  };
  model.ints[countVar] = 1;
  const locked = lockedCounts.get(recipe.id) || 0;
  if (locked > 0) {
    model.constraints["lock_" + recipe.id] = { min: locked };
    model.variables[countVar]["lock_" + recipe.id] = 1;
  }
  if (context.options.maxRecipeRepetitions !== undefined) {
    model.constraints["cap_" + recipe.id] = { max: context.options.maxRecipeRepetitions };
    model.variables[countVar]["cap_" + recipe.id] = 1;
  }
  addCompactRecipeGroupGoals(model, recipe, countVar, context.groupGoals);
  for (let person = 0; person < 2; person++) {
    const hiKey = `hi_${recipe.id}_${person}`;
    const loKey = `lo_${recipe.id}_${person}`;
    const xVar = `x_${recipe.id}_${person}`;
    model.constraints[hiKey] = { max: 0 };
    model.constraints[loKey] = { min: 0 };
    model.variables[countVar][hiKey] = -4;
    model.variables[countVar][loKey] = -1;
    model.variables[xVar] = compactPortionCoefficients(recipe, person, hiKey, loKey, context);
    model.ints[xVar] = 1;
  }
  for (const [pid, amount] of aggregateExpiringAmounts(recipe.ingredients, expiringSet)) {
    addExpiringIngredientConstraints(model, recipe, pid, amount, context);
  }
}

function addCompactProduct(model, product, usable) {
  const pid = product.id;
  const buyVar = "buy_" + pid;
  const productKey = "product_" + pid;
  const surplusKey = "surplus_" + pid;
  model.constraints[surplusKey] = { min: product.stock };
  model.variables[buyVar] = { cost: product.price, [productKey]: -product.size, [surplusKey]: -product.size };
  model.variables["remaining_" + pid] = { cost: (0.05 * product.price) / product.size, [surplusKey]: 1 };
  model.ints[buyVar] = 1;
  if (usable === DAYS || product.stock === 0) {
    model.constraints[productKey] = { max: usable === 0 ? 0 : product.stock };
    return;
  }
  const expiredKey = "expired_" + pid;
  model.constraints[productKey] = { max: 0 };
  model.constraints[expiredKey] = { min: product.stock };
  model.variables["expired_stock_" + pid] = { cost: (0.2 * product.price) / product.size, [expiredKey]: 1 };
  if (usable > 0) {
    const usableMaxKey = "usable_max_" + pid;
    const earlyCapKey = "early_cap_" + pid;
    model.constraints[usableMaxKey] = { max: product.stock };
    model.constraints[earlyCapKey] = { max: 0 };
    model.variables["usable_stock_" + pid] = {
      [usableMaxKey]: 1,
      [earlyCapKey]: 1,
      [productKey]: -1,
      [expiredKey]: 1,
    };
  }
}

function buildFrequencyModel(context) {
  const model = newModel();
  const lockedCounts = countLockedRecipes(context.locks);
  const expiringSet = new Set(expiringProductsList(context.products, context.usableDays).map((product) => product.id));
  addFortnightNutritionConstraints(model, context.profiles, context.active);
  addFortnightGroupConstraints(model, context.groupGoals);
  for (const recipe of context.recipes) {
    addCompactRecipe(model, recipe, context, lockedCounts, expiringSet);
  }
  for (const product of context.products) {
    addCompactProduct(model, product, context.usableDays[product.id]);
  }
  return model;
}

function formatTerm(coefficient, alias) {
  return `${coefficient >= 0 ? " + " : " - "}${Math.abs(coefficient)} ${alias}`;
}

function indexModelTerms(model, names, aliases) {
  const objectiveTerms = [];
  const termsByConstraint = new Map();
  for (const name of names) {
    const alias = aliases[name];
    for (const [key, coefficient] of Object.entries(model.variables[name])) {
      if (!coefficient) continue;
      const term = formatTerm(coefficient, alias);
      if (key === "cost") {
        objectiveTerms.push(term);
        continue;
      }
      let terms = termsByConstraint.get(key);
      if (!terms) {
        terms = [];
        termsByConstraint.set(key, terms);
      }
      terms.push(term);
    }
  }
  return { objectiveTerms, termsByConstraint };
}

function pushConstraintBounds(lines, nextIndex, expression, bounds) {
  if (bounds.equal !== undefined) {
    lines.push(` c${nextIndex}: ${expression} = ${bounds.equal}`);
    return nextIndex + 1;
  }
  let index = nextIndex;
  if (bounds.min !== undefined) lines.push(` c${index++}: ${expression} >= ${bounds.min}`);
  if (bounds.max !== undefined) lines.push(` c${index++}: ${expression} <= ${bounds.max}`);
  return index;
}

function buildConstraintLines(model, fallbackAlias, termsByConstraint) {
  const lines = [];
  let index = 0;
  for (const [name, bounds] of Object.entries(model.constraints)) {
    const terms = termsByConstraint.get(name);
    const expression = terms ? terms.join("") : "0 " + fallbackAlias;
    index = pushConstraintBounds(lines, index, expression, bounds);
  }
  return lines.join("\n");
}

function variableSection(label, aliases, variableSet) {
  const keys = Object.keys(variableSet);
  if (keys.length === 0) return "";
  return `\n${label}\n` + keys.map((name) => aliases[name]).join(" ");
}

export function linearProgram(model) {
  const names = Object.keys(model.variables);
  const aliases = Object.fromEntries(names.map((name, index) => [name, "v" + index]));
  const { objectiveTerms, termsByConstraint } = indexModelTerms(model, names, aliases);
  const fallbackAlias = aliases[names[0]];
  const objective = objectiveTerms.length > 0 ? objectiveTerms.join("") : "0 " + fallbackAlias;
  const constraints = buildConstraintLines(model, fallbackAlias, termsByConstraint);
  const bounds = names.map((name) => ` ${aliases[name]} >= 0`).join("\n");
  return {
    names,
    aliases,
    lp: "Minimize\n obj: " + objective + "\nSubject To\n" + constraints +
      "\nBounds\n" + bounds +
      variableSection("Generals", aliases, model.ints) +
      variableSection("Binary", aliases, model.binaries) +
      "\nEnd\n",
  };
}

function throwForSolverStatus(status) {
  if (status === "Infeasible") throw new Error(INFEASIBLE_MESSAGE);
  throw new Error("El cálculo no ha terminado con una solución verificada (" + status + "). Prueba con menos recetas o ajusta los objetivos.");
}

function resultValues(names, aliases, columns) {
  return Object.fromEntries(names.map((name) => [name, columns[aliases[name]]?.Primal || 0]));
}

function extractSelection(context, result) {
  const countsByMeal = Object.fromEntries(meals.map((meal) => [meal, new Map()]));
  const portionsByRecipe = new Map();
  for (const recipe of context.recipes) {
    const count = Math.round(result["n_" + recipe.id] || 0);
    if (count <= 0) continue;
    countsByMeal[recipe.meal].set(recipe.id, count);
    portionsByRecipe.set(recipe.id, {
      count,
      totalHalf: [
        Math.round(result[`x_${recipe.id}_0`] || count),
        Math.round(result[`x_${recipe.id}_1`] || count),
      ],
    });
  }
  return { countsByMeal, portionsByRecipe };
}

function expiringProductIds(context) {
  const ids = new Map();
  for (const product of context.products) {
    const usable = context.usableDays[product.id];
    if (product.stock > 0 && usable > 0 && usable < DAYS) ids.set(product.id, usable);
  }
  return ids;
}

function earliestExpiryDay(recipe, expiring) {
  let earliest = DAYS;
  for (const ingredient of recipe.ingredients) {
    const usable = expiring.get(ingredient.productId);
    if (usable !== undefined && usable < earliest) earliest = usable;
  }
  return earliest;
}

function groupDeficitScore(recipe, week, weekGroups, groupGoals) {
  let score = 0;
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum > 0 && weekGroups[week][group] < minimum && recipe.foodGroups?.includes(group)) {
      score += 1;
    }
  }
  return score;
}

function countUnlockedFrom(seq, startDay) {
  let count = 0;
  for (let d = startDay; d < DAYS; d++) {
    if (seq[d] === null) count += 1;
  }
  return count;
}

function breaksWeek1GroupReserve(recipe, week, weekGroups, groupGoals, remainingGroupSupply) {
  if (week !== 0) return false;
  for (const group of recipe.foodGroups || []) {
    const goal = groupGoals[group];
    if (!goal || goal <= 0) continue;
    const week2Need = Math.max(0, goal - weekGroups[1][group]);
    if (remainingGroupSupply[group] - 1 < week2Need) return true;
  }
  return false;
}

function compareCandidate(a, b) {
  const priority =
    (Number(b.mustPlace) - Number(a.mustPlace)) * 8 +
    (Number(b.avoided) - Number(a.avoided)) * 4 +
    (Number(a.breaksWeek1Reserve) - Number(b.breaksWeek1Reserve)) * 2 +
    (Number(b.expiresToday) - Number(a.expiresToday));
  if (priority !== 0) return priority;
  if (a.groupScore !== b.groupScore) return b.groupScore - a.groupScore;
  if (a.remaining !== b.remaining) return b.remaining - a.remaining;
  return a.id.localeCompare(b.id);
}

function pickScheduledRecipe(
  day,
  seq,
  remaining,
  recipeMap,
  expiring,
  weekGroups,
  groupGoals,
  remainingGroupSupply,
) {
  const prev = day > 0 ? seq[day - 1] : null;
  const next = day < DAYS - 1 ? seq[day + 1] : null;
  const week = Math.floor(day / 7);
  const mustPlaceThreshold = Math.ceil((countUnlockedFrom(seq, day) - 1) / 2);
  const candidates = [...remaining.entries()]
    .filter(([, count]) => count > 0)
    .map(([id, count]) => {
      const recipe = recipeMap.get(id);
      const avoided = id !== prev && id !== next;
      const cutoff = earliestExpiryDay(recipe, expiring);
      return {
        id,
        remaining: count,
        avoided,
        mustPlace: avoided && count > mustPlaceThreshold,
        breaksWeek1Reserve: breaksWeek1GroupReserve(recipe, week, weekGroups, groupGoals, remainingGroupSupply),
        expiresToday: cutoff < DAYS && day < cutoff,
        groupScore: groupDeficitScore(recipe, week, weekGroups, groupGoals),
      };
    });
  candidates.sort(compareCandidate);
  return candidates[0].id;
}

function addRecipeToWeekCounts(weekGroups, day, recipe) {
  const week = Math.floor(day / 7);
  for (const group of recipe.foodGroups || []) {
    if (group in weekGroups[week]) weekGroups[week][group] += 1;
  }
}

function initMealSequencesWithLocks(context, countsByMeal, recipeMap, weekGroups) {
  const sequences = Object.fromEntries(meals.map((meal) => [meal, new Array(DAYS).fill(null)]));
  const remainingByMeal = Object.fromEntries(meals.map((meal) => [meal, new Map(countsByMeal[meal])]));
  const lockedSlots = new Set();
  for (const lock of context.locks) {
    sequences[lock.meal][lock.day] = lock.recipeId;
    lockedSlots.add(`${lock.day}_${lock.meal}`);
    remainingByMeal[lock.meal].set(lock.recipeId, (remainingByMeal[lock.meal].get(lock.recipeId) || 0) - 1);
    addRecipeToWeekCounts(weekGroups, lock.day, recipeMap.get(lock.recipeId));
  }
  return { sequences, remainingByMeal, lockedSlots };
}

function buildRemainingGroupSupply(activeGroups, remainingByMeal, recipeMap) {
  const supply = Object.fromEntries(activeGroups.map((group) => [group, 0]));
  for (const meal of meals) {
    for (const [id, count] of remainingByMeal[meal]) {
      if (count <= 0) continue;
      for (const group of recipeMap.get(id).foodGroups || []) {
        if (group in supply) supply[group] += count;
      }
    }
  }
  return supply;
}

function consumeGroupSupply(supply, recipe) {
  for (const group of recipe.foodGroups || []) {
    if (group in supply) supply[group] -= 1;
  }
}

function canSwapConsecutiveSlot(seq, meal, d1, d2, lockedSlots, weekGroups, recipeMap, expiring, groupGoals) {
  if (d1 === d2 || lockedSlots.has(`${d1}_${meal}`) || lockedSlots.has(`${d2}_${meal}`)) return false;
  if (!swapPreservesNeighbors(seq, d1, d2)) return false;
  const r1 = recipeMap.get(seq[d1]);
  const r2 = recipeMap.get(seq[d2]);
  return (
    swapPreservesGroups(r1, r2, d1, d2, weekGroups, groupGoals) &&
    swapPreservesExpiry(r1, r2, d1, d2, expiring)
  );
}

function tryFixRepeatAt(seq, meal, day, lockedSlots, weekGroups, recipeMap, expiring, groupGoals) {
  for (const endpoint of [day, day - 1]) {
    for (let other = 0; other < DAYS; other++) {
      if (!canSwapConsecutiveSlot(seq, meal, endpoint, other, lockedSlots, weekGroups, recipeMap, expiring, groupGoals)) {
        continue;
      }
      const r1 = recipeMap.get(seq[endpoint]);
      const r2 = recipeMap.get(seq[other]);
      seq[endpoint] = r2.id;
      seq[other] = r1.id;
      updateWeekGroupCountsAfterSwap(weekGroups, Math.floor(endpoint / 7), Math.floor(other / 7), r1, r2);
      return true;
    }
  }
  return false;
}

function repairConsecutiveRepeats(seq, meal, lockedSlots, weekGroups, recipeMap, expiring, context) {
  for (let pass = 0; pass < DAYS; pass++) {
    let improved = false;
    for (let day = 1; day < DAYS; day++) {
      if (seq[day] !== seq[day - 1]) continue;
      if (tryFixRepeatAt(seq, meal, day, lockedSlots, weekGroups, recipeMap, expiring, context.groupGoals)) {
        improved = true;
      }
    }
    if (!improved) break;
  }
}

function scheduleMealSequences(context, countsByMeal, recipeMap, expiring) {
  const activeGroups = Object.keys(context.groupGoals).filter((key) => context.groupGoals[key] > 0);
  const weekGroups = [0, 1].map(() => Object.fromEntries(activeGroups.map((group) => [group, 0])));
  const { sequences, remainingByMeal, lockedSlots } = initMealSequencesWithLocks(
    context,
    countsByMeal,
    recipeMap,
    weekGroups,
  );
  const remainingGroupSupply = buildRemainingGroupSupply(activeGroups, remainingByMeal, recipeMap);
  for (const meal of meals) {
    const seq = sequences[meal];
    const remaining = remainingByMeal[meal];
    for (let day = 0; day < DAYS; day++) {
      if (seq[day] !== null) continue;
      const chosenId = pickScheduledRecipe(
        day,
        seq,
        remaining,
        recipeMap,
        expiring,
        weekGroups,
        context.groupGoals,
        remainingGroupSupply,
      );
      const chosenRecipe = recipeMap.get(chosenId);
      seq[day] = chosenId;
      remaining.set(chosenId, remaining.get(chosenId) - 1);
      addRecipeToWeekCounts(weekGroups, day, chosenRecipe);
      consumeGroupSupply(remainingGroupSupply, chosenRecipe);
    }
    repairConsecutiveRepeats(seq, meal, lockedSlots, weekGroups, recipeMap, expiring, context);
  }
  return { sequences, lockedSlots, weekGroups };
}

function dayNutrientTotal(items, recipeMap, key, person) {
  let total = 0;
  for (const item of items) {
    total += recipeMap.get(item.recipeId)[key] * item.portions[person];
  }
  return total;
}

function dayExtraViolation(plan, day, recipeMap, active) {
  if (active.length === 0) return 0;
  const items = plan.filter((entry) => entry.day === day);
  let violation = 0;
  for (const nutrient of active) {
    const total = dayNutrientTotal(items, recipeMap, nutrient.n.key, nutrient.person);
    const excess = nutrient.n.direction === "min" ? nutrient.value - total : total - nutrient.value;
    violation += Math.max(0, excess / Math.max(1, nutrient.value));
  }
  return violation;
}

function dayMacroError(plan, day, recipeMap, profiles) {
  let error = 0;
  const items = plan.filter((entry) => entry.day === day);
  for (let person = 0; person < 2; person++) {
    for (const key of MACRO_KEYS) {
      const total = dayNutrientTotal(items, recipeMap, key, person);
      const target = profiles[person][key];
      const diff = (total - target) / target;
      error += diff * diff;
    }
  }
  return error;
}

function isBetterHalfPlacement(cand, best) {
  if (!best) return true;
  if (Math.abs(cand.viol - best.viol) > 1e-9) return cand.viol < best.viol;
  if (Math.abs(cand.err - best.err) > 1e-6) return cand.err < best.err;
  return cand.portion < best.portion;
}

function placeHalfPortion(plan, recipeId, person, context, recipeMap) {
  let best = null;
  for (const entry of plan) {
    if (entry.recipeId !== recipeId || entry.portions[person] > 1.5) continue;
    const portion = entry.portions[person];
    entry.portions[person] = portion + 0.5;
    const cand = {
      entry,
      portion,
      viol: dayExtraViolation(plan, entry.day, recipeMap, context.active),
      err: dayMacroError(plan, entry.day, recipeMap, context.profiles),
    };
    entry.portions[person] = portion;
    if (isBetterHalfPlacement(cand, best)) best = cand;
  }
  if (best) best.entry.portions[person] += 0.5;
}

function buildPlanEntries(sequences, portionsByRecipe, context, recipeMap) {
  const plan = [];
  for (let day = 0; day < DAYS; day++) {
    for (const meal of meals) {
      const recipeId = sequences[meal][day];
      const { count, totalHalf } = portionsByRecipe.get(recipeId);
      const base = [Math.floor(totalHalf[0] / count) / 2, Math.floor(totalHalf[1] / count) / 2];
      plan.push({ day, meal, recipeId, portions: base });
    }
  }
  for (const [recipeId, { count, totalHalf }] of portionsByRecipe) {
    for (let person = 0; person < 2; person++) {
      const remainder = totalHalf[person] - Math.floor(totalHalf[person] / count) * count;
      for (let k = 0; k < remainder; k++) {
        placeHalfPortion(plan, recipeId, person, context, recipeMap);
      }
    }
  }
  return plan;
}

function postSwapAt(seq, index, d1, d2) {
  if (index === d1) return seq[d2];
  if (index === d2) return seq[d1];
  return seq[index];
}

function neighborMatches(seq, day, id, d1, d2) {
  const prevMatch = day > 0 && postSwapAt(seq, day - 1, d1, d2) === id;
  const nextMatch = day < DAYS - 1 && postSwapAt(seq, day + 1, d1, d2) === id;
  return prevMatch || nextMatch;
}

function swapPreservesNeighbors(seq, d1, d2) {
  if (seq[d1] === seq[d2]) return false;
  return !neighborMatches(seq, d1, seq[d2], d1, d2) && !neighborMatches(seq, d2, seq[d1], d1, d2);
}

function swapPreservesGroups(r1, r2, d1, d2, weekGroups, groupGoals) {
  const w1 = Math.floor(d1 / 7);
  const w2 = Math.floor(d2 / 7);
  if (w1 === w2) return true;
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum <= 0) continue;
    const h1 = r1.foodGroups?.includes(group) ? 1 : 0;
    const h2 = r2.foodGroups?.includes(group) ? 1 : 0;
    if (h2 < h1 && weekGroups[w1][group] - 1 < minimum) return false;
    if (h1 < h2 && weekGroups[w2][group] - 1 < minimum) return false;
  }
  return true;
}

function recipeMovePreservesExpiry(recipe, fromDay, toDay, expiring) {
  for (const ingredient of recipe.ingredients) {
    const usable = expiring.get(ingredient.productId);
    if (usable !== undefined && fromDay < usable && toDay >= usable) return false;
  }
  return true;
}

function swapPreservesExpiry(r1, r2, d1, d2, expiring) {
  return (
    recipeMovePreservesExpiry(r1, d1, d2, expiring) &&
    recipeMovePreservesExpiry(r2, d2, d1, expiring)
  );
}

function dayPairScore(plan, d1, d2, context, recipeMap) {
  return {
    viol:
      dayExtraViolation(plan, d1, recipeMap, context.active) +
      dayExtraViolation(plan, d2, recipeMap, context.active),
    err:
      dayMacroError(plan, d1, recipeMap, context.profiles) +
      dayMacroError(plan, d2, recipeMap, context.profiles),
  };
}

function isScoreImproved(after, before) {
  return (
    after.viol + 1e-9 < before.viol ||
    (Math.abs(after.viol - before.viol) <= 1e-9 && after.err + 1e-6 < before.err)
  );
}

function trySwapDaySlots(plan, sequences, lockedSlots, weekGroups, context, recipeMap, expiring, meal, d1, d2) {
  if (lockedSlots.has(`${d1}_${meal}`) || lockedSlots.has(`${d2}_${meal}`)) return false;
  const seq = sequences[meal];
  if (!swapPreservesNeighbors(seq, d1, d2)) return false;
  const r1 = recipeMap.get(seq[d1]);
  const r2 = recipeMap.get(seq[d2]);
  if (!swapPreservesGroups(r1, r2, d1, d2, weekGroups, context.groupGoals)) return false;
  if (!swapPreservesExpiry(r1, r2, d1, d2, expiring)) return false;
  const before = dayPairScore(plan, d1, d2, context, recipeMap);
  const i1 = plan.findIndex((item) => item.day === d1 && item.meal === meal);
  const i2 = plan.findIndex((item) => item.day === d2 && item.meal === meal);
  const p1 = plan[i1];
  const p2 = plan[i2];
  plan[i1] = { ...p2, day: d1 };
  plan[i2] = { ...p1, day: d2 };
  const after = dayPairScore(plan, d1, d2, context, recipeMap);
  if (isScoreImproved(after, before)) {
    seq[d1] = r2.id;
    seq[d2] = r1.id;
    updateWeekGroupCountsAfterSwap(weekGroups, Math.floor(d1 / 7), Math.floor(d2 / 7), r1, r2);
    return true;
  }
  plan[i1] = p1;
  plan[i2] = p2;
  return false;
}

function updateWeekGroupCountsAfterSwap(weekGroups, w1, w2, r1, r2) {
  if (w1 === w2) return;
  for (const group of Object.keys(weekGroups[0])) {
    const h1 = r1.foodGroups?.includes(group) ? 1 : 0;
    const h2 = r2.foodGroups?.includes(group) ? 1 : 0;
    weekGroups[w1][group] += h2 - h1;
    weekGroups[w2][group] += h1 - h2;
  }
}

function tryShiftHalfPortion(plan, from, to, person, context, recipeMap) {
  const before = dayPairScore(plan, from.day, to.day, context, recipeMap);
  from.portions[person] -= 0.5;
  to.portions[person] += 0.5;
  const after = dayPairScore(plan, from.day, to.day, context, recipeMap);
  if (isScoreImproved(after, before)) return true;
  from.portions[person] += 0.5;
  to.portions[person] -= 0.5;
  return false;
}

function balanceRecipePersonPortions(plan, entries, person, context, recipeMap) {
  let improved = false;
  for (const from of entries) {
    if (from.portions[person] <= 0.5) continue;
    for (const to of entries) {
      if (to === from || to.portions[person] >= 2) continue;
      if (tryShiftHalfPortion(plan, from, to, person, context, recipeMap)) {
        improved = true;
        break;
      }
    }
  }
  return improved;
}

function balancePortionsAcrossOccurrences(plan, context, recipeMap) {
  const byRecipe = new Map();
  for (const entry of plan) {
    let list = byRecipe.get(entry.recipeId);
    if (!list) {
      list = [];
      byRecipe.set(entry.recipeId, list);
    }
    list.push(entry);
  }
  let improved = false;
  for (const entries of byRecipe.values()) {
    if (entries.length < 2) continue;
    for (let person = 0; person < 2; person++) {
      if (balanceRecipePersonPortions(plan, entries, person, context, recipeMap)) {
        improved = true;
      }
    }
  }
  return improved;
}

function runDaySwapPass(plan, sequences, lockedSlots, weekGroups, context, recipeMap, expiring) {
  let improved = false;
  for (const meal of meals) {
    for (let d1 = 0; d1 < DAYS; d1++) {
      for (let d2 = d1 + 1; d2 < DAYS; d2++) {
        if (trySwapDaySlots(plan, sequences, lockedSlots, weekGroups, context, recipeMap, expiring, meal, d1, d2)) {
          improved = true;
        }
      }
    }
  }
  return improved;
}

function smoothDailySchedule(plan, sequences, lockedSlots, weekGroups, context, recipeMap, expiring) {
  for (let pass = 0; pass < 10; pass++) {
    const swapped = runDaySwapPass(plan, sequences, lockedSlots, weekGroups, context, recipeMap, expiring);
    const balanced = balancePortionsAcrossOccurrences(plan, context, recipeMap);
    if (!swapped && !balanced) break;
  }
}

function swapPreservesOtherGroups(rSurplus, rDeficit, wSurplus, wDeficit, weekGroups, groupGoals, targetGroup) {
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum <= 0 || group === targetGroup) continue;
    const hSurplus = rSurplus.foodGroups?.includes(group) ? 1 : 0;
    const hDeficit = rDeficit.foodGroups?.includes(group) ? 1 : 0;
    const minSurplus = Math.min(weekGroups[wSurplus][group], minimum);
    const minDeficit = Math.min(weekGroups[wDeficit][group], minimum);
    if (weekGroups[wSurplus][group] - hSurplus + hDeficit < minSurplus) return false;
    if (weekGroups[wDeficit][group] - hDeficit + hSurplus < minDeficit) return false;
  }
  return true;
}

function isGroupSwapEligible(seq, meal, dSurplus, dDeficit, deficit, strict, lockedSlots, weekGroups, recipeMap, expiring, groupGoals) {
  if (lockedSlots.has(`${dSurplus}_${meal}`) || lockedSlots.has(`${dDeficit}_${meal}`)) return false;
  const rSurplus = recipeMap.get(seq[dSurplus]);
  const rDeficit = recipeMap.get(seq[dDeficit]);
  if (!rSurplus.foodGroups?.includes(deficit.group) || rDeficit.foodGroups?.includes(deficit.group)) return false;
  if (!swapPreservesOtherGroups(rSurplus, rDeficit, 1 - deficit.week, deficit.week, weekGroups, groupGoals, deficit.group)) {
    return false;
  }
  if (!strict) return true;
  return swapPreservesNeighbors(seq, dSurplus, dDeficit) && swapPreservesExpiry(rSurplus, rDeficit, dSurplus, dDeficit, expiring);
}

function findGroupRepairSwap(sequences, lockedSlots, weekGroups, recipeMap, expiring, groupGoals, deficit, strict) {
  const sStart = (1 - deficit.week) * 7;
  const dStart = deficit.week * 7;
  for (const meal of meals) {
    const seq = sequences[meal];
    for (let dSurplus = sStart; dSurplus < sStart + 7; dSurplus++) {
      for (let dDeficit = dStart; dDeficit < dStart + 7; dDeficit++) {
        if (isGroupSwapEligible(seq, meal, dSurplus, dDeficit, deficit, strict, lockedSlots, weekGroups, recipeMap, expiring, groupGoals)) {
          return { meal, dSurplus, dDeficit };
        }
      }
    }
  }
  return null;
}

function findNextGroupRepair(sequences, lockedSlots, weekGroups, recipeMap, expiring, groupGoals) {
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum <= 0) continue;
    for (let week = 0; week < 2; week++) {
      if (weekGroups[week][group] >= minimum || weekGroups[1 - week][group] <= minimum) continue;
      const deficit = { group, minimum, week };
      const swap =
        findGroupRepairSwap(sequences, lockedSlots, weekGroups, recipeMap, expiring, groupGoals, deficit, true) ||
        findGroupRepairSwap(sequences, lockedSlots, weekGroups, recipeMap, expiring, groupGoals, deficit, false);
      if (swap) return { ...swap, week };
    }
  }
  return null;
}

function repairWeeklyGroups(sequences, lockedSlots, weekGroups, recipeMap, expiring, context) {
  for (let step = 0; step < DAYS * meals.length; step++) {
    const next = findNextGroupRepair(sequences, lockedSlots, weekGroups, recipeMap, expiring, context.groupGoals);
    if (!next) break;
    const seq = sequences[next.meal];
    const rSurplus = recipeMap.get(seq[next.dSurplus]);
    const rDeficit = recipeMap.get(seq[next.dDeficit]);
    seq[next.dSurplus] = rDeficit.id;
    seq[next.dDeficit] = rSurplus.id;
    updateWeekGroupCountsAfterSwap(weekGroups, 1 - next.week, next.week, rSurplus, rDeficit);
  }
}

function assertWeeklyGroupsMet(weekGroups, groupGoals) {
  for (const [group, minimum] of Object.entries(groupGoals)) {
    if (minimum <= 0) continue;
    if (weekGroups[0][group] < minimum || weekGroups[1][group] < minimum) {
      throw new Error(INFEASIBLE_MESSAGE);
    }
  }
}

function scheduleFortnight(context, result) {
  const recipeMap = new Map(context.recipes.map((recipe) => [recipe.id, recipe]));
  const expiring = expiringProductIds(context);
  const { countsByMeal, portionsByRecipe } = extractSelection(context, result);
  const { sequences, lockedSlots, weekGroups } = scheduleMealSequences(context, countsByMeal, recipeMap, expiring);
  repairWeeklyGroups(sequences, lockedSlots, weekGroups, recipeMap, expiring, context);
  assertWeeklyGroupsMet(weekGroups, context.groupGoals);
  const plan = buildPlanEntries(sequences, portionsByRecipe, context, recipeMap);
  smoothDailySchedule(plan, sequences, lockedSlots, weekGroups, context, recipeMap, expiring);
  return plan;
}

function verifyDailyOptionalNutrients(plan, recipeMap, active) {
  if (active.length === 0) return true;
  for (let day = 0; day < DAYS; day++) {
    const items = plan.filter((entry) => entry.day === day);
    for (const nutrient of active) {
      const total = dayNutrientTotal(items, recipeMap, nutrient.n.key, nutrient.person);
      const tol = 1e-6 * Math.max(1, nutrient.value);
      if (nutrient.n.direction === "min" && total < nutrient.value - tol) return false;
      if (nutrient.n.direction === "max" && total > nutrient.value + tol) return false;
    }
  }
  return true;
}

function calculateProductUsage(product, plan, recipeMap, usableDays) {
  let used = 0;
  let beforeExpiry = 0;
  for (const item of plan) {
    const recipe = recipeMap.get(item.recipeId);
    for (const ingredient of recipe.ingredients) {
      if (ingredient.productId !== product.id) continue;
      const amount = ingredient.amount * (item.portions[0] + item.portions[1]);
      used += amount;
      if (item.day < usableDays[product.id]) beforeExpiry += amount;
    }
  }
  return { used, beforeExpiry };
}

function buildShoppingAndLeftovers(products, plan, recipes, usableDays) {
  const recipeMap = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const shopping = [];
  const leftovers = [];
  for (const product of products) {
    const { used, beforeExpiry } = calculateProductUsage(product, plan, recipeMap, usableDays);
    if (product.stock === 0 && used === 0) continue;
    const usable = usableDays[product.id];
    const usableStock = usable === 0 ? 0 : Math.min(product.stock, beforeExpiry);
    const needed = Math.max(0, used - usableStock);
    const tolerance = 1e-6 * Math.max(1, needed);
    const packages = needed > tolerance ? Math.ceil((needed - tolerance) / product.size) : 0;
    const purchased = packages * product.size;
    if (packages > 0) {
      shopping.push({
        id: product.id,
        name: product.name,
        packages,
        size: product.size,
        unit: product.unit,
        price: product.price,
        checked: false,
      });
    }
    const expiredStock = usable < DAYS ? Math.max(0, product.stock - beforeExpiry) : 0;
    leftovers.push({
      id: product.id,
      name: product.name,
      unit: product.unit,
      stock: product.stock,
      purchased,
      used,
      remaining: Math.max(0, product.stock + purchased - used),
      expiredStock,
    });
  }
  return { shopping, leftovers };
}

function isAcceptedSolverResult(status, verified) {
  return status === "Optimal" || (status === "Time limit reached" && verified);
}

function resolveTimeLimit(value) {
  return Number.isFinite(value) && value > 0 ? value : DEFAULT_TIME_LIMIT;
}

export async function optimizeWithSolver(data, loadHighs, internal = {}) {
  const prepared = prepareOptimization(data);
  validateLockedDays(prepared);
  const context = filterDayCompatibleRecipes(prepared);
  const model = buildFrequencyModel(context);
  const { lp, names, aliases } = linearProgram(model);
  const highs = await loadHighs();
  const timeLimit = resolveTimeLimit(internal.timeLimit);
  const solved = highs.solve(lp, { output_flag: false, time_limit: timeLimit, mip_rel_gap: 0.01 });
  const verified = isFeasibleSolution(model, names, aliases, solved.Columns);
  if (!isAcceptedSolverResult(solved.Status, verified)) {
    throwForSolverStatus(solved.Status);
  }
  if (!verified) throw new Error("La solución calculada no supera la comprobación de restricciones.");
  const result = resultValues(names, aliases, solved.Columns);
  const plan = scheduleFortnight(context, result);
  const recipeMap = new Map(context.recipes.map((recipe) => [recipe.id, recipe]));
  if (!verifyDailyOptionalNutrients(plan, recipeMap, context.active)) {
    if (solved.Status === "Optimal") throw new Error(INFEASIBLE_MESSAGE);
    throwForSolverStatus(solved.Status);
  }
  const { shopping, leftovers } = buildShoppingAndLeftovers(context.products, plan, context.recipes, context.usableDays);
  const solutionStatus = solved.Status === "Optimal" ? "optimal" : "feasible";
  return { plan, shopping, leftovers, solutionStatus };
}
