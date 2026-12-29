import { nutrients } from "./nutrients.mjs";

const MEALS = ["Desayuno", "Comida", "Cena", "Tentempié"];
const MACRO_KEYS = ["calories", "protein", "carbs", "fat"];
const MACRO_WEIGHTS = { calories: 2, protein: 1.5, carbs: 1, fat: 1 };
const MACRO_LABELS = {
  calories: ["calorías", "kcal"],
  protein: ["proteínas", "g"],
  carbs: ["carbohidratos", "g"],
  fat: ["grasas", "g"],
};
const DAYS = 14;
const HALF_PORTION_STEPS = [1, 2, 3, 4];
const MAX_STRICT_SOLVER_RECIPES = 120;
const MEAL_SHARE = {
  Desayuno: 0.22,
  Comida: 0.36,
  Cena: 0.28,
  Tentempié: 0.14,
};
const FLEXIBLE_FALLBACK_PREFIXES = [
  "No se ha encontrado un menú",
  "El cálculo no ha terminado con una solución verificada",
];

export function shouldBypassStrictSolver(data) {
  if (!data?.flexibleFallback || !Array.isArray(data.recipes)) return false;
  return data.recipes.filter((recipe) => recipe?.approved).length > MAX_STRICT_SOLVER_RECIPES;
}

export function shouldUseFlexibleFallback(data, error) {
  if (!data?.flexibleFallback || !(error instanceof Error)) return false;
  return FLEXIBLE_FALLBACK_PREFIXES.some((prefix) => error.message.startsWith(prefix));
}

function activeExtraNutrients(profiles) {
  return nutrients.filter((nutrient) =>
    profiles.some((profile) => profile.nutritionGoals?.[nutrient.goal] != null),
  );
}

function hasValidMacros(recipe) {
  if (!Number.isFinite(recipe.calories) || recipe.calories <= 0) return false;
  const nonNegative = ["protein", "carbs", "fat"].every(
    (key) => Number.isFinite(recipe[key]) && recipe[key] >= 0,
  );
  return nonNegative && recipe.protein + recipe.carbs + recipe.fat > 0;
}

function isValidIngredient(item, productIds) {
  return Number.isFinite(item.amount) && item.amount > 0 && productIds.has(item.productId);
}

function hasValidIngredients(recipe, productIds) {
  if (!Array.isArray(recipe.ingredients) || recipe.ingredients.length === 0) return false;
  for (const item of recipe.ingredients) {
    if (!isValidIngredient(item, productIds)) return false;
  }
  return true;
}

function hasKnownNutrients(recipe, extras) {
  const hasSodium = Number.isFinite(recipe.sodiumMg) && recipe.sodiumMg >= 0;
  return hasSodium && extras.every((n) => Number.isFinite(recipe[n.key]) && recipe[n.key] >= 0);
}

function filterValidRecipes(recipes, productIds, extras) {
  const valid = recipes.filter(
    (recipe) =>
      recipe.approved &&
      MEALS.includes(recipe.meal) &&
      hasValidMacros(recipe) &&
      hasValidIngredients(recipe, productIds) &&
      hasKnownNutrients(recipe, extras),
  );
  for (const meal of MEALS) {
    if (!valid.some((recipe) => recipe.meal === meal)) {
      throw new Error(`Falta una receta completa con sodio conocido para ${meal}.`);
    }
  }
  return valid;
}

function parseDateMs(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const millis = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(millis) ? millis : null;
}

function computeUsableDays(products, startDate) {
  const start = parseDateMs(startDate);
  const result = {};
  for (const product of products) {
    const exp = product.expiresOn ? parseDateMs(product.expiresOn) : null;
    if (exp === null || start === null) {
      result[product.id] = 14;
    } else {
      result[product.id] = Math.max(0, Math.min(14, Math.floor((exp - start) / 86400000) + 1));
    }
  }
  return result;
}

function buildMealTargets(profiles) {
  const targets = {};
  for (const meal of MEALS) {
    const share = MEAL_SHARE[meal] / 1.5;
    targets[meal] = Object.fromEntries(
      MACRO_KEYS.map((key) => [key, ((profiles[0][key] + profiles[1][key]) / 2) * share]),
    );
  }
  return targets;
}

