"use client";

import { useEffect, useMemo, useState } from "react";
import { DEFAULT_INTERESTS, rankArticles } from "@/lib/rank";

type Article = {
  id: string;
  title: string;
  url: string;
  source: "Frontend Focus" | "Fru.dev";
  publishedAt: string | null;
  summary: string;
  tags: string[];
  author?: string;
};
type ResponseData = {
  generatedAt: string | null;
  totalCollected: number;
  articles: Article[];
  sourceErrors: string[];
};
const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default function Home() {
  const [interests, setInterests] = useState(DEFAULT_INTERESTS);
  const [data, setData] = useState<ResponseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("All sources");
  const [saved, setSaved] = useState<string[]>([]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${BASE_PATH}/articles.json?refresh=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Dataset request failed (${response.status})`);
      setData(await response.json());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const ranked = useMemo(() => rankArticles(data?.articles ?? [], interests), [data, interests]);
  const visible = useMemo(() => ranked.filter(article =>
    (source === "All sources" || article.source === source) &&
    `${article.title} ${article.summary} ${article.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase())
  ), [ranked, source, query]);

  function toggleInterest(value: string) {
    setInterests(current => current.includes(value)
      ? current.filter(item => item !== value) : [...current, value]);
  }
  function toggleSaved(id: string) {
    setSaved(current => current.includes(id) ? current.filter(x => x !== id) : [...current, id]);
  }
  const date = (value: string | null) => value
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(value))
    : "Date unavailable";
  const updated = data?.generatedAt ? new Date(data.generatedAt).toLocaleString() : "Not yet updated";

  return <main className="shell">
    <header className="topbar">
      <a className="brand" href={`${BASE_PATH}/`}>DevReading<span>.</span></a>
      <div className="top-actions">
        <span className="privacy">No Gmail connection</span>
        <button className="refresh" onClick={load} disabled={loading}>{loading ? "Loading…" : "Reload snapshot ↻"}</button>
      </div>
    </header>

    <section className="intro">
      <div className="eyebrow">YOUR ENGINEERING BRIEFING</div>
      <h1>Ten articles worth<br /><em>your reading time.</em></h1>
      <p>Collected from Fru.dev and Frontend Focus, ranked against your technical interests.</p>
    </section>

    <section className="interest-panel">
      <div className="section-head">
        <div><div className="eyebrow">01 / READING PROFILE</div><h2>Your interests</h2></div>
        <button className="text-button" onClick={() => setInterests(DEFAULT_INTERESTS)}>Reset interests</button>
      </div>
      <div className="chips">
        {DEFAULT_INTERESTS.map(item => <button key={item}
          className={`chip ${interests.includes(item) ? "selected" : ""}`}
          onClick={() => toggleInterest(item)}>{interests.includes(item) ? "✓ " : "+ "}{item}</button>)}
      </div>
    </section>

    <section className="results">
      <div className="section-head results-head">
        <div><div className="eyebrow">02 / RANKED FOR YOU</div><h2>Top reading list</h2></div>
        <div className="meta">{data ? `${data.totalCollected} items collected` : "Collecting sources"}</div>
      </div>
      <div className="dataset-date">Dataset updated: {updated} · New snapshots are generated daily.</div>
      <div className="filters">
        <input aria-label="Search articles" placeholder="Search titles and summaries…" value={query} onChange={e => setQuery(e.target.value)} />
        <select value={source} onChange={e => setSource(e.target.value)}>
          <option>All sources</option><option>Fru.dev</option><option>Frontend Focus</option>
        </select>
      </div>

      {loading && <div className="notice">Loading the latest collected newsletter snapshot…</div>}
      {error && <div className="notice error">{error}</div>}
      {!loading && !error && visible.length === 0 && <div className="notice">No matching articles found. Try another source or interest.</div>}

      <div className="article-list">
        {visible.map((article, index) => <article className="article" key={article.id}>
          <div className="rank">{String(index + 1).padStart(2, "0")}</div>
          <div className="article-main">
            <div className="article-meta"><span>{article.source}</span><i>·</i><span>{date(article.publishedAt)}</span></div>
            <h3><a href={article.url} target="_blank" rel="noreferrer">{article.title} ↗</a></h3>
            {article.summary && <p>{article.summary}</p>}
            <div className="article-foot">
              <div className="tags">{article.matched.slice(0, 3).map(tag => <span key={tag}>{tag}</span>)}</div>
              <button className={`save ${saved.includes(article.id) ? "is-saved" : ""}`} onClick={() => toggleSaved(article.id)}>
                {saved.includes(article.id) ? "Saved ✓" : "Save for later"}
              </button>
            </div>
          </div>
          <div className="score"><strong>{article.score}</strong><span>MATCH</span></div>
        </article>)}
      </div>
      {data?.sourceErrors?.length ? <div className="source-warning">
        <strong>Some sources could not be read.</strong>
        {data.sourceErrors.map(item => <p key={item}>{item}</p>)}
      </div> : null}
      <footer>Ranking uses keyword relevance and recency. Saved items are browser-session only. Source snapshot refreshes daily through GitHub Actions.</footer>
    </section>
  </main>;
}
