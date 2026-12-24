# DevReading

Static newsletter reading dashboard using **vanilla HTML, CSS and JavaScript**. No React, Next.js, TypeScript, bundler, server runtime, API key or Gmail access.

## Source and collection

- Fru.dev public issue API: https://newsletters.fru.dev/api/issues
- Fru.dev newsletter catalogue: https://newsletters.fru.dev/api/newsletters
- API field and update methodology: https://newsletters.fru.dev/agents and https://newsletters.fru.dev/method

The collector loads Fru.dev's paginated newsletter catalogue, selects newsletters whose catalogue `lastIssue` date is within the last 45 days, and requests recent issues separately using the documented `newsletter` and `since` filters. Each result is paginated in batches of up to 200 issues, avoiding the repeated-page behavior seen when broad queries exceed the provider's effective offset range. Newsletters without a verifiable recent `lastIssue` date are skipped. The collector deduplicates canonical issue URLs and enriches each issue with the matching newsletter's author/publisher, topics, platform, access, cadence and status when those fields are available.

Fru.dev stores issue titles, dates and links, not full article text or summaries. The collector therefore does not invent article summaries. Issue and newsletter descriptions are not required by the ranking system.

Fru.dev checks source feeds daily at 13:15 UTC, but rotates through newsletters according to how long ago each feed was read; an individual newsletter is therefore revisited every few days, not every day. API responses are cached for an hour. DevReading publishes a new snapshot each day, but the issue set changes only when Fru.dev discovers new issues.

## Local development

Requires Node.js 20+ to run the public-source collector. The website itself is static.

```bash
node scripts/update-articles.mjs
node scripts/evaluate-ranking.mjs
node scripts/validate-site.mjs
python3 -m http.server 8080
```

Open http://localhost:8080.

## Ranking model

Ranking is implemented once in `ranking.mjs` and shared by the browser and the evaluation script.

Each selected interest receives its own score from the evidence available in an issue:

| Evidence | Score range |
|---|---:|
| Exact title term match | 80–100 |
| Publisher-authored description, if a source provides one | 70–90 |
| Issue topic match | 30 |
| Newsletter topic match | 18 |
| No match | 0 |

Short terms are matched on normalized word boundaries, so `AI` does not match inside a word such as `chair`. The overall relevance score is the strongest per-interest score. Direct title/description interest coverage is calculated separately.

Freshness is also separate: it decreases linearly from 100 to 0 over 45 days. Articles are ordered by relevance first, direct-interest coverage second, and freshness third. A newly published but irrelevant article therefore cannot outrank a clear topical match merely because it is newer.

The weights are explicit editorial rules, not probabilities or learned model weights. They should be calibrated against a manually reviewed sample before being treated as an objective quality measure.

## Evaluation

Run `node scripts/evaluate-ranking.mjs` after collecting the latest snapshot. It executes deterministic ranking tests and prints the current top 10 with relevance, freshness, matched interests and publication dates, plus a metadata coverage summary.

The same evaluation runs in GitHub Actions on each pull request and before deployment. Its output is an audit of the scoring rules and current ordering, not a human judgment that every article in the top 10 is relevant.

## GitHub Pages

The workflow `.github/workflows/devreading-pages.yml` collects a current Fru.dev snapshot, runs ranking evaluation and validation, places the site under `devreading/` in the Pages artifact, and deploys after changes reach `master`. It also refreshes the deployed snapshot daily at 00:17 in `Europe/Madrid` and supports manual runs.

Expected URL: https://bkaguilar.github.io/playground/devreading/

In repository Settings → Pages, select **GitHub Actions** as the deployment source if needed. GitHub Pages publishing from a private repository requires an eligible paid plan; the published site is public even if the repository is private.

## Features

- Top 10 ranked issues across Fru.dev's newsletter catalogue.
- Seven editable technical-interest categories.
- Per-interest relevance scores with direct-match and topic-only evidence shown separately.
- Separate freshness score and publication date.
- Search across issue titles, newsletter names, authors and topic metadata.
- Saved articles in browser local storage.
- Source errors shown in the UI when a Fru.dev request fails.

## Limitations

- Snapshot generation is daily; Fru.dev checks feeds daily but revisits each individual source every few days, so the issue set may not change every day.
- Ranking uses issue titles and source metadata, not full article bodies.
- Newsletter-level topics are broad publisher context and receive a lower score than direct issue-title evidence.
- Saved articles are stored in local browser storage, not synchronized across devices.
