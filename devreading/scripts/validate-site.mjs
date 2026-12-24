import fs from "node:fs/promises";

const root = new URL("../", import.meta.url);
for (const filename of [
  "index.html",
  "styles.css",
  "app.js",
  "ranking.mjs",
  "articles.json",
  "scripts/update-articles.mjs",
  "scripts/evaluate-ranking.mjs"
]) {
  await fs.access(new URL(filename, root));
}

const html = await fs.readFile(new URL("index.html", root), "utf8");
const app = await fs.readFile(new URL("app.js", root), "utf8");
const ranking = await fs.readFile(new URL("ranking.mjs", root), "utf8");
const data = JSON.parse(await fs.readFile(new URL("articles.json", root), "utf8"));

if (!html.includes("./styles.css") || !html.includes("./app.js")) {
  throw new Error("HTML is missing vanilla assets.");
}
if (!/<script\s+type=["']module["']\s+src=["']\.\/app\.js["']/.test(html)) {
  throw new Error("HTML must load app.js as a browser ES module.");
}
if (!app.includes('from "./ranking.mjs"') || !ranking.includes("export function rankArticles")) {
  throw new Error("The browser and evaluator must use the shared ranking module.");
}
if (/(?:from\s+["'](?:react|next)|import\s+.*(?:react|next)|_next\/|next\/dist)/i.test(html + "\n" + app)) {
  throw new Error("Framework imports or bundled assets were found; keep this project framework-free.");
}
if (!Array.isArray(data.articles)) {
  throw new Error("articles.json must contain an articles array.");
}
for (const [index, article] of data.articles.entries()) {
  if (!article || typeof article.title !== "string" || !article.title.trim()) {
    throw new Error(`Article ${index} is missing a title.`);
  }
  if (typeof article.url !== "string" || !/^https?:\/\//i.test(article.url)) {
    throw new Error(`Article ${index} is missing a valid original URL.`);
  }
  if (article.publishedAt && Number.isNaN(Date.parse(article.publishedAt))) {
    throw new Error(`Article ${index} has an invalid publication date.`);
  }
}
console.log(`Validated static site and shared ranking module: ${data.articles.length} articles.`);
