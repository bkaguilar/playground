(() => {
  "use strict";
  const INTERESTS = [
    "Frontend architecture and system design",
    "React, TypeScript and JavaScript",
    "CSS, HTML and browser technologies",
    "Web performance and optimization",
    "AI-assisted software engineering",
    "UX, UI engineering and design systems",
    "Developer tools and productivity"
  ];
  const TERMS = {
    "Frontend architecture and system design": ["architecture","system design","frontend architecture","micro frontend","state management","scalability","design pattern","modular"],
    "React, TypeScript and JavaScript": ["react","typescript","javascript","ecmascript","next.js","node.js","component","hook"],
    "CSS, HTML and browser technologies": ["css","html","browser","web platform","dom","web api","webgl","accessibility"],
    "Web performance and optimization": ["performance","optimization","latency","core web vitals","loading","rendering","bundle","caching"],
    "AI-assisted software engineering": ["ai","agent","llm","copilot","coding assistant","prompt","model","automated coding"],
    "UX, UI engineering and design systems": ["ux","ui","design system","user interface","typography","interaction","visual design","component library"],
    "Developer tools and productivity": ["developer tools","tooling","workflow","productivity","ide","testing","debugging","build tool","github"]
  };
  const STORAGE_KEY = "devreading:saved:v1";
  const state = {
    interests: [...INTERESTS],
    articles: [],
    errors: [],
    generatedAt: null,
    query: "",
    saved: loadSaved()
  };
  const el = {
    refresh: document.querySelector("#refresh-button"),
    chips: document.querySelector("#interest-chips"),
    reset: document.querySelector("#reset-interests"),
    count: document.querySelector("#collection-count"),
    updated: document.querySelector("#dataset-date"),
    query: document.querySelector("#search-input"),
    status: document.querySelector("#status-message"),
    list: document.querySelector("#article-list"),
    warning: document.querySelector("#source-warning")
  };

  function loadSaved() {
    try {
      const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(data) ? data.filter(value => typeof value === "string") : [];
    } catch {
      return [];
    }
  }

  function persistSaved() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.saved));
    } catch (error) {
      console.warn("Could not store saved articles:", error);
    }
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[character]);
  }

  function scoreArticle(article) {
    const title = String(article.title || "").toLowerCase();
    const text = [
      title,
      article.summary || "",
      (article.tags || []).join(" "),
      article.author || "",
      article.newsletter || ""
    ].join(" ").toLowerCase();

    const matched = [];
    let points = 0;
    for (const interest of state.interests) {
      const terms = TERMS[interest] || [interest.toLowerCase()];
      const hits = terms.filter(term => text.includes(term));
      if (hits.length) {
        matched.push(interest);
        points += Math.min(hits.length, 3) * 1.5;
        if (terms.some(term => title.includes(term))) points += 2;
      }
    }

    const coverage = state.interests.length ? matched.length / state.interests.length : 0;
    const ageDays = article.publishedAt
      ? Math.max(0, (Date.now() - new Date(article.publishedAt).getTime()) / 86400000)
      : 45;
    const freshness = Math.max(0, 1 - ageDays / 90);
    const relevance = points ? Math.min(1, points / Math.max(5, state.interests.length * 1.4)) : 0;
    return {
      score: Math.round(Math.min(100, relevance * 82 + coverage * 8 + freshness * 10)),
      matched
    };
  }

  function rankedArticles() {
    return state.articles
      .map(article => ({ ...article, ...scoreArticle(article) }))
      .filter(article => state.interests.length === 0 || article.score > 0)
      .sort((a, b) =>
        b.score - a.score ||
        (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0)
      );
  }

  function renderChips() {
    el.chips.innerHTML = INTERESTS.map(interest => {
      const active = state.interests.includes(interest);
      return `<button class="chip${active ? " selected" : ""}" type="button" data-interest="${escapeHtml(interest)}" aria-pressed="${active}">${active ? "✓ " : "+ "}${escapeHtml(interest)}</button>`;
    }).join("");
  }

  function formatDate(value) {
    if (!value || Number.isNaN(Date.parse(value))) return "Date unavailable";
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value));
  }

  function showStatus(message, isError = false) {
    el.status.hidden = false;
    el.status.classList.toggle("error", Boolean(isError));
    el.status.textContent = message;
  }

  function renderArticles() {
    const query = state.query.trim().toLowerCase();
    const items = rankedArticles()
      .filter(article => {
        const searchable = [
          article.title,
          article.summary,
          (article.tags || []).join(" "),
          article.author || "",
          article.newsletter || ""
        ].join(" ").toLowerCase();
        return searchable.includes(query);
      })
      .slice(0, 10);

    el.list.innerHTML = items.map((article, index) => {
      const tags = article.matched.slice(0, 3)
        .map(tag => `<span>${escapeHtml(tag)}</span>`).join("");
      const saved = state.saved.includes(article.id);
      const newsletter = article.newsletter
        ? `<span>${escapeHtml(article.newsletter)}</span><i>·</i>`
        : "";

      return `<article class="article">
        <div class="rank">${String(index + 1).padStart(2, "0")}</div>
        <div class="article-main">
          <div class="article-meta"><span class="source">Fru.dev</span><i>·</i>${newsletter}<span>${escapeHtml(formatDate(article.publishedAt))}</span></div>
          <h3><a href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(article.title)} ↗</a></h3>
          ${article.summary ? `<p>${escapeHtml(article.summary)}</p>` : ""}
          <div class="article-foot">
            <div class="tags">${tags}</div>
            <button class="save${saved ? " is-saved" : ""}" type="button" data-save-id="${escapeHtml(article.id)}" aria-pressed="${saved}">${saved ? "Saved ✓" : "Save for later"}</button>
          </div>
        </div>
        <div class="score"><strong>${article.score}</strong><span>MATCH</span></div>
      </article>`;
    }).join("");

    if (!items.length && state.articles.length) {
      showStatus("No matching articles found. Try another search term or interest.");
    } else if (state.articles.length) {
      el.status.hidden = true;
    }
  }

  function renderWarnings() {
    el.warning.hidden = state.errors.length === 0;
    el.warning.innerHTML = state.errors.length
      ? "<strong>Some Fru.dev topics could not be read.</strong>" +
        state.errors.map(error => `<p>${escapeHtml(error)}</p>`).join("")
      : "";
  }

  async function loadArticles() {
    el.refresh.disabled = true;
    el.refresh.textContent = "Loading…";
    showStatus("Loading the latest Fru.dev newsletter snapshot.");
    try {
      const response = await fetch("./articles.json?refresh=" + Date.now(), { cache: "no-store" });
      if (!response.ok) throw new Error("Dataset request failed (" + response.status + ").");
      const data = await response.json();
      if (!Array.isArray(data.articles)) throw new Error("The article dataset has an invalid format.");

      state.articles = data.articles;
      state.errors = Array.isArray(data.sourceErrors) ? data.sourceErrors : [];
      state.generatedAt = data.generatedAt || null;

      el.count.textContent = state.articles.length + " issues collected";
      el.updated.textContent = state.generatedAt
        ? "Dataset updated: " + new Date(state.generatedAt).toLocaleString() + " · Snapshot generated daily."
        : "Dataset date unavailable.";
      renderWarnings();
      renderChips();
      renderArticles();
    } catch (error) {
      showStatus(error instanceof Error ? error.message : String(error), true);
    } finally {
      el.refresh.disabled = false;
      el.refresh.textContent = "Reload articles ↻";
    }
  }

  el.chips.addEventListener("click", event => {
    const button = event.target.closest("[data-interest]");
    if (!button) return;
    const interest = button.dataset.interest;
    state.interests = state.interests.includes(interest)
      ? state.interests.filter(value => value !== interest)
      : [...state.interests, interest];
    renderChips();
    renderArticles();
  });

  el.reset.addEventListener("click", () => {
    state.interests = [...INTERESTS];
    renderChips();
    renderArticles();
  });

  el.list.addEventListener("click", event => {
    const button = event.target.closest("[data-save-id]");
    if (!button) return;
    const id = button.dataset.saveId;
    state.saved = state.saved.includes(id)
      ? state.saved.filter(value => value !== id)
      : [...state.saved, id];
    persistSaved();
    renderArticles();
  });

  el.query.addEventListener("input", event => {
    state.query = event.target.value;
    renderArticles();
  });

  el.refresh.addEventListener("click", loadArticles);
  renderChips();
  loadArticles();
})();