function mealFitPenalty(recipe, slotTarget) {
  let penalty = 0;
  for (const key of MACRO_KEYS) {
    const target = slotTarget[key];
    const diff = (recipe[key] - target) / target;
    penalty += MACRO_WEIGHTS[key] * diff * diff;
  }
  return penalty;
}

function candidateScore(recipe, usageCount, previousId, maxReps, slotTarget) {
  const repPenalty = maxReps && usageCount >= maxReps ? 100 : 0;
  const consecutivePenalty = recipe.id === previousId ? 5 : 0;
  const ratingBonus = (recipe.rating || 3) * 0.25;
  return usageCount * 10 + repPenalty + consecutivePenalty + mealFitPenalty(recipe, slotTarget) - ratingBonus;
}

function pickRecipeForSlot(candidates, lock, usage, previousId, maxReps, slotTarget) {
  if (lock) {
    const locked = candidates.find((recipe) => recipe.id === lock.recipeId);
    if (locked) return locked;
  }
  let best = candidates[0];
  let bestScore = Infinity;
  for (const recipe of candidates) {
    const score = candidateScore(recipe, usage.get(recipe.id) || 0, previousId, maxReps, slotTarget);
    if (score < bestScore) {
      bestScore = score;
      best = recipe;
    }
  }
  return best;
}

function macroDistance(totals, profile) {
  let error = 0;
  for (const key of MACRO_KEYS) {
    const target = profile[key];
    const ratio = (totals[key] - target) / target;
    error += MACRO_WEIGHTS[key] * ratio * ratio;
  }
  return error;
}

function sumScaledMacros(dayRecipes, steps) {
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (let idx = 0; idx < dayRecipes.length; idx++) {
    const factor = steps[idx] / 2;
    const recipe = dayRecipes[idx];
    for (const key of MACRO_KEYS) totals[key] += recipe[key] * factor;
  }
  return totals;
}

function bestPortionsForPerson(dayRecipes, profile) {
  let bestSteps = [2, 2, 2, 2];
  let bestError = Infinity;
  for (const a of HALF_PORTION_STEPS) {
    for (const b of HALF_PORTION_STEPS) {
      for (const c of HALF_PORTION_STEPS) {
        for (const d of HALF_PORTION_STEPS) {
          const err = macroDistance(sumScaledMacros(dayRecipes, [a, b, c, d]), profile);
          if (err < bestError) {
            bestError = err;
            bestSteps = [a, b, c, d];
          }
        }
      }
    }
  }
  return bestSteps.map((step) => step / 2);
}

function buildPlanDays(valid, profiles, locks, maxReps) {
  const byMeal = Object.fromEntries(MEALS.map((meal) => [meal, valid.filter((r) => r.meal === meal)]));
  const mealTargets = buildMealTargets(profiles);
  const usage = new Map();
  const previousByMeal = {};
  const plan = [];
  for (let day = 0; day < DAYS; day++) {
    const dayRecipes = MEALS.map((meal) => {
      const lock = locks.find((item) => item.day === day && item.meal === meal);
      const chosen = pickRecipeForSlot(byMeal[meal], lock, usage, previousByMeal[meal], maxReps, mealTargets[meal]);
      usage.set(chosen.id, (usage.get(chosen.id) || 0) + 1);
      previousByMeal[meal] = chosen.id;
      return chosen;
    });
    const p0 = bestPortionsForPerson(dayRecipes, profiles[0]);
    const p1 = bestPortionsForPerson(dayRecipes, profiles[1]);
    for (let idx = 0; idx < MEALS.length; idx++) {
      plan.push({ day, meal: MEALS[idx], recipeId: dayRecipes[idx].id, portions: [p0[idx], p1[idx]] });
    }
  }
  return plan;
}

