export const DEFAULT_INTERESTS = [
  "Frontend architecture and system design",
  "React, TypeScript and JavaScript",
  "CSS, HTML and browser technologies",
  "Web performance and optimization",
  "AI-assisted software engineering",
  "UX, UI engineering and design systems",
  "Developer tools and productivity"
];

export const INTEREST_TERMS = {
  "Frontend architecture and system design": [
    "architecture", "system design", "frontend architecture", "micro frontend",
    "state management", "scalability", "design pattern", "modular"
  ],
  "React, TypeScript and JavaScript": [
    "react", "typescript", "javascript", "ecmascript", "next.js", "node.js",
    "component", "hook"
  ],
  "CSS, HTML and browser technologies": [
    "css", "html", "browser", "web platform", "dom", "web api", "webgl",
    "accessibility"
  ],
  "Web performance and optimization": [
    "performance", "optimization", "latency", "core web vitals", "loading",
    "rendering", "bundle", "caching"
  ],
  "AI-assisted software engineering": [
    "artificial intelligence", "ai", "agent", "llm", "copilot",
    "coding assistant", "prompt", "machine learning", "generative ai"
  ],
  "UX, UI engineering and design systems": [
    "ux", "ui", "design system", "user interface", "typography",
    "interaction", "visual design", "component library"
  ],
  "Developer tools and productivity": [
    "developer tools", "tooling", "workflow", "productivity", "ide",
    "testing", "debugging", "build tool", "github", "developer experience"
  ]
};

// Fru.dev issue topics are broad categories. They provide useful context, but
// are intentionally weaker than a match in the article title.
export const INTEREST_TOPICS = {
  "Frontend architecture and system design": ["engineering"],
  "React, TypeScript and JavaScript": ["engineering"],
  "CSS, HTML and browser technologies": ["engineering"],
  "Web performance and optimization": ["engineering"],
  "AI-assisted software engineering": ["ai", "research"],
  "UX, UI engineering and design systems": ["product", "engineering"],
  "Developer tools and productivity": ["engineering", "data"]
};

const DAY_MS = 24 * 60 * 60 * 1000;
const FRESHNESS_WINDOW_DAYS = 45;

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findTermMatches(text, terms) {
  const normalizedText = ` ${normalizeText(text)} `;
  return terms.filter(term => {
    const normalizedTerm = normalizeText(term);
    return normalizedTerm && normalizedText.includes(` ${normalizedTerm} `);
  });
}

function evidenceScore(matches, base, increment, maximum) {
  if (!matches.length) return 0;
  return Math.min(maximum, base + (matches.length - 1) * increment);
}

function scoreInterest(article, interest) {
  const terms = INTEREST_TERMS[interest] || [interest];
  const titleMatches = findTermMatches(article.title, terms);
  const descriptionMatches = findTermMatches(article.description, terms);
  const issueTopic = normalizeText(article.topic);
  const issueTopicMatch = Boolean(issueTopic && (INTEREST_TOPICS[interest] || []).includes(issueTopic));
  const newsletterTopics = Array.isArray(article.newsletterTopics)
    ? article.newsletterTopics.map(normalizeText)
    : [];
  const newsletterTopicMatch = (INTEREST_TOPICS[interest] || [])
    .some(topic => newsletterTopics.includes(topic));

  // Evidence weights are explicit editorial rules, not probabilities:
  // title 80+, optional publisher-authored description 70+, issue topic 55,
  // and newsletter-level topics 35 (publisher context is weakest).
  const titleScore = evidenceScore(titleMatches, 80, 10, 100);
  const descriptionScore = evidenceScore(descriptionMatches, 70, 8, 90);
  const issueTopicScore = issueTopicMatch ? 55 : 0;
  const newsletterTopicScore = newsletterTopicMatch ? 35 : 0;
  const score = Math.max(titleScore, descriptionScore, issueTopicScore, newsletterTopicScore);

  return {
    score,
    titleMatches,
    descriptionMatches,
    issueTopicMatch,
    newsletterTopicMatch
  };
}

export function scoreArticle(article, interests = DEFAULT_INTERESTS, now = Date.now()) {
  const interestScores = {};
  const evidence = {};
  const matched = [];

  for (const interest of interests) {
    const result = scoreInterest(article, interest);
    interestScores[interest] = result.score;
    evidence[interest] = result;
    if (result.score > 0) matched.push(interest);
  }

  // A strong match to any one selected interest is sufficient. Coverage is
  // separate and counts only explicit title/description matches, not broad
  // publisher categories that may describe hundreds of unrelated issues.
  const relevance = interests.length
    ? Math.max(0, ...Object.values(interestScores))
    : 0;
  const explicitMatches = Object.values(evidence)
    .filter(result => result.titleMatches.length || result.descriptionMatches.length).length;
  const coverage = interests.length ? explicitMatches / interests.length : 0;

  const publishedTimestamp = Date.parse(article.publishedAt || "");
  const ageDays = Number.isFinite(publishedTimestamp)
    ? Math.max(0, (now - publishedTimestamp) / DAY_MS)
    : Infinity;
  const freshness = Number.isFinite(ageDays)
    ? Math.max(0, 100 * (1 - ageDays / FRESHNESS_WINDOW_DAYS))
    : 0;

  return {
    ...article,
    score: Math.round(relevance),
    relevance: Math.round(relevance),
    coverage,
    freshness: Math.round(freshness),
    matched,
    interestScores,
    evidence
  };
}

export function rankArticles(articles, interests = DEFAULT_INTERESTS, now = Date.now()) {
  return articles
    .map(article => scoreArticle(article, interests, now))
    .filter(article => interests.length === 0 || article.score > 0)
    // Keep relevance primary: newer unrelated items must not outrank a clear
    // topical match. Coverage and freshness break relevance ties separately.
    .sort((a, b) =>
      b.relevance - a.relevance ||
      b.coverage - a.coverage ||
      b.freshness - a.freshness ||
      (Date.parse(b.publishedAt || "") || 0) - (Date.parse(a.publishedAt || "") || 0)
    );
}

export function getFreshnessWindowDays() {
  return FRESHNESS_WINDOW_DAYS;
}
