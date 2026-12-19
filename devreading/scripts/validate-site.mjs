import fs from "node:fs/promises";

for (const filename of ["index.html","styles.css","app.js","articles.json"]) {
  await fs.access(new URL("../"+filename, import.meta.url));
}
const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await fs.readFile(new URL("../app.js", import.meta.url), "utf8");
const data = JSON.parse(await fs.readFile(new URL("../articles.json", import.meta.url), "utf8"));
if (!html.includes("./styles.css") || !html.includes("./app.js")) throw new Error("HTML is missing vanilla assets.");
if (/(?:from\s+["'](?:react|next)|import\s+.*(?:react|next)|_next\/|next\/dist)/i.test(html+"\n"+app)) {
  throw new Error("Framework imports or bundled assets were found; keep this project framework-free.");
}
if (!Array.isArray(data.articles)) throw new Error("articles.json must contain an articles array.");
console.log(`Validated static site: ${data.articles.length} articles.`);
