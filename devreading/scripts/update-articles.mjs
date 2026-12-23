import fs from "node:fs/promises";

const FRU_API = "https://newsletters.fru.dev/api";
const TOPICS = ["engineering", "ai", "product"];

function collectLabels(...values) {
  const labels = [];
  for (const value of values.flat(Infinity)) {
    const label = typeof value === "string"
      ? value.trim()
      : value && typeof value === "object"
        ? String(value.name || value.label || value.value || "").trim()
        : "";
    if (label && !labels.some(existing => existing.toLowerCase() === label.toLowerCase())) {
      labels.push(label);
    }
  }
  return labels;
}

function firstText(...values) {
  return values.find(value => typeof value === "string" && value.trim())?.trim() || null;
}

async function fetchIssues(topic) {
  const url = `${FRU_API}/issues?topic=${encodeURIComponent(topic)}&limit=200`;
  const response = await fetch(url, {
    headers: { "User-Agent": "DevReading/1.0 (scheduled Fru.dev newsletter reader)" }
  });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);

  const payload = await response.json();
  if (!Array.isArray(payload.issues)) {
    throw new Error(`Fru.dev returned an invalid issues response for topic "${topic}".`);
  }

  return payload.issues.map(issue => {
    if (!issue.title || !issue.url || !/^https?:\/\//i.test(issue.url)) return null;

    let publishedAt = null;
    if (issue.date) {
      const parsed = new Date(issue.date);
      if (!Number.isNaN(parsed.getTime())) publishedAt = parsed.toISOString();
    }

    const description = firstText(issue.description, issue.excerpt, issue.summary);
    const sourceTopic = firstText(issue.topic);
    const tags = collectLabels(issue.categories, issue.category, issue.tags, sourceTopic);

    return {
      id: `fru-${issue.url}`,
      title: String(issue.title).trim(),
      url: issue.url,
      source: "Fru.dev",
      newsletter: firstText(issue.newsletter) || "Unknown newsletter",
      author: firstText(issue.author),
      publishedAt,
      topic: sourceTopic,
      feedTopic: topic,
      tags,
      ...(description ? { description } : {})
    };
  }).filter(Boolean);
}

const results = await Promise.allSettled(TOPICS.map(fetchIssues));
const articles = results.flatMap(result =>
  result.status === "fulfilled" ? result.value : []
);
const sourceErrors = results.flatMap((result, index) =>
  result.status === "rejected"
    ? [`Fru.dev (${TOPICS[index]}): ${String(result.reason)}`]
    : []
);

if (articles.length === 0) {
  throw new Error(`Fru.dev returned no usable issues. ${sourceErrors.join(" | ")}`);
}

const unique = new Map();
for (const article of articles) {
  const canonicalUrl = article.url.split("#")[0].replace(/\/$/, "");
  if (!unique.has(canonicalUrl)) unique.set(canonicalUrl, article);
}

const dataset = {
  generatedAt: new Date().toISOString(),
  totalCollected: unique.size,
  articles: [...unique.values()].sort((a, b) =>
    (b.publishedAt || "").localeCompare(a.publishedAt || "")
  ),
  sourceErrors
};

await fs.writeFile("articles.json", JSON.stringify(dataset, null, 2) + "\n", "utf8");
const latestPublishedAt = dataset.articles.find(article => article.publishedAt)?.publishedAt ?? null;
const articlesWithTags = dataset.articles.filter(article => article.tags.length).length;
const articlesWithDescriptions = dataset.articles.filter(article => article.description).length;
console.log(`Collected ${dataset.totalCollected} unique issues from Fru.dev.`);
console.log(`Snapshot generated at: ${dataset.generatedAt}`);
console.log(`Newest published issue: ${latestPublishedAt ?? "date unavailable"}`);
console.log(`Issues with source topic/category labels: ${articlesWithTags}`);
console.log(`Issues with optional source descriptions: ${articlesWithDescriptions}`);
if (sourceErrors.length) console.warn(sourceErrors.join("\n"));
