import fs from "node:fs/promises";

const FRU_API = "https://newsletters.fru.dev/api";
const PAGE_SIZE = 200;
const MAX_ISSUE_PAGES = 100;
const LOOKBACK_DAYS = 45;
const MIN_REQUEST_INTERVAL_MS = 1_200;
const REQUEST_TIMEOUT_MS = 20_000;
let lastRequestAt = 0;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchJson(url) {
  const wait = MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestAt);
  if (wait > 0) await sleep(wait);

  let attempt = 0;
  while (true) {
    lastRequestAt = Date.now();
    const response = await fetch(url, {
      headers: { "User-Agent": "DevReading/1.0 (scheduled Fru.dev newsletter reader)" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });

    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      const retryHeader = response.headers.get("retry-after");
      const retrySeconds = Number(retryHeader);
      const retryDate = retryHeader ? Date.parse(retryHeader) : NaN;
      const retryMs = Number.isFinite(retrySeconds) && retrySeconds > 0
        ? retrySeconds * 1000
        : Number.isFinite(retryDate)
          ? Math.max(0, retryDate - Date.now())
          : 1_000 * (2 ** attempt);
      await sleep(retryMs);
      attempt += 1;
      continue;
    }

    if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
    return response.json();
  }
}

function firstText(...values) {
  return values.find(value => typeof value === "string" && value.trim())?.trim() || null;
}

function uniqueLabels(...values) {
  const labels = [];
  for (const value of values.flat(Infinity)) {
    const label = typeof value === "string"
      ? value.trim()
      : value && typeof value === "object"
        ? firstText(value.name, value.label, value.value)
        : null;
    if (label && !labels.some(item => item.toLowerCase() === label.toLowerCase())) {
      labels.push(label);
    }
  }
  return labels;
}

async function fetchNewsletterCatalogue() {
  const firstPage = await fetchJson(`${FRU_API}/newsletters?limit=${PAGE_SIZE}&offset=0`);
  if (!Array.isArray(firstPage.newsletters)) {
    throw new Error("Fru.dev returned an invalid newsletters catalogue.");
  }

  const total = Number.isFinite(firstPage.count) ? firstPage.count : firstPage.newsletters.length;
  const pages = [firstPage.newsletters];
  for (let offset = PAGE_SIZE; offset < total; offset += PAGE_SIZE) {
    const page = await fetchJson(`${FRU_API}/newsletters?limit=${PAGE_SIZE}&offset=${offset}`);
    if (!Array.isArray(page.newsletters)) {
      throw new Error(`Fru.dev returned an invalid newsletters page at offset ${offset}.`);
    }
    pages.push(page.newsletters);
  }

  const catalogue = new Map();
  for (const newsletter of pages.flat()) {
    if (newsletter.slug) catalogue.set(String(newsletter.slug), newsletter);
  }
  return catalogue;
}

