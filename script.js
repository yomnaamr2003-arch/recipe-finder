/* ===================================================
   FLAVORFIND — app logic
   Data source: TheMealDB (https://www.themealdb.com/api.php)
   =================================================== */

const API_BASE = "https://www.themealdb.com/api/json/v1/1";

// DOM references
const searchInput   = document.getElementById("searchInput");
const typingDot     = document.getElementById("typingDot");
const statusLine    = document.getElementById("statusLine");
const modeToggle     = document.querySelector(".mode-toggle");
const modeBtns      = document.querySelectorAll(".mode-btn");

const loadingState  = document.getElementById("loadingState");
const emptyState    = document.getElementById("emptyState");
const errorState    = document.getElementById("errorState");
const resultsGrid   = document.getElementById("resultsGrid");
const retryBtn      = document.getElementById("retryBtn");

const overlay        = document.getElementById("detailOverlay");
const overlayScrim   = document.getElementById("overlayScrim");
const cookPanelInner = document.getElementById("cookPanelInner");
const closeBtn        = document.getElementById("closeBtn");

// App state
let currentMode = "name";       // "name" | "ingredient"
let debounceTimer = null;
let activeRequestId = 0;        // guards against out-of-order responses
let lastQuery = "";

const DEBOUNCE_MS = 500;

/* ---------------------------------------------------
   Cuisine color-hashing — the "flavor mesh" signature.
   Each cuisine (the API's "area" field) hashes deterministically
   into one of eight curated accent colors, so the same cuisine
   always reads the same color across cards, chips, and steps.
   --------------------------------------------------- */
const STRIPE_PALETTE = [
  "var(--c0)", "var(--c1)", "var(--c2)", "var(--c3)",
  "var(--c4)", "var(--c5)", "var(--c6)", "var(--c7)",
];

function stripeColorFor(area) {
  const key = (area || "unknown").toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return STRIPE_PALETTE[hash % STRIPE_PALETTE.length];
}

/* ---------------------------------------------------
   Search mode toggle (By Name / By Ingredient)
   --------------------------------------------------- */
modeBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    modeBtns.forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");

    currentMode = btn.dataset.mode;
    modeToggle.dataset.mode = currentMode;
    searchInput.placeholder =
      currentMode === "name" ? "Try “carbonara” or “tacos”…" : "Try “chicken” or “basil”…";

    if (searchInput.value.trim()) {
      queueSearch(searchInput.value.trim());
    }
  });
});

/* ---------------------------------------------------
   Debounced input handling
   --------------------------------------------------- */
searchInput.addEventListener("input", () => {
  const value = searchInput.value.trim();

  clearTimeout(debounceTimer);

  if (!value) {
    typingDot.classList.remove("active");
    resetToIdle();
    return;
  }

  typingDot.classList.add("active");
  statusLine.textContent = `Waiting for you to finish typing…`;

  debounceTimer = setTimeout(() => {
    typingDot.classList.remove("active");
    queueSearch(value);
  }, DEBOUNCE_MS);
});

retryBtn.addEventListener("click", () => {
  if (lastQuery) queueSearch(lastQuery);
});

function resetToIdle() {
  hideAllStates();
  resultsGrid.innerHTML = "";
  statusLine.textContent = "Type a dish or ingredient to begin.";
}

function hideAllStates() {
  loadingState.hidden = true;
  emptyState.hidden = true;
  errorState.hidden = true;
}

/* ---------------------------------------------------
   Search orchestration
   --------------------------------------------------- */
async function queueSearch(query) {
  lastQuery = query;
  const requestId = ++activeRequestId;

  hideAllStates();
  resultsGrid.innerHTML = "";
  loadingState.hidden = false;
  statusLine.textContent = `Searching for “${query}”…`;

  try {
    const meals = await fetchMeals(currentMode, query);

    // Ignore this response if a newer search has started since.
    if (requestId !== activeRequestId) return;

    loadingState.hidden = true;

    if (!meals || meals.length === 0) {
      emptyState.hidden = false;
      statusLine.textContent = `No matches for “${query}”.`;
      return;
    }

    statusLine.textContent = `${meals.length} recipe${meals.length === 1 ? "" : "s"} found for “${query}”.`;
    renderResults(meals);
  } catch (err) {
    if (requestId !== activeRequestId) return;
    loadingState.hidden = true;
    errorState.hidden = false;
    statusLine.textContent = "Something went wrong while searching.";
    console.error("Recipe search failed:", err);
  }
}

/**
 * Fetch meals from TheMealDB by name or by ingredient.
 * The "filter by ingredient" endpoint returns partial records (no
 * instructions/ingredients), so we treat its results as summaries only —
 * full detail is fetched on demand when a card is opened.
 */
