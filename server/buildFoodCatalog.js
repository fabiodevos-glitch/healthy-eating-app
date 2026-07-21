// One-off script: search AH for each ingredient Fabio actually eats, grab
// real per-100g nutrition, and assemble them into breakfast/lunch/dinner
// "meals" (an ingredient list + realistic portion sizes) with aggregated
// totals. Writes data/foods.json, which the meal-planner solver reads.
//
// Run with: node buildFoodCatalog.js

const fs = require("fs");
const path = require("path");
const { searchProducts, getProductDetail } = require("./ahClient");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// query -> pick the Nth result that actually has nutrition data (0 = first)
const INGREDIENT_SEARCHES = {
  banana: { query: "banaan", pickIndex: 0 },
  eggs: { query: "scharreleieren", pickIndex: 0 },
  brownBread: { query: "bruin brood heel", pickIndex: 0 },
  jam: { query: "jam aardbei", pickIndex: 0 },
  honey: { query: "honing", pickIndex: 0 },
  deliMeatHam: { query: "achterham", pickIndex: 0 },
  smokedSalmon: { query: "gerookte zalm", pickIndex: 0 },
  greekYogurt: { query: "griekse yoghurt", pickIndex: 0 },
  microwaveRice: { query: "kant-en-klaar rijst", pickIndex: 0 },
  rice: { query: "kant-en-klaar zilvervliesrijst", pickIndex: 0 }, // ready-to-eat, so portions reflect what you'd actually plate
  salmonFillet: { query: "zalmfilet", pickIndex: 0 },
  chickenBreast: { query: "kipfilet", pickIndex: 0 },
  currySauce: { productId: 596151 }, // Maggi Curry kokossaus — a ready jarred sauce; plain "kerrie" searches kept surfacing dry seasoning concentrates meant to be diluted, which wildly overstated calories
  mixedVegetables: { query: "roerbakgroente", pickIndex: 0 },
  broccoli: { query: "broccoli", pickIndex: 0 },
  pasta: { query: "penne", pickIndex: 0 },
  minceMeat: { query: "half om half gehakt", pickIndex: 0 },
  tomatoSauce: { query: "pastasaus tomaat", pickIndex: 0 },
  tortillaWrap: { query: "tortilla wraps", pickIndex: 0 },
  bellPepper: { query: "paprika rood", pickIndex: 0 },
  lettuce: { query: "krop sla", pickIndex: 0 },
  sweetcorn: { query: "maïs blik", pickIndex: 0 },
  sausage: { query: "rookworst", pickIndex: 0 },
  fries: { query: "frites oven", pickIndex: 0 },
  kwark: { query: "magere kwark", pickIndex: 0 }, // high-protein, low-fat Dutch dairy staple
  proteinPudding: { productId: 575532 }, // AH Protein pudding vanille — ready protein "toetje"
  tuna: { query: "tonijn water", pickIndex: 0 }, // canned, in water (not oil) — leaner, quick lunch
};

async function findIngredient(key, { query, pickIndex, productId }) {
  if (productId) {
    const detail = await getProductDetail(productId);
    console.log(`  - ${key}: ${detail.title} (${detail.nutrition?.kcal ?? "?"} kcal/100g) [by id]`);
    return detail;
  }
  const results = await searchProducts(query, 8);
  let found = null;
  let attempts = 0;
  for (const p of results) {
    if (attempts > 6) break;
    try {
      const detail = await getProductDetail(p.webshopId);
      if (detail.nutrition && detail.nutrition.kcal != null) {
        found = detail;
        if (attempts >= pickIndex) break;
        attempts++;
      }
    } catch (e) {
      // skip
    }
    await sleep(150);
  }
  if (!found) {
    console.warn(`  ! No nutrition data found for "${key}" (query: ${query})`);
  } else {
    console.log(`  - ${key}: ${found.title} (${found.nutrition.kcal} kcal/100g)`);
  }
  return found;
}

// scale a per-100g nutrition object to `grams`
function scale(nutrition, grams) {
  const factor = grams / 100;
  const round1 = (v) => (v == null ? 0 : Math.round(v * factor * 10) / 10);
  return {
    kcal: round1(nutrition.kcal),
    protein: round1(nutrition.protein),
    carbs: round1(nutrition.carbs),
    sugar: round1(nutrition.sugar),
    fat: round1(nutrition.fat),
    saturatedFat: round1(nutrition.saturatedFat),
    fiber: round1(nutrition.fiber),
    salt: round1(nutrition.salt),
  };
}

function sumNutrition(list) {
  const total = { kcal: 0, protein: 0, carbs: 0, sugar: 0, fat: 0, saturatedFat: 0, fiber: 0, salt: 0 };
  for (const n of list) {
    for (const key of Object.keys(total)) total[key] += n[key] || 0;
  }
  for (const key of Object.keys(total)) total[key] = Math.round(total[key] * 10) / 10;
  return total;
}

