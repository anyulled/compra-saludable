import { nutrients } from "./nutrients.mjs";
function profileBasis(profile) {
  return {
    age: profile.age,
    height: profile.height,
    weight: profile.weight,
    sex: profile.sex,
    activity: profile.activity,
    calories: profile.calories,
    protein: profile.protein,
    carbs: profile.carbs,
    fat: profile.fat,
    restrictions: profile.restrictions,
    clinicalReview: profile.clinicalReview,
    medicationRisk: profile.medicationRisk,
    otherSafety: profile.otherSafety,
    recommendationBasis: profile.recommendationBasis,
    vitaminDGoalMcg: profile.vitaminDGoalMcg,
    nutritionGoals: profile.nutritionGoals,
    objectiveSource: profile.objectiveSource,
  };
}

function productBasis(product) {
  return {
    id: product.id,
    name: product.name,
    price: product.price,
    size: product.size,
    unit: product.unit,
    stock: product.stock,
    expiresOn: product.expiresOn,
  };
}

function ingredientBasis(ingredient) {
  return {
    name: ingredient.name,
    amount: ingredient.amount,
    unit: ingredient.unit,
    productId: ingredient.productId,
  };
}

function recipeBasis(recipe) {
  return {
    id: recipe.id,
    meal: recipe.meal,
    approved: recipe.approved,
    rating: recipe.rating,
    calories: recipe.calories,
    protein: recipe.protein,
    carbs: recipe.carbs,
    fat: recipe.fat,
    sodiumMg: recipe.sodiumMg,
    fiberG: recipe.fiberG,
    saturatedFatG: recipe.saturatedFatG,
    freeSugarG: recipe.freeSugarG,
    calciumMg: recipe.calciumMg,
    vitaminDMcg: recipe.vitaminDMcg,
    foodGroups: recipe.foodGroups,
    ingredients: (recipe.ingredients || []).map(ingredientBasis),
  };
}

export function planBasis(data) {
  return JSON.stringify([
    "nutrition-variety-v2",
    (data.profiles || []).map(profileBasis),
    (data.products || []).map(productBasis),
    (data.recipes || []).map(recipeBasis),
    data.optimizationOptions || {},
  ]);
}
function mealsForDay(plan, day) {
  return plan.filter((item) => item.day === day);
}

function recipeForItem(item, recipes) {
  return recipes.find((recipe) => recipe.id === item.recipeId);
}

function macroTotals(items, recipes, person) {
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const item of items) {
    const recipe = recipeForItem(item, recipes);
    const portion = item.portions?.[person];
    if (!recipe || !Number.isFinite(portion) || portion <= 0) return null;
    for (const key of Object.keys(totals)) {
      if (!Number.isFinite(recipe[key])) return null;
      totals[key] += recipe[key] * portion;
    }
  }
  return totals;
}

function sodiumTotal(items, recipes, person) {
  let total = 0;
  for (const item of items) {
    const recipe = recipeForItem(item, recipes);
    if (!Number.isFinite(recipe?.sodiumMg) || recipe.sodiumMg < 0) return null;
    total += recipe.sodiumMg * item.portions[person];
  }
  return total;
}

function vitaminDSummary(items, recipes, person) {
  let amount = 0;
  let known = 0;
  for (const item of items) {
    const recipe = recipeForItem(item, recipes);
    if (Number.isFinite(recipe?.vitaminDMcg) && recipe.vitaminDMcg >= 0) {
      amount += recipe.vitaminDMcg * item.portions[person];
      known++;
    }
  }
  return { knownMcg: amount, knownMeals: known, totalMeals: items.length };
}

function nutrientSummaryFor(items, recipes, person, key) {
  let amount = 0;
  let known = 0;
  for (const item of items) {
    const recipe = recipeForItem(item, recipes);
    if (Number.isFinite(recipe?.[key]) && recipe[key] >= 0) {
      amount += recipe[key] * item.portions[person];
      known++;
    }
  }
  return { amount, known, total: items.length };
}

function extraNutrientSummary(items, recipes, person) {
  return Object.fromEntries(
    nutrients.map((nutrient) => [nutrient.key, nutrientSummaryFor(items, recipes, person, nutrient.key)]),
  );
}

export function daySummary(plan, recipes, day, person) {
  const items = mealsForDay(plan, day);
  if (items.length !== 4) return null;
  const totals = macroTotals(items, recipes, person);
  if (!totals) return null;
  return {
    ...totals,
    sodiumMg: sodiumTotal(items, recipes, person),
    extras: extraNutrientSummary(items, recipes, person),
    vitaminD: vitaminDSummary(items, recipes, person),
  };
}