async function fetchMeals(mode, query) {
  const endpoint =
    mode === "name"
      ? `${API_BASE}/search.php?s=${encodeURIComponent(query)}`
      : `${API_BASE}/filter.php?i=${encodeURIComponent(query)}`;

  const response = await fetch(endpoint);

  if (!response.ok) {
    throw new Error(`API responded with status ${response.status}`);
  }

  const data = await response.json();
  return data.meals; // null when there are no matches
}

/* ---------------------------------------------------
   Rendering — results grid
   --------------------------------------------------- */
function renderResults(meals) {
  resultsGrid.innerHTML = "";
  const fragment = document.createDocumentFragment();

  meals.forEach((meal, index) => {
    fragment.appendChild(buildCard(meal, index === 0));
  });

  resultsGrid.appendChild(fragment);
}

function buildCard(meal, isFeatured) {
  const card = document.createElement("button");
  card.className = "recipe-card" + (isFeatured ? " featured" : "");
  card.type = "button";
  card.setAttribute("aria-label", `View recipe for ${meal.strMeal}`);

  const stripe = stripeColorFor(meal.strArea);
  card.style.setProperty("--stripe", stripe);

  const dot = document.createElement("span");
  dot.className = "stripe-dot";
  card.appendChild(dot);

  const thumbWrap = document.createElement("div");
  thumbWrap.className = "card-thumb-wrap";

  if (meal.strMealThumb) {
    const img = document.createElement("img");
    img.src = `${meal.strMealThumb}/medium`;
    img.alt = meal.strMeal;
    img.loading = "lazy";
    img.onerror = () => {
      thumbWrap.innerHTML = "";
      thumbWrap.appendChild(buildPlaceholderIcon());
    };
    thumbWrap.appendChild(img);
  } else {
    thumbWrap.appendChild(buildPlaceholderIcon());
  }
  card.appendChild(thumbWrap);

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("p");
  title.className = "card-title";
  title.textContent = meal.strMeal || "Untitled dish";
  body.appendChild(title);

  const chipRow = document.createElement("div");
  chipRow.className = "chip-row";

  if (meal.strArea) {
    chipRow.appendChild(makeChip(meal.strArea, "area"));
  }
  if (meal.strCategory) {
    chipRow.appendChild(makeChip(meal.strCategory, "category"));
  }
  if (!meal.strCategory && !meal.strArea) {
    chipRow.appendChild(makeChip("Uncategorized", "muted"));
  }
  body.appendChild(chipRow);

  card.appendChild(body);

  card.addEventListener("click", () => openDetail(meal.idMeal));

  return card;
}

function makeChip(text, variant) {
  const chip = document.createElement("span");
  chip.className = `chip ${variant}`;
  chip.textContent = text;
  return chip;
}

function buildPlaceholderIcon() {
  const wrap = document.createElement("div");
  wrap.className = "thumb-placeholder";
  wrap.innerHTML = `
    <svg width="36" height="36" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="20" cy="20" r="15" stroke="currentColor" stroke-width="1.4"/>
      <circle cx="20" cy="20" r="9" stroke="currentColor" stroke-width="1.2" stroke-dasharray="2 3"/>
    </svg>`;
  return wrap;
}

/* ---------------------------------------------------
   Detail overlay — fetch full recipe, render cook panel
   --------------------------------------------------- */
