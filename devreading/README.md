# DevReading

A static Next.js reading dashboard that collects public newsletter issues from Fru.dev and Frontend Focus. No Gmail access required.

## Sources
- Frontend Focus RSS: https://cprss.s3.amazonaws.com/frontendfoc.us.xml
- Fru.dev public API: https://newsletters.fru.dev/api/issues

Fru.dev supports topic filters (`engineering`, `ai`, `product`) and returns issue titles, original URLs, dates, newsletter names and topics. The collector stores metadata and links only, not article text.

## Run locally
Requires Node.js 20+.

```bash
npm install
npm run update:articles
npm run dev
```

`npm run build` refreshes `public/articles.json` before generating the static site in `out/`.

## GitHub Pages
The repository-level workflow `.github/workflows/devreading-pages.yml` builds and deploys the static export. It runs after changes land on `master`, once per day, or when manually dispatched. Pull requests run the build check but do not deploy.

For this repository, the expected site URL is:

https://bkaguilar.github.io/playground/

In repository Settings → Pages, select **GitHub Actions** as the build and deployment source if it is not already selected.

GitHub Pages is available for public repositories on GitHub Free. For private repositories, the owning account needs GitHub Pro, Team or Enterprise. The published site is public even when its source repository is private.

## Ranking
Keyword relevance and recency are calculated in the browser so that changing the interest profile immediately re-ranks the dataset. The initial result list is limited to ten articles.

## Limitations
- Source data refreshes daily through GitHub Actions, not on every browser refresh.
- Fru.dev and Frontend Focus expose issue metadata and links; the app does not fetch full article text.
- Saved articles are held in browser component state and are not persistent across reloads.
- Public feed availability, format and terms can change.
