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

// Fru.dev issue topic values are broad. These mappings are weak context only;
// a title match is required for a high relevance score.
export const INTEREST_TOPICS = {
  "Frontend architecture and system design": ["engineering"],
  "React, TypeScript and JavaScript": ["engineering"],
  "CSS, HTML and browser technologies": ["engineering"],
  "Web performance and optimization": ["engineering"],
  "AI-assisted software engineering": ["ai", "research"],
  "UX, UI engineering and design systems": ["product", "engineering"],
  "Developer tools and productivity": ["engineering", "data"]
};

const TOPIC_ALIASES = new Map([
  ["ai and agents", "ai"],
  ["ai research", "research"],
  ["data engineering", "data"],
  ["software engineering", "engineering"],
  ["chips and infrastructure", "chips"],
  ["tech business and strategy", "business"],
  ["product and growth", "product"],
  ["policy and society", "policy"]
]);

const DAY_MS = 24 * 60 * 60 * 1000;
const FRESHNESS_WINDOW_DAYS = 45;

function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function canonicalTopic(value) {
  const normalized = normalizeText(value);
  return TOPIC_ALIASES.get(normalized) || normalized;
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
  // Fru.dev currently supplies issue titles, dates, links and topic labels.
  // This also supports publisher-authored descriptions if the source adds them.
  const descriptionMatches = findTermMatches(article.description, terms);
  const targetTopics = INTEREST_TOPICS[interest] || [];
  const issueTopic = canonicalTopic(article.topic);
  const issueTopicMatch = Boolean(issueTopic && targetTopics.includes(issueTopic));
  const newsletterTopics = Array.isArray(article.newsletterTopics)
    ? article.newsletterTopics.map(canonicalTopic)
    : [];
  const newsletterTopicMatch = targetTopics.some(topic => newsletterTopics.includes(topic));

  // Editorial weights (not probabilities): title 80-100, optional description
  // 70-90, issue topic 42, newsletter topic 25. Broad classifications alone
  // therefore cannot score as highly as a direct match in the article title.
  const titleScore = evidenceScore(titleMatches, 80, 10, 100);
  const descriptionScore = evidenceScore(descriptionMatches, 70, 8, 90);
  const issueTopicScore = issueTopicMatch ? 42 : 0;
  const newsletterTopicScore = newsletterTopicMatch ? 25 : 0;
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
  const topicMatched = [];

  for (const interest of interests) {
    const result = scoreInterest(article, interest);
    interestScores[interest] = result.score;
    evidence[interest] = result;
    if (result.titleMatches.length || result.descriptionMatches.length) matched.push(interest);
    else if (result.issueTopicMatch || result.newsletterTopicMatch) topicMatched.push(interest);
  }

  // A strong match to any one interest is sufficient. Coverage counts direct
  // matches only, so a broad feed category cannot pretend to match many topics.
  const relevance = interests.length
    ? Math.max(0, ...Object.values(interestScores))
    : 0;
  const coverage = interests.length ? matched.length / interests.length : 0;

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
    topicMatched,
    interestScores,
    evidence
  };
}

export function rankArticles(articles, interests = DEFAULT_INTERESTS, now = Date.now()) {
  return articles
    .map(article => scoreArticle(article, interests, now))
    .filter(article => interests.length === 0 || article.score > 0)
    // Relevance is primary. Coverage and freshness break relevance ties.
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
