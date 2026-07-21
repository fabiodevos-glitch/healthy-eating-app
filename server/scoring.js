// Health score for a product, based on nutrition per 100g.
// Positive weights reward a nutrient, negative weights penalize it.
// Tune these to taste — this is meant to be adjusted after seeing real results.
const DEFAULT_WEIGHTS = {
  protein: 2, // reward: more protein per 100g is good
  fiber: 2, // reward: more fiber per 100g is good
  sugar: -1, // penalty: less sugar is good
  saturatedFat: -2, // penalty: less saturated fat is good
  salt: -1, // penalty: less salt is good
};

/**
 * Returns a plain-language explanation of the formula, using whatever
 * weights are currently active (so the UI can show it to the user).
 */
function explainScoring(weights = DEFAULT_WEIGHTS) {
  return (
    `Score = (${weights.protein} × protein g) + (${weights.fiber} × fiber g) ` +
    `${weights.sugar} × sugar g) ${weights.saturatedFat} × sat.fat g) ` +
    `${weights.salt} × salt g), all per 100g. Higher is healthier.`
  );
}

function scoreProduct(nutrition, weights = DEFAULT_WEIGHTS) {
  if (!nutrition) return null;
  const { protein = 0, fiber = 0, sugar = 0, saturatedFat = 0, salt = 0 } = nutrition;
  const score =
    weights.protein * protein +
    weights.fiber * fiber +
    weights.sugar * sugar + // weight is already negative
    weights.saturatedFat * saturatedFat +
    weights.salt * salt;
  return Math.round(score * 10) / 10;
}

function rankByScore(products, weights = DEFAULT_WEIGHTS) {
  const withScores = products.map((p) => ({
    ...p,
    score: scoreProduct(p.nutrition, weights),
  }));
  withScores.sort((a, b) => {
    if (a.score == null && b.score == null) return 0;
    if (a.score == null) return 1; // no data sinks to the bottom
    if (b.score == null) return -1;
    return b.score - a.score; // highest score first
  });
  return withScores;
}

module.exports = { DEFAULT_WEIGHTS, scoreProduct, rankByScore, explainScoring };
