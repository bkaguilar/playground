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

## Install and offline use
DevReading is configured as a browser-installable web app (PWA). Open the site over HTTPS, then use **Install app** when the browser offers the native installation prompt. If the browser does not provide that prompt, use its menu and choose **Install app** or **Add to Home Screen**. On iPhone or iPad, use Safari's Share menu → **Add to Home Screen**.

No custom app icon files are included. Browsers that require manifest icons for their automatic install prompt may not show that prompt; use the browser's manual installation option where supported. The browser may use a generic icon.

After the first successful visit, the service worker caches the app shell and article snapshot. The app can then reopen offline with that cached snapshot. External article links and web fonts still require an internet connection. Saved articles and browser data remain local to each browser profile.

## Features
- Top 10 ranked issues across Fru.dev's newsletter catalogue.
- Seven editable technical-interest categories.
- Per-article matching-interest labels and match score.
- Search across issue titles, newsletter names, authors and topic labels.
- Saved articles in browser local storage.
- Source errors shown in the UI when a Fru.dev topic fails.
- Browser installation support and cached offline app shell.

## Limitations
- Source snapshot refreshes daily, not on every page load.
- Offline mode uses the last snapshot cached by the browser; it cannot fetch newer issues while offline.
- Fru.dev provides issue metadata and links, not full article bodies.
- Saved articles are stored in local browser storage, not synchronized across devices.
- Fru.dev's available categories and refresh cadence can change.
