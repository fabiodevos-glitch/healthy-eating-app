const form = document.getElementById("search-form");
const input = document.getElementById("search-input");
const status = document.getElementById("status");
const results = document.getElementById("results");

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = input.value.trim();
  if (!q) return;

  status.textContent = "Searching...";
  results.innerHTML = "";

  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();

    if (!res.ok) {
      status.textContent = `Error: ${data.error || "search failed"}`;
      return;
    }

    status.textContent = `${data.count} results for "${data.query}", ranked healthiest first`;
    renderResults(data.products);
  } catch (err) {
    status.textContent = `Error: ${err.message}`;
  }
});

function renderResults(products) {
  results.innerHTML = products.map((p, i) => renderProduct(p, i + 1)).join("");
}

function renderProduct(p, rank) {
  const n = p.nutrition;
  const nutritionHtml = n
    ? `<div class="nutrition-grid">
        ${nutrientCell("kcal", n.kcal, "")}
        ${nutrientCell("protein", n.protein, "g")}
        ${nutrientCell("carbs", n.carbs, "g")}
        ${nutrientCell("sugar", n.sugar, "g")}
        ${nutrientCell("fat", n.fat, "g")}
        ${nutrientCell("sat. fat", n.saturatedFat, "g")}
        ${nutrientCell("fiber", n.fiber, "g")}
        ${nutrientCell("salt", n.salt, "g")}
      </div>`
    : `<p class="no-nutrition">No nutrition data available for this product</p>`;

  return `
    <div class="product-card">
      ${p.image ? `<img src="${p.image}" alt="" loading="lazy" />` : ""}
      <div class="product-info">
        <p class="product-title">#${rank} ${escapeHtml(p.title || "Untitled")}${
    p.score != null ? `<span class="score-badge">Health score ${p.score}</span>` : ""
  }${p.nutriscore ? `<span class="score-badge">Nutri-Score ${p.nutriscore}</span>` : ""}</p>
        <p class="product-meta">${escapeHtml(p.brand || "")} · ${escapeHtml(
    p.salesUnitSize || ""
  )} · ${p.price != null ? "€" + p.price.toFixed(2) : ""}${
    p.unitPriceDescription ? " · " + escapeHtml(p.unitPriceDescription) : ""
  }</p>
        ${nutritionHtml}
        <p style="color:#9c9989;font-size:0.75rem;margin-top:6px;">per ${
          n?.basisQuantity ?? "?"
        }${n?.basisUnit ?? "g"}</p>
      </div>
    </div>`;
}

function nutrientCell(label, value, unit) {
  return `<div><div class="label">${label}</div><div class="value">${
    value != null ? value + unit : "—"
  }</div></div>`;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
