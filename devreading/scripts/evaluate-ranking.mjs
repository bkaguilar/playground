import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {
  DEFAULT_INTERESTS,
  getFreshnessWindowDays,
  rankArticles,
  scoreArticle
} from "../ranking.mjs";

const FIXED_NOW = Date.parse("2026-12-23T12:00:00.000Z");
const day = days => new Date(FIXED_NOW - days * 24 * 60 * 60 * 1000).toISOString();
const interest = prefix => {
  const match = DEFAULT_INTERESTS.find(value => value.startsWith(prefix));
  assert.ok(match, `Missing configured interest: ${prefix}`);
  return match;
};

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
    topic: "ai"
  },
  {
    id: "not-ai-substring",
    title: "Chair design for compact workspaces",
    url: "https://example.test/chair",
    publishedAt: day(0),
    topic: "product"
  },
  {
    id: "react-performance",
    title: "React rendering performance patterns",
    url: "https://example.test/react-performance",
    publishedAt: day(4),
    topic: "engineering"
  },
  {
    id: "engineering-topic-only",
    title: "A practical guide to running a small team",
    url: "https://example.test/topic",
    publishedAt: day(2),
    topic: "engineering"
  },
  {
    id: "newsletter-topic-only",
    title: "A practical guide to running a small team",
    url: "https://example.test/newsletter-topic",
    publishedAt: day(2),
    topic: "product",
    newsletterTopics: ["AI and agents"]
  },
  {
    id: "stale-react",
    title: "React state management patterns",
    url: "https://example.test/stale-react",
    publishedAt: day(60),
    topic: "engineering"
  },
  {
    id: "unknown-date",
    title: "React hooks in practice",
    url: "https://example.test/unknown-date",
    publishedAt: null,
    topic: "engineering"
  }
];

let testsRun = 0;
function test(name, fn) {
  fn();
  testsRun += 1;
  console.log(`PASS ${name}`);
}

test("short keywords match whole words, not substrings", () => {
  assert.equal(scoreArticle(fixtures[1], [aiInterest], FIXED_NOW).relevance, 0);
  assert.ok(scoreArticle(fixtures[0], [aiInterest], FIXED_NOW).relevance >= 80);
});

test("overlapping phrase matches are counted once", () => {
  const result = scoreArticle({
    title: "Generative AI tools for software teams",
    publishedAt: day(1)
  }, [aiInterest], FIXED_NOW);
  assert.equal(result.evidence[aiInterest].titleMatches.length, 1);
  assert.equal(result.relevance, 80);
});

test("direct title evidence outranks broad issue-topic evidence", () => {
  const titleMatch = scoreArticle(fixtures[5], [reactInterest], FIXED_NOW);
  const topicMatch = scoreArticle(fixtures[3], [reactInterest], FIXED_NOW);
  assert.equal(topicMatch.relevance, 30);
  assert.ok(titleMatch.relevance > topicMatch.relevance);
});

test("newsletter-level topics are weaker than issue-level topics", () => {
  const issueTopic = scoreArticle(fixtures[3], [reactInterest], FIXED_NOW);
  const newsletterTopic = scoreArticle(fixtures[4], [aiInterest], FIXED_NOW);
  assert.equal(issueTopic.relevance, 30);
  assert.equal(newsletterTopic.relevance, 18);
});

test("one article is scored independently against multiple interests", () => {
  const result = scoreArticle(fixtures[2], [reactInterest, performanceInterest], FIXED_NOW);
  assert.ok(result.interestScores[reactInterest] > 0);
  assert.ok(result.interestScores[performanceInterest] > 0);
  assert.equal(result.interestScores[aiInterest], undefined);
  assert.equal(result.matched.length, 2);
});

test("freshness is independent, bounded and transparent", () => {
  assert.equal(getFreshnessWindowDays(), 45);
  assert.equal(scoreArticle({ title: "React", publishedAt: day(0) }, [reactInterest], FIXED_NOW).freshness, 100);
  assert.equal(scoreArticle({ title: "React", publishedAt: day(45) }, [reactInterest], FIXED_NOW).freshness, 0);
  assert.equal(scoreArticle({ title: "React", publishedAt: null }, [reactInterest], FIXED_NOW).freshness, 0);
});

test("freshness breaks ties but cannot outrank stronger relevance", () => {
  const ranked = rankArticles([
    { ...fixtures[5], id: "older-react", publishedAt: day(30) },
    { ...fixtures[5], id: "newer-react", publishedAt: day(1) },
    { id: "fresh-unrelated", title: "A recipe for bread", publishedAt: day(0), topic: "product" }
  ], [reactInterest], FIXED_NOW);
  assert.deepEqual(ranked.slice(0, 2).map(item => item.id), ["newer-react", "older-react"]);
  assert.ok(ranked.every(item => item.id !== "fresh-unrelated"));
});

test("empty interests preserve the dataset and sort by freshness", () => {
  const ranked = rankArticles(fixtures.slice(0, 2), [], FIXED_NOW);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].id, "not-ai-substring");
  assert.ok(ranked.every(item => item.relevance === 0));
});

const dataset = JSON.parse(await fs.readFile(new URL("../articles.json", import.meta.url), "utf8"));
if (!Array.isArray(dataset.articles)) throw new Error("articles.json must contain an articles array.");

const topTen = rankArticles(dataset.articles, DEFAULT_INTERESTS, Date.now()).slice(0, 10);
const withNewsletterMetadata = dataset.articles.filter(article =>
  article.newsletterSlug || article.newsletterTopics?.length || article.newsletterPlatform
).length;
const withIssueTopics = dataset.articles.filter(article => article.topic).length;
const directMatchCounts = Object.fromEntries(DEFAULT_INTERESTS.map(name => [
  name,
  topTen.filter(article => article.matched.includes(name)).length
]));

console.log("");
console.log("Top 10 current Fru.dev snapshot");
console.log("Rank | Relevance | Freshness | Direct interest matches | Topic-only matches | Publication date | Title");
topTen.forEach((article, index) => {
  const direct = article.matched.map(value => value.split(",")[0]).join(", ") || "none";
  const topicOnly = article.topicMatched.map(value => value.split(",")[0]).join(", ") || "none";
  console.log(
    `${String(index + 1).padStart(2, "0")} | ${String(article.relevance).padStart(3, " ")} | ${String(article.freshness).padStart(3, " ")} | ${direct} | ${topicOnly} | ${article.publishedAt || "date unavailable"} | ${article.title}`
  );
});
console.log("");
console.log(`Tests passed: ${testsRun}`);
console.log(`Snapshot: ${dataset.totalCollected ?? dataset.articles.length} articles since ${dataset.since || "source date unavailable"}`);
console.log(`Newest issue: ${dataset.articles[0]?.publishedAt || "date unavailable"}`);
console.log(`Issues with newsletter catalogue metadata: ${withNewsletterMetadata}`);
console.log(`Issues with issue-level topic metadata: ${withIssueTopics}`);
console.log("Direct-match counts in top 10 by interest:");
for (const [name, count] of Object.entries(directMatchCounts)) {
  console.log(`- ${name}: ${count}`);
}
console.log("This is an automated ranking audit, not a human relevance-quality measurement.");
