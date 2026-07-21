const btn = document.getElementById("generate-btn");
const status = document.getElementById("status");
const planEl = document.getElementById("plan");

btn.addEventListener("click", async () => {
  status.textContent = "Generating...";
  planEl.innerHTML = "";
  try {
    const res = await fetch("/api/plan/week");
    const data = await res.json();
    if (!res.ok) {
      status.textContent = `Error: ${data.error}`;
      return;
    }
    status.textContent = `Targets: ${data.targets.calories ?? "?"} kcal · ${
      data.targets.protein ?? "?"
    }g protein · ${data.targets.carbs ?? "?"}g carbs · ${data.targets.fat ?? "?"}g fat`;
    renderWeek(data.week);
  } catch (err) {
    status.textContent = `Error: ${err.message}`;
  }
});

function renderWeek(week) {
  planEl.innerHTML = week.map(renderDay).join("");
}

function renderDay(day) {
  return `
    <div class="day-block">
      <h2>${day.day}</h2>
      ${day.options.map((opt, i) => renderOption(opt, i)).join("")}
    </div>`;
}

function renderOption(opt, index) {
  const n = opt.nutrition;
  const badge = opt.withinWindow
    ? `<span class="score-badge">within target</span>`
    : `<span class="score-badge off-target">${Math.round(n.kcal)} kcal</span>`;

  return `
    <div class="plan-option ${index === 0 ? "primary" : ""}">
      <div class="plan-option-header">
        <strong>${index === 0 ? "Best fit" : "Alternate"}</strong> ${badge}
      </div>
      <ul class="plan-meals">
        <li><span class="meal-slot">Breakfast</span> ${escapeHtml(opt.breakfast.name)}</li>
        <li><span class="meal-slot">Lunch</span> ${escapeHtml(opt.lunch.name)}</li>
        <li><span class="meal-slot">Dinner</span> ${escapeHtml(opt.dinner.name)}</li>
        ${opt.snacks
          .map((s) => `<li><span class="meal-slot">Snack</span> ${escapeHtml(s.name)}</li>`)
          .join("")}
      </ul>
      <div class="nutrition-grid">
        ${cell("kcal", n.kcal, "")}
        ${cell("protein", n.protein, "g")}
        ${cell("carbs", n.carbs, "g")}
        ${cell("fat", n.fat, "g")}
        ${cell("fiber", n.fiber, "g")}
        ${cell("sugar", n.sugar, "g")}
      </div>
    </div>`;
}

function cell(label, value, unit) {
  return `<div><div class="label">${label}</div><div class="value">${value}${unit}</div></div>`;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
