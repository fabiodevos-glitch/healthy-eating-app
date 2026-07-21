# Healthy Eating App

A personal web app (not for the App Store — just for you) that:

1. Searches foods (e.g. "bread") and ranks them by nutrition, using real
   Albert Heijn product data (per 100g, so a small and large pack are
   compared fairly).
2. Builds a weekly breakfast/lunch/dinner/snack plan that lands close to
   your daily calorie/macro targets.

## Running it locally

No external dependencies to install — everything is built on Node's
built-ins.

```sh
node server/server.js
# or: npm start
```

Then open http://localhost:3000 in your browser.

## Rebuilding the food catalog

`data/foods.json` holds the ~18 meals the weekly planner combines
(breakfast/lunch/dinner/snack options, each with real AH nutrition data
scaled to a realistic portion). To change what's in it — add a food,
adjust a portion, swap an ingredient — edit `MEAL_DEFS` and
`INGREDIENT_SEARCHES` in `server/buildFoodCatalog.js`, then run:

```sh
node server/buildFoodCatalog.js
```

This searches Albert Heijn fresh each time, so it needs internet access
and takes ~30-60 seconds.

## How the Albert Heijn integration works

`server/ahClient.js` talks to `api.ah.nl` — Albert Heijn's own mobile app
API. There's no official public API, so this uses the same endpoints the
AH app itself calls: an anonymous auth token, product search, and product
detail (which includes full nutrition per 100g for packaged products).

This is unofficial and reverse-engineered. It can break if AH changes
their app's API — if search suddenly stops working, that's the most
likely cause. Fresh in-store bakery/deli items (no packaging) often have
no structured nutrition data in AH's own system either — that's a real
data gap, not a bug.

`server/proxyFetch.js` has a fallback path (routing requests through
`curl`) that only activates if an `https_proxy`/`HTTPS_PROXY` environment
variable is set. That was needed in the sandboxed environment this app
was originally built in, which required an HTTP CONNECT proxy for all
outbound traffic. A normal host (your laptop, Railway, Render, etc.) has
no such proxy, so this code path simply never triggers there — nothing to
configure.

## Data persistence

Two files under `data/` hold your data:

- `data/settings.json` — your daily targets (calories, protein, etc.)
- `data/foods.json` — the meal catalog the planner uses

Both are plain JSON files written to disk. If you deploy to a host with
an *ephemeral* filesystem (some serverless platforms reset the disk on
every deploy/restart), your saved settings could be lost on redeploy.
Platforms with a persistent disk or volume (Railway, Render with a disk,
a small VPS, or just your own always-on computer) don't have this
problem. See the deploy notes below.

## Deploying so it's reachable from your phone

Any Node-friendly host works. Two straightforward free-tier options:

**Railway** (recommended — persistent by default, simple git-based deploy):
1. Push this folder to a GitHub repo.
2. On railway.app, "New Project" → "Deploy from GitHub repo" → pick the repo.
3. Railway auto-detects Node and runs `npm start`.
4. Under Settings → Networking, generate a public domain.

**Render**:
1. Push this folder to a GitHub repo.
2. On render.com, "New" → "Web Service" → connect the repo.
3. Build command: (none needed). Start command: `npm start`.
4. Add a small persistent disk mounted at `/app/data` if you want settings
   to survive redeploys (Render's free web services otherwise have an
   ephemeral filesystem).

After deploying, open the URL on your phone and use your browser's "Add
to Home Screen" option so it opens like an app.