async function main() {
  console.log("Searching AH for each ingredient...");
  const ingredients = {};
  for (const [key, spec] of Object.entries(INGREDIENT_SEARCHES)) {
    ingredients[key] = await findIngredient(key, spec);
    await sleep(200);
  }

  // Meal definitions: name, mealTypes, and [ingredientKey, grams] pairs.
  // Portions are sized for a ~2300 kcal/day target with a morning workout —
  // bigger than a "light eater" default, which is what pushed v1 of this
  // catalog ~750-1000 kcal/day short of target. Snacks are separate,
  // smaller items (the pre-workout banana + a second snack) that combine
  // with breakfast/lunch/dinner rather than replacing them.
  const MEAL_DEFS = [
    {
      name: "Banana (pre-workout)",
      mealTypes: ["snack"],
      parts: [["banana", 120]],
    },
    {
      name: "Greek yogurt with honey (snack)",
      mealTypes: ["snack"],
      parts: [
        ["greekYogurt", 150],
        ["honey", 10],
      ],
    },
    {
      name: "Bread with jam (snack)",
      mealTypes: ["snack"],
      parts: [
        ["brownBread", 40],
        ["jam", 20],
      ],
    },
    {
      name: "Protein pudding (snack)",
      mealTypes: ["snack"],
      parts: [["proteinPudding", 200]],
    },
    {
      name: "Kwark with honey and banana",
      mealTypes: ["breakfast", "lunch", "snack"],
      parts: [
        ["kwark", 250],
        ["honey", 15],
        ["banana", 100],
      ],
    },
    {
      name: "Tuna on bread",
      mealTypes: ["lunch"],
      parts: [
        ["brownBread", 100],
        ["tuna", 110],
      ],
    },
    {
      name: "Eggs and bread with ham",
      mealTypes: ["breakfast"],
      parts: [
        ["eggs", 150], // ~3 eggs
        ["brownBread", 90],
        ["deliMeatHam", 40],
      ],
    },
    {
      name: "Bread with jam, honey and banana",
      mealTypes: ["breakfast"],
      parts: [
        ["brownBread", 110],
        ["jam", 40],
        ["honey", 25],
        ["banana", 130],
      ],
    },
    {
      name: "Bread with deli ham and banana",
      mealTypes: ["breakfast", "lunch"],
      parts: [
        ["brownBread", 110],
        ["deliMeatHam", 90],
        ["banana", 100],
      ],
    },
    {
      name: "Smoked salmon on bread",
      mealTypes: ["breakfast", "lunch"],
      parts: [
        ["brownBread", 110],
        ["smokedSalmon", 100],
      ],
    },
    {
      name: "Greek yogurt with banana and honey",
      mealTypes: ["breakfast", "lunch"],
      parts: [
        ["greekYogurt", 300],
        ["banana", 120],
        ["honey", 20],
      ],
    },
    {
      name: "Microwave rice meal (large)",
      mealTypes: ["lunch"],
      parts: [["microwaveRice", 400]],
    },
    {
      name: "Salmon, rice and broccoli",
      mealTypes: ["dinner"],
      parts: [
        ["salmonFillet", 200],
        ["rice", 220], // ready-to-eat rice, so this is a real plate portion
        ["broccoli", 150],
      ],
    },
    {
      name: "Curry chicken rice with vegetables",
      mealTypes: ["dinner"],
      parts: [
        ["chickenBreast", 230],
        ["currySauce", 130],
        ["rice", 220],
        ["mixedVegetables", 100],
      ],
    },
    {
      name: "Pasta with minced meat and tomato sauce",
      mealTypes: ["dinner"],
      parts: [
        ["pasta", 140],
        ["minceMeat", 165],
        ["tomatoSauce", 180],
      ],
    },
    {
      name: "Burrito bowl (chicken, rice, pepper, salad, corn)",
      mealTypes: ["dinner"],
      parts: [
        ["tortillaWrap", 70],
        ["chickenBreast", 190],
        ["rice", 150],
        ["bellPepper", 80],
        ["lettuce", 40],
        ["sweetcorn", 90],
      ],
    },
    {
      name: "Sausage with rice",
      mealTypes: ["dinner"],
      parts: [
        ["sausage", 180],
        ["rice", 200],
      ],
    },
    {
      name: "Sausage with fries",
      mealTypes: ["dinner"],
      parts: [
        ["sausage", 180],
        ["fries", 240],
      ],
    },
  ];

  console.log("\nAssembling meals...");
  const meals = [];
  for (const def of MEAL_DEFS) {
    const missing = def.parts.filter(([key]) => !ingredients[key]);
    if (missing.length > 0) {
      console.warn(`  ! Skipping "${def.name}" — missing data for: ${missing.map((m) => m[0]).join(", ")}`);
      continue;
    }
    const scaledParts = def.parts.map(([key, grams]) => ({
      ingredient: key,
      title: ingredients[key].title,
      grams,
      nutrition: scale(ingredients[key].nutrition, grams),
    }));
    const nutrition = sumNutrition(scaledParts.map((p) => p.nutrition));
    meals.push({
      id: def.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      name: def.name,
      mealTypes: def.mealTypes,
      parts: scaledParts,
      nutrition,
    });
    console.log(`  - ${def.name}: ${nutrition.kcal} kcal, ${nutrition.protein}g protein`);
  }

  const outPath = path.join(__dirname, "..", "data", "foods.json");
  fs.writeFileSync(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), meals }, null, 2));
  console.log(`\nSaved ${meals.length} meals to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
