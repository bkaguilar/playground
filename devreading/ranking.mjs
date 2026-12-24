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
    "architecture", "software architecture", "system design",
    "frontend architecture", "front end", "frontend", "micro frontend",
    "state management", "scalability", "design pattern",
    "component architecture", "distributed systems"
  ],
  "React, TypeScript and JavaScript": [
    "react", "react native", "typescript", "javascript", "ecmascript",
    "next.js", "node.js", "vue", "angular", "svelte", "vite", "deno",
    "bun", "web framework"
  ],
  "CSS, HTML and browser technologies": [
    "css", "html", "browser", "web platform", "dom", "web api",
    "webgl", "accessibility", "web components", "css grid", "flexbox",
    "responsive design", "service worker", "browser engine"
  ],
  "Web performance and optimization": [
    "performance", "optimization", "latency", "core web vitals",
    "loading", "rendering", "bundle", "bundling", "caching",
    "inp", "lcp", "cls", "web performance", "memory usage"
  ],
  "AI-assisted software engineering": [
    "artificial intelligence", "openai", "chatgpt", "claude",
    "generative ai", "ai", "ai agent", "ai agents", "agentic ai",
    "llm", "llms", "copilot", "cursor", "coding assistant",
    "coding agent", "prompt engineering", "machine learning"
  ],
  "UX, UI engineering and design systems": [
    "ux", "ui", "design system", "user interface", "typography",
    "interaction", "visual design", "component library",
    "design engineering", "user experience", "product design"
  ],
  "Developer tools and productivity": [
    "developer tools", "tooling", "workflow", "productivity", "ide",
    "testing", "debugging", "build tool", "github", "developer experience",
    "devex", "ci cd", "terminal", "code editor", "command line"
  ]
};

// Fru.dev issue topics are broad classifications, not article-level summaries.
// They are intentionally weaker than direct matches against issue titles.
export const INTEREST_TOPICS = {
  "Frontend architecture and system design": ["engineering"],
  "React, TypeScript and JavaScript": ["engineering"],
  "CSS, HTML and browser technologies": ["engineering"],
  "Web performance and optimization": ["engineering"],
  "AI-assisted software engineering": ["ai", "research"],
  "UX, UI engineering and design systems": ["product"],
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

function findTermMatches(value, terms) {
  const normalizedText = ` ${normalizeText(value)} `;
  const matched = terms.filter(term => {
    const normalizedTerm = normalizeText(term);
    return normalizedTerm && normalizedText.includes(` ${normalizedTerm} `);
  });

  // Avoid inflating evidence when a longer phrase already contains a shorter
  // term, e.g. count "generative AI" once rather than as two matches.
  return matched.filter(term => {
    const normalizedTerm = normalizeText(term);
    return !matched.some(other => {
      if (other === term) return false;
      const normalizedOther = normalizeText(other);
      return normalizedOther.length > normalizedTerm.length &&
        ` ${normalizedOther} `.includes(` ${normalizedTerm} `);
    });
  });
}

function evidenceScore(matches, base, increment, maximum) {
  if (!matches.length) return 0;
  return Math.min(maximum, base + (matches.length - 1) * increment);
}

function asTopicList(value) {
  if (Array.isArray(value)) return value.map(canonicalTopic);
  return value ? [canonicalTopic(value)] : [];
}

function scoreInterest(article, interest) {
  const terms = INTEREST_TERMS[interest] || [interest];
  const titleMatches = findTermMatches(article.title, terms);
  // Fru.dev does not provide issue summaries or full article text. This
  // optional field is supported only if a source later supplies a description.
  const descriptionMatches = findTermMatches(article.description, terms);
  const targetTopics = INTEREST_TOPICS[interest] || [];
  const issueTopic = canonicalTopic(article.topic);
  const issueTopicMatch = Boolean(issueTopic && targetTopics.includes(issueTopic));
  const newsletterTopics = asTopicList(article.newsletterTopics);
  const newsletterTopicMatch = targetTopics.some(topic => newsletterTopics.includes(topic));

  // Editorial weights, not probabilities:
  // title 80-100, optional description 70-90, issue topic 30,
  // newsletter topic 18. Broad labels are weak discovery hints only.
  const titleScore = evidenceScore(titleMatches, 80, 10, 100);
  const descriptionScore = evidenceScore(descriptionMatches, 70, 8, 90);
  const issueTopicScore = issueTopicMatch ? 30 : 0;
  const newsletterTopicScore = newsletterTopicMatch ? 18 : 0;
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
    if (result.titleMatches.length || result.descriptionMatches.length) {
      matched.push(interest);
    } else if (result.issueTopicMatch || result.newsletterTopicMatch) {
      topicMatched.push(interest);
    }
  }

  // A strong match to any one selected interest is sufficient. Coverage counts
  // direct matches only; broad publisher categories do not inflate coverage.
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
    // Relevance is primary. Direct-interest coverage and freshness break ties.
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