(() => {
  "use strict";

  const installButton = document.querySelector("#install-button");
  const installHelp = document.querySelector("#install-help");
  let installPrompt = null;

  function showInstallHelp(message) {
    installHelp.textContent = message;
    installHelp.hidden = false;
  }

  function isRunningStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
  }

  function manualInstallInstructions() {
    const ua = navigator.userAgent || "";
    const isAppleMobile = /iPhone|iPad|iPod/i.test(ua);

    if (isAppleMobile) {
      return "To add DevReading to your device, open the Share menu and choose “Add to Home Screen”. Keep “Open as Web App” enabled when that option is shown.";
    }

    return "Open your browser menu and look for “Install app”, “Install DevReading”, or “Add to Home screen”. The exact option depends on your browser. This app has no custom icon; the browser may generate a generic one.";
  }

  if (isRunningStandalone()) {
    installButton.hidden = true;
  } else {
    installButton.textContent = "How to install";
    installButton.addEventListener("click", async () => {
      if (!installPrompt) {
        showInstallHelp(manualInstallInstructions());
        return;
      }

      const prompt = installPrompt;
      installPrompt = null;
      installButton.disabled = true;
      await prompt.prompt();
      const choice = await prompt.userChoice;
      installButton.disabled = false;
      installButton.textContent = "How to install";

      if (choice && choice.outcome === "accepted") {
        showInstallHelp("DevReading was added to your device.");
      } else {
        showInstallHelp("Installation was dismissed. You can try again from your browser menu.");
      }
    });
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    installButton.textContent = "Install app";
    installButton.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    installButton.hidden = true;
    showInstallHelp("DevReading was installed.");
  });

  if ("serviceWorker" in navigator && window.isSecureContext) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js")
        .then(registration => {
          registration.update().catch(() => {});
        })
        .catch(error => {
          console.warn("Service worker registration failed:", error);
        });
    });
  } else {
    showInstallHelp("Offline support requires a browser with service worker support on HTTPS or localhost.");
  }
})();
