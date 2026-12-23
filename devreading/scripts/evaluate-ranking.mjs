import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {
  DEFAULT_INTERESTS,
  INTEREST_TERMS,
  getFreshnessWindowDays,
  rankArticles,
  scoreArticle
} from "../ranking.mjs";

const NOW = Date.parse("2026-12-23T12:00:00.000Z");
const day = days => new Date(NOW - days * 24 * 60 * 60 * 1000).toISOString();
const interest = name => DEFAULT_INTERESTS.find(value => value.startsWith(name));

const aiInterest = interest("AI-assisted");
const reactInterest = interest("React,");
const performanceInterest = interest("Web performance");
const architectureInterest = interest("Frontend architecture");

const fixtures = [
  {
    id: "ai-title",
    title: "Build an AI workflow for code reviews",
    url: "https://example.test/ai-title",
    publishedAt: day(1),
    topic: "engineering",
    tags: ["artificial intelligence"]
  },
  {
    id: "not-ai-substring",
    title: "Chair design for compact workspaces",
    url: "https://example.test/chair",
    publishedAt: day(0),
    topic: "product",
    tags: []
  },
  {
    id: "react-performance",
    title: "React rendering performance patterns",
    url: "https://example.test/react-performance",
    publishedAt: day(4),
    topic: "engineering",
    tags: ["frontend"]
  },
  {
    id: "topic-only",
    title: "A practical guide to engineering teams",
    url: "https://example.test/topic",
    publishedAt: day(2),
    topic: "architecture",
    tags: []
  },
  {
    id: "stale-react",
    title: "React component architecture",
    url: "https://example.test/stale-react",
    publishedAt: day(60),
    topic: "frontend"
  },
  {
    id: "unknown-date",
    title: "React hooks in practice",
    url: "https://example.test/unknown-date",
    publishedAt: null,
    topic: "frontend"
  }
];

function test(name, fn) {
  fn();
  console.log(`PASS ${name}`);
}

test("term matching respects word boundaries", () => {
  const unrelated = scoreArticle(fixtures[1], [aiInterest], NOW);
  assert.equal(unrelated.relevance, 0, "AI must not match the substring in 'chair'");
  const actual = scoreArticle(fixtures[0], [aiInterest], NOW);
  assert.ok(actual.relevance >= 75);
});

test("title evidence scores higher than topic-only evidence", () => {
  const title = scoreArticle(fixtures[4], [reactInterest], NOW);
  const topic = scoreArticle(fixtures[3], [architectureInterest], NOW);
  assert.ok(title.relevance > topic.relevance);
});

test("one article can match multiple interests independently", () => {
  const result = scoreArticle(fixtures[2], [reactInterest, performanceInterest], NOW);
  assert.ok(result.interestScores[reactInterest] > 0);
  assert.ok(result.interestScores[performanceInterest] > 0);
  assert.equal(result.interestScores[aiInterest], undefined);
});

test("freshness is separate, bounded and transparent", () => {
  assert.equal(getFreshnessWindowDays(), 45);
  assert.equal(scoreArticle({ title: "React", publishedAt: day(0) }, [reactInterest], NOW).freshness, 100);
  assert.equal(scoreArticle({ title: "React", publishedAt: day(45) }, [reactInterest], NOW).freshness, 0);
  assert.equal(scoreArticle({ title: "React", publishedAt: null }, [reactInterest], NOW).freshness, 0);
});

test("freshness breaks relevance ties but does not outrank stronger relevance", () => {
  const ranked = rankArticles([
    { ...fixtures[4], id: "older-react", title: "React component architecture", publishedAt: day(30) },
    { ...fixtures[4], id: "newer-react", title: "React component architecture", publishedAt: day(1) },
    { id: "fresh-unrelated", title: "A recipe for bread", publishedAt: day(0), topic: "food" }
  ], [reactInterest], NOW);
  assert.deepEqual(ranked.slice(0, 2).map(item => item.id), ["newer-react", "older-react"]);
  assert.ok(ranked.every(item => item.id !== "fresh-unrelated"));
});

test("empty interests preserve all articles and rank by freshness", () => {
  const ranked = rankArticles(fixtures.slice(0, 2), [], NOW);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, "not-ai-substring");
  assert.ok(ranked.every(item => item.relevance === 0));
});

const dataset = JSON.parse(await fs.readFile(new URL("../articles.json", import.meta.url), "utf8"));
if (!Array.isArray(dataset.articles)) throw new Error("articles.json must contain an articles array.");

const topTen = rankArticles(dataset.articles).slice(0, 10);
const descriptions = dataset.articles.filter(article => article.description).length;
const tagged = dataset.articles.filter(article =>
  article.topic || (Array.isArray(article.tags) && article.tags.length)
).length;

console.log("");
console.log("Top 10 current Fru.dev snapshot");
console.log("Rank | Relevance | Freshness | Interest matches | Publication date | Title");
topTen.forEach((article, index) => {
  const matches = article.matched.map(value => value.split(",")[0]).join(", ") || "none";
  console.log(
    `${String(index + 1).padStart(2, "0")} | ${String(article.relevance).padStart(3, " ")} | ${String(article.freshness).padStart(3, " ")} | ${matches} | ${article.publishedAt || "date unavailable"} | ${article.title}`
  );
});
console.log("");
console.log(`Snapshot: ${dataset.totalCollected ?? dataset.articles.length} articles`);
console.log(`Articles with source descriptions: ${descriptions}`);
console.log(`Articles with source topic/category metadata: ${tagged}`);
console.log(`Selected interests: ${DEFAULT_INTERESTS.length}`);
console.log("Note: this is a deterministic ranking audit, not a human relevance-quality measurement.");
