const form = document.getElementById("settings-form");
const status = document.getElementById("status");

async function loadSettings() {
  const res = await fetch("/api/settings");
  const settings = await res.json();
  for (const [key, value] of Object.entries(settings)) {
    const input = form.elements.namedItem(key);
    if (input && value != null) input.value = value;
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form).entries());

  status.textContent = "Saving...";
  try {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error("Save failed");
    status.textContent = "Saved. These targets will be here next time you open the app.";
  } catch (err) {
    status.textContent = `Error: ${err.message}`;
  }
});

loadSettings();
