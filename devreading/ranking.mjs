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
    "ai", "agent", "llm", "copilot", "coding assistant", "prompt",
    "automated coding", "machine learning"
  ],
  "UX, UI engineering and design systems": [
    "ux", "ui", "design system", "user interface", "typography",
    "interaction", "visual design", "component library"
  ],
  "Developer tools and productivity": [
    "developer tools", "tooling", "workflow", "productivity", "ide",
    "testing", "debugging", "build tool", "github"
  ]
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

function scoreInterest(article, terms) {
  const titleMatches = findTermMatches(article.title, terms);
  const descriptionMatches = findTermMatches(article.description, terms);
  const topicText = [
    article.topic,
    ...(Array.isArray(article.tags) ? article.tags : [])
  ].join(" ");
  const topicMatches = findTermMatches(topicText, terms);

  const titleScore = evidenceScore(titleMatches, 75, 12, 100);
  const descriptionScore = evidenceScore(descriptionMatches, 65, 10, 90);
  const topicScore = evidenceScore(topicMatches, 55, 5, 70);

  return {
    score: Math.max(titleScore, descriptionScore, topicScore),
    titleMatches,
    descriptionMatches,
    topicMatches
  };
}

export function scoreArticle(article, interests = DEFAULT_INTERESTS, now = Date.now()) {
  const interestScores = {};
  const matched = [];

  for (const interest of interests) {
    const result = scoreInterest(article, INTEREST_TERMS[interest] || [interest]);
    interestScores[interest] = result.score;
    if (result.score > 0) matched.push(interest);
  }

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
    interestScores
  };
}

export function rankArticles(articles, interests = DEFAULT_INTERESTS, now = Date.now()) {
  return articles
    .map(article => scoreArticle(article, interests, now))
    .filter(article => interests.length === 0 || article.score > 0)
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
