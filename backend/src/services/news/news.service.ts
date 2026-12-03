import { AppError } from "../../utils/app-error.js";
import { env } from "../../config/env.js";
import { GoogleNewsRssProvider } from "../../providers/news/google-news-rss.provider.js";
const provider = new GoogleNewsRssProvider();
export function getLatestNews(topic = "India", limit = 10) {
  if (env.NEWS_PROVIDER !== "google-news-rss") throw new AppError(503, "NEWS_NOT_CONFIGURED", "No news provider is configured.");
  return provider.getLatest(topic, limit);
}
