import Parser from "rss-parser";
import { AppError } from "../../utils/app-error.js";
import { logger } from "../../config/logger.js";
import type { NewsProvider, NewsResult, NewsArticle } from "./news-provider.interface.js";

const parser = new Parser({ timeout: 10_000 });
const cache = new Map<string, { expiresAt: number; value: NewsResult }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function cleanText(value: string | undefined, maxLength: number): string {
  return (value ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ").trim().slice(0, maxLength);
}
function parsePublisher(title: string): { headline: string; publisher: string } {
  const parts = title.split(" - ");
  if (parts.length > 1) return { headline: parts.slice(0, -1).join(" - ").trim(), publisher: parts[parts.length - 1]!.trim() };
  return { headline: title.trim(), publisher: "Publisher not identified" };
}
function resolveBingLink(rawLink: string): string {
  let parsed: URL;
  try { parsed = new URL(rawLink); } catch { return rawLink; }
  if (parsed.hostname.endsWith("bing.com") && parsed.pathname.includes("apiclick")) {
    const destination = parsed.searchParams.get("url");
    if (destination) {
      try {
        const decoded = new URL(destination);
        if (decoded.protocol === "https:") return decoded.toString();
      } catch { /* The raw redirect is retained only as a last resort. */ }
    }
  }
  return parsed.toString();
}
function toArticles(items: Awaited<ReturnType<typeof parser.parseString>>["items"], limit: number): NewsArticle[] {
  const seen = new Set<string>();
  return (items ?? []).slice(0, Math.min(Math.max(limit * 3, limit), 60)).flatMap((item) => {
    const rawTitle = cleanText(item.title, 400);
    const rawLink = typeof item.link === "string" ? item.link : "";
    if (!rawTitle || !rawLink) return [];
    let parsedUrl: URL;
    try { parsedUrl = new URL(resolveBingLink(rawLink)); } catch { return []; }
    if (parsedUrl.protocol !== "https:" || parsedUrl.hostname.endsWith("bing.com")) return [];
    const articleUrl = parsedUrl.toString();
    if (seen.has(articleUrl)) return [];
    seen.add(articleUrl);
    const { headline, publisher } = parsePublisher(rawTitle);
    const date = item.isoDate ?? item.pubDate ?? null;
    const parsedDate = date ? new Date(date) : null;
    return [{
      title: headline || rawTitle,
      summary: cleanText(item.contentSnippet ?? item.content ?? item.description, 500) || "Open the publisher's article for the full report.",
      publisher,
      url: articleUrl,
      publishedAt: parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toISOString() : null
    }];
  }).slice(0, Math.min(Math.max(limit, 1), 20));
}
async function fetchFeed(url: URL, source: string): Promise<Awaited<ReturnType<typeof parser.parseString>>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { accept: "application/rss+xml, application/xml, text/xml", "user-agent": "JARVIS-Personal-Assistant/0.3" },
      signal: AbortSignal.timeout(10_000)
    });
  } catch {
    logger.warn("News provider connection failed", { provider: source, host: url.host });
    throw new AppError(503, "NEWS_PROVIDER_UNAVAILABLE", "News is temporarily unavailable.");
  }
  if (!response.ok) {
    logger.warn("News provider rejected request", { provider: source, host: url.host, upstreamStatus: response.status });
    throw new AppError(502, "NEWS_PROVIDER_ERROR", "The news provider returned an error.");
  }
  const xml = await response.text();
  if (xml.length > 1_000_000) throw new AppError(502, "NEWS_RESPONSE_TOO_LARGE", "The news provider returned an oversized response.");
  try { return await parser.parseString(xml); }
  catch {
    logger.warn("News provider returned an invalid RSS document", { provider: source, host: url.host });
    throw new AppError(502, "NEWS_RESPONSE_INVALID", "The news provider returned an invalid feed.");
  }
}

export class GoogleNewsRssProvider implements NewsProvider {
  async getLatest(topic: string, limit: number): Promise<NewsResult> {
    const normalizedTopic = topic.trim().replace(/[\r\n\0]/g, " ").slice(0, 80) || "India";
    const normalizedLimit = Math.min(Math.max(limit, 1), 20);
    const cacheKey = normalizedTopic.toLowerCase() + ":" + normalizedLimit;
    const cached = cache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;

    const isIndiaTopStories = /^india$/i.test(normalizedTopic);
    const googleUrl = new URL(isIndiaTopStories
      ? "https://news.google.com/rss"
      : "https://news.google.com/rss/search");
    if (isIndiaTopStories) {
      googleUrl.search = new URLSearchParams({ hl: "en-IN", gl: "IN", ceid: "IN:en" }).toString();
    } else {
      const lookbackDays = /sooryavanshi|suryavanshi|record|204 off 53/i.test(normalizedTopic) ? 7 : 1;
      googleUrl.search = new URLSearchParams({
        q: normalizedTopic + " when:" + lookbackDays + "d",
        hl: "en-IN", gl: "IN", ceid: "IN:en"
      }).toString();
    }

    let primaryFailure: unknown;
    try {
      const feed = await fetchFeed(googleUrl, "Google News RSS");
      const articles = toArticles(feed.items, normalizedLimit);
      if (articles.length) {
        const result: NewsResult = {
          articles, source: "Google News RSS", retrievedAt: new Date().toISOString(),
          notice: isIndiaTopStories
            ? "India Top Stories from Google News. Headlines and snippets come from the feed; open the publisher's article for full context."
            : "Recent topic-search headlines. Verify the publisher's original article and publication date."
        };
        cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
        return result;
      }
      primaryFailure = new AppError(502, "NEWS_FEED_EMPTY", "Google News returned no usable articles.");
      logger.warn("Google News RSS returned no usable articles; trying Bing RSS", { topicLength: normalizedTopic.length });
    } catch (error) {
      primaryFailure = error;
      logger.warn("Google News RSS failed; trying Bing RSS", {
        errorCode: error instanceof AppError ? error.code : "NEWS_UNKNOWN"
      });
    }

    // Bing's RSS search is an unofficial, keyless backup. It is used only when
    // Google News fails or returns no usable entries.
    const bingUrl = new URL("https://www.bing.com/news/search");
    bingUrl.search = new URLSearchParams({
      q: normalizedTopic,
      format: "rss",
      setmkt: "en-IN",
      setlang: "en"
    }).toString();

    try {
      const feed = await fetchFeed(bingUrl, "Bing News RSS");
      const articles = toArticles(feed.items, normalizedLimit);
      if (!articles.length) throw new AppError(502, "NEWS_FEED_EMPTY", "The backup news provider returned no usable articles.");
      const result: NewsResult = {
        articles,
        source: "Bing News RSS",
        retrievedAt: new Date().toISOString(),
        notice: "Google News was unavailable. These are backup RSS search results; verify the publisher and publication date."
      };
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, value: result });
      return result;
    } catch (fallbackError) {
      logger.error("Both news providers failed", {
        primaryCode: primaryFailure instanceof AppError ? primaryFailure.code : "NEWS_UNKNOWN",
        fallbackCode: fallbackError instanceof AppError ? fallbackError.code : "NEWS_UNKNOWN"
      });
      throw new AppError(503, "NEWS_PROVIDERS_UNAVAILABLE", "Latest news is temporarily unavailable from both free sources. Please try again shortly.");
    }
  }
}