async function openDetail(id) {
  overlay.hidden = false;
  document.body.style.overflow = "hidden";
  cookPanelInner.innerHTML = `<p class="mono-status" style="margin-top:3rem;">Loading recipe…</p>`;

  try {
    const response = await fetch(`${API_BASE}/lookup.php?i=${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error(`API responded with status ${response.status}`);

    const data = await response.json();
    const meal = data.meals && data.meals[0];

    if (!meal) {
      cookPanelInner.innerHTML = `<p class="mono-status" style="margin-top:3rem;">Recipe not found</p>`;
      return;
    }

    renderDetail(meal);
  } catch (err) {
    cookPanelInner.innerHTML = `
      <p class="mono-status" style="margin-top:3rem;">Couldn't load this recipe</p>
      <p class="state-sub">Check your connection and try opening it again.</p>`;
    console.error("Recipe detail failed:", err);
  }
}

function renderDetail(meal) {
  const ingredients = extractIngredients(meal);
  const stripe = stripeColorFor(meal.strArea);

  cookPanelInner.innerHTML = "";
  cookPanelInner.style.setProperty("--stripe", stripe);

  if (meal.strMealThumb) {
    const img = document.createElement("img");
    img.className = "detail-hero-img";
    img.src = meal.strMealThumb;
    img.alt = meal.strMeal;
    img.onerror = () => img.remove();
    cookPanelInner.appendChild(img);
  }

  const eyebrow = document.createElement("p");
  eyebrow.className = "detail-eyebrow";
  eyebrow.textContent = meal.strArea ? `${meal.strArea} kitchen` : "Kitchen unknown";
  cookPanelInner.appendChild(eyebrow);

  const title = document.createElement("h2");
  title.className = "detail-title";
  title.id = "detailTitle";
  title.textContent = meal.strMeal || "Untitled dish";
  cookPanelInner.appendChild(title);

  const meta = document.createElement("div");
  meta.className = "detail-meta";
  if (meal.strArea) meta.appendChild(makeChip(meal.strArea, "area"));
  if (meal.strCategory) meta.appendChild(makeChip(meal.strCategory, "category"));
  if (meal.strTags) {
    meal.strTags.split(",").filter(Boolean).forEach((tag) => {
      meta.appendChild(makeChip(tag.trim(), "muted"));
    });
  }
  cookPanelInner.appendChild(meta);

  // Ingredients — checkable list
  const ingSection = document.createElement("div");
  ingSection.className = "detail-section";
  ingSection.innerHTML = `<h3>Ingredients — tap to check off</h3>`;
  const ingList = document.createElement("ul");
  ingList.className = "ingredient-list";

  if (ingredients.length === 0) {
    ingList.innerHTML = `<li class="not-listed">No ingredients listed for this recipe.</li>`;
  } else {
    ingredients.forEach(({ name, measure }) => {
      const li = document.createElement("li");
      li.className = "ingredient-item";
      li.tabIndex = 0;
      li.innerHTML = `
        <span class="ingredient-check">
          <svg width="11" height="9" viewBox="0 0 11 9" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M1 4.5L4 7.5L10 1" stroke="${'#100e17'}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </span>
        <span class="ingredient-amt">${measure || "to taste"}</span>
        <span class="ingredient-name">${name}</span>
      `;
      const toggle = () => li.classList.toggle("checked");
      li.addEventListener("click", toggle);
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
      });
      ingList.appendChild(li);
    });
  }
  ingSection.appendChild(ingList);
  cookPanelInner.appendChild(ingSection);

  // Instructions
  const stepsSection = document.createElement("div");
  stepsSection.className = "detail-section";
  stepsSection.innerHTML = `<h3>Method</h3>`;
  const stepsList = document.createElement("ol");
  stepsList.className = "instructions-list";

  if (meal.strInstructions && meal.strInstructions.trim()) {
    let steps = meal.strInstructions
      .split(/\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (steps.length <= 1) {
      // Some recipes come as one long paragraph — split on sentence boundaries instead.
      steps = meal.strInstructions
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }

    steps.forEach((s, i) => {
      const row = document.createElement("li");
      row.className = "instruction-row";
      const chipColor = STRIPE_PALETTE[i % STRIPE_PALETTE.length];
      row.innerHTML = `
        <span class="step-chip" style="background:${chipColor};">${i + 1}</span>
        <span class="instruction-text">${s}</span>
      `;
      stepsList.appendChild(row);
    });
  } else {
    stepsList.innerHTML = `<li class="not-listed">No method was provided for this recipe.</li>`;
  }
  stepsSection.appendChild(stepsList);
  cookPanelInner.appendChild(stepsSection);

  // Links
  const links = document.createElement("div");
  links.className = "detail-links";
  if (meal.strYoutube) {
    links.innerHTML += `<a class="detail-link" href="${meal.strYoutube}" target="_blank" rel="noopener">▶ Watch on YouTube</a>`;
  }
  if (meal.strSource) {
    links.innerHTML += `<a class="detail-link" href="${meal.strSource}" target="_blank" rel="noopener">Original source</a>`;
  }
  if (links.innerHTML) cookPanelInner.appendChild(links);
}

/**
 * TheMealDB stores up to 20 ingredient/measure pairs as separate
 * strIngredient1..20 / strMeasure1..20 fields. This flattens them into
 * a clean array and skips any empty slots.
 */
function extractIngredients(meal) {
  const list = [];
  for (let i = 1; i <= 20; i++) {
    const name = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (name && name.trim()) {
      list.push({ name: name.trim(), measure: (measure || "").trim() });
    }
  }
  return list;
}

/* ---------------------------------------------------
   Overlay close handlers
   --------------------------------------------------- */
function closeDetail() {
  overlay.hidden = true;
  document.body.style.overflow = "";
}

closeBtn.addEventListener("click", closeDetail);
overlayScrim.addEventListener("click", closeDetail);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !overlay.hidden) closeDetail();
});
