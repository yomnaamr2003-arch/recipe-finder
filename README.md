# Flavorfind — Recipe Finder App

A recipe search app that queries [TheMealDB](https://www.themealdb.com/api.php) by dish name or by ingredient, and displays matching recipes with full ingredient lists and method steps. Built as a Veda Technology frontend internship task, focused on API consumption, `async`/`await`, and dynamic rendering.

**[Live demo →](https://yomnaamr2003-arch.github.io/recipe-finder/)**

## Design

A dark, glassmorphic look with an ambient gradient mesh background. The signature idea: each recipe's cuisine (TheMealDB's `area` field, e.g. "Italian", "Mexican") is hashed into one of eight curated accent colors, so the same cuisine always renders in the same color — as a card glow, a chip, and a step number — turning color into a real navigation cue rather than decoration. Type pairs Bricolage Grotesque (display) with Inter (body) and JetBrains Mono (data/labels).

## Features

- **Search by name or ingredient** — a segmented toggle with a sliding gradient glider switches between TheMealDB's `search.php` and `filter.php` endpoints.
- **Debounced live search** — results update automatically 500ms after the user stops typing, so the API isn't hit on every keystroke.
- **Bento-style results grid** — glass cards with a larger featured result, each tinted by its cuisine's accent color.
- **Interactive cook panel** — a full-height slide-in detail view with a hero image, a checkable ingredient list (tap to strike through as you cook), and numbered method steps, plus links to the video and original source when available.
- **Loading, empty, and error states** — a distinct visual for each: a spinning gradient orb while searching, a "no matches" message, and a retry option if the API call fails.
- **Graceful handling of incomplete data** — missing images fall back to a placeholder icon; missing ingredients, methods, or tags are labeled rather than left blank.

## Tools

- HTML5
- CSS3
- JavaScript (vanilla, ES6+)
- Fetch API
- [TheMealDB API](https://www.themealdb.com/api.php) (free, no key required for the endpoints used)

## Project structure

```
recipe-finder/
├── index.html      Markup and app shell
├── style.css       Design system + layout
├── script.js       Search, fetch, and rendering logic
└── README.md
```

## How it works

1. **Search** — Typing in the search box debounces for 500ms, then calls either:
   - `GET /search.php?s={query}` (by name), or
   - `GET /filter.php?i={query}` (by ingredient)
2. **Results** — Matching meals are rendered as cards. The ingredient-search endpoint only returns summary data (name, thumbnail, id), so full details are fetched on demand.
3. **Detail view** — Clicking a card calls `GET /lookup.php?i={id}` to fetch the full recipe, then flattens TheMealDB's `strIngredient1..20` / `strMeasure1..20` fields into a clean ingredient list and splits the instructions into numbered steps.
4. **Request race handling** — Each search call is tagged with a request id, so if the user types again before a slower response returns, the stale response is discarded instead of overwriting newer results.

## Running locally

No build step or dependencies — it's plain HTML/CSS/JS.

1. Download or clone this folder.
2. Open `index.html` directly in a browser, **or** serve it locally (recommended, avoids any browser file:// quirks):
   ```bash
   npx serve .
   # or
   python3 -m http.server 8080
   ```
3. Visit the local address shown in your terminal.

## Notes on deployment (GitHub Pages)

Because the site is entirely static, it works as-is on GitHub Pages — no build process needed. See the terminal steps below for exact commands.

## Interview questions — quick answers

**Why debounce a search input tied to an API?**
Without debouncing, every keystroke fires a request — for a five-letter word that's five API calls, most of them for a query the user didn't finish typing. Debouncing waits until typing pauses before searching, which cuts unnecessary calls, avoids hammering the API, and prevents older, slower responses from a half-typed query overwriting newer results on screen.

**How would you handle a recipe with missing fields?**
Never assume a field exists — check it, then substitute something sensible: a placeholder icon for a missing image, "to taste" for a missing measurement, and a plain message ("No method was provided") instead of an empty section. The interface should stay legible even with incomplete data, and it should never crash trying to read a field that isn't there.

**How would you cache recent searches?**
A simple approach is an in-memory `Map` keyed by `mode:query`, storing the parsed results; checking the cache before calling `fetch` skips the network entirely for a repeated search in the same session. For anything that should survive a page reload, `localStorage` with a short expiry (e.g. cache entries older than 10–15 minutes are refetched) keeps the cache from serving stale data indefinitely.