function accumulateUsage(products, plan, recipeMap, usableDays) {
  const usage = new Map(products.map((p) => [p.id, { used: 0, beforeExpiry: 0 }]));
  for (const item of plan) {
    const recipe = recipeMap.get(item.recipeId);
    const totalPortions = item.portions[0] + item.portions[1];
    for (const ing of recipe.ingredients) {
      const entry = usage.get(ing.productId);
      const amount = ing.amount * totalPortions;
      entry.used += amount;
      if (item.day < usableDays[ing.productId]) entry.beforeExpiry += amount;
    }
  }
  return usage;
}

function buildShoppingAndLeftovers(products, plan, recipeMap, usableDays) {
  const usage = accumulateUsage(products, plan, recipeMap, usableDays);
  const shopping = [];
  const leftovers = [];
  for (const product of products) {
    const { used, beforeExpiry } = usage.get(product.id);
    if (used === 0 && product.stock === 0) continue;
    const usableStock = usableDays[product.id] === 0 ? 0 : Math.min(product.stock, beforeExpiry);
    const needed = Math.max(0, used - usableStock);
    const packages = needed > 0 ? Math.ceil(needed / product.size) : 0;
    const purchased = packages * product.size;
    if (packages > 0) {
      shopping.push({ id: product.id, name: product.name, packages, size: product.size, unit: product.unit, price: product.price, checked: false });
    }
    leftovers.push({
      id: product.id,
      name: product.name,
      unit: product.unit,
      stock: product.stock,
      purchased,
      used,
      remaining: Math.max(0, product.stock + purchased - used),
      expiredStock: usableDays[product.id] < 14 ? Math.max(0, product.stock - beforeExpiry) : 0,
    });
  }
  return { shopping, leftovers };
}

function averageMacro(plan, recipeMap, personIndex, key) {
  let sum = 0;
  for (const item of plan) sum += recipeMap.get(item.recipeId)[key] * item.portions[personIndex];
  return sum / DAYS;
}

function largestGap(plan, recipeMap, profiles) {
  let worst = null;
  for (let person = 0; person < profiles.length; person++) {
    for (const key of MACRO_KEYS) {
      const target = profiles[person][key];
      const avg = averageMacro(plan, recipeMap, person, key);
      const diff = Math.abs(avg - target) / target;
      if (diff > 0.1 && (!worst || diff > worst.diff)) {
        worst = { person, key, avg, target, diff };
      }
    }
  }
  return worst;
}

function formatGapSummary(plan, recipeMap, profiles) {
  const worst = largestGap(plan, recipeMap, profiles);
  if (!worst) {
    return "Propuesta flexible lista: cubre vuestros objetivos diarios aproximados con las recetas disponibles.";
  }
  const [label, unit] = MACRO_LABELS[worst.key];
  const direction = worst.avg < worst.target ? "faltan" : "sobran";
  const who = profiles[worst.person].name || `Persona ${worst.person + 1}`;
  return `Propuesta flexible: con vuestras recetas actuales ${direction} ${label} (${Math.round(worst.avg)} ${unit} frente a ${worst.target} ${unit} al día en ${who}). Podéis usarla tal cual y ajustar raciones o añadir más recetas cuando queráis.`;
}

export function buildFlexiblePlan(data) {
  const { profiles, recipes, products } = data;
  if (!Array.isArray(profiles) || profiles.length !== 2 || !Array.isArray(recipes) || !Array.isArray(products)) {
    throw new Error("Se necesitan dos perfiles, recetas y productos.");
  }
  const productIds = new Set(products.map((product) => product.id));
  const extras = activeExtraNutrients(profiles);
  const valid = filterValidRecipes(recipes, productIds, extras);
  const recipeMap = new Map(valid.map((recipe) => [recipe.id, recipe]));
  const locks = Array.isArray(data.locks) ? data.locks : Array.isArray(data.planLocks) ? data.planLocks : [];
  const options = data.optimizationOptions || {};
  const usableDays = computeUsableDays(products, options.startDate);
  const plan = buildPlanDays(valid, profiles, locks, options.maxRecipeRepetitions);
  const { shopping, leftovers } = buildShoppingAndLeftovers(products, plan, recipeMap, usableDays);
  const gapSummary = formatGapSummary(plan, recipeMap, profiles);
  return { plan, shopping, leftovers, solutionStatus: "flexible", gapSummary };
}