async function fetchRecentIssues(since, newsletters) {
  // Broad and topic-filtered issue endpoints can exceed Fru.dev's effective
  // offset range. Query only newsletters whose catalogue lastIssue is within
  // the requested window, keeping each result set independent and bounded.
  const activeNewsletters = [...newsletters.values()].filter(newsletter => {
    const lastIssue = String(newsletter.lastIssue || "").slice(0, 10);
    return /^\\d{4}-\\d{2}-\\d{2}$/.test(lastIssue) && lastIssue >= since;
  });
  const skippedNewsletters = newsletters.size - activeNewsletters.length;

  if (activeNewsletters.length === 0) {
    throw new Error(`Fru.dev has no newsletters with a catalogue issue date since ${since}.`);
  }
  console.log(`Skipping ${skippedNewsletters} newsletters with no verifiable recent catalogue issue date.`);

  console.log(
    `Querying ${activeNewsletters.length} newsletters with a latest issue since ${since}.`
  );

  const collected = [];
  for (const [newsletterIndex, newsletter] of activeNewsletters.entries()) {
    const seenPageSignatures = new Set();
    let reachedEnd = false;

    for (let pageIndex = 0; pageIndex < MAX_ISSUE_PAGES; pageIndex += 1) {
      const offset = pageIndex * PAGE_SIZE;
      const url = new URL(`${FRU_API}/issues`);
      url.searchParams.set("since", since);
      url.searchParams.set("newsletter", String(newsletter.slug));
      url.searchParams.set("limit", String(PAGE_SIZE));
      url.searchParams.set("offset", String(offset));

      const payload = await fetchJson(url.toString());
      if (!Array.isArray(payload.issues)) {
        throw new Error(
          `Fru.dev returned an invalid issues response for newsletter "${newsletter.slug}".`
        );
      }

      const pageSignature = payload.issues
        .map(issue => String(issue.url || issue.title || ""))
        .join("\\n");
      if (pageSignature && seenPageSignatures.has(pageSignature)) {
        throw new Error(
          `Fru.dev repeated the issues page for newsletter "${newsletter.slug}" at offset ${offset}; pagination stopped.`
        );
      }
      if (pageSignature) seenPageSignatures.add(pageSignature);

      collected.push(...payload.issues);
      if (payload.issues.length < PAGE_SIZE) {
        reachedEnd = true;
        break;
      }
    }

    if (!reachedEnd) {
      throw new Error(
        `Fru.dev exceeded the ${MAX_ISSUE_PAGES}-page safety limit for newsletter "${newsletter.slug}".`
      );
    }

    if ((newsletterIndex + 1) % 25 === 0 || newsletterIndex + 1 === activeNewsletters.length) {
      console.log(
        `Queried ${newsletterIndex + 1}/${activeNewsletters.length} active newsletters; ${collected.length} issues read.`
      );
    }
  }

  return collected;
}
function normalizeIssue(issue, newsletters) {
  if (!issue.title || !issue.url || !/^https?:\/\//i.test(issue.url)) return null;

  let publishedAt = null;
  if (issue.date) {
    const parsed = new Date(issue.date);
    if (!Number.isNaN(parsed.getTime())) publishedAt = parsed.toISOString();
  }

  const newsletterSlug = firstText(issue.newsletter);
  const newsletter = newsletterSlug ? newsletters.get(newsletterSlug) : null;

  return {
    id: `fru-${issue.url}`,
    title: String(issue.title).trim(),
    url: issue.url,
    source: "Fru.dev",
    newsletterSlug,
    newsletter: firstText(newsletter?.name) || newsletterSlug || "Unknown newsletter",
    author: firstText(issue.author, newsletter?.author),
    publishedAt,
    topic: firstText(issue.topic),
    newsletterTopics: uniqueLabels(newsletter?.topics),
    newsletterPlatform: firstText(newsletter?.platform),
    newsletterAccess: firstText(newsletter?.access),
    newsletterStatus: firstText(newsletter?.status),
    newsletterPerMonth: Number.isFinite(newsletter?.perMonth) ? newsletter.perMonth : null,
    newsletterLastIssue: firstText(newsletter?.lastIssue),
    newsletterSubscribe: firstText(newsletter?.subscribe)
  };
}

const now = new Date();
const sinceDate = new Date(now.getTime() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
const since = sinceDate.toISOString().slice(0, 10);
const sourceErrors = [];

let newsletters = new Map();
try {
  newsletters = await fetchNewsletterCatalogue();
  console.log(`Loaded ${newsletters.size} newsletter records from Fru.dev.`);
} catch (error) {
  sourceErrors.push(`Fru.dev newsletter catalogue: ${String(error)}`);
  console.warn(sourceErrors.at(-1));
}

if (newsletters.size === 0) {
  throw new Error(`Fru.dev newsletter catalogue is required for per-newsletter issue collection.`);
}

const rawIssues = await fetchRecentIssues(since, newsletters);
const unique = new Map();
for (const rawIssue of rawIssues) {
  const article = normalizeIssue(rawIssue, newsletters);
  if (!article) continue;
  const canonicalUrl = article.url.split("#")[0].replace(/\/$/, "");
  const existing = unique.get(canonicalUrl);

  if (!existing) {
    unique.set(canonicalUrl, article);
    continue;
  }

  // When the source returns duplicate URLs, keep the richest issue metadata.
  if (!existing.topic && article.topic) existing.topic = article.topic;
  if (!existing.newsletterSlug && article.newsletterSlug) {
    Object.assign(existing, article);
  }
  existing.newsletterTopics = uniqueLabels(existing.newsletterTopics, article.newsletterTopics);
}

const articles = [...unique.values()].sort((a, b) =>
  (b.publishedAt || "").localeCompare(a.publishedAt || "")
);

if (articles.length === 0) {
  throw new Error(`Fru.dev returned no usable issues since ${since}. ${sourceErrors.join(" | ")}`);
}

const dataset = {
  generatedAt: new Date().toISOString(),
  since,
  lookbackDays: LOOKBACK_DAYS,
  totalCollected: articles.length,
  articles,
  sourceErrors
};

await fs.writeFile("articles.json", JSON.stringify(dataset, null, 2) + "\n", "utf8");
const latestPublishedAt = articles.find(article => article.publishedAt)?.publishedAt ?? null;
const articlesWithNewsletterMetadata = articles.filter(article =>
  article.newsletterSlug && (
    article.newsletterPlatform ||
    article.newsletterAccess ||
    article.newsletterStatus ||
    article.newsletterTopics.length ||
    article.newsletterSubscribe
  )
).length;

console.log(`Collected ${dataset.totalCollected} unique issues from Fru.dev since ${since}.`);
console.log(`Snapshot generated at: ${dataset.generatedAt}`);
console.log(`Newest published issue: ${latestPublishedAt ?? "date unavailable"}`);
console.log(`Issues enriched with newsletter catalogue metadata: ${articlesWithNewsletterMetadata}`);
if (sourceErrors.length) console.warn(sourceErrors.join("\n"));
