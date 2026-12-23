import fs from "node:fs/promises";

const FRU_API = "https://newsletters.fru.dev/api";
// Keep this list aligned with Fru.dev's documented /api/issues topic enum.
const TOPICS = [
  "ai", "research", "data", "engineering",
  "chips", "business", "product", "policy"
];
const PAGE_SIZE = 200;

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

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "DevReading/1.0 (scheduled Fru.dev newsletter reader)" }
  });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.json();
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

async function fetchIssues(topic, newsletters) {
  const collected = [];
  for (let offset = 0; offset < 100000; offset += PAGE_SIZE) {
    const url = `${FRU_API}/issues?topic=${encodeURIComponent(topic)}&limit=${PAGE_SIZE}&offset=${offset}`;
    const payload = await fetchJson(url);
    if (!Array.isArray(payload.issues)) {
      throw new Error(`Fru.dev returned an invalid issues response for topic "${topic}".`);
    }

    for (const issue of payload.issues) {
      if (!issue.title || !issue.url || !/^https?:\/\//i.test(issue.url)) continue;

      let publishedAt = null;
      if (issue.date) {
        const parsed = new Date(issue.date);
        if (!Number.isNaN(parsed.getTime())) publishedAt = parsed.toISOString();
      }

      const newsletterSlug = firstText(issue.newsletter);
      const newsletter = newsletterSlug ? newsletters.get(newsletterSlug) : null;
      const newsletterTopics = uniqueLabels(newsletter?.topics);

      collected.push({
        id: `fru-${issue.url}`,
        title: String(issue.title).trim(),
        url: issue.url,
        source: "Fru.dev",
        newsletterSlug,
        newsletter: firstText(newsletter?.name) || newsletterSlug || "Unknown newsletter",
        author: firstText(issue.author, newsletter?.author),
        publishedAt,
        topic: firstText(issue.topic) || topic,
        feedTopics: [topic],
        newsletterTopics,
        newsletterPlatform: firstText(newsletter?.platform),
        newsletterAccess: firstText(newsletter?.access),
        newsletterStatus: firstText(newsletter?.status),
        newsletterPerMonth: Number.isFinite(newsletter?.perMonth) ? newsletter.perMonth : null,
        newsletterLastIssue: firstText(newsletter?.lastIssue),
        newsletterSubscribe: firstText(newsletter?.subscribe)
      });
    }

    if (payload.issues.length < PAGE_SIZE) break;
  }
  console.log(`Fru.dev topic "${topic}": ${collected.length} issues`);
  return collected;
}

const sourceErrors = [];
let newsletters = new Map();
try {
  newsletters = await fetchNewsletterCatalogue();
  console.log(`Loaded ${newsletters.size} newsletter records from Fru.dev.`);
} catch (error) {
  sourceErrors.push(`Fru.dev newsletter catalogue: ${String(error)}`);
  console.warn(sourceErrors.at(-1));
}

const results = await Promise.allSettled(TOPICS.map(topic => fetchIssues(topic, newsletters)));
const articles = results.flatMap(result =>
  result.status === "fulfilled" ? result.value : []
);
sourceErrors.push(...results.flatMap((result, index) =>
  result.status === "rejected"
    ? [`Fru.dev issues (${TOPICS[index]}): ${String(result.reason)}`]
    : []
));

if (articles.length === 0) {
  throw new Error(`Fru.dev returned no usable issues. ${sourceErrors.join(" | ")}`);
}

const unique = new Map();
for (const article of articles) {
  const canonicalUrl = article.url.split("#")[0].replace(/\/$/, "");
  const existing = unique.get(canonicalUrl);
  if (!existing) {
    unique.set(canonicalUrl, article);
    continue;
  }

  // The same issue can be returned by more than one topic query.
  existing.feedTopics = uniqueLabels(existing.feedTopics, article.feedTopics);
  existing.newsletterTopics = uniqueLabels(existing.newsletterTopics, article.newsletterTopics);
  if (!existing.topic && article.topic) existing.topic = article.topic;
  if (!existing.author && article.author) existing.author = article.author;
  if (existing.newsletterPerMonth == null && article.newsletterPerMonth != null) {
    existing.newsletterPerMonth = article.newsletterPerMonth;
  }
}

const normalizedArticles = [...unique.values()].map(article => ({
  ...article,
  feedTopics: uniqueLabels(article.feedTopics)
}));

const dataset = {
  generatedAt: new Date().toISOString(),
  totalCollected: normalizedArticles.length,
  articles: normalizedArticles.sort((a, b) =>
    (b.publishedAt || "").localeCompare(a.publishedAt || "")
  ),
  sourceErrors
};

await fs.writeFile("articles.json", JSON.stringify(dataset, null, 2) + "\n", "utf8");
const latestPublishedAt = dataset.articles.find(article => article.publishedAt)?.publishedAt ?? null;
const articlesWithNewsletterTopics = dataset.articles.filter(article => article.newsletterTopics.length).length;
const articlesWithIssueTopics = dataset.articles.filter(article => article.topic).length;

console.log(`Collected ${dataset.totalCollected} unique issues from Fru.dev.`);
console.log(`Snapshot generated at: ${dataset.generatedAt}`);
console.log(`Newest published issue: ${latestPublishedAt ?? "date unavailable"}`);
console.log(`Issues with newsletter topic metadata: ${articlesWithNewsletterTopics}`);
console.log(`Issues with issue-level topic metadata: ${articlesWithIssueTopics}`);
if (sourceErrors.length) console.warn(sourceErrors.join("\n"));
