// Thin client for Albert Heijn's unofficial mobile API.
// Reverse-engineered endpoints — see README for notes on why the headers matter.

const { fetchJson } = require("./proxyFetch");

const BASE_URL = "https://api.ah.nl";
const USER_AGENT = "Appie/8.63.0 (Android)"; // AH's edge (Akamai) blocks default/blank UAs
const CLIENT_ID = "appie-android";
const APPLICATION = "AHWEBSHOP"; // required by /mobile-services endpoints

let cachedToken = null;
let tokenExpiresAt = 0;

async function getToken() {
  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt) return cachedToken;

  const res = await fetchJson(`${BASE_URL}/mobile-auth/v1/auth/token/anonymous`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent": USER_AGENT,
    },
    body: JSON.stringify({ clientId: CLIENT_ID }),
  });

  if (!res.ok) {
    throw new Error(`AH auth failed: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  cachedToken = data.access_token;
  // Refresh a bit before actual expiry
  tokenExpiresAt = now + (data.expires_in - 60) * 1000;
  return cachedToken;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// AH's edge/bot-protection occasionally 403s a perfectly normal request for
// no discernible reason (observed ~1 in 10-15 requests under heavy testing).
// A short retry clears it almost every time, so we retry a couple of times
// before giving up for real.
async function ahFetch(path, { retries = 2 } = {}) {
  const token = await getToken();
  const res = await fetchJson(`${BASE_URL}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "User-Agent": USER_AGENT,
      "X-Application": APPLICATION,
    },
  });
  if (!res.ok) {
    if (res.status === 403 && retries > 0) {
      await sleep(600);
      return ahFetch(path, { retries: retries - 1 });
    }
    throw new Error(`AH request failed: ${res.status} ${res.statusText} (${path})`);
  }
  return res.json();
}

/**
 * Search products by free-text query.
 * Returns raw AH search result items (id, title, brand, price, image, etc).
 */
async function searchProducts(query, size = 12) {
  const params = new URLSearchParams({ query, size: String(size) });
  const data = await ahFetch(`/mobile-services/product/search/v2?${params.toString()}`);
  return data.products || [];
}

// Map AH's Dutch nutrientTypeCode -> our normalized field names.
const NUTRIENT_CODE_MAP = {
  "ENER-": "kcalOrKj", // resolved below by unit, since AH returns both kJ and kcal rows
  FAT: "fat",
  FASAT: "saturatedFat",
  CHOAVL: "carbs",
  "SUGAR-": "sugar",
  FIBTG: "fiber",
  "PRO-": "protein",
  SALTEQ: "salt",
};

/**
 * Fetch full product detail, including nutrition per 100g (or per unit if the
 * product isn't sold by weight — see nutritionBasis in the response).
 */
async function getProductDetail(id) {
  const data = await ahFetch(`/mobile-services/product/detail/v4/fir/${id}`);
  const nutrition = extractNutrition(data);
  return {
    id: data.productCard?.webshopId ?? id,
    title: data.productCard?.title,
    brand: data.productCard?.brand,
    salesUnitSize: data.productCard?.salesUnitSize,
    price: data.productCard?.priceBeforeBonus,
    unitPriceDescription: data.productCard?.unitPriceDescription,
    image: data.productCard?.images?.[0]?.url,
    mainCategory: data.productCard?.mainCategory,
    subCategory: data.productCard?.subCategory,
    nutriscore: data.productCard?.properties?.nutriscore?.[0],
    nutrition,
  };
}

function extractNutrition(detail) {
  const headers = detail?.tradeItem?.nutritionalInformation?.nutrientHeaders;
  if (!headers || headers.length === 0) return null;

  // Prefer the "per 100g/ml" header if there are multiple (e.g. per 100g AND per serving)
  const header =
    headers.find((h) => h.nutrientBasisQuantity?.value === 100) || headers[0];

  const basisQuantity = header.nutrientBasisQuantity?.value ?? null;
  const basisUnit = header.nutrientBasisQuantity?.measurementUnitCode?.value ?? null;

  const result = {
    basisQuantity,
    basisUnit, // "g" almost always — confirms values below are per 100g
    kcal: null,
    kj: null,
    fat: null,
    saturatedFat: null,
    carbs: null,
    sugar: null,
    fiber: null,
    protein: null,
    salt: null,
  };

  for (const detailRow of header.nutrientDetail || []) {
    const code = detailRow.nutrientTypeCode?.value;
    const qty = detailRow.quantityContained?.[0];
    if (!qty) continue;

    if (code === "ENER-") {
      if (qty.measurementUnitCode?.value === "kcal") result.kcal = qty.value;
      if (qty.measurementUnitCode?.value === "kJ") result.kj = qty.value;
      continue;
    }
    const field = NUTRIENT_CODE_MAP[code];
    if (field && field !== "kcalOrKj") {
      result[field] = qty.value;
    }
  }

  return result;
}

module.exports = { searchProducts, getProductDetail };
