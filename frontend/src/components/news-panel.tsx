"use client";

import { useEffect, useState } from "react";
import { ExternalLink, LoaderCircle, Newspaper, Search } from "lucide-react";
import PageHeading from "@/components/page-heading";
import { apiFetch } from "@/lib/api-client";
import { formatDate, safeExternalUrl } from "@/lib/format";
import type { NewsResponse } from "@/types/api";

export default function NewsPanel() {
  const [topic, setTopic] = useState("India");
  const [data, setData] = useState<NewsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function searchNews(value = topic) {
    const search = value.trim();
    if (!search) { setError("Enter a topic to search."); return; }
    setLoading(true);
    setError("");
    try {
      const result = await apiFetch<NewsResponse>("/api/v1/news?topic=" + encodeURIComponent(search) + "&limit=8");
      setData(result);
    } catch (reason) {
      setData(null);
      setError(reason instanceof Error ? reason.message : "News could not be loaded.");
    } finally { setLoading(false); }
  }

  useEffect(() => { void searchNews("India"); }, []);

  return (
    <div>
      <PageHeading eyebrow="INDIA TOP STORIES" title={topic.trim().toLowerCase() === "india" ? "Top India news" : "News search"} description="Important recent headlines and available publisher summaries appear here. Open the original publisher for full reporting." />
      <form className="surface-card news-search" onSubmit={event => { event.preventDefault(); void searchNews(); }}>
        <div className="field">
          <label htmlFor="news-topic">Search topic</label>
          <input id="news-topic" value={topic} onChange={event => setTopic(event.target.value)} maxLength={80} placeholder="Technology, India, business..." />
        </div>
        <button className="button button-primary" type="submit" disabled={loading}>
          {loading ? <LoaderCircle className="spin" size={15} /> : <Search size={15} />} Search
        </button>
      </form>
      {error && <div className="status-message status-message-error news-error">{error}</div>}
      <div className="section-title-row"><div><h2>{topic.trim().toLowerCase() === "india" ? "Top headlines" : "Search results"}</h2><p>{data?.articles.length ?? 0} stories · {data?.source ?? "Search the latest available feed."}</p></div></div>
      {loading && <div className="loading-row"><LoaderCircle className="spin" size={16} /> Loading headlines...</div>}
      {data && !loading && data.articles.length === 0 && <div className="empty-state"><Newspaper size={25} /><strong>No matching articles</strong><p>Try another topic.</p></div>}
      <div className="news-list">
        {data?.articles.map((article, index) => {
          const href = safeExternalUrl(article.url);
          return (
            <article className="surface-card news-card" key={article.url + index}>
              <div className="news-card-top"><span className="pill-label">{article.publisher}</span><span className="meta-text">{article.publishedAt ? formatDate(article.publishedAt) : "Publication date unavailable"}</span></div>
              <h2>{article.title}</h2>
              <p>{article.summary}</p>
              {href && <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">Read original article <ExternalLink size={13} /></a>}
            </article>
          );
        })}
      </div>
      {data && <p className="provider-note">{data.notice} · Retrieved {new Date(data.retrievedAt).toLocaleString()}</p>}
      <div className="more-news-row">
        <a className="button button-secondary" href={topic.trim().toLowerCase() === "india"
          ? "https://news.google.com/topstories?hl=en-IN&gl=IN&ceid=IN:en"
          : "https://news.google.com/search?q=" + encodeURIComponent(topic.trim()) + "&hl=en-IN&gl=IN&ceid=IN:en"}
          target="_blank" rel="noopener noreferrer">
          More news on Google News <ExternalLink size={13} />
        </a>
      </div>
    </div>
  );
}
