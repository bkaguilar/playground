import { DEFAULT_INTERESTS, rankArticles } from "./ranking.mjs";

(() => {
  "use strict";
  const INTERESTS = DEFAULT_INTERESTS;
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

  function rankedArticles() {
    return rankArticles(state.articles, state.interests);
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
          article.description || "",
          article.topic || "",
          (article.tags || []).join(" "),
          (article.newsletterTopics || []).join(" "),
          (article.feedTopics || []).join(" "),
          article.author || "",
          article.newsletter || "",
          article.newsletterPlatform || "",
          article.newsletterAccess || "",
          article.newsletterStatus || ""
        ].join(" ").toLowerCase();
        return searchable.includes(query);
      })
      .slice(0, 10);

    el.list.innerHTML = items.map((article, index) => {
      const interestEntries = Object.entries(article.interestScores)
        .filter(([, score]) => score > 0)
        .sort((a, b) => b[1] - a[1]);
      const directMatches = interestEntries
        .filter(([interest]) => {
          const evidence = article.evidence[interest];
          return evidence.titleMatches.length || evidence.descriptionMatches.length;
        })
        .slice(0, 3)
        .map(([interest, score]) => {
          const evidence = article.evidence[interest];
          const source = evidence.titleMatches.length ? "Title" : "Description";
          return `<span title="${source} match: ${score}/100">${escapeHtml(interest)} · ${source} · ${score}</span>`;
        });
      const topicMatches = interestEntries
        .filter(([interest]) => {
          const evidence = article.evidence[interest];
          return !evidence.titleMatches.length && !evidence.descriptionMatches.length;
        })
        .slice(0, 2)
        .map(([interest, score]) =>
          `<span class="topic-match" title="Broad topic metadata: ${score}/100">${escapeHtml(interest)} · Topic · ${score}</span>`
        );
      const matches = [...directMatches, ...topicMatches].join("");

      const saved = state.saved.includes(article.id);
      const newsletter = article.newsletter
        ? `<span>${escapeHtml(article.newsletter)}</span><i>·</i>`
        : "";
      const topic = article.topic
        ? `<span>${escapeHtml(article.topic)}</span><i>·</i>`
        : "";

      return `<article class="article">
        <div class="rank">${String(index + 1).padStart(2, "0")}</div>
        <div class="article-main">
          <div class="article-meta"><span class="source">Fru.dev</span><i>·</i>${newsletter}${topic}<span>${escapeHtml(formatDate(article.publishedAt))}</span></div>
          <h3><a href="${escapeHtml(article.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(article.title)} ↗</a></h3>
          ${article.description ? `<p>${escapeHtml(article.description)}</p>` : ""}
          <div class="article-foot">
            <div class="tags">${matches || "<span>No selected-interest match details</span>"}</div>
            <button class="save${saved ? " is-saved" : ""}" type="button" data-save-id="${escapeHtml(article.id)}" aria-pressed="${saved}">${saved ? "Saved ✓" : "Save for later"}</button>
          </div>
        </div>
        <div class="score">
          <strong>${article.relevance}</strong>
          <span>RELEVANCE</span>
          <small>Freshness ${article.freshness}</small>
        </div>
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
      const newest = state.articles.reduce((latest, article) => {
        const timestamp = Date.parse(article.publishedAt || "");
        return Number.isFinite(timestamp) ? Math.max(latest, timestamp) : latest;
      }, 0);
      const newestLabel = newest ? formatDate(new Date(newest).toISOString()) : "date unavailable";
      el.updated.textContent = (state.generatedAt
        ? "Snapshot generated: " + new Date(state.generatedAt).toLocaleString()
        : "Snapshot date unavailable") + " · Newest issue: " + newestLabel;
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
