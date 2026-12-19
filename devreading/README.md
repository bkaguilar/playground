# DevReading

Static newsletter reading dashboard using **vanilla HTML, CSS and JavaScript**. No React, Next.js, TypeScript, bundler, server runtime, API key or Gmail access.

## Source
- Fru.dev public issue API: https://newsletters.fru.dev/api/issues

Fru.dev is the only content provider. The collector requests the `engineering`, `ai` and `product` topic feeds (up to 200 issues each), deduplicates links and writes `articles.json`. Newsletters listed in Fru.dev—including Frontend Focus—are included through the Fru.dev catalogue. There is no separate Frontend Focus RSS integration.

## Local development
Requires Node.js 20+ only to run the public-source collector. The website itself is static.

```bash
node scripts/update-articles.mjs
node scripts/validate-site.mjs
python3 -m http.server 8080
```

Open http://localhost:8080.

## GitHub Pages
The workflow `.github/workflows/devreading-pages.yml` collects a current Fru.dev snapshot, validates the static files, places the site under `devreading/` in the Pages artifact, and deploys after changes reach `master`. It also refreshes the deployed snapshot daily and supports manual runs.

Expected URL: https://bkaguilar.github.io/playground/devreading/

In repository Settings → Pages, select **GitHub Actions** as the deployment source if needed. GitHub Pages publishing from a private repository requires an eligible paid plan; the published site is public even if the repository is private.

## Features
- Top 10 ranked issues across Fru.dev's newsletter catalogue.
- Seven editable technical-interest categories.
- Per-article matching-interest labels and match score.
- Search across issue titles, newsletter names, authors and topic labels.
- Saved articles in browser local storage.
- Source errors shown in the UI when a Fru.dev topic fails.

## Limitations
- Source snapshot refreshes daily, not on every page load.
- Fru.dev provides issue metadata and links, not full article bodies.
- Saved articles are stored in local browser storage, not synchronized across devices.
- Fru.dev's available categories and refresh cadence can change.
