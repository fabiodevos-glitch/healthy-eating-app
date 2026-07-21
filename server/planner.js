// Meal-combination solver: picks breakfast + lunch + dinner combos that land
// close to the daily targets, with variety across a week.

const CALORIE_WINDOW = 50; // checklist's "within about 50 kcal" target

// How much each g-of-deviation "costs" in the combo score. Calories and
// protein matter most (those are usually the point of tracking); fiber/sugar/
// sodium are one-directional (only penalized on the "wrong" side of the
// target — more fiber is never bad, less sugar is never bad).
const WEIGHTS = {
  calories: 1,
  protein: 4,
  carbs: 1,
  fat: 2,
};

function saltToSodiumMg(saltGrams) {
  // salt (NaCl) -> sodium: sodium mg ≈ salt g × 1000 / 2.5
  return saltGrams * 400;
}

function pairsOf(list) {
  const pairs = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      pairs.push([list[i], list[j]]);
    }
  }
  return pairs;
}

function sumMealNutrition(meals) {
  const total = { kcal: 0, protein: 0, carbs: 0, sugar: 0, fat: 0, saturatedFat: 0, fiber: 0, salt: 0 };
  for (const m of meals) {
    for (const key of Object.keys(total)) total[key] += m.nutrition[key] || 0;
  }
  for (const key of Object.keys(total)) total[key] = Math.round(total[key] * 10) / 10;
  return total;
}

function buildCombos(meals) {
  const breakfasts = meals.filter((m) => m.mealTypes.includes("breakfast"));
  const lunches = meals.filter((m) => m.mealTypes.includes("lunch"));
  const dinners = meals.filter((m) => m.mealTypes.includes("dinner"));
  const snacks = meals.filter((m) => m.mealTypes.includes("snack"));
  const snackPairs = pairsOf(snacks); // two snacks/day (e.g. pre-workout + one more)

  const combos = [];
  for (const b of breakfasts) {
    for (const l of lunches) {
      if (l.id === b.id) continue; // don't eat literally the same dish twice in one day
      for (const d of dinners) {
        for (const [s1, s2] of snackPairs) {
          combos.push({
            breakfast: b,
            lunch: l,
            dinner: d,
            snacks: [s1, s2],
            nutrition: sumMealNutrition([b, l, d, s1, s2]),
          });
        }
      }
    }
  }
  return combos;
}

/**
 * Lower is better. Calories/protein/carbs/fat are penalized for deviating in
 * either direction from target. Fiber is only penalized if under target;
 * sugar and sodium are only penalized if over target.
 */
function deviationScore(nutrition, targets) {
  let score = 0;

  if (targets.calories != null) {
    score += WEIGHTS.calories * Math.abs(nutrition.kcal - targets.calories);
  }
  if (targets.protein != null) {
    score += WEIGHTS.protein * Math.abs(nutrition.protein - targets.protein);
  }
  if (targets.carbs != null) {
    score += WEIGHTS.carbs * Math.abs(nutrition.carbs - targets.carbs);
  }
  if (targets.fat != null) {
    score += WEIGHTS.fat * Math.abs(nutrition.fat - targets.fat);
  }
  if (targets.fiber != null && nutrition.fiber < targets.fiber) {
    score += 3 * (targets.fiber - nutrition.fiber);
  }
  if (targets.sugar != null && nutrition.sugar > targets.sugar) {
    score += 2 * (nutrition.sugar - targets.sugar);
  }
  if (targets.sodium != null) {
    const sodiumMg = saltToSodiumMg(nutrition.salt);
    if (sodiumMg > targets.sodium) {
      score += 0.02 * (sodiumMg - targets.sodium);
    }
  }

  return Math.round(score * 10) / 10;
}

function withinCalorieWindow(nutrition, targets) {
  if (targets.calories == null) return true;
  return Math.abs(nutrition.kcal - targets.calories) <= CALORIE_WINDOW;
}

/**
 * Options for a single day, best first. Applies a variety penalty for meals
 * used recently (so callers building a week don't get the exact same combo
 * every day), but this is a soft penalty — if the best-fitting combo happens
 * to reuse yesterday's dinner, it'll still show up, just ranked lower.
 */
function rankCombosForDay(combos, targets, recentlyUsedMealIds = new Set()) {
  return combos
    .map((combo) => {
      let score = deviationScore(combo.nutrition, targets);
      for (const meal of [combo.breakfast, combo.lunch, combo.dinner, ...combo.snacks]) {
        if (recentlyUsedMealIds.has(meal.id)) score += 80; // variety nudge
      }
      return { ...combo, score, withinWindow: withinCalorieWindow(combo.nutrition, targets) };
    })
    .sort((a, b) => a.score - b.score);
}

function generateDayOptions(meals, targets, recentlyUsedMealIds = new Set(), count = 3) {
  const combos = buildCombos(meals);
  return rankCombosForDay(combos, targets, recentlyUsedMealIds).slice(0, count);
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function generateWeekPlan(meals, targets, optionsPerDay = 2) {
  const combos = buildCombos(meals);
  const usageCount = new Map(); // mealId -> times used this week
  const recentIds = []; // sliding window of the last 2 days' meal ids

  const week = [];
  for (let i = 0; i < 7; i++) {
    const recentSet = new Set(recentIds);
    const ranked = rankCombosForDay(combos, targets, recentSet).map((c) => {
      // extra penalty for meals overused across the whole week so far,
      // beyond the short-term "recently used" nudge above
      let usageScore = c.score;
      for (const meal of [c.breakfast, c.lunch, c.dinner, ...c.snacks]) {
        usageScore += (usageCount.get(meal.id) || 0) * 40;
      }
      return { ...c, score: usageScore };
    });
    ranked.sort((a, b) => a.score - b.score);

    const dayOptions = ranked.slice(0, optionsPerDay);
    const chosen = dayOptions[0];

    for (const meal of [chosen.breakfast, chosen.lunch, chosen.dinner, ...chosen.snacks]) {
      usageCount.set(meal.id, (usageCount.get(meal.id) || 0) + 1);
    }
    recentIds.push(chosen.breakfast.id, chosen.lunch.id, chosen.dinner.id, ...chosen.snacks.map((s) => s.id));
    if (recentIds.length > 10) recentIds.splice(0, recentIds.length - 10);

    week.push({
      day: DAY_NAMES[i],
      options: dayOptions,
    });
  }

  return week;
}

module.exports = { generateDayOptions, generateWeekPlan, buildCombos, deviationScore };
