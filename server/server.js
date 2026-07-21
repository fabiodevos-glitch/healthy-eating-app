const http = require("http");
const fs = require("fs");
const path = require("path");
const { searchProducts, getProductDetail } = require("./ahClient");
const { rankByScore, explainScoring } = require("./scoring");
const { loadSettings, saveSettings } = require("./settingsStore");
const { generateWeekPlan } = require("./planner");

// Don't let a stray network error (e.g. a flaky proxy tunnel) take the whole
// server down — log it and keep serving.
process.on("uncaughtException", (err) => console.error("uncaughtException:", err));
process.on("unhandledRejection", (err) => console.error("unhandledRejection:", err));

const PORT = process.env.PORT || 3000;
const CLIENT_DIR = path.join(__dirname, "..", "client");

const MIME_TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
};

async function handleSearch(req, res, query) {
  const q = query.get("q");
  const limit = Math.min(parseInt(query.get("limit") || "10", 10), 20);

  if (!q || !q.trim()) {
    return sendJson(res, 400, { error: "Missing query param 'q'" });
  }

  try {
    const results = await searchProducts(q, limit);

    // Fetch nutrition detail for each search hit, a few at a time (limits load
    // on the AH API / local dev proxy tunnel, and keeps one bad product from
    // taking down the whole search).
    const detailed = await mapWithConcurrency(results, 4, async (p) => {
      try {
        return await getProductDetail(p.webshopId);
      } catch (err) {
        return {
          id: p.webshopId,
          title: p.title,
          brand: p.brand,
          salesUnitSize: p.salesUnitSize,
          error: err.message,
          nutrition: null,
        };
      }
    });

    const ranked = rankByScore(detailed);

    sendJson(res, 200, {
      query: q,
      count: ranked.length,
      scoringExplanation: explainScoring(),
      products: ranked,
    });
  } catch (err) {
    console.error(err);
    sendJson(res, 502, { error: "Failed to fetch from Albert Heijn", detail: err.message });
  }
}

function handlePlanWeek(req, res) {
  let foods;
  try {
    foods = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "foods.json"), "utf8"));
  } catch (err) {
    return sendJson(res, 500, {
      error: "No food catalog found. Run `node buildFoodCatalog.js` in server/ first.",
    });
  }

  const targets = loadSettings();
  const hasAnyTarget = Object.values(targets).some((v) => v != null);
  if (!hasAnyTarget) {
    return sendJson(res, 400, { error: "No targets set yet — fill in Settings first." });
  }

  const week = generateWeekPlan(foods.meals, targets, 2);
  sendJson(res, 200, { targets, week });
}

function handleGetSettings(req, res) {
  sendJson(res, 200, loadSettings());
}

function handleSaveSettings(req, res) {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    try {
      const update = JSON.parse(body || "{}");
      const saved = saveSettings(update);
      sendJson(res, 200, saved);
    } catch (err) {
      sendJson(res, 400, { error: "Invalid JSON body", detail: err.message });
    }
  });
}

async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const i = nextIndex++;
      results[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj, null, 2);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body);
}

function serveStatic(req, res, urlPath) {
  let filePath = urlPath === "/" ? "/index.html" : urlPath;
  filePath = path.join(CLIENT_DIR, filePath);

  // Prevent path traversal
  if (!filePath.startsWith(CLIENT_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      return res.end("Not found");
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/search") {
    return handleSearch(req, res, url.searchParams);
  }

  if (url.pathname === "/api/plan/week" && req.method === "GET") {
    return handlePlanWeek(req, res);
  }

  if (url.pathname === "/api/settings") {
    if (req.method === "GET") return handleGetSettings(req, res);
    if (req.method === "POST") return handleSaveSettings(req, res);
    res.writeHead(405);
    return res.end("Method not allowed");
  }

  return serveStatic(req, res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`Healthy eating app running at http://localhost:${PORT}`);
});
