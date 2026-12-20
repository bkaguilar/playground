import fs from "node:fs/promises";

for (const filename of [
  "index.html",
  "styles.css",
  "app.js",
  "articles.json",
  "manifest.webmanifest",
  "sw.js"
]) {
  await fs.access(new URL("../" + filename, import.meta.url));
}

const html = await fs.readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await fs.readFile(new URL("../app.js", import.meta.url), "utf8");
const manifest = JSON.parse(await fs.readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
const worker = await fs.readFile(new URL("../sw.js", import.meta.url), "utf8");
const data = JSON.parse(await fs.readFile(new URL("../articles.json", import.meta.url), "utf8"));

if (!html.includes("./styles.css") || !html.includes("./app.js")) {
  throw new Error("HTML is missing vanilla assets.");
}
if (!html.includes("./manifest.webmanifest")) {
  throw new Error("HTML is missing the web app manifest.");
}
if (!app.includes('navigator.serviceWorker.register("./sw.js")')) {
  throw new Error("The app does not register its service worker.");
}
if (!manifest.name || !manifest.start_url || !manifest.scope || manifest.display !== "standalone") {
  throw new Error("The web app manifest is missing required application metadata.");
}
if (Object.prototype.hasOwnProperty.call(manifest, "icons")) {
  throw new Error("This PWA change must not add manifest icons.");
}
if (!worker.includes('addEventListener("install"') || !worker.includes('addEventListener("fetch"')) {
  throw new Error("The service worker is missing install or fetch handling.");
}
if (/(?:from\s+["'](?:react|next)|import\s+.*(?:react|next)|_next\/|next\/dist)/i.test(html + "\n" + app)) {
  throw new Error("Framework imports or bundled assets were found; keep this project framework-free.");
}
if (!Array.isArray(data.articles)) {
  throw new Error("articles.json must contain an articles array.");
}

console.log(`Validated static PWA: ${data.articles.length} articles.`);
