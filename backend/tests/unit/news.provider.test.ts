import { afterEach, describe, expect, it, vi } from "vitest";
import { GoogleNewsRssProvider } from "../../src/providers/news/google-news-rss.provider.js";

afterEach(() => vi.unstubAllGlobals());

describe("Google News RSS provider", () => {
  it("uses India's localized Google News Top Stories feed for the India topic", async () => {
    const feed = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>India Top Stories</title>
        <item>
          <title>Parliament debates the national budget - Example Publisher</title>
          <link>https://publisher.example/india/budget</link>
          <description>Parliament reviewed the latest national budget proposals and fiscal priorities.</description>
          <pubDate>Thu, 26 Nov 2026 09:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(feed, { status: 200, headers: { "content-type": "application/rss+xml" } })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GoogleNewsRssProvider().getLatest("India", 8);
    const requestedUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(requestedUrl.pathname).toBe("/rss");
    expect(requestedUrl.searchParams.get("hl")).toBe("en-IN");
    expect(requestedUrl.searchParams.get("gl")).toBe("IN");
    expect(result.articles[0]?.title).toBe("Parliament debates the national budget");
    expect(result.articles[0]?.summary).toContain("national budget proposals");
  });

  it("uses Bing RSS when Google News is unavailable and unwraps Bing redirect links", async () => {
    const feed = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0"><channel><title>Backup News</title>
        <item>
          <title>New technology announced - Example Publisher</title>
          <link>https://www.bing.com/news/apiclick.aspx?url=https%3A%2F%2Fpublisher.example%2Fnews%2Fstory</link>
          <description>Article summary</description>
          <pubDate>Wed, 25 Nov 2026 09:00:00 GMT</pubDate>
        </item>
      </channel></rss>`;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("Google RSS unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response(feed, { status: 200, headers: { "content-type": "application/rss+xml" } }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new GoogleNewsRssProvider().getLatest("technology", 5);
    expect(result.source).toBe("Bing News RSS");
    expect(result.articles).toHaveLength(1);
    expect(result.articles[0]?.url).toBe("https://publisher.example/news/story");
    expect(result.articles[0]?.publisher).toBe("Example Publisher");
  });

  it("returns a clear service error when both free news sources fail", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("Google unavailable", { status: 503 }))
      .mockResolvedValueOnce(new Response("Bing unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(new GoogleNewsRssProvider().getLatest("India", 5))
      .rejects.toMatchObject({ code: "NEWS_PROVIDERS_UNAVAILABLE", statusCode: 503 });
  });
});
