const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "..", "data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

const DEFAULT_FIELDS = {
  calories: null,
  protein: null,
  carbs: null,
  fat: null,
  fiber: null, // minimum target, g/day
  sugar: null, // maximum target, g/day
  sodium: null, // maximum target, mg/day (AH product data reports "salt" in
  // grams, not sodium — salt(g) * 400 ≈ sodium(mg); the app converts
  // when comparing against this target so you can keep entering the
  // sodium number your tracking app gives you)
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadSettings() {
  ensureDataDir();
  if (!fs.existsSync(SETTINGS_FILE)) {
    return { ...DEFAULT_FIELDS };
  }
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, "utf8");
    return { ...DEFAULT_FIELDS, ...JSON.parse(raw) };
  } catch (err) {
    console.error("Failed to read settings.json, using defaults:", err.message);
    return { ...DEFAULT_FIELDS };
  }
}

function saveSettings(update) {
  ensureDataDir();
  const current = loadSettings();
  const merged = { ...current };

  for (const key of Object.keys(DEFAULT_FIELDS)) {
    if (key in update) {
      const value = update[key];
      merged[key] = value === "" || value === null || value === undefined ? null : Number(value);
    }
  }

  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(merged, null, 2));
  return merged;
}

module.exports = { loadSettings, saveSettings, DEFAULT_FIELDS };
