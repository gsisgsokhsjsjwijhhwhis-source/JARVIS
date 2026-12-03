export interface NewsArticle { title: string; summary: string; publisher: string; url: string; publishedAt: string | null; }
export interface NewsResult { articles: NewsArticle[]; source: "Google News RSS" | "Bing News RSS"; retrievedAt: string; notice: string; }
export interface NewsProvider { getLatest(topic: string, limit: number): Promise<NewsResult>; }
