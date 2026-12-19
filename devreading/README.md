# DevReading

Next.js reading dashboard collecting newsletter issues from Fru.dev and Frontend Focus. No Gmail access required.

## Sources
- Frontend Focus RSS: `https://cprss.s3.amazonaws.com/frontendfoc.us.xml`
- Fru.dev public issue API: `https://newsletters.fru.dev/api/issues`

The Fru.dev adapter requests the `engineering`, `ai` and `product` topics, up to 200 issues each, and deduplicates canonical links.

## Run locally
Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Deploy
Deploy this Next.js app to Vercel or another Node.js host. GitHub Pages cannot run the server route in `app/api/articles`.

## Ranking
Initial ranking is deterministic keyword matching plus recency; it is not an AI model.

## Limitations
- No persistent database; saves are held in browser component state.
- Fru.dev metadata is used for ranking, not full article body text.
- Public feed availability, format and terms can change.
