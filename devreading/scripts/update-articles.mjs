import fs from "node:fs/promises";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";

const FRONTEND_FOCUS_FEED = "https://cprss.s3.amazonaws.com/frontendfoc.us.xml";
const FRU_API = "https://newsletters.fru.dev/api";

async function getText(url) {
  const response = await fetch(url, { headers: { "User-Agent": "DevReading/1.0 (scheduled public feed reader)" } });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.text();
}
async function getJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": "DevReading/1.0 (scheduled public feed reader)" } });
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`);
  return response.json();
}
function toIso(value) {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}
async function frontendFocus() {
  const xml = await getText(FRONTEND_FOCUS_FEED);
  const parsed = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", processEntities: false }).parse(xml);
  const raw = parsed?.rss?.channel?.item ?? parsed?.feed?.entry ?? [];
  const items = Array.isArray(raw) ? raw : [raw];
  return items.map((item, index) => {
    const link = typeof item.link === "string" ? item.link : item.link?.["@_href"] ?? item.guid ?? "";
    let url = "";
    try { url = new URL(String(link), "https://frontendfoc.us/").toString(); } catch {}
    const title = String(item.title ?? "").replace(/\s+/g, " ").trim();
    const rawDescription = String(item.description ?? item.summary ?? item.content ?? "");
    const summary = rawDescription.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 900);
    return {
      id: `frontend-${url || index}`, title, url, source: "Frontend Focus",
      publishedAt: toIso(item.pubDate ?? item.published ?? item.updated),
      summary, tags: ["frontend", "web platform"]
    };
  }).filter(item => item.title && /^https?:/.test(item.url));
}
async function fruIssues() {
  const topics = ["engineering", "ai", "product"];
  const pages = await Promise.all(topics.map(topic =>
    getJson(`${FRU_API}/issues?topic=${encodeURIComponent(topic)}&limit=200`)
  ));
  const items = [];
  for (const page of pages) {
    for (const issue of page.issues ?? []) {
      if (!issue.title || !issue.url || !/^https?:/.test(issue.url)) continue;
      items.push({
        id: `fru-${issue.url}`, title: issue.title, url: issue.url,
        source: "Fru.dev", publishedAt: toIso(issue.date),
        summary: `Issue from ${issue.author || issue.newsletter}. Topic: ${issue.topic || "technology"}.`,
        tags: [issue.topic || "technology", issue.newsletter].filter(Boolean),
        author: issue.author || issue.newsletter
      });
    }
  }
  return items;
}

const results = await Promise.allSettled([frontendFocus(), fruIssues()]);
const articles = results.flatMap(result => result.status === "fulfilled" ? result.value : []);
const sourceErrors = results.flatMap((result, index) => result.status === "rejected"
  ? [`${index === 0 ? "Frontend Focus" : "Fru.dev"}: ${String(result.reason)}`] : []);
if (!articles.length) throw new Error(`Both newsletter sources failed. ${sourceErrors.join(" | ")}`);

const unique = new Map();
for (const article of articles) {
  const key = article.url.split("#")[0].replace(/\/$/, "");
  if (!unique.has(key)) unique.set(key, article);
}
const dataset = {
  generatedAt: new Date().toISOString(),
  totalCollected: unique.size,
  articles: [...unique.values()].sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || "")),
  sourceErrors
};
const output = path.join(process.cwd(), "public", "articles.json");
await fs.mkdir(path.dirname(output), { recursive: true });
await fs.writeFile(output, JSON.stringify(dataset, null, 2) + "\n", "utf8");
console.log(`Wrote ${dataset.totalCollected} unique items to ${output}`);
if (sourceErrors.length) console.warn(sourceErrors.join("\n"));
