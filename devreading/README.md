# DevReading

Static newsletter reading dashboard using **vanilla HTML, CSS and JavaScript**. No React, Next.js, TypeScript, bundler, server runtime, API key or Gmail access.

## Sources
- Frontend Focus RSS: https://cprss.s3.amazonaws.com/frontendfoc.us.xml
- Fru.dev public issue API: https://newsletters.fru.dev/api/issues

The collector reads Frontend Focus RSS and asks Fru.dev for the `engineering`, `ai` and `product` topic feeds (up to 200 issues each). It deduplicates links and writes `articles.json`. The app calculates keyword relevance and recency in the browser.

## Local development
Requires Node.js 20+ only to run the public-source collector. The website itself is static.

```bash
node scripts/update-articles.mjs
node scripts/validate-site.mjs
python3 -m http.server 8080
```

Open http://localhost:8080.

## GitHub Pages
The workflow `.github/workflows/devreading-pages.yml` collects a current snapshot, validates the static files, uploads this directory and deploys after changes reach `master`. It also refreshes the deployed snapshot daily and supports manual runs.

Expected URL: https://bkaguilar.github.io/playground/

In repository Settings → Pages, select **GitHub Actions** as the deployment source if needed. GitHub Pages publishing from a private repository requires an eligible paid plan; the published site is public even if the repository is private.

## Features
- Top 10 ranked articles across Fru.dev and Frontend Focus.
- Seven editable technical-interest categories.
- Per-article matching-interest labels and match score.
- Search, source filter and saved articles in browser local storage.
- Source errors shown in the UI when a provider fails.

## Limitations
- Source snapshot refreshes daily, not on every page load.
- Providers supply metadata and links, not full article bodies.
- Saved articles are stored in local browser storage, not synchronized across devices.
- Public source formats and availability can change.
